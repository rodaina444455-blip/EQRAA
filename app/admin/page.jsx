'use client';

import { useEffect, useState } from 'react';
import { getClient } from '../auth';

export default function AdminPage() {
  const [state, setState] = useState({ status: 'loading', data: null });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const supabase = getClient();
      if (!supabase) { setState({ status: 'nologin' }); return; }
      const { data } = await supabase.auth.getSession();
      const token = data?.session?.access_token;
      if (!token) { if (!cancelled) setState({ status: 'nologin' }); return; }
      try {
        const response = await fetch('/api/admin/stats', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
        if (cancelled) return;
        if (response.status === 403) setState({ status: 'forbidden' });
        else if (!response.ok) setState({ status: 'error' });
        else setState({ status: 'ok', data: await response.json() });
      } catch { if (!cancelled) setState({ status: 'error' }); }
    })();
    return () => { cancelled = true; };
  }, []);

  const box = { maxWidth: 720, margin: '0 auto', padding: '24px 16px', fontFamily: 'inherit' };
  const card = { background: '#fff', border: '1px solid #e3dcf5', borderRadius: 14, padding: 16 };
  const { status, data } = state;

  if (status === 'loading') return <main style={box}><p>جارٍ التحميل...</p></main>;
  if (status === 'nologin') return <main style={box}><p>سجّلي الدخول من <a href="/">الصفحة الرئيسية</a> بحساب الأدمن، ثم ارجعي هنا.</p></main>;
  if (status === 'forbidden') return <main style={box}><p>هذه الصفحة غير متاحة لحسابك.</p></main>;
  if (status === 'error') return <main style={box}><p>تعذّر تحميل البيانات الآن، حاولي بعد قليل.</p></main>;

  return <main style={box}>
    <h1 style={{ fontSize: 22 }}>لوحة الإدارة</h1>
    <div style={{ display: 'flex', gap: 12, margin: '16px 0' }}>
      <div style={{ ...card, flex: 1 }}><small>عدد الزيارات</small><div style={{ fontSize: 28, fontWeight: 800 }}>{data.visits}</div></div>
      <div style={{ ...card, flex: 1 }}><small>المستخدمون المؤكَّدون</small><div style={{ fontSize: 28, fontWeight: 800 }}>{data.users.length}</div></div>
    </div>
    <div style={card}>
      <strong>المستخدمون (الاسم والبريد فقط)</strong>
      {data.users.length ? <ul style={{ listStyle: 'none', padding: 0, margin: '12px 0 0' }}>
        {data.users.map((user) => <li key={user.email} style={{ padding: '10px 0', borderTop: '1px solid #eee7fb' }}>
          <div style={{ fontWeight: 700 }}>{user.name || '—'}</div>
          <div dir="ltr" style={{ textAlign: 'right', opacity: 0.75, fontSize: 14 }}>{user.email}</div>
        </li>)}
      </ul> : <p>لا يوجد مستخدمون بعد.</p>}
    </div>
    <p style={{ fontSize: 12, opacity: 0.65, marginTop: 16 }}>لا تظهر هنا كلمات المرور ولا أي نشاط دراسي للمستخدمين.</p>
  </main>;
      }
