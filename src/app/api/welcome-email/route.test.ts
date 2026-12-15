// POST /api/welcome-email sends only to the caller, only if opted in, only once.
import { describe, it, expect, vi, beforeEach } from "vitest";

let prefs: { research_ok: boolean; welcome_sent_at: string | null } | null;
let sent: { to: string; subject: string; text: string }[];
let failSend: boolean;

vi.mock("nodemailer", () => ({
  default: {
    createTransport: () => ({
      sendMail: async (m: { to: string; subject: string; text: string }) => {
        if (failSend) throw new Error("smtp down");
        sent.push(m);
      },
    }),
  },
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    auth: {
      getUser: async (token: string) =>
        token === "good" ? { data: { user: { id: "u1", email: "a@example.com" } }, error: null }
          : { data: { user: null }, error: { message: "bad jwt" } },
    },
    from: () => {
      let patch: Record<string, unknown> = {};
      const conds: Record<string, unknown> = {};
      const b = {
        update: (p: Record<string, unknown>) => { patch = p; return b; },
        eq: (k: string, v: unknown) => { conds[k] = v; return b; },
        is: (k: string, v: unknown) => { conds[`is:${k}`] = v; return b; },
        select: async () => {
          const match = prefs && prefs.research_ok === conds.research_ok && prefs.welcome_sent_at === conds["is:welcome_sent_at"];
          if (match) Object.assign(prefs!, patch);
          return { data: match ? [{ user_id: "u1" }] : [], error: null };
        },
        then: (resolve: (v: unknown) => void) => { if (prefs) Object.assign(prefs, patch); resolve({ error: null }); },
      };
      return b;
    },
  }),
}));

process.env.GMAIL_USER = "needlespace19@gmail.com";
process.env.GMAIL_APP_PASSWORD = "test";
const { POST } = await import("./route");
const call = (auth?: string) =>
  POST(new Request("http://x/api/welcome-email", { method: "POST", headers: auth ? { authorization: auth } : {} }));

describe("POST /api/welcome-email", () => {
  beforeEach(() => { prefs = { research_ok: true, welcome_sent_at: null }; sent = []; failSend = false; });

  it("refuses without a valid sign-in", async () => {
    expect((await call()).status).toBe(401);
    expect((await call("Bearer forged")).status).toBe(401);
    expect(sent).toEqual([]);
  });

  it("sends once to the caller's own email, then never again", async () => {
    expect(await (await call("Bearer good")).json()).toEqual({ result: "sent" });
    expect(sent.map(m => m.to)).toEqual(["a@example.com"]);
    expect(sent[0].text).toContain("/saved");          // how to stop the emails
    expect(await (await call("Bearer good")).json()).toEqual({ result: "skipped" });
    expect(sent).toHaveLength(1);
  });

  it("sends nothing to someone who didn't opt in", async () => {
    prefs = { research_ok: false, welcome_sent_at: null };
    expect(await (await call("Bearer good")).json()).toEqual({ result: "skipped" });
    expect(sent).toEqual([]);
  });

  it("releases the claim when Gmail fails, so the catch-up job retries", async () => {
    failSend = true;
    expect((await call("Bearer good")).status).toBe(502);
    expect(prefs!.welcome_sent_at).toBeNull();
  });
});
