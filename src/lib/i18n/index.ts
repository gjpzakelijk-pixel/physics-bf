// Scalable translation layer: add a locale by adding a dictionary + entry in LOCALES.
import { getExercise } from '../engine/exercises';
import type { Note } from '../engine/types';
import { en, type DictKey } from './en';
import { nl } from './nl';
import { perfEn, perfNl } from './perf';
import { actEn, actNl } from './activity';
import { mobEn, mobNl } from './mobility';
import { nutEn, nutNl } from './nutrition';
import { recEn, recNl } from './recovery';
import { sportEn, sportNl } from './sports';
import { SPORT_BY_ID } from '../engine/performance/catalog';

export type Locale = 'en' | 'nl';
export const LOCALES: Record<Locale, { label: string; dict: Partial<Record<DictKey, string>> }> = {
  en: { label: 'English', dict: { ...en, ...perfEn, ...actEn, ...mobEn, ...nutEn, ...recEn, ...sportEn } as typeof en },
  nl: { label: 'Nederlands', dict: { ...nl, ...perfNl, ...actNl, ...mobNl, ...nutNl, ...recNl, ...sportNl } },
};

export type T = (key: string, params?: Record<string, string | number>) => string;

const isMuscleKey = (k: string) => k === 'muscle' || k === 'muscles';
const isExKey = (k: string) => k === 'ex' || k === 'from' || k === 'to' || k === 'id' || k === 'others';

export function makeT(locale: Locale): T {
  const dict = LOCALES[locale].dict as Record<string, string>;
  const EN = LOCALES.en.dict as Record<string, string>;
  const raw = (key: string): string => {
    const v = dict[key] ?? EN[key];
    if (v !== undefined) return v;
    if (key.startsWith('sport.')) return SPORT_BY_ID[key.slice(6)]?.name[locale] ?? key.slice(6);
    if (key.startsWith('wu.ex.')) { const ex = getExercise(key.slice(6)); return ex ? `${ex.name[locale]} — ${locale === 'nl' ? '1 ronde, rustig' : '1 easy round'}` : key; }
    return key;
  };
  const roleName = (v: string) => { const [sp, opt] = v.split('.'); for (const g of SPORT_BY_ID[sp]?.roles ?? []) { const o = g.options.find(x => x.id === opt); if (o) return o.name[locale]; } return opt; };
  const t: T = (key, params) => {
    let s = raw(key);
    if (!params) return s;
    for (const [k, v] of Object.entries(params)) {
      let val = String(v);
      if (isMuscleKey(k)) val = val.split(',').filter(Boolean).map(m => raw(`m.${m}`).toLowerCase()).join(', ');
      else if (isExKey(k)) val = val.split(',').filter(Boolean).map(id => getExercise(id)?.name[locale] ?? id).join(', ');
      else if (k === 'day') val = raw(`wd.${v}`);
      else if (k === 'goal') val = raw(`goal.${v}`).toLowerCase();
      else if (k === 'pattern') val = raw(`pattern.${v}`);
      else if (k === 'qs') val = val.split(',').filter(Boolean).map(q => raw(`q.${q}`)).join(locale === 'nl' ? ' en ' : ' and ');
      else if (k === 'mode') val = raw(`mode.${v}`);
      else if (k === 'role') val = roleName(val);
      else if (k === 'date') val = new Date(val + 'T00:00:00').toLocaleDateString(locale === 'nl' ? 'nl-NL' : 'en-GB', { day: 'numeric', month: 'long' });
      else if (k === 'q') { val = raw(`emph.${v}`); if (!s.startsWith('{q}')) val = val.toLowerCase(); }
      else if (k === 'sport') { val = raw(`sport.${v}`); if (!s.startsWith('{sport}') && val !== 'MMA') val = val.toLowerCase(); }
      s = s.split(`{${k}}`).join(val);
    }
    return s;
  };
  return t;
}

/** Notes with key 'raw' carry pre-written text (e.g. live AI replies, already in the user's language). */
export const noteText = (t: T, n: Note) => (n.key === 'raw' ? String(n.params?.text ?? '') : t(n.key, n.params));
export const exName = (id: string, locale: Locale) => getExercise(id)?.name[locale] ?? id;
