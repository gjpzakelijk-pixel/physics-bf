// Subscription architecture. Payments are NOT active in the MVP: while PAYMENTS_ENABLED is false,
// every user gets premium features ("beta"). Feature gates already exist so Stripe can be switched on later.
import type { Plan } from './store/types';

export type Feature = 'adaptive_coach' | 'unlimited_adjustments' | 'advanced_analytics' | 'smart_replacements' | 'personal_overload' | 'advanced_programs';

export const PAYMENTS_ENABLED = (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_PAYMENTS_ENABLED === 'true');
export const FREE_WEEKLY_AI_ADJUSTMENTS = 3;

const PREMIUM: Feature[] = ['adaptive_coach', 'unlimited_adjustments', 'advanced_analytics', 'smart_replacements', 'personal_overload', 'advanced_programs'];

export function effectivePlan(plan: Plan): Plan { return PAYMENTS_ENABLED ? plan : 'premium'; }
export function can(plan: Plan, f: Feature): boolean { return effectivePlan(plan) === 'premium' || !PREMIUM.includes(f); }

export const PRICES = { monthly: { eur: 9.99, stripePriceEnv: 'STRIPE_PRICE_MONTHLY' }, yearly: { eur: 79, stripePriceEnv: 'STRIPE_PRICE_YEARLY' } };
