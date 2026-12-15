"use client";

// What visitors see of saving: the Save button on tickets and cafe pages, the
// header's Saved link, and the sign-in prompt offered after the 2nd save.
// State and sync live in src/lib/saved.ts; the /saved list is
// src/app/saved/SavedClient.tsx.
import Link from "next/link";
import { useEffect, useState } from "react";
import { Heart } from "@phosphor-icons/react";
import { closeSignIn, signInWithGoogle, startAccount, toggleSave, useAccount } from "@/lib/saved";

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

export function SavedNavLink() {
  const { ids } = useAccount();
  return (
    <Link href="/saved" className="ns-chip gap-1" aria-label={`Saved cafes (${ids.length})`}>
      <Heart weight={ids.length ? "fill" : "bold"} size={13} aria-hidden="true" />
      {ids.length > 0 && <span>{ids.length}</span>}
    </Link>
  );
}

/** Mounted once in the layout: starts sync and analytics, shows the prompt. */
export function AccountRoot() {
  const { promptOpen } = useAccount();
  useEffect(() => startAccount(), []);
  return promptOpen ? <SignInPrompt /> : null;
}

function SignInPrompt() {
  const [researchOk, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeSignIn(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div className="sv-scrim" onClick={e => { if (e.target === e.currentTarget) closeSignIn(); }}>
      <div className="sv-sheet gs-popover" role="dialog" aria-modal="true" aria-labelledby="sv-title">
        <p className="rc-h">Your list is growing</p>
        <h2 id="sv-title" className="sv-title">Keep it on every device</h2>
        <p className="sv-body">
          Your saved cafes live only in this browser right now. Sign in with Google and they follow you to your phone,
          laptop, anywhere.
        </p>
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
        <button type="button" className="rc-btn sv-wide" onClick={closeSignIn}>Not now</button>
        <p className="rc-fine">
          We get your email and your saved list, nothing else. <Link href="/privacy" className="underline underline-offset-2">Privacy</Link>
        </p>
      </div>
    </div>
  );
}
