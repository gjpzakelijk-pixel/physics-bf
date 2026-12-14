// Scalable translation layer: add a locale by adding a dictionary + entry in LOCALES.
import { getExercise } from '../engine/exercises';
import type { Note } from '../engine/types';
import { en, type DictKey } from './en';
import { nl } from './nl';

export type Locale = 'en' | 'nl';
export const LOCALES: Record<Locale, { label: string; dict: Partial<Record<DictKey, string>> }> = {
  en: { label: 'English', dict: en },
  nl: { label: 'Nederlands', dict: nl },
};

export type T = (key: string, params?: Record<string, string | number>) => string;

const isMuscleKey = (k: string) => k === 'muscle' || k === 'muscles';
const isExKey = (k: string) => k === 'ex' || k === 'from' || k === 'to' || k === 'id' || k === 'others';

export function makeT(locale: Locale): T {
  const dict = LOCALES[locale].dict as Record<string, string>;
  const raw = (key: string) => dict[key] ?? (en as Record<string, string>)[key] ?? key;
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
