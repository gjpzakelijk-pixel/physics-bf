# Physics BF — AI personal trainer

**Live app:** [form-ai-beryl.vercel.app](https://form-ai-beryl.vercel.app) · installable on iPhone as a PWA

![Physics BF screens](docs/screenshots/hero.jpg)

Physics BF builds a personalised, multi-week workout program from a short onboarding and keeps adapting it to the user's feedback, recovery and **other sports**. For example, a boxer who trains Monday, Wednesday and Friday gets gym sessions on the other days, with extra core and pulling work and less volume so they stay fresh for the ring.

## Highlights

- **Personalised program generator.** Goals, experience, schedule, equipment, muscle priorities, exercise likes/dislikes and physical limitations become a 4-week mesocycle with a deload week, fitted to the available minutes.
- **Sport-aware planning.** Main sport and other sports (days and intensity) decide which days you go to the gym, which template lands on which day, how much total volume you get and which exercises are emphasised.
- **Safety first.** Physical limitations are hard rules enforced by a deterministic engine. Neither the rule-based coach nor the live AI can override them. Pain reports never lead to heavier training.
- **Guided workout mode.** Animated SVG exercise demos, anatomical muscle map, set logging, rest timer, skip/replace/add exercise, pause/resume, autosave.
- **Adaptive coach.** Post-workout feedback leads to explained, opt-in program changes. The chat coach can shorten, ease, refocus or reschedule workouts, and the user confirms every change.
- **Progress analytics.** Body weight, estimated 1RM, volume, consistency, muscle-group frequency, personal records and private progress photos.
- **Multi-user.** Email/password accounts on Supabase with row-level security, so every user only ever sees their own data. Data export and deletion are built in.
- **Bilingual.** English and Dutch, with a scalable translation layer.

| Onboarding | Program logic | Technique |
|---|---|---|
| ![](docs/screenshots/02-sports.jpg) | ![](docs/screenshots/05-why.jpg) | ![](docs/screenshots/07-technique.jpg) |

## Tech stack

Next.js 15 (App Router) · TypeScript · Tailwind CSS v4 · Framer Motion · Recharts · Supabase (Auth, Postgres, Storage, RLS) · Zod · PWA · Vercel

## Engineering notes

- **Domain logic is pure TypeScript** (`src/lib/engine`) with no React dependency, so it can be tested on its own. **66 automated tests** cover every goal × 2–6 training days, equipment setups, every physical restriction, exclusions, sports scheduling, progression and adaptation (`npm test`).
- **AI is constrained, not trusted.** The live AI coach returns structured JSON validated with Zod, and every proposed action is re-checked by the deterministic safety rules before the user can apply it. Without an API key a rule-based coach answers, clearly labelled as *simulated*.
- **Persistence behind an interface.** A `Repository` abstraction lets the same UI run on browser storage (local/demo mode) or Supabase.
- **Security.** Owner-only RLS on every table, no client-writable subscription fields, private photo bucket with signed URLs, secrets only on the server.

## About this project

I designed and built Physics BF as a product owner working with an AI pair-programmer (Claude). I defined the product, features, design direction and sport-specific requirements. I also tested the app with real users (family) and handled deployment (Vercel, Supabase). The code, schema and tests in this repository were produced and iterated on in that collaboration.

## Run it locally

```bash
npm install
cp .env.example .env.local   # leave empty for local demo mode
npm run dev                  # http://localhost:3000
npm test
```

Supabase setup: apply `supabase/migrations/*.sql` and `supabase/seed.sql`, then set the variables from `.env.example`.

## Architecture

```
src/
  lib/engine/        Pure TypeScript domain logic (no React, fully unit-tested)
    exercises.ts       Validated exercise database (79 exercises, EN/NL, instructions, breathing, mistakes, demo pose)
    safety.ts          Deterministic hard rules: restrictions, exclusions, equipment, volume/RPE caps, pain detection
    generator.ts       Rule-based program generator (split, style, slots, dosing, time fitting, 4-week mesocycle + deload)
    replace.ts         Smart replacement (movement pattern + muscles + reason + safety)
    progression.ts     Conservative overload suggestions, e1RM, PRs
    adapt.ts           Feedback analysis → explained proposals; applyActions() with final safety pass
    coach.ts           Rule-based coach (intent → explanation + proposal)
  lib/store/         AppProvider (React state) + Repository interface (LocalRepository / SupabaseRepository)
  lib/i18n/          Flat dictionaries (en, nl). Add a locale = add a file + one line in LOCALES
  lib/plan.ts        Free/Premium feature gates (payments off ⇒ everyone gets Premium "beta")
  components/        Onboarding, Dashboard, Training, WorkoutMode, Replace/Feedback sheets, Coach, Progress, Profile,
                     ExerciseDemo (parametric SVG animation) and MuscleMap (anatomical highlight)
  ui/                Design primitives + single import points for icons, motion and charts
  app/               Next.js routes: page, auth callback, /api/coach, /api/account/{export,delete}, /api/stripe/*
supabase/            Migration (tables, RLS, storage policies, triggers) and generated seed
tests/               Engine tests: every goal × 2–6 days, equipment setups, every restriction, exclusions, progression, adaptation, coach
```

### Safety model

1. **The generator can only pick from the exercise database.** Nothing is invented.
2. `safety.checkExercise()` runs on every candidate: from the generator, a replacement, the rule coach and live AI proposals. Restrictions (`no_overhead`, `no_deep_knee_flexion`, …), "cannot perform" exclusions and *Never* preferences are hard constraints.
3. Live AI receives only the allowed exercise ids, returns structured JSON (`zod`-validated), and every action is re-validated on the server and again in `applyActions()`.
4. Pain or red-flag messages are answered by deterministic text (stop, don't train through pain, see a professional) and never produce program changes. No diagnosis or rehab advice.
5. Load only increases when the top of the rep range was hit **and** feedback shows acceptable difficulty, good recovery and no discomfort. Completing a workout alone never increases intensity.
6. Every change is a proposal with reasons, applied only after confirmation and logged in `program.adjustments`.

### Exercise demonstrations

Each exercise maps to a parametric pose (`components/exercise/poses.ts`), rendered as an animated SVG athlete with start/end positions, highlighted working limbs, play/pause/replay and an anatomical muscle map. All demos are honestly marked **"Illustrative animation — not yet verified by a coach"** (`demo.verified=false`). Once a coach reviews a demo, or a licensed video is added (`exercises.demo_media_path`), set `verified: true`.

### Security & privacy

- RLS on every user table (owner-only). Plan/subscription columns can't be updated by users.
- Progress photos live in a **private** bucket under `<uid>/…`, accessed with short-lived signed URLs.
- API keys exist only server-side (`ANTHROPIC_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, Stripe).
- Data export (`/api/account/export`) and permanent deletion (`/api/account/delete`) are in **Profile**.
- Security headers in `next.config.mjs`. Zod validation on profile input and API bodies.

### Monetisation (prepared)

`lib/plan.ts` defines the features (`adaptive_coach`, `unlimited_adjustments`, `advanced_analytics`, `smart_replacements`, …). With `NEXT_PUBLIC_PAYMENTS_ENABLED=false` (the default), all users get Premium. To launch, set it to `true`, add the Stripe keys and prices, and point a Stripe webhook at `/api/stripe/webhook`. Checkout is at `POST /api/stripe/checkout`.

### Seed data

**Profile → Developer → Load demo history** inserts 3 weeks of sample workouts. Their ids are tracked in `seedSessionIds` (and prefixed `seed-`), so they're kept apart from real data and removed in one tap. The adaptive trainer ignores them.

## Deployment checklist

- [ ] Supabase project, migration + seed applied, auth redirect URLs set
- [ ] Env vars on the host (Vercel recommended); service role and AI keys **not** prefixed `NEXT_PUBLIC_`
- [ ] `npm test` and `npm run build` pass
- [ ] Have a qualified coach review the exercise demos and instructions, then mark them verified
- [ ] Privacy policy & terms, including the health-data notice
- [ ] Enable payments when ready


## Sports Performance (v2)

- **50 sports** in one data file (`src/lib/engine/performance/catalog.ts`) with positions/disciplines, energy system and weighted athletic qualities — add a sport by adding one entry.
- **49 athletic qualities** in 5 groups; **213 validated exercises** with qualities, impact level, regressions/progressions and safety notes (no invented exercises; unverified animations show a placeholder).
- **Hybrid generator**: rules + exercise database + personalisation. Session order: warm-up → dynamic mobility → activation → reaction/coordination → speed/power → strength → sport-specific → conditioning → cool-down.
- **Periodisation** for 4–52 weeks (base → strength → power → sport-specific, 3:1 deloads, in-season maintenance), **taper** around A/B competitions and priming/light days around weekly match days.
- **Athletic testing** (21 protocols) with measured / manual / estimated labels and transparent, self-referenced radar scores.
- **10 interactive drills** (reaction tap, colour go/no-go, directional, tracking, hand-eye, memory, footwork, audio, boxing rounds, football commands).
- Tests: `npm test` covers all 50 sports, positions, goals, limited equipment, sport combinations, tapering and coach intents.
