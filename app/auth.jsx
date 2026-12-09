'use client';

import { useCallback, useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { LoaderCircle, LogIn, UserPlus, X } from 'lucide-react';

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const AUTH_ENABLED = Boolean(URL && ANON);
export const GUEST_KEY = 'iqra-guest';

let client = null;
const getClient = () => {
  if (!AUTH_ENABLED) return null;
  if (!client) client = createClient(URL, ANON);
  return client;
};

const translate = (message = '') => {
  const m = message.toLowerCase();
  if (m.includes('invalid login')) return 'البريد أو كلمة المرور غير صحيحة.';
  if (m.includes('already registered') || m.includes('already been registered')) return 'هذا البريد مسجّل بالفعل، جرّب تسجيل الدخول.';
  if (m.includes('password') && m.includes('6')) return 'كلمة المرور يجب ألا تقل عن 6 أحرف.';
  if (m.includes('email') && m.includes('invalid')) return 'اكتب بريدًا إلكترونيًا صحيحًا.';
  if (m.includes('not confirmed')) return 'أكّد بريدك أولًا من الرسالة التي وصلتك.';
  if (m.includes('rate limit')) return 'محاولات كثيرة، انتظر قليلًا ثم أعد المحاولة.';
  return 'حدث خطأ، حاول مرة أخرى.';
};

export function useAuth() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(AUTH_ENABLED);

  useEffect(() => {
    const supabase = getClient();
    if (!supabase) return undefined;
    supabase.auth.getSession().then(({ data }) => { setUser(data.session?.user ?? null); setLoading(false); });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, []);

  const signIn = useCallback(async (email, password) => {
    const { error } = await getClient().auth.signInWithPassword({ email, password });
    if (error) throw new Error(translate(error.message));
  }, []);
  const signUp = useCallback(async (email, password, name) => {
    const { data, error } = await getClient().auth.signUp({ email, password, options: { data: { name } } });
    if (error) throw new Error(translate(error.message));
    return { needsConfirm: !data.session };
  }, []);
  const signInGoogle = useCallback(async () => {
    const { error } = await getClient().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } });
    if (error) throw new Error(translate(error.message));
  }, []);
  const signOut = useCallback(async () => { await getClient()?.auth.signOut(); }, []);

  return { enabled: AUTH_ENABLED, user, loading, signIn, signUp, signInGoogle, signOut };
}

export const displayName = (user) => user?.user_metadata?.name || user?.user_metadata?.full_name || user?.email?.split('@')[0] || '';

export function AuthModal({ auth, onClose, onGuest }) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    if (!email.trim() || !password) { setError('اكتب البريد وكلمة المرور.'); return; }
    setBusy(true); setError(''); setInfo('');
    try {
      if (mode === 'login') { await auth.signIn(email.trim(), password); onClose(); }
      else {
        const { needsConfirm } = await auth.signUp(email.trim(), password, name.trim());
        if (needsConfirm) setInfo('أرسلنا لك رسالة تأكيد على بريدك. افتحها ثم سجّل الدخول.');
        else onClose();
      }
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };
  const google = async () => { setError(''); try { await auth.signInGoogle(); } catch (err) { setError(err.message); } };

  return <div className="auth-backdrop" role="dialog" aria-modal="true" aria-label="تسجيل الدخول">
    <div className="auth-card">
      <button type="button" className="auth-close" aria-label="إغلاق" onClick={onGuest}><X size={18} /></button>
      <div className="brand-mark auth-mark"><span>ق</span><i /></div>
      <h2>{mode === 'login' ? 'أهلًا بعودتك' : 'أنشئ حسابك'}</h2>
      <p className="auth-sub">سجّل دخولك لتحتفظ بهويتك، أو كمّل بدون حساب وكل شيء يعمل عادي.</p>
      <button type="button" className="button button-outline auth-google" onClick={google}>المتابعة بحساب Google</button>
      <div className="auth-or"><span>أو</span></div>
      <form onSubmit={submit} className="auth-form">
        {mode === 'signup' && <label className="field">الاسم<input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="name" /></label>}
        <label className="field">البريد الإلكتروني<input type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
        <label className="field">كلمة المرور<input type="password" dir="ltr" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>
        {error && <div className="inline-message" role="alert">{error}</div>}
        {info && <div className="inline-message success" role="status">{info}</div>}
        <button className="button button-primary button-wide" type="submit" disabled={busy}>
          {busy ? <LoaderCircle className="spin" size={17} /> : mode === 'login' ? <LogIn size={16} /> : <UserPlus size={16} />}
          {mode === 'login' ? 'تسجيل الدخول' : 'إنشاء الحساب'}
        </button>
      </form>
      <button type="button" className="text-button auth-switch" onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setError(''); setInfo(''); }}>
        {mode === 'login' ? 'ليس لديك حساب؟ أنشئ واحدًا' : 'لديك حساب؟ سجّل الدخول'}
      </button>
      <button type="button" className="button button-quiet button-wide auth-guest" onClick={onGuest}>المتابعة بدون تسجيل</button>
    </div>
  </div>;
}
