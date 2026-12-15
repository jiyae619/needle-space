import Link from "next/link";

export const metadata = { title: "Privacy — Needle Space" };

// Plain-language privacy note. Keep it in step with src/lib/analytics.ts and
// src/lib/saved.ts whenever what they collect changes.
export default function PrivacyPage() {
  return (
    <div className="max-w-2xl mx-auto px-4 py-8 pb-16">
      <article className="rc">
        <header className="rc-head">
          <p className="rc-where">Updated December 2026</p>
          <h1 className="rc-name">Privacy</h1>
        </header>

        <section className="rc-section">
          <h2 className="rc-h">Without signing in</h2>
          <p className="rc-note">
            Cafes you save are kept in your browser only. We count visits and clicks (for example, how many people
            save a cafe or tap Directions) with PostHog, without cookies and without knowing who you are.
          </p>
        </section>

        <section className="rc-section">
          <h2 className="rc-h">If you sign in with Google</h2>
          <p className="rc-note">
            We store your email address and the cafes you saved, so your list works on every device. We never see
            your Google password, contacts or anything else in your Google account.
          </p>
        </section>

        <section className="rc-section">
          <h2 className="rc-h">Emails</h2>
          <p className="rc-note">
            We only email you if you ticked the &ldquo;OK to email me&rdquo; box, and only about a short research
            chat and Needle Space coworking meetups. You can untick it any time on your Saved page. We never sell or
            share your email.
          </p>
        </section>

        <section className="rc-section">
          <h2 className="rc-h">Deleting your data</h2>
          <p className="rc-note">
            On your <Link href="/saved" className="underline underline-offset-4">Saved page</Link>, &ldquo;Delete my
            account&rdquo; removes your email, your saved list and your email choice for good.
          </p>
        </section>
      </article>
    </div>
  );
}
