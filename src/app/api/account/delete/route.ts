// Permanently deletes the signed-in user: private photos, then the auth user (all rows cascade).
import { NextResponse } from 'next/server';
import { supabaseAdmin, supabaseServer } from '@/lib/supabase/server';

export async function POST() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const admin = supabaseAdmin();
  const { data: files } = await admin.storage.from('progress-photos').list(user.id, { limit: 1000 });
  if (files?.length) await admin.storage.from('progress-photos').remove(files.map(f => `${user.id}/${f.name}`));
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return NextResponse.json({ error: 'delete failed' }, { status: 500 });
  await sb.auth.signOut();
  return NextResponse.json({ ok: true });
}
