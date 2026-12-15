// DELETE /api/account deletes only the user the token belongs to.
import { describe, it, expect, vi, beforeEach } from "vitest";

let deleted: string[];
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    auth: {
      getUser: async (token: string) =>
        token === "good" ? { data: { user: { id: "user-1" } }, error: null } : { data: { user: null }, error: { message: "bad jwt" } },
      admin: { deleteUser: async (id: string) => { deleted.push(id); return { error: null }; } },
    },
  }),
}));

const { DELETE } = await import("./route");
const call = (auth?: string) =>
  DELETE(new Request("http://x/api/account", { method: "DELETE", headers: auth ? { authorization: auth } : {} }));

describe("DELETE /api/account", () => {
  beforeEach(() => { deleted = []; });

  it("refuses without a token", async () => {
    expect((await call()).status).toBe(401);
    expect(deleted).toEqual([]);
  });

  it("refuses a token Supabase doesn't accept", async () => {
    expect((await call("Bearer forged")).status).toBe(401);
    expect(deleted).toEqual([]);
  });

  it("deletes the token's own user", async () => {
    const res = await call("Bearer good");
    expect(res.status).toBe(200);
    expect(deleted).toEqual(["user-1"]);
  });
});
