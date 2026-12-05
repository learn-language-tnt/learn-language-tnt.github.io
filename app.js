/* Boricua 西语 — static vocabulary-first Spanish trainer. No build step, no backend. */
'use strict';
const $ = s => document.querySelector(s);
const view = $('#view');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DAY = 864e5;
const TOPICS = { viaje: '旅行', comida: '美食', vida: '日常', musica: '音乐', naturaleza: '自然', historia: '历史' };
const LISTEN_TOPICS = { aprender: '慢速清晰', calle: '街头日常', acento: '口音俚语', comida: '美食', musica: '音乐', viaje: '旅行', historia: '历史', noticias: '新闻', humor: '搞笑', podcast: '播客' };
const LEVEL = { 1: '入门', 2: '进阶', 3: '挑战' };
const INTERVALS = [0, 1, 3, 7, 16, 35, 90];
const GOAL = 1000;

/* ---------- state ---------- */
const KEY = 'boricua.v1';
const blank = () => ({ words: {}, custom: {}, readings: {}, log: {}, hist: {}, tests: [], deckTest: {}, heard: {}, talks: [], settings: { newPerDay: 20, tripDate: '' } });
let st = blank();
try { st = Object.assign(blank(), JSON.parse(localStorage.getItem(KEY) || '{}')); st.settings = Object.assign(blank().settings, st.settings); } catch (e) { /* corrupted storage: start fresh */ }
const dstr = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => dstr();
const tlog = () => (st.log[today()] ||= { rev: 0, neu: 0, q: 0, qr: 0, rd: 0 });
function save() {
  st.hist[today()] = { k: countKnown(), l: Object.keys(st.words).length };
  try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { toast('保存失败：浏览器存储已满或被禁用'); }
}

/* ---------- content ---------- */
let DATA = { decks: [], readings: [] }, LISTEN = { items: [], word_audio: [] };
const W = new Map();      // es -> word (with .deck)
function indexWords() {
  W.clear();
  for (const d of DATA.decks) for (const w of d.words) { w.deck = d.id; W.set(w.es, w); }
  for (const w of Object.values(st.custom)) if (!W.has(w.es)) { w.deck = 'mis'; W.set(w.es, w); }
}
const allDecks = () => { const mine = Object.values(st.custom).filter(w => W.get(w.es) === w); return mine.length ? [...DATA.decks, { id: 'mis', title_zh: '我的生词本', icon: '📌', words: mine }] : DATA.decks; };
const stage = es => st.words[es]?.s;
const status = es => { const s = stage(es); return s === undefined ? 0 : s < 3 ? 1 : s < 5 ? 2 : 3; }; // 0 new, 1 learning, 2 familiar, 3 mastered
const STATUS = ['未学', '学习中', '熟悉', '掌握'];
const countKnown = () => Object.values(st.words).filter(x => x.s >= 3).length;
const dueList = () => { const now = Date.now(); return Object.keys(st.words).filter(es => W.has(es) && st.words[es].due <= now).sort((a, b) => st.words[a].due - st.words[b].due); };
const newList = deck => { const out = []; for (const d of allDecks()) if (!deck || d.id === deck) for (const w of d.words) if (!st.words[w.es]) out.push(w.es); return out; };

function grade(es, g) {
  const now = Date.now(), cur = st.words[es], isNew = !cur || !cur.n;
  const e = cur || { s: 0, due: now, n: 0 };
  if (g === 0) { e.s = Math.min(e.s, 1); e.due = now; }
  else if (g === 1) { e.s = Math.max(1, e.s); e.due = now + DAY; }
  else { e.s = Math.min(6, g === 3 ? Math.max(4, e.s + 2) : e.s + 1); e.due = now + INTERVALS[e.s] * DAY; }
  e.n = (e.n || 0) + 1; st.words[es] = e;
  const L = tlog(); L.rev++; if (isNew) L.neu++;
  save();
}
function streak() {
  let n = 0; const d = new Date();
  const active = k => { const l = st.log[k]; return l && (l.rev + l.q + l.rd) > 0; };
  if (!active(dstr(d))) d.setDate(d.getDate() - 1);
  while (active(dstr(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

/* ---------- small ui helpers ---------- */
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200); }
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const bare = es => es.replace(/^(el|la|los|las|un|una)\s+/i, '').replace(/\/.*$/, '').trim();
const zhQ = s => s.replace(/[（(][^（）()]*[a-záéíóúñ]{2,}[^（）()]*[）)]/gi, '').trim() || s;
const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zñ ]/g, ' ').replace(/\s+/g, ' ').trim();
const meter = (a, b, total) => `<div class="meter" role="img" aria-label="掌握 ${a}，学习中 ${b}，共 ${total}"><i style="width:${total ? a / total * 100 : 0}%"></i><i class="l2" style="width:${total ? b / total * 100 : 0}%"></i></div>`;
function audioLinks(es) {
  const w = encodeURIComponent(bare(es));
  const list = LISTEN.word_audio?.length ? LISTEN.word_audio : [{ name: 'Forvo', template: 'https://forvo.com/word/{w}/#es' }, { name: 'YouGlish', template: 'https://youglish.com/pronounce/{w}/spanish' }];
  return list.slice(0, 3).map(a => `<a class="btn sm" target="_blank" rel="noopener" href="${esc(a.template.replace('{w}', w))}">${esc(a.name.replace(/（.*）/, ''))} ↗</a>`).join('');
}
function sheet(html) { const s = $('#sheet'); s.innerHTML = `<div class="panel">${html}</div>`; s.hidden = false; }
function closeSheet() { $('#sheet').hidden = true; document.querySelectorAll('.w.on').forEach(x => x.classList.remove('on')); }
$('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet') closeSheet(); });
async function copy(text) { try { await navigator.clipboard.writeText(text); toast('已复制'); } catch (e) { sheet(`<p class="small muted">长按全选复制：</p><textarea rows="10" readonly>${esc(text)}</textarea>`); } }

/* ---------- charts (single series, one hue; tap a bar for its value) ---------- */
function lastDays(n) { const out = []; const d = new Date(); d.setDate(d.getDate() - n + 1); for (let i = 0; i < n; i++) { out.push(dstr(d)); d.setDate(d.getDate() + 1); } return out; }
function barChart(id, pts, unit) {
  const Wd = 340, H = 130, pb = 20, pt = 16, max = Math.max(1, ...pts.map(p => p.v)), bw = Wd / pts.length;
  const y = v => pt + (H - pb - pt) * (1 - v / max);
  return `<svg class="chart" viewBox="0 0 ${Wd} ${H}" role="img" aria-label="${esc(unit)}柱状图">
  <line class="grid" x1="0" x2="${Wd}" y1="${H - pb}" y2="${H - pb}"/><line class="grid" x1="0" x2="${Wd}" y1="${y(max)}" y2="${y(max)}" stroke-dasharray="2 4"/>
  <text x="${Wd}" y="${y(max) - 4}" text-anchor="end">${max}</text>
  ${pts.map((p, i) => { const h = p.v ? Math.max(3, H - pb - y(p.v)) : 2; return `<rect class="bar ${p.v ? '' : 'zero'}" x="${i * bw + 3}" y="${H - pb - h}" width="${bw - 6}" height="${h}" rx="3"/>${i % 2 === pts.length % 2 ? '' : `<text x="${i * bw + bw / 2}" y="${H - 5}" text-anchor="middle">${p.x}</text>`}<rect class="hit" data-act="cap" data-cap="${id}" data-text="${esc(p.full)}：${p.v} ${esc(unit)}" x="${i * bw}" y="0" width="${bw}" height="${H}"><title>${esc(p.full)}：${p.v} ${esc(unit)}</title></rect>`; }).join('')}
  </svg><p class="chartcap" id="${id}">点柱子看当天数字</p>`;
}
function lineChart(pts, unit) {
  const Wd = 340, H = 130, pb = 20, pt = 18, max = Math.max(10, ...pts.map(p => p.v)), n = pts.length;
  const x = i => n === 1 ? Wd / 2 : 8 + (Wd - 46) * i / (n - 1), y = v => pt + (H - pb - pt) * (1 - v / max);
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
  const last = pts[n - 1];
  return `<svg class="chart" viewBox="0 0 ${Wd} ${H}" role="img" aria-label="${esc(unit)}走势，目前 ${last.v}">
  <line class="grid" x1="0" x2="${Wd}" y1="${H - pb}" y2="${H - pb}"/>
  <path class="area" d="${path}L${x(n - 1)},${H - pb}L${x(0)},${H - pb}Z"/><path class="ln" d="${path}"/>
  <circle class="pt" cx="${x(n - 1)}" cy="${y(last.v)}" r="4.5"/><text class="val" x="${Math.min(Wd - 2, x(n - 1) + 8)}" y="${y(last.v) + 4}">${last.v}</text>
  ${n > 1 ? `<text x="${x(0)}" y="${H - 5}">${pts[0].x}</text>` : ''}<text x="${x(n - 1)}" y="${H - 5}" text-anchor="middle">${last.x}</text></svg>`;
}

/* ---------- home ---------- */
function nextReading() { return DATA.readings.find(r => !st.readings[r.id]?.done); }
function home() {
  const L = tlog(), due = dueList().length, known = countKnown(), learning = Object.keys(st.words).length - known;
  const newLeft = Math.max(0, st.settings.newPerDay - L.neu), nr = nextReading(), sk = streak();
  let trip = '';
  if (st.settings.tripDate) { const n = Math.ceil((new Date(st.settings.tripDate + 'T00:00') - new Date(today() + 'T00:00')) / DAY); if (n >= 0) trip = `<span class="pill plain">离出发 ${n} 天</span>`; }
  const plan = (done, title, sub, href, go) => `<a class="card plan ${done ? 'done' : ''}" href="${href}"><span class="tick">✓</span><span class="grow"><b>${title}</b><br><span class="small muted">${sub}</span></span><span class="go">${done ? '再来' : go} ›</span></a>`;
  view.innerHTML = `
  <div class="head"><h1>¡Wepa! 今天学点什么</h1><a class="back" href="#/settings" aria-label="设置">⚙</a></div>
  <div class="row wrap" style="margin-bottom:12px"><span class="pill ${sk ? 'good' : 'plain'}">连续 ${sk} 天</span>${trip}<span class="pill plain">今日已答 ${L.rev + L.q} 次</span></div>
  <div class="card">
    <div class="row"><span class="grow"><b style="font:800 30px var(--font-display)">${known}</b> <span class="muted">/ ${GOAL} 词目标</span></span><a href="#/progress" class="small">看完整进度 ›</a></div>
    <div style="margin-top:8px">${meter(Math.min(known, GOAL), Math.min(learning, GOAL - Math.min(known, GOAL)), GOAL)}</div>
    <p class="small muted" style="margin-top:6px">已学会 ${known} · 学习中 ${learning} · 词库共 ${W.size} 词</p>
  </div>
  <h2>今日计划</h2>
  <div class="stack">
    ${plan(due === 0 && L.rev > 0, `复习到期的词`, due ? `${due} 个词到期了` : '没有到期的词', '#/study?mode=review', '开始')}
    ${plan(newLeft === 0, `学 ${st.settings.newPerDay} 个新词`, `今天已学 ${L.neu} 个`, '#/study?mode=new', '开始')}
    ${nr ? plan(L.rd > 0, '读一篇短文', `${esc(nr.title)} · ${esc(nr.title_zh)}`, '#/read/' + nr.id, '去读') : ''}
    ${plan(L.q >= 10, '做一次小测验', `今天答对 ${L.qr}/${L.q} 题`, '#/quiz', '测验')}
  </div>
  <h2>听真人，开口聊</h2>
  <div class="stack">
    <a class="card" href="#/listen"><b>波多黎各真人听力</b><br><span class="small muted">街头采访、美食、音乐人访谈。全部是真人录音。</span></a>
    <a class="card" href="#/talk"><b>场景对话</b><br><span class="small muted">带着你刚学的词，去和 ChatGPT 或 Claude 语音聊天。</span></a>
  </div>`;
}

/* ---------- reading ---------- */
let readFilter = { topic: '', level: 0 };
function readList() {
  const topics = [...new Set(DATA.readings.map(r => r.topic))];
  const list = DATA.readings.filter(r => (!readFilter.topic || r.topic === readFilter.topic) && (!readFilter.level || r.level === readFilter.level));
  const done = DATA.readings.filter(r => st.readings[r.id]?.done).length;
  view.innerHTML = `<div class="head"><h1>阅读</h1><span class="pill plain">读完 ${done}/${DATA.readings.length}</span></div>
  <div class="chips">${[['', '全部'], ...topics.map(t => [t, TOPICS[t] || t])].map(([k, v]) => `<button class="chip" data-act="rf" data-topic="${k}" aria-pressed="${readFilter.topic === k}">${v}</button>`).join('')}</div>
  <div class="chips" style="margin-top:6px">${[[0, '所有难度'], [1, LEVEL[1]], [2, LEVEL[2]], [3, LEVEL[3]]].map(([k, v]) => `<button class="chip" data-act="rf" data-level="${k}" aria-pressed="${readFilter.level === k}">${v}</button>`).join('')}</div>
  <div class="stack" style="margin-top:14px">${list.map(r => { const s = st.readings[r.id]; return `<a class="card" href="#/read/${r.id}">
    <div class="row"><h3 class="es grow">${esc(r.title)}</h3>${s?.done ? `<span class="pill good">已读 ${s.quiz ?? 0}/3</span>` : ''}</div>
    <p class="small muted" style="margin:4px 0 8px">${esc(r.title_zh)}：${esc(r.intro_zh)}</p>
    <span class="pill">${TOPICS[r.topic] || r.topic}</span> <span class="pill plain">${LEVEL[r.level]}</span> <span class="pill plain">${r.type === 'dialogue' ? '对话' : '短文'} · ${r.sentences.length} 句</span></a>`; }).join('') || '<p class="muted">这个筛选下还没有文章。</p>'}</div>`;
}
let R = null; // current reading ui state
function reader(id) {
  const r = DATA.readings.find(x => x.id === id);
  if (!r) return readList();
  R = { r, showAll: false, open: new Set(), quizAns: [] };
  drawReader();
}
function drawReader() {
  const { r } = R;
  const words = s => s.replace(/[a-záéíóúüñ]+/gi, m => { const g = r.gloss[m.toLowerCase()]; return `<span class="w${g && st.words[g[0]] && st.words[g[0]].s < 3 ? ' saved' : ''}" data-act="word" data-k="${esc(m.toLowerCase())}" tabindex="0" role="button">${m}</span>`; });
  view.innerHTML = `<div class="head"><a class="back" href="#/read" aria-label="返回">‹</a><div class="grow"><h1 class="es">${esc(r.title)}</h1><p class="small muted">${esc(r.title_zh)} · ${TOPICS[r.topic] || r.topic} · ${LEVEL[r.level]}</p></div></div>
  <div class="readerbar"><button class="btn sm" data-act="rall">${R.showAll ? '隐藏全部译文' : '显示全部译文和讲解'}</button><span class="small muted">点任何一个词看意思</span></div>
  ${r.sentences.map((s, i) => { const open = R.showAll || R.open.has(i); return `<div class="sent" data-i="${i}">
    ${s.sp ? `<div class="sp">${esc(s.sp)}</div>` : ''}<div class="txt">${words(esc(s.es))}</div>
    ${open ? `<div class="zh">${esc(s.zh)}</div><div class="note">${esc(s.note)}</div>` : ''}
    <div class="tools"><button class="btn sm ghost" data-act="rsent" data-i="${i}">${open ? '收起' : '译文 + 讲解'}</button></div></div>`; }).join('')}
  <h2>读懂了吗</h2><div id="rquiz"></div>`;
  drawReadQuiz();
}
function drawReadQuiz() {
  const { r, quizAns } = R, box = $('#rquiz');
  box.innerHTML = r.quiz.map((q, qi) => { const a = quizAns[qi]; return `<div class="card" style="margin-bottom:12px"><p class="es" style="font-size:18px;font-weight:600">${qi + 1}. ${esc(q.q)}</p>
    ${q.options.map((o, oi) => `<button class="opt es ${a !== undefined ? (oi === q.answer ? 'right' : oi === a ? 'wrong' : '') : ''}" data-act="rq" data-q="${qi}" data-o="${oi}" ${a !== undefined ? 'disabled' : ''}>${esc(o)}</button>`).join('')}
    ${a !== undefined ? `<p class="fb ${a === q.answer ? 'ok' : 'no'}">${a === q.answer ? '对了。' : '不对。'}${esc(q.why)}</p>` : ''}</div>`; }).join('');
  if (quizAns.filter(x => x !== undefined).length === r.quiz.length) {
    const score = r.quiz.filter((q, i) => quizAns[i] === q.answer).length, nr = nextReading();
    box.insertAdjacentHTML('beforeend', `<div class="card"><b>读完了，答对 ${score}/3。</b><p class="small muted" style="margin:4px 0 10px">把这篇的话题拿去聊一聊，词才记得牢。</p>
    <div class="row wrap"><a class="btn" href="#/talk?reading=${r.id}">就这个话题对话</a>${nr ? `<a class="btn primary" href="#/read/${nr.id}">下一篇</a>` : ''}</div></div>`);
  }
}
function wordSheet(k, el) {
  const { r } = R, g = r.gloss[k]; if (!g) return;
  el.classList.add('on');
  const i = +el.closest('.sent').dataset.i, s = r.sentences[i], low = s.es.toLowerCase();
  const phr = Object.entries(r.phrases || {}).filter(([p]) => low.includes(p.toLowerCase()) && p.toLowerCase().split(/[^a-záéíóúüñ]+/).includes(k));
  const lemma = g[0], inDeck = W.get(lemma), saved = !!st.words[lemma];
  sheet(`<div class="row"><div class="grow"><div class="lemma">${esc(k)}</div>${lemma.toLowerCase() !== k ? `<div class="muted">原形：<span class="es">${esc(lemma)}</span></div>` : ''}</div><button class="btn sm ghost" data-act="close">关闭</button></div>
  <div class="mean">${esc(g[1])}</div><div class="muted">${esc(g[2])}</div>
  ${phr.map(([p, m]) => `<p style="margin-top:10px"><span class="pill">词组</span> <b class="es">${esc(p)}</b>　${esc(m)}</p>`).join('')}
  <p class="small muted" style="margin-top:12px">整句：${esc(s.zh)}</p>
  <div class="row wrap" style="margin-top:14px"><button class="btn primary" data-act="addword" data-k="${esc(k)}" data-i="${i}" ${saved ? 'disabled' : ''}>${saved ? `已在学（${STATUS[status(lemma)]}）` : inDeck ? '开始学这个词' : '加入生词本'}</button></div>
  <p class="small muted" style="margin-top:14px">听真人怎么说：</p><div class="row wrap" style="margin-top:6px">${audioLinks(lemma)}</div>`);
}

/* ---------- vocab ---------- */
function deckStats(d) { let a = 0, b = 0; for (const w of d.words) { const s = status(w.es); if (s >= 2) a++; else if (s === 1) b++; } return [a, b]; }
function vocab() {
  view.innerHTML = `<div class="head"><h1>词汇</h1><span class="pill plain">${W.size} 词</span></div>
  <div class="row" style="margin-bottom:14px"><a class="btn primary grow" href="#/study?mode=review">复习（${dueList().length}）</a><a class="btn grow" href="#/study?mode=new">学新词</a></div>
  <div class="stack">${allDecks().map(d => { const [a, b] = deckStats(d), best = st.deckTest[d.id]; return `<a class="card" href="#/vocab/${d.id}"><div class="row"><span style="font-size:24px">${d.icon}</span><span class="grow"><b>${esc(d.title_zh)}</b><br><span class="small muted">学会 ${a} · 学习中 ${b} · 共 ${d.words.length}</span></span>${best !== undefined ? `<span class="pill ${best >= 80 ? 'good' : 'warn'}">测验 ${best}%</span>` : ''}</div><div style="margin-top:8px">${meter(a, b, d.words.length)}</div></a>`; }).join('')}</div>
  <h2>自己加一个词</h2>
  <div class="card stack"><div><label for="cw-es">西语</label><input type="text" id="cw-es" autocapitalize="off" autocomplete="off" placeholder="例如 el revolú"></div><div><label for="cw-zh">意思</label><input type="text" id="cw-zh" autocomplete="off" placeholder="例如 一团乱"></div><button class="btn" data-act="addcustom">加入生词本</button></div>`;
}
function deckView(id) {
  const d = allDecks().find(x => x.id === id); if (!d) return vocab();
  const [a, b] = deckStats(d), left = d.words.filter(w => !st.words[w.es]).length;
  view.innerHTML = `<div class="head"><a class="back" href="#/vocab" aria-label="返回">‹</a><h1>${d.icon} ${esc(d.title_zh)}</h1></div>
  ${meter(a, b, d.words.length)}<p class="small muted" style="margin:6px 0 12px">学会 ${a} · 学习中 ${b} · 未学 ${left}</p>
  <div class="row"><a class="btn primary grow" href="#/study?mode=new&deck=${d.id}" ${left ? '' : 'hidden'}>学这一组的新词</a><a class="btn grow" href="#/quiz/deck/${d.id}">本组测验</a></div>
  <div style="margin-top:10px">${d.words.map(w => `<div class="wl" data-act="wsheet" data-es="${esc(w.es)}"><span class="dot s${status(w.es)}" title="${STATUS[status(w.es)]}"></span><span class="e">${esc(w.es)}</span><span class="z">${esc(w.zh)}</span>${w.pr ? '<span class="pill">PR</span>' : ''}</div>`).join('')}</div>`;
}
function vocabSheet(es) {
  const w = W.get(es); if (!w) return; const e = st.words[es];
  sheet(`<div class="row"><div class="grow lemma">${esc(w.es)}</div><button class="btn sm ghost" data-act="close">关闭</button></div>
  <div class="mean">${esc(w.zh)}</div><div class="muted">${esc(w.en || '')}</div>
  ${w.ex ? `<p class="es" style="margin-top:12px;font-size:18px;font-style:italic">${esc(w.ex)}</p><p class="small muted">${esc(w.ex_zh || '')}</p>` : ''}
  <p style="margin-top:12px"><span class="pill ${e ? '' : 'plain'}">${STATUS[status(es)]}</span>${e && e.due > Date.now() ? ` <span class="small muted">${Math.ceil((e.due - Date.now()) / DAY)} 天后复习</span>` : ''}${w.pr ? ' <span class="pill">波多黎各用法</span>' : ''}</p>
  <p class="small muted" style="margin-top:14px">听真人怎么说：</p><div class="row wrap" style="margin-top:6px">${audioLinks(w.es)}</div>
  ${e ? `<div class="row" style="margin-top:14px"><button class="btn sm" data-act="known" data-es="${esc(es)}">标为已掌握</button><button class="btn sm" data-act="forget" data-es="${esc(es)}">重新学</button></div>` : `<div style="margin-top:14px"><button class="btn sm" data-act="known" data-es="${esc(es)}">我早就会了</button></div>`}`);
}

/* ---------- study (flashcards) ---------- */
let S = null;
function study(q) {
  const mode = q.get('mode') || 'review', deck = q.get('deck');
  let queue;
  if (mode === 'review') queue = dueList().slice(0, 60);
  else { const left = Math.max(0, st.settings.newPerDay - tlog().neu); queue = newList(deck).slice(0, left || 10); }
  S = { mode, deck, queue: queue.map(es => ({ es, rev: (stage(es) || 0) >= 2 && Math.random() < .4 })), i: 0, total: queue.length, shown: false, again: 0 };
  document.body.classList.add('focus');
  drawCard();
}
function drawCard() {
  const backHref = S.deck ? '#/vocab/' + S.deck : '#/home';
  if (S.i >= S.queue.length) {
    document.body.classList.remove('focus');
    const more = S.mode === 'review' ? dueList().length : newList(S.deck).length;
    view.innerHTML = `<div class="head"><a class="back" href="${backHref}" aria-label="返回">‹</a><h1>${S.total ? '这一轮完成' : S.mode === 'review' ? '没有到期的词' : '这里没有新词了'}</h1></div>
    <div class="card stack"><p>${S.total ? `过了 ${S.total} 个词，其中 ${S.again} 次没想起来。` : S.mode === 'review' ? '到期的词都复习完了，可以学些新词。' : '这一组的词都学过了。'}</p>
    <div class="row wrap">${S.mode === 'new' && more ? `<a class="btn primary" data-act="again" href="#">再学 10 个</a>` : ''}${S.mode === 'review' && more ? `<a class="btn primary" data-act="again" href="#">继续复习（${more}）</a>` : ''}${S.mode === 'review' ? '<a class="btn" href="#/study?mode=new">学新词</a>' : ''}<a class="btn" href="#/quiz">去测验</a><a class="btn" href="#/home">回今日</a></div></div>`;
    return;
  }
  const c = S.queue[S.i], w = W.get(c.es), isNew = !st.words[c.es];
  const front = c.rev ? `<div class="ans">${esc(w.zh)}</div><p class="muted small">想出西语怎么说</p>` : `<div class="big">${esc(w.es)}</div>${isNew ? '<span class="pill">新词</span>' : ''}`;
  const back = c.rev ? `<div class="big">${esc(w.es)}</div>` : `<div class="ans">${esc(w.zh)}</div><div class="muted">${esc(w.en || '')}</div>`;
  view.innerHTML = `<div class="head"><a class="back" href="${backHref}" aria-label="结束">✕</a><div class="grow">${meter(S.i, 0, S.queue.length)}</div><span class="small muted">${S.i + 1}/${S.queue.length}</span></div>
  <div class="fc" ${S.shown ? '' : 'data-act="flip" role="button" tabindex="0"'}>${front}
    ${S.shown ? `<hr style="width:60%;border:0;border-top:1px solid var(--line)">${back}${w.ex ? `<p class="ex">${esc(w.ex)}</p><p class="small muted">${esc(w.ex_zh || '')}</p>` : ''}${w.pr ? '<span class="pill">波多黎各用法</span>' : ''}<div class="row wrap" style="justify-content:center">${audioLinks(w.es)}</div>` : '<p class="muted small" style="margin-top:20px">先在心里说出意思，再点卡片看答案</p>'}
  </div>
  ${S.shown ? `<div class="grades"><button class="btn g0" data-act="grade" data-g="0">忘了<small>马上再来</small></button><button class="btn" data-act="grade" data-g="1">模糊<small>明天</small></button><button class="btn g2" data-act="grade" data-g="2">记得<small>${INTERVALS[Math.min(6, (stage(c.es) || 0) + 1)]} 天后</small></button><button class="btn" data-act="grade" data-g="3">太简单<small>${INTERVALS[Math.min(6, Math.max(4, (stage(c.es) || 0) + 2))]} 天后</small></button></div>` : `<button class="btn primary block" style="margin-top:14px" data-act="flip">看答案</button>`}`;
}

/* ---------- quiz ---------- */
function distractors(w, field, n = 3) {
  const pool = shuffle([...W.values()].filter(x => x !== w && x[field] !== w[field]));
  const same = pool.filter(x => x.deck === w.deck && x.pos === w.pos), deck = pool.filter(x => x.deck === w.deck), pos = pool.filter(x => x.pos === w.pos);
  const out = []; for (const x of [...same, ...deck, ...pos, ...pool]) { if (!out.some(o => o[field] === x[field])) out.push(x); if (out.length === n) break; }
  return out;
}
function clozeOf(w) {
  if (!w.ex) return null; const b = bare(w.es); if (b.includes(' ') && w.pos !== 'phrase') return null;
  const re = new RegExp(`(^|[^a-záéíóúüñ])(${b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})(?![a-záéíóúüñ])`, 'i'), m = w.ex.match(re);
  return m ? { text: w.ex.replace(re, '$1_____'), form: m[2] } : null;
}
function makeQ(w, type) {
  if (type === 'cloze') { const c = clozeOf(w); if (!c) type = 'e2z'; else { const opts = shuffle([w, ...distractors(w, 'es')]); return { w, kind: '选词填空', prompt: c.text, sub: w.ex_zh, es: true, optEs: true, options: opts.map(o => bare(o.es)), answer: opts.indexOf(w) }; } }
  if (type === 'type') return { w, kind: '看中文，写西语', prompt: zhQ(w.zh), sub: w.en, typed: true };
  if (type === 'z2e') { const opts = shuffle([w, ...distractors(w, 'es')]); return { w, kind: '中文 → 西语', prompt: zhQ(w.zh), sub: '', optEs: true, options: opts.map(o => o.es), answer: opts.indexOf(w) }; }
  const opts = shuffle([w, ...distractors(w, 'zh')]); return { w, kind: '西语 → 中文', prompt: w.es, es: true, options: opts.map(o => o.zh), answer: opts.indexOf(w) };
}
let Q = null;
function quizMenu() {
  const learned = Object.keys(st.words).filter(es => W.has(es)).length;
  const recent = st.tests.slice(-5).reverse();
  view.innerHTML = `<div class="head"><h1>测验</h1></div>
  <div class="stack">
    <a class="card" href="#/quiz/quick"><b>快速测验 · 10 题</b><br><span class="small muted">${learned >= 8 ? `从你学过的 ${learned} 个词里出题：选义、选词、填空、拼写。` : '先学几个词再来；现在会从词库前面的词出题。'}</span></a>
    <a class="card" href="#/quiz/weak"><b>薄弱词专练 · 10 题</b><br><span class="small muted">专挑你答错过、总是忘的词。</span></a>
    <a class="card" href="#/quiz/level"><b>词汇量测试 · 40 题</b><br><span class="small muted">在整个词库里抽样，估算你现在认识多少词。建议每周做一次，看数字涨。</span></a>
  </div>
  <h2>单元测验</h2><p class="small muted" style="margin-bottom:10px">每组 20 题，80% 算通过。</p>
  <div class="stack">${allDecks().filter(d => d.words.length >= 8).map(d => { const b = st.deckTest[d.id]; return `<a class="card row" href="#/quiz/deck/${d.id}"><span style="font-size:22px">${d.icon}</span><b class="grow">${esc(d.title_zh)}</b>${b !== undefined ? `<span class="pill ${b >= 80 ? 'good' : 'warn'}">${b}%</span>` : '<span class="pill plain">未测</span>'}</a>`; }).join('')}</div>
  ${recent.length ? `<h2>最近成绩</h2><div class="card">${recent.map(t => `<div class="row" style="padding:5px 0"><span class="grow small">${esc(t.name)}</span><span class="small muted">${t.d.slice(5)}</span><b>${t.score}/${t.total}</b></div>`).join('')}</div>` : ''}`;
}
function startQuiz(kind, id) {
  let words, types, name, n = 10;
  const learned = shuffle(Object.keys(st.words).filter(es => W.has(es)).map(es => W.get(es)));
  if (kind === 'deck') { const d = allDecks().find(x => x.id === id); if (!d) return quizMenu(); words = shuffle(d.words); n = Math.min(20, words.length); name = '单元：' + d.title_zh; }
  else if (kind === 'weak') { words = learned.filter(w => st.words[w.es].s <= 2 || st.words[w.es].x).sort((a, b) => (st.words[b.es].x || 0) - (st.words[a.es].x || 0)); name = '薄弱词专练'; if (words.length < 4) { toast('还没有薄弱词，先做快速测验'); words = learned; } }
  else if (kind === 'level') {
    const all = [...W.values()], step = all.length / 40; words = []; for (let i = 0; i < 40 && all.length; i++) words.push(all[Math.min(all.length - 1, Math.floor(i * step + Math.random() * step))]);
    words = [...new Set(words)]; n = words.length; name = '词汇量测试';
  } else { words = learned; name = '快速测验'; }
  if (words.length < n) words = [...words, ...shuffle([...W.values()].filter(w => !words.includes(w))).slice(0, n - words.length)];
  words = words.slice(0, n);
  types = kind === 'level' ? ['e2z'] : ['e2z', 'e2z', 'z2e', 'cloze', 'cloze', 'type'];
  const qs = words.map((w, i) => makeQ(w, types[i % types.length]));
  if (kind === 'level') qs.forEach(q => { q.options.push('不认识'); q.kind = '这个词是什么意思'; });
  Q = { kind, id, name, qs: kind === 'level' ? qs : shuffle(qs), i: 0, right: 0, wrong: [], skipped: 0, ans: null };
  document.body.classList.add('focus');
  drawQ();
}
function drawQ() {
  if (Q.i >= Q.qs.length) return endQuiz();
  const q = Q.qs[Q.i], a = Q.ans, done = a !== null;
  let body;
  if (q.typed) {
    const ok = done && a.ok;
    body = `<input type="text" id="qin" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="输入西语（重音符号可以不打）" value="${done ? esc(a.text) : ''}" ${done ? 'disabled' : ''}>
    ${done ? `<p class="fb ${ok ? 'ok' : 'no'}">${ok ? '对了：' : '答案：'}<b class="es">${esc(q.w.es)}</b></p>` : `<button class="btn primary block" style="margin-top:10px" data-act="qtype">确定</button><button class="btn ghost block" style="margin-top:6px" data-act="qtype" data-skip="1">不会，看答案</button>`}`;
  } else {
    body = q.options.map((o, oi) => `<button class="opt ${q.optEs ? 'es' : ''} ${done ? (oi === q.answer ? 'right' : oi === a ? 'wrong' : '') : ''}" data-act="qopt" data-o="${oi}" ${done ? 'disabled' : ''}>${esc(o)}</button>`).join('')
      + (done ? `<p class="fb ${a === q.answer ? 'ok' : 'no'}"><b class="es">${esc(q.w.es)}</b>　${esc(q.w.zh)}${q.w.ex ? `<br><span class="es" style="font-style:italic">${esc(q.w.ex)}</span>` : ''}</p>` : '');
  }
  view.innerHTML = `<div class="head"><a class="back" href="#/quiz" aria-label="退出">✕</a><div class="grow">${meter(Q.i, 0, Q.qs.length)}</div><span class="small muted">${Q.i + 1}/${Q.qs.length}</span></div>
  <span class="pill plain">${q.kind}</span>
  <div class="qprompt ${q.es ? '' : 'zh'}">${esc(q.prompt)}</div>${q.sub ? `<p class="muted small">${esc(q.sub)}</p>` : ''}
  ${body}${done ? `<button class="btn primary block" style="margin-top:14px" data-act="qnext">${Q.i + 1 === Q.qs.length ? '看成绩' : '下一题'}</button>` : ''}`;
  if (q.typed && !done) { const inp = $('#qin'); inp.focus(); inp.addEventListener('keydown', e => { if (e.key === 'Enter') answerTyped(false); }); }
}
function record(q, ok, skipped) {
  const L = tlog(); L.q++; if (ok) { L.qr++; Q.right++; } else { skipped ? Q.skipped++ : 0; Q.wrong.push(q.w); const e = st.words[q.w.es]; if (e) { e.s = Math.max(1, e.s - 1); e.due = Date.now(); e.x = (e.x || 0) + 1; } }
  if (ok) { const e = st.words[q.w.es]; if (e && e.x) e.x--; }
  save();
}
function answerTyped(skip) {
  const q = Q.qs[Q.i], text = skip ? '' : $('#qin').value, t = norm(text);
  const ok = !!t && (t === norm(q.w.es) || t === norm(bare(q.w.es)));
  Q.ans = { text, ok }; record(q, ok, skip); drawQ();
}
function endQuiz() {
  document.body.classList.remove('focus');
  const total = Q.qs.length, pct = Math.round(Q.right / total * 100), t = { d: today(), kind: Q.kind, name: Q.name, score: Q.right, total };
  let extra = '';
  if (Q.kind === 'deck') { st.deckTest[Q.id] = Math.max(st.deckTest[Q.id] ?? 0, pct); extra = `<p>${pct >= 80 ? '通过了这一组。' : '80% 才算通过，错的词已经排进复习。'}</p>`; }
  if (Q.kind === 'level') {
    const wrongGuess = total - Q.right - Q.skipped, est = Math.max(0, Math.round((Q.right - wrongGuess / 3) / total * W.size)); t.est = est;
    const prev = st.tests.filter(x => x.kind === 'level').slice(-1)[0];
    extra = `<p>估计你认识词库 ${W.size} 词中的 <b>约 ${est} 词</b>${prev ? `（上次 ${prev.est}，${est >= prev.est ? '+' : ''}${est - prev.est}）` : ''}。</p><p class="small muted">算法：答对数减去猜错数的三分之一，再按抽样比例放大。</p>`;
  }
  st.tests.push(t); if (st.tests.length > 200) st.tests.shift(); save();
  const wrong = [...new Set(Q.wrong)];
  view.innerHTML = `<div class="head"><a class="back" href="#/quiz" aria-label="返回">‹</a><h1>${esc(Q.name)}</h1></div>
  <div class="card stack"><div class="scorebig">${Q.right}<span class="muted" style="font-size:24px">/${total}</span></div>${extra}
  <div class="row wrap"><button class="btn primary" data-act="requiz">再来一次</button><a class="btn" href="#/progress">看进度</a></div></div>
  ${wrong.length ? `<h2>这次没答对的词</h2><div>${wrong.map(w => `<div class="wl" data-act="wsheet" data-es="${esc(w.es)}"><span class="dot s${status(w.es)}"></span><span class="e">${esc(w.es)}</span><span class="z">${esc(w.zh)}</span></div>`).join('')}</div>
  ${Q.kind === 'level' ? '' : '<p class="small muted" style="margin-top:8px">学过的错词已经排到今天的复习里。</p>'}` : '<p style="margin-top:12px">全对，¡brutal!</p>'}`;
}

/* ---------- listening (real recordings only) ---------- */
let listenTopic = '';
function listen() {
  const items = LISTEN.items || [], topics = [...new Set(items.map(i => i.topic))].sort((a, b) => Object.keys(LISTEN_TOPICS).indexOf(a) - Object.keys(LISTEN_TOPICS).indexOf(b));
  const list = items.filter(i => !listenTopic || i.topic === listenTopic).sort((a, b) => a.level - b.level);
  view.innerHTML = `<div class="head"><h1>听说</h1><span class="pill plain">听过 ${Object.keys(st.heard).length}/${items.length}</span></div>
  <div class="row" style="margin-bottom:12px"><a class="btn primary grow" href="#/listen">真人听力</a><a class="btn grow" href="#/talk">场景对话</a></div>
  <p class="small muted" style="margin-bottom:10px">这里只有波多黎各人的真实录音，没有合成语音。先听大意，再回来查没听懂的词。视频来自外部网站，偶尔会有下架的。</p>
  <div class="chips">${[['', '全部'], ...topics.map(t => [t, LISTEN_TOPICS[t] || t])].map(([k, v]) => `<button class="chip" data-act="lf" data-topic="${k}" aria-pressed="${listenTopic === k}">${v}</button>`).join('')}</div>
  <div class="stack" style="margin-top:14px">${list.map(it => `<div class="card stack">
    ${it.yt ? `<div class="yt"><button data-act="yt" data-id="${esc(it.yt)}" aria-label="播放 ${esc(it.title)}" style="background-image:url(https://i.ytimg.com/vi/${esc(it.yt)}/hqdefault.jpg)"></button></div>` : ''}
    <div><h3>${esc(it.title)}</h3><p class="small muted">${esc(it.source)}${it.minutes ? ` · 约 ${it.minutes} 分钟` : ''} · ${esc(it.speakers || '')}</p></div>
    <p class="small">${esc(it.desc_zh)}</p>
    <div class="row wrap"><span class="pill">${LISTEN_TOPICS[it.topic] || it.topic}</span><span class="pill plain">${LEVEL[it.level] || ''}</span>${it.has_transcript ? '<span class="pill good">有文字稿</span>' : ''}</div>
    <div class="row wrap"><a class="btn sm" target="_blank" rel="noopener" href="${esc(it.url)}">打开原页 ↗</a><button class="btn sm" data-act="heard" data-id="${esc(it.id)}">${st.heard[it.id] ? '✓ 已听过' : '标记听过'}</button></div></div>`).join('') || '<p class="muted">听力清单还没加载到。</p>'}</div>`;
}

/* ---------- conversation practice (hands off to a voice assistant) ---------- */
const SCENES = [
  ['libre', '随便聊', '和一个圣胡安本地朋友闲聊，话题跟着你走。', 'Eres Coral, una amiga boricua de Santurce, simpática y curiosa. Charlamos de lo que salga: mi viaje, comida, música, la vida.'],
  ['uber', '机场打车', '刚落地，司机很健谈。', 'Eres Luis, chofer de Uber en San Juan. Me recoges en el aeropuerto SJU y me llevas a Condado. Te gusta conversar: me preguntas de dónde vengo, me recomiendas sitios y te quejas del tapón.'],
  ['hotel', '入住和房间问题', '办入住，然后发现空调坏了。', 'Eres Marisol, dueña de una casa de huéspedes en Ocean Park. Me registras, me explicas la casa y luego resuelves un problema con el aire acondicionado.'],
  ['restaurante', '餐厅点菜', '在本地小馆点 mofongo，服务员给你推荐。', 'Eres Tito, mesero de un restaurante criollo en Piñones. Me explicas el menú (mofongo, alcapurrias, chillo frito), me recomiendas platos y me cobras al final.'],
  ['lechonera', 'Guavate 烤猪店', '周日的山里烤猪店，按磅点肉。', 'Eres Doña Carmen y atiendes una lechonera en Guavate un domingo con mucha gente. Me preguntas cuánto lechón quiero y qué acompañantes; hablas rápido pero con cariño.'],
  ['direcciones', '问路', '在老圣胡安迷路了。', 'Eres Don Rafa, un señor mayor sentado en la Plaza de Armas del Viejo San Juan. Te pregunto cómo llegar a El Morro y a otros sitios; me das direcciones a lo boricua y me cuentas historias del barrio.'],
  ['playa', '海滩', '租椅子、问哪里能游泳、聊天气。', 'Eres Yadiel, alquilas sillas y sombrillas en la playa de Luquillo. Me dices los precios, me avisas de las corrientes y me recomiendas los kioskos.'],
  ['colmado', '小店买东西', '在街角小店买水、防晒和零食。', 'Eres Wanda, cajera de un colmado en Río Piedras. Te pido varias cosas, me dices los precios en pesos y chavos y me das conversación.'],
  ['farmacia', '药店', '晒伤了，还被蚊子咬。', 'Eres farmacéutica en una farmacia de San Juan. Te explico mis síntomas (quemadura de sol, picadas de mosquito, dolor de cabeza) y me recomiendas qué comprar y cómo usarlo.'],
  ['bar', '酒吧交朋友', 'La Placita 的周五晚上。', 'Eres Kiara, estás con tu corillo en La Placita de Santurce un viernes por la noche. Empezamos a hablar en la barra: música, de dónde soy, qué hacer en la isla. Usa jerga boricua natural.'],
  ['ferry', '渡轮票卖完了', '想去 Culebra，但票没了。', 'Eres empleado de la taquilla del ferry en Ceiba. Los boletos para Culebra de hoy se acabaron; me explicas las opciones y tengo que negociar y decidir.'],
  ['abuela', '朋友的奶奶', '她非要你多吃一点。', 'Eres Abuela Milagros, la abuela de mi amigo, en Caguas. Me sirves comida sin parar, me haces preguntas personales con cariño y me das consejos y refranes.'],
  ['emergencia', '手机丢了', '在海滩丢了手机，找人帮忙。', 'Eres una persona local en la playa de Isla Verde. Perdí mi celular y te pido ayuda; luego haces también de policía que toma mi querella.'],
];
function talkPrompt(scene, reading) {
  const learning = Object.keys(st.words).filter(es => W.has(es) && st.words[es].s <= 3).sort((a, b) => (st.words[b].due || 0) - (st.words[a].due || 0)).slice(0, 20).map(bare);
  let role = scene[3];
  if (reading) role = `Eres una amiga boricua. Acabo de leer un texto titulado «${reading.title}» sobre este tema: ${reading.intro_zh} Conversa conmigo sobre ese tema: pregúntame qué me pareció, cuéntame tu experiencia y opiniones.`;
  return `Vamos a tener una conversación natural por voz en español de Puerto Rico. ${role}

Reglas:
- Habla como boricua de verdad (vocabulario de la isla: guagua, chavos, china, wepa…), pero a velocidad moderada. Frases cortas, una pregunta a la vez, y espera mi respuesta.
- Mi nivel: conozco la gramática básica pero tengo poco vocabulario. Soy hablante de chino. Si no entiendo, repite más sencillo en español; usa chino solo si te lo pido.
- No me corrijas cada error; sigue la conversación como una persona normal. Si digo algo raro, repítelo de forma correcta de pasada.
${learning.length ? `- Estoy aprendiendo estas palabras; intenta usarlas de forma natural y hazme preguntas que me obliguen a usarlas: ${learning.join(', ')}.\n` : ''}- Cuando yo diga «terminamos», dame en chino: (1) 5-8 palabras nuevas que salieron, con su significado, (2) mis 3 errores más importantes y cómo decirlo bien.
Empieza tú, en personaje.`;
}
function talk(q) {
  const reading = DATA.readings.find(r => r.id === q.get('reading'));
  const scenes = reading ? [['lectura', '聊这篇：' + reading.title, reading.title_zh, '']] : SCENES;
  view.innerHTML = `<div class="head"><h1>听说</h1><span class="pill plain">聊过 ${st.talks.length} 次</span></div>
  <div class="row" style="margin-bottom:12px"><a class="btn grow" href="#/listen">真人听力</a><a class="btn primary grow" href="#/talk">场景对话</a></div>
  <p class="small muted" style="margin-bottom:12px">选一个场景，网站会生成一段角色设定，并带上你正在学的词。点按钮打开 ChatGPT 或 Claude，切到语音模式直接开聊。聊完说一句 “terminamos”，它会用中文总结生词和错误。</p>
  <div class="stack">${scenes.map(s => `<div class="card stack"><div><b>${esc(s[1])}</b><br><span class="small muted">${esc(s[2])}</span></div>
  <div class="row wrap"><button class="btn sm primary" data-act="talkgo" data-s="${s[0]}" data-to="chatgpt">用 ChatGPT 聊</button><button class="btn sm" data-act="talkgo" data-s="${s[0]}" data-to="claude">用 Claude 聊</button><button class="btn sm ghost" data-act="talkgo" data-s="${s[0]}" data-to="copy">复制提示词</button></div></div>`).join('')}</div>
  <h2>聊完把生词记下来</h2>
  <div class="card stack"><div><label for="cw-es">西语</label><input type="text" id="cw-es" autocapitalize="off" autocomplete="off"></div><div><label for="cw-zh">意思</label><input type="text" id="cw-zh" autocomplete="off"></div><button class="btn" data-act="addcustom">加入生词本</button></div>`;
  talk.reading = reading;
}

/* ---------- progress ---------- */
function progress() {
  const known = countKnown(), total = Object.keys(st.words).length, learning = total - known, mastered = Object.values(st.words).filter(x => x.s >= 5).length;
  const days = lastDays(14), act = days.map(d => { const l = st.log[d] || {}; return { x: +d.slice(8), full: d.slice(5), v: (l.rev || 0) + (l.q || 0) }; });
  const hd = Object.keys(st.hist).sort().slice(-30); const hist = (hd.length ? hd : [today()]).map(d => ({ x: d.slice(5), v: st.hist[d]?.k || 0 }));
  const week = lastDays(7).map(d => st.log[d] || {}), wq = week.reduce((a, l) => a + (l.q || 0), 0), wr = week.reduce((a, l) => a + (l.qr || 0), 0), wn = week.reduce((a, l) => a + (l.neu || 0), 0);
  const lv = st.tests.filter(t => t.kind === 'level'), rdDone = DATA.readings.filter(r => st.readings[r.id]?.done);
  const topics = [...new Set(DATA.readings.map(r => r.topic))];
  const perDay = wn / 7, eta = perDay > 0 && known < GOAL ? Math.ceil((GOAL - known) / perDay) : null;
  view.innerHTML = `<div class="head"><h1>进度</h1><a class="back" href="#/settings" aria-label="设置">⚙</a></div>
  <div class="tiles"><div class="tile"><b>${known}</b><span>已学会</span></div><div class="tile"><b>${learning}</b><span>学习中</span></div><div class="tile"><b>${streak()}</b><span>连续天数</span></div></div>
  <div class="card" style="margin-top:10px"><div class="row"><b class="grow">目标：学会 ${GOAL} 词</b><span class="muted small">${Math.min(100, Math.round(known / GOAL * 100))}%</span></div><div style="margin:8px 0 6px">${meter(Math.min(known, GOAL), Math.min(learning, GOAL - Math.min(known, GOAL)), GOAL)}</div>
  <p class="small muted">其中 ${mastered} 个已经长期掌握。${eta ? `按最近 7 天每天 ${perDay.toFixed(1)} 个新词的速度，大约还要 ${eta} 天。` : '最近 7 天还没学新词。'}</p></div>
  <h2>已学会的词</h2><div class="card">${lineChart(hist, '已学会词数')}<p class="chartcap">“学会”指连续记住、复习间隔达到 7 天以上的词。</p></div>
  <h2>每天的练习量</h2><div class="card">${barChart('cap-act', act, '次作答')}</div>
  <h2>最近 7 天</h2><div class="tiles"><div class="tile"><b>${wn}</b><span>新学的词</span></div><div class="tile"><b>${wq ? Math.round(wr / wq * 100) + '%' : '–'}</b><span>测验正确率</span></div><div class="tile"><b>${wq}</b><span>测验题数</span></div></div>
  <h2>词汇量测试</h2><div class="card">${lv.length ? lv.slice(-6).map(t => `<div class="row" style="padding:4px 0"><span class="grow small muted">${t.d}</span><b>约 ${t.est} 词</b></div>`).join('') + (lv.length > 1 ? `<p class="small muted" style="margin-top:6px">从第一次到现在：${lv[lv.length - 1].est - lv[0].est >= 0 ? '+' : ''}${lv[lv.length - 1].est - lv[0].est} 词</p>` : '') : '<p class="small muted">还没测过。先测一次，留个起点。</p>'}<a class="btn block" style="margin-top:10px" href="#/quiz/level">${lv.length ? '再测一次' : '现在测'}</a></div>
  <h2>阅读与听说</h2><div class="card stack">${topics.map(t => { const all = DATA.readings.filter(r => r.topic === t), d = all.filter(r => st.readings[r.id]?.done).length; return `<div><div class="row small"><span class="grow">${TOPICS[t] || t}</span><span class="muted">${d}/${all.length}</span></div>${meter(d, 0, all.length)}</div>`; }).join('')}
  <p class="small muted">阅读理解共答对 ${rdDone.reduce((a, r) => a + (st.readings[r.id].quiz || 0), 0)}/${rdDone.length * 3} 题 · 听过 ${Object.keys(st.heard).length} 段真人录音 · 对话 ${st.talks.length} 次</p></div>
  <h2>各组词汇</h2><div class="card stack">${allDecks().map(d => { const [a, b] = deckStats(d); return `<a href="#/vocab/${d.id}" style="color:inherit;text-decoration:none"><div class="row small"><span class="grow">${d.icon} ${esc(d.title_zh)}</span><span class="muted">${a}/${d.words.length}</span></div>${meter(a, b, d.words.length)}</a>`; }).join('')}</div>`;
}
function settings() {
  view.innerHTML = `<div class="head"><a class="back" href="#/home" aria-label="返回">‹</a><h1>设置</h1></div>
  <div class="card stack">
    <div><label for="set-new">每天新词数量</label><select id="set-new">${[10, 15, 20, 30, 40, 50].map(n => `<option ${n === st.settings.newPerDay ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
    <div><label for="set-trip">出发日期（首页显示倒计时）</label><input type="date" id="set-trip" value="${esc(st.settings.tripDate)}"></div>
  </div>
  <h2>学习记录</h2>
  <div class="card stack"><p class="small muted">记录只存在这台设备的浏览器里。换手机或清除浏览器数据前，先导出备份。</p>
  <div class="row wrap"><button class="btn" data-act="export">导出备份</button><button class="btn" data-act="import">导入备份</button><button class="btn" data-act="reset" style="color:var(--bad)">清空全部记录</button></div><input type="file" id="imp" accept="application/json,.json" hidden></div>
  <p class="small muted" style="margin-top:16px">内容版本 ${esc(DATA.built || '')} · ${W.size} 词 · ${DATA.readings.length} 篇阅读 · ${(LISTEN.items || []).length} 段真人听力</p>`;
  $('#set-new').onchange = e => { st.settings.newPerDay = +e.target.value; save(); toast('已保存'); };
  $('#set-trip').onchange = e => { st.settings.tripDate = e.target.value; save(); toast('已保存'); };
  $('#imp').onchange = async e => { try { const j = JSON.parse(await e.target.files[0].text()); if (!j.words) throw 0; st = Object.assign(blank(), j); indexWords(); save(); toast('已导入'); route(); } catch (err) { toast('这个文件不是有效的备份'); } };
}

/* ---------- actions ---------- */
const ACT = {
  close: closeSheet,
  cap: d => { $('#' + d.cap).textContent = d.text; },
  rf: d => { if ('topic' in d) readFilter.topic = d.topic; if ('level' in d) readFilter.level = +d.level; readList(); },
  rall: () => { R.showAll = !R.showAll; const y = scrollY; drawReader(); scrollTo(0, y); },
  rsent: d => { const i = +d.i; if (R.showAll) { R.showAll = false; R.open = new Set(R.r.sentences.map((_, k) => k)); } R.open.has(i) ? R.open.delete(i) : R.open.add(i); const y = scrollY; drawReader(); scrollTo(0, y); },
  word: (d, el) => wordSheet(d.k, el),
  rq: d => { const { r, quizAns } = R; quizAns[+d.q] = +d.o; const L = tlog(); L.q++; if (+d.o === r.quiz[+d.q].answer) L.qr++;
    if (quizAns.filter(x => x !== undefined).length === r.quiz.length) { const first = !st.readings[r.id]?.done; st.readings[r.id] = { done: today(), quiz: r.quiz.filter((q, i) => quizAns[i] === q.answer).length }; if (first) L.rd++; }
    save(); drawReadQuiz(); },
  addword: d => { const r = R.r, g = r.gloss[d.k], s = r.sentences[+d.i], lemma = g[0];
    if (!W.has(lemma)) { st.custom[lemma] = { es: lemma, zh: g[1].replace(/（[^）]*(时|称|数)[^）]*）/g, '').trim() || g[1], en: g[2], pos: '', ex: s.es, ex_zh: s.zh }; indexWords(); }
    if (!st.words[lemma]) st.words[lemma] = { s: 0, due: Date.now(), n: 0 };
    save(); closeSheet(); toast(`已加入：${lemma}`); document.querySelectorAll('.w').forEach(x => { const gg = r.gloss[x.dataset.k]; if (gg && gg[0] === lemma) x.classList.add('saved'); }); },
  addcustom: () => { const es = $('#cw-es').value.trim(), zh = $('#cw-zh').value.trim(); if (!es || !zh) return toast('西语和意思都要填');
    if (W.has(es)) { toast('词库里已经有这个词'); } else { st.custom[es] = { es, zh, en: '', pos: '' }; indexWords(); toast(`已加入：${es}`); }
    if (!st.words[es]) st.words[es] = { s: 0, due: Date.now(), n: 0 }; save(); $('#cw-es').value = ''; $('#cw-zh').value = ''; },
  wsheet: d => vocabSheet(d.es),
  known: d => { st.words[d.es] = { s: 5, due: Date.now() + INTERVALS[5] * DAY, n: (st.words[d.es]?.n || 0) + 1 }; save(); closeSheet(); route(); },
  forget: d => { st.words[d.es] = { s: 0, due: Date.now(), n: 1 }; save(); closeSheet(); route(); },
  flip: () => { S.shown = true; drawCard(); },
  grade: d => { const g = +d.g, c = S.queue[S.i]; grade(c.es, g); if (g === 0) { S.again++; S.queue.splice(Math.min(S.queue.length, S.i + 4), 0, { es: c.es, rev: false }); } S.i++; S.shown = false; drawCard(); },
  again: (d, el, e) => { e.preventDefault(); study(new URLSearchParams({ mode: S.mode, ...(S.deck ? { deck: S.deck } : {}) })); },
  qopt: d => { const q = Q.qs[Q.i]; Q.ans = +d.o; record(q, Q.ans === q.answer, q.options[Q.ans] === '不认识'); drawQ(); },
  qtype: d => answerTyped(!!d.skip),
  qnext: () => { Q.i++; Q.ans = null; drawQ(); scrollTo(0, 0); },
  requiz: () => startQuiz(Q.kind, Q.id),
  lf: d => { listenTopic = d.topic; listen(); },
  yt: (d, el) => { el.parentElement.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(d.id)}?autoplay=1&cc_lang_pref=es&hl=es" title="视频" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>`; },
  heard: (d, el) => { if (st.heard[d.id]) delete st.heard[d.id]; else st.heard[d.id] = today(); save(); el.textContent = st.heard[d.id] ? '✓ 已听过' : '标记听过'; },
  talkgo: d => { const scene = SCENES.find(s => s[0] === d.s) || SCENES[0], p = talkPrompt(scene, d.s === 'lectura' ? talk.reading : null);
    st.talks.push({ d: today(), s: d.s }); save();
    if (d.to === 'copy') return copy(p);
    window.open((d.to === 'claude' ? 'https://claude.ai/new?q=' : 'https://chatgpt.com/?q=') + encodeURIComponent(p), '_blank', 'noopener'); },
  export: () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(st)], { type: 'application/json' })); a.download = `boricua-backup-${today()}.json`; a.click(); },
  import: () => $('#imp').click(),
  reset: () => { if (confirm('确定清空全部学习记录吗？这个操作无法撤销。')) { st = blank(); indexWords(); save(); toast('已清空'); route(); } },
};
document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (el && ACT[el.dataset.act]) ACT[el.dataset.act](el.dataset, el, e); });
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-act][tabindex]')) { e.preventDefault(); e.target.click(); } if (e.key === 'Escape') closeSheet(); });

/* ---------- router ---------- */
function route() {
  closeSheet(); document.body.classList.remove('focus');
  const [path, qs] = (location.hash.slice(2) || 'home').split('?'), p = path.split('/'), q = new URLSearchParams(qs || '');
  const tab = { study: 'vocab', talk: 'listen', settings: 'progress' }[p[0]] || p[0];
  document.querySelectorAll('#tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === tab));
  if (p[0] === 'read') p[1] ? reader(p[1]) : readList();
  else if (p[0] === 'vocab') p[1] ? deckView(p[1]) : vocab();
  else if (p[0] === 'study') study(q);
  else if (p[0] === 'quiz') p[1] ? startQuiz(p[1], p[2]) : quizMenu();
  else if (p[0] === 'listen') listen();
  else if (p[0] === 'talk') talk(q);
  else if (p[0] === 'progress') progress();
  else if (p[0] === 'settings') settings();
  else home();
  scrollTo(0, 0);
}
window.addEventListener('hashchange', route);
(async function init() {
  try {
    const [c, l] = await Promise.all([fetch('data/content.json').then(r => r.json()), fetch('data/listening.json').then(r => r.ok ? r.json() : null).catch(() => null)]);
    DATA = c; if (l) LISTEN = l;
  } catch (e) { view.innerHTML = '<p class="loading">内容加载失败。请检查网络后刷新页面。</p>'; return; }
  indexWords(); route();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
