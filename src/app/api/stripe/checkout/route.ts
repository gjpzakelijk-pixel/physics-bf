// Prepared for Stripe Checkout. Disabled until NEXT_PUBLIC_PAYMENTS_ENABLED=true and Stripe keys are set.
import { NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';

export async function POST(req: Request) {
  if (process.env.NEXT_PUBLIC_PAYMENTS_ENABLED !== 'true' || !process.env.STRIPE_SECRET_KEY) return NextResponse.json({ error: 'payments_disabled' }, { status: 501 });
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const { interval } = await req.json().catch(() => ({ interval: 'monthly' }));
  const price = interval === 'yearly' ? process.env.STRIPE_PRICE_YEARLY : process.env.STRIPE_PRICE_MONTHLY;
  const origin = new URL(req.url).origin;
  // Stripe REST API via fetch (no SDK dependency needed).
  const form = new URLSearchParams({
    mode: 'subscription', 'line_items[0][price]': price ?? '', 'line_items[0][quantity]': '1',
    success_url: `${origin}/?upgraded=1`, cancel_url: `${origin}/`, client_reference_id: user.id, customer_email: user.email ?? '',
  });
  const r = await fetch('https://api.stripe.com/v1/checkout/sessions', { method: 'POST', headers: { authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}` }, body: form });
  const data = await r.json();
  if (!r.ok) return NextResponse.json({ error: data.error?.message ?? 'stripe_error' }, { status: 502 });
  return NextResponse.json({ url: data.url });
}
