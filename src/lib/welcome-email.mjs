// The welcome email sent once to each visitor who ticks "OK to email me".
// Edit the words in WELCOME below; nothing else needs to change. Each string in
// `paragraphs` is a paragraph; "\n" inside one is a line break.
//
// Sent from Gmail (GMAIL_USER, e.g. needlespace19@gmail.com) with a Gmail app
// password (GMAIL_APP_PASSWORD). Used by src/app/api/welcome-email/route.ts
// (right after someone opts in) and scripts/send-welcome-emails.mjs (catch-up
// for anyone the first try missed). Plain .mjs so both can import it.
//
// It never greets people by name: the privacy policy says we don't use the
// name Google shares.
import nodemailer from "nodemailer";

const SITE = "https://needle-space.netlify.app";

// Optional booking page (Google Calendar appointment schedule, Calendly...).
// Without it, people are asked to reply with a few times that suit them.
const BOOKING_URL = process.env.WELCOME_BOOKING_URL || "";

export const WELCOME = {
  subject: "Welcome to Needle Space, early member ☕",
  fromName: "Jiyae from Needle Space",
  paragraphs: [
    "Hi there,",
    "Thanks for saying yes. You're one of the first people to join Needle Space, and that means a lot. I'm building it on my own to make finding a good cafe to work from a little less of a gamble.",
    "Two things, both optional:",
    BOOKING_URL
      ? `1. A 10-minute chat. I'd love to hear how you pick a place to work: what makes a cafe a yes, and what sends you home. Pick a time that suits you here: ${BOOKING_URL}`
      : "1. A 10-minute chat. I'd love to hear how you pick a place to work: what makes a cafe a yes, and what sends you home. Just reply with two or three times that suit you this week or next.",
    "2. Coworking meetups. You're on the early-member list for Needle Space coworking at good cafes around Seattle. I'll email you before the first one.",
    "If you'd rather not hear from me, untick the box on your Saved page and I'll stop. No hard feelings.",
    "See you at a cafe,\nJiyae\nNeedle Space",
  ],
  footer: `You're getting this because you ticked "OK to email me" on Needle Space. Stop these emails any time: ${SITE}/saved`,
};

const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const linkify = s => esc(s).replace(/https?:\/\/[^\s<]+/g, u => `<a href="${u}" style="color:#56684D">${u}</a>`);

/** The email as plain text and simple HTML. */
export function renderWelcome() {
  const text = [...WELCOME.paragraphs, "—", WELCOME.footer].join("\n\n");
  const html =
    `<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.55;color:#33271F;max-width:520px">` +
    WELCOME.paragraphs.map(p => `<p style="margin:0 0 14px">${linkify(p).replace(/\n/g, "<br>")}</p>`).join("") +
    `<p style="margin:24px 0 0;font-size:12px;color:#7A6554">${linkify(WELCOME.footer)}</p></div>`;
  return { subject: WELCOME.subject, text, html };
}

export function emailConfigured() {
  return Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD);
}

let transport;
function mailer() {
  transport ??= nodemailer.createTransport({
    service: "gmail",
    auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD },
  });
  return transport;
}

/**
 * Sends the welcome email to one visitor, at most once ever.
 *
 * It first claims the visitor by stamping visitor_prefs.welcome_sent_at, only
 * if they opted in and have no stamp yet, so two tries at once (the site and
 * the catch-up job) can't both send. If sending fails, the stamp is removed so
 * the catch-up job tries again.
 *
 * @param {import("@supabase/supabase-js").SupabaseClient} db  service-role client
 * @returns {Promise<"sent" | "skipped" | "failed">}
 */
export async function sendWelcomeOnce(db, userId, email) {
  if (!email || !emailConfigured()) return "skipped";
  const { data: claimed, error } = await db.from("visitor_prefs")
    .update({ welcome_sent_at: new Date().toISOString() })
    .eq("user_id", userId).eq("research_ok", true).is("welcome_sent_at", null)
    .select("user_id");
  if (error) { console.error("[welcome] claim failed:", error.message); return "failed"; }
  if (!claimed?.length) return "skipped";

  const { subject, text, html } = renderWelcome();
  try {
    await mailer().sendMail({
      from: { name: WELCOME.fromName, address: process.env.GMAIL_USER },
      to: email,
      subject, text, html,
      headers: { "List-Unsubscribe": `<mailto:${process.env.GMAIL_USER}?subject=unsubscribe>, <${SITE}/saved>` },
    });
    return "sent";
  } catch (e) {
    console.error("[welcome] send failed:", e instanceof Error ? e.message : e);
    await db.from("visitor_prefs").update({ welcome_sent_at: null }).eq("user_id", userId);
    return "failed";
  }
}
