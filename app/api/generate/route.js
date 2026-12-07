import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const usage = new Map();
const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = 8;

function limited(ip) {
  const now = Date.now();
  if (usage.size > 500) {
    for (const [key, record] of usage) if (now - record.startedAt >= WINDOW_MS) usage.delete(key);
  }
  const current = usage.get(ip);
  if (!current || now - current.startedAt >= WINDOW_MS) {
    usage.set(ip, { startedAt: now, count: 1 });
    return false;
  }
  if (current.count >= MAX_PER_WINDOW) return true;
  current.count += 1;
  return false;
}

function parseModelResponse(text, requestedType, requestedCount) {
  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('تعذر قراءة الأسئلة الناتجة. حاول مرة أخرى.');
  let data;
  try { data = JSON.parse(cleaned.slice(start, end + 1)); } catch { throw new Error('تعذر قراءة الأسئلة الناتجة. حاول مرة أخرى.'); }
  if (!Array.isArray(data.questions)) throw new Error('استجابة إنشاء الأسئلة غير مكتملة.');
  const questions = data.questions.slice(0, requestedCount).map((item) => {
    const options = requestedType === 'صح أو خطأ' ? ['صحيح', 'خطأ'] : (Array.isArray(item?.options) ? item.options.slice(0, 4) : item?.options);
    const answerIndex = Number(item?.answerIndex);
    if (typeof item?.text !== 'string' || !item.text.trim() || !Array.isArray(options) || options.length < 2 || options.some((option) => typeof option !== 'string' || !option.trim()) || !Number.isInteger(answerIndex) || answerIndex < 0 || answerIndex >= options.length) return null;
    return { text: item.text.trim().slice(0, 400), options: options.slice(0, 4).map((option) => option.trim().slice(0, 160)), answerIndex };
  }).filter(Boolean);
  if (!questions.length) throw new Error('لم يتم إنشاء أسئلة صالحة. جرّب موضوعًا آخر.');
  return questions;
}

export async function POST(request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return NextResponse.json({ error: 'التوليد بالذكاء الاصطناعي غير مُعدّ بعد. أضف GEMINI_API_KEY إلى متغيرات بيئة الخادم.' }, { status: 503 });
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  if (limited(ip)) return NextResponse.json({ error: 'وصلت إلى حد الاستخدام المؤقت. انتظر قليلًا ثم حاول من جديد.' }, { status: 429 });

  let body;
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'تعذر قراءة الطلب. تحقق من البيانات وحاول مجددًا.' }, { status: 400 }); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ error: 'بيانات الطلب غير صالحة.' }, { status: 400 });
  const topic = typeof body.topic === 'string' ? body.topic.trim().slice(0, 120) : '';
  const count = Number(body.count);
  const difficulty = ['سهل', 'متوسط', 'متقدم'].includes(body.difficulty) ? body.difficulty : 'متوسط';
  const type = ['اختيار من متعدد', 'صح أو خطأ'].includes(body.type) ? body.type : 'اختيار من متعدد';
  if (!topic || !Number.isInteger(count) || count < 1 || count > 10) return NextResponse.json({ error: 'أدخل موضوعًا صحيحًا واختر عددًا بين 1 و10 أسئلة.' }, { status: 400 });

  const format = type === 'صح أو خطأ' ? 'For each question provide a two-item options array exactly ["صحيح","خطأ"].' : 'For each question provide exactly four concise Arabic answer options.';
  const prompt = `أنشئ امتحانًا عربيًا تعليميًا حول الموضوع التالي: "${topic.replace(/[<>]/g, '')}". المستوى: ${difficulty}. عدد الأسئلة المطلوب: ${count}. نوع الأسئلة: ${type}. أعد JSON فقط بالشكل {"questions":[{"text":"...","options":["...","..."],"answerIndex":0}]}. ${format} يجب أن يكون answerIndex رقم فهرس يبدأ من صفر، والأسئلة دقيقة ومناسبة للموضوع، وتجنب الإضافات خارج JSON.`;

  try {
    const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.55, maxOutputTokens: 5000 } }),
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) {
      const status = response.status;
      if (status === 429) return NextResponse.json({ error: 'خدمة Gemini مشغولة الآن أو تجاوزت حدها. حاول لاحقًا.' }, { status: 429 });
      if (status === 400 || status === 403) return NextResponse.json({ error: 'تعذر استخدام مفتاح Gemini. تحقق من صلاحية GEMINI_API_KEY وإعدادات المشروع.' }, { status: 502 });
      return NextResponse.json({ error: 'لم تنجح خدمة Gemini في إنشاء الامتحان. حاول مرة أخرى لاحقًا.' }, { status: 502 });
    }
    const result = await response.json();
    const text = result.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('');
    if (!text) throw new Error('لم تصل أسئلة من Gemini.');
    return NextResponse.json({ questions: parseModelResponse(text, type, count) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    if (error.name === 'TimeoutError' || error.name === 'AbortError') return NextResponse.json({ error: 'استغرق إنشاء الامتحان وقتًا طويلًا. حاول مرة أخرى.' }, { status: 504 });
    return NextResponse.json({ error: 'تعذر الاتصال بخدمة Gemini أو قراءة ردّها. حاول مرة أخرى لاحقًا.' }, { status: 502 });
  }
}
