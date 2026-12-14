// AI coach endpoint. Live AI runs ONLY on the server (API key never reaches the browser).
// Without ANTHROPIC_API_KEY the deterministic rule-based coach answers, clearly labelled as simulated.
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { coachRespond, type CoachContext } from '@/lib/engine/coach';
import { EXERCISES, getExercise } from '@/lib/engine/exercises';
import { allowedExercises, isAllowed, isRedFlag, mentionsPain } from '@/lib/engine/safety';
import type { CoachAction } from '@/lib/engine/adapt';
import type { Profile, Program, Session, Weekday } from '@/lib/engine/types';
import { CoachActionSchema, ProfileSchema } from '@/lib/validation';
import { supabaseConfigured } from '@/lib/supabase/config';
import { supabaseServer } from '@/lib/supabase/server';

export const runtime = 'nodejs';

const Body = z.object({
  message: z.string().trim().min(1).max(600),
  locale: z.enum(['en', 'nl']),
  context: z.object({
    profile: ProfileSchema,
    program: z.any(),          // engine-generated structure; only ids are trusted after re-validation
    sessions: z.array(z.any()).max(20),
    todayId: z.string().nullable(),
    currentWeek: z.number().int().min(1).max(52),
    todayWeekday: z.number().int().min(0).max(6),
    // Measured-data facts computed on the device (no raw GPS/health data is sent). Only present with the user's consent.
    insights: z.array(z.object({ key: z.string().max(60), params: z.record(z.string(), z.union([z.string().max(120), z.number()])).optional() })).max(20).optional(),
    activitySummary: z.record(z.string().max(40), z.union([z.number(), z.string().max(40), z.null()])).optional(),
  }),
});

const LiveOut = z.object({
  reply: z.string().max(2000),
  proposal: z.object({ summary: z.string().max(200), reason: z.string().max(400), actions: z.array(CoachActionSchema).max(4) }).nullable().optional(),
});

export async function POST(req: Request) {
  // Auth: when Supabase is configured, only signed-in users may call the coach.
  if (supabaseConfigured) {
    const sb = await supabaseServer();
    const { data } = await sb.auth.getUser();
    if (!data.user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  let body: z.infer<typeof Body>;
  try { body = Body.parse(await req.json()); } catch { return NextResponse.json({ error: 'invalid_request' }, { status: 400 }); }

  const { profile, program, sessions, todayId, currentWeek, todayWeekday } = body.context;
  const ctx: CoachContext = {
    profile: profile as Profile, program: program as Program, sessions: sessions as Session[],
    today: (program as Program).days?.find(d => d.id === todayId) ?? null, currentWeek, todayWeekday: todayWeekday as Weekday,
    insights: body.context.insights as CoachContext['insights'], activitySummary: body.context.activitySummary,
  };

  // Safety short-circuit: pain / red-flag messages never go to the model and never produce program changes.
  if (isRedFlag(body.message) || mentionsPain(body.message) || !process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({ ...coachRespond(body.message, ctx), mode: 'simulated' });
  }

  try {
    const live = await askClaude(body.message, body.locale, ctx);
    return NextResponse.json(live);
  } catch (e) {
    console.error('[coach] live AI failed, falling back to rules', e);
    return NextResponse.json({ ...coachRespond(body.message, ctx), mode: 'simulated' });
  }
}

async function askClaude(message: string, locale: 'en' | 'nl', ctx: CoachContext) {
  const p = ctx.profile;
  const allowed = allowedExercises(p).map(e => e.id);
  const upcoming = ctx.program.days.filter(d => d.week === ctx.currentWeek).map(d => ({
    id: d.id, weekday: d.weekday, title: d.title, minutes: d.estMinutes,
    exercises: d.exercises.map(e => `${e.exerciseId} ${e.sets}x${e.repsMin}-${e.repsMax} RPE${e.rpe}`),
  }));
  const recent = ctx.sessions.slice(-6).map(s => ({ day: s.dayId, date: s.startedAt.slice(0, 10), feedback: s.feedback, sets: s.sets.length }));
  const system = `You are Physics BF, a careful, encouraging personal trainer inside a fitness app. Reply in ${locale === 'nl' ? 'Dutch' : 'English'}, concisely (max 150 words). You may explain any training topic (technique, programming, recovery, cardio, general nutrition guidelines) in plain language, tailored to this user's profile, sports and history.
HARD RULES:
- Never diagnose injuries or give medical/rehab advice. If pain is mentioned, advise stopping and seeing a professional.
- Never recommend exercises outside ALLOWED_EXERCISES. Never override the user's restrictions: ${p.restrictions.join(', ') || 'none'}.
- Never increase intensity just because workouts were completed; require good recovery and no discomfort in feedback.
- If athlete is set (Sports Performance), tailor answers to athlete.primarySport, position/discipline (athlete.roles), goals, modes and competitions; explain the sport relevance of exercises. Never promise injury prevention; no diagnoses. Suggest a mode action to change the training emphasis.
- MEASURED_DATA (if present) contains facts computed from the user's real recordings (training load, readiness, sleep, run/ride/combat trends). Use only these facts; never invent numbers; say when data is missing. Readiness/load are guidance, not injury predictors.
- The user may practise other sports (other_sports, weekdays 0=Mon). Protect performance and recovery for their main sport; avoid hard leg/upper work right before hard sport sessions.
- You may PROPOSE program changes only via these actions (the app validates them and the user must confirm):
  shorten{minutes,dayId?} | easier{dayId?} | harder | focus{muscle} | reschedule{missedDayId,toWeekday 0=Mon} | replace{exerciseId,withId,dayId?} | reduce_volume | increase_reps | cardio{level: "more"|"less"} | emphasis{quality: "power"|"boxing"|"footwork", on: boolean} | mode{mode: "all_round"|"strength"|"power"|"speed_agility"|"endurance"|"footwork"|"reaction"|"mobility"|"competition"|"off_season"|"in_season"|"recovery"|"hybrid", on: boolean}
Return ONLY JSON: {"reply": string, "proposal": null | {"summary": string, "reason": string, "actions": [...]}}`;
  const user = JSON.stringify({
    message, today_weekday: ctx.todayWeekday, today_day_id: ctx.today?.id ?? null, current_week: ctx.currentWeek,
    profile: { name: p.name, age: p.age, experience: p.experience, goals: p.goals, primary: p.primaryGoal, days: p.daysPerWeek, minutes: p.minutesPerWorkout,
      location: p.location, priority: p.priorityMuscles, restrictions: p.restrictions, weight: p.weightKg, target: p.targetWeightKg,
      other_sports: p.sports ?? [], cardio_preference: p.cardio ?? 'normal', emphasis: p.emphasis ?? [], athlete: p.athlete?.enabled ? { primarySport: p.athlete.primarySport, secondarySport: p.athlete.secondarySport, roles: p.athlete.roles, level: p.athlete.level, goals: p.athlete.goals, modes: p.athlete.modes, competitions: p.athlete.competitions, matchDays: p.athlete.matchDays, sleep: p.athlete.sleep, fatigue: p.athlete.fatigue } : null },
    this_week: upcoming, recent_sessions: recent, ALLOWED_EXERCISES: allowed,
    MEASURED_DATA: ctx.insights || ctx.activitySummary ? { facts: ctx.insights ?? [], summary: ctx.activitySummary ?? null } : null,
  });

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY!, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: process.env.ANTHROPIC_MODEL ?? 'claude-sonnet-5-5', max_tokens: 700, system, messages: [{ role: 'user', content: user }] }),
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) throw new Error(`anthropic ${res.status}`);
  const data = await res.json();
  const text: string = data.content?.find((c: { type: string }) => c.type === 'text')?.text ?? '';
  const json = LiveOut.parse(JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)));

  // Deterministic re-validation of every proposed action.
  const dayIds = new Set(ctx.program.days.map(d => d.id));
  // zod types weekdays as plain numbers; they are range-checked (0–6) by the schema, so the cast is safe.
  const proposed = (json.proposal?.actions ?? []) as CoachAction[];
  const actions = proposed.filter(a => {
    if ('dayId' in a && a.dayId && !dayIds.has(a.dayId)) return false;
    if (a.type === 'replace') return !!getExercise(a.exerciseId) && isAllowed(a.withId, p) && EXERCISES.some(e => e.id === a.withId);
    if (a.type === 'reschedule') return dayIds.has(a.missedDayId);
    return true;
  });
  return {
    mode: 'live', simulated: false,
    notes: [{ key: 'raw', params: { text: json.reply } }],
    proposal: actions.length && json.proposal ? {
      actions, reasons: [{ key: 'raw', params: { text: json.proposal.reason } }], summary: { key: 'raw', params: { text: json.proposal.summary } },
    } : undefined,
  };
}
