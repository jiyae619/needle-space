"use client";

// The /saved list: tickets for the cafes this visitor saved, plus sign-in,
// the research opt-in, sign out and account deletion.
import Link from "next/link";
import { useMemo, useState } from "react";
import Ticket from "@/components/Ticket";
import { decodeRow, type CounterRow } from "@/lib/counter-rows";
import { seattleNow } from "@/lib/open-now";
import { accountsEnabled, deleteAccount, openSignIn, setResearchOk, signOut, useAccount } from "@/lib/saved";

const DATE_FMT: Intl.DateTimeFormatOptions = { hour: "numeric", minute: "2-digit" };

export default function SavedClient({ rows, photoBase }: { rows: CounterRow[]; photoBase: string }) {
  const { ids, email, researchOk, ready } = useAccount();
  // Tickets only render in the browser (the list is there), so its clock is right.
  const [now] = useState(seattleNow);
  const byId = useMemo(() => new Map(rows.map(r => [r[0], r])), [rows]);
  const cafes = ids.flatMap(id => { const r = byId.get(id); return r ? [decodeRow(r, photoBase)] : []; });
  const clock = now.toLocaleTimeString("en-US", DATE_FMT);
  const [deleting, setDeleting] = useState(false);

  return (
    <>
      <section className="gs-browse-head">
        <div className="max-w-7xl mx-auto pt-6 sm:pt-8 px-4 pb-8">
          <p className="gs-browse-eyebrow">Saved · your rotation</p>
          <h1 className="gs-browse-title">
            {!ready ? "Your saved spots." : cafes.length ? `${cafes.length} saved spot${cafes.length === 1 ? "" : "s"}.` : "Nothing saved yet."}
          </h1>

          {accountsEnabled && ready && (email ? (
            <div className="sv-account">
              <p className="rc-fine">Signed in as {email}. Your list is on every device you sign in on.</p>
              <label className="sv-check">
                <input type="checkbox" checked={!!researchOk} disabled={researchOk == null}
                  onChange={e => void setResearchOk(e.target.checked)} />
                <span>OK to email me about a 10-minute chat and early Needle Space coworking meetups.</span>
              </label>
              <div className="flex gap-4 flex-wrap">
                <button type="button" className="sv-link" onClick={() => void signOut()}>Sign out</button>
                <button type="button" className="sv-link" disabled={deleting} onClick={async () => {
                  if (!confirm("Delete your account? Your email and the saved list in your account are removed for good. This browser keeps its copy.")) return;
                  setDeleting(true);
                  if (!(await deleteAccount())) alert("Couldn't delete the account. Please try again.");
                  setDeleting(false);
                }}>{deleting ? "Deleting…" : "Delete my account"}</button>
              </div>
            </div>
          ) : (
            <div className="sv-account">
              <p className="rc-fine">
                {cafes.length > 0 ? "This list lives only in this browser." : "Saved cafes on another device? Sign in to see them here."}
              </p>
              <button type="button" className="rc-btn rc-btn-primary sv-inline" onClick={() => openSignIn("saved_page")}>
                {cafes.length > 0 ? "Keep it on every device" : "Sign in with Google"}
              </button>
            </div>
          ))}
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 pb-16">
        {ready && cafes.length === 0 ? (
          <p className="rc-note py-8">
            Tap <b>♡ Save</b> on any cafe to build your rotation. <Link href="/explore" className="underline underline-offset-4">See all cafes</Link>
          </p>
        ) : (
          <ol className="ct-wall is-grid gs-tickets">
            {cafes.map(c => (
              <Ticket key={c.id} cafe={c} now={now} clock={clock} href={`/cafe/${c.id}?from=${encodeURIComponent("/saved")}`} />
            ))}
          </ol>
        )}
      </div>
    </>
  );
}
