import { NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// DELETE /api/account: a signed-in visitor deletes their own account. Removing
// the auth user also removes their saved cafes and research opt-in (both
// tables cascade on user delete). Only the service role can delete auth users,
// so the visitor's own token is checked here first.

let client: SupabaseClient | null = null;
function db(): SupabaseClient {
  client ??= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  return client;
}

export async function DELETE(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { data, error } = await db().auth.getUser(token);
  if (error || !data.user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { error: delError } = await db().auth.admin.deleteUser(data.user.id);
  if (delError) {
    console.error("[account] delete failed:", delError.message);
    return NextResponse.json({ error: "Could not delete the account" }, { status: 500 });
  }
  return NextResponse.json({ deleted: true });
}
