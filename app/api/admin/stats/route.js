import { NextResponse } from 'next/server';
import { adminClient, bearer, nameOf } from '../../../lib/server';

export const dynamic = 'force-dynamic';

// يرجع فقط: عدد الزيارات + قائمة (الاسم والإيميل). لا باسورد ولا أي نشاط دراسي.
export async function GET(request) {
  const supabase = adminClient();
  const adminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const token = bearer(request);
  if (!supabase || !adminEmail || !token) return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  const { data, error } = await supabase.auth.getUser(token);
  const requester = data?.user;
  if (error || !requester || !requester.email_confirmed_at || (requester.email || '').toLowerCase() !== adminEmail) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const perPage = 1000;
  const users = [];
  for (let page = 1; page <= 10; page += 1) {
    const { data: list, error: listError } = await supabase.auth.admin.listUsers({ page, perPage });
    if (listError) return NextResponse.json({ error: 'failed' }, { status: 500 });
    users.push(...list.users);
    if (list.users.length < perPage) break;
  }
  users.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));

  const { data: stats } = await supabase.from('site_stats').select('visits').eq('id', 1).maybeSingle();
  return NextResponse.json({
    visits: Number(stats?.visits || 0),
    total: users.length,
    users: users.filter((user) => user.email_confirmed_at).map((user) => ({ name: nameOf(user), email: user.email })),
  }, { headers: { 'Cache-Control': 'no-store' } });
}
