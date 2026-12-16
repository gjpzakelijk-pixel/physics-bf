// Core domain types for FORM AI. Shared by client, server, tests and DB seed.

export type Goal =
  | 'fat_loss' | 'muscle' | 'weight_gain' | 'strength' | 'endurance'
  | 'athletic' | 'mobility' | 'maintain' | 'recomp';

export type Experience = 'beginner' | 'intermediate' | 'advanced';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'very_active';
export type Location = 'commercial_gym' | 'home_gym' | 'home_none' | 'outdoor';

export type Equipment =
  | 'dumbbells' | 'barbell' | 'cables' | 'bands' | 'kettlebells'
  | 'machines' | 'pullup_bar' | 'bodyweight' | 'bench'
  | 'medball' | 'plyo_box' | 'agility_ladder' | 'heavy_bag'
  | 'trap_bar' | 'cones' | 'treadmill' | 'airbike' | 'rower' | 'skierg' | 'bike' | 'sled' | 'jump_rope'
  | 'balance' | 'reaction_lights' | 'tennis_ball';

export type Muscle =
  | 'chest' | 'back' | 'shoulders' | 'biceps' | 'triceps' | 'forearms'
  | 'abs' | 'quads' | 'hamstrings' | 'glutes' | 'calves';

export type Pattern =
  | 'horizontal_push' | 'vertical_push' | 'horizontal_pull' | 'vertical_pull'
  | 'squat' | 'hinge' | 'lunge' | 'isolation_arm' | 'isolation_shoulder'
  | 'isolation_leg' | 'core' | 'calf' | 'carry' | 'conditioning'
  | 'power' | 'skill' | 'agility'    // explosive work, sport technique (boxing), footwork & coordination
  | 'speed' | 'reaction' | 'balance' | 'mobility';

/** Joints / movements a user can flag as restricted. Hard constraints. */
export type Restriction =
  | 'no_overhead' | 'no_spinal_loading' | 'no_deep_knee_flexion' | 'no_jumping'
  | 'no_wrist_loading' | 'no_hip_hinge_loaded' | 'no_running' | 'no_grip_heavy'
  | 'no_lying_flat';

/** Any id from performance/catalog.ts (50 sports) or 'other'. Kept as string so new sports need no type changes. */
export type SportId = string;
export type SportIntensity = 'light' | 'moderate' | 'hard';
/** A sport the user practises outside the gym. Used to schedule and dose gym work around it. */
export interface SportCommitment { sport: SportId; days: Weekday[]; intensity: SportIntensity; main?: boolean }

/** Extra qualities a user can add to their program (via onboarding or the coach). */
export type Emphasis = 'power' | 'boxing' | 'footwork';

export type Preference = 'favorite' | 'enjoy' | 'neutral' | 'dislike' | 'never';
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Monday

export type Split = 'full_body' | 'upper_lower' | 'push_pull_legs';
export type Style = 'strength' | 'hypertrophy' | 'athletic' | 'functional' | 'conditioning';
export interface Note { key: string; params?: Record<string, string | number> }

export interface Exercise {
  id: string;
  name: { en: string; nl: string };
  pattern: Pattern;
  primary: Muscle[];
  secondary: Muscle[];
  equipment: Equipment[];          // ALL required
  locations: Location[];           // where it is feasible
  difficulty: 1 | 2 | 3;
  compound: boolean;
  /** Restrictions that make this exercise unsafe for the user. */
  contraindications: Restriction[];
  instructions: { en: string[]; nl: string[] };
  breathing: { en: string; nl: string };
  mistakes: { en: string[]; nl: string[] };
  /** Pose keyframes used by the SVG demonstration. */
  demo: DemoSpec;
  /** Athletic qualities this exercise trains (primary first) — see performance/qualities.ts */
  qualities: string[];
  qualities2: string[];
  /** Impact / landing stress: 0 none … 3 high (depth jumps, max sprints). */
  impact: 0 | 1 | 2 | 3;
  regressions: string[];   // easier exercise ids
  progressions: string[];  // harder exercise ids
  /** i18n keys of safety notes that apply */
  safety: string[];
}

export interface DemoSpec {
  pose: PoseKey;
  /** true once reviewed by a qualified coach. Unverified demos are labelled in the UI. */
  verified: boolean;
}

export type PoseKey =
  | 'press_flat' | 'press_overhead' | 'row' | 'pulldown' | 'pullup' | 'squat' | 'hinge'
  | 'lunge' | 'curl' | 'triceps' | 'raise' | 'plank' | 'crunch' | 'calf' | 'pushup'
  | 'carry' | 'bridge' | 'legext' | 'legcurl' | 'jump' | 'dip' | 'fly' | 'punch' | 'bike'
  | 'run' | 'accel' | 'skip' | 'wall_drive' | 'walk' | 'carry_oh' | 'sled_push' | 'drag' | 'shuffle' | 'carioca' | 'lat_bound' | 'line_hop' | 'split_step' | 'tap' | 'catch' | 'juggle' | 'ext_rot' | 'pass_through' | 'cossack' | 'hip_switch' | 'pogo' | 'rope' | 'hop' | 'broad_jump' | 'split_jump' | 'balance' | 'balance_toss' | 'reach' | 'sl_rdl' | 'sl_squat' | 'stepup' | 'stepdown' | 'nordic' | 'wallsit' | 'spanish' | 'legpress' | 'seated_calf' | 'tib' | 'slam' | 'scoop' | 'wallball' | 'snatch' | 'clean' | 'chop' | 'kick' | 'fence_lunge' | 'sprawl' | 'popup' | 'swim_pull' | 'sa_pulldown' | 'cable_row' | 'rower' | 'neck' | 'hang' | 'hang_raise' | 'lsit' | 'handstand' | 'hollow' | 'prone_raise' | 'open_book' | 'getup' | 'quadruped' | 'rockback' | 'crawl' | 'wgs' | 'kneel_lunge' | 'couch' | 'leg_swing' | 'scap_pushup'
   | 'march' | 'high_knees' | 'butt_kick' | 'jumping_jack' | 'arm_circle' | 'shoulder_roll' | 'arm_swing' | 'pull_apart' | 'face_pull' | 'shoulder_car' | 'wall_slide' | 'tspine_rot' | 'bird_dog' | 'deadbug' | 'inchworm' | 'down_dog' | 'ham_sweep' | 'gate' | 'leg_swing_side' | 'hip_circle' | 'torso_twist' | 'wrist_circle' | 'deep_squat' | 'ankle_circle' | 'ankle_rock' | 'quad_stretch' | 'seated_ham' | 'butterfly' | 'calf_wall' | 'child' | 'cobra' | 'chest_wall' | 'tri_stretch' | 'cross_body' | 'figure4' | 'pigeon' | 'supine_twist' | 'knee_hug' | 'legs_wall' | 'breath_supine' | 'breath_seated' | 'overhead_reach' | 'lat_wall' | 'thread' | 'roll_quads' | 'roll_back' | 'roll_calves' | 'roll_glute' | 'foot_roll' | 'standing_ham' | 'prayer' | 'wrist_rock'
   | 'leg_raise' | 'flutter' | 'scissor' | 'reverse_crunch' | 'bicycle' | 'toe_touch' | 'v_up' | 'hollow_rock' | 'heel_touch' | 'knee_tuck' | 'side_plank' | 'copenhagen' | 'bear_plank' | 'shoulder_tap' | 'mountain' | 'plank_rot' | 'side_plank_rot' | 'superman' | 'sl_bridge' | 'russian_twist' | 'knee_drive' | 'situp_punch' | 'pallof'
  | 'none';   // no verified animation yet: the UI shows a clear placeholder + step-by-step text

export interface Profile {
  name: string;
  age: number;
  heightCm: number;
  weightKg: number;
  targetWeightKg: number;
  experience: Experience;
  activity: ActivityLevel;
  goals: Goal[];
  primaryGoal: Goal;
  daysPerWeek: number;              // 1..6
  preferredDays: Weekday[];
  restDays: Weekday[];
  minutesPerWorkout: number;        // 20..120
  location: Location;
  equipment: Equipment[];
  priorityMuscles: Muscle[];
  preferences: Record<string, Preference>; // exerciseId -> preference
  restrictions: Restriction[];
  restrictionNotes: string;
  sports?: SportCommitment[];
  cardio?: 'less' | 'normal' | 'more';
  emphasis?: Emphasis[];            // extra training qualities the user asked for // how much conditioning work the user wants in the gym program      // other sports / main sport (optional, older profiles have none)
  /** Sports Performance profile (optional; absent = regular fitness program) */
  athlete?: import('./performance/athlete').AthleteProfile;
  excludedExercises: string[];      // explicit "cannot perform"
  locale: 'en' | 'nl';
  units: 'metric';
}

export interface Prescription {
  exerciseId: string;
  sets: number;
  repsMin: number;
  repsMax: number;
  restSec: number;
  rpe: number;            // suggested intensity, RPE 1-10
  timed?: boolean;        // reps are seconds (planks, carries, intervals)
  priority?: boolean;     // trains a muscle the user prioritised
  suggestedKg?: number;   // from history; undefined if unknown
  note?: string;
  /** sports-performance block this exercise belongs to (reaction, power, strength, sport, conditioning, mobility) */
  block?: 'reaction' | 'power' | 'strength' | 'sport' | 'conditioning' | 'mobility';
  /** athletic qualities (max 2) that make this exercise relevant for the athlete's sport */
  why?: string[];
}

export interface WorkoutDay {
  id: string;
  week: number;
  weekday: Weekday;
  title: string;          // i18n key e.g. 'day.upper'
  deload?: boolean;
  focus: Muscle[];
  warmup: string[];       // i18n keys
  exercises: Prescription[];
  cooldown: string[];
  estMinutes: number;
  /** periodisation phase of this week (sports performance) */
  phase?: string;
  /** competition / match-day adjustment of this day */
  flag?: string;
}

export interface Program {
  id: string;
  createdAt: string;
  split: Split;
  style: Style;
  weeks: number;
  seed: number;
  days: WorkoutDay[];
  rationale: Note[];      // i18n keys + params: human explanation of every decision
  version: number;
  adjustments: AdjustmentLog[];
  /** sports performance: phase per week range */
  phases?: { phase: string; from: number; to: number }[];
}

export interface AdjustmentLog {
  at: string;
  reason: Note;
  changes: Note[];
}

export interface SetLog {
  exerciseId: string;
  setIndex: number;
  reps: number;
  kg: number;
  completed: boolean;
  at: string;
}

export interface Session {
  id: string;
  dayId: string;
  startedAt: string;
  finishedAt?: string;
  pausedMs: number;
  status: 'active' | 'paused' | 'finished';
  exercises: Prescription[];   // may differ from plan (replaced/added/skipped)
  skipped: string[];
  sets: SetLog[];
  feedback?: Feedback;
}

export interface Feedback {
  difficulty: 1 | 2 | 3 | 4 | 5;  // 1 very easy .. 5 max
  energy: 1 | 2 | 3 | 4 | 5;
  completedAll: boolean;
  discomfort: boolean;
  discomfortNote?: string;
  recovery: 1 | 2 | 3 | 4 | 5;    // 1 very sore .. 5 fully recovered
  sleep?: 1 | 2 | 3 | 4 | 5;      // 1 very poor .. 5 very good
  competitionSoon?: boolean;
}

export interface Measurement { at: string; weightKg: number }
export interface PR { exerciseId: string; kg: number; reps: number; e1rm: number; at: string }

export type ReplaceReason = 'dislike' | 'equipment' | 'discomfort' | 'too_hard' | 'too_easy' | 'variation';
