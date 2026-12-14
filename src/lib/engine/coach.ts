// Rule-based coach used in local mode and as a safe fallback when no AI key is configured.
// Output is structured (i18n Notes + optional Proposal) so the UI can render and confirm actions.
import type { CoachAction, Proposal } from './adapt';
import { EXERCISES, getExercise } from './exercises';
import { computePRs, sessionVolume } from './progression';
import { findAlternatives } from './replace';
import { isRedFlag, mentionsPain } from './safety';
import { athleteOf, targetQualities, whyQualities } from './performance/athlete';
import type { Mode } from './performance/qualities';
import type { Emphasis, Muscle, Note, Profile, Program, Session, Weekday, WorkoutDay } from './types';

export interface CoachContext { profile: Profile; program: Program; sessions: Session[]; today: WorkoutDay | null; currentWeek: number; todayWeekday: Weekday;
  /** facts from measured activity/health data (computed on device) */
  insights?: Note[]; activitySummary?: Record<string, number | string | null> }
export interface CoachReply { notes: Note[]; proposal?: Proposal; simulated: boolean }

const MUSCLE_WORDS: [RegExp, Muscle][] = [
  [/\b(chest|pecs?|borst)\b/i, 'chest'], [/\b(back|lats?|rug)\b/i, 'back'], [/\b(shoulders?|delts?|schouders?)\b/i, 'shoulders'],
  [/\bbiceps\b/i, 'biceps'], [/\btriceps\b/i, 'triceps'], [/\b(forearms?|onderarmen?|grip)\b/i, 'forearms'],
  [/\b(abs|core|buik(spieren)?)\b/i, 'abs'], [/\b(quads?|quadriceps|bovenbenen)\b/i, 'quads'], [/\bhamstrings?\b/i, 'hamstrings'],
  [/\b(glutes?|billen|bilspieren)\b/i, 'glutes'], [/\b(calves|calf|kuiten?)\b/i, 'calves'],
];

function findExercise(text: string, ctx: CoachContext) {
  const t = text.toLowerCase();
  const pool = ctx.today ? ctx.today.exercises.map(e => getExercise(e.exerciseId)!).concat(EXERCISES) : EXERCISES;
  return pool.find(e => t.includes(e.name.en.toLowerCase()) || t.includes(e.name.nl.toLowerCase()))
    ?? pool.find(e => e.name.en.toLowerCase().split(/\s+/).filter(w => w.length > 4).some(w => t.includes(w)));
}

function nextUpcoming(ctx: CoachContext): WorkoutDay | null {
  const done = new Set(ctx.sessions.filter(s => s.status === 'finished').map(s => s.dayId));
  return ctx.program.days.find(d => !done.has(d.id) && (d.week > ctx.currentWeek || (d.week === ctx.currentWeek && d.weekday >= ctx.todayWeekday))) ?? null;
}

const TOPICS: [RegExp, string][] = [
  [/(plyo|sprongen|jumps? (safe|veilig)|landing)/, 'coach.k.plyo'],
  [/(periodiser|periodiz|trainingsblok|training block|fase|phase)/, 'coach.k.phases'],
  [/\brpe\b|intensiteit|intensity|how hard should|hoe zwaar moet/, 'coach.k.rpe'],
  [/zone ?2|rustige cardio|easy cardio|hartslag|heart rate/, 'coach.k.zone2'],
  [/deload/, 'coach.k.deload'],
  [/(warm.?up|opwarm)/, 'coach.k.warmup'],
  [/(spierpijn|sore|doms|stijf|stiff)/, 'coach.k.doms'],
  [/(slaap|sleep)/, 'coach.k.sleep'],
  [/(eiwit|protein|voeding|nutrition|diet|dieet|calorie|eten|food)/, 'coach.k.nutrition'],
  [/(rustdag|rest day|vrije dag|day off)/, 'coach.k.restday'],
  [/(rusttijd|rest time|rest between|pauze tussen|hoe lang rust|how long.*rest)/, 'coach.k.rest'],
  [/(overload|progressie|progression|zwaarder gewicht|gewicht verhogen|increase (the )?weight|wanneer.*zwaarder)/, 'coach.k.overload'],
  [/(hoeveel sets|how many sets|hoeveel herhalingen|how many reps|rep range)/, 'coach.k.reps'],
  [/(boks|boxing|kickboks|mma|voetbal|football|mijn sport|my sport|andere sport|other sport)/, 'coach.k.sport'],
  [/(afvallen|vet verliezen|lose (fat|weight)|fat loss|weight loss)/, 'coach.k.fatloss'],
  [/(spier(massa)? opbouwen|build muscle|muscle growth|spiergroei|hypertrof)/, 'coach.k.muscle'],
];

export function coachRespond(text: string, ctx: CoachContext): CoachReply {
  const t = text.toLowerCase();
  const sim = true;
  if (isRedFlag(t)) return { notes: [{ key: 'coach.red_flag' }], simulated: sim };
  if (/(hersenschudding|concussion|knock.?out|\bko\b gegaan|bewusteloos|duizelig|dizzy|hoofdpijn na|headache after|blackout)/.test(t)) return { notes: [{ key: 'coach.concussion' }], simulated: sim };
  if (mentionsPain(t)) return { notes: [{ key: 'coach.pain' }], simulated: sim };

  // Time-limited session
  const mins = t.match(/(\d{2,3})\s*(min|minutes|minuten|m\b)/);
  const target = ctx.today ?? nextUpcoming(ctx);
  if (mins && target) {
    const m = Math.max(15, Math.min(120, parseInt(mins[1], 10)));
    const isToday = !!ctx.today;
    return { notes: [{ key: isToday ? 'coach.shorten' : 'coach.shorten_next', params: { min: m, day: target.weekday } }], proposal: { actions: [{ type: 'shorten', minutes: m, dayId: target.id }], reasons: [{ key: 'coach.shorten_why' }], summary: { key: isToday ? 'coach.shorten_summary' : 'coach.shorten_next_summary', params: { min: m, day: target.weekday } } }, simulated: sim };
  }
  // Missed workout
  if (/(missed|skipped|gemist|overgeslagen|niet getraind)/.test(t)) {
    const done = new Set(ctx.sessions.filter(s => s.status === 'finished').map(s => s.dayId));
    const missed = ctx.program.days.filter(d => d.week === ctx.currentWeek && d.weekday < ctx.todayWeekday && !done.has(d.id)).pop();
    if (!missed) return { notes: [{ key: 'coach.no_missed' }], simulated: sim };
    const busy = new Set(ctx.program.days.filter(d => d.week === ctx.currentWeek).map(d => d.weekday));
    const free = ([0, 1, 2, 3, 4, 5, 6] as Weekday[]).find(d => d >= ctx.todayWeekday && !busy.has(d) && !ctx.profile.restDays.includes(d))
      ?? ([0, 1, 2, 3, 4, 5, 6] as Weekday[]).find(d => d >= ctx.todayWeekday && !busy.has(d));
    if (free === undefined) return { notes: [{ key: 'coach.missed_skip' }], simulated: sim };
    return { notes: [{ key: 'coach.missed', params: { day: free } }], proposal: { actions: [{ type: 'reschedule', missedDayId: missed.id, toWeekday: free }], reasons: [{ key: 'coach.missed_why' }], summary: { key: 'coach.missed_summary', params: { day: free } } }, simulated: sim };
  }
  // Replace exercise
  if (/(replace|swap|substitute|vervang|wissel|ander(e)? oefening)/.test(t)) {
    const ex = findExercise(t, ctx);
    if (!ex) return { notes: [{ key: 'coach.which_exercise' }], simulated: sim };
    const alts = findAlternatives(ex.id, ctx.profile, 'variation');
    if (!alts.length) return { notes: [{ key: 'coach.no_alts', params: { ex: ex.id } }], simulated: sim };
    const a = alts[0].exercise;
    return { notes: [{ key: 'coach.replace', params: { from: ex.id, to: a.id, others: alts.slice(1).map(x => x.exercise.id).join(',') } }],
      proposal: { actions: [{ type: 'replace', exerciseId: ex.id, withId: a.id }], reasons: [{ key: 'coach.replace_why' }], summary: { key: 'coach.replace_summary', params: { from: ex.id, to: a.id } } }, simulated: sim };
  }
  // Measured data: training load, readiness, sleep and performance trends.
  if (/(analyse|analyze|hoe gaat (het|mijn)|vooruitgang|progress|mijn data|my data|gemeten|hartslag|readiness|gereed|herstel ik|belasting|load|hoe sta ik)/.test(t)) {
    if (ctx.insights?.length) return { notes: [{ key: 'coach.data_intro' }, ...ctx.insights], simulated: sim };
    if (ctx.activitySummary) return { notes: [{ key: 'coach.data_none' }], simulated: sim };
  }
  // Sports Performance: explain why an exercise is in the plan, competitions, and training modes.
  const ath = athleteOf(ctx.profile);
  if (ath && /(waarom|why)\b/.test(t)) {
    const ex = findExercise(t, ctx);
    if (ex) {
      const why = whyQualities(ex, targetQualities(ath));
      return { notes: [{ key: why.length ? 'coach.perf.why' : 'coach.perf.why_general', params: { ex: ex.id, sport: ath.primarySport, qs: why.join(',') } }], simulated: sim };
    }
  }
  if (/(wedstrijd|competitie|toernooi|competition|tournament|fight\b|gevecht|partij|race\b)/.test(t)) {
    return { notes: [{ key: ath ? 'coach.perf.competition' : 'coach.perf.competition_noath' }], simulated: sim };
  }
  if (/\btaper/.test(t)) return { notes: [{ key: 'coach.k.taper' }], simulated: sim };
  if (ath) {
    const lessM = /(minder|less|geen|stop|niet meer|fewer)/.test(t);
    const mode: Mode | null =
      /(snelheid|sneller|speed|sprint|acceleratie|acceleration|wendbaar|agility|richtingsverander)/.test(t) ? 'speed_agility'
      : /(reactie|reaction|reflex)/.test(t) ? 'reaction'
      : /(mobiliteit|mobility|lenig|flexib|soepel)/.test(t) ? 'mobility'
      : /(maximale kracht|sterker worden|stronger|max(imal)? strength|meer kracht)/.test(t) ? 'strength'
      : /(uithoudingsvermogen|endurance|duurvermogen|aerobe)/.test(t) ? 'endurance'
      : /(herstelweek|recovery week|rustiger week|herstelfase)/.test(t) ? 'recovery'
      : null;
    if (mode) return { notes: [{ key: lessM ? 'coach.mode_off' : `coach.mode_${mode}` }], proposal: { actions: [{ type: 'mode', mode, on: !lessM }],
      reasons: [{ key: 'coach.mode_why', params: { sport: ath.primarySport } }], summary: { key: lessM ? 'coach.mode_off_summary' : 'coach.mode_on_summary', params: { mode } } }, simulated: sim };
  }
  // Training qualities: explosiveness, boxing technique, footwork & coordination
  const lessQ = /(minder|less|geen|stop|weg|remove|niet meer|fewer)/.test(t);
  const quality: Emphasis | null =
    /(explosi|power|plyo|snelkracht|sprongkracht|springkracht|explosive)/.test(t) ? 'power'
    : /(voetenwerk|footwork|ladder|co[öo]rdinatie|coordination|agility|wendbaar|behendig)/.test(t) ? 'footwork'
    : /(boks|\bbox|boxing|stoten|\bstoot|punch|combinatie|bokszak|heavy bag)/.test(t) && /\b(oefening\w*|exercises?|techniek|technique|meer|more|wil|want|focus|train|extra)\b/.test(t) ? 'boxing'
    : null;
  if (quality) {
    const on = !lessQ;
    return { notes: [{ key: on ? `coach.emph_${quality}` : 'coach.emph_off', params: { q: quality } }],
      proposal: { actions: [{ type: 'emphasis', quality, on }], reasons: [{ key: `coach.emph_${quality}_why` }], summary: { key: on ? 'coach.emph_on_summary' : 'coach.emph_off_summary', params: { q: quality } } }, simulated: sim };
  }
  // Cardio: more / less
  if (/(cardio|conditie|uithoudingsvermogen|endurance|hardlop|rennen|fietsen|running|cycling)/.test(t)) {
    const less = /(minder|less|geen|remove|weg|stop|niet meer|fewer)/.test(t);
    const more = /(meer|more|extra|add|toevoeg|vaker|increase|erbij)/.test(t);
    if (less || more) {
      const level = less ? 'less' : 'more';
      return { notes: [{ key: `coach.cardio_${level}` }], proposal: { actions: [{ type: 'cardio', level }], reasons: [{ key: `coach.cardio_${level}_why` }], summary: { key: `coach.cardio_${level}_summary` } }, simulated: sim };
    }
  }
  // Knowledge: explain training concepts
  const topic = TOPICS.find(([re]) => re.test(t));
  if (topic) return { notes: [{ key: topic[1], params: { sport: ctx.profile.sports?.find(s => s.main)?.sport ?? ctx.profile.sports?.[0]?.sport ?? 'other' } }], simulated: sim };
  // Why this exercise
  if (/(why|waarom)/.test(t)) {
    const ex = findExercise(t, ctx);
    if (ex) return { notes: [{ key: 'coach.why_ex', params: { ex: ex.id, muscles: ex.primary.join(','), goal: ctx.profile.primaryGoal, pattern: ex.pattern } }], simulated: sim };
    return { notes: ctx.program.rationale, simulated: sim };
  }
  // Easier / harder
  if (/(easier|lighter|too hard|makkelijker|lichter|te zwaar|rustiger)/.test(t)) {
    return { notes: [{ key: 'coach.easier' }], proposal: { actions: [{ type: 'easier', dayId: target?.id }], reasons: [{ key: 'coach.easier_why' }], summary: { key: 'coach.easier_summary' } }, simulated: sim };
  }
  if (/(harder|heavier|too easy|zwaarder|te makkelijk|uitdagender)/.test(t)) {
    const fb = ctx.sessions.filter(s => s.feedback).slice(-3).map(s => s.feedback!);
    const ok = fb.length >= 2 && fb.every(f => f.recovery >= 4 && !f.discomfort && f.difficulty <= 3);
    if (!ok) return { notes: [{ key: 'coach.harder_wait' }], simulated: sim };
    return { notes: [{ key: 'coach.harder' }], proposal: { actions: [{ type: 'harder' }], reasons: [{ key: 'coach.harder_why' }], summary: { key: 'coach.harder_summary' } }, simulated: sim };
  }
  // Focus on muscle
  const mm = MUSCLE_WORDS.find(([re]) => re.test(t));
  if (mm && /(focus|more|extra|prioriti|meer|nadruk|focussen|aandacht)/.test(t)) {
    const action: CoachAction = { type: 'focus', muscle: mm[1] };
    return { notes: [{ key: 'coach.focus', params: { muscle: mm[1] } }], proposal: { actions: [action], reasons: [{ key: 'coach.focus_why', params: { muscle: mm[1] } }], summary: { key: 'coach.focus_summary', params: { muscle: mm[1] } } }, simulated: sim };
  }
  // Progress
  if (/(progress|how am i|doing|vooruitgang|voortgang|hoe gaat|resultaten)/.test(t)) {
    const fin = ctx.sessions.filter(s => s.status === 'finished');
    const prs = computePRs(fin);
    const vol = Math.round(fin.reduce((a, s) => a + sessionVolume(s), 0));
    const planned = ctx.program.days.filter(d => d.week < ctx.currentWeek || (d.week === ctx.currentWeek && d.weekday <= ctx.todayWeekday)).length;
    return { notes: [{ key: 'coach.progress', params: { n: fin.length, planned, prs: prs.length, vol, w: ctx.profile.weightKg, tw: ctx.profile.targetWeightKg } }], simulated: sim };
  }
  return { notes: [{ key: 'coach.help' }], simulated: sim };
}
