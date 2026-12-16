import Link from "next/link";

export const metadata = {
  title: "Privacy Policy — Needle Space",
  description: "What Needle Space collects, why, who it is shared with, and how to delete it.",
};

// Keep this in step with what the code actually does: src/lib/analytics.ts
// (PostHog), src/lib/saved.ts (saved cafes, sign-in, opt-in), src/lib/search.ts
// and src/app/api/search/route.ts (search log, rate limit). Google's OAuth
// branding review reads this page.
const CONTACT = "needlespace19@gmail.com";
const UPDATED = "December 15, 2026";

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section className="rc-section pv" aria-labelledby={id}>
      <h2 className="rc-h" id={id}>{title}</h2>
      {children}
    </section>
  );
}

function Contact() {
  return <a href={`mailto:${CONTACT}`}>{CONTACT}</a>;
}

export default function PrivacyPage() {
  return (
    <div className="max-w-2xl mx-auto px-4 py-8 pb-16">
      <article className="rc">
        <header className="rc-head">
          <p className="rc-where">Effective {UPDATED}</p>
          <h1 className="rc-name">Privacy Policy</h1>
        </header>

        <Section id="pv-who" title="Who we are">
          <p>
            Needle Space (<a href="https://needle-space.netlify.app">needle-space.netlify.app</a>) is a free,
            independent website that helps people find laptop-friendly cafes in the Seattle area. It is run by one
            person in Seattle, Washington, USA. In this policy, &ldquo;we&rdquo; and &ldquo;us&rdquo; mean Needle
            Space.
          </p>
          <p>
            In short: you can use the whole site without an account. If you choose to sign in with Google, we keep
            your email address and the cafes you saved. We do not sell your information, show ads, or use your data
            to train AI models.
          </p>
        </Section>

        <Section id="pv-collect" title="What we collect">
          <h3>When you use the site without signing in</h3>
          <ul>
            <li>
              <b>Cafes you save.</b> Stored only in your own browser (its local storage), not on our servers.
            </li>
            <li>
              <b>Usage statistics.</b> We use PostHog to count page views and actions such as saving a cafe, opening
              the sign-in window, or tapping Directions. Each event includes the page, the cafe involved (if any),
              your browser and device type, and the approximate area derived from your IP address. We run PostHog in
              cookieless mode: it sets no cookies and tells visits apart with a one-way code that changes every day,
              so it cannot follow you across days or other websites. We never send PostHog your email or account.
            </li>
            <li>
              <b>Searches you type.</b> We store the text of searches, the filters used and the cafes returned, to
              improve search results. These are not linked to your account or name. To understand your search, its
              text is sent to Voyage AI, which turns it into numbers we can match against cafes.
            </li>
            <li>
              <b>IP address, briefly.</b> To stop abuse of search, we count searches per visitor per minute using a
              one-way scrambled (&ldquo;hashed&rdquo;) form of your IP address, never the address itself. Our
              hosting provider, Netlify, also keeps standard server logs.
            </li>
          </ul>

          <h3>When you sign in with Google</h3>
          <p>Signing in is optional and only keeps your saved cafes in sync across your devices. Google shares with us:</p>
          <ul>
            <li><b>Your email address</b>, used to identify your account and, only if you agree, to contact you.</li>
            <li>
              <b>Your name and profile picture</b> (part of Google&apos;s basic profile). Our sign-in provider stores
              them with your account, but we do not display or use them.
            </li>
          </ul>
          <p>We also store:</p>
          <ul>
            <li><b>Your saved cafes</b>, and when you saved them.</li>
            <li>
              <b>Your email choice:</b> whether you ticked &ldquo;OK to email me&rdquo;, and when. It is never ticked
              for you.
            </li>
          </ul>
          <p>
            We never see your Google password, and we do not ask for access to your contacts, Gmail, calendar, files
            or anything else in your Google account.
          </p>
        </Section>

        <Section id="pv-use" title="How we use it">
          <ul>
            <li>To run the site and keep your saved cafes on every device you sign in on.</li>
            <li>To understand which features help people and to improve cafe information and search.</li>
            <li>To prevent abuse, such as automated searching.</li>
            <li>
              Only if you ticked the box: to send you one welcome email right away, and to email you about a short
              research chat on how you find places to work and about Needle Space coworking meetups. Untick it any time on your{" "}
              <Link href="/saved">Saved page</Link> and we will stop.
            </li>
          </ul>
          <p>We do not use your information for advertising, and we do not sell, rent or trade it.</p>
        </Section>

        <Section id="pv-google" title="Google user data">
          <p>
            Needle Space&apos;s use and transfer of information received from Google APIs adheres to the{" "}
            <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener noreferrer">
              Google API Services User Data Policy
            </a>
            , including the Limited Use requirements. In particular, information from Google sign-in is used only to
            provide sign-in and saved-list syncing and, with your consent, the emails described above. It is not
            sold, not used for advertising, not used to train AI or machine-learning models, and not read by people
            except to send emails you agreed to, when you ask us for help, for security, or when the law requires it.
          </p>
        </Section>

        <Section id="pv-share" title="Who we share it with">
          <p>We use a few service providers to run the site. They handle data on our behalf:</p>
          <ul>
            <li><b>Supabase</b>: database and sign-in. Stores accounts, saved cafes, email choices and search logs.</li>
            <li><b>Netlify</b>: hosts the website.</li>
            <li><b>PostHog</b>: usage statistics, as described above.</li>
            <li><b>Voyage AI</b>: processes the text of searches.</li>
            <li><b>Gmail</b>: sends our emails (from needlespace19@gmail.com) to people who agreed to them.</li>
            <li>
              <b>Google</b>: Google sign-in, and Google Maps when you open the map view (Google receives your IP
              address and may set its own cookies when the map loads; see{" "}
              <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">Google&apos;s Privacy Policy</a>).
            </li>
          </ul>
          <p>
            Their servers may be outside your country, including in the United States. We may also disclose
            information if the law requires it or to protect the site and its users.
          </p>
        </Section>

        <Section id="pv-cookies" title="Cookies and local storage">
          <p>
            We do not use advertising or tracking cookies. The site uses your browser&apos;s local storage to keep
            your saved cafes and, if you sign in, your sign-in session. Clearing your browser&apos;s site data removes
            them from that browser.
          </p>
        </Section>

        <Section id="pv-keep" title="How long we keep it">
          <ul>
            <li>Your account, saved cafes and email choice: until you delete your account.</li>
            <li>Search logs: kept to improve search. They are not tied to you.</li>
            <li>Usage statistics: kept only as long as they are useful for understanding how the site is used.</li>
          </ul>
        </Section>

        <Section id="pv-choices" title="Your choices">
          <ul>
            <li>Use the site without signing in. Everything except syncing works.</li>
            <li>Untick &ldquo;OK to email me&rdquo; on your <Link href="/saved">Saved page</Link> at any time.</li>
            <li>
              <b>Delete your account</b> with &ldquo;Delete my account&rdquo; on your Saved page. This permanently
              removes your email, profile and saved list from our database right away.
            </li>
            <li>
              You can also remove Needle Space&apos;s access in your{" "}
              <a href="https://myaccount.google.com/connections" target="_blank" rel="noopener noreferrer">Google Account settings</a>.
            </li>
            <li>
              To ask what we hold about you, or for anything else about your data, contact <Contact />. We reply
              within 30 days.
            </li>
          </ul>
        </Section>

        <Section id="pv-security" title="Security">
          <p>
            Data is sent over encrypted connections (HTTPS). Each signed-in visitor can read and change only their own
            saved list and email choice; database rules enforce this. No system is perfectly secure, but we limit what
            we collect so there is little to lose.
          </p>
        </Section>

        <Section id="pv-children" title="Children">
          <p>
            Needle Space is not meant for children under 13, and we do not knowingly collect their information. If
            you believe a child has signed in, contact us and we will delete it.
          </p>
        </Section>

        <Section id="pv-changes" title="Changes to this policy">
          <p>
            If we change this policy, we will update it on this page and change the date at the top. If a change
            affects how we use your email, we will tell signed-in visitors before it takes effect.
          </p>
        </Section>

        <Section id="pv-contact" title="Contact">
          <p>Questions about privacy: <Contact />.</p>
        </Section>
      </article>
    </div>
  );
}
