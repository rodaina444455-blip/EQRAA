import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const MODELS = ['gemini-3.5-flash-lite', 'gemini-3.8-flash'];
const geminiUrl = (model) => `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
const usage = new Map();
const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = 40;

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

function extractJson(text) {
  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('تعذر قراءة النتيجة. حاول مرة أخرى.');
  try { return JSON.parse(cleaned.slice(start, end + 1)); } catch { throw new Error('تعذر قراءة النتيجة. حاول مرة أخرى.'); }
}

function parseModelResponse(text, requestedType, requestedCount) {
  const data = extractJson(text);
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

function parseSummary(text) {
  const data = extractJson(text);
  const str = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
  const points = Array.isArray(data.points) ? data.points.map((point) => str(point, 300)).filter(Boolean).slice(0, 12) : [];
  const terms = Array.isArray(data.terms) ? data.terms.map((item) => ({ term: str(item?.term, 60), meaning: str(item?.meaning, 200) })).filter((item) => item.term && item.meaning).slice(0, 8) : [];
  const summary = { title: str(data.title, 120), overview: str(data.overview, 600), points, terms };
  if (!summary.overview && !points.length) throw new Error('لم يتم إنشاء ملخص صالح. تأكد أن النص أو الصور واضحة.');
  return summary;
}

function parseFlashcards(text, requestedCount) {
  const data = extractJson(text);
  const str = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
  const cards = Array.isArray(data.cards) ? data.cards.slice(0, requestedCount).map((item) => ({ front: str(item?.front, 300), back: str(item?.back, 600) })).filter((card) => card.front && card.back) : [];
  if (!cards.length) throw new Error('لم يتم إنشاء بطاقات صالحة. جرّب موضوعًا أو نصًا آخر.');
  return cards;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const fail = (message, status) => ({ error: NextResponse.json({ error: message }, { status }) });

async function askGemini(apiKey, parts, { temperature = 0.55, maxOutputTokens = 5000, contents, system, json = true, allowEmpty = false } = {}) {
  const deadline = Date.now() + 55000;
  let lastStatus = 0;
  try {
    for (const model of MODELS) {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const remaining = deadline - Date.now();
        if (remaining < 4000) return fail('استغرق الطلب وقتًا طويلًا. حاول مرة أخرى.', 504);
        const response = await fetch(geminiUrl(model), {
          method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify({ contents: contents || [{ parts }], ...(system ? { system_instruction: { parts: [{ text: system }] } } : {}), generationConfig: { ...(json ? { responseMimeType: 'application/json' } : {}), temperature, maxOutputTokens } }),
          signal: AbortSignal.timeout(remaining),
        });
        if (response.ok) {
          const result = await response.json();
          const text = result.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('');
          if (!text) { if (allowEmpty) return { text: '' }; throw new Error('لم تصل نتيجة من Gemini.'); }
          return { text };
        }
        lastStatus = response.status;
        if (lastStatus === 429) return fail('خدمة Gemini مشغولة الآن أو تجاوزت حدها. حاول لاحقًا.', 429);
        if (lastStatus === 400 || lastStatus === 403) return fail(`تعذر استخدام مفتاح Gemini (رمز ${lastStatus}). تحقق من صلاحية GEMINI_API_KEY وإعدادات المشروع.`, 502);
        if (lastStatus >= 500 && attempt === 0) { await sleep(1200); continue; }
        break;
      }
    }
    return fail(`لم تنجح خدمة Gemini في تنفيذ الطلب (رمز ${lastStatus}). حاول مرة أخرى لاحقًا.`, 502);
  } catch (error) {
    if (error.name === 'TimeoutError' || error.name === 'AbortError') return fail('استغرق الطلب وقتًا طويلًا. حاول مرة أخرى.', 504);
    return fail('تعذر الاتصال بخدمة Gemini أو قراءة ردّها. حاول مرة أخرى لاحقًا.', 502);
  }
}

export async function POST(request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return NextResponse.json({ error: 'التوليد بالذكاء الاصطناعي غير مُعدّ بعد. أضف GEMINI_API_KEY إلى متغيرات بيئة الخادم.' }, { status: 503 });
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  if (limited(ip)) return NextResponse.json({ error: 'وصلت إلى حد الاستخدام المؤقت. انتظر قليلًا ثم حاول من جديد.' }, { status: 429 });

  let body;
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'تعذر قراءة الطلب. تحقق من البيانات وحاول مجددًا.' }, { status: 400 }); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ error: 'بيانات الطلب غير صالحة.' }, { status: 400 });

  const rawImages = Array.isArray(body.images) ? body.images.slice(0, 3) : [];
  const images = rawImages.filter((image) => image && typeof image.data === 'string' && ['image/jpeg', 'image/png', 'image/webp'].includes(image.mimeType) && image.data.length > 0 && image.data.length < 2500000 && /^[A-Za-z0-9+/=]+$/.test(image.data));
  if (images.length !== rawImages.length) return NextResponse.json({ error: 'تعذر قراءة الصور. جرّب صورًا أخرى.' }, { status: 400 });
  const imageParts = images.map((image) => ({ inline_data: { mime_type: image.mimeType, data: image.data } }));

  if (body.mode === 'chat') {
    const history = [];
    (Array.isArray(body.messages) ? body.messages.slice(-10) : []).forEach((message) => {
      if (!message || (message.role !== 'user' && message.role !== 'model') || typeof message.text !== 'string' || !message.text.trim()) return;
      const text = message.text.trim().slice(0, 1500);
      const last = history[history.length - 1];
      if (last && last.role === message.role) last.parts[0].text += `\n${text}`;
      else history.push({ role: message.role, parts: [{ text }] });
    });
    while (history.length && history[0].role !== 'user') history.shift();
    if (!history.length || history[history.length - 1].role !== 'user') return NextResponse.json({ error: 'اكتب سؤالك أولًا.' }, { status: 400 });
    const system = 'أنت «اسأل»، مساعد دراسي ودود داخل موقع «اقرأ» لطلاب المدارس. اشرح بالعربية المبسطة وبخطوات قصيرة وأمثلة من الحياة اليومية، وفي حدود 150 كلمة تقريبًا إلا إذا طُلب غير ذلك. إن لم تكن متأكدًا من معلومة فقل ذلك بصراحة وانصح بمراجعة الكتاب أو المعلم. التزم بالأسئلة الدراسية والمعرفة العامة المناسبة لطالب مدرسة، واعتذر بلطف عن أي طلب غير مناسب لعمره. لا تطلب بيانات شخصية من الطالب.';
    const answer = await askGemini(apiKey, [], { contents: history, system, json: false, temperature: 0.5, maxOutputTokens: 1200, allowEmpty: true });
    if (answer.error) return answer.error;
    return NextResponse.json({ reply: answer.text.trim().slice(0, 4000) || 'لا أستطيع الإجابة عن هذا السؤال. جرّب صياغة أخرى أو اسأل عن شيء دراسي.' }, { headers: { 'Cache-Control': 'no-store' } });
  }

  if (body.mode === 'flashcards') {
    const cardTopic = typeof body.topic === 'string' ? body.topic.trim().slice(0, 120).replace(/[<>]/g, '') : '';
    const cardText = typeof body.text === 'string' ? body.text.trim().slice(0, 8000).replace(/[<>]/g, '') : '';
    const cardCount = Number(body.count);
    if ((!cardTopic && !cardText && !images.length) || !Number.isInteger(cardCount) || cardCount < 1 || cardCount > 15) return NextResponse.json({ error: 'أدخل موضوعًا أو نصًا أو صورًا، واختر عددًا بين 1 و15 بطاقة.' }, { status: 400 });
    const source = cardText || images.length
      ? `أنشئ بطاقات تعليمية عربية اعتمادًا على محتوى الدرس${images.length ? ' الموجود في الصور المرفقة' : ''}${cardText ? ` ونصه: \"\"\"${cardText}\"\"\"` : ''}${cardTopic ? ` (الموضوع: \"${cardTopic}\")` : ''}. اعتمد فقط على المعلومات الموجودة في الدرس ولا تضف معلومات من خارجه. إن كانت الصور غير واضحة أو لا تحتوي على محتوى تعليمي فأعد {\"cards\":[]}.`
      : `أنشئ بطاقات تعليمية عربية حول الموضوع التالي: \"${cardTopic}\".`;
    const cardPrompt = `${source} عدد البطاقات المطلوب: ${cardCount}. كل بطاقة وجهها الأول سؤال أو مصطلح قصير، ووجهها الثاني إجابة أو شرح مختصر ودقيق مناسب لطالب مدرسة، دون تكرار. أعد JSON فقط بالشكل {\"cards\":[{\"front\":\"...\",\"back\":\"...\"}]} وتجنب أي كلام خارج JSON.`;
    const cardAnswer = await askGemini(apiKey, [...imageParts, { text: cardPrompt }], { temperature: 0.35, maxOutputTokens: 4000 });
    if (cardAnswer.error) return cardAnswer.error;
    try {
      return NextResponse.json({ cards: parseFlashcards(cardAnswer.text, cardCount) }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (error) {
      return NextResponse.json({ error: error.message || 'تعذر قراءة البطاقات. حاول مرة أخرى.' }, { status: 502 });
    }
  }

  if (body.mode === 'summary') {
    const lessonText = typeof body.text === 'string' ? body.text.trim().slice(0, 8000).replace(/[<>]/g, '') : '';
    if (!lessonText && !images.length) return NextResponse.json({ error: 'الصق نص الدرس أو أضف صورًا له أولًا.' }, { status: 400 });
    const summaryPrompt = `لخّص الدرس التالي تلخيصًا عربيًا واضحًا ومناسبًا لطالب.${images.length ? ' جزء من الدرس موجود في الصور المرفقة.' : ''}${lessonText ? ` نص الدرس: """${lessonText}"""` : ''} اعتمد فقط على المعلومات الموجودة في الدرس ولا تضف معلومات من خارجه. أعد JSON فقط بالشكل {"title":"عنوان قصير","overview":"فقرة قصيرة من جملتين إلى ثلاث","points":["نقطة مهمة","..."],"terms":[{"term":"مصطلح","meaning":"معناه"}]}. اجعل النقاط من 5 إلى 10 نقاط مختصرة، والمصطلحات من 0 إلى 6، وتجنب أي كلام خارج JSON. إن كانت الصور غير واضحة أو لا تحتوي على محتوى تعليمي فأعد {"title":"","overview":"","points":[],"terms":[]}.`;
    const answer = await askGemini(apiKey, [...imageParts, { text: summaryPrompt }], { temperature: 0.3, maxOutputTokens: 4000 });
    if (answer.error) return answer.error;
    try {
      return NextResponse.json({ summary: parseSummary(answer.text) }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (error) {
      return NextResponse.json({ error: error.message || 'تعذر قراءة الملخص. حاول مرة أخرى.' }, { status: 502 });
    }
  }

  const topic = typeof body.topic === 'string' ? body.topic.trim().slice(0, 120) : '';
  const count = Number(body.count);
  const difficulty = ['سهل', 'متوسط', 'متقدم'].includes(body.difficulty) ? body.difficulty : 'متوسط';
  const type = ['اختيار من متعدد', 'صح أو خطأ'].includes(body.type) ? body.type : 'اختيار من متعدد';
  if ((!topic && !images.length) || !Number.isInteger(count) || count < 1 || count > 10) return NextResponse.json({ error: 'أدخل موضوعًا أو أضف صور الدرس، واختر عددًا بين 1 و10 أسئلة.' }, { status: 400 });

  const format = type === 'صح أو خطأ' ? 'For each question provide a two-item options array exactly ["صحيح","خطأ"].' : 'For each question provide exactly four concise Arabic answer options.';
  const cleanTopic = topic.replace(/[<>]/g, '');
  const subject = images.length
    ? `أنشئ امتحانًا عربيًا تعليميًا اعتمادًا على محتوى صور الدرس المرفقة${cleanTopic ? ` (الموضوع: "${cleanTopic}")` : ''}. اعتمد فقط على المعلومات الموجودة في الصور ولا تضف معلومات من خارجها. إن كانت الصور غير واضحة أو لا تحتوي على محتوى تعليمي فأعد {"questions":[]}.`
    : `أنشئ امتحانًا عربيًا تعليميًا حول الموضوع التالي: "${cleanTopic}".`;
  const prompt = `${subject} المستوى: ${difficulty}. عدد الأسئلة المطلوب: ${count}. نوع الأسئلة: ${type}. أعد JSON فقط بالشكل {"questions":[{"text":"...","options":["...","..."],"answerIndex":0}]}. ${format} يجب أن يكون answerIndex رقم فهرس يبدأ من صفر، والأسئلة دقيقة ومناسبة للموضوع، وتجنب الإضافات خارج JSON.`;

  const answer = await askGemini(apiKey, [...imageParts, { text: prompt }]);
  if (answer.error) return answer.error;
  try {
    return NextResponse.json({ questions: parseModelResponse(answer.text, type, count) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'تعذر قراءة الأسئلة الناتجة أو لم تكن صالحة. حاول مرة أخرى أو جرّب موضوعًا آخر.' }, { status: 502 });
  }
}
