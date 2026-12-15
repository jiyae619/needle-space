/**
 * Sends the welcome email to everyone who opted in ("OK to email me") but
 * hasn't received it yet: the catch-up for when the instant send from the site
 * failed or the visitor left too fast. Runs every few hours from
 * .github/workflows/welcome-emails.yml.
 *
 *   node scripts/send-welcome-emails.mjs            # send
 *   node scripts/send-welcome-emails.mjs --dry-run  # list who would get it
 *
 * Needs NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, GMAIL_USER and
 * GMAIL_APP_PASSWORD. Template: src/lib/welcome-email.mjs.
 */
import { createClient } from "@supabase/supabase-js";
import { env } from "./_env.mjs";
import { emailConfigured, sendWelcomeOnce } from "../src/lib/welcome-email.mjs";

const DRY = process.argv.includes("--dry-run");
// Leave the site's own instant send a few minutes to finish first.
const GRACE_MS = 10 * 60 * 1000;

for (const k of ["GMAIL_USER", "GMAIL_APP_PASSWORD"]) if (env[k]) process.env[k] = env[k];
if (!DRY && !emailConfigured()) {
  console.log("GMAIL_USER / GMAIL_APP_PASSWORD not set: nothing sent.");
  process.exit(0);
}

const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
const cutoff = new Date(Date.now() - GRACE_MS).toISOString();
const { data: due, error } = await db.from("visitor_prefs")
  .select("user_id, research_ok_at")
  .eq("research_ok", true).is("welcome_sent_at", null).lt("research_ok_at", cutoff);
if (error) { console.error("Could not read opt-ins:", error.message); process.exit(1); }

console.log(`${due.length} opted-in visitor(s) still need the welcome email.`);
let sent = 0, failed = 0;
for (const { user_id } of due) {
  const { data, error: e } = await db.auth.admin.getUserById(user_id);
  if (e || !data.user?.email) { console.error(`  ${user_id}: no email (${e?.message ?? "missing"})`); failed++; continue; }
  if (DRY) { console.log(`  would send to user ${user_id}`); continue; }
  const result = await sendWelcomeOnce(db, user_id, data.user.email);
  console.log(`  ${user_id}: ${result}`);
  if (result === "sent") sent++;
  if (result === "failed") failed++;
}
console.log(DRY ? "Dry run: nothing sent." : `Sent ${sent}, failed ${failed}.`);
process.exit(failed ? 1 : 0);
