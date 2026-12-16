// Data the app can make available to Physics AI Coach. The client sends this snapshot with each request; the server
// only hands a section to the model when the model asks for it with get_user_context (data minimisation), and every
// proposed change is validated server-side against the real exercise library and the user's profile.
import { z } from 'zod';

const num = z.number().finite();
const str = (n = 200) => z.string().max(n);
export const SnapshotSchema = z.object({
  locale: z.enum(['nl', 'en']), today: str(10), weekday: z.number().int().min(0).max(6), tz: str(60).optional(),
  page: z.object({ name: str(40), detail: str(300).optional() }).optional(),
  profile: z.any(),
  program: z.object({ currentWeek: z.number().int(), days: z.array(z.object({ id: str(60), weekday: z.number().int(), title: str(80), done: z.boolean(), minutes: num, exercises: z.array(z.object({ id: str(60), name: str(80), sets: num, reps: str(20), rpe: num, kg: num.optional() })).max(14) })).max(7) }).nullable(),
  training: z.object({ sessions: z.array(z.object({ date: str(10), title: str(80), minutes: num, effort: num.nullable(), completedAll: z.boolean().nullable() })).max(40), prs: z.array(z.object({ exercise: str(80), kg: num, reps: num, date: str(10) })).max(20) }),
  recovery: z.object({
    score: num.nullable(), band: str(20).nullable(), estimated: z.boolean(), checkinToday: z.record(z.string(), z.union([num, z.string().max(300), z.boolean(), z.null()])).nullable(),
    sore: z.array(z.object({ region: str(20), level: num })).max(20), pain: z.array(z.object({ region: str(20), complaints: z.array(str(20)).max(5) })).max(20), headImpact: z.boolean(),
    evaluations: z.array(z.object({ date: str(10), kind: str(20), effort: num, feeling: num.nullable(), complaints: z.array(str(30)).max(9), note: str(300).optional() })).max(14),
  }),
  sports: z.object({ plans: z.array(z.object({ id: str(60), sport: str(40), days: str(60), time: str(20), type: str(20), level: str(20), active: z.boolean() })).max(20), next7: z.array(z.object({ date: str(10), sport: str(40), time: str(20), type: str(20) })).max(30), recent: z.array(z.object({ date: str(10), sport: str(40), status: str(20), minutes: num })).max(20) }),
  nutrition: z.object({ hasPlan: z.boolean(), styles: z.array(str(30)).max(10), allergies: z.array(str(40)).max(15), goals: z.array(str(30)).max(10), targets: z.record(z.string(), num).nullable(), eatenToday: z.record(z.string(), num).nullable(), likes: z.array(str(40)).max(20), dislikes: z.array(str(40)).max(20) }).nullable(),
  body: z.object({ weights: z.array(z.object({ date: str(10), kg: num })).max(20), targetKg: num.nullable() }),
  heart: z.object({ restingHr: num.nullable(), recentAvgHr: z.array(z.object({ date: str(10), sport: str(30), avgHr: num })).max(10) }).nullable(),
});
export type AiSnapshot = z.infer<typeof SnapshotSchema>;
export const SECTIONS = ['profile', 'program', 'training', 'recovery', 'sports', 'nutrition', 'body', 'heart', 'memory'] as const;
export type Section = (typeof SECTIONS)[number];

/** Proposals the AI can make. Nothing is applied until the user taps "Toepassen". */
export type AiProposal =
  | { kind: 'program'; id: string; summary: string; reason: string; actions: unknown[] }
  | { kind: 'day'; id: string; summary: string; reason: string; dayId: string; adapted: unknown; original: unknown; restDay: boolean }
  | { kind: 'sport'; id: string; summary: string; reason: string; plan: { sport: string; customName?: string; recurring: boolean; weekdays: number[]; date?: string; start: string; end: string; type: string; level: string } }
  | { kind: 'nutrition'; id: string; summary: string; reason: string; kcalDelta: number; regenerate: boolean };
export interface AiReply { reply: string; speak: string; safety: 'none' | 'medical' | 'head_impact' | 'emergency'; proposals: AiProposal[]; memorySaved: string[]; model?: string; mode: 'ai' | 'safety' | 'unavailable' | 'limit' }
