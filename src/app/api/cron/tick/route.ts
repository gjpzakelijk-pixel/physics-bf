// Runs every 5 minutes (Supabase pg_cron → pg_net). Creates "how did your training go?" notifications when a planned
// sport session has ended, and the daily morning check-in at the user's own time, in the user's timezone.
// Each notification has a unique key per user, so it is never created or pushed twice.
import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { emptySports, pendingCheckins, sportName, todayIn, zonedToUtc, type SportsData } from '@/lib/engine/sport-plan';
import { pushConfigured, sendPush } from '@/lib/push/webpush';
import { supabaseAdmin } from '@/lib/supabase/server';
export const runtime = 'nodejs';
export const maxDuration = 60;
const okSecret = (got: string | null) => { const want = process.env.CRON_SECRET ?? ''; if (!want || !got) return false; const a = Buffer.from(got), b = Buffer.from(want); return a.length === b.length && timingSafeEqual(a, b); };

export async function POST(req: Request) {
  if (!okSecret(req.headers.get('x-cron-secret') ?? (req.headers.get('authorization') ?? '').replace(/^Bearer /, ''))) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const db = supabaseAdmin(), now = new Date();
  const { data: profs } = await db.from('recovery_profiles').select('user_id, sports, sport_log').not('sports', 'is', null);
  const ids = (profs ?? []).map(p => p.user_id);
  if (!ids.length) return NextResponse.json({ ok: true, users: 0 });
  const [{ data: names }, { data: users }] = await Promise.all([db.from('user_profiles').select('user_id, name').in('user_id', ids), db.from('users').select('id, locale').in('id', ids)]);
  const nameOf = new Map((names ?? []).map(n => [n.user_id, String(n.name).split(' ')[0]])), locOf = new Map((users ?? []).map(u => [u.id, u.locale as 'nl' | 'en']));
  const created: { user_id: string; key: string }[] = [];
  for (const p of profs ?? []) {
    const base = emptySports(), s = p.sports as Partial<SportsData>;
    const d: SportsData = { plans: s.plans ?? [], log: (p.sport_log as SportsData['log']) ?? {}, prefs: { ...base.prefs, ...(s.prefs ?? {}) } };
    const nl = (locOf.get(p.user_id) ?? 'nl') === 'nl', name = nameOf.get(p.user_id) ?? '';
    const rows: Record<string, unknown>[] = [];
    if (d.prefs.afterSport) for (const o of pendingCheckins(d, now).slice(0, 2)) {
      const what = sportName(o.sport, nl ? 'nl' : 'en', o.name).toLowerCase();
      rows.push({ user_id: p.user_id, key: `sport:${o.key}`, kind: 'sport_checkin', url: `/?checkin=${encodeURIComponent(o.key)}`, data: { occKey: o.key },
        title: nl ? `Je ${what}training zit erop` : `Your ${what} session is done`,
        body: nl ? `Hé ${name}! Je ${what}training zit erop. Hoe ging het? Vul je check-in in, dan past Physics BF je schema aan.` : `Hey ${name}! Your ${what} session is done. How did it go? Fill in your check-in and Physics BF adapts your plan.` });
    }
    if (d.prefs.morning) {
      const today = todayIn(d.prefs.tz, now), at = zonedToUtc(today, d.prefs.morningTime, d.prefs.tz);
      if (now >= at && now.getTime() - at.getTime() < 3 * 3600_000) {
        const { count } = await db.from('recovery_checkins').select('id', { count: 'exact', head: true }).eq('user_id', p.user_id).eq('date', today);
        if (!count) rows.push({ user_id: p.user_id, key: `morning:${today}`, kind: 'morning', url: '/?morning=1',
          title: nl ? 'Goedemorgen! Even inchecken' : 'Good morning! Quick check-in', body: nl ? `Hoe heb je geslapen, ${name}? Met je ochtendcheck stemt Physics BF de training van vandaag af.` : `How did you sleep, ${name}? Your morning check tunes today's training.` });
      }
    }
    if (!rows.length) continue;
    const { data: ins } = await db.from('notifications').upsert(rows, { onConflict: 'user_id,key', ignoreDuplicates: true }).select('user_id, key');
    created.push(...(ins ?? []));
  }
  let pushed = 0;
  if (pushConfigured() && created.length) {
    const users = [...new Set(created.map(c => c.user_id))];
    const { data: subs } = await db.from('push_subscriptions').select('id, user_id, endpoint, failures').in('user_id', users);
    for (const sub of subs ?? []) {
      try {
        const st = await sendPush(sub.endpoint);
        if (st === 404 || st === 410) await db.from('push_subscriptions').delete().eq('id', sub.id);
        else if (st >= 200 && st < 300) { pushed++; await db.from('push_subscriptions').update({ last_ok_at: now.toISOString(), failures: 0 }).eq('id', sub.id); }
        else await db.from('push_subscriptions').update({ failures: sub.failures + 1 }).eq('id', sub.id);
      } catch { await db.from('push_subscriptions').update({ failures: sub.failures + 1 }).eq('id', sub.id); }
    }
    await db.from('notifications').update({ pushed_at: now.toISOString() }).in('key', created.map(c => c.key)).in('user_id', users).is('pushed_at', null);
  }
  return NextResponse.json({ ok: true, users: ids.length, created: created.length, pushed });
}
export const GET = POST;
