// Athletic testing: protocols, safety gating and transparent, self-referenced scores.
// No population norms are invented: scores compare a user with their own first measurement.
import type { Profile, Restriction, Session } from '../types';
import { computePRs } from '../progression';
import { AXES, type Axis } from './qualities';

export type TestSource = 'app' | 'manual' | 'estimated';
export interface TestResult { id: string; testId: string; value: number; at: string; source: TestSource; note?: string }

type L = { en: string; nl: string };
export interface TestDef {
  id: string; name: L; unit: string; better: 'higher' | 'lower'; axis: Axis;
  /** in-app measurement available (otherwise the user enters the value) */
  inApp?: 'reaction_tap' | 'hand_eye' | 'balance_timer' | 'stopwatch';
  maxEffort?: boolean; contra?: Restriction[]; minExperience?: 'intermediate';
  protocol: L; equipment?: L;
}

const t = (id: string, en: string, nl: string, unit: string, better: TestDef['better'], axis: Axis, pEn: string, pNl: string, x: Partial<TestDef> = {}): TestDef =>
  ({ id, name: { en, nl }, unit, better, axis, protocol: { en: pEn, nl: pNl }, ...x });

export const TESTS: TestDef[] = [
  t('vertical_jump', 'Vertical jump', 'Verticale sprong', 'cm', 'higher', 'explosiveness',
    'Stand side-on to a wall, reach up and mark the highest point. Jump with an arm swing and touch as high as possible. Score = jump mark − standing reach. Best of 3, 60 s rest.',
    'Sta zijwaarts naar een muur, reik omhoog en markeer het hoogste punt. Spring met armzwaai en tik zo hoog mogelijk. Score = sprongmarkering − reikhoogte. Beste van 3, 60 s rust.', { contra: ['no_jumping'] }),
  t('broad_jump', 'Standing broad jump', 'Verspringen uit stand', 'cm', 'higher', 'explosiveness',
    'Toes behind a line, jump forward as far as possible on two feet and stick the landing. Measure to the back of the nearest heel. Best of 3.',
    'Tenen achter een lijn, spring met twee voeten zo ver mogelijk vooruit en land stabiel. Meet tot de achterkant van de dichtstbijzijnde hak. Beste van 3.', { contra: ['no_jumping'] }),
  t('med_ball_throw', 'Rotational med-ball throw', 'Rotatieworp medicine ball', 'm', 'higher', 'explosiveness',
    'Side-on to an open area with a 3 kg ball (2 kg for juniors). Rotate and throw as far as possible. Best of 3 per side; log the better side.',
    'Zijwaarts naar een open ruimte met een bal van 3 kg (2 kg voor jeugd). Draai en gooi zo ver mogelijk. Beste van 3 per kant; noteer de beste kant.', { equipment: { en: 'Medicine ball, tape measure', nl: 'Medicine ball, meetlint' } }),
  t('sprint_10', '10 m sprint', '10 m sprint', 's', 'lower', 'speed',
    'After a full warm-up, sprint 10 m from a standing start. Use timing gates or a partner with a stopwatch (hand timing is less precise). Best of 3, 2–3 min rest.',
    'Sprint na een volledige warming-up 10 m vanuit stand. Gebruik tijdpoortjes of een partner met stopwatch (handtiming is minder nauwkeurig). Beste van 3, 2–3 min rust.', { maxEffort: true, contra: ['no_running'], inApp: 'stopwatch' }),
  t('sprint_20', '20 m sprint', '20 m sprint', 's', 'lower', 'speed', 'As 10 m sprint, over 20 m.', 'Zoals de 10 m sprint, over 20 m.', { maxEffort: true, contra: ['no_running'], inApp: 'stopwatch' }),
  t('sprint_30', '30 m sprint', '30 m sprint', 's', 'lower', 'speed', 'As 10 m sprint, over 30 m.', 'Zoals de 10 m sprint, over 30 m.', { maxEffort: true, contra: ['no_running'], inApp: 'stopwatch', minExperience: 'intermediate' }),
  t('agility_5105', '5-10-5 agility (pro-agility)', '5-10-5 wendbaarheid (pro-agility)', 's', 'lower', 'agility',
    'Three lines 5 m apart. From the middle: 5 m one way, 10 m back, 5 m through the middle. Touch each line. Best of 2 per starting direction.',
    'Drie lijnen op 5 m. Vanuit het midden: 5 m naar één kant, 10 m terug, 5 m door het midden. Raak elke lijn. Beste van 2 per startrichting.', { maxEffort: true, contra: ['no_running'], inApp: 'stopwatch' }),
  t('reaction_tap', 'Reaction tap test', 'Reactie-tiktest', 'ms', 'lower', 'reaction',
    'In-app: tap as soon as the screen turns blue (5 trials, median). Results depend on screen and device latency — compare only with yourself on the same device.',
    'In de app: tik zodra het scherm blauw wordt (5 pogingen, mediaan). De uitkomst hangt af van scherm- en apparaatvertraging — vergelijk alleen met jezelf op hetzelfde apparaat.', { inApp: 'reaction_tap' }),
  t('hand_eye', 'Hand-eye coordination (20 targets)', 'Oog-handcoördinatie (20 doelen)', 's', 'lower', 'coordination',
    'In-app: tap 20 targets that appear at random positions as fast as possible. Misses add 0.5 s.',
    'In de app: tik zo snel mogelijk op 20 doelen die op willekeurige plekken verschijnen. Missers tellen 0,5 s extra.', { inApp: 'hand_eye' }),
  t('single_leg_balance', 'Single-leg balance (eyes closed)', 'Eenbenige balans (ogen dicht)', 's', 'higher', 'balance',
    'Stand on one leg, hands on hips, eyes closed. Time until you open your eyes, move the standing foot or touch down. Max 60 s. Log the weaker side.',
    'Sta op één been, handen in de zij, ogen dicht. Tijd tot je je ogen opent, je standvoet verplaatst of de grond raakt. Max 60 s. Noteer de zwakste kant.', { inApp: 'balance_timer' }),
  t('grip', 'Grip strength', 'Gripkracht', 'kg', 'higher', 'strength',
    'With a hand dynamometer, squeeze maximally for 3 s with the arm by your side. Best of 3 per hand; log the best hand.',
    'Knijp met een handdynamometer 3 s maximaal met je arm langs je lichaam. Beste van 3 per hand; noteer de beste hand.', { contra: ['no_grip_heavy'], equipment: { en: 'Hand dynamometer', nl: 'Handdynamometer' } }),
  t('plank_test', 'Plank hold', 'Planktest', 's', 'higher', 'strength',
    'Forearm plank with a straight body line. Stop when the hips sag or rise. Max 3 minutes.',
    'Onderarmplank met een rechte lichaamslijn. Stop als je heupen zakken of omhoog gaan. Max 3 minuten.', { inApp: 'stopwatch' }),
  t('push_up_test', 'Push-up test', 'Push-uptest', 'reps', 'higher', 'strength',
    'Maximal push-ups with full range (chest to fist height) and no rest at the top or bottom.',
    'Maximaal aantal push-ups met volledige uitslag (borst tot vuisthoogte) zonder rust boven of onder.', { contra: ['no_wrist_loading'] }),
  t('pull_up_test', 'Pull-up test', 'Pull-uptest', 'reps', 'higher', 'strength',
    'Maximal strict pull-ups from a dead hang, chin over the bar.',
    'Maximaal aantal strikte pull-ups vanuit volledige hang, kin boven de stang.', { contra: ['no_overhead', 'no_grip_heavy'] }),
  t('cooper', 'Cooper test (12 min run)', 'Coopertest (12 min lopen)', 'm', 'higher', 'endurance',
    'Run as far as possible in 12 minutes on a track or measured route. VO2max is estimated with Cooper’s formula — an estimate, not a lab measurement.',
    'Loop in 12 minuten zo ver mogelijk op een baan of opgemeten route. De VO2max wordt geschat met de formule van Cooper — een schatting, geen labmeting.', { maxEffort: true, contra: ['no_running'], minExperience: 'intermediate' }),
  t('beep_test', 'Beep test (20 m shuttle)', 'Piepjestest (20 m shuttle)', 'level', 'higher', 'endurance',
    'Run 20 m shuttles in time with the beeps until you miss two in a row. Log the last completed level (e.g. 9.5). VO2max is an estimate (Léger formula).',
    'Loop pendels van 20 m op het ritme van de piepjes tot je er twee achter elkaar mist. Noteer het laatst voltooide niveau (bijv. 9,5). De VO2max is een schatting (formule van Léger).', { maxEffort: true, contra: ['no_running'], minExperience: 'intermediate' }),
  t('submax_test', 'Step test heart rate (3 min, submaximal)', 'Steptest hartslag (3 min, submaximaal)', 'bpm', 'lower', 'endurance',
    'Step up and down a 30 cm step for 3 minutes at 24 steps per minute. Sit down and count your pulse for 60 s straight away. Lower = fitter.',
    'Stap 3 minuten op en af een trede van 30 cm in een tempo van 24 stappen per minuut. Ga zitten en tel direct 60 s je hartslag. Lager = fitter.', { inApp: 'stopwatch' }),
  t('resting_hr', 'Resting heart rate', 'Rusthartslag', 'bpm', 'lower', 'recovery',
    'Measure right after waking, lying down, for 60 s (or from a reliable wearable). Average a few mornings.',
    'Meet direct na het wakker worden, liggend, 60 s lang (of met een betrouwbare wearable). Neem het gemiddelde van een paar ochtenden.'),
  t('hr_recovery', 'Heart-rate recovery (1 min)', 'Hartslagherstel (1 min)', 'bpm', 'higher', 'recovery',
    'After a hard effort, note your heart rate, then again after exactly 60 s of standing rest. Score = the drop in beats.',
    'Noteer na een zware inspanning je hartslag en opnieuw na precies 60 s staande rust. Score = de daling in slagen.'),
  t('sit_and_reach', 'Sit-and-reach', 'Zit-en-reiktest', 'cm', 'higher', 'mobility',
    'Sit with straight legs, feet against a box. Reach forward slowly and hold 2 s. Score in cm relative to the toes (negative if short of them).',
    'Zit met gestrekte benen, voeten tegen een kist. Reik langzaam naar voren en houd 2 s vast. Score in cm ten opzichte van je tenen (negatief als je ze niet haalt).'),
  t('knee_to_wall', 'Knee-to-wall (ankle)', 'Knie-naar-muur (enkel)', 'cm', 'higher', 'mobility',
    'Lunge facing a wall; move the foot back as far as possible while the knee still touches the wall with the heel down. Log the weaker side.',
    'Lunge met je gezicht naar een muur; zet je voet zo ver mogelijk terug terwijl je knie de muur nog raakt met je hak aan de grond. Noteer de zwakste kant.'),
  t('punch_count_30', 'Punch output (30 s, bag)', 'Stootaantal (30 s, bokszak)', 'reps', 'higher', 'endurance',
    'Straight punches (1-2) on a heavy bag for 30 s with good technique; count the punches. Only after a full warm-up and with hand wraps.',
    'Rechte stoten (1-2) op een bokszak gedurende 30 s met goede techniek; tel de stoten. Alleen na een volledige warming-up en met bandages.', { maxEffort: true, contra: ['no_wrist_loading'] }),
];
export const TEST_BY_ID: Record<string, TestDef> = Object.fromEntries(TESTS.map(x => [x.id, x]));

/** Is this test appropriate right now? Max-effort tests are not suggested to beginners or with relevant restrictions. */
export function testSuitability(def: TestDef, p: Profile): { ok: true } | { ok: false; reason: 'restriction' | 'experience' } {
  if (def.contra?.some(c => p.restrictions.includes(c))) return { ok: false, reason: 'restriction' };
  if ((def.maxEffort && p.experience === 'beginner') || (def.minExperience && p.experience === 'beginner')) return { ok: false, reason: 'experience' };
  return { ok: true };
}

/** Estimated values derived from a measured test (clearly labelled as estimates). */
export function estimates(r: TestResult, age: number): { key: string; value: number; formula: string } | null {
  if (r.testId === 'cooper') return { key: 'vo2max', value: Math.round(((r.value - 504.9) / 44.73) * 10) / 10, formula: 'Cooper (1968): (m − 504,9) / 44,73' };
  if (r.testId === 'beep_test' && age >= 18) {
    const speed = 8 + 0.5 * Math.floor(r.value); // km/h at the completed level (20 m MSRT)
    return { key: 'vo2max', value: Math.round((31.025 + 3.238 * speed - 3.248 * age + 0.1536 * speed * age) * 10) / 10, formula: 'Léger e.a. (1988)' };
  }
  return null;
}

const clamp = (x: number) => Math.max(0, Math.min(100, Math.round(x)));
/** 50 = first measurement; every 1 % better = +2.5 points (so +20 % = 100). */
export const POINTS_PER_PERCENT = 2.5;
export function testScore(def: TestDef, results: TestResult[]): number | null {
  const rs = results.filter(r => r.testId === def.id).sort((a, b) => a.at.localeCompare(b.at));
  if (!rs.length || rs[0].value === 0) return null;
  const pct = ((rs[rs.length - 1].value - rs[0].value) / Math.abs(rs[0].value)) * 100 * (def.better === 'higher' ? 1 : -1);
  return clamp(50 + pct * POINTS_PER_PERCENT);
}

export interface AxisScore { axis: Axis; score: number | null; basis: 'tests' | 'workouts' | 'feedback' | 'none'; n: number }

/** Radar scores. Only axes with real data get a score; everything is explained in the UI. */
export function axisScores(results: TestResult[], sessions: Session[], p: Profile, now = new Date()): AxisScore[] {
  return AXES.map(axis => {
    const defs = TESTS.filter(d => d.axis === axis);
    const scores = defs.map(d => testScore(d, results)).filter((x): x is number => x != null);
    if (axis === 'strength') {
      // Logged training: best estimated 1RM per exercise, first vs. best (exercises trained ≥ 2 times).
      const fin = sessions.filter(s => s.status === 'finished').sort((a, b) => a.startedAt.localeCompare(b.startedAt));
      const byEx = new Map<string, number[]>();
      for (const s of fin) for (const pr of computePRs([s])) byEx.set(pr.exerciseId, [...(byEx.get(pr.exerciseId) ?? []), pr.e1rm]);
      for (const v of byEx.values()) if (v.length >= 2 && v[0] > 0) scores.push(clamp(50 + ((Math.max(...v) - v[0]) / v[0]) * 100 * POINTS_PER_PERCENT));
      if (scores.length) return { axis, score: clamp(scores.reduce((a, b) => a + b, 0) / scores.length), basis: byEx.size ? 'workouts' : 'tests', n: scores.length };
    }
    if (axis === 'recovery') {
      const since = now.getTime() - 14 * 864e5;
      const fb = sessions.filter(s => s.feedback && new Date(s.startedAt).getTime() >= since).map(s => s.feedback!);
      const vals = fb.flatMap(f => (f.sleep ? [f.recovery, f.sleep] : [f.recovery]));
      // Check-ins: sleep and recovery 1..5 (higher = better), fatigue 1..5 (higher = worse → inverted).
      const ck = results.filter(r => new Date(r.at).getTime() >= since && r.testId.startsWith('checkin_'))
        .map(r => (r.testId === 'checkin_fatigue' ? 6 - r.value : r.value));
      const all = [...vals, ...ck];
      if (all.length) return { axis, score: clamp(((all.reduce((a, b) => a + b, 0) / all.length) - 1) / 4 * 100), basis: 'feedback', n: all.length };
    }
    return { axis, score: scores.length ? clamp(scores.reduce((a, b) => a + b, 0) / scores.length) : null, basis: scores.length ? 'tests' : 'none', n: scores.length };
  });
}

/** Recovery status from the latest check-in / feedback: 'good' | 'ok' | 'low' | null. */
export function recoveryStatus(results: TestResult[], sessions: Session[], now = new Date()): { level: 'good' | 'ok' | 'low'; value: number } | null {
  const s = axisScores(results, sessions, { restrictions: [], experience: 'intermediate' } as unknown as Profile, now).find(a => a.axis === 'recovery');
  if (!s || s.score == null) return null;
  return { level: s.score >= 70 ? 'good' : s.score >= 45 ? 'ok' : 'low', value: s.score };
}
