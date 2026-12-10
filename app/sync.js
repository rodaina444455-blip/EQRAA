'use client';

import { useEffect, useRef } from 'react';
import { getClient } from './auth';

export const OWNER_KEY = 'iqra-owner';
const LISTS = ['exams', 'decks', 'tasks', 'notes', 'results', 'aiSets'];

export const emptyData = () => ({ exams: [], decks: [], tasks: [], notes: [], results: [], aiSets: [] });
const clean = (value) => {
  const out = emptyData();
  LISTS.forEach((key) => { if (Array.isArray(value?.[key])) out[key] = value[key]; });
  return out;
};
// يضم بيانات الضيف (local) إلى بيانات الحساب (remote) دون تكرار، وبيانات الحساب لها الأولوية.
export const mergeData = (remote, local) => {
  const r = clean(remote); const l = clean(local); const out = emptyData();
  LISTS.forEach((key) => {
    const ids = new Set(r[key].map((item) => item?.id).filter(Boolean));
    out[key] = [...r[key], ...l[key].filter((item) => !item?.id || !ids.has(item.id))];
  });
  return out;
};

export function useCloudSync({ user, ready, exams, decks, tasks, notes, results, aiSets, apply, notify }) {
  const userId = user?.id || null;
  const sync = useRef({ syncedFor: null, skip: false, dirty: false, stamp: 0, timer: null });
  const latest = useRef({ exams, decks, tasks, notes, results, aiSets });
  latest.current = { exams, decks, tasks, notes, results, aiSets };
  const applyRef = useRef(apply); applyRef.current = apply;
  const notifyRef = useRef(notify); notifyRef.current = notify;

  const push = async (id) => {
    const supabase = getClient();
    const updatedAt = new Date().toISOString();
    const { error } = await supabase.from('user_data').upsert({ user_id: id, data: latest.current, updated_at: updatedAt });
    if (error) throw error;
    sync.current.stamp = Date.parse(updatedAt);
  };

  // 1) أول مزامنة عند تسجيل الدخول
  useEffect(() => {
    const supabase = getClient();
    sync.current.syncedFor = null;
    if (!ready || !supabase || !userId) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const { data: row, error } = await supabase.from('user_data').select('data, updated_at').eq('user_id', userId).maybeSingle();
        if (cancelled) return;
        if (error) throw error;
        let owner = null;
        try { owner = localStorage.getItem(OWNER_KEY); } catch { /* تجاهل */ }
        const local = clean(latest.current);
        let next = local;
        if (row) next = owner === userId ? clean(row.data) : owner ? clean(row.data) : mergeData(row.data, local);
        try { localStorage.setItem(OWNER_KEY, userId); } catch { /* تجاهل */ }
        sync.current.syncedFor = userId;
        sync.current.skip = Boolean(row);
        applyRef.current(next);
        latest.current = next;
        if (!row || !owner) { await push(userId); }
        else sync.current.stamp = Date.parse(row.updated_at);
      } catch {
        if (!cancelled) notifyRef.current?.('تعذّرت المزامنة الآن، بياناتك محفوظة على جهازك.');
      }
    })();
    return () => { cancelled = true; };
  }, [ready, userId]);

  // 2) حفظ أي تعديل في الحساب (بعد ثانية ونصف من آخر تعديل)
  useEffect(() => {
    const state = sync.current;
    if (!ready || !userId || state.syncedFor !== userId) return undefined;
    if (state.skip) { state.skip = false; return undefined; }
    state.dirty = true;
    window.clearTimeout(state.timer);
    state.timer = window.setTimeout(async () => {
      try { await push(userId); state.dirty = false; }
      catch { notifyRef.current?.('تعذّر حفظ آخر تعديل في حسابك، هنحاول تاني.'); }
    }, 1500);
    return () => window.clearTimeout(state.timer);
  }, [exams, decks, tasks, notes, results, aiSets, ready, userId]);

  // 3) سحب تعديلات الأجهزة الأخرى عند رجوعك للتطبيق، وحفظ فوري عند تركه
  useEffect(() => {
    if (!ready || !userId) return undefined;
    const state = sync.current;
    const pull = async () => {
      if (state.syncedFor !== userId || state.dirty) return;
      try {
        const { data: row } = await getClient().from('user_data').select('data, updated_at').eq('user_id', userId).maybeSingle();
        if (!row || state.dirty) return;
        const remoteStamp = Date.parse(row.updated_at);
        if (remoteStamp === state.stamp) return;
        state.stamp = remoteStamp; state.skip = true;
        applyRef.current(clean(row.data));
      } catch { /* نحاول في المرة الجاية */ }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') pull();
      else if (state.dirty && state.syncedFor === userId) { window.clearTimeout(state.timer); push(userId).then(() => { state.dirty = false; }).catch(() => {}); }
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', pull);
    return () => { document.removeEventListener('visibilitychange', onVisibility); window.removeEventListener('focus', pull); };
  }, [ready, userId]);
}
