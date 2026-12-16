// GDPR-style data export: everything the signed-in user owns, as JSON. RLS scopes every query.
import { NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';

const TABLES = ['users', 'user_profiles', 'fitness_goals', 'exercise_preferences', 'physical_restrictions', 'workout_programs', 'workout_days',
  'workout_exercises', 'workout_sessions', 'completed_sets', 'personal_records', 'progress_measurements', 'ai_recommendations', 'user_feedback', 'performance_results', 'activities', 'daily_metrics', 'user_goals', 'planned_routes', 'nutrition_profiles', 'food_logs', 'nutrition_checkins', 'recovery_profiles', 'recovery_checkins', 'training_evaluations'] as const;
/** tables from later migrations: skipped (not failed) when the migration hasn't run yet */
const OPTIONAL = new Set<string>(['nutrition_profiles', 'food_logs', 'nutrition_checkins', 'recovery_profiles', 'recovery_checkins', 'training_evaluations']);

export async function GET() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const out: Record<string, unknown> = { exportedAt: new Date().toISOString(), userId: user.id, email: user.email };
  for (const t of TABLES) {
    const { data, error } = await sb.from(t).select('*');
    if (error && OPTIONAL.has(t)) continue;
    if (error) return NextResponse.json({ error: `export failed (${t})` }, { status: 500 });
    out[t] = data;
  }
  return new NextResponse(JSON.stringify(out, null, 2), {
    headers: { 'content-type': 'application/json', 'content-disposition': `attachment; filename="formai-export-${new Date().toISOString().slice(0, 10)}.json"` },
  });
}
