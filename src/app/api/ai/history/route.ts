import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/ai/guard';
export const runtime = 'nodejs';
export async function GET() { const u = await currentUser(); if (!u.sb || !u.id) return NextResponse.json({ items: [] }); const { data } = await u.sb.from('ai_messages').select('id, role, content, page, meta, created_at').order('created_at', { ascending: false }).limit(40); return NextResponse.json({ items: (data ?? []).reverse() }); }
export async function DELETE() { const u = await currentUser(); if (!u.sb || !u.id) return NextResponse.json({ error: 'unauthorized' }, { status: 401 }); await u.sb.from('ai_messages').delete().eq('user_id', u.id); return NextResponse.json({ ok: true }); }
