import { NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { sendWelcomeOnce } from "@/lib/welcome-email.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// POST /api/welcome-email: the browser calls this right after a signed-in
// visitor ticks "OK to email me". It can only ever email the caller's own
// address, only if they opted in, and only once (see sendWelcomeOnce).
// scripts/send-welcome-emails.mjs catches anyone this misses.

let client: SupabaseClient | null = null;
function db(): SupabaseClient {
  client ??= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  return client;
}

export async function POST(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { data, error } = await db().auth.getUser(token);
  if (error || !data.user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const result = await sendWelcomeOnce(db(), data.user.id, data.user.email);
  return NextResponse.json({ result }, { status: result === "failed" ? 502 : 200 });
}
