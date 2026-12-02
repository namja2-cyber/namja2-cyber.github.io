/**
 * 생활의 단편 — 손님 인사(방명록) 서버
 * Cloudflare Worker + D1
 *
 * 손님은 로그인 없이 이름·비밀번호·인사말을 남기고, 한글 퀴즈를 풀어야 글이 등록된다.
 * 자기 글은 비밀번호로 지울 수 있다. 운영자(남자2)는 관리 열쇠로 아무 글이나 지울 수 있다.
 *
 * 덧붙여 하루 방문자 수만 조용히 센다(POST /api/visit, GET /api/stats).
 * 방문자 수는 관리자 화면(/admin/)에서만 보여 준다.
 *
 * 환경 변수(secret):
 *   QUIZ_SECRET : 퀴즈 확인표(token) 서명용 열쇠
 *   PW_SECRET   : 글 비밀번호 해시용 열쇠
 *   ADMIN_KEY   : 운영자 삭제 열쇠 (X-Admin-Key 헤더)
 * 바인딩:
 *   DB : D1 데이터베이스
 */

const ALLOWED_ORIGINS = [
  'https://namja2-cyber.github.io',
  'http://localhost:8000',
  'http://127.0.0.1:8000',
];

const NAME_MAX = 20;
const MSG_MAX = 500;
const MSG_MIN = 1;
const PW_MIN = 4;
const PW_MAX = 20;

// 한국인만 쉽게 풀 수 있는 한글 퀴즈. 답은 띄어쓰기·대소문자 무시하고 비교한다.
const QUIZZES = [
  { q: '우리나라의 수도는?', a: ['서울'] },
  { q: '봄, 여름, 가을, 그리고 [ ]?', a: ['겨울'] },
  { q: '1 더하기 2는?', a: ['3', '셋', '세'] },
  { q: '7 곱하기 2는?', a: ['14', '십사', '열넷'] },
  { q: '하늘은 무슨 색?', a: ['파랑', '파란색', '파랑색', '하늘색', '푸른색', '청색'] },
  { q: '소가 우는 소리는?', a: ['음매', '음메', '음매에'] },
  { q: '일주일은 며칠?', a: ['7', '칠', '7일', '일곱', '일주일'] },
  { q: '겨울에 하얗게 내리는 것은?', a: ['눈'] },
  { q: '태극기의 두 가지 색은 빨강과 [ ]?', a: ['파랑', '파란색', '파랑색', '청색'] },
  { q: '사과는 무슨 색?', a: ['빨강', '빨간색', '빨강색', '빨간'] },
  { q: '지금은 낮일까, [ ]일까?', a: ['밤'] },
  { q: '3 더하기 4는?', a: ['7', '칠', '일곱'] },
];

const SPAM_WORDS = ['카지노', '바카라', '토토사이트', '먹튀', '성인광고', '조건만남', '출장안마'];

const encoder = new TextEncoder();

function cors(origin) {
  const allow = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Admin-Key',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
}

function json(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status: status || 200,
    headers: Object.assign({
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    }, cors(origin)),
  });
}

function b64url(bytes) {
  let s = '';
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function hmac(secret, text) {
  const key = await crypto.subtle.importKey(
    'raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  );
  return b64url(await crypto.subtle.sign('HMAC', key, encoder.encode(text)));
}

// 내가 맞으면 null, 아니면 손님에게 보여 줄 말
async function checkQuiz(env, answer, token) {
  if (!token || typeof token !== 'string') return '퀴즈를 다시 풀어 주세요.';
  const parts = token.split('.');
  if (parts.length !== 3) return '퀴즈를 다시 풀어 주세요.';
  const [idx, exp, sig] = parts;
  const good = await hmac(env.QUIZ_SECRET, `${idx}.${exp}`);
  if (good !== sig) return '퀴즈를 다시 풀어 주세요.';
  if (!/^\d+$/.test(idx) || !/^\d+$/.test(exp)) return '퀴즈를 다시 풀어 주세요.';
  if (Number(exp) < Date.now()) return '퀴즈 시간이 지났습니다. 새로 풀어 주세요.';
  const quiz = QUIZZES[Number(idx)];
  if (!quiz) return '퀴즈를 다시 풀어 주세요.';
  const norm = String(answer || '').toLowerCase().replace(/\s+/g, '');
  if (!norm) return '퀴즈 답을 적어 주세요.';
  if (!quiz.a.some(a => a.toLowerCase().replace(/\s+/g, '') === norm)) {
    return '퀴즈 답이 맞지 않습니다. 다시 풀어 주세요.';
  }
  return null;
}

function cleanName(s) {
  return String(s || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[<>]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, NAME_MAX);
}

function cleanMessage(s) {
  return String(s || '')
    .replace(/\r\n?/g, '\n')
    .replace(/[<>]/g, '')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MSG_MAX);
}

function looksSpam(text) {
  const t = text.toLowerCase();
  if (/(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|kr|xyz|top|info|ru|cn|shop|site)\b)/i.test(t)) return true;
  if (SPAM_WORDS.some(w => t.includes(w))) return true;
  // 같은 글자 8번 이상 반복 (ㅋㅋㅋ 제외)
  const runs = t.match(/([^\s])\1{7,}/g) || [];
  if (runs.some(r => !/^[ㅋㅎㅠㅜ!?~.]/.test(r[0]))) return true;
  return false;
}

async function pwHash(env, salt, pw) {
  return hmac(env.PW_SECRET, `${salt}:${pw}`);
}

function newId() {
  const b = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(b).map(x => x.toString(16).padStart(2, '0')).join('');
}

async function clientIp(request) {
  const ip = request.headers.get('CF-Connecting-IP') || '';
  // 저장은 원문 대신 해시로 (개인정보 최소화)
  return ip ? (await hmac('ip-salt', ip)).slice(0, 24) : 'none';
}

/* ── 방문자 수 ─────────────────────────────────────────
 * 사생활을 남기지 않는다. 하루 몇 명이 왔는지만 날짜별로 더한다.
 * 날짜는 한국 시간(Asia/Seoul, UTC+9) 기준. 서머타임이 없어 고정 +9시간으로 충분하다.
 */
const KST_OFFSET = 9 * 60 * 60 * 1000;

function kstDay(ts) {
  const t = ts === undefined ? Date.now() : ts;
  return new Date(t + KST_OFFSET).toISOString().slice(0, 10);
}

function shiftDay(day, delta) {
  const t = Date.parse(day + 'T00:00:00Z') + delta * 86400000;
  return new Date(t).toISOString().slice(0, 10);
}

// 준비된 Worker 하나(아이솔레이트) 안에서 한 번만 표를 확인한다.
let visitTableReady = false;
async function ensureVisitTable(env) {
  if (visitTableReady) return;
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS daily_visits (day TEXT PRIMARY KEY, count INTEGER NOT NULL DEFAULT 0)`
  ).run();
  visitTableReady = true;
}

async function handleVisit(request, env, origin) {
  const today = kstDay();
  // 우리 홈페이지에서 온 것만 센다(다른 사이트가 이 주소로 수를 부풀리지 못하게).
  if (origin && !ALLOWED_ORIGINS.includes(origin)) {
    return new Response(null, { status: 204, headers: cors(origin) });
  }
  try {
    await ensureVisitTable(env);
    await env.DB.prepare(
      `INSERT INTO daily_visits (day, count) VALUES (?, 1)
       ON CONFLICT(day) DO UPDATE SET count = count + 1`
    ).bind(today).run();
  } catch (e) {
    // 세는 데 실패해도 홈페이지에는 아무 일도 일어나지 않게 조용히 넘긴다.
    return new Response(null, { status: 204, headers: cors(origin) });
  }
  return new Response(null, { status: 204, headers: cors(origin) });
}

async function handleStats(env, origin) {
  const today = kstDay();
  const days = [];
  for (let i = 6; i >= 0; i--) days.push(shiftDay(today, -i));
  const counts = {};
  let total = 0;
  try {
    await ensureVisitTable(env);
    const rows = await env.DB.prepare(
      `SELECT day, count FROM daily_visits WHERE day >= ?`
    ).bind(days[0]).all();
    (rows.results || []).forEach(r => { counts[r.day] = r.count; });
    const sum = await env.DB.prepare(
      `SELECT COALESCE(SUM(count), 0) AS n FROM daily_visits`
    ).first();
    total = sum ? sum.n : 0;
  } catch (e) {
    total = 0;
  }
  return json({
    ok: true,
    today: counts[today] || 0,
    yesterday: counts[shiftDay(today, -1)] || 0,
    total: total,
    days: days.map(d => ({ day: d, count: counts[d] || 0 })),
  }, 200, origin);
}

async function listEntries(env, offset, limit) {
  const lim = Math.min(Math.max(Number(limit) || 20, 1), 50);
  const off = Math.max(Number(offset) || 0, 0);
  const rows = await env.DB.prepare(
    `SELECT id, name, message, created_at FROM entries
     WHERE hidden = 0 ORDER BY created_at DESC LIMIT ? OFFSET ?`
  ).bind(lim, off).all();
  const total = await env.DB.prepare(`SELECT COUNT(*) AS n FROM entries WHERE hidden = 0`).first();
  return {
    total: total ? total.n : 0,
    items: (rows.results || []).map(r => ({
      id: r.id, name: r.name, text: r.message, at: r.created_at,
    })),
  };
}

async function handlePost(request, env, origin) {
  let body;
  try {
    body = await request.json();
  } catch (e) {
    return json({ ok: false, error: '보내신 내용을 읽지 못했습니다.' }, 400, origin);
  }
  if (!body || typeof body !== 'object') {
    return json({ ok: false, error: '보내신 내용을 읽지 못했습니다.' }, 400, origin);
  }

  // 1) 허니팟: 숨은 칸에 글이 차 있으면 봇이다. 봇에게는 성공한 척한다.
  if (String(body.website || body.email2 || '').trim() !== '') {
    return json({ ok: true, fake: true }, 200, origin);
  }

  // 2) 한글 퀴즈
  const quizErr = await checkQuiz(env, body.answer, body.quiz);
  if (quizErr) return json({ ok: false, error: quizErr, code: 'quiz' }, 200, origin);

  // 3) 내용 다듬기와 검사
  const name = cleanName(body.name);
  const message = cleanMessage(body.message);
  const pw = String(body.pw || '');

  if (name.length < 1) return json({ ok: false, error: '이름(닉네임)을 적어 주세요.', code: 'name' }, 200, origin);
  if (message.length < MSG_MIN) return json({ ok: false, error: '인사말을 적어 주세요.', code: 'message' }, 200, origin);
  if (message.length > MSG_MAX) return json({ ok: false, error: `인사말은 ${MSG_MAX}자까지 쓸 수 있습니다.`, code: 'message' }, 200, origin);
  if (pw.length < PW_MIN || pw.length > PW_MAX) {
    return json({ ok: false, error: `비밀번호는 ${PW_MIN}~${PW_MAX}자로 정해 주세요.`, code: 'pw' }, 200, origin);
  }
  if (looksSpam(`${name} ${message}`)) {
    return json({ ok: false, error: '주소(링크)나 광고로 보이는 말은 남길 수 없습니다.', code: 'spam' }, 200, origin);
  }

  const ip = await clientIp(request);
  const now = Date.now();

  // 4) 도배 막기
  const recent = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM entries WHERE ip = ? AND created_at > ?`
  ).bind(ip, now - 10 * 60 * 1000).first();
  if (recent && recent.n >= 3) {
    return json({ ok: false, error: '잠시 뒤에 다시 남겨 주세요. (연속으로는 세 번까지)' }, 200, origin);
  }
  const day = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM entries WHERE ip = ? AND created_at > ?`
  ).bind(ip, now - 24 * 60 * 60 * 1000).first();
  if (day && day.n >= 15) {
    return json({ ok: false, error: '오늘은 인사를 많이 남기셨습니다. 내일 다시 뵙겠습니다.' }, 200, origin);
  }
  const dup = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM entries WHERE message = ? AND created_at > ?`
  ).bind(message, now - 24 * 60 * 60 * 1000).first();
  if (dup && dup.n > 0) {
    return json({ ok: false, error: '같은 인사가 이미 올라와 있습니다.' }, 200, origin);
  }

  // 5) 저장
  const salt = newId();
  const hash = await pwHash(env, salt, pw);
  const id = newId();
  await env.DB.prepare(
    `INSERT INTO entries (id, name, message, salt, pw, ip, created_at, hidden)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0)`
  ).bind(id, name, message, salt, hash, ip, now).run();

  return json({ ok: true, item: { id, name, text: message, at: now } }, 200, origin);
}

async function handleDelete(request, env, origin) {
  const adminKey = request.headers.get('X-Admin-Key') || '';
  let body;
  try {
    body = await request.json();
  } catch (e) {
    return json({ ok: false, error: '보내신 내용을 읽지 못했습니다.' }, 400, origin);
  }
  const id = String((body && body.id) || '');
  if (!/^[0-9a-f]{16}$/.test(id)) {
    return json({ ok: false, error: '지울 글을 찾지 못했습니다.' }, 200, origin);
  }

  if (adminKey && env.ADMIN_KEY && adminKey === env.ADMIN_KEY) {
    await env.DB.prepare(`DELETE FROM entries WHERE id = ?`).bind(id).run();
    return json({ ok: true }, 200, origin);
  }

  const row = await env.DB.prepare(
    `SELECT id, salt, pw FROM entries WHERE id = ?`
  ).bind(id).first();
  if (!row) return json({ ok: false, error: '이미 지워졌거나 없는 글입니다.' }, 200, origin);

  const pw = String((body && body.pw) || '');
  const hash = await pwHash(env, row.salt, pw);
  if (hash !== row.pw) {
    return json({ ok: false, error: '비밀번호가 맞지 않습니다.' }, 200, origin);
  }
  await env.DB.prepare(`DELETE FROM entries WHERE id = ?`).bind(id).run();
  return json({ ok: true }, 200, origin);
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors(origin) });
    }

    try {
      if (url.pathname === '/' || url.pathname === '') {
        const { total } = await listEntries(env, 0, 1);
        return json({ ok: true, name: '생활의 단편 손님 인사', entries: total }, 200, origin);
      }

      if (url.pathname === '/api/quiz' && request.method === 'GET') {
        const idx = Math.floor(Math.random() * QUIZZES.length);
        const exp = Date.now() + 10 * 60 * 1000;
        const sig = await hmac(env.QUIZ_SECRET, `${idx}.${exp}`);
        return json({ ok: true, q: QUIZZES[idx].q, token: `${idx}.${exp}.${sig}` }, 200, origin);
      }

      if (url.pathname === '/api/guestbook' && request.method === 'GET') {
        const data = await listEntries(env, url.searchParams.get('offset'), url.searchParams.get('limit'));
        return json(Object.assign({ ok: true }, data), 200, origin);
      }

      if (url.pathname === '/api/guestbook' && request.method === 'POST') {
        return await handlePost(request, env, origin);
      }

      if (url.pathname === '/api/guestbook/delete' && request.method === 'POST') {
        return await handleDelete(request, env, origin);
      }

      if (url.pathname === '/api/visit' && request.method === 'POST') {
        return await handleVisit(request, env, origin);
      }

      if (url.pathname === '/api/stats' && request.method === 'GET') {
        return await handleStats(env, origin);
      }

      return json({ ok: false, error: '없는 주소입니다.' }, 404, origin);
    } catch (e) {
      return json({ ok: false, error: '잠시 문제가 생겼습니다. 조금 뒤에 다시 해 주세요.' }, 500, origin);
    }
  },
};
