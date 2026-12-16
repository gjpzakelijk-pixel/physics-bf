// Local development mode: everything is stored in this browser (localStorage). No network calls.
import type { AppState, Photo, Repository } from './types';
import { emptyState } from './types';
import { emptyNutrition } from '../nutrition/state';
import { emptyRecovery } from '../engine/recovery/state';

const KEY = 'formai:v1';

function read(): AppState | null {
  try { const raw = localStorage.getItem(KEY); if (!raw) return null; const s = { ...emptyState(), ...JSON.parse(raw) }; s.nutrition = { ...emptyNutrition(), ...(s.nutrition ?? {}) }; s.recovery = { ...emptyRecovery(), ...(s.recovery ?? {}) }; s.recovery.sports = { ...emptyRecovery().sports, ...(s.recovery.sports ?? {}) }; return s; } catch { return null; }
}
function write(s: AppState) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { console.warn('[formai] local save failed', e); }
}

export class LocalRepository implements Repository {
  readonly kind = 'local' as const;
  private state: AppState = read() ?? emptyState();
  private commit() { write(this.state); }
  async load() { this.state = read() ?? emptyState(); return this.state.profile ? this.state : null; }
  async saveProfile(p: AppState['profile']) { this.state.profile = p; this.commit(); }
  async saveProgram(p: NonNullable<AppState['program']>) { this.state.program = p; this.commit(); }
  async saveSession(s: AppState['sessions'][number]) {
    const i = this.state.sessions.findIndex(x => x.id === s.id);
    if (i >= 0) this.state.sessions[i] = s; else this.state.sessions.push(s);
    this.commit();
  }
  async deleteSessions(ids: string[]) { this.state.sessions = this.state.sessions.filter(s => !ids.includes(s.id)); this.commit(); }
  async saveMeasurement(m: AppState['measurements'][number]) { this.state.measurements.push(m); this.commit(); }
  async savePhoto(dataUrl: string): Promise<Photo> {
    const photo = { id: crypto.randomUUID(), at: new Date().toISOString(), url: dataUrl };
    this.state.photos.push(photo); this.commit(); return photo;
  }
  async saveRecommendation(r: AppState['recommendations'][number]) {
    const i = this.state.recommendations.findIndex(x => x.id === r.id);
    if (i >= 0) this.state.recommendations[i] = r; else this.state.recommendations.unshift(r);
    this.state.recommendations = this.state.recommendations.slice(0, 100);
    this.commit();
  }
  async saveTest(r: AppState['tests'][number]) {
    const i = this.state.tests.findIndex(x => x.id === r.id);
    if (i >= 0) this.state.tests[i] = r; else this.state.tests.push(r);
    this.commit();
  }
  async deleteTest(id: string) { this.state.tests = this.state.tests.filter(x => x.id !== id); this.commit(); }
  private upsert<K extends 'activities' | 'goals' | 'routes'>(k: K, x: AppState[K][number]) {
    const arr = this.state[k] as { id: string }[];
    const i = arr.findIndex(y => y.id === (x as { id: string }).id);
    if (i >= 0) arr[i] = x as { id: string }; else arr.push(x as { id: string });
    this.commit();
  }
  async saveActivity(a: AppState['activities'][number]) { this.upsert('activities', a); }
  async deleteActivity(id: string) { this.state.activities = this.state.activities.filter(x => x.id !== id); this.commit(); }
  async loadActivitySamples(id: string) { return this.state.activities.find(x => x.id === id)?.samples ?? []; }
  async saveMetrics(ms: AppState['dailyMetrics']) {
    const byId = new Map(this.state.dailyMetrics.map(m => [m.id, m])); ms.forEach(m => byId.set(m.id, m));
    this.state.dailyMetrics = [...byId.values()]; this.commit();
  }
  async deleteMetrics(f: { source?: string; types?: string[] }) {
    this.state.dailyMetrics = this.state.dailyMetrics.filter(m => !((!f.source || m.source === f.source) && (!f.types || f.types.includes(m.type)))); this.commit();
  }
  async saveGoal(g: AppState['goals'][number]) { this.upsert('goals', g); }
  async deleteGoal(id: string) { this.state.goals = this.state.goals.filter(x => x.id !== id); this.commit(); }
  async saveRoute(r: AppState['routes'][number]) { this.upsert('routes', r); }
  async deleteRoute(id: string) { this.state.routes = this.state.routes.filter(x => x.id !== id); this.commit(); }
  async saveActivitySettings(s: AppState['activitySettings']) { this.state.activitySettings = s; this.commit(); }
  async saveNutrition(d: Parameters<import('./types').Repository['saveNutrition']>[0]) { this.state.nutrition = { ...this.state.nutrition, ...d }; this.commit(); }
  async saveFoodLog(l: AppState['nutrition']['logs'][number]) { const n = this.state.nutrition; n.logs = [...n.logs.filter(x => x.id !== l.id), l]; this.commit(); }
  async deleteFoodLog(id: string) { const n = this.state.nutrition; n.logs = n.logs.filter(x => x.id !== id); this.commit(); }
  async saveCheckin(c: AppState['nutrition']['checkins'][number]) { const n = this.state.nutrition; n.checkins = [...n.checkins.filter(x => x.id !== c.id), c]; this.commit(); }
  async saveRecovery(d: import('../engine/recovery/state').RecoveryDoc) { this.state.recovery = { ...this.state.recovery, ...d }; this.commit(); }
  async saveRecoveryCheckin(c: AppState['recovery']['checkins'][number]) { const r = this.state.recovery; r.checkins = [...r.checkins.filter(x => x.id !== c.id), c]; this.commit(); }
  async saveEvaluation(e: AppState['recovery']['evaluations'][number]) { const r = this.state.recovery; r.evaluations = [...r.evaluations.filter(x => x.id !== e.id), e]; this.commit(); }
  async saveMeta(meta: Pick<AppState, 'seedSessionIds' | 'pendingAdapt' | 'aiUsage' | 'plan'>) { Object.assign(this.state, meta); this.commit(); }
  async exportAll(state: AppState) {
    const { photos, ...rest } = state;
    return new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), ...rest, photos: photos.map(p => ({ id: p.id, at: p.at })) }, null, 2)], { type: 'application/json' });
  }
  async replaceAll(s: AppState) { this.state = { ...emptyState(), ...s }; this.commit(); }
  async deleteAll() { localStorage.removeItem(KEY); this.state = emptyState(); }
}
