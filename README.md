# Kvest

**Your preparation. Your pace. Your progress.**

Kvest is a free, student-first JEE (Main & Advanced) and NEET UG preparation platform: a curated question bank, a practice engine, a realistic mock-exam simulator, private analytics and a mistake book.

It is built to serve **~10,000 students a day on free plans only** (Vercel Hobby or Cloudflare Pages + Supabase Free), with no paid AI or third-party services. There is deliberately **no leaderboard and no rankings between students**. Admins get a separate admin panel (`/admin`) with full access: every student's results, mock results, password resets and account management, plus all content tools.

## Architecture (zero-cost by design)

```
Browser ── static HTML/JS + question bank JSON ──▶ CDN (Vercel / Cloudflare Pages)
   │
   └── supabase-js ──▶ Supabase (Auth + Postgres)
                         ├─ Row Level Security on every table
                         └─ Postgres functions do all grading, mock timing and scoring
```

* **No server functions.** Next.js builds to a static export, so page views cost nothing on the host.
* **Question bank on the CDN.** `scripts/export-content.mjs` writes published questions, the syllabus and exam templates to `public/content/*.json` at build time. Answer keys and solutions are **not** exported.
* **Grading in Postgres.** `supabase/migrations/0005_functions.sql` contains security-definer functions (`submit_answer`, `submit_test_session`, `start_mock`, `save_mock`, `submit_mock`, `get_overview`, …). They identify the caller with `auth.uid()`, check ownership, validate mock deadlines on the server clock, and never reveal an answer key before the student has answered (or while the question is in their running mock).
* **Compact student data** so a 500 MB database holds tens of thousands of students: per-chapter aggregates, first/last-5 trend bitmasks, a per-student bitset of attempted questions, small JSON blobs for sessions and mocks, a capped mistake book, and ~4 months of daily activity.
* **Small payloads.** The dashboard and analytics load from one `get_overview()` call (~5 KB). Solutions are fetched only when a student taps “Show solution”. Mock autosave only sends changes.

## Features

| Area | What's there |
| --- | --- |
| Auth | Sign up, log in, log out, password reset, persistent sessions, protected routes, onboarding (target exam, start date, optional exam date), editable profile |
| Question bank | Subject → chapter → topic hierarchy, search (text, tags or `KQ-000123` codes), filters, pagination, bookmarks, last-attempt status, solution viewer, “practise selected” |
| Practice | Sessions by exam, subject, chapter, topic, difficulty, type, count and pool (unattempted / attempted / incorrect / bookmarked). Practice mode with optional instant feedback and retries; test mode with exam-style scoring |
| Mock tests | Configurable templates (sections, duration, marking incl. partial marking). Full-length, subject-wise, chapter-wise, custom and a daily challenge. Timer, palette, save & next, mark for review, clear response, autosave with offline queue, refresh/resume, server-side deadline, auto-submit, idempotent submission, subject/chapter breakdown and question review |
| Analytics | Totals, accuracy, correct/incorrect/unattempted, avg time, subject/chapter/difficulty accuracy, weekly trend, mock score progression, activity and streaks, deterministic weakness detection with actionable suggestions, first-vs-latest comparisons |
| Mistake book | Automatic collection, student-chosen classification, notes, revised flag, “fixed on retry”, filters, bookmarks tab, revision sessions from mistakes / bookmarks / attempted / weak chapters |
| Content manager | `/admin` for content roles only: questions with live LaTeX preview, images (Supabase Storage), solutions, draft → review → published, syllabus management, CSV import, a **mock builder** (hand-pick questions incl. PYQs, or auto-generate by *hotness*), template editing, and **Rebuild site now** (refreshes the static bank via a deploy hook) |

## Set up (free)

1. **Import the repo** into Vercel (framework: Next.js — the static export is detected automatically).
   Kvest runs on **Vercel and Cloudflare Pages at the same time**, from the same repo. Use Cloudflare Pages as the address you give students (static requests and bandwidth are free and unlimited there) and keep Vercel for previews and as a backup.
   *Cloudflare Pages setup:* Workers & Pages → Create → Pages → Connect to Git → `kvest`. Framework preset **None**, build command `npm run build`, output directory `out`, production branch `main`. Add the same environment variables as Vercel: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `POSTGRES_URL_NON_POOLING` (needed to export the question bank at build time). Node version comes from `.nvmrc`.
   *Rebuild both on publish:* create a deploy hook on each host and paste both URLs, comma separated, in `/admin` → Mocks & publishing.
2. **Create the database.** Vercel project → *Storage* → *Create Database* → *Supabase* (Free) → connect it. (Or create a project at supabase.com and set the variables from `.env.example`.)
3. **Turn off email confirmation (required).** Supabase → *Authentication* → *Sign In / Providers* → *Email* → disable **Confirm email**, and keep **Allow new users to sign up** on. Students register with **their own email or a username**, plus a password, and are signed in immediately; Kvest never sends email. (Internally, username accounts use `<username>@users.kvest-ochre.vercel.app` because Supabase needs an email field. Never change that domain once students exist.)
4. Forgotten passwords: there is no email reset. An admin resets them in `/admin` → *Reset a student's password*; students can change their own password in Settings.
5. Make yourself admin: add `ADMIN_EMAILS=your_username` (comma separated; usernames or emails) in your host's environment variables, then sign up with that username.
6. **Redeploy.** The build applies `supabase/migrations/*.sql` (tracked in `public.kvest_migrations`), exports the question bank, and builds the site.

### Publishing new questions

The student-facing bank is regenerated at build time. After publishing questions in `/admin`:

* Create a **Deploy Hook** (Vercel → *Settings* → *Git* → *Deploy Hooks*), paste it once in **Content manager → Mocks & publishing**, then click **Rebuild site now** whenever you want changes to go live. The hook URL is stored privately in the database and called with `pg_net`.
* Or simply redeploy from the Vercel dashboard.

### Building official mocks

**Content manager → Mocks & publishing → New mock.** Choose the exam and pattern, then either:

* **Pick questions** — search and filter the whole bank (PYQs only, year, chapter, difficulty, type, “not in other mocks”), preview each question with its answer, and add it; or
* **Auto (hotness)** — set questions per section and a difficulty mix, optionally limit chapters, and generate.

*Hotness* is computed from your own PYQs: each PYQ counts 1 for the latest exam year and 0.8× for every year older. A chapter's (and topic's) hotness is its share of that weight relative to the hottest chapter in the same subject. A question scores `50% chapter + 25% topic + 25% its own PYQ recency`. Auto mode splits each section across chapters in proportion to chapter hotness (D'Hondt, so colder chapters still appear), then draws questions weighted by score, steered to the difficulty mix and away from questions already used in other mocks. Every pick can be previewed, swapped (🔀) or removed before saving.

A mock can be published only when all its questions are published *and* on the student site (i.e. included in the last rebuild). Mocks that students have attempted keep their question list; duplicate them to make changes.

## Capacity on free plans (estimates)

| Limit | Free allowance | Kvest usage per active student-day |
| --- | --- | --- |
| Host bandwidth | Vercel 100 GB/mo · Cloudflare Pages unlimited | ~150–300 KB (JS is cached; question JSON per chapter) |
| Host functions | — | none |
| Supabase egress | 5 GB/mo | ~10–20 KB (overview + grading + saves) |
| Supabase database | 500 MB | ~10 KB per registered student |
| Supabase API requests | unlimited | ~30–100 |

Around 10k daily students sits near the Supabase egress ceiling, so watch *Usage* in the Supabase dashboard; at that point moving the static site to **Cloudflare Pages** (unlimited bandwidth) removes the host limit. Note that free Supabase projects pause after a week with no activity, and Vercel Hobby is for non-commercial use.

## Development

```bash
npm install
cp .env.example .env.local     # fill in your Supabase values
npm run db:migrate             # apply migrations + sample data
npm run content                # export the question bank to public/content
npm run dev
```

* `npm run typecheck` · `npm test` (analytics unit tests) · `npm run build`
* `psql "$DATABASE_URL" -f supabase/tests/smoke.sql` — grading, mocks and RLS isolation checks (rolls back).

## Data

`supabase/migrations/`

* `0001_schema.sql` — tables, compact student storage, triggers and RLS.
* `0002_storage.sql` — public `question-images` bucket, admin-only writes.
* `0003_seed_syllabus.sql` — JEE/NEET syllabus and three editable exam templates.
* `0004_seed_sample_questions.sql` — ~57 **original sample questions** (labelled “Kvest sample (not a PYQ)”) and three short sample mocks. Real previous-year questions must come from verified, appropriately authorised material.
* `0005_functions.sql` — grading, practice, mock, overview and admin functions.

Exam patterns change: edit templates in `/admin` rather than in code. Add schema changes as new numbered migrations; applied files are never re-run.
