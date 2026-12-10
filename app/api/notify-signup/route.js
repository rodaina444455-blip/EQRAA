import { NextResponse } from 'next/server';
import { adminClient, bearer, nameOf, sendTelegram } from '../../lib/server';

export const dynamic = 'force-dynamic';

const FRESH_MS = 3 * 24 * 60 * 60 * 1000;

// يُنادى بعد دخول المستخدم بجلسة صالحة (أي بعد تأكيد إيميله بالكود أو دخوله بـ Google).
export async function POST(request) {
  const supabase = adminClient();
  const token = bearer(request);
  if (!supabase || !token) return NextResponse.json({ ok: false }, { status: 401 });
  const { data, error } = await supabase.auth.getUser(token);
  const user = data?.user;
  if (error || !user || !user.email_confirmed_at) return NextResponse.json({ ok: false }, { status: 401 });

  const { error: insertError } = await supabase.from('notified_users').insert({ user_id: user.id });
  if (insertError) return NextResponse.json({ ok: true, duplicate: true });

  // الحسابات القديمة تُسجَّل بصمت حتى لا تصلك إشعارات عن مستخدمين مضى على تسجيلهم وقت.
  const isFresh = Date.now() - Date.parse(user.created_at) < FRESH_MS;
  if (isFresh) {
    const { count } = await supabase.from('notified_users').select('user_id', { count: 'exact', head: true });
    await sendTelegram(`🎉 مستخدم جديد أكّد حسابه\nالاسم: ${nameOf(user) || '—'}\nالبريد: ${user.email}\nعدد المسجّلين: ${count ?? '—'}`);
  }
  return NextResponse.json({ ok: true });
}
