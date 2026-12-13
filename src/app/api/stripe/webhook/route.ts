// Stripe webhook (prepared). Verifies the signature, then sets users.plan with the service role.
// The plan column cannot be written by users themselves (column privileges revoked in the migration).
import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/server';

export const runtime = 'nodejs';

function verify(payload: string, header: string | null, secret: string) {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(',').map(kv => kv.split('=') as [string, string]));
  const expected = crypto.createHmac('sha256', secret).update(`${parts.t}.${payload}`).digest('hex');
  const fresh = Math.abs(Date.now() / 1000 - Number(parts.t)) < 300;
  const a = Buffer.from(expected), b = Buffer.from(parts.v1 ?? '');
  return fresh && a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: 'payments_disabled' }, { status: 501 });
  const payload = await req.text();
  if (!verify(payload, req.headers.get('stripe-signature'), secret)) return NextResponse.json({ error: 'bad_signature' }, { status: 400 });
  const event = JSON.parse(payload);
  const admin = supabaseAdmin();
  const obj = event.data?.object ?? {};
  switch (event.type) {
    case 'checkout.session.completed':
      await admin.from('users').update({ plan: 'premium', stripe_customer_id: obj.customer, subscription_status: 'active' }).eq('id', obj.client_reference_id);
      break;
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted': {
      const active = event.type === 'customer.subscription.updated' && ['active', 'trialing'].includes(obj.status);
      await admin.from('users').update({ plan: active ? 'premium' : 'free', subscription_status: obj.status,
        subscription_renews_at: obj.current_period_end ? new Date(obj.current_period_end * 1000).toISOString() : null }).eq('stripe_customer_id', obj.customer);
      break;
    }
  }
  return NextResponse.json({ received: true });
}
