'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Accessibility, AlarmClock, Download, MessageCircle, Send, ArrowLeft, ArrowRight, BookOpen, Check, CheckCircle2,
  ChevronLeft, ChevronRight, Copy, FileText, GraduationCap, ImagePlus, Layers3, ListChecks,
  LoaderCircle, LogIn, Menu, Pause, Pencil, Play, Plus, RotateCcw, Search, Sparkles, StickyNote, Timer,
  Trash2, Trophy, X,
} from 'lucide-react';

import { AUTH_ENABLED, AuthModal, GUEST_KEY, displayName, getClient, useAuth } from './auth';
import { OWNER_KEY, useCloudSync } from './sync';

const SECTIONS = [
  { id: 'home', label: 'الرئيسية', icon: BookOpen },
  { id: 'exams', label: 'الامتحانات', icon: GraduationCap },
  { id: 'summary', label: 'تلخيص الدرس', icon: FileText },
  { id: 'ask', label: 'اسأل', icon: MessageCircle },
  { id: 'notes', label: 'الملحوظات', icon: StickyNote },
  { id: 'cards', label: 'البطاقات التعليمية', icon: Layers3 },
  { id: 'aicards', label: 'بطاقات بالذكاء الاصطناعي', icon: Sparkles },
  { id: 'tasks', label: 'قائمة المهام', icon: ListChecks },
  { id: 'progress', label: 'تقدّمي', icon: Trophy },
  { id: 'focus', label: 'أدوات التركيز', icon: Timer },
];
const KEY = 'iqra-v1';
const uid = () => Math.random().toString(36).slice(2, 10);
const clone = (value) => JSON.parse(JSON.stringify(value));
const MAX_IMAGES = 3;
const NOTE_CATS = ['محاضرات', 'أفكار', 'مهم', 'عام'];
const readImage = (file) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    const scale = Math.min(1, 1400 / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    URL.revokeObjectURL(url);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
    resolve({ id: uid(), name: file.name, data: dataUrl.split(',')[1], mimeType: 'image/jpeg', preview: dataUrl });
  };
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('تعذر قراءة الصورة. جرّب صورة أخرى.')); };
  img.src = url;
});
const navTitles = Object.fromEntries(SECTIONS.map((section) => [section.id, section.label]));

function IconButton({ label, onClick, children, danger = false, className = '' }) {
  return <button type="button" className={`icon-button ${danger ? 'danger' : ''} ${className}`} aria-label={label} title={label} onClick={onClick}>{children}</button>;
}
function ProgressPanel({ results, tasks }) {
  const recent = results.slice(-8);
  const done = tasks.filter((task) => task.done).length;
  const total = tasks.length;
  const taskPercent = total ? Math.round((done / total) * 100) : 0;
  const average = results.length ? Math.round(results.reduce((sum, item) => sum + (item.score / item.total) * 100, 0) / results.length) : 0;
  return <section className="progress-panel" aria-label="تقدّمك">
    <div className="progress-card"><div className="progress-head"><h2>درجات امتحاناتك</h2><span>{results.length ? `المتوسط ${average}%` : 'لا توجد نتائج بعد'}</span></div>
      {recent.length ? <div className="score-chart" role="img" aria-label="رسم بياني لدرجات الامتحانات">{recent.map((item) => { const percent = Math.round((item.score / item.total) * 100); return <div className="score-col" key={item.id}><span className="score-value">{percent}%</span><div className="score-track"><div className="score-bar" style={{ height: `${Math.max(percent, 4)}%` }} /></div><small title={item.title}>{item.title.replace('امتحان: ', '').slice(0, 10)}</small></div>; })}</div> : <p className="progress-empty">أنهِ امتحانًا ليظهر هنا رسم بياني لدرجاتك.</p>}
    </div>
    <div className="progress-card"><div className="progress-head"><h2>المهام المنجزة</h2><span>{done} من {total}</span></div><div className="task-progress" role="progressbar" aria-valuenow={taskPercent} aria-valuemin={0} aria-valuemax={100} aria-label="نسبة المهام المنجزة"><div style={{ width: `${taskPercent}%` }} /></div><p className="progress-note">{total ? `أنجزت ${taskPercent}% من مهامك` : 'أضف مهامًا في قائمة المهام لتتابع تقدّمك.'}</p></div>
  </section>;
}
function ImagePicker({ images, onAdd, onRemove, max = MAX_IMAGES }) {
  return <div className="field grow"><span>صور الدرس (اختياري، حتى {max} صور)</span><div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginTop: 6 }}>{images.map((image) => <div key={image.id} style={{ position: 'relative' }}><img src={image.preview} alt={image.name} style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 10, border: '1px solid #5b43c42c' }} /><button type="button" aria-label="حذف الصورة" onClick={() => onRemove(image.id)} style={{ position: 'absolute', top: -6, insetInlineStart: -6, width: 20, height: 20, borderRadius: 10, border: 0, background: '#5b43c4', color: '#fff', fontSize: 12, lineHeight: '20px', padding: 0 }}>×</button></div>)}{images.length < max && <label className="button button-outline button-small" style={{ cursor: 'pointer' }}><ImagePlus size={16} /> أضف صورة<input type="file" accept="image/*" multiple hidden onChange={onAdd} /></label>}</div></div>;
}
function SectionTitle({ eyebrow, title, description, action }) {
  return <div className="section-title"><div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1>{description && <p>{description}</p>}</div>{action}</div>;
}
function EmptyState({ icon: Icon = BookOpen, title, text }) {
  return <div className="empty-state"><span className="empty-icon"><Icon size={23} /></span><strong>{title}</strong><p>{text}</p></div>;
}
function formatClock(totalSeconds, centiseconds = false) {
  const safe = Math.max(0, totalSeconds);
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = Math.floor(safe % 60);
  const fraction = Math.floor((safe % 1) * (centiseconds ? 100 : 10));
  const main = hours > 0 ? `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}` : `${String(minutes).padStart(2, '0')}`;
  return `${main}:${String(seconds).padStart(2, '0')}${centiseconds ? `.${String(fraction).padStart(2, '0')}` : ''}`;
}

export default function Home() {
  const [section, setSection] = useState('home');
  const auth = useAuth();
  const [authOpen, setAuthOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [exams, setExams] = useState([]);
  const [decks, setDecks] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [notes, setNotes] = useState([]);
  const [results, setResults] = useState([]);
  const [a11y, setA11y] = useState({ size: 0, contrast: false, readable: false, calm: false });
  const [a11yOpen, setA11yOpen] = useState(false);
  const [askMessages, setAskMessages] = useState([]);
  const [askInput, setAskInput] = useState('');
  const [askBusy, setAskBusy] = useState(false);
  const [askError, setAskError] = useState('');
  const askEndRef = useRef(null);
  const [summaryImageUrl, setSummaryImageUrl] = useState('');
  const [installEvent, setInstallEvent] = useState(null);
  const [noteEditor, setNoteEditor] = useState(null);
  const [noteQuery, setNoteQuery] = useState('');
  const [noteFilter, setNoteFilter] = useState('الكل');
  const [toast, setToast] = useState('');
  const [examEditor, setExamEditor] = useState(null);
  const [questionDraft, setQuestionDraft] = useState(null);
  const [aiForm, setAiForm] = useState({ topic: '', count: '5', difficulty: 'متوسط', type: 'اختيار من متعدد' });
  const [aiImages, setAiImages] = useState([]);
  const [summaryText, setSummaryText] = useState('');
  const [summaryImages, setSummaryImages] = useState([]);
  const [summaryBusy, setSummaryBusy] = useState(false);
  const [summaryError, setSummaryError] = useState('');
  const [summaryResult, setSummaryResult] = useState(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState('');
  const [activeExam, setActiveExam] = useState(null);
  const [examStage, setExamStage] = useState('');
  const [examIndex, setExamIndex] = useState(0);
  const [examAnswers, setExamAnswers] = useState({});
  const [examScore, setExamScore] = useState(null);
  const [cardsDone, setCardsDone] = useState(false);
  const [aiCardsDone, setAiCardsDone] = useState(false);
  const [aiSets, setAiSets] = useState([]);
  const [aiCardForm, setAiCardForm] = useState({ topic: '', text: '', count: '8' });
  const [aiCardImages, setAiCardImages] = useState([]);
  const [aiCardBusy, setAiCardBusy] = useState(false);
  const [aiCardError, setAiCardError] = useState('');
  const [aiSetId, setAiSetId] = useState('');
  const [aiCardIndex, setAiCardIndex] = useState(0);
  const [aiCardFlipped, setAiCardFlipped] = useState(false);
  const [deckTitle, setDeckTitle] = useState('');
  const [selectedDeckId, setSelectedDeckId] = useState('');
  const [cardEditor, setCardEditor] = useState(null);
  const [cardIndex, setCardIndex] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);
  const [taskText, setTaskText] = useState('');
  const [taskEditId, setTaskEditId] = useState('');
  const [taskFilter, setTaskFilter] = useState('all');
  const [stopwatchRunning, setStopwatchRunning] = useState(false);
  const [stopwatchElapsed, setStopwatchElapsed] = useState(0);
  const [stopwatchStartedAt, setStopwatchStartedAt] = useState(0);
  const [timerDraft, setTimerDraft] = useState({ minutes: '25', seconds: '00' });
  const [timerRemaining, setTimerRemaining] = useState(0);
  const [timerEndAt, setTimerEndAt] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerFinished, setTimerFinished] = useState(false);

  useEffect(() => { setCardsDone(false); setCardIndex(0); setCardFlipped(false); }, [selectedDeckId]);
  useEffect(() => { setAiCardsDone(false); }, [aiSetId]);
  useEffect(() => {
    if (!ready) return;
    try {
      const last = Number(localStorage.getItem('iqra-visit') || 0);
      if (Date.now() - last < 30 * 60 * 1000) return;
      localStorage.setItem('iqra-visit', String(Date.now()));
      fetch('/api/visit', { method: 'POST' }).catch(() => {});
    } catch { /* تجاهل */ }
  }, [ready]);
  const signedUserId = auth.user?.id || '';
  useEffect(() => {
    if (!signedUserId) return;
    const flag = `iqra-notified-${signedUserId}`;
    try { if (localStorage.getItem(flag)) return; } catch { /* تجاهل */ }
    (async () => {
      try {
        const supabase = getClient();
        const { data } = await supabase.auth.getSession();
        const token = data?.session?.access_token;
        if (!token) return;
        const response = await fetch('/api/notify-signup', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
        if (response.ok) localStorage.setItem(flag, '1');
      } catch { /* تجاهل */ }
    })();
  }, [signedUserId]);
  useCloudSync({
    user: auth.user, ready, exams, decks, tasks, notes, results, aiSets, notify: setToast,
    apply: (data) => { setExams(data.exams); setDecks(data.decks); setTasks(data.tasks); setNotes(data.notes); setResults(data.results); setAiSets(data.aiSets); },
  });
  const logout = async () => {
    await auth.signOut();
    try { localStorage.removeItem(KEY); localStorage.removeItem(OWNER_KEY); } catch { /* تجاهل */ }
    setExams([]); setDecks([]); setTasks([]); setNotes([]); setResults([]); setAiSets([]);
    setAiSetId(''); setUserMenuOpen(false);
  };

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
      setExams(Array.isArray(saved?.exams) ? saved.exams : []);
      setDecks(Array.isArray(saved?.decks) ? saved.decks : []);
      setTasks(Array.isArray(saved?.tasks) ? saved.tasks : []);
      setNotes(Array.isArray(saved?.notes) ? saved.notes : []);
      setResults(Array.isArray(saved?.results) ? saved.results : []);
      setAiSets(Array.isArray(saved?.aiSets) ? saved.aiSets : []);
    } catch {
      setExams([]); setDecks([]); setTasks([]); setNotes([]); setResults([]); setAiSets([]);
    }
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready || !AUTH_ENABLED || auth.loading || auth.user) return;
    try { if (!localStorage.getItem(GUEST_KEY)) setAuthOpen(true); } catch { setAuthOpen(true); }
  }, [ready, auth.loading, auth.user]);
  useEffect(() => { if (auth.user) setAuthOpen(false); }, [auth.user]);
  useEffect(() => {
    const onPrompt = (event) => { event.preventDefault(); setInstallEvent(event); };
    const onInstalled = () => setInstallEvent(null);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
    return () => { window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstalled); };
  }, []);
  useEffect(() => {
    askEndRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [askMessages, askBusy]);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('iqra-a11y') || 'null');
      if (saved && typeof saved === 'object') setA11y({ size: [0, 1, 2].includes(saved.size) ? saved.size : 0, contrast: Boolean(saved.contrast), readable: Boolean(saved.readable), calm: Boolean(saved.calm) });
    } catch { /* تجاهل الإعدادات التالفة */ }
  }, []);
  useEffect(() => {
    try { localStorage.setItem('iqra-a11y', JSON.stringify(a11y)); } catch { /* تجاهل */ }
  }, [a11y]);
  useEffect(() => {
    if (!ready) return;
    try { localStorage.setItem(KEY, JSON.stringify({ exams, decks, tasks, notes, results, aiSets })); } catch { setToast('تعذر حفظ البيانات على هذا الجهاز.'); }
  }, [exams, decks, tasks, notes, results, aiSets, ready]);
  useEffect(() => {
    if (!toast) return undefined;
    const timeout = window.setTimeout(() => setToast(''), 3200);
    return () => window.clearTimeout(timeout);
  }, [toast]);
  useEffect(() => {
    if (!stopwatchRunning) return undefined;
    const tick = () => setStopwatchElapsed((Date.now() - stopwatchStartedAt) / 1000);
    tick(); const interval = window.setInterval(tick, 50);
    return () => window.clearInterval(interval);
  }, [stopwatchRunning, stopwatchStartedAt]);
  useEffect(() => {
    if (!timerRunning) return undefined;
    const tick = () => {
      const next = Math.max(0, Math.ceil((timerEndAt - Date.now()) / 1000));
      setTimerRemaining(next);
      if (next <= 0) { setTimerRunning(false); setTimerFinished(true); setToast('انتهى الوقت! أحسنت على تركيزك.'); }
    };
    tick(); const interval = window.setInterval(tick, 200);
    return () => window.clearInterval(interval);
  }, [timerRunning, timerEndAt]);

  const openSection = (id) => { setSection(id); setMenuOpen(false); setExamStage(''); setExamEditor(null); };
  const pendingCount = tasks.filter((task) => !task.done).length;
  const selectedDeck = decks.find((deck) => deck.id === selectedDeckId) || decks[0] || null;
  const visibleTasks = tasks.filter((task) => taskFilter === 'all' || (taskFilter === 'done' ? task.done : !task.done));
  const totalReviewed = decks.reduce((sum, deck) => sum + deck.cards.reduce((n, card) => n + (card.reviewCount || 0), 0), 0);

  const startExam = (exam) => { setActiveExam(exam); setExamStage('taking'); setExamIndex(0); setExamAnswers({}); setExamScore(null); };
  const saveExam = () => {
    if (!examEditor?.title.trim()) { setToast('اكتب عنوانًا للامتحان أولًا.'); return; }
    if (!examEditor.questions.length) { setToast('أضف سؤالًا واحدًا على الأقل قبل الحفظ.'); return; }
    const next = { ...examEditor, id: examEditor.id || uid(), createdAt: examEditor.createdAt || Date.now() };
    setExams((previous) => examEditor.id ? previous.map((exam) => exam.id === next.id ? next : exam) : [next, ...previous]);
    setExamEditor(null); setQuestionDraft(null); setToast('تم حفظ الامتحان بنجاح.');
  };
  const addQuestion = () => {
    const question = questionDraft?.text?.trim();
    const options = (questionDraft?.options || []).map((option) => option.trim());
    if (!question) { setToast('اكتب نص السؤال.'); return; }
    if (options.filter(Boolean).length < 2) { setToast('أضف خيارين على الأقل.'); return; }
    if (questionDraft.answerIndex == null || !options[questionDraft.answerIndex]) { setToast('حدد الإجابة الصحيحة من الخيارات المكتملة.'); return; }
    const normalized = { ...questionDraft, id: questionDraft.id || uid(), text: question, options, answerIndex: Number(questionDraft.answerIndex) };
    const questions = [...examEditor.questions];
    if (questionDraft.id) questions[questionDraft.index] = normalized;
    else questions.push(normalized);
    setExamEditor({ ...examEditor, questions }); setQuestionDraft(null); setToast('أُضيف السؤال إلى الامتحان.');
  };
  const pickImages = async (event, current, setImages, setError) => {
    const files = Array.from(event.target.files || []).filter((file) => file.type.startsWith('image/'));
    event.target.value = '';
    if (!files.length) return;
    const room = MAX_IMAGES - current.length;
    if (room <= 0) { setError('الحد الأقصى 3 صور.'); return; }
    try {
      const added = await Promise.all(files.slice(0, room).map(readImage));
      setImages((list) => [...list, ...added].slice(0, MAX_IMAGES));
      setError(files.length > room ? 'تمت إضافة 3 صور فقط، وهذا هو الحد الأقصى.' : '');
    } catch (error) { setError(error.message || 'تعذر قراءة الصورة.'); }
  };
  const addImages = (event) => pickImages(event, aiImages, setAiImages, setAiError);
  const addSummaryImages = (event) => pickImages(event, summaryImages, setSummaryImages, setSummaryError);
  const generateSummary = async () => {
    if (!summaryText.trim() && !summaryImages.length) { setSummaryError('الصق نص الدرس أو أضف صورًا له أولًا.'); return; }
    setSummaryBusy(true); setSummaryError(''); setSummaryResult(null); setSummaryImageUrl('');
    try {
      const response = await fetch('/api/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: 'summary', text: summaryText, images: summaryImages.map(({ data, mimeType }) => ({ data, mimeType })) }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'تعذر تلخيص الدرس الآن.');
      if (!data.summary) throw new Error('لم يصل ملخص صالح من الخدمة. جرّب مرة أخرى.');
      setSummaryResult(data.summary);
    } catch (error) { setSummaryError(error.message || 'تعذر الاتصال بخدمة التلخيص.'); }
    finally { setSummaryBusy(false); }
  };
  const copySummary = async () => {
    if (!summaryResult) return;
    const lines = [summaryResult.title, summaryResult.overview, ...summaryResult.points.map((point) => `• ${point}`), ...summaryResult.terms.map((item) => `${item.term}: ${item.meaning}`)].filter(Boolean);
    try { await navigator.clipboard.writeText(lines.join('\n')); setToast('تم نسخ الملخص.'); } catch { setToast('تعذر نسخ الملخص.'); }
  };
  const generateWithAI = async () => {
    if (!aiForm.topic.trim() && !aiImages.length) { setAiError('أدخل موضوع الامتحان أو أضف صور الدرس أولًا.'); return; }
    setAiBusy(true); setAiError('');
    try {
      const response = await fetch('/api/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...aiForm, count: Number(aiForm.count), images: aiImages.map(({ data, mimeType }) => ({ data, mimeType })) }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'تعذر إنشاء الامتحان الآن.');
      if (!Array.isArray(data.questions) || !data.questions.length) throw new Error('لم تُستلم أسئلة صالحة من الخدمة. جرّب مرة أخرى.');
      const exam = { id: uid(), title: aiForm.topic.trim() ? `امتحان: ${aiForm.topic.trim()}` : 'امتحان من صور الدرس', type: aiForm.type, createdAt: Date.now(), questions: data.questions.map((question) => ({ ...question, id: uid() })) };
      setExams((previous) => [exam, ...previous]);
      setAiImages([]);
      startExam(exam);
    } catch (error) { setAiError(error.message || 'تعذر الاتصال بخدمة التوليد.'); }
    finally { setAiBusy(false); }
  };
  const submitExam = () => {
    const score = activeExam.questions.reduce((sum, question) => sum + (examAnswers[question.id] === Number(question.answerIndex) ? 1 : 0), 0);
    setExamScore(score); setExamStage('result');
    setResults((previous) => [...previous, { id: uid(), examId: activeExam.id, title: activeExam.title, score, total: activeExam.questions.length, date: Date.now() }].slice(-30));
  };
  const repeatExam = () => { setExamIndex(0); setExamAnswers({}); setExamScore(null); setExamStage('taking'); };
  const removeExam = (id) => { if (window.confirm('هل تريد حذف هذا الامتحان؟')) { setExams((items) => items.filter((item) => item.id !== id)); setToast('تم حذف الامتحان.'); } };

  const createDeck = () => {
    if (!deckTitle.trim()) { setToast('اكتب اسم المجموعة أولًا.'); return; }
    const deck = { id: uid(), title: deckTitle.trim(), cards: [] };
    setDecks((previous) => [deck, ...previous]); setSelectedDeckId(deck.id); setDeckTitle(''); setCardIndex(0); setToast('أُنشئت مجموعة البطاقات.');
  };
  const saveCard = () => {
    if (!cardEditor?.front.trim() || !cardEditor?.back.trim()) { setToast('اكتب السؤال والإجابة قبل الحفظ.'); return; }
    setDecks((previous) => previous.map((deck) => deck.id !== selectedDeck.id ? deck : ({ ...deck, cards: cardEditor.id ? deck.cards.map((card) => card.id === cardEditor.id ? { ...card, front: cardEditor.front.trim(), back: cardEditor.back.trim() } : card) : [...deck.cards, { id: uid(), front: cardEditor.front.trim(), back: cardEditor.back.trim(), reviewCount: 0 }] })));
    setCardEditor(null); setToast('تم حفظ البطاقة.');
  };
  const markCard = (known) => {
    if (!selectedDeck?.cards.length) return;
    const card = selectedDeck.cards[cardIndex];
    setDecks((previous) => previous.map((deck) => deck.id !== selectedDeck.id ? deck : ({ ...deck, cards: deck.cards.map((item) => item.id === card.id ? { ...item, reviewCount: (item.reviewCount || 0) + 1, known } : item) })));
    setCardFlipped(false);
    if (cardIndex >= selectedDeck.cards.length - 1) setCardsDone(true); else setCardIndex((index) => index + 1);
  };
  const deleteCard = (cardId) => { setDecks((previous) => previous.map((deck) => deck.id === selectedDeck.id ? { ...deck, cards: deck.cards.filter((card) => card.id !== cardId) } : deck)); setCardIndex(0); setToast('تم حذف البطاقة.'); };

  const saveTask = (event) => {
    event.preventDefault();
    if (!taskText.trim()) { setToast('اكتب وصف المهمة.'); return; }
    if (taskEditId) setTasks((previous) => previous.map((task) => task.id === taskEditId ? { ...task, text: taskText.trim() } : task));
    else setTasks((previous) => [{ id: uid(), text: taskText.trim(), done: false }, ...previous]);
    setTaskText(''); setTaskEditId('');
  };
  const toggleTask = (id) => setTasks((previous) => previous.map((task) => task.id === id ? { ...task, done: !task.done } : task));
  const deleteTask = (id) => setTasks((previous) => previous.filter((task) => task.id !== id));
  const activeAiSet = aiSets.find((set) => set.id === aiSetId) || null;
  const addCardImages = (event) => pickImages(event, aiCardImages, setAiCardImages, setAiCardError);
  const generateAiCards = async () => {
    if (!aiCardForm.topic.trim() && !aiCardForm.text.trim() && !aiCardImages.length) { setAiCardError('أدخل موضوعًا أو الصق نص الدرس أو أضف صورًا أولًا.'); return; }
    setAiCardBusy(true); setAiCardError('');
    try {
      const response = await fetch('/api/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: 'flashcards', topic: aiCardForm.topic, text: aiCardForm.text, count: Number(aiCardForm.count), images: aiCardImages.map(({ data, mimeType }) => ({ data, mimeType })) }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'تعذر إنشاء البطاقات الآن.');
      if (!Array.isArray(data.cards) || !data.cards.length) throw new Error('لم تُستلم بطاقات صالحة من الخدمة. جرّب مرة أخرى.');
      const set = { id: uid(), title: aiCardForm.topic.trim() ? `بطاقات: ${aiCardForm.topic.trim()}` : 'بطاقات من درسك', createdAt: Date.now(), cards: data.cards.map((card) => ({ id: uid(), front: card.front, back: card.back, reviewCount: 0 })) };
      setAiSets((previous) => [set, ...previous]);
      setAiCardForm({ topic: '', text: '', count: aiCardForm.count }); setAiCardImages([]);
      setAiSetId(set.id); setAiCardIndex(0); setAiCardFlipped(false); setToast('جهّزنا بطاقاتك، ابدأ المراجعة!');
    } catch (error) { setAiCardError(error.message || 'تعذر إنشاء البطاقات الآن.'); }
    finally { setAiCardBusy(false); }
  };
  const markAiCard = (known) => {
    if (!activeAiSet?.cards.length) return;
    const card = activeAiSet.cards[aiCardIndex];
    setAiSets((previous) => previous.map((set) => set.id !== activeAiSet.id ? set : ({ ...set, cards: set.cards.map((item) => item.id === card.id ? { ...item, reviewCount: (item.reviewCount || 0) + 1, known } : item) })));
    setAiCardFlipped(false);
    if (aiCardIndex >= activeAiSet.cards.length - 1) setAiCardsDone(true); else setAiCardIndex((index) => index + 1);
  };
  const removeAiSet = (id) => { setAiSets((previous) => previous.filter((set) => set.id !== id)); if (aiSetId === id) setAiSetId(''); };
  const retryWrong = () => {
    const wrong = activeExam.questions.filter((question) => examAnswers[question.id] !== Number(question.answerIndex));
    if (!wrong.length) { setToast('أجبت عن كل الأسئلة بشكل صحيح!'); return; }
    startExam({ ...activeExam, id: uid(), title: `${activeExam.title.replace(' (الأسئلة الغلط)', '')} (الأسئلة الغلط)`, questions: wrong });
  };
  const sendAsk = async (textArg) => {
    const text = (typeof textArg === 'string' ? textArg : askInput).trim();
    if (!text || askBusy) return;
    const next = [...askMessages, { role: 'user', text }];
    setAskMessages(next); setAskInput(''); setAskBusy(true); setAskError('');
    try {
      const response = await fetch('/api/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: 'chat', messages: next.slice(-10) }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'تعذر الحصول على إجابة الآن.');
      setAskMessages((current) => [...current, { role: 'model', text: data.reply }]);
    } catch (error) { setAskError(error.message || 'تعذر الاتصال بالخدمة.'); }
    finally { setAskBusy(false); }
  };
  const installApp = async () => {
    if (!installEvent) return;
    installEvent.prompt();
    try { await installEvent.userChoice; } catch { /* تجاهل */ }
    setInstallEvent(null);
  };
  const renderSummaryImage = async () => {
    if (!summaryResult) return;
    const fontName = "'Playpen Sans Arabic', 'Cairo', sans-serif";
    try { if (document.fonts?.load) await Promise.all([document.fonts.load(`700 30px ${fontName}`), document.fonts.load(`400 28px ${fontName}`)]); } catch { /* تجاهل */ }
    const W = 1080; const lineH = 66; const rightEdge = W - 120; const textWidth = W - 120 - 70;
    const probe = document.createElement('canvas').getContext('2d');
    probe.direction = 'rtl';
    const rows = [];
    const addBlock = (text, { size = 30, weight = 400, color = '#1f2a6b', bullet = false } = {}) => {
      probe.font = `${weight} ${size}px ${fontName}`;
      const prefix = bullet ? '• ' : '';
      let current = ''; let first = true;
      const push = (value) => { rows.push({ text: (first ? prefix : '') + value, size, weight, color, indent: bullet && !first ? 34 : 0 }); first = false; };
      String(text).split(/\s+/).filter(Boolean).forEach((word) => {
        const trial = current ? `${current} ${word}` : word;
        const limit = textWidth - (bullet && !first ? 34 : 0);
        if (current && probe.measureText((first ? prefix : '') + trial).width > limit) { push(current); current = word; } else current = trial;
      });
      if (current) push(current);
    };
    addBlock(summaryResult.title || 'ملخص الدرس', { size: 44, weight: 700, color: '#b3261e' });
    if (summaryResult.overview) addBlock(summaryResult.overview);
    if (summaryResult.points.length) { addBlock('أهم النقاط', { size: 34, weight: 700, color: '#b3261e' }); summaryResult.points.forEach((point) => addBlock(point, { bullet: true })); }
    if (summaryResult.terms.length) { addBlock('مصطلحات مهمة', { size: 34, weight: 700, color: '#b3261e' }); summaryResult.terms.forEach((item) => addBlock(`${item.term}: ${item.meaning}`, { bullet: true })); }
    const top = 150;
    const height = Math.max(1100, top + rows.length * lineH + 120);
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fffdf6'; ctx.fillRect(0, 0, W, height);
    ctx.strokeStyle = '#bcd0ee'; ctx.lineWidth = 2;
    for (let y = top; y < height - 40; y += lineH) { ctx.beginPath(); ctx.moveTo(40, y); ctx.lineTo(W - 40, y); ctx.stroke(); }
    ctx.strokeStyle = '#e8a3a3'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(W - 90, 0); ctx.lineTo(W - 90, height); ctx.stroke();
    ctx.direction = 'rtl'; ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
    rows.forEach((row, index) => { ctx.font = `${row.weight} ${row.size}px ${fontName}`; ctx.fillStyle = row.color; ctx.fillText(row.text, rightEdge - row.indent, top + (index + 1) * lineH - 16); });
    ctx.direction = 'ltr'; ctx.textAlign = 'left'; ctx.font = `400 22px ${fontName}`; ctx.fillStyle = '#9aa3b8'; ctx.fillText('اقرأ', 50, height - 22);
    setSummaryImageUrl(canvas.toDataURL('image/png'));
  };
  const saveNote = () => {
    if (!noteEditor || (!noteEditor.title.trim() && !noteEditor.body.trim())) { setToast('اكتب عنوانًا أو ملحوظة أولًا.'); return; }
    const note = { id: noteEditor.id || uid(), title: noteEditor.title.trim() || 'بدون عنوان', body: noteEditor.body.trim(), category: noteEditor.category, updatedAt: Date.now() };
    setNotes((previous) => noteEditor.id ? previous.map((item) => item.id === note.id ? note : item) : [note, ...previous]);
    setNoteEditor(null); setToast('تم حفظ الملحوظة.');
  };
  const deleteNote = (id) => setNotes((previous) => previous.filter((item) => item.id !== id));
  const saveSummaryAsNote = () => {
    if (!summaryResult) return;
    const body = [summaryResult.overview, ...summaryResult.points.map((point) => `• ${point}`), ...summaryResult.terms.map((item) => `${item.term}: ${item.meaning}`)].filter(Boolean).join('\n');
    setNotes((previous) => [{ id: uid(), title: summaryResult.title || 'ملخص الدرس', body: body.slice(0, 4000), category: 'محاضرات', updatedAt: Date.now() }, ...previous]);
    setToast('تم حفظ الملخص في الملحوظات.');
  };
  const visibleNotes = notes.filter((item) => (noteFilter === 'الكل' || item.category === noteFilter) && (!noteQuery.trim() || `${item.title} ${item.body}`.includes(noteQuery.trim())));
  const bottomItem = (id, label) => { const Icon = SECTIONS.find((entry) => entry.id === id).icon; return <button key={id} className={`bn-item ${section === id ? 'active' : ''}`} onClick={() => openSection(id)}><Icon size={21} strokeWidth={1.8} /><span>{label}</span></button>; };
  const askPanel = <section className="ask-panel" aria-label="اسأل"><div className="ask-head"><span className="ask-icon"><MessageCircle size={20} /></span><div><strong>اسأل</strong><small>مش فاهم حاجة؟ اكتبها وهشرحها لك ببساطة.</small></div></div><div className="ask-list" role="log" aria-live="polite">{askMessages.length ? askMessages.map((message, index) => <div key={index} className={`ask-bubble ${message.role}`}><p>{message.text}</p></div>) : <div className="ask-suggest">{['اشرح لي المضارع البسيط بمثال', 'ما الفرق بين الخلية النباتية والحيوانية؟', 'كيف أحل معادلة من الدرجة الأولى؟'].map((question) => <button type="button" key={question} className="note-chip" onClick={() => sendAsk(question)}>{question}</button>)}</div>}{askBusy && <div className="ask-bubble model"><p>جارٍ التفكير...</p></div>}<div ref={askEndRef} /></div>{askError && <div className="inline-message" role="status">{askError}</div>}<div className="ask-input"><input aria-label="اكتب سؤالك" value={askInput} onChange={(event) => setAskInput(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') sendAsk(); }} maxLength={500} placeholder="اكتب سؤالك هنا..." /><button className="button button-primary" onClick={() => sendAsk()} disabled={askBusy}><Send size={16} /> إرسال</button></div><p className="ask-note">إجابات الذكاء الاصطناعي قد تحتوي على أخطاء، فراجعها مع كتابك أو معلمك.</p></section>;
  const editTask = (task) => { setTaskText(task.text); setTaskEditId(task.id); };

  const toggleStopwatch = () => {
    if (stopwatchRunning) setStopwatchRunning(false);
    else { setStopwatchStartedAt(Date.now() - stopwatchElapsed * 1000); setStopwatchRunning(true); }
  };
  const resetStopwatch = () => { setStopwatchRunning(false); setStopwatchElapsed(0); setStopwatchStartedAt(0); };
  const startTimer = () => {
    const total = Math.max(0, Number(timerDraft.minutes || 0) * 60 + Number(timerDraft.seconds || 0));
    if (total <= 0 && timerRemaining <= 0) { setToast('حدد مدة أكبر من صفر.'); return; }
    const remaining = timerRemaining > 0 && timerFinished === false ? timerRemaining : total;
    setTimerRemaining(remaining); setTimerEndAt(Date.now() + remaining * 1000); setTimerFinished(false); setTimerRunning(true);
  };
  const pauseTimer = () => { setTimerRunning(false); setTimerDraft({ minutes: String(Math.floor(timerRemaining / 60)), seconds: String(timerRemaining % 60).padStart(2, '0') }); };
  const resetTimer = () => { setTimerRunning(false); setTimerRemaining(0); setTimerFinished(false); };

  if (!ready) return <main className="boot-screen" dir="rtl"><div className="brand-mark">ق</div><span>لحظات ونبدأ رحلتك...</span></main>;
  const currentQuestion = activeExam?.questions?.[examIndex];
  const answeredCount = Object.keys(examAnswers).length;

  return <div className={`app-shell a11y-s${a11y.size}${a11y.contrast ? ' a11y-contrast' : ''}${a11y.readable ? ' a11y-readable' : ''}${a11y.calm ? ' a11y-calm' : ''}`} dir="rtl">
    <a className="skip-link" href="#main">تخطَّ إلى المحتوى</a>
    {menuOpen && <button className="mobile-backdrop" aria-label="إغلاق القائمة" onClick={() => setMenuOpen(false)} />}
    <aside className={`sidebar ${menuOpen ? 'sidebar-open' : ''}`}>
      <div className="brand"><div className="brand-mark"><span>ق</span><i /></div><div><strong>اقرأ</strong><small>تعلّم بذكاء</small></div><button className="sidebar-close" aria-label="إغلاق القائمة" onClick={() => setMenuOpen(false)}><X size={19} /></button></div>
      <div className="side-caption">مساحة التعلّم</div>
      <nav className="side-nav" aria-label="التنقل الرئيسي">{SECTIONS.map(({ id, label, icon: Icon }) => <button key={id} className={`nav-item ${section === id ? 'active' : ''}`} onClick={() => openSection(id)}><Icon size={19} strokeWidth={1.8} /><span>{label}</span>{id === 'tasks' && pendingCount > 0 && <span className="nav-count">{pendingCount}</span>}</button>)}</nav>
      {auth.enabled && <div className="side-account">{auth.user ? <><div className="side-user"><strong>{displayName(auth.user)}</strong><small>{auth.user.email}</small></div><button className="nav-item" onClick={() => { setMenuOpen(false); logout(); }}><LogIn size={19} strokeWidth={1.8} /><span>تسجيل الخروج</span></button></> : <button className="nav-item" onClick={() => { setMenuOpen(false); setAuthOpen(true); }}><LogIn size={19} strokeWidth={1.8} /><span>تسجيل الدخول</span></button>}</div>}
      <div className="sidebar-spacer" />
      <div className="sidebar-note"><div className="note-icon"><Sparkles size={17} /></div><strong>كل خطوة تقرّبك</strong><p>التعلّم رحلة قصيرة تبدأ بجلسة تركيز واحدة.</p><button onClick={() => openSection('focus')}>ابدأ جلسة <ArrowLeft size={14} /></button></div>
      <div className="sidebar-foot"><span className="status-dot" /> بياناتك محفوظة على جهازك</div>
    </aside>

    <main className="main-area" id="main" tabIndex={-1}>
      <header className="topbar"><div className="topbar-start"><button className="menu-toggle" aria-label="فتح القائمة" onClick={() => setMenuOpen(true)}><Menu size={21} /></button><span className="breadcrumb">مساحة التعلّم <ChevronLeft size={14} /> <b>{navTitles[section]}</b></span></div><div className="topbar-end">{installEvent && <button className="install-button" onClick={installApp}><Download size={15} /> ثبّت التطبيق</button>}<button className="a11y-button" aria-label="إمكانية الوصول" aria-expanded={a11yOpen} onClick={() => setA11yOpen((open) => !open)}><Accessibility size={19} /></button>{auth.enabled && !auth.user && <button className="login-button" onClick={() => setAuthOpen(true)}>تسجيل الدخول</button>}<button className="avatar" aria-label="حسابي" onClick={() => auth.user && setUserMenuOpen((open) => !open)}>{auth.user ? (displayName(auth.user)[0] || 'ط').toUpperCase() : 'ط'}</button></div></header>
      {userMenuOpen && auth.user && <div className="user-menu"><strong>{displayName(auth.user)}</strong><small>{auth.user.email}</small><button className="button button-quiet button-small" onClick={() => { setUserMenuOpen(false); logout(); }}>تسجيل الخروج</button></div>}
      {a11yOpen && <div className="a11y-panel" role="dialog" aria-label="إعدادات إمكانية الوصول"><div className="a11y-head"><strong>إمكانية الوصول</strong><button aria-label="إغلاق" onClick={() => setA11yOpen(false)}><X size={16} /></button></div><div className="a11y-row"><span>حجم الخط</span><div className="a11y-seg">{[['عادي', 0], ['كبير', 1], ['أكبر', 2]].map(([label, value]) => <button key={value} className={a11y.size === value ? 'on' : ''} aria-pressed={a11y.size === value} onClick={() => setA11y({ ...a11y, size: value })}>{label}</button>)}</div></div><label className="a11y-row"><span>تباين عالٍ</span><input type="checkbox" checked={a11y.contrast} onChange={(event) => setA11y({ ...a11y, contrast: event.target.checked })} /></label><label className="a11y-row"><span>خط واضح ومسافات أكبر</span><input type="checkbox" checked={a11y.readable} onChange={(event) => setA11y({ ...a11y, readable: event.target.checked })} /></label><label className="a11y-row"><span>تقليل الحركة</span><input type="checkbox" checked={a11y.calm} onChange={(event) => setA11y({ ...a11y, calm: event.target.checked })} /></label><button className="a11y-reset" onClick={() => setA11y({ size: 0, contrast: false, readable: false, calm: false })}>إعادة الضبط</button></div>}
      <div className="content-wrap">
        {section === 'home' && <>
          <section className="welcome-banner"><div className="welcome-copy"><span className="welcome-tag"><Sparkles size={14} /> مساحتك، على طريقتك</span><h1>رحلتك نحو مذاكرة<br /><em>أذكى</em> تبدأ هنا</h1><p>رتّب أفكارك، اختبر معلوماتك، وخذ وقتك خطوة بخطوة. أدوات بسيطة تساعدك على إنجاز أكثر بهدوء.</p><button className="button button-light" onClick={() => openSection('exams')}>ابدأ المذاكرة <ArrowLeft size={16} /></button></div><div className="banner-art" aria-hidden="true"><div className="art-sun" /><div className="art-book"><div /><div /><span>اقرأ</span></div><div className="art-leaf leaf-one" /><div className="art-leaf leaf-two" /><div className="art-spark spark-one">✦</div><div className="art-spark spark-two">✳</div><div className="art-orbit" /></div></section>
          <div className="overview-row"><div><span className="eyebrow">لوحة اليوم</span><h2>أدوات تساعدك على التقدّم</h2></div><span className="overview-hint"><CheckCircle2 size={15} /> بياناتك محفوظة تلقائيًا</span></div>
          <section className="tool-grid">
            <button className="tool-card tool-lav" onClick={() => openSection('exams')}><span className="tool-icon"><GraduationCap size={23} /></span><span className="tool-kicker">اختبر نفسك</span><strong>الامتحانات</strong><p>أنشئ اختبارًا أو راجع ما تعلّمته.</p><span className="tool-link">استكشف الامتحانات <ArrowLeft size={15} /></span><span className="tool-number">٠١</span></button>
            <button className="tool-card tool-mint" onClick={() => openSection('summary')}><span className="tool-icon"><FileText size={22} /></span><span className="tool-kicker">ذاكر أسرع</span><strong>تلخيص الدرس</strong><p>حوّل نص الدرس أو صوره إلى ملخص مرتب.</p><span className="tool-link">لخّص درسك <ArrowLeft size={15} /></span><span className="tool-number">٠٢</span></button>
            <button className="tool-card tool-sky" onClick={() => openSection('cards')}><span className="tool-icon"><Layers3 size={22} /></span><span className="tool-kicker">تذكّر بسهولة</span><strong>البطاقات التعليمية</strong><p>راجع المصطلحات بأسلوب السؤال والجواب.</p><span className="tool-link">افتح البطاقات <ArrowLeft size={15} /></span><span className="tool-number">٠٣</span></button>
            <button className="tool-card" style={{ background: '#f6efc9' }} onClick={() => openSection('aicards')}><span className="tool-icon"><Sparkles size={22} /></span><span className="tool-kicker">ذاكر بذكاء</span><strong>بطاقات بالذكاء الاصطناعي</strong><p>حوّل درسك إلى بطاقات جاهزة للمراجعة.</p><span className="tool-link">أنشئ بطاقاتك <ArrowLeft size={15} /></span><span className="tool-number">٠٤</span></button>
            <button className="tool-card tool-pink" onClick={() => openSection('notes')}><span className="tool-icon"><StickyNote size={22} /></span><span className="tool-kicker">دوّن أفكارك</span><strong>الملحوظات</strong><p>سجّل ملحوظاتك ومراجعاتك السريعة.</p><span className="tool-link">افتح الملحوظات <ArrowLeft size={15} /></span><span className="tool-number">٠٥</span></button>
            <button className="tool-card tool-peach" onClick={() => openSection('tasks')}><span className="tool-icon"><ListChecks size={22} /></span><span className="tool-kicker">رتّب أولوياتك</span><strong>قائمة المهام</strong><p>{pendingCount ? `تبقّى لديك ${pendingCount} ${pendingCount === 1 ? 'مهمة' : 'مهام'} لتنجزها.` : 'أضف مهمة جديدة لخطتك الدراسية.'}</p><span className="tool-link">نظّم يومك <ArrowLeft size={15} /></span><span className="tool-number">٠٧</span></button>
            <button className="tool-card tool-teal" onClick={() => openSection('focus')}><span className="tool-icon"><Timer size={22} /></span><span className="tool-kicker">ركّز الآن</span><strong>أدوات التركيز</strong><p>جلسة هادئة، ومؤقّت يساعدك على الالتزام.</p><span className="tool-link">ابدأ جلسة <ArrowLeft size={15} /></span><span className="tool-number">٠٦</span></button>
          </section>
          {askPanel}
          <ProgressPanel results={results} tasks={tasks} />
          <section className="home-lower"><div className="quote-card"><div className="quote-mark">“</div><p>لا يشترط أن تنهي كل شيء اليوم، فقط ابدأ بخطوة.</p><span>تذكيرك اللطيف لهذا اليوم</span></div><div className="quick-stats"><div className="stat-head"><strong>تقدّمك حتى الآن</strong><span>على هذا الجهاز</span></div><div className="stats-list"><div><span className="stat-symbol"><GraduationCap size={17} /></span><span>امتحاناتك</span><b>{exams.length}</b></div><div><span className="stat-symbol"><Layers3 size={17} /></span><span>بطاقات تمت مراجعتها</span><b>{totalReviewed}</b></div><div><span className="stat-symbol"><Check size={17} /></span><span>مهام مكتملة</span><b>{tasks.filter((task) => task.done).length}</b></div></div></div></section>
        </>}

        {section === 'exams' && !examStage && !examEditor && <>
          <SectionTitle eyebrow="اختبر ما تعلّمت" title="الامتحانات" description="أنشئ امتحانك بالذكاء الاصطناعي من موضوع أو صور الدرس، ثم ابدأ الحل." />
          <div className="ai-card"><div className="ai-top"><div className="ai-icon"><Sparkles size={20} /></div><div className="ai-copy"><strong>أنشئ امتحانك بالذكاء الاصطناعي</strong><span>امتحان جاهز يبدأ فورًا بعد الإنشاء.</span></div><span className="optional-pill">اختياري</span></div><div className="ai-fields"><label className="field grow">موضوع الامتحان (اختياري مع الصور)<input value={aiForm.topic} onChange={(event) => setAiForm({ ...aiForm, topic: event.target.value })} placeholder="مثال: دورة الماء في الطبيعة" maxLength={120} /></label><label className="field">عدد الأسئلة<select value={aiForm.count} onChange={(event) => setAiForm({ ...aiForm, count: event.target.value })}>{[3, 5, 8, 10].map((count) => <option key={count} value={count}>{count} أسئلة</option>)}</select></label><label className="field">الصعوبة<select value={aiForm.difficulty} onChange={(event) => setAiForm({ ...aiForm, difficulty: event.target.value })}><option>سهل</option><option>متوسط</option><option>متقدم</option></select></label><label className="field">نوع الأسئلة<select value={aiForm.type} onChange={(event) => setAiForm({ ...aiForm, type: event.target.value })}><option>اختيار من متعدد</option><option>صح أو خطأ</option></select></label><ImagePicker images={aiImages} onAdd={addImages} onRemove={(id) => setAiImages((current) => current.filter((item) => item.id !== id))} /><button className="button button-ai" onClick={generateWithAI} disabled={aiBusy}>{aiBusy ? <LoaderCircle className="spin" size={17} /> : <Sparkles size={16} />}{aiBusy ? 'جارٍ الإنشاء...' : 'أنشئ الامتحان'}</button></div>{aiError && <div className={`inline-message ${aiError.startsWith('تم إنشاء') ? 'success' : ''}`} role="status">{aiError}</div>}</div>
          <div className="list-heading"><div><h2>امتحاناتك</h2><span>{exams.length} امتحان</span></div><span className="quiet-note">ابدأ من حيث توقفت</span></div>
          {exams.length ? <div className="exam-list">{exams.map((exam) => <article className="exam-card" key={exam.id}><div className="exam-badge"><BookOpen size={21} /></div><div className="exam-info"><strong>{exam.title}</strong><span>{exam.questions.length} {exam.questions.length === 1 ? 'سؤال' : 'أسئلة'} <i /> {exam.type || 'اختيار من متعدد'}</span></div><div className="exam-actions"><button className="button button-primary button-small" onClick={() => startExam(exam)}>ابدأ الامتحان <ArrowLeft size={15} /></button><IconButton label="تعديل الامتحان" onClick={() => { setExamEditor(clone(exam)); setQuestionDraft(null); }}><Pencil size={16} /></IconButton><IconButton label="حذف الامتحان" danger onClick={() => removeExam(exam.id)}><Trash2 size={16} /></IconButton></div></article>)}</div> : <EmptyState icon={GraduationCap} title="لا توجد امتحانات بعد" text="أنشئ امتحانك الأول بالذكاء الاصطناعي من الموضوع أو صور الدرس." />}
        </>}

        {section === 'exams' && examEditor && <>
          <SectionTitle eyebrow="مساحة إعداد الامتحان" title={examEditor.id ? 'تعديل الامتحان' : 'امتحان جديد'} description="اكتب الأسئلة وحدّد الإجابة الصحيحة، ثم احفظ وابدأ الحل." action={<button className="button button-quiet" onClick={() => { setExamEditor(null); setQuestionDraft(null); }}><ArrowRight size={16} /> العودة للامتحانات</button>} />
          <div className="editor-layout"><div className="editor-main"><div className="panel"><label className="field">عنوان الامتحان<input value={examEditor.title} onChange={(event) => setExamEditor({ ...examEditor, title: event.target.value })} placeholder="مثال: مراجعة الفصل الأول" maxLength={100} /></label><div className="editor-divider" /><div className="list-heading compact"><div><h2>الأسئلة</h2><span>{examEditor.questions.length} سؤال</span></div></div>{examEditor.questions.length === 0 && <p className="soft-note">أضف أول سؤال باستخدام النموذج أدناه.</p>}{examEditor.questions.map((question, index) => <div className="question-row" key={question.id}><span className="question-index">{String(index + 1).padStart(2, '0')}</span><div className="question-row-copy"><strong>{question.text}</strong><span>{question.options[question.answerIndex] ? `الإجابة الصحيحة: ${question.options[question.answerIndex]}` : 'لم يتم تحديد الإجابة'}</span></div><IconButton label="تعديل السؤال" onClick={() => setQuestionDraft({ ...clone(question), index })}><Pencil size={15} /></IconButton><IconButton label="حذف السؤال" danger onClick={() => setExamEditor({ ...examEditor, questions: examEditor.questions.filter((item) => item.id !== question.id) })}><Trash2 size={15} /></IconButton></div>)}<button className="button button-outline add-question" onClick={() => setQuestionDraft({ text: '', options: ['', '', '', ''], answerIndex: 0 })}><Plus size={16} /> أضف سؤالًا</button></div>
          {questionDraft && <div className="panel question-form"><div className="form-title"><div><span className="eyebrow">سؤال {questionDraft.index != null ? 'معدّل' : 'جديد'}</span><h2>اكتب السؤال والخيارات</h2></div><IconButton label="إغلاق" onClick={() => setQuestionDraft(null)}><X size={18} /></IconButton></div><label className="field">نص السؤال<textarea value={questionDraft.text} onChange={(event) => setQuestionDraft({ ...questionDraft, text: event.target.value })} rows={2} maxLength={400} placeholder="اكتب السؤال هنا..." /></label><div className="options-editor"><span className="field-caption">الخيارات — اختر الإجابة الصحيحة</span>{questionDraft.options.map((option, index) => <div className="option-edit" key={index}><input type="radio" name="correct-option" checked={Number(questionDraft.answerIndex) === index} onChange={() => setQuestionDraft({ ...questionDraft, answerIndex: index })} aria-label={`تحديد الخيار ${index + 1} كإجابة صحيحة`} /><span>{String.fromCharCode(0x0623 + index)}</span><input value={option} onChange={(event) => setQuestionDraft({ ...questionDraft, options: questionDraft.options.map((item, i) => i === index ? event.target.value : item) })} maxLength={160} placeholder={`الخيار ${index + 1}`} /></div>)}</div><button className="button button-primary" onClick={addQuestion}><Check size={16} /> حفظ السؤال</button></div>}
          </div><aside className="editor-aside"><div className="aside-tip"><span className="tip-icon"><Sparkles size={18} /></span><strong>نصيحة لإنشاء امتحان جيد</strong><p>اجعل السؤال واضحًا، واكتب خيارات متقاربة تساعدك على التذكّر والفهم.</p></div><div className="aside-count"><span>إجمالي الأسئلة</span><b>{examEditor.questions.length}</b><small>يمكنك تعديلها في أي وقت</small></div><button className="button button-primary button-wide" onClick={saveExam}><Check size={17} /> حفظ الامتحان</button></aside></div>
        </>}

        {section === 'exams' && examStage === 'taking' && activeExam && currentQuestion && <>
          <SectionTitle eyebrow="وقت التركيز" title={activeExam.title} description={`السؤال ${examIndex + 1} من ${activeExam.questions.length} — أجب بالوتيرة التي تناسبك.`} action={<button className="button button-quiet" onClick={() => setExamStage('')}><X size={16} /> إنهاء المحاولة</button>} />
          <div className="quiz-wrap"><div className="quiz-topline"><span><BookOpen size={15} /> الامتحان الحالي</span><span>{answeredCount} من {activeExam.questions.length} أُجيب عنها</span></div><div className="progress-track"><span style={{ width: `${((examIndex + 1) / activeExam.questions.length) * 100}%` }} /></div><div className="quiz-question"><span className="eyebrow">السؤال {String(examIndex + 1).padStart(2, '0')}</span><h2>{currentQuestion.text}</h2><div className="answer-options">{currentQuestion.options.map((option, index) => <button key={index} className={`answer-option ${examAnswers[currentQuestion.id] === index ? 'selected' : ''}`} onClick={() => setExamAnswers({ ...examAnswers, [currentQuestion.id]: index })}><span className="answer-letter">{String.fromCharCode(0x0623 + index)}</span><span>{option}</span>{examAnswers[currentQuestion.id] === index && <CheckCircle2 size={19} />}</button>)}</div></div><div className="quiz-footer"><button className="button button-quiet" disabled={examIndex === 0} onClick={() => setExamIndex((index) => Math.max(0, index - 1))}><ArrowRight size={16} /> السؤال السابق</button><span className="quiz-dots">{activeExam.questions.map((question, index) => <button key={question.id} aria-label={`الانتقال إلى السؤال ${index + 1}`} onClick={() => setExamIndex(index)} className={`${index === examIndex ? 'current' : ''} ${examAnswers[question.id] != null ? 'answered' : ''}`} />)}</span>{examIndex < activeExam.questions.length - 1 ? <button className="button button-primary" onClick={() => setExamIndex((index) => index + 1)}>السؤال التالي <ArrowLeft size={16} /></button> : <button className="button button-primary" onClick={submitExam}><Check size={16} /> تسليم الامتحان</button>}</div></div>
        </>}

        {section === 'exams' && examStage === 'result' && activeExam && <>
          <SectionTitle eyebrow="أحسنت على إتمام المحاولة" title="نتيجتك" description={`راجع إجاباتك في «${activeExam.title}» وتعلّم من كل سؤال.`} action={<button className="button button-quiet" onClick={() => setExamStage('')}><ArrowRight size={16} /> قائمة الامتحانات</button>} />
          <div className="result-summary"><div className="result-trophy"><Trophy size={27} /></div><div><span className="eyebrow">درجتك النهائية</span><strong>{examScore} <small>/ {activeExam.questions.length}</small></strong></div><div className="score-percent">{Math.round((examScore / activeExam.questions.length) * 100)}<small>٪</small></div><div className="result-comment">{examScore === activeExam.questions.length ? 'رائع! أجبت عن كل الأسئلة بشكل صحيح.' : 'مراجعة الإجابات ستساعدك على تثبيت المعلومة.'}</div><button className="button button-primary" onClick={repeatExam}><RotateCcw size={16} /> أعد الامتحان</button>{examScore < activeExam.questions.length && <button className="button button-quiet" onClick={retryWrong}><RotateCcw size={16} /> حلّ الأسئلة الغلط بس</button>}</div>
          <div className="review-list"><h2>مراجعة الإجابات</h2>{activeExam.questions.map((question, index) => { const correct = examAnswers[question.id] === Number(question.answerIndex); return <article className={`review-item ${correct ? 'review-correct' : 'review-wrong'}`} key={question.id}><div className="review-title"><span>{correct ? <CheckCircle2 size={17} /> : <X size={17} />}</span><strong>{index + 1}. {question.text}</strong><b>{correct ? 'إجابة صحيحة' : 'تحتاج مراجعة'}</b></div><p>إجابتك: {examAnswers[question.id] == null ? 'لم تُجب عن السؤال' : question.options[examAnswers[question.id]]}</p>{!correct && <p className="correct-answer">الإجابة الصحيحة: {question.options[question.answerIndex]}</p>}</article>; })}</div>
        </>}

        {section === 'ask' && <>
          <SectionTitle eyebrow="مساعدك الدراسي" title="اسأل" description="اسأل عن أي شيء لم تفهمه في دروسك وسيشرحه لك الذكاء الاصطناعي ببساطة." />
          {askPanel}
        </>}

        {section === 'notes' && <>
          <SectionTitle eyebrow="دوّن أفكارك" title="الملحوظات" description="سجّل ملحوظاتك ومراجعاتك السريعة في مكان واحد." action={<button className="button button-primary" onClick={() => setNoteEditor({ id: '', title: '', body: '', category: 'عام' })}><Plus size={17} /> ملحوظة جديدة</button>} />
          {noteEditor && <div className="note-editor"><label className="field">العنوان<input value={noteEditor.title} onChange={(event) => setNoteEditor({ ...noteEditor, title: event.target.value })} maxLength={80} placeholder="مثال: قواعد المضارع البسيط" /></label><label className="field">الملحوظة<textarea rows={6} value={noteEditor.body} onChange={(event) => setNoteEditor({ ...noteEditor, body: event.target.value })} maxLength={4000} placeholder="اكتب ملحوظتك هنا..." /></label><div className="note-cats">{NOTE_CATS.map((cat) => <button type="button" key={cat} className={`note-chip ${noteEditor.category === cat ? 'active' : ''}`} onClick={() => setNoteEditor({ ...noteEditor, category: cat })}>{cat}</button>)}</div><div className="note-editor-actions"><button className="button button-primary" onClick={saveNote}><Check size={16} /> حفظ الملحوظة</button><button className="button button-quiet" onClick={() => setNoteEditor(null)}>إلغاء</button></div></div>}
          <div className="note-tools"><label className="note-search"><Search size={18} /><input aria-label="بحث في الملحوظات" value={noteQuery} onChange={(event) => setNoteQuery(event.target.value)} placeholder="ابحث في ملحوظاتك..." /></label><div className="note-filters">{['الكل', ...NOTE_CATS].map((cat) => <button type="button" key={cat} className={`note-chip ${noteFilter === cat ? 'active' : ''}`} onClick={() => setNoteFilter(cat)}>{cat}</button>)}</div></div>
          {visibleNotes.length ? <div className="note-grid">{visibleNotes.map((item) => <article className="note-card" data-cat={item.category} key={item.id}><div className="note-card-top"><span className="note-cat">{item.category}</span><div className="note-actions"><IconButton label="تعديل الملحوظة" onClick={() => setNoteEditor({ id: item.id, title: item.title, body: item.body, category: item.category })}><Pencil size={15} /></IconButton><IconButton label="حذف الملحوظة" danger onClick={() => deleteNote(item.id)}><Trash2 size={15} /></IconButton></div></div><strong>{item.title}</strong><p>{item.body}</p><time>{new Date(item.updatedAt).toLocaleDateString('ar-EG')}</time></article>)}</div> : <div className="note-empty">{notes.length ? 'لا توجد ملحوظات مطابقة للبحث.' : 'لا توجد ملحوظات بعد. اضغط «ملحوظة جديدة» لتبدأ.'}</div>}
        </>}

        {section === 'progress' && <>
          <SectionTitle eyebrow="تابع إنجازك" title="تقدّمي" description="شاهد درجات امتحاناتك والمهام التي أنجزتها في مكان واحد." />
          <ProgressPanel results={results} tasks={tasks} />
        </>}

        {section === 'summary' && <>
          <SectionTitle eyebrow="ذاكر أسرع" title="تلخيص الدرس" description="الصق نص الدرس أو أضف صورًا له، وسيجهّز لك الذكاء الاصطناعي ملخصًا مرتبًا بالنقاط المهمة." />
          <div className="ai-card"><div className="ai-top"><div className="ai-icon"><FileText size={20} /></div><div className="ai-copy"><strong>لخّص درسك بالذكاء الاصطناعي</strong><span>راجع الملخص دائمًا مع كتابك.</span></div></div><div className="ai-fields"><label className="field grow">نص الدرس (اختياري مع الصور)<textarea value={summaryText} onChange={(event) => setSummaryText(event.target.value)} rows={6} maxLength={8000} placeholder="اختياري: الصق نص الدرس هنا، أو اكتفِ بإضافة صورة بدون كتابة." /></label><ImagePicker images={summaryImages} onAdd={addSummaryImages} onRemove={(id) => setSummaryImages((current) => current.filter((item) => item.id !== id))} /><button className="button button-ai" onClick={generateSummary} disabled={summaryBusy}>{summaryBusy ? <LoaderCircle className="spin" size={17} /> : <Sparkles size={16} />}{summaryBusy ? 'جارٍ التلخيص...' : 'لخّص الدرس'}</button></div>{summaryError && <div className="inline-message" role="status">{summaryError}</div>}</div>
          {summaryResult && <div className="panel" style={{ marginTop: 16 }}>
            <div className="form-title"><h2>{summaryResult.title || 'ملخص الدرس'}</h2><div style={{ display: 'flex', gap: 12 }}><button className="text-button" onClick={renderSummaryImage}><ImagePlus size={14} /> اعرضه كصورة</button><button className="text-button" onClick={saveSummaryAsNote}><StickyNote size={14} /> احفظه كملحوظة</button><button className="text-button" onClick={copySummary}><Copy size={14} /> نسخ الملخص</button></div></div>
            {summaryResult.overview && <p style={{ lineHeight: 2, fontSize: 13 }}>{summaryResult.overview}</p>}
            {summaryResult.points.length > 0 && <><strong style={{ fontSize: 13 }}>أهم النقاط</strong><ul style={{ paddingInlineStart: 20, lineHeight: 2, fontSize: 13, margin: '6px 0 12px' }}>{summaryResult.points.map((point, index) => <li key={index}>{point}</li>)}</ul></>}
            {summaryImageUrl && <div><img className="summary-image" src={summaryImageUrl} alt="الملخص مكتوبًا على ورقة كراسة" /><div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><a className="button button-primary" href={summaryImageUrl} download="ملخص-الدرس.png">حفظ الصورة</a><button className="button button-quiet" onClick={() => setSummaryImageUrl('')}>إخفاء الصورة</button></div></div>}
            {summaryResult.terms.length > 0 && <><strong style={{ fontSize: 13 }}>مصطلحات مهمة</strong><ul style={{ paddingInlineStart: 20, lineHeight: 2, fontSize: 13, margin: '6px 0 0' }}>{summaryResult.terms.map((item, index) => <li key={index}><b>{item.term}:</b> {item.meaning}</li>)}</ul></>}
          </div>}
        </>}

        {section === 'cards' && <>
          <SectionTitle eyebrow="تعلّم بالمراجعة النشطة" title="البطاقات التعليمية" description="اقلب البطاقة، استرجع المعلومة، ثم قيّم مدى تذكّرك لها." action={<span className="reviewed-pill"><CheckCircle2 size={15} /> {totalReviewed} مراجعة مكتملة</span>} />
          <div className="cards-layout"><aside className="deck-column"><div className="list-heading compact"><div><h2>مجموعاتك</h2><span>{decks.length} مجموعة</span></div></div><form className="new-deck-form" onSubmit={(event) => { event.preventDefault(); createDeck(); }}><input value={deckTitle} onChange={(event) => setDeckTitle(event.target.value)} placeholder="اسم مجموعة جديدة" maxLength={60} aria-label="اسم مجموعة جديدة" /><button type="submit" aria-label="إنشاء مجموعة"><Plus size={17} /></button></form>{decks.map((deck) => <button key={deck.id} className={`deck-item ${selectedDeck?.id === deck.id ? 'selected' : ''}`} onClick={() => { setSelectedDeckId(deck.id); setCardIndex(0); setCardFlipped(false); setCardEditor(null); }}><span className="deck-symbol"><Layers3 size={17} /></span><span className="deck-copy"><strong>{deck.title}</strong><small>{deck.cards.length} بطاقة</small></span><ChevronLeft size={16} /></button>)}</aside><div className="cards-workspace">{selectedDeck ? <><div className="flashcard-head"><div><span className="eyebrow">المجموعة الحالية</span><h2>{selectedDeck.title}</h2></div><button className="button button-outline button-small" onClick={() => setCardEditor({ front: '', back: '' })}><Plus size={15} /> أضف بطاقة</button></div>{cardEditor ? <div className="panel card-form"><div className="form-title"><h2>{cardEditor.id ? 'تعديل البطاقة' : 'بطاقة جديدة'}</h2><IconButton label="إغلاق" onClick={() => setCardEditor(null)}><X size={18} /></IconButton></div><label className="field">الوجه الأول — سؤال أو مصطلح<textarea value={cardEditor.front} onChange={(event) => setCardEditor({ ...cardEditor, front: event.target.value })} rows={3} maxLength={500} placeholder="ما الذي تريد تذكّره؟" /></label><label className="field">الوجه الثاني — إجابة أو شرح<textarea value={cardEditor.back} onChange={(event) => setCardEditor({ ...cardEditor, back: event.target.value })} rows={4} maxLength={1000} placeholder="اكتب الإجابة أو الشرح هنا..." /></label><div className="button-row"><button className="button button-primary" onClick={saveCard}><Check size={16} /> حفظ البطاقة</button><button className="button button-quiet" onClick={() => setCardEditor(null)}>إلغاء</button></div></div> : cardsDone && selectedDeck.cards.length ? <div className="empty-state"><span className="empty-icon"><CheckCircle2 size={23} /></span><strong>تمت مراجعة كل البطاقات</strong><p>عرفت {selectedDeck.cards.filter((card) => card.known === true).length} من {selectedDeck.cards.length} بطاقة{selectedDeck.cards.some((card) => card.known === false) ? `، و${selectedDeck.cards.filter((card) => card.known === false).length} تحتاج مراجعة` : ''}.</p><div className="button-row"><button className="button button-primary" onClick={() => { setCardsDone(false); setCardIndex(0); setCardFlipped(false); }}><RotateCcw size={16} /> ابدأ من جديد</button></div></div> : selectedDeck.cards.length ? <><div className="flashcard-meta"><span>بطاقة {cardIndex + 1} من {selectedDeck.cards.length} · {selectedDeck.cards.filter((card) => card.reviewCount).length} تمت مراجعتها</span><span className="review-badges"><span className="known-badge">عرفتها: {selectedDeck.cards.filter((card) => card.reviewCount && card.known === true).length}</span><span className="review-badge">أحتاج مراجعتها: {selectedDeck.cards.filter((card) => card.reviewCount && card.known === false).length}</span></span></div><button className={`flashcard ${cardFlipped ? 'flipped' : ''}`} onClick={() => setCardFlipped((value) => !value)} aria-label="اقلب البطاقة"><span className="flashcard-top"><span>{cardFlipped ? 'الإجابة' : 'تذكّر الإجابة'}</span><RotateCcw size={15} /></span><strong>{cardFlipped ? selectedDeck.cards[cardIndex]?.back : selectedDeck.cards[cardIndex]?.front}</strong><span className="flip-hint">اضغط على البطاقة لقلبها</span></button><div className="card-review-actions"><button className="button button-need" onClick={() => markCard(false)}><RotateCcw size={16} /> أحتاج مراجعتها</button><button className="button button-known" onClick={() => markCard(true)}><Check size={16} /> عرفتها</button></div><div className="flashcard-bottom"><button className="icon-button" disabled={cardIndex === 0} onClick={() => { setCardIndex((index) => Math.max(0, index - 1)); setCardFlipped(false); }} aria-label="البطاقة السابقة"><ChevronRight size={19} /></button><div>{selectedDeck.cards.map((card, index) => <button key={card.id} className={`card-dot ${index === cardIndex ? 'active' : ''}`} aria-label={`البطاقة ${index + 1}`} onClick={() => { setCardIndex(index); setCardFlipped(false); }} />)}</div><button className="icon-button" disabled={cardIndex >= selectedDeck.cards.length - 1} onClick={() => { setCardIndex((index) => Math.min(selectedDeck.cards.length - 1, index + 1)); setCardFlipped(false); }} aria-label="البطاقة التالية"><ChevronLeft size={19} /></button></div><div className="current-card-actions"><button className="text-button" onClick={() => setCardEditor({ ...selectedDeck.cards[cardIndex] })}><Pencil size={14} /> تعديل البطاقة</button><button className="text-button text-danger" onClick={() => deleteCard(selectedDeck.cards[cardIndex].id)}><Trash2 size={14} /> حذف البطاقة</button></div></> : <EmptyState icon={Layers3} title="ابدأ أول مجموعة بطاقات" text="أضف بطاقة بسؤال وإجابة لتبدأ المراجعة." />}</> : <EmptyState icon={Layers3} title="أنشئ مجموعة للمراجعة" text="ابدأ مجموعة جديدة، ثم أضف إليها بطاقاتك التعليمية." />}</div></div>
        </>}

        {section === 'aicards' && <>
          <SectionTitle eyebrow="ذاكر بذكاء" title="بطاقات بالذكاء الاصطناعي" description="اكتب موضوع الدرس أو الصق نصه أو أضف صورًا، ونجهّز لك بطاقات جاهزة للمراجعة." action={activeAiSet ? <button className="button button-quiet" onClick={() => { setAiSetId(''); setAiCardFlipped(false); }}><ArrowRight size={16} /> كل المجموعات</button> : null} />
          {activeAiSet ? <div className="cards-workspace">
            <div className="flashcard-head"><div><span className="eyebrow">المجموعة الحالية</span><h2>{activeAiSet.title}</h2></div></div>
            {aiCardsDone ? <div className="empty-state"><span className="empty-icon"><CheckCircle2 size={23} /></span><strong>تمت مراجعة كل البطاقات</strong><p>عرفت {activeAiSet.cards.filter((card) => card.known === true).length} من {activeAiSet.cards.length} بطاقة{activeAiSet.cards.some((card) => card.known === false) ? `، و${activeAiSet.cards.filter((card) => card.known === false).length} تحتاج مراجعة` : ''}.</p><div className="button-row"><button className="button button-primary" onClick={() => { setAiCardsDone(false); setAiCardIndex(0); setAiCardFlipped(false); }}><RotateCcw size={16} /> ابدأ من جديد</button><button className="button button-quiet" onClick={() => { setAiSetId(''); setAiCardFlipped(false); }}>كل المجموعات</button></div></div> : <>
            <div className="flashcard-meta"><span>بطاقة {aiCardIndex + 1} من {activeAiSet.cards.length} · {activeAiSet.cards.filter((card) => card.reviewCount).length} تمت مراجعتها</span><span className="review-badges"><span className="known-badge">عرفتها: {activeAiSet.cards.filter((card) => card.reviewCount && card.known === true).length}</span><span className="review-badge">أحتاج مراجعتها: {activeAiSet.cards.filter((card) => card.reviewCount && card.known === false).length}</span></span></div>
            <button className={`flashcard ${aiCardFlipped ? 'flipped' : ''}`} onClick={() => setAiCardFlipped((value) => !value)} aria-label="اقلب البطاقة"><span className="flashcard-top"><span>{aiCardFlipped ? 'الإجابة' : 'تذكّر الإجابة'}</span><RotateCcw size={15} /></span><strong>{aiCardFlipped ? activeAiSet.cards[aiCardIndex]?.back : activeAiSet.cards[aiCardIndex]?.front}</strong><span className="flip-hint">اضغط على البطاقة لقلبها</span></button>
            <div className="card-review-actions"><button className="button button-need" onClick={() => markAiCard(false)}><RotateCcw size={16} /> أحتاج مراجعتها</button><button className="button button-known" onClick={() => markAiCard(true)}><Check size={16} /> عرفتها</button></div>
            <div className="flashcard-bottom"><button className="icon-button" disabled={aiCardIndex === 0} onClick={() => { setAiCardIndex((index) => Math.max(0, index - 1)); setAiCardFlipped(false); }} aria-label="البطاقة السابقة"><ChevronRight size={19} /></button><div>{activeAiSet.cards.map((card, index) => <button key={card.id} className={`card-dot ${index === aiCardIndex ? 'active' : ''}`} aria-label={`البطاقة ${index + 1}`} onClick={() => { setAiCardIndex(index); setAiCardFlipped(false); }} />)}</div><button className="icon-button" disabled={aiCardIndex >= activeAiSet.cards.length - 1} onClick={() => { setAiCardIndex((index) => Math.min(activeAiSet.cards.length - 1, index + 1)); setAiCardFlipped(false); }} aria-label="البطاقة التالية"><ChevronLeft size={19} /></button></div>
            </>}
            <div className="current-card-actions"><button className="text-button text-danger" onClick={() => removeAiSet(activeAiSet.id)}><Trash2 size={14} /> حذف المجموعة</button></div>
          </div> : <>
            <div className="ai-card"><div className="ai-top"><div className="ai-icon"><Sparkles size={20} /></div><div className="ai-copy"><strong>أنشئ بطاقاتك بالذكاء الاصطناعي</strong><span>بطاقات سؤال وإجابة جاهزة للمراجعة فورًا.</span></div></div>
              <div className="ai-fields">
                <label className="field grow">موضوع الدرس (اختياري مع النص أو الصور)<input value={aiCardForm.topic} onChange={(event) => setAiCardForm({ ...aiCardForm, topic: event.target.value })} placeholder="مثال: الجهاز الهضمي" maxLength={120} /></label>
                <label className="field grow">نص الدرس (اختياري)<textarea value={aiCardForm.text} onChange={(event) => setAiCardForm({ ...aiCardForm, text: event.target.value })} rows={4} maxLength={8000} placeholder="الصق هنا النص الذي تريد تحويله إلى بطاقات..." /></label>
                <label className="field">عدد البطاقات<select value={aiCardForm.count} onChange={(event) => setAiCardForm({ ...aiCardForm, count: event.target.value })}>{[5, 8, 12, 15].map((count) => <option key={count} value={count}>{count} بطاقات</option>)}</select></label>
                <ImagePicker images={aiCardImages} onAdd={addCardImages} onRemove={(id) => setAiCardImages((current) => current.filter((item) => item.id !== id))} />
                <button className="button button-ai" onClick={generateAiCards} disabled={aiCardBusy}>{aiCardBusy ? <LoaderCircle className="spin" size={17} /> : <Sparkles size={16} />}{aiCardBusy ? 'جارٍ الإنشاء...' : 'أنشئ البطاقات'}</button>
              </div>
              {aiCardError && <div className="inline-message" role="alert">{aiCardError}</div>}
            </div>
            <div className="list-heading"><div><h2>مجموعاتك</h2><span>{aiSets.length} مجموعة</span></div></div>
            {aiSets.length ? <div className="exam-list">{aiSets.map((set) => <article className="exam-card" key={set.id}><div className="exam-badge"><Layers3 size={21} /></div><div className="exam-info"><strong>{set.title}</strong><span>{set.cards.length} بطاقة <i /> {set.cards.filter((card) => card.known === true).length} عرفتها</span></div><div className="exam-actions"><button className="button button-primary button-small" onClick={() => { setAiSetId(set.id); setAiCardIndex(0); setAiCardFlipped(false); }}>ابدأ المراجعة <ArrowLeft size={15} /></button><IconButton label="حذف المجموعة" danger onClick={() => removeAiSet(set.id)}><Trash2 size={16} /></IconButton></div></article>)}</div> : <EmptyState icon={Layers3} title="لا توجد مجموعات بعد" text="اكتب موضوع درسك أعلاه وسنجهّز لك بطاقات للمراجعة." />}
          </>}
        </>}

        {section === 'tasks' && <>
          <SectionTitle eyebrow="خطتك الدراسية" title="قائمة المهام" description="قسّم أهدافك إلى خطوات صغيرة واحتفل بكل ما تنجزه." action={<div className="task-counter"><strong>{pendingCount}</strong><span>مهمة متبقية</span></div>} />
          <div className="tasks-panel"><form className="task-add-form" onSubmit={saveTask}><input value={taskText} onChange={(event) => setTaskText(event.target.value)} placeholder={taskEditId ? 'عدّل وصف المهمة...' : 'ما الذي تريد إنجازه؟'} aria-label="وصف المهمة" maxLength={160} /><button className="button button-primary" type="submit">{taskEditId ? <Check size={16} /> : <Plus size={17} />}{taskEditId ? 'حفظ التعديل' : 'أضف مهمة'}</button>{taskEditId && <button type="button" className="button button-quiet" onClick={() => { setTaskText(''); setTaskEditId(''); }}>إلغاء</button>}</form><div className="task-toolbar"><div className="filter-tabs">{[['all', 'الكل'], ['pending', 'غير مكتملة'], ['done', 'مكتملة']].map(([filter, label]) => <button key={filter} className={taskFilter === filter ? 'active' : ''} onClick={() => setTaskFilter(filter)}>{label}</button>)}</div><span>{visibleTasks.length} مهمة</span></div>{visibleTasks.length ? <div className="task-list">{visibleTasks.map((task) => <div className={`task-row ${task.done ? 'completed' : ''}`} key={task.id}><button className="task-check" aria-label={task.done ? 'إلغاء الإكمال' : 'إكمال المهمة'} onClick={() => toggleTask(task.id)}>{task.done && <Check size={15} />}</button><span className="task-label">{task.text}</span><div className="task-row-actions"><IconButton label="تعديل المهمة" onClick={() => editTask(task)}><Pencil size={15} /></IconButton><IconButton label="حذف المهمة" danger onClick={() => deleteTask(task.id)}><Trash2 size={15} /></IconButton></div></div>)}</div> : <EmptyState icon={ListChecks} title={taskFilter === 'done' ? 'لا توجد مهام مكتملة هنا' : 'قائمة هادئة، ابدأ بخطوة'} text="أضف مهمة جديدة وستظهر هنا مباشرة." />}</div>
          <div className="task-tip"><span><Sparkles size={17} /></span><p><strong>فكرة بسيطة:</strong> اكتب مهامًا قصيرة وواضحة، مثل «مراجعة صفحتين» بدلًا من «إنهاء المادة».</p></div>
        </>}

        {section === 'focus' && <>
          <SectionTitle eyebrow="امنح نفسك وقتًا هادئًا" title="أدوات التركيز" description="اختر ساعة إيقاف لقياس وقت دراستك، أو مؤقّتًا لجلسة تركيز محددة." />
          <div className="focus-grid"><section className="focus-panel stopwatch-panel"><div className="focus-panel-head"><span className="focus-icon"><AlarmClock size={21} /></span><div><h2>ساعة الإيقاف</h2><p>تابع مدة جلستك كما تحب.</p></div></div><div className="clock-face"><span className={stopwatchRunning ? 'clock-running' : ''}>{formatClock(stopwatchElapsed, true)}</span><small>{stopwatchRunning ? 'الوقت يمضي، استمر' : stopwatchElapsed > 0 ? 'توقفت الساعة مؤقتًا' : 'جاهز عندما تكون أنت'}</small></div><div className="timer-actions"><button className="button button-primary" onClick={toggleStopwatch}>{stopwatchRunning ? <Pause size={17} /> : <Play size={17} />}{stopwatchRunning ? 'إيقاف مؤقت' : stopwatchElapsed ? 'استكمال' : 'ابدأ'}</button><button className="button button-quiet" onClick={resetStopwatch}><RotateCcw size={16} /> إعادة ضبط</button></div></section><section className="focus-panel countdown-panel"><div className="focus-panel-head"><span className="focus-icon"><Timer size={21} /></span><div><h2>المؤقّت التنازلي</h2><p>اضبط مدة صغيرة لتبدأ جلسة تركيز.</p></div></div><div className="countdown-face"><span className={timerFinished ? 'timer-done' : timerRunning ? 'clock-running' : ''}>{formatClock(timerRemaining)}</span>{timerFinished && <strong className="timer-alert"><CheckCircle2 size={17} /> انتهى الوقت، استرح قليلًا</strong>}</div>{!timerRunning && <div className="timer-inputs"><label className="field">الدقائق<input type="number" min="0" max="180" inputMode="numeric" value={timerDraft.minutes} onChange={(event) => setTimerDraft({ ...timerDraft, minutes: event.target.value })} disabled={timerRemaining > 0 && !timerFinished} /></label><span>:</span><label className="field">الثواني<input type="number" min="0" max="59" inputMode="numeric" value={timerDraft.seconds} onChange={(event) => setTimerDraft({ ...timerDraft, seconds: event.target.value })} disabled={timerRemaining > 0 && !timerFinished} /></label></div>}<div className="timer-actions">{timerRunning ? <button className="button button-primary" onClick={pauseTimer}><Pause size={17} /> إيقاف مؤقت</button> : <button className="button button-primary" onClick={startTimer}><Play size={17} />{timerRemaining > 0 && !timerFinished ? 'استكمال' : 'ابدأ المؤقّت'}</button>}<button className="button button-quiet" onClick={resetTimer}><RotateCcw size={16} /> إعادة ضبط</button></div></section></div>
          <div className="focus-quote"><span>«</span><p>خذ نفسًا عميقًا، اختر مهمة واحدة، وابدأ الآن.</p><span>»</span></div>
        </>}
        <footer className="page-footer"><span>اقرأ</span><i /> مساحة بسيطة لمذاكرة أكثر ذكاءً</footer>
      </div>
    </main>
    <nav className="bottom-nav" aria-label="التنقل السريع">{bottomItem('home', 'الرئيسية')}{bottomItem('exams', 'الامتحانات')}<button className="bn-fab" aria-label="ابدأ جلسة تركيز" onClick={() => openSection('focus')}><Timer size={24} /></button>{bottomItem('notes', 'ملحوظات')}{bottomItem('tasks', 'المهام')}</nav>
    {authOpen && <AuthModal auth={auth} onClose={() => setAuthOpen(false)} onGuest={() => { try { localStorage.setItem(GUEST_KEY, '1'); } catch { /* تجاهل */ } setAuthOpen(false); }} />}
    {toast && <div className="toast" role="status"><CheckCircle2 size={17} />{toast}</div>}
  </div>;
}
