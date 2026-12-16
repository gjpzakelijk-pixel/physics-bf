// Function tools for Physics AI Coach. The model may read sections of the user's data and PROPOSE changes;
// every proposal is validated here against the real exercise library, the user's equipment/restrictions,
// time limits and fixed safety rules. Nothing is applied without the user's approval in the app.
import { getExercise } from '@/lib/engine/exercises';
import { estimateMinutes, fitToTime } from '@/lib/engine/generator';
import { allowedExercises, isAllowed } from '@/lib/engine/safety';
import { durationMin, SESSION_TYPES } from '@/lib/engine/sport-plan';
import { CATALOG } from '@/lib/engine/performance/catalog';
import type { Prescription, Profile, Program, WorkoutDay } from '@/lib/engine/types';
import { CoachActionSchema } from '@/lib/validation';
import type { AiProposal, AiSnapshot, Section } from './context';
import { SECTIONS } from './context';

const S = (props: Record<string, unknown>, required = Object.keys(props)) => ({ type: 'object', properties: props, required, additionalProperties: false });
const str = (d: string, e?: string[]) => ({ type: 'string', description: d, ...(e ? { enum: e } : {}) });
const nul = (t: Record<string, unknown>) => ({ anyOf: [t, { type: 'null' }] });

export const TOOLS = [
  { type: 'function', name: 'get_user_context', strict: true, description: 'Read one section of this user\'s own data. Only request what you need for the current question.', parameters: S({ section: str('Which data', [...SECTIONS]) }) },
  { type: 'function', name: 'analyze_progress', strict: true, description: 'Computed statistics over the last N days (sessions, minutes, effort, sport hours, weight change, PRs, complaints).', parameters: S({ days: { type: 'integer', minimum: 7, maximum: 120 } }) },
  { type: 'function', name: 'propose_program_change', strict: true,
    description: 'Propose structural program changes. Action objects (JSON): {"type":"replace","dayId":"..","exerciseId":"..","withId":".."} | {"type":"reschedule","missedDayId":"..","toWeekday":0-6} | {"type":"shorten","minutes":15-120,"dayId":".."} | {"type":"easier","dayId":".."} | {"type":"harder"} | {"type":"reduce_volume"} | {"type":"increase_reps"} | {"type":"cardio","level":"more|less"} | {"type":"focus","muscle":"chest|back|shoulders|biceps|triceps|forearms|abs|quads|hamstrings|glutes|calves"} | {"type":"emphasis","quality":"power|boxing|footwork","on":true}. Use only exercise ids from get_user_context(program) or ids returned by find_exercises.',
    parameters: S({ summary: str('one line'), reason: str('why, referring to the user data'), actions_json: str('JSON array of action objects (max 4)') }) },
  { type: 'function', name: 'propose_day_adjustment', strict: true, description: 'Adjust one planned training day: lighter/harder, time limit, remove or replace exercises, or make it a rest / active-recovery day.',
    parameters: S({ day_id: str('program day id'), intensity: str('', ['lighter', 'same', 'harder']), minutes: nul({ type: 'integer', minimum: 15, maximum: 150 }), remove_exercise_ids: { type: 'array', items: { type: 'string' } }, replace: { type: 'array', items: S({ from: { type: 'string' }, to: { type: 'string' } }) }, rest_day: { type: 'boolean' }, summary: str('one line'), reason: str('why') }) },
  { type: 'function', name: 'find_exercises', strict: true, description: 'Search the exercise library for exercises this user is allowed to do (equipment, restrictions).', parameters: S({ query: str('muscle, pattern or name, e.g. "hamstrings", "core", "row"') }) },
  { type: 'function', name: 'propose_sport_session', strict: true, description: 'Propose adding an external sport session to "Mijn sporten".',
    parameters: S({ sport: str('catalogue sport id (boxing, football, running, tennis, …) or "other"'), custom_name: nul({ type: 'string' }), recurring: { type: 'boolean' }, weekdays: { type: 'array', items: { type: 'integer', minimum: 0, maximum: 6 }, description: '0 = Monday' }, date: nul({ type: 'string', description: 'YYYY-MM-DD for a one-off' }), start: str('HH:MM'), end: str('HH:MM'), type: str('', [...SESSION_TYPES]), level: str('', ['recreational', 'competitive']), summary: str('one line'), reason: str('why') }) },
  { type: 'function', name: 'propose_nutrition_update', strict: true, description: 'Propose adjusting the nutrition plan to training load (daily kcal change between -300 and +300, and/or regenerate the week plan).', parameters: S({ kcal_delta: { type: 'integer', minimum: -300, maximum: 300 }, regenerate: { type: 'boolean' }, summary: str('one line'), reason: str('why') }) },
  { type: 'function', name: 'save_memory', strict: true, description: 'Remember a stable fact about the user for future conversations (preferences, goals, competition dates, injuries they reported). Never store guesses.', parameters: S({ category: str('', ['goal', 'preference', 'sport', 'schedule', 'injury', 'nutrition', 'equipment', 'other']), fact: str('short fact in the user\'s language') }) },
];

export interface ToolCtx { snap: AiSnapshot; profile: Profile; program: Program | null; memory: { category: string; fact: string }[]; flags: { pain: boolean; headImpact: boolean }; proposals: AiProposal[]; saveMemory: (category: string, fact: string) => Promise<void>; memorySaved: string[] }
const pid = () => Math.random().toString(36).slice(2, 10);
const ok = (x: unknown) => JSON.stringify(x);
const err = (m: string) => JSON.stringify({ error: m });

export async function runTool(name: string, rawArgs: string, c: ToolCtx): Promise<string> {
  let a: Record<string, unknown>; try { a = JSON.parse(rawArgs || '{}'); } catch { return err('invalid JSON arguments'); }
  const allowed = new Set(allowedExercises(c.profile).map(e => e.id));
  switch (name) {
    case 'get_user_context': {
      const s = a.section as Section;
      if (!SECTIONS.includes(s)) return err('unknown section');
      if (s === 'memory') return ok({ facts: c.memory });
      if (s === 'profile') { const p = c.profile; return ok({ name: p.name?.split(' ')[0], age: p.age, heightCm: p.heightCm, weightKg: p.weightKg, targetWeightKg: p.targetWeightKg, experience: p.experience, goals: p.goals, primaryGoal: p.primaryGoal, daysPerWeek: p.daysPerWeek, minutesPerWorkout: p.minutesPerWorkout, location: p.location, equipment: p.equipment, restrictions: p.restrictions, restrictionNotes: p.restrictionNotes, sports: p.sports ?? [], favoriteExercises: Object.entries(p.preferences ?? {}).filter(([, v]) => v === 'favorite' || v === 'enjoy').map(([k]) => k), dislikedExercises: Object.entries(p.preferences ?? {}).filter(([, v]) => v === 'dislike' || v === 'never').map(([k]) => k), athlete: p.athlete ?? null }); }
      const v = c.snap[s as Exclude<Section, 'memory' | 'profile'>];
      return ok(v ?? { note: 'not available — do not guess this data' });
    }
    case 'analyze_progress': {
      const days = Math.max(7, Math.min(120, Number(a.days) || 30));
      const since = new Date(c.snap.today + 'T12:00:00Z'); since.setUTCDate(since.getUTCDate() - days); const from = since.toISOString().slice(0, 10);
      const ss = c.snap.training.sessions.filter(x => x.date >= from), sp = c.snap.sports.recent.filter(x => x.date >= from && x.status !== 'cancelled');
      const w = c.snap.body.weights.filter(x => x.date >= from);
      const efforts = ss.map(x => x.effort).filter((x): x is number => x != null);
      return ok({ days, gymSessions: ss.length, gymMinutes: ss.reduce((t, x) => t + x.minutes, 0), avgEffort: efforts.length ? +(efforts.reduce((t, x) => t + x, 0) / efforts.length).toFixed(1) : null,
        sportSessions: sp.length, sportMinutes: sp.reduce((t, x) => t + x.minutes, 0), weightChangeKg: w.length >= 2 ? +(w[w.length - 1].kg - w[0].kg).toFixed(1) : null,
        prs: c.snap.training.prs.filter(x => x.date >= from), complaints: c.snap.recovery.evaluations.filter(x => x.date >= from).flatMap(x => x.complaints).filter(x => x !== 'none'),
        note: ss.length < 3 ? 'little data in this period — say so' : undefined });
    }
    case 'find_exercises': {
      const q = String(a.query ?? '').toLowerCase();
      const hits = allowedExercises(c.profile).filter(e => e.id.includes(q) || e.name.en.toLowerCase().includes(q) || e.name.nl.toLowerCase().includes(q) || e.pattern.includes(q) || e.primary.some(m => m.includes(q))).slice(0, 15);
      return ok(hits.map(e => ({ id: e.id, name: e.name[c.snap.locale], pattern: e.pattern, primary: e.primary, equipment: e.equipment })));
    }
    case 'propose_program_change': {
      let raw: unknown; try { raw = JSON.parse(String(a.actions_json)); } catch { return err('actions_json is not valid JSON'); }
      if (!Array.isArray(raw) || !raw.length || raw.length > 4) return err('need 1–4 actions');
      const actions = []; const problems: string[] = [];
      for (const x of raw) {
        const p = CoachActionSchema.safeParse(x); if (!p.success) { problems.push(`invalid action ${JSON.stringify(x).slice(0, 80)}`); continue; }
        const act = p.data;
        if (act.type === 'replace') { const ex = getExercise(act.withId); if (!ex || !allowed.has(act.withId) || !isAllowed(act.withId, c.profile)) { problems.push(`${act.withId} is not an allowed exercise for this user`); continue; } }
        if ((act.type === 'harder' || act.type === 'increase_reps') && (c.flags.pain || c.flags.headImpact)) { problems.push('safety rule: no harder training while pain / head-impact symptoms are reported'); continue; }
        actions.push(act);
      }
      if (!actions.length) return err(problems.join('; '));
      c.proposals.push({ kind: 'program', id: pid(), summary: String(a.summary).slice(0, 200), reason: String(a.reason).slice(0, 500), actions });
      return ok({ proposed: actions.length, rejected: problems });
    }
    case 'propose_day_adjustment': {
      const day = c.program?.days.find(d => d.id === a.day_id); if (!day) return err('unknown day_id — use get_user_context(program)');
      if (c.flags.headImpact && !a.rest_day) return err('safety rule: head-impact symptoms reported — only a rest day can be proposed');
      const adapted: WorkoutDay = structuredClone(day);
      const problems: string[] = [];
      if (a.rest_day) adapted.exercises = [];
      else {
        const rm = new Set((a.remove_exercise_ids as string[]) ?? []);
        adapted.exercises = adapted.exercises.filter(e => !rm.has(e.exerciseId));
        for (const r of (a.replace as { from: string; to: string }[]) ?? []) {
          const ex = getExercise(r.to), i = adapted.exercises.findIndex(e => e.exerciseId === r.from);
          if (i < 0) { problems.push(`${r.from} is not in this day`); continue; }
          if (!ex || !allowed.has(r.to)) { problems.push(`${r.to} is not allowed`); continue; }
          adapted.exercises[i] = { ...adapted.exercises[i], exerciseId: r.to, suggestedKg: undefined, note: 'ai.note.replaced' };
        }
        const lvl = c.flags.pain && a.intensity === 'harder' ? 'same' : a.intensity;
        if (lvl === 'lighter') adapted.exercises = adapted.exercises.map((e, i): Prescription => ({ ...e, rpe: Math.max(5, e.rpe - 1), sets: i >= 2 && e.sets > 2 ? e.sets - 1 : e.sets, restSec: e.restSec + 30, suggestedKg: e.suggestedKg ? Math.round(e.suggestedKg * 0.9 * 2) / 2 : e.suggestedKg }));
        if (lvl === 'harder') adapted.exercises = adapted.exercises.map((e): Prescription => ({ ...e, rpe: Math.min(9, e.rpe + 0.5) }));
        if (typeof a.minutes === 'number') fitToTime(adapted.exercises, a.minutes);
        if (!adapted.exercises.length) return err('nothing left in this day; propose rest_day instead');
      }
      adapted.estMinutes = adapted.exercises.length ? estimateMinutes(adapted.exercises) : 0;
      c.proposals.push({ kind: 'day', id: pid(), summary: String(a.summary).slice(0, 200), reason: String(a.reason).slice(0, 500), dayId: day.id, adapted, original: day, restDay: !!a.rest_day });
      return ok({ proposed: true, estMinutes: adapted.estMinutes, exercises: adapted.exercises.map(e => e.exerciseId), rejected: problems });
    }
    case 'propose_sport_session': {
      const sport = String(a.sport); if (sport !== 'other' && !CATALOG.some(x => x.id === sport)) return err('unknown sport id');
      const hm = /^([01]\d|2[0-3]):[0-5]\d$/; if (!hm.test(String(a.start)) || !hm.test(String(a.end))) return err('times must be HH:MM');
      if (durationMin(String(a.start), String(a.end)) > 360) return err('session longer than 6 hours');
      const recurring = !!a.recurring, weekdays = ((a.weekdays as number[]) ?? []).filter(d => d >= 0 && d <= 6);
      if (recurring ? !weekdays.length : !/^\d{4}-\d{2}-\d{2}$/.test(String(a.date))) return err(recurring ? 'weekdays required' : 'date required');
      c.proposals.push({ kind: 'sport', id: pid(), summary: String(a.summary).slice(0, 200), reason: String(a.reason).slice(0, 500), plan: { sport, customName: (a.custom_name as string) || undefined, recurring, weekdays, date: recurring ? undefined : String(a.date), start: String(a.start), end: String(a.end), type: String(a.type), level: String(a.level) } });
      return ok({ proposed: true });
    }
    case 'propose_nutrition_update': {
      if (!c.snap.nutrition) return err('the user has no nutrition profile yet — suggest setting it up in the Voeding tab');
      const k = Math.max(-300, Math.min(300, Math.round(Number(a.kcal_delta) || 0)));
      c.proposals.push({ kind: 'nutrition', id: pid(), summary: String(a.summary).slice(0, 200), reason: String(a.reason).slice(0, 500), kcalDelta: k, regenerate: !!a.regenerate });
      return ok({ proposed: true });
    }
    case 'save_memory': {
      const fact = String(a.fact ?? '').trim().slice(0, 300); if (fact.length < 3) return err('empty fact');
      if (c.memory.some(m => m.fact.toLowerCase() === fact.toLowerCase())) return ok({ saved: false, reason: 'already known' });
      await c.saveMemory(String(a.category), fact); c.memory.push({ category: String(a.category), fact }); c.memorySaved.push(fact);
      return ok({ saved: true });
    }
    default: return err('unknown tool');
  }
}
