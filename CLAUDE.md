# Needle Space — Laptop-Friendly Cafe Discovery for Seattle

## What This Is
A mobile-first web app that helps remote workers, students, and digital nomads find laptop-friendly cafes in Seattle metro (Seattle, Bellevue, Redmond, Kirkland). Think "Google Maps but only for cafes you can actually work from."

Live at https://needle-space.netlify.app. About 470 cafes in the catalog.

## Who's Building This
- Solo non-technical PM (Jiyae) making all product decisions
- Claude Code writes all the code
- Explain technical concepts in plain, non-jargon language
- When suggesting something, explain WHY briefly so Jiyae can make informed decisions

## Tech Stack
- **Framework:** Next.js 16 (App Router). Middleware lives in `src/proxy.ts` (Next 16 naming). Next 16 has breaking changes: before writing Next.js code, read the matching guide in `node_modules/next/dist/docs/`.
- **Database:** Supabase (PostgreSQL + pgvector), Supabase Storage bucket `cafe-photos`
- **Auth:** Optional Google sign-in for visitors (Supabase Auth), only to keep saved cafes across devices; everything else works signed out. `/admin` and `/api/admin/*` use HTTP Basic auth with `ADMIN_PASSWORD`, plus `ADMIN_USERNAME` when set (any username otherwise); 404 when the password is unset outside dev.
- **Maps:** Google Maps JavaScript API (browser key)
- **Cafe Data:** Google Places API, pulled only by pipeline scripts, never on user requests
- **AI:** Voyage-3 embeddings (search), Gemini 3.5 Flash-Lite (tagging + vision), LangGraph.js (tagging graph)
- **Styling:** Tailwind CSS
- **Hosting:** Netlify. Three stages:
  - every PR into `main` gets a Deploy Preview (`deploy-preview-<n>--needle-space.netlify.app`);
  - `main` is staging (`main--needle-space.netlify.app`);
  - the live site deploys from the `production` branch, released by a PR from `main` into `production`.
  Previews and staging use the live Supabase database. The GitHub Actions pipeline runs from `main`, so pipeline changes go live on merge; test them with the workflow's "Dry run" first.
- **Automation:** GitHub Actions: daily data pipeline, weekly eval, lint + typecheck + tests on every PR
- **Cost target:** $0/month using free tiers. Google Maps Platform has no $200 credit any more (since March 2025); each Places request type has its own free monthly allowance instead (e.g. 1,000 for "Place Details Enterprise + Atmosphere", which covers reviews and review summaries). Keep batch jobs inside those allowances.

## Scope
### Shipped
- Browse cafes on map + list view; cafe detail pages with workspace info and directions
- Multi-value filter chips: location, Wi‑Fi, noise, outlets, laptop policy, productivity, open now
- **Landing page (`/`, the Counter, Sept 2026):** an order sentence ("One [quiet] table, …") whose pills map onto /explore's filters (`src/lib/filter-url.ts`), a three.js paper cup that shows the order (`CounterCup.tsx`), and the top 12 matching cafes as tickets. It counts matches in the browser with `matchesFilters()` (the same rules as /explore) over compact rows (`src/lib/counter-rows.ts`).
- **Speed (Oct 2026):** `/` and `/explore` are cached pages (`revalidate = 300`), served by Netlify without a server function. Both ship the compact rows (week's hours, lat/lng, merged tags); nothing in them depends on the date, and the browser reads the clock on load. On /explore the chips filter in the browser; only typed text calls `/api/search`. /explore writes its URL with `history.replaceState` (Next's `router.replace` left the address bar unchanged on the cached page), and the header's See all / Map are plain links there. Design: calm sage/linen palette with a moss accent (no orange), Bricolage Grotesque site-wide, Martian Mono + Permanent Marker on the landing page (`src/app/fonts.ts`). Prototypes live in `html-previews/`.
- Natural-language search over Voyage-3 + pgvector, composed with chips in SQL (AI v1, 2026-04-30, see `docs/AI-PLAN-v1.md`)
- LangGraph tagging pipeline with confidence, grounded evidence quotes, and a vision gap-fill pass
- **September 2026 upgrade** (PRs #13–#18, see `docs/architecture.html`):
  - Human labels (`cafes.human_labels`) that outrank model tags everywhere; "why this tag" lines on cafe pages
  - `/admin` labeling and `/admin/visit` (Visit mode): phone page to record tags, a note and photos in person, mark visited, or hide non-work spots
  - Per-visitor search rate limit, similarity logging, private query log
  - Read-only MCP server at `/api/mcp` (search_cafes, get_cafe, list_neighborhoods)
  - Hybrid full-text + vector ranking (built, off behind `SEARCH_HYBRID`) and a v2 embedding text (built, off behind `EMBED_TEXT_VERSION`)
  - Cumulative before/after quality gate with history, weekly eval (tag accuracy vs human labels, search nDCG/MRR), tagging run traces

- **Saved cafes (Dec 2026):** ♡ Save on tickets and cafe pages, works signed out (browser only). After the 2nd save, a one-time prompt offers Google sign-in to sync the list (`saved_cafes`) with an unticked research opt-in (`visitor_prefs.research_ok`). Signed out, the header heart offers sign-in ("Welcome back") so returning visitors can bring their list to a new device; signed in, it opens `/saved`, which lists them and lets visitors sign out or delete their account. `?reset-saves` on any page clears this browser's saves and the once-only prompt (for testing). `/privacy` explains it. Code: `src/lib/saved.ts`, `src/components/Saved.tsx`.
- **Welcome email (Dec 2026):** when a signed-in visitor opts in, `/api/welcome-email` sends one welcome email from Gmail (`GMAIL_USER`, `GMAIL_APP_PASSWORD`) and stamps `visitor_prefs.welcome_sent_at`, so it is sent at most once. `.github/workflows/welcome-emails.yml` runs `scripts/send-welcome-emails.mjs` every 4 hours as a catch-up. Template: `src/lib/welcome-email.mjs`. Never greet by name (the privacy policy says the Google name isn't used).
- **Analytics (Dec 2026):** PostHog, cookieless, off unless `NEXT_PUBLIC_POSTHOG_KEY` is set (`src/lib/analytics.ts`). Events: `cafe_saved`/`cafe_unsaved` (with `saved_count`), `signin_prompt_shown`/`_dismissed`, `signin_clicked`, `signed_in`, `signed_out`; autocapture records Directions taps. Never send emails or account ids to PostHog.

### Out of Scope (still)
- Visitor profiles beyond the saved list and research opt-in
- Public user reviews, check-ins, ratings
- Personalized recommendations
- Cafe owner dashboard
- Notifications / gamification
- Chat UI / per-result LLM explanations / LLM re-ranking. Search must never call an LLM.
- Knowledge graph

## Data Strategy
- Store everything in Supabase. Never call Google on user requests.
- Work attributes (wifi, outlets, noise, laptop policy, seating) are the value-add. One merged value per attribute, in this order:
  1. `human_labels` (a person's check; "unknown" is never stored as a label)
  2. `*_llm` columns (text tagger, or vision where text said unknown)
  3. keyword columns (`scripts/analyze-reviews.mjs`), except noise: the keyword noise tag is never used as a fallback
  The merge exists in `src/lib/merge-tags.ts`, `scripts/_shared.mjs` and `match_cafes()` in SQL. Keep all three identical; `scripts/_shared.test.mjs` checks the JS copies against each other.
- Evidence must be about the cafe and explicit (Oct 2026, after Reddit posts about other cafes tagged 90 cafes). Allowed: its own Google reviews, its own website, Reddit text that names it (and the branch's area for a chain), Yelp's free-WiFi category. A text tag stands only with a grounded quote that names its category (`explicitQuotes` in `scripts/_shared.mjs`); otherwise it is stored as "unknown". Tavily's AI `answer` is never used. `tagging_confidence[attr].from` records where the quote came from, shown on the cafe page.
- Daily pipeline (`npm run pipeline`, `scripts/run-pipeline.mjs`): web research → LLM tagging → vision gap-fill → quality gate → finalize. The workflow first refreshes Places info, caches photos, and fetches reviews for new cafes.
  - New-cafe discovery (`fetch-cafes.mjs`) runs on the 1st of the month: the area grid, each full (20-result) search split into 4, plus Eastside spots; only cafe-like Google categories (`isCafeType`). About 190 searches of the 1,000 free. Its `--dry-run` bills to the cheaper Pro allowance.
  - The Places refresh re-checks at most 30 cafes a day, oldest first (`refreshTargets`), so it stays under 1,000 a month however big the catalog gets.
  - `analyze-reviews.mjs --refresh` (a workflow step) re-reads the 20 cafes whose reviews are oldest, so each comes round about monthly. A changed review or summary that mentions working there sets `reviews_changed_at`, which queues re-tagging. All its modes share 900 Google calls a month (`REVIEW_CALLS_PER_MONTH`, counted in `google_review_calls`).
  - `analyze-reviews-llm.mjs` tags; it does not embed. It reads reviews in a fixed order plus `google_review_summary`, selects cafes with `taggingReason()` in `scripts/_shared.mjs` (never tagged, or evidence newer than the tag), handles at most 100 a run for the Gemini free tier, and stops after 3 consecutive API failures.
  - `analyze-reviews.mjs --summaries-only` (manual; the refresh now does this daily) fills in Google's review summary for cafes without one that still have an unknown tag, most unknowns first, 100 a run. A new summary queues the cafe for re-tagging only if it mentions something about working there.
  - To save Gemini calls, the quote step only asks about attributes whose value changed (or whose old quote no longer checks out), skips the call when nothing changed, and uses the model's default "minimal" thinking.
  - `finalize-cafes.mjs` merges, scores and embeds once, 10 cafes per Voyage request (free tier: 3 requests and 10K tokens a minute), waits out 429s, and exits non-zero if any cafe fails.
  - `research-cafes.mjs` only re-tags a cafe when its evidence fingerprint changed.
- Evals: `evaluate-accuracy.mjs` (vs human labels; gates at 20+ labels), `evaluate-retrieval.mjs` (golden queries), `evaluate-tagging.mjs` (LLM vs keyword baseline, historical).
- Google Place IDs are the foreign key linking our data to Google's.
- Hidden cafes (`cafes.hidden`) stay in the table but are excluded from every public query, search, MCP and pipeline stage. 7-Eleven, McDonald's, ampm and Circle K are not cafes (`isNotACafe` in `scripts/_shared.mjs`): discovery skips them and `clean-cafe-list.mjs` hides them.
- A cafe's neighborhood is where it is, not which search found it: `neighborhoodFor()` in `scripts/_shared.mjs` (Eastside city, else Google's neighborhood when it is one of ours, else nearest area center). The area list is `AREAS` there and `NEIGHBORHOODS` in `src/lib/types.ts`; keep them in step.

## Secrets and Keys
- Exactly two Google keys: `GOOGLE_PLACES_SERVER_KEY` (scripts and GitHub Actions only, never `NEXT_PUBLIC_`, never stored in the database) and `NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY` (map only, restricted to the site's addresses). `GOOGLE_PLACES_API_KEY` and `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` are retired.
- `SUPABASE_SERVICE_ROLE_KEY` is server and script only.
- Never print secret values in logs or chat.

## Database Changes
- Migrations live in `supabase/migrations/` and are applied by hand in the Supabase SQL editor, in filename order.
- Make every migration idempotent (`if not exists`, `create or replace`) and end it with a check query that returns true/false per change.
- Automatic Data API grants are off on this project. Every new table, sequence or function needs an explicit `grant ... to service_role`. Give `anon` nothing it doesn't need.
- Run the migration before merging code that reads new columns, or the live site's queries fail. The `migrations-applied` PR check (`scripts/check-migrations-applied.mjs`) fails a PR whose migration files add tables, columns or functions the live database lacks.

## Code Conventions
- Keep it simple — this is an MVP, not an enterprise app
- Prefer fewer files over many small ones
- No premature abstractions or over-engineering
- Comments only where logic isn't obvious
- All UI must work well on mobile (375px width minimum)
- Select explicit columns (`CAFE_COLUMNS` in `src/lib/types.ts`), never `select("*")`: it ships the 1024-dim embedding to the browser
- Create Supabase clients lazily in API routes so `npm run build` works without secrets

## Key Commands
- Vibe keywords (discover, analyze, extract, human review, apply): follow the steps in `AGENTS.md`, which Claude does not load by itself.
- `npm run dev` — start local development server (falls back to sample data without Supabase env)
- `npm run build` — build for production
- `npm run preview` — build, then serve the finished site on :3000. Use this to check changes: it needs far less memory than `npm run dev` (this Mac has 8 GB). `npm run dev` caps Node at 1.5 GB so a runaway compile fails fast instead of filling swap.
- `npm run lint` and `npx tsc --noEmit` — lint and typecheck
- `npm test` — Vitest unit and route tests
- `npm run pipeline` — run the offline pipeline (`npm run pipeline -- --all` re-embeds every cafe; `-- --dry-run --limit 5` writes nothing)
- To test a branch's pipeline changes: Actions → Daily data pipeline → Run workflow → pick the branch → tick "Dry run"
- `npx supabase` — interact with Supabase locally
