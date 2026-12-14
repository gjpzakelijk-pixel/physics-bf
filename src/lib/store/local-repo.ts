// Local development mode: everything is stored in this browser (localStorage). No network calls.
import type { AppState, Photo, Repository } from './types';
import { emptyState } from './types';

const KEY = 'formai:v1';

function read(): AppState | null {
  try { const raw = localStorage.getItem(KEY); return raw ? { ...emptyState(), ...JSON.parse(raw) } : null; } catch { return null; }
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
  async saveMeta(meta: Pick<AppState, 'seedSessionIds' | 'pendingAdapt' | 'aiUsage' | 'plan'>) { Object.assign(this.state, meta); this.commit(); }
  async exportAll(state: AppState) {
    const { photos, ...rest } = state;
    return new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), ...rest, photos: photos.map(p => ({ id: p.id, at: p.at })) }, null, 2)], { type: 'application/json' });
  }
  async replaceAll(s: AppState) { this.state = { ...emptyState(), ...s }; this.commit(); }
  async deleteAll() { localStorage.removeItem(KEY); this.state = emptyState(); }
}
