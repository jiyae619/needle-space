"use client";

// What visitors see of saving: the Save button on tickets and cafe pages, the
// header's Saved link, and the sign-in prompt offered after the 2nd save.
// State and sync live in src/lib/saved.ts; the /saved list is
// src/app/saved/SavedClient.tsx.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Heart } from "@phosphor-icons/react";
import {
  accountsEnabled, closeSignIn, openSignIn, signInWithGoogle, startAccount, toggleSave, useAccount,
} from "@/lib/saved";

export function SaveButton({ cafeId, name, big = false }: { cafeId: string; name: string; big?: boolean }) {
  const { ids } = useAccount();
  const saved = ids.includes(cafeId);
  return (
    <button
      type="button"
      onClick={() => toggleSave(cafeId)}
      aria-pressed={saved}
      aria-label={saved ? `Remove ${name} from saved` : `Save ${name}`}
      className={big ? "rc-btn sv-btn-big" : "sv-btn"}
    >
      <Heart weight={saved ? "fill" : "bold"} size={big ? 16 : 13} aria-hidden="true" />
      <span>{saved ? "Saved" : "Save"}</span>
    </button>
  );
}

// Signed out (on a new device, say), the heart offers sign-in first, so a
// returning visitor can bring back their list. Signed in, it opens /saved.
export function SavedNavLink() {
  const { ids, email, authKnown } = useAccount();
  const offerSignIn = accountsEnabled && authKnown && !email;
  return (
    <Link
      href="/saved"
      className="ns-chip gap-1"
      aria-label={`Saved cafes (${ids.length})`}
      onClick={e => { if (offerSignIn) { e.preventDefault(); openSignIn("header"); } }}
    >
      <Heart weight={ids.length ? "fill" : "bold"} size={13} aria-hidden="true" />
      {ids.length > 0 && <span>{ids.length}</span>}
    </Link>
  );
}

/** Mounted once in the layout: starts sync and analytics, shows the prompt. */
export function AccountRoot() {
  const { promptOpen } = useAccount();
  // Stays mounted for the exit animation after the prompt is closed.
  const [shown, setShown] = useState(false);
  useEffect(() => startAccount(), []);
  if (promptOpen && !shown) setShown(true);
  return shown ? <SignInPrompt closing={!promptOpen} onGone={() => setShown(false)} /> : null;
}

const EXIT_MS = 220;

const COPY = {
  growing: {
    eyebrow: "Your list is growing",
    title: "Keep it on every device",
    body: "Your saved cafes live only in this browser right now. Sign in with Google and they follow you to your phone, laptop, anywhere.",
  },
  returning: {
    eyebrow: "Your saved cafes",
    title: "Welcome back",
    body: "Sign in with Google to see the cafes you saved, on this device and every other one.",
  },
};

function SignInPrompt({ closing, onGone }: { closing: boolean; onGone: () => void }) {
  const { promptSource, ids } = useAccount();
  const fromHeader = promptSource === "header";
  const copy = fromHeader ? COPY.returning : COPY.growing;
  const [researchOk, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const sheet = useRef<HTMLDivElement>(null);
  useEffect(() => {
    sheet.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeSignIn(); };
    window.addEventListener("keydown", onKey);
    // No page scrolling behind the sheet.
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = overflow; };
  }, []);
  useEffect(() => {
    if (!closing) return;
    const t = setTimeout(onGone, EXIT_MS);
    return () => clearTimeout(t);
  }, [closing, onGone]);
  return (
    <div className={`sv-scrim${closing ? " is-closing" : ""}`} onClick={e => { if (e.target === e.currentTarget) closeSignIn(); }}>
      <div ref={sheet} tabIndex={-1} className="sv-sheet" role="dialog" aria-modal="true" aria-labelledby="sv-title">
        <p className="rc-h">{copy.eyebrow}</p>
        <h2 id="sv-title" className="sv-title">{copy.title}</h2>
        <p className="sv-body">{copy.body}</p>
        <label className="sv-check">
          <input type="checkbox" checked={researchOk} onChange={e => setOk(e.target.checked)} />
          <span>
            OK to email me about a 10-minute chat on how I find places to work. As thanks, you&apos;ll join as an
            early member of the Needle Space community: coworking meetups at great cafes.
          </span>
        </label>
        <button type="button" className="rc-btn rc-btn-primary sv-wide" disabled={busy}
          onClick={() => { setBusy(true); void signInWithGoogle(researchOk); }}>
          {busy ? "Opening Google…" : "Sign in with Google"}
        </button>
        {fromHeader && ids.length > 0 ? (
          <Link href="/saved" className="rc-btn sv-wide" onClick={closeSignIn}>
            See the {ids.length} saved on this device
          </Link>
        ) : (
          <button type="button" className="rc-btn sv-wide" onClick={closeSignIn}>Not now</button>
        )}
        <p className="rc-fine">
          We get your email and your saved list, nothing else. <Link href="/privacy" className="underline underline-offset-2">Privacy</Link>
        </p>
      </div>
    </div>
  );
}
