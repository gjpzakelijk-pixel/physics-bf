import { NextResponse } from 'next/server';
import { pushConfigured, vapidPublic } from '@/lib/push/webpush';
export const dynamic = 'force-dynamic';
export function GET() { return NextResponse.json({ key: pushConfigured() ? vapidPublic() : null }); }
