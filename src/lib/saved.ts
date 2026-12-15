"use client";

// Saved cafes. Anyone can save without an account: the list lives in this
// browser. After the 2nd save a visitor is offered Google sign-in, which keeps
// the list in Supabase (table saved_cafes) so it follows them to every device.
// Signing in merges this browser's list into the account's.
//
// Sign-in may also carry a research opt-in (table visitor_prefs). It is never
// pre-ticked, and only a visitor who ticks it may be emailed.
import { useSyncExternalStore } from "react";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { startAnalytics, track } from "./analytics";

const LIST_KEY = "ns-saved-cafes";        // JSON array of cafe ids, newest first
const PROMPT_KEY = "ns-signin-prompt";    // "shown" once the prompt has appeared
const PENDING_KEY = "ns-signin-pending";  // research choice, set while Google redirects

// ── Pure helpers (tested) ─────────────────────────────────────────────

export function parseSaved(raw: string | null): string[] {
  try {
    const v = JSON.parse(raw ?? "[]");
    return Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string"))] : [];
  } catch {
    return [];
  }
}

/** This browser's list first (it is newest), then what only the account had. */
export function mergeSaved(local: string[], remote: string[]): string[] {
  return [...new Set([...local, ...remote])];
}

/** Adds to the front, or removes. */
export function toggleIn(list: string[], id: string): string[] {
  return list.includes(id) ? list.filter(x => x !== id) : [id, ...list];
}

/** Offer sign-in once, on reaching 2 saves, to someone not signed in. */
export function shouldOfferSignIn(count: number, signedIn: boolean, alreadyShown: boolean) {
  return count >= 2 && !signedIn && !alreadyShown;
}

// ── Browser state ─────────────────────────────────────────────────────

export interface AccountState {
  ids: string[];
  email: string | null;
  researchOk: boolean | null;  // null until read from the account
  promptOpen: boolean;
  promptSource: PromptSource;  // which words the prompt shows
  ready: boolean;              // false until this browser's list is read
  authKnown: boolean;          // false until Supabase says signed in or not
}

export type PromptSource = "second_save" | "saved_page" | "header";

const EMPTY: AccountState = {
  ids: [], email: null, researchOk: null, promptOpen: false, promptSource: "second_save", ready: false, authKnown: false,
};
let state = EMPTY;
let userId: string | null = null;
const listeners = new Set<() => void>();

function set(patch: Partial<AccountState>) {
  state = { ...state, ...patch };
  listeners.forEach(l => l());
}

function store(key: string, value: string | null) {
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch { /* private mode or full: the list just won't persist */ }
}
function read(key: string) {
  try { return localStorage.getItem(key); } catch { return null; }
}

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const accountsEnabled = URL_.includes("supabase.co");

let client: SupabaseClient | null = null;
function db() {
  if (!client && accountsEnabled) {
    client = createClient(URL_, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "", {
      auth: { flowType: "pkce", storageKey: "ns-auth", persistSession: true, detectSessionInUrl: true },
    });
  }
  return client;
}

// Pull the account's list and choice, merge this browser's list into it.
async function syncAccount(id: string) {
  const sb = db();
  if (!sb) return;
  const pending = read(PENDING_KEY);
  store(PENDING_KEY, null);

  const { data, error } = await sb.from("saved_cafes").select("cafe_id").eq("user_id", id);
  if (error) { console.error("[saved] load failed:", error.message); return; }
  const remote = data.map(r => r.cafe_id as string);
  const merged = mergeSaved(state.ids, remote);
  const missing = merged.filter(c => !remote.includes(c));
  if (missing.length) {
    const { error: e } = await sb.from("saved_cafes")
      .upsert(missing.map(cafe_id => ({ user_id: id, cafe_id })), { ignoreDuplicates: true });
    if (e) console.error("[saved] upload failed:", e.message);
  }
  store(LIST_KEY, JSON.stringify(merged));
  set({ ids: merged });

  if (pending != null) {
    track("signed_in", { research_ok: pending === "yes", saved: merged.length });
    await setResearchOk(pending === "yes");
  } else {
    const { data: prefs } = await sb.from("visitor_prefs").select("research_ok").eq("user_id", id).maybeSingle();
    set({ researchOk: prefs?.research_ok ?? false });
  }
}

let started = false;
/** Called once from the layout. */
export function startAccount() {
  if (started || typeof window === "undefined") return;
  started = true;
  startAnalytics();
  // Any page with ?reset-saves starts this browser over: no saves, and the
  // sign-in prompt can show again. For testing; it touches nothing in an account.
  const url = new URL(window.location.href);
  if (url.searchParams.has("reset-saves")) {
    store(LIST_KEY, null);
    store(PROMPT_KEY, null);
    url.searchParams.delete("reset-saves");
    window.history.replaceState(window.history.state, "", url);
  }
  set({ ids: parseSaved(read(LIST_KEY)), ready: true });

  // Another tab saved something.
  window.addEventListener("storage", e => { if (e.key === LIST_KEY) set({ ids: parseSaved(e.newValue) }); });

  const sb = db();
  if (!sb) return;
  sb.auth.onAuthStateChange((event, session) => {
    const user = session?.user ?? null;
    if (!state.authKnown) set({ authKnown: true });
    if (user && user.id !== userId) {
      userId = user.id;
      set({ email: user.email ?? null });
      // Supabase asks that no other call run inside this callback.
      setTimeout(() => void syncAccount(user.id), 0);
    } else if (!user && event === "SIGNED_OUT") {
      userId = null;
      set({ email: null, researchOk: null });
    }
  });
}

export function useAccount(): AccountState {
  return useSyncExternalStore(
    l => { listeners.add(l); return () => listeners.delete(l); },
    () => state,
    () => EMPTY,
  );
}

export function toggleSave(cafeId: string) {
  const ids = toggleIn(state.ids, cafeId);
  const saved = ids.includes(cafeId);
  store(LIST_KEY, JSON.stringify(ids));
  set({ ids });
  track(saved ? "cafe_saved" : "cafe_unsaved", { cafe_id: cafeId, saved_count: ids.length, signed_in: !!userId });

  const sb = db();
  if (sb && userId) {
    const q = saved
      ? sb.from("saved_cafes").upsert({ user_id: userId, cafe_id: cafeId }, { ignoreDuplicates: true })
      : sb.from("saved_cafes").delete().eq("user_id", userId).eq("cafe_id", cafeId);
    void q.then(({ error }) => { if (error) console.error("[saved] sync failed:", error.message); });
  }

  if (saved && accountsEnabled && shouldOfferSignIn(ids.length, !!userId, read(PROMPT_KEY) === "shown")) {
    store(PROMPT_KEY, "shown");
    // Let the heart fill and settle before the sheet rises.
    setTimeout(() => openSignIn("second_save"), 450);
  }
}

export function openSignIn(source: PromptSource) {
  track("signin_prompt_shown", { source });
  set({ promptOpen: true, promptSource: source });
}

export function closeSignIn() {
  track("signin_prompt_dismissed");
  set({ promptOpen: false });
}

export async function signInWithGoogle(researchOk: boolean) {
  const sb = db();
  if (!sb) return;
  track("signin_clicked", { research_ok: researchOk });
  store(PENDING_KEY, researchOk ? "yes" : "no");
  const { error } = await sb.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: window.location.href },
  });
  if (error) {
    store(PENDING_KEY, null);
    console.error("[saved] sign-in failed:", error.message);
  }
}

export async function setResearchOk(ok: boolean) {
  const sb = db();
  if (!sb || !userId) return;
  const prev = state.researchOk;
  set({ researchOk: ok });
  const { error } = await sb.from("visitor_prefs").upsert({
    user_id: userId, research_ok: ok, research_ok_at: new Date().toISOString(),
  });
  if (error) { console.error("[saved] opt-in failed:", error.message); set({ researchOk: prev }); return; }
  if (ok) void sendWelcomeEmail();
}

// The server sends the welcome email once per visitor, from needlespace19;
// if this call fails, scripts/send-welcome-emails.mjs sends it later.
async function sendWelcomeEmail() {
  const token = (await db()?.auth.getSession())?.data.session?.access_token;
  if (!token) return;
  await fetch("/api/welcome-email", { method: "POST", headers: { Authorization: `Bearer ${token}` } })
    .catch(() => { /* the catch-up job will send it */ });
}

export async function signOut() {
  await db()?.auth.signOut();
  track("signed_out");
}

/** Deletes the account (email, saved list, opt-in) for good, then signs out. */
export async function deleteAccount(): Promise<boolean> {
  const sb = db();
  if (!sb) return false;
  const { data } = await sb.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return false;
  const res = await fetch("/api/account", { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) return false;
  await sb.auth.signOut({ scope: "local" });
  return true;
}
