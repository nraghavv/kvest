# Kvest

**Your preparation. Your pace. Your progress.**

Kvest is a free, student-first JEE (Main & Advanced) and NEET UG preparation platform: a curated question bank, a practice engine, a realistic mock-exam simulator, private analytics and a mistake book. It runs entirely on free tiers (Vercel + Supabase) with no paid AI or third-party services.

There is deliberately **no leaderboard, no rankings, no teacher/institution dashboard and no admin view of student performance**.

## Stack

Next.js 15 (App Router, Server Components, Server Actions) · TypeScript · Tailwind CSS v4 with a small shadcn-style component set · Lucide · Recharts · KaTeX (rendered on the server) · Supabase Postgres, Auth and Storage.

## Features

| Area | What's there |
| --- | --- |
| Auth | Sign up, log in, log out, password reset (email link), session refresh in middleware, protected routes, onboarding (target exam, start date, optional exam date), editable profile |
| Question bank | Subject → chapter → topic hierarchy stored in the DB, full-text search (or `KQ-000123` codes), filters (exam, difficulty, type), pagination, bookmarks, previous attempts, solution viewer, "practise selected" |
| Practice | Configurable sessions (exam, subject, chapter, topic, difficulty, type, count, unattempted / attempted / incorrect / bookmarked pools). Practice mode with optional instant feedback and retries; test mode with exam-style scoring at the end. Per-question timers. Every attempt is stored |
| Mock tests | Configurable exam templates (sections, duration, marking incl. partial marking). Full-length, subject-wise, chapter-wise, custom and a daily challenge. Timer, palette, save & next, mark for review, clear response, autosave, offline queue, refresh/resume, server-side deadline, auto-submit, idempotent submission, server-side evaluation, subject- and chapter-wise results, question review |
| Analytics | Totals, accuracy, correct/incorrect/unattempted, avg time, subject/chapter/difficulty accuracy, weekly trend, mock score progression, 14-day activity, streaks, deterministic weakness detection with actionable suggestions, first-vs-latest comparisons |
| Mistake book | Automatic collection of wrong answers, student-chosen classification, notes, revised flag, "fixed on retry" tracking, filters (subject/chapter/topic/date/type/status), bookmarks tab, revision sessions from mistakes / bookmarks / attempted / weak chapters |
| Content manager | `/admin` for content roles only: create/edit/delete questions with live LaTeX preview, image upload to Supabase Storage, solutions, publish workflow (draft → review → published), syllabus management, CSV bulk import with per-row validation, official mocks and exam-template editing |

## Built for scale (10k+ daily students)

* **Aggregates, not raw history.** `user_chapter_stats`, `user_chapter_first` and `daily_activity` are maintained by triggers, so the dashboard and analytics read a few dozen rows per student instead of thousands of attempts.
* **Question picking in Postgres.** `pick_practice_questions()` filters by exam/syllabus/pool and samples in the database (RLS applies).
* **Shared render cache.** Questions are rendered to KaTeX HTML once and cached across requests and students (`src/lib/question-cache.ts`), along with answer keys/solutions (server-only) and the syllabus. Admin edits invalidate the cache.
* **Cheap auth checks.** Sessions are verified from JWT claims (`getClaims`), the middleware only runs on app routes, and the landing page is fully static.
* **Lean mock autosave.** The exam screen only saves when answers or flags change, batching changes every 15 s, with an offline queue.
* Lists are paginated and sidebar links don't prefetch.

### Plans for 10k daily students

Free tiers are for development and small pilots. For ~10k daily students use **Vercel Pro** and **Supabase Pro**, and enable Supabase's asymmetric JWT signing keys (default on new projects) so session checks never call the Auth server. Watch *Usage* in both dashboards; the database grows by roughly 100–150 MB per day at that volume.

## Security model

* Row Level Security on every table. Students can read only their own sessions, attempts, mock attempts/responses, bookmarks, mistakes and activity.
* Answer keys (`question_answers`) and solutions (`question_solutions`) have **no student read policy**. Answers are evaluated on the server with the service role, after the session user is verified. Solutions are hidden for questions inside a student's running mock.
* Students cannot insert attempts directly (scores can't be forged); writes go through server actions that validate input with Zod.
* Mock timing is enforced on the server (deadline + 20 s grace); submission is claimed atomically so it can't be double-counted.
* Content roles live in `admin_roles`; `is_content_admin()` gates all content writes in RLS, and every admin server action calls `requireAdmin()`.

## Deploy (Vercel + Supabase, free)

1. **Import the repo in Vercel** (framework: Next.js; defaults are fine).
2. **Add Supabase**: Vercel project → *Storage* → *Create Database* → *Supabase* (Free) → connect to this project. This adds `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `POSTGRES_URL_NON_POOLING` and friends. (Or create a project at supabase.com and add the variables from `.env.example` yourself.)
3. Optional: add `ADMIN_EMAILS=you@example.com` to unlock `/admin` for your account.
4. **Redeploy.** `npm run build` runs `scripts/migrate.mjs` first, which applies `supabase/migrations/*.sql` once each (tracked in `public.kvest_migrations`) and grants admin to `ADMIN_EMAILS`.
5. In Supabase → *Authentication* → *URL Configuration*: set **Site URL** to your Vercel URL and add `https://<your-domain>/auth/callback` to **Redirect URLs** (needed for password-reset links).

Until Supabase is connected the landing page works and app routes redirect to `/setup`, which shows what is missing.

### Email

Sign-up does not need an email provider: accounts are created already-confirmed on the server. Password reset uses Supabase's built-in mailer, which is rate limited on the free tier; add custom SMTP in Supabase if you need more. Set `REQUIRE_EMAIL_CONFIRMATION=true` to require confirmation links instead.

## Local development

```bash
npm install
cp .env.example .env.local   # fill in your Supabase values
npm run db:migrate           # apply schema + sample data
npm run dev
```

Other scripts: `npm run typecheck`, `npm test` (scoring + analytics unit tests), `npm run build`.

## Data

`supabase/migrations/`:

* `0001_schema.sql` — tables, indexes, triggers (profile creation, question codes, mistake-book + daily-activity sync) and RLS policies.
* `0002_storage.sql` — public `question-images` bucket, admin-only writes.
* `0003_seed_syllabus.sql` — JEE/NEET subjects, chapters, topics and three editable exam templates.
* `0004_seed_sample_questions.sql` — ~57 **original sample questions** (labelled "Kvest sample (not a PYQ)") and three short sample mocks for development. Real previous-year questions must come from verified, appropriately authorised material.

Exam patterns change: edit templates in `/admin/mocks` rather than in code. Add schema changes as new numbered migration files; applied files are never re-run.

## Making yourself an admin

Set `ADMIN_EMAILS` and redeploy/sign in, or run in the Supabase SQL editor:

```sql
insert into public.admin_roles (user_id, role)
select id, 'admin' from auth.users where email = 'you@example.com';
```
