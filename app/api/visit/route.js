import { NextResponse } from 'next/server';
import { adminClient, sendTelegram } from '../../lib/server';

export const dynamic = 'force-dynamic';

// عدّاد زيارات إجمالي فقط: لا نخزّن IP ولا أي بيانات تعريفية.
export async function POST() {
  const supabase = adminClient();
  if (!supabase) return NextResponse.json({ ok: false }, { status: 200 });
  const { data, error } = await supabase.rpc('register_visit');
  if (error || !data?.length) return NextResponse.json({ ok: false }, { status: 200 });
  const { total, should_notify: shouldNotify } = data[0];
  if (shouldNotify) await sendTelegram(`👀 زيارة جديدة لموقع اقرأ\nإجمالي الزيارات: ${total}`);
  return NextResponse.json({ ok: true });
}
