// Supabase-backed persistence. All queries run with the signed-in user's JWT, so RLS guarantees
// users can only ever read or write their own rows. No service keys are used in the browser.
import type { SupabaseClient } from '@supabase/supabase-js';
import { computePRs } from '../engine/progression';
import type { Goal, Muscle, Program, Profile, Restriction, Session, Weekday } from '../engine/types';
import type { AppState, Photo, Recommendation, Repository } from './types';
import { emptyState } from './types';
import { defaultActivitySettings } from '../activity/types';
import { emptyExtras, emptyNutrition, type Checkin, type FoodLog, type NutritionDoc } from '../nutrition/state';
import { emptyMemory } from '../nutrition';
import { emptyRecovery, type RecoveryDoc } from '../engine/recovery/state';
import { emptySports } from '../engine/sport-plan';
import { emptyModel, type RecoveryCheckin, type TrainingEvaluation } from '../engine/recovery/model';

type Row = Record<string, any>;
const metaKey = (uid: string) => `formai:meta:${uid}`;

export class SupabaseRepository implements Repository {
  readonly kind = 'supabase' as const;
  private dayUuid = new Map<string, string>(); // engine day id -> db uuid
  constructor(private sb: SupabaseClient, private uid: string) {}

  private async must<T>(p: PromiseLike<{ data: T; error: any }>): Promise<T> {
    const { data, error } = await p;
    if (error) throw new Error(error.message);
    return data;
  }

  async load(): Promise<AppState | null> {
    const sb = this.sb;
    const prof = await this.must(sb.from('user_profiles').select('*').eq('user_id', this.uid).maybeSingle());
    if (!prof) return null;
    const soft = (q: PromiseLike<{ data: any; error: any }>) => Promise.resolve(q).then(r => (r.error ? [] : r.data ?? []));
    const since = new Date(Date.now() - 400 * 864e5).toISOString().slice(0, 10);
    const [user, goals, prefs, restr, progs, sessions, meas, recs, tests, acts, dms, ugoals, routes, nprof, nlogs, nchecks, rprof, rchecks, revals] = await Promise.all([
      this.must(sb.from('users').select('plan, locale').eq('id', this.uid).maybeSingle()),
      this.must(sb.from('fitness_goals').select('goal, is_primary')),
      this.must(sb.from('exercise_preferences').select('exercise_id, preference')),
      this.must(sb.from('physical_restrictions').select('restriction, excluded_exercise_id, note')),
      this.must(sb.from('workout_programs').select('*, workout_days(*, workout_exercises(*))').order('is_active', { ascending: false }).order('created_at', { ascending: false }).limit(1)),
      this.must(sb.from('workout_sessions').select('*, workout_days(client_id), completed_sets(*), user_feedback(*)').order('started_at', { ascending: true })),
      this.must(sb.from('progress_measurements').select('*').order('measured_at')),
      this.must(sb.from('ai_recommendations').select('*').order('created_at', { ascending: false }).limit(100)),
      // Tolerant: before migration 0006 the table doesn't exist yet — the rest of the app keeps working.
      sb.from('performance_results').select('*').order('measured_at').then(r => (r.error ? [] : r.data ?? [])),
      // Connected-athlete data (tolerant before migration 0007). Samples are fetched per activity on demand.
      soft(sb.from('activities').select('id, sport, name, started_at, tz, source, device, duration_sec, moving_sec, distance_m, elev_gain_m, elev_loss_m, stats, laps, rounds, combat, pool, is_private, quality, dedup_key, notes, rpe, bests, zone_sec').order('started_at', { ascending: false }).limit(1000)),
      soft(sb.from('daily_metrics').select('*').gte('date', since)),
      soft(sb.from('user_goals').select('*')),
      soft(sb.from('planned_routes').select('*')),
      // Nutrition (tolerant before migration 0008)
      soft(sb.from('nutrition_profiles').select('*').eq('user_id', this.uid)),
      soft(sb.from('food_logs').select('id, date, data').gte('date', since).order('date')),
      soft(sb.from('nutrition_checkins').select('id, week, data').order('week')),
      // Recovery (tolerant before migration 0009)
      soft(sb.from('recovery_profiles').select('*').eq('user_id', this.uid)),
      soft(sb.from('recovery_checkins').select('id, date, data').gte('date', since).order('date')),
      soft(sb.from('training_evaluations').select('id, data').order('created_at')),
    ]);
    const rc = this.rCache(), rp = (rprof as Row[])[0] ?? (rc.overrides || rc.model ? rc : undefined);
    const nc = this.nCache(), np = (nprof as Row[])[0] ?? (nc.prefs || nc.plan ? nc : undefined);
    const p = prof as Row;
    const profile: Profile = {
      name: p.name, age: p.age, heightCm: +p.height_cm, weightKg: +p.weight_kg, targetWeightKg: +p.target_weight_kg,
      experience: p.experience, activity: p.activity, daysPerWeek: p.days_per_week, preferredDays: p.preferred_days as Weekday[],
      restDays: p.rest_days as Weekday[], minutesPerWorkout: p.minutes_per_workout, location: p.location, equipment: p.equipment,
      priorityMuscles: p.priority_muscles as Muscle[],
      goals: (goals as Row[]).map(g => g.goal as Goal),
      primaryGoal: ((goals as Row[]).find(g => g.is_primary)?.goal ?? (goals as Row[])[0]?.goal ?? 'maintain') as Goal,
      preferences: Object.fromEntries((prefs as Row[]).map(r => [r.exercise_id, r.preference])),
      restrictions: (restr as Row[]).filter(r => r.restriction).map(r => r.restriction as Restriction),
      excludedExercises: (restr as Row[]).filter(r => r.excluded_exercise_id).map(r => r.excluded_exercise_id),
      restrictionNotes: (restr as Row[]).find(r => r.note)?.note ?? '',
      sports: p.sports ?? [], cardio: p.cardio ?? 'normal', emphasis: p.emphasis ?? [], athlete: p.athlete ?? undefined,
      locale: ((user as Row | null)?.locale ?? 'nl') as Profile['locale'], units: 'metric',
    };
    const prog = (progs as Row[])[0];
    let program: Program | null = null;
    if (prog) {
      program = {
        id: prog.id, createdAt: prog.created_at, split: prog.split, style: prog.style, weeks: prog.weeks, seed: Number(prog.seed),
        version: prog.version, rationale: prog.rationale, adjustments: prog.adjustments ?? [], phases: prog.phases ?? undefined,
        days: (prog.workout_days as Row[]).sort((a, b) => a.week - b.week || a.weekday - b.weekday).map(d => {
          this.dayUuid.set(d.client_id, d.id);
          return {
            id: d.client_id, week: d.week, weekday: d.weekday, title: d.title, focus: d.focus, warmup: d.warmup, cooldown: d.cooldown,
            estMinutes: d.est_minutes, deload: d.deload || undefined, phase: d.phase ?? undefined, flag: d.flag ?? undefined,
            exercises: (d.workout_exercises as Row[]).sort((a, b) => a.position - b.position).map(e => ({
              exerciseId: e.exercise_id, sets: e.sets, repsMin: e.reps_min, repsMax: e.reps_max, restSec: e.rest_sec, rpe: +e.rpe,
              timed: e.timed || undefined, priority: e.priority || undefined, note: e.note ?? undefined, block: e.block ?? undefined, why: e.why ?? undefined,
            })),
          };
        }),
      };
    }
    const meta = JSON.parse(localStorage.getItem(metaKey(this.uid)) ?? '{}');
    const photos: Photo[] = [];
    for (const m of (meas as Row[]).filter(m => m.photo_path)) {
      const { data } = await sb.storage.from('progress-photos').createSignedUrl(m.photo_path, 3600);
      if (data) photos.push({ id: m.id, at: m.measured_at, url: data.signedUrl, path: m.photo_path });
    }
    return {
      ...emptyState(), ...meta,
      profile, program, plan: ((user as Row | null)?.plan ?? 'free'),
      sessions: (sessions as Row[]).map(s => ({
        id: s.id, dayId: s.workout_days?.client_id ?? '', startedAt: s.started_at, finishedAt: s.finished_at ?? undefined,
        pausedMs: Number(s.paused_ms), status: s.status, exercises: s.exercises, skipped: s.skipped,
        sets: (s.completed_sets as Row[]).map(x => ({ exerciseId: x.exercise_id, setIndex: x.set_index, reps: x.reps, kg: +x.weight_kg, completed: x.completed, at: x.logged_at })),
        feedback: (() => {
          const f = Array.isArray(s.user_feedback) ? s.user_feedback[0] : s.user_feedback; // 1:1 relations come back as an object
          return f ? { difficulty: f.difficulty, energy: f.energy, completedAll: f.completed_all, discomfort: f.discomfort, discomfortNote: f.discomfort_note ?? undefined, recovery: f.recovery, sleep: f.sleep ?? undefined, competitionSoon: f.competition_soon ?? undefined } : undefined;
        })(),
      })),
      measurements: (meas as Row[]).filter(m => m.weight_kg != null).map(m => ({ at: m.measured_at, weightKg: +m.weight_kg })),
      photos,
      activities: (acts as Row[]).map(a => ({ id: a.id, sport: a.sport, name: a.name, startedAt: a.started_at, tz: a.tz ?? undefined, source: a.source, device: a.device ?? undefined,
        durationSec: a.duration_sec, movingSec: a.moving_sec, distanceM: +a.distance_m, elevGainM: a.elev_gain_m, elevLossM: a.elev_loss_m, ...(a.stats ?? {}),
        laps: a.laps ?? [], rounds: a.rounds ?? undefined, combat: a.combat ?? undefined, pool: a.pool ?? undefined, isPrivate: a.is_private, quality: a.quality ?? { prEligible: false },
        dedupKey: a.dedup_key, notes: a.notes ?? undefined, rpe: a.rpe ?? undefined, bests: a.bests ?? undefined, zoneSec: a.zone_sec ?? undefined, samples: [], samplesLoaded: false })),
      dailyMetrics: (dms as Row[]).map(m => ({ id: m.id, date: m.date, type: m.type, value: +m.value, unit: m.unit, source: m.source, quality: m.quality })),
      goals: (ugoals as Row[]).map(g => ({ id: g.id, type: g.type, target: +g.target, distanceM: g.distance_m ?? undefined, exerciseId: g.exercise_id ?? undefined, deadline: g.deadline ?? undefined, createdAt: g.created_at, done: g.done || undefined })),
      routes: (routes as Row[]).map(r => ({ id: r.id, name: r.name, points: r.points, distanceM: +r.distance_m, loop: r.loop, favorite: r.favorite, createdAt: r.created_at })),
      recovery: { ...emptyRecovery(), ...(rp ? { overrides: rp.overrides ?? {}, model: { ...emptyModel(), ...(rp.model ?? {}) }, prefs: { ...emptyRecovery().prefs, ...(rp.prefs ?? {}) }, sports: rp.sports ? { ...emptySports(), ...rp.sports, prefs: { ...emptySports().prefs, ...(rp.sports.prefs ?? {}) }, log: rp.sport_log ?? rp.sports.log ?? {} } : emptySports() } : {}),
        checkins: (rchecks as Row[]).length ? (rchecks as Row[]).map(r => ({ ...r.data, id: r.id, date: r.date })) : rc.checkins ?? [],
        evaluations: (revals as Row[]).length ? (revals as Row[]).map(r => ({ ...r.data, id: r.id })) : rc.evaluations ?? [] },
      nutrition: { ...emptyNutrition(), ...(np ? { prefs: np.prefs ?? null, memory: { ...emptyMemory(), ...(np.memory ?? {}) }, plan: np.plan ?? null, water: np.water ?? {}, extras: { ...emptyExtras(), ...(np.extras ?? {}) } } : {}),
        logs: (nlogs as Row[]).length ? (nlogs as Row[]).map(r => ({ ...r.data, id: r.id, date: r.date })) : nc.logs ?? [],
        checkins: (nchecks as Row[]).length ? (nchecks as Row[]).map(r => ({ ...r.data, id: r.id, week: r.week })) : nc.checkins ?? [] },
      ...(p.activity_settings ? { activitySettings: { ...defaultActivitySettings(), ...p.activity_settings } } : {}),
      tests: (tests as Row[]).map(r => ({ id: r.id, testId: r.test_id, value: +r.value, at: r.measured_at, source: r.source, note: r.note ?? undefined })),
      recommendations: (recs as Row[]).map(r => ({ id: r.id, at: r.created_at, source: r.source, prompt: r.prompt, actions: r.actions, reasons: r.reasons, status: r.status })),
    };
  }

  async saveProfile(p: Profile | null) {
    if (!p) return;
    const sb = this.sb, uid = this.uid;
    await this.must(sb.from('user_profiles').upsert({
      user_id: uid, name: p.name, age: p.age, height_cm: p.heightCm, weight_kg: p.weightKg, target_weight_kg: p.targetWeightKg,
      experience: p.experience, activity: p.activity, days_per_week: p.daysPerWeek, preferred_days: p.preferredDays, rest_days: p.restDays,
      minutes_per_workout: p.minutesPerWorkout, location: p.location, equipment: p.equipment, priority_muscles: p.priorityMuscles, sports: p.sports ?? [], cardio: p.cardio ?? 'normal', emphasis: p.emphasis ?? [], ...(p.athlete ? { athlete: p.athlete } : {}), updated_at: new Date().toISOString(),
    }));
    await this.must(sb.from('users').update({ locale: p.locale }).eq('id', uid));
    await this.must(sb.from('fitness_goals').delete().eq('user_id', uid));
    await this.must(sb.from('fitness_goals').insert(p.goals.map(g => ({ user_id: uid, goal: g, is_primary: g === p.primaryGoal }))));
    await this.must(sb.from('exercise_preferences').delete().eq('user_id', uid));
    const prefRows = Object.entries(p.preferences).filter(([, v]) => v !== 'neutral').map(([exercise_id, preference]) => ({ user_id: uid, exercise_id, preference }));
    if (prefRows.length) await this.must(sb.from('exercise_preferences').insert(prefRows));
    await this.must(sb.from('physical_restrictions').delete().eq('user_id', uid));
    const rRows: Row[] = [
      ...p.restrictions.map(r => ({ user_id: uid, restriction: r })),
      ...p.excludedExercises.map(id => ({ user_id: uid, excluded_exercise_id: id })),
    ];
    if (p.restrictionNotes) (rRows[0] ? (rRows[0].note = p.restrictionNotes) : rRows.push({ user_id: uid, restriction: 'note', note: p.restrictionNotes }));
    if (rRows.length) await this.must(sb.from('physical_restrictions').insert(rRows));
  }

  async saveProgram(prog: Program) {
    // Build the new version completely (inactive), and only then switch it active.
    // If anything fails half-way, the previous program stays active and nothing is lost.
    const sb = this.sb, uid = this.uid;
    const row = await this.must(sb.from('workout_programs').insert({
      user_id: uid, split: prog.split, style: prog.style, weeks: prog.weeks, seed: prog.seed, version: prog.version,
      rationale: prog.rationale, adjustments: prog.adjustments, ...(prog.phases ? { phases: prog.phases } : {}), is_active: false,
    }).select('id').single()) as Row;
    const days = await this.must(sb.from('workout_days').insert(prog.days.map(d => ({
      program_id: row.id, user_id: uid, client_id: d.id, week: d.week, weekday: d.weekday, title: d.title, focus: d.focus,
      warmup: d.warmup, cooldown: d.cooldown, est_minutes: Math.round(d.estMinutes), deload: !!d.deload, ...(prog.phases ? { phase: d.phase ?? null, flag: d.flag ?? null } : {}),
    }))).select('id, client_id')) as Row[];
    const map = new Map(days.map(d => [d.client_id as string, d.id as string]));
    const exRows = prog.days.flatMap(d => d.exercises.map((e, i) => ({
      day_id: map.get(d.id), user_id: uid, position: i, exercise_id: e.exerciseId, sets: Math.max(1, Math.round(e.sets)),
      reps_min: Math.round(e.repsMin), reps_max: Math.round(Math.max(e.repsMin, e.repsMax)),
      rest_sec: Math.round(e.restSec), rpe: Math.round(e.rpe * 10) / 10, timed: !!e.timed, priority: !!e.priority, note: e.note ?? null, ...(prog.phases ? { block: e.block ?? null, why: e.why ?? null } : {}),
    })));
    if (exRows.length) await this.must(sb.from('workout_exercises').insert(exRows));
    await this.must(sb.from('workout_programs').update({ is_active: false }).eq('user_id', uid).eq('is_active', true));
    await this.must(sb.from('workout_programs').update({ is_active: true }).eq('id', row.id));
    this.dayUuid = map;
  }

  async saveSession(s: Session) {
    const sb = this.sb, uid = this.uid;
    await this.must(sb.from('workout_sessions').upsert({
      id: s.id, user_id: uid, day_id: this.dayUuid.get(s.dayId) ?? null, status: s.status, started_at: s.startedAt,
      finished_at: s.finishedAt ?? null, paused_ms: s.pausedMs, exercises: s.exercises, skipped: s.skipped,
    }));
    if (s.sets.length) await this.must(sb.from('completed_sets').upsert(s.sets.map(x => ({
      session_id: s.id, user_id: uid, exercise_id: x.exerciseId, set_index: x.setIndex, reps: x.reps, weight_kg: x.kg, completed: x.completed, logged_at: x.at,
    })), { onConflict: 'session_id,exercise_id,set_index' }));
    if (s.feedback) {
      const f = s.feedback;
      await this.must(sb.from('user_feedback').upsert({ user_id: uid, session_id: s.id, difficulty: f.difficulty, energy: f.energy, completed_all: f.completedAll,
        discomfort: f.discomfort, discomfort_note: f.discomfortNote ?? null, recovery: f.recovery, ...(f.sleep ? { sleep: f.sleep, competition_soon: !!f.competitionSoon } : {}) }, { onConflict: 'session_id' }));
    }
    if (s.status === 'finished') {
      const prs = computePRs([s]);
      for (const pr of prs) {
        const { data } = await sb.from('personal_records').select('e1rm').eq('exercise_id', pr.exerciseId).maybeSingle();
        if (!data || +data.e1rm < pr.e1rm) await sb.from('personal_records').upsert({ user_id: uid, exercise_id: pr.exerciseId, weight_kg: pr.kg, reps: pr.reps, e1rm: pr.e1rm, achieved_at: pr.at }, { onConflict: 'user_id,exercise_id' });
      }
    }
  }

  async deleteSessions(ids: string[]) { if (ids.length) await this.must(this.sb.from('workout_sessions').delete().in('id', ids)); }

  async saveMeasurement(m: { at: string; weightKg: number }) {
    await this.must(this.sb.from('progress_measurements').insert({ user_id: this.uid, measured_at: m.at, weight_kg: m.weightKg }));
  }

  async savePhoto(dataUrl: string): Promise<Photo> {
    const blob = await (await fetch(dataUrl)).blob();
    const id = crypto.randomUUID();
    const path = `${this.uid}/${id}.jpg`;
    const { error } = await this.sb.storage.from('progress-photos').upload(path, blob, { contentType: 'image/jpeg', upsert: false });
    if (error) throw new Error(error.message);
    const at = new Date().toISOString();
    await this.must(this.sb.from('progress_measurements').insert({ id, user_id: this.uid, measured_at: at, photo_path: path }));
    const { data } = await this.sb.storage.from('progress-photos').createSignedUrl(path, 3600);
    return { id, at, url: data?.signedUrl ?? '', path };
  }

  async saveRecommendation(r: Recommendation) {
    await this.must(this.sb.from('ai_recommendations').upsert({
      id: r.id, user_id: this.uid, source: r.source, prompt: r.prompt ?? null, actions: r.actions, reasons: r.reasons, status: r.status,
      decided_at: r.status === 'proposed' ? null : new Date().toISOString(),
    }));
  }

  async saveTest(r: AppState['tests'][number]) {
    await this.must(this.sb.from('performance_results').upsert({ id: r.id, user_id: this.uid, test_id: r.testId, value: r.value, source: r.source, note: r.note ?? null, measured_at: r.at }));
  }
  async deleteTest(id: string) { await this.must(this.sb.from('performance_results').delete().eq('id', id)); }

  async saveActivity(a: AppState['activities'][number]) {
    const { samples, samplesLoaded, avgHr, maxHr, minHr, avgCad, avgPwr, maxPwr, calories, caloriesQuality } = a;
    await this.must(this.sb.from('activities').upsert({
      id: a.id, user_id: this.uid, sport: a.sport, name: a.name, started_at: a.startedAt, tz: a.tz ?? null, source: a.source, device: a.device ?? null,
      duration_sec: a.durationSec, moving_sec: a.movingSec, distance_m: a.distanceM, elev_gain_m: a.elevGainM, elev_loss_m: a.elevLossM,
      stats: { avgHr, maxHr, minHr, avgCad, avgPwr, maxPwr, calories, caloriesQuality, mobility: a.mobility ?? null }, laps: a.laps, rounds: a.rounds ?? null, combat: a.combat ?? null, pool: a.pool ?? null,
      is_private: a.isPrivate, quality: a.quality, dedup_key: a.dedupKey, notes: a.notes ?? null, rpe: a.rpe ?? null, bests: a.bests ?? null, zone_sec: a.zoneSec ?? null,
      ...(samplesLoaded === false ? {} : { samples }),
    }));
  }
  async deleteActivity(id: string) { await this.must(this.sb.from('activities').delete().eq('id', id)); }
  async loadActivitySamples(id: string) {
    const r = await this.must(this.sb.from('activities').select('samples').eq('id', id).maybeSingle()) as Row | null;
    return r?.samples ?? [];
  }
  async saveMetrics(ms: AppState['dailyMetrics']) {
    for (let i = 0; i < ms.length; i += 500) await this.must(this.sb.from('daily_metrics').upsert(ms.slice(i, i + 500).map(m => ({ id: m.id, user_id: this.uid, date: m.date, type: m.type, value: m.value, unit: m.unit, source: m.source, quality: m.quality }))));
  }
  async deleteMetrics(f: { source?: string; types?: string[] }) {
    let q = this.sb.from('daily_metrics').delete().eq('user_id', this.uid);
    if (f.source) q = q.eq('source', f.source);
    if (f.types) q = q.in('type', f.types);
    await this.must(q);
  }
  async saveGoal(g: AppState['goals'][number]) {
    await this.must(this.sb.from('user_goals').upsert({ id: g.id, user_id: this.uid, type: g.type, target: g.target, distance_m: g.distanceM ?? null, exercise_id: g.exerciseId ?? null, deadline: g.deadline ?? null, created_at: g.createdAt, done: !!g.done }));
  }
  async deleteGoal(id: string) { await this.must(this.sb.from('user_goals').delete().eq('id', id)); }
  async saveRoute(r: AppState['routes'][number]) {
    await this.must(this.sb.from('planned_routes').upsert({ id: r.id, user_id: this.uid, name: r.name, points: r.points, distance_m: r.distanceM, loop: r.loop, favorite: r.favorite, created_at: r.createdAt }));
  }
  async deleteRoute(id: string) { await this.must(this.sb.from('planned_routes').delete().eq('id', id)); }
  async saveActivitySettings(s: AppState['activitySettings']) {
    await this.must(this.sb.from('user_profiles').update({ activity_settings: s }).eq('user_id', this.uid));
  }

  // Nutrition: before migration 0008 the tables don't exist yet. Then data stays in this browser (per user) instead of
  // failing, and moves to the database automatically once the migration has run.
  private nKey = () => `formai:nutrition:${this.uid}`;
  private nCache(): Partial<AppState['nutrition']> { try { return JSON.parse(localStorage.getItem(this.nKey()) ?? '{}'); } catch { return {}; } }
  private nWrite(patch: Partial<AppState['nutrition']>) { try { localStorage.setItem(this.nKey(), JSON.stringify({ ...this.nCache(), ...patch })); } catch { /* storage full: remote copy still exists */ } }
  private async nMust(p: PromiseLike<{ error: any }>) {
    const { error } = await p;
    if (error && !/does not exist|schema cache|PGRST205|42P01/i.test(`${error.code} ${error.message}`)) throw new Error(error.message);
  }
  async saveNutrition(d: NutritionDoc) {
    this.nWrite({ prefs: d.prefs, memory: d.memory, plan: d.plan, water: d.water, extras: d.extras });
    await this.nMust(this.sb.from('nutrition_profiles').upsert({ user_id: this.uid, prefs: d.prefs, memory: d.memory, plan: d.plan, water: d.water, extras: d.extras, updated_at: new Date().toISOString() }));
  }
  async saveFoodLog(l: FoodLog) {
    const c = this.nCache(); this.nWrite({ logs: [...(c.logs ?? []).filter(x => x.id !== l.id), l].slice(-3000) });
    const { id, date, ...data } = l; await this.nMust(this.sb.from('food_logs').upsert({ id, user_id: this.uid, date, data }));
  }
  async deleteFoodLog(id: string) { const c = this.nCache(); this.nWrite({ logs: (c.logs ?? []).filter(x => x.id !== id) }); await this.nMust(this.sb.from('food_logs').delete().eq('id', id)); }
  async saveCheckin(ck: Checkin) {
    const c = this.nCache(); this.nWrite({ checkins: [...(c.checkins ?? []).filter(x => x.id !== ck.id), ck] });
    const { id, week, ...data } = ck; await this.nMust(this.sb.from('nutrition_checkins').upsert({ id, user_id: this.uid, week, data }));
  }

  // Recovery: same tolerant pattern as nutrition (works on this device before migration 0009, syncs afterwards).
  private rKey = () => `formai:recovery:${this.uid}`;
  private rCache(): Partial<AppState['recovery']> { try { return JSON.parse(localStorage.getItem(this.rKey()) ?? '{}'); } catch { return {}; } }
  private rWrite(patch: Partial<AppState['recovery']>) { try { localStorage.setItem(this.rKey(), JSON.stringify({ ...this.rCache(), ...patch })); } catch { /* storage full */ } }
  async saveRecovery(d: RecoveryDoc) {
    this.rWrite({ overrides: d.overrides, model: d.model, prefs: d.prefs, sports: d.sports });
    const { log, ...sports } = d.sports ?? emptySports();
    await this.nMust(this.sb.from('recovery_profiles').upsert({ user_id: this.uid, overrides: d.overrides, model: d.model, prefs: d.prefs, sports, sport_log: log, updated_at: new Date().toISOString() }));
  }
  async saveRecoveryCheckin(c: RecoveryCheckin) {
    const x = this.rCache(); this.rWrite({ checkins: [...(x.checkins ?? []).filter(y => y.id !== c.id), c].slice(-400) });
    const { id, date, ...data } = c; await this.nMust(this.sb.from('recovery_checkins').upsert({ id, user_id: this.uid, date, data }));
  }
  async saveEvaluation(e: TrainingEvaluation) {
    const x = this.rCache(); this.rWrite({ evaluations: [...(x.evaluations ?? []).filter(y => y.id !== e.id), e].slice(-400) });
    const { id, ...data } = e; await this.nMust(this.sb.from('training_evaluations').upsert({ id, user_id: this.uid, session_id: /^[0-9a-f-]{36}$/.test(e.sessionId) ? e.sessionId : null, data }));
  }

  async saveMeta(meta: Pick<AppState, 'seedSessionIds' | 'pendingAdapt' | 'aiUsage' | 'plan'>) {
    const { plan: _plan, ...rest } = meta; // plan is server-controlled (Stripe webhook) — never written from the client
    localStorage.setItem(metaKey(this.uid), JSON.stringify(rest));
  }

  async replaceAll(s: AppState) {
    // Adds the imported data to the account (nothing existing is deleted).
    await this.saveProfile(s.profile);
    if (s.program) await this.saveProgram(s.program);
    for (const x of s.sessions) await this.saveSession({ ...x, id: /^[0-9a-f-]{36}$/.test(x.id) ? x.id : crypto.randomUUID() });
    for (const m of s.measurements) await this.saveMeasurement(m);
    for (const a of s.activities ?? []) await this.saveActivity(a);
    if (s.dailyMetrics?.length) await this.saveMetrics(s.dailyMetrics);
    for (const g of s.goals ?? []) await this.saveGoal(g);
    for (const r of s.routes ?? []) await this.saveRoute(r);
    if (s.activitySettings) await this.saveActivitySettings(s.activitySettings);
    if (s.recovery) { const r = s.recovery; await this.saveRecovery({ overrides: r.overrides ?? {}, model: r.model ?? emptyModel(), prefs: r.prefs ?? emptyRecovery().prefs, sports: r.sports ?? emptySports() }); for (const c of r.checkins ?? []) await this.saveRecoveryCheckin(c); for (const e of r.evaluations ?? []) await this.saveEvaluation(e); }
    if (s.nutrition) { const n = s.nutrition; await this.saveNutrition(n); for (const l of n.logs ?? []) await this.saveFoodLog(l); for (const c of n.checkins ?? []) await this.saveCheckin(c); }
    for (const r of s.tests ?? []) await this.saveTest({ ...r, id: /^[0-9a-f-]{36}$/.test(r.id) ? r.id : crypto.randomUUID() });
    for (const ph of s.photos) if (ph.url.startsWith('data:')) await this.savePhoto(ph.url);
    await this.saveMeta(s);
  }

  async exportAll() {
    const res = await fetch('/api/account/export');
    if (!res.ok) throw new Error('Export failed');
    return res.blob();
  }

  async deleteAll() {
    const res = await fetch('/api/account/delete', { method: 'POST' });
    if (!res.ok) throw new Error('Delete failed');
    localStorage.removeItem(metaKey(this.uid));
  }
}
