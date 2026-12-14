// Input validation shared by client forms and server routes.
import { z } from 'zod';
import { EXERCISE_BY_ID } from './engine/exercises';
import { SPORT_BY_ID } from './engine/performance/catalog';
import { GOAL_IDS, MODES } from './engine/performance/qualities';

const goal = z.enum(['fat_loss', 'muscle', 'weight_gain', 'strength', 'endurance', 'athletic', 'mobility', 'maintain', 'recomp']);
const muscle = z.enum(['chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms', 'abs', 'quads', 'hamstrings', 'glutes', 'calves']);
const weekday = z.number().int().min(0).max(6);
const exId = z.string().refine(id => !!EXERCISE_BY_ID[id], 'unknown exercise');

export const ProfileSchema = z.object({
  name: z.string().trim().min(1).max(60),
  age: z.number().int().min(14).max(100),
  heightCm: z.number().min(120).max(230),
  weightKg: z.number().min(30).max(300),
  targetWeightKg: z.number().min(30).max(300),
  experience: z.enum(['beginner', 'intermediate', 'advanced']),
  activity: z.enum(['sedentary', 'light', 'moderate', 'very_active']),
  goals: z.array(goal).min(1),
  primaryGoal: goal,
  daysPerWeek: z.number().int().min(1).max(6),
  preferredDays: z.array(weekday),
  restDays: z.array(weekday),
  minutesPerWorkout: z.number().int().min(15).max(150),
  location: z.enum(['commercial_gym', 'home_gym', 'home_none', 'outdoor']),
  equipment: z.array(z.enum(['dumbbells', 'barbell', 'cables', 'bands', 'kettlebells', 'machines', 'pullup_bar', 'bodyweight', 'bench', 'medball', 'plyo_box', 'agility_ladder', 'heavy_bag',
    'trap_bar', 'cones', 'treadmill', 'airbike', 'rower', 'skierg', 'bike', 'sled', 'jump_rope', 'balance', 'reaction_lights', 'tennis_ball'])),
  priorityMuscles: z.array(muscle).max(5),
  preferences: z.record(exId, z.enum(['favorite', 'enjoy', 'neutral', 'dislike', 'never'])),
  restrictions: z.array(z.enum(['no_overhead', 'no_spinal_loading', 'no_deep_knee_flexion', 'no_jumping', 'no_wrist_loading', 'no_hip_hinge_loaded', 'no_running', 'no_grip_heavy', 'no_lying_flat'])),
  restrictionNotes: z.string().max(500),
  sports: z.array(z.object({
    sport: z.string().refine(id => id === 'other' || !!SPORT_BY_ID[id], 'unknown sport'),
    days: z.array(weekday).max(7), intensity: z.enum(['light', 'moderate', 'hard']), main: z.boolean().optional(),
  })).max(6).optional(),
  cardio: z.enum(['less', 'normal', 'more']).optional(),
  emphasis: z.array(z.enum(['power', 'boxing', 'footwork'])).max(3).optional(),
  athlete: z.object({
    enabled: z.boolean(), primarySport: z.string().refine(id => !!SPORT_BY_ID[id], 'unknown sport'), secondarySport: z.string().optional(),
    roles: z.record(z.string().max(30), z.string().max(30)), level: z.enum(['recreational', 'amateur', 'competitive', 'professional']),
    yearsExperience: z.number().min(0).max(60), matchDays: z.array(weekday).max(7),
    competitions: z.array(z.object({ id: z.string().max(60), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), name: z.string().max(60), priority: z.enum(['A', 'B', 'C']) })).max(50),
    goals: z.array(z.string().refine(g => GOAL_IDS.includes(g))).max(16), modes: z.array(z.enum(MODES)).max(13),
    sleep: z.number().int().min(1).max(5), fatigue: z.number().int().min(1).max(5), load: z.number().int().min(1).max(5),
    programWeeks: z.number().int().min(4).max(52), rounds: z.object({ n: z.number().int().min(1).max(15), min: z.number().min(1).max(5) }).optional(),
  }).optional(),
  excludedExercises: z.array(exId),
  locale: z.enum(['en', 'nl']),
  units: z.literal('metric'),
}).refine(p => p.goals.includes(p.primaryGoal), { path: ['primaryGoal'], message: 'primary goal must be selected' });

export const CoachActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('shorten'), minutes: z.number().int().min(15).max(120), dayId: z.string().optional() }),
  z.object({ type: z.literal('easier'), dayId: z.string().optional() }),
  z.object({ type: z.literal('harder') }),
  z.object({ type: z.literal('focus'), muscle }),
  z.object({ type: z.literal('reschedule'), missedDayId: z.string(), toWeekday: weekday }),
  z.object({ type: z.literal('replace'), dayId: z.string().optional(), exerciseId: exId, withId: exId }),
  z.object({ type: z.literal('reduce_volume') }),
  z.object({ type: z.literal('increase_reps') }),
  z.object({ type: z.literal('cardio'), level: z.enum(['more', 'less']) }),
  z.object({ type: z.literal('emphasis'), quality: z.enum(['power', 'boxing', 'footwork']), on: z.boolean() }),
  z.object({ type: z.literal('mode'), mode: z.enum(['all_round', 'strength', 'power', 'speed_agility', 'endurance', 'footwork', 'reaction', 'mobility', 'competition', 'off_season', 'in_season', 'recovery', 'hybrid']), on: z.boolean() }),
]);
