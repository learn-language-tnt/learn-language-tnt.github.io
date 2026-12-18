/* Boricua 西语 v2 — listen first, write what you hear, get corrected on the spot.
   Works as a static page; with local/server.py running it gains neural speech, a local AI tutor and YouTube transcripts. */
'use strict';
const $ = s => document.querySelector(s);
const view = $('#view');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DAY = 864e5, TOK = /[\p{L}\p{M}]+/gu;
const TOPICS = { viaje: '旅行', comida: '美食', vida: '日常', musica: '音乐', naturaleza: '自然', historia: '历史', ai: 'AI 生成' };
const LEVEL = { 1: '入门', 2: '进阶', 3: '挑战' };
const INTERVALS = [0, 1, 3, 7, 16, 35, 90];
const STOPS = { es: 'el la los las un una unos unas de del al a en y o que es no se lo le me te mi tu su por con para si ya muy más pero como son está hay qué', pl: 'i w z na do to że się nie a o jest po co jak ale za od tak czy już ten ta te tu tam mi go je' };
let STOP = new Set();

/* ---------- courses: a language, its voices, its bundled content (if any) and its own learning record ---------- */
const LANGS = { // languages written with spaces between words, each with a female and a male neural voice
  es: { zh: '西班牙语', locale: 'es-US', f: 'es-PR-KarinaNeural', m: 'es-PR-VictorNeural', yg: 'spanish/la' },
  pl: { zh: '波兰语', locale: 'pl-PL', f: 'pl-PL-ZofiaNeural', m: 'pl-PL-MarekNeural', yg: 'polish' },
  en: { zh: '英语', locale: 'en-US', f: 'en-US-AriaNeural', m: 'en-US-GuyNeural', yg: 'english' },
  fr: { zh: '法语', locale: 'fr-FR', f: 'fr-FR-DeniseNeural', m: 'fr-FR-HenriNeural', yg: 'french' },
  de: { zh: '德语', locale: 'de-DE', f: 'de-DE-KatjaNeural', m: 'de-DE-ConradNeural', yg: 'german' },
  it: { zh: '意大利语', locale: 'it-IT', f: 'it-IT-ElsaNeural', m: 'it-IT-DiegoNeural', yg: 'italian' },
  pt: { zh: '葡萄牙语', locale: 'pt-BR', f: 'pt-BR-FranciscaNeural', m: 'pt-BR-AntonioNeural', yg: 'portuguese' },
  ru: { zh: '俄语', locale: 'ru-RU', f: 'ru-RU-SvetlanaNeural', m: 'ru-RU-DmitryNeural', yg: 'russian' },
  uk: { zh: '乌克兰语', locale: 'uk-UA', f: 'uk-UA-PolinaNeural', m: 'uk-UA-OstapNeural', yg: 'ukrainian' },
  cs: { zh: '捷克语', locale: 'cs-CZ', f: 'cs-CZ-VlastaNeural', m: 'cs-CZ-AntoninNeural', yg: 'czech' },
  nl: { zh: '荷兰语', locale: 'nl-NL', f: 'nl-NL-ColetteNeural', m: 'nl-NL-MaartenNeural', yg: 'dutch' },
  sv: { zh: '瑞典语', locale: 'sv-SE', f: 'sv-SE-SofieNeural', m: 'sv-SE-MattiasNeural', yg: 'swedish' },
  tr: { zh: '土耳其语', locale: 'tr-TR', f: 'tr-TR-EmelNeural', m: 'tr-TR-AhmetNeural', yg: 'turkish' },
  el: { zh: '希腊语', locale: 'el-GR', f: 'el-GR-AthinaNeural', m: 'el-GR-NestorasNeural', yg: 'greek' },
  id: { zh: '印尼语', locale: 'id-ID', f: 'id-ID-GadisNeural', m: 'id-ID-ArdiNeural', yg: '' },
  vi: { zh: '越南语', locale: 'vi-VN', f: 'vi-VN-HoaiMyNeural', m: 'vi-VN-NamMinhNeural', yg: 'vietnamese' },
  ko: { zh: '韩语', locale: 'ko-KR', f: 'ko-KR-SunHiNeural', m: 'ko-KR-InJoonNeural', yg: 'korean' },
};
const BUILTIN = {
  'spanish-example': { id: 'spanish-example', name: 'Spanish example · 西语示例', lang: 'es', dir: 'spanish-example', key: 'boricua.v2', builtin: true, variant: '波多黎各/拉美用法',
    about: '学生懂基础语法，词汇量小，母语中文，英语流利。', interests: '拉美旅行见闻、在中国旅行的西语博主、拉美历史与社会（分析型）、对人际关系和文化的思考' },
  polish: { id: 'polish', name: 'Polski · 波兰语', lang: 'pl', dir: 'polish', builtin: true, variant: '当代波兰口语',
    about: '学生是女性，母语中文，英语流利，波兰语接近零基础，要去波兰旅行。她自己说话、别人对她说话都用女性形式（pani、-łam、-łaś）。', interests: '旅行见闻和观察、波兰历史与社会、人与人相处的方式' },
};
const MKEY = 'boricua.meta';
let META = { t: 0, cur: 'spanish-example', courses: {}, rate: 1, backend: '' }, C = BUILTIN['spanish-example'];
try { Object.assign(META, JSON.parse(localStorage.getItem(MKEY) || '{}')); } catch (e) { /* corrupted storage: start fresh */ }
const courses = () => Object.assign({}, BUILTIN, META.courses);
const stKey = c => c.key || 'boricua.c.' + c.id;
let LOCAL = { ok: false, tts: false, ai: false, yt: false }, pushT;
function saveMeta() {
  META.t = Date.now();
  try { localStorage.setItem(MKEY, JSON.stringify(META)); } catch (e) { toast('保存失败：浏览器存储已满或被禁用'); }
  if (LOCAL.ok) fetch('/api/state?c=_meta', { method: 'POST', body: JSON.stringify(META) }).catch(() => {});
}

/* ---------- state (one record per course) ---------- */
const blank = () => ({ t: 0, words: {}, custom: {}, dict: {}, miss: {}, gen: {}, vids: {}, decks: {}, scenes: [], suggest: null, sims: [], notes: [], profile: '', interests: '' });
let st = blank();
const dstr = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function save() {
  st.t = Date.now(); const id = C.id, mine = st;
  try { localStorage.setItem(stKey(C), JSON.stringify(st)); } catch (e) { toast('保存失败：浏览器存储已满或被禁用'); }
  if (LOCAL.ok) { clearTimeout(pushT); pushT = setTimeout(() => fetch('/api/state?c=' + id, { method: 'POST', body: JSON.stringify(mine) }).catch(() => {}), 800); }
}

/* ---------- content ---------- */
let DATA = { decks: [], readings: [], forms: [], phrases: [] }, SUGGEST = { items: [] }, AUDIOKEYS = new Set();
const W = new Map();
const isVerb = l => C.lang === 'es' && /(ar|er|ir|ír)(se)?$/.test(l || '');
const getJ = u => fetch(u).then(r => r.ok ? r.json() : null).catch(() => null);
async function loadCourse(id) { // switch to a course: its language settings, its learning record, its bundled content
  const all = courses(), c = all[id] || BUILTIN['spanish-example'], L = LANGS[c.lang] || LANGS.es;
  C = Object.assign({ langName: L.zh, variant: '自然的当代口语', about: '学生母语中文。', interests: '' }, L, c);
  if (META.cur !== C.id) { META.cur = C.id; saveMeta(); }
  st = blank(); try { Object.assign(st, JSON.parse(localStorage.getItem(stKey(C)) || '{}')); } catch (e) { /* start fresh */ }
  if (LOCAL.ok) { const remote = await getJ('/api/state?c=' + C.id); if (remote?.t > st.t) st = Object.assign(blank(), remote); }
  const [d, s] = C.dir ? await Promise.all([getJ(`${C.dir}/content.json`), getJ(`${C.dir}/suggest.json`)]) : [null, null];
  DATA = d || { decks: [], readings: [], forms: [], phrases: [] }; SUGGEST = s || { items: [] };
  STOP = new Set((STOPS[C.lang] || '').split(' ').filter(Boolean));
  clips.clear(); indexWords(); drawTop();
}
function drawTop() {
  const sel = $('#course'); if (!sel) return;
  sel.innerHTML = Object.values(courses()).map(c => `<option value="${esc(c.id)}" ${c.id === C.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('') + '<option value="__new">＋ 新建自己的课程…</option>';
}
function indexWords() {
  W.clear();
  for (const d of [...Object.values(st.decks), ...DATA.decks]) for (const w of d.words) if (!W.has(w.es)) { w.deck = d.id; W.set(w.es, w); }
  for (const p of DATA.phrases) if (!W.has(p.es)) { p.deck = 'frases'; p.pos = 'phrase'; W.set(p.es, p); }
  for (const f of DATA.forms) if (!W.has(f.es)) { f.deck = isVerb(f.lemma) ? 'conj' : 'formas'; W.set(f.es, f); }
  for (const w of Object.values(st.custom)) if (!W.has(w.es)) { w.deck = 'mis'; W.set(w.es, w); }
}
function allDecks() {
  const by = id => [...W.values()].filter(w => w.deck === id);
  const extra = [{ id: 'mis', title_zh: '我记下的其他词', icon: '📌', words: by('mis') }, { id: 'frases', title_zh: '课文里的短语', icon: '🧩', words: by('frases') }, { id: 'conj', title_zh: '动词变位（课文里出现的形式）', icon: '🔀', words: by('conj') }, { id: 'formas', title_zh: C.lang === 'es' ? '其他词形（复数、阴阳性等）' : '课文里出现的词形变化', icon: '🔤', words: by('formas') }];
  return [...extra.filter(d => d.words.length), ...Object.values(st.decks), ...DATA.decks];
}
const texts = () => [...Object.values(st.gen), ...DATA.readings];
const vidText = v => ({ id: v.id, yt: v.id, title: v.title, title_zh: v.title, topic: 'real', type: 'story', sentences: v.segs.map(s => Object.assign(s, { es: s.text })), gloss: v.gloss || {}, phrases: v.phrases || {} });
const findText = id => st.gen[id] || DATA.readings.find(r => r.id === id) || (st.vids[id] && vidText(st.vids[id]));
const stage = es => st.words[es]?.s;
const saved = es => !!st.words[es];
const dueList = () => { const now = Date.now(); return Object.keys(st.words).filter(es => W.has(es) && st.words[es].due <= now).sort((a, b) => st.words[a].due - st.words[b].due); };
function keep(item) { // put an item (word form, phrase, lemma) into the notebook
  if (!W.has(item.es)) { st.custom[item.es] = item; item.deck = 'mis'; W.set(item.es, item); }
  if (!st.words[item.es]) st.words[item.es] = { s: 0, due: Date.now(), n: 0, at: Date.now() };
}
function grade(es, g) {
  const now = Date.now(), e = st.words[es] || { s: 0, due: now, n: 0 };
  if (g === 0) { e.s = Math.min(e.s, 1); e.due = now; } else if (g === 1) { e.s = Math.max(1, e.s); e.due = now + DAY; } else { e.s = Math.min(6, e.s + 1); e.due = now + INTERVALS[e.s] * DAY; }
  e.n = (e.n || 0) + 1; st.words[es] = e; save();
}

/* ---------- small ui helpers ---------- */
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600); }
const bare = es => es.replace(/^(el|la|los|las|un|una)\s+/i, '').replace(/\/.*$/, '').trim();
const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/ø/g, 'o').replace(/ß/g, 'ss');
const meter = (a, total) => `<div class="meter"><i style="width:${total ? a / total * 100 : 0}%"></i></div>`;
function dictLinks(es) {
  const w = encodeURIComponent(bare(es));
  return `${C.lang === 'es' ? `<a class="btn sm" target="_blank" rel="noopener" href="https://www.spanishdict.com/translate/${w}">SpanishDict ↗</a>` : `<a class="btn sm" target="_blank" rel="noopener" href="https://en.wiktionary.org/wiki/${w}">Wiktionary ↗</a>`}${C.yg ? `<a class="btn sm" target="_blank" rel="noopener" href="https://youglish.com/pronounce/${w}/${C.yg}">真人例句 YouGlish ↗</a>` : ''}`;
}
function sheet(html) { const s = $('#sheet'); s.innerHTML = `<div class="panel">${html}</div>`; s.hidden = false; }
function closeSheet() { $('#sheet').hidden = true; document.querySelectorAll('.w.on').forEach(x => x.classList.remove('on')); }
$('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet') closeSheet(); });
const glossFor = (r, s) => s?.w ? Object.assign({}, r.gloss, s.w) : r.gloss || {}; // a line's own word meanings come before the text-wide ones
function wordsHtml(text, gloss, phrases, keys) { // every word tappable; words inside a phrase are underlined, key words are bold
  const toks = [...text.matchAll(TOK)], n = toks.map(m => norm(m[0])), inP = new Array(toks.length).fill(false), ks = new Set((keys || []).map(norm));
  for (const p of Object.keys(phrases || {})) { const pt = (p.match(TOK) || []).map(norm); if (pt.length < 2) continue; for (let i = 0; i + pt.length <= n.length; i++) if (pt.every((x, j) => n[i + j] === x)) for (let j = 0; j < pt.length; j++) inP[i + j] = j + 1 < pt.length ? 'ph phj' : 'ph'; }
  let out = '', pos = 0;
  toks.forEach((m, i) => { const k = m[0].toLowerCase(), between = text.slice(pos, m.index); out += inP[i] && i && inP[i - 1] === 'ph phj' ? `<span class="phgap">${esc(between)}</span>` : esc(between);
    out += `<span class="w${saved(k) || (gloss?.[k] && saved(gloss[k][0])) ? ' saved' : ''}${inP[i] ? ' ph' : ''}${ks.has(n[i]) ? ' key' : ''}" data-act="word" data-k="${k}" tabindex="0" role="button">${m[0]}</span>`; pos = m.index + m[0].length; });
  return out + esc(text.slice(pos));
}

/* ---------- local companion: speech, AI ---------- */
async function sha1(s) { const b = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
const player = new Audio(); let speakTok = 0; const clips = new Map();
function stopAudio() { speakTok++; player.pause(); if (window.speechSynthesis) speechSynthesis.cancel(); }
function clip(text, voice) { // neural audio for this text as a playable URL (null when there is none)
  const vn = C[voice] || voice, id = `${vn}|${text}`; if (clips.has(id)) return clips.get(id);
  const p = (async () => {
    if (LOCAL.tts) { const r = await fetch(`/api/tts?voice=${encodeURIComponent(vn)}&text=${encodeURIComponent(text)}`); if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || '语音服务出错'); return URL.createObjectURL(await r.blob()); }
    if (AUDIOKEYS.size && window.crypto?.subtle) { const k = (await sha1(id)).slice(0, 16); if (AUDIOKEYS.has(k)) return `audio/${k}.mp3`; }
    return null;
  })();
  clips.set(id, p); p.catch(() => clips.delete(id)); return p;
}
const RATE = () => META.rate || 1;
let actx = null; const trims = new Map();
function trimOf(url) { // where the sound starts and ends inside a clip, so single words can follow each other without the silent padding
  if (!trims.has(url)) trims.set(url, (async () => { try { actx ||= new (window.AudioContext || window.webkitAudioContext)(); const buf = await actx.decodeAudioData(await (await fetch(url)).arrayBuffer()), d = buf.getChannelData(0); let a = 0, b = d.length - 1; while (a < b && Math.abs(d[a]) < .012) a++; while (b > a && Math.abs(d[b]) < .012) b--; return [Math.max(0, a / buf.sampleRate - .03), Math.min(buf.duration, b / buf.sampleRate + .05)]; } catch (e) { return null; } })());
  return trims.get(url);
}
const playUrl = (url, cut) => new Promise((res, rej) => {
  let t; const done = () => { clearInterval(t); res(); };
  player.onended = done; player.onerror = () => { clearInterval(t); rej(new Error('audio')); };
  player.src = url; player.playbackRate = RATE(); if (cut) { player.currentTime = cut[0]; t = setInterval(() => { if (player.paused && player.currentTime > cut[0]) return clearInterval(t); if (player.currentTime >= cut[1]) { player.pause(); done(); } }, 15); }
  player.play().catch(e => { clearInterval(t); rej(e); });
});
const browserSay = (text, rate) => new Promise(res => { if (!window.speechSynthesis) return res(); const u = new SpeechSynthesisUtterance(text); const vs = speechSynthesis.getVoices().filter(v => v.lang.toLowerCase().startsWith(C.lang)); u.voice = vs.find(v => v.lang === C.locale) || vs.find(v => /PR|US|MX|419/.test(v.lang)) || vs[0] || null; u.lang = u.voice?.lang || C.locale; u.rate = rate * 0.95; u.onend = u.onerror = res; speechSynthesis.speak(u); });
const wait = ms => new Promise(r => setTimeout(r, ms));
async function speak(text, voice = 'f', words = false) {
  stopAudio(); const tok = speakTok;
  if (words) return speakWords(text, voice, tok);
  let url = null;
  try { url = await clip(text, voice); } catch (e) { if (tok !== speakTok) return; toast('神经语音没生成出来：' + e.message.slice(0, 70)); }
  if (tok !== speakTok) return;
  if (url) { try { return await playUrl(url); } catch (e) { if (tok !== speakTok) return; if (e.name === 'NotAllowedError') return toast('点一下“播放”开始'); } }
  if (!window.speechSynthesis) return toast('这个浏览器没有语音，请在电脑上启动本地服务');
  await browserSay(text, RATE());
}
async function speakWords(text, voice, tok) { // word by word: each word spoken on its own at normal speed, with a short gap and nothing linked
  const words = text.split(/\s+/).map(w => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')).filter(Boolean);
  let urls = null, cuts = [];
  try { urls = await Promise.all(words.map(w => clip(C.lang === 'es' && w.toLowerCase() === 'y' ? 'i' : w.toLowerCase(), voice))); if (urls.every(Boolean)) cuts = await Promise.all(urls.map(trimOf)); } catch (e) { urls = null; }
  if (tok !== speakTok) return;
  const neural = urls && urls.every(Boolean);
  for (let i = 0; i < words.length; i++) {
    if (neural) await playUrl(urls[i], cuts[i]).catch(() => {}); else await browserSay(words[i], RATE());
    if (tok !== speakTok) return; await wait(60); if (tok !== speakTok) return;
  }
}
const speedBar = () => `<label class="spd small muted"><span>语速</span><input type="range" id="spd" min="0.5" max="1.3" step="0.05" value="${RATE()}"><b id="spdv">${RATE().toFixed(2)}×</b></label>`;
const backend = () => LOCAL.backends?.[META.backend] ? META.backend : Object.keys(LOCAL.backends || {}).find(k => LOCAL.backends[k]) || 'claude';
const voiceNote = () => LOCAL.tts || AUDIOKEYS.size ? '' : '<p class="small muted">现在用的是浏览器自带语音。在电脑上启动本地服务后会换成更自然的神经语音。</p>';
async function ai(system, prompt, asJson = true) {
  const r = await fetch('/api/ai', { method: 'POST', body: JSON.stringify({ system, prompt, backend: backend() }) }).then(r => r.json());
  if (r.error) throw new Error(r.error);
  if (!asJson) return r.text.trim();
  const m = r.text.match(/\{[\s\S]*\}/); if (!m) throw new Error('AI 返回的不是 JSON');
  try { return JSON.parse(m[0]); } catch (e) { throw new Error('AI 返回的 JSON 不完整（可能内容太长被截断）'); }
}
const tutor = () => `你是一位教中国学生${C.langName}（${C.variant}）的老师。${C.about}回答简短、具体、口语化，用简体中文解释。`;
const learner = () => `【对这位学生的已有观察】${st.profile || '（还没有）'}\n【学生的情况和感兴趣的话题】${st.interests || C.interests || C.about}`;
async function updateProfile(event) {
  if (!LOCAL.ai) return;
  st.notes.push(`${dstr()} ${event}`); st.notes = st.notes.slice(-25); save();
  try { st.profile = await ai(tutor(), `${learner()}\n【最近的学习记录】\n${st.notes.join('\n')}\n\n请更新对这位学生的观察，不超过 150 字：他哪类词、哪类听音、哪类语法总出错，哪些已经稳了，下一步内容该怎么调（难度、句长、话题）。只输出观察本身。`, false); save(); } catch (e) { /* tracking is best effort */ }
}

/* ---------- diff: what you wrote vs what was said ---------- */
function diff(target, typed) {
  const a = target.match(TOK) || [], b = typed.match(TOK) || [], na = a.map(norm), nb = b.map(norm);
  const L = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) L[i][j] = na[i] === nb[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = []; let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && na[i] === nb[j]) { out.push({ t: a[i], ok: true, accent: a[i].toLowerCase() !== b[j].toLowerCase() }); i++; j++; }
    else if (j < b.length && (i === a.length || L[i][j + 1] >= L[i + 1][j])) { out.push({ extra: b[j] }); j++; }
    else { out.push({ t: a[i], ok: false }); i++; }
  }
  const ok = out.filter(x => x.ok).length;
  return { out, ok, total: a.length, missed: out.filter(x => x.t && !x.ok).map(x => x.t.toLowerCase()), frac: a.length ? ok / a.length : 1 };
}
const diffHtml = d => d.out.map(x => x.extra ? `<span class="dx">${esc(x.extra)}</span>` : `<span class="${x.ok ? (x.accent ? 'da' : 'dk') : 'dm'}">${esc(x.t)}</span>`).join(' ');

/* ---------- home: texts to dictate ---------- */
let filt = { topic: '', level: 0 };
function home() {
  const list = texts().filter(r => (!filt.topic || r.topic === filt.topic) && (!filt.level || r.level === filt.level));
  const topics = [...new Set(texts().map(r => r.topic))], nm = Object.keys(st.miss).length;
  view.innerHTML = `<div class="head"><h1>听写</h1><span class="pill ${LOCAL.ok ? 'good' : 'plain'}">${LOCAL.ok ? `本地已连接${LOCAL.ai ? ' · AI' : ''}` : '纯网页模式'}</span><a class="back" href="#/settings" aria-label="设置">⚙</a></div>
  <p class="small muted" style="margin-bottom:12px">先听，不看字。听到什么写什么，写完马上对答案，没听出来的词一键记下。</p>
  ${BOOT && BOOT.cid === C.id ? `<div class="card small" style="margin-bottom:12px">${BOOT.running ? '<span class="pill warn">进行中</span> ' : ''}${esc(BOOT.msg)}</div>` : ''}
  ${nm ? `<a class="card" href="#/retry" style="margin-bottom:12px"><b>重听上次没听出来的 ${nm} 句</b><br><span class="small muted">同一句话，看看现在能听出多少。</span></a>` : ''}
  ${LOCAL.ai ? `<div class="card stack" style="margin-bottom:12px"><b>告诉 AI 你想听什么</b><textarea id="gen-topic" rows="2" placeholder="像提要求一样写：话题、角度、风格都可以。例如：一个外国人第一次坐成都地铁的观察，口语一点"></textarea><div class="row wrap"><select id="gen-n" style="width:auto" aria-label="篇数"><option value="1">1 篇</option><option value="3">3 篇</option><option value="5">5 篇</option></select><select id="gen-level" style="width:auto" aria-label="难度"><option value="1">入门</option><option value="2" selected>进阶</option><option value="3">挑战</option></select><button class="btn primary grow" data-act="gen">生成并开始听写</button></div><p class="small muted" id="gen-msg">会参考你最近没听出来的词和 AI 对你的观察。</p></div>` : ''}
  <div class="chips">${[['', '全部'], ...topics.map(t => [t, TOPICS[t] || t])].map(([k, v]) => `<button class="chip" data-act="filt" data-topic="${k}" aria-pressed="${filt.topic === k}">${v}</button>`).join('')}</div>
  <div class="chips" style="margin-top:6px">${[[0, '所有难度'], [1, LEVEL[1]], [2, LEVEL[2]], [3, LEVEL[3]]].map(([k, v]) => `<button class="chip" data-act="filt" data-level="${k}" aria-pressed="${filt.level === k}">${v}</button>`).join('')}</div>
  ${texts().length ? '' : `<div class="card small muted" style="margin-top:14px">这门课程还没有听写材料。${LOCAL.ai ? '在上面告诉 AI 你想听什么。' : '在电脑上启动本地服务后，可以让本机 AI 按你的要求来写（见设置）。'}</div>`}
  <div class="stack" style="margin-top:14px">${list.map(r => { const d = st.dict[r.id]; return `<a class="card" href="#/d/${r.id}">
    <div class="row"><h3 class="grow">${d?.done ? '✓ ' : ''}${esc(r.title_zh)}</h3>${d?.done ? `<span class="pill good">一遍听对 ${d.first.filter(x => x >= .85).length}/${r.sentences.length} 句</span>` : d ? '<span class="pill warn">听到一半</span>' : ''}</div>
    <p class="small muted" style="margin:4px 0 8px">${esc(r.intro_zh || '')}</p>
    <span class="pill">${TOPICS[r.topic] || r.topic}</span> <span class="pill plain">${LEVEL[r.level] || ''}</span> <span class="pill plain">${r.type === 'dialogue' ? '对话' : '短文'} · ${r.sentences.length} 句</span></a>`; }).join('')}</div>`;
}
async function makeText(topic, level) { // one dictation text written by the local AI for this learner
  const S0 = st, weak = [...new Set(Object.values(st.miss).flatMap(m => m.w || []))].slice(-15);
  const j = await ai(tutor(), `${learner()}\n\n请用自然的${C.langName}（${C.variant}）写一篇给这位学生做听写的短文。话题或要求：${topic}。难度：${LEVEL[level]}（1=最常用的词、短句、最基本的时态；2=一般叙述，句子稍长；3=复杂句和更丰富的词汇）。要有真实细节和作者自己的观察与思考，不要空洞。10-12 句，每句不超过 ${[0, 12, 18, 24][level]} 个词。${weak.length ? `尽量自然地用上这些他最近没听出来的词：${weak.join('、')}。` : ''}
只输出 JSON：{"title":"${C.langName}标题","title_zh":"中文标题","intro_zh":"一句中文引子","sentences":[{"t":"${C.langName}原句","zh":"自然的中文翻译","note":"1-2 句中文讲解：最难的词、词形变化（哪个原形的什么形式）、习语"}],"phrases":{"文中原样出现的多词短语（小写）":"中文意思"},"gloss":{"文中每一个出现的词形（小写）":["原形","在此处的中文意思（注明时态、人称或格）","english"]}}
gloss 必须覆盖所有句子里出现的每一个词形。`);
  if (!Array.isArray(j.sentences) || j.sentences.length < 4) throw new Error('AI 返回的内容不完整');
  j.gloss ||= {}; j.phrases ||= {};
  for (const s of j.sentences) { s.es = s.es || s.t || ''; delete s.t; for (const t of s.es.match(TOK) || []) if (!j.gloss[t.toLowerCase()]) j.gloss[t.toLowerCase()] = [t.toLowerCase(), '（这个词 AI 没给释义）', '']; }
  if (st !== S0) throw new Error('课程已经切换，这篇没有保存');
  Object.assign(j, { id: 'ai-' + Date.now(), topic: 'ai', level, type: 'story' });
  st.gen[j.id] = j; save(); return j;
}
async function generate() {
  const topic = $('#gen-topic').value.trim() || st.interests || C.interests || '一段旅行见闻和思考', level = +$('#gen-level').value, n = +$('#gen-n').value || 1, msg = $('#gen-msg');
  try {
    let first;
    for (let i = 0; i < n; i++) { if (msg.isConnected) msg.textContent = `AI 正在写${n > 1 ? `第 ${i + 1}/${n} 篇` : ''}，每篇大约半分钟到一分钟…`; const j = await makeText(n > 1 ? `${topic}（这是 ${n} 篇里的第 ${i + 1} 篇，每篇角度不同）` : topic, level); first ||= j; }
    if (msg.isConnected) location.hash = '#/d/' + first.id; else toast('新的听写材料写好了');
  } catch (e) { if (msg.isConnected) msg.textContent = '生成失败：' + e.message; else toast('生成失败：' + e.message); }
}
async function makeScenes(want) { // practice situations described in the learner's own words
  const S0 = st, j = await ai(tutor(), `${learner()}\n学生想做${C.langName}的情景对话练习。他的要求：${want}\n请设计 3-5 个场景。每个场景里你之后要扮演对方，所以 persona 要写清：对方是谁、在哪里、想做什么、性格、会主动问什么，以及这个场景里可能出现的一个小麻烦。只输出 JSON：{"scenes":[{"title":"中文场景名（8 字以内）","desc":"一句中文说明","voice":"f 或 m（对方的性别）","persona":"用中文写的人设，2-3 句"}]}`);
  if (!Array.isArray(j.scenes) || !j.scenes.length) throw new Error('AI 没有给出场景');
  if (st !== S0) throw new Error('课程已经切换，没有保存');
  j.scenes.slice(0, 6).forEach((s, i) => st.scenes.unshift([`u${Date.now()}${i}`, String(s.title || '场景'), String(s.desc || ''), s.voice === 'm' ? 'm' : 'f', String(s.persona || s.desc || '')]));
  save(); return j.scenes.length;
}
async function makeDeck(want) { // a word bank group made to order: words, inflected forms and chunks all count as items
  const S0 = st, j = await ai(tutor(), `${learner()}\n学生想要一组${C.langName}词库来复习。他的要求：${want}\n给 30 个条目。条目可以是单词、常用的变形（变位、变格后的形式）或整块的短语，三种都要有，优先真实交流里最常用的。只输出 JSON：{"title_zh":"这组词的中文名（10 字以内）","words":[{"t":"${C.langName}条目","zh":"中文意思","en":"english","lemma":"如果是变形，写原形；否则留空","ex":"一个自然的短例句，原样用到这个条目","ex_zh":"例句的中文"}]}`);
  const words = (j.words || []).map(w => ({ es: String(w.t || w.es || '').trim(), zh: String(w.zh || ''), en: String(w.en || ''), lemma: w.lemma || undefined, pos: String(w.t || '').includes(' ') ? 'phrase' : '', ex: String(w.ex || ''), ex_zh: String(w.ex_zh || '') })).filter(w => w.es && w.zh && !W.has(w.es));
  if (!words.length) throw new Error('AI 没有给出新的词');
  if (st !== S0) throw new Error('课程已经切换，没有保存');
  const id = 'u' + Date.now(); st.decks[id] = { id, title_zh: String(j.title_zh || want).slice(0, 20), icon: '✍️', words }; indexWords(); save(); return st.decks[id];
}
async function findVideos(want) { // turn a wish into YouTube searches, then let the AI pick; the result stays in this course's record until refreshed
  const S0 = st, say = t => { const m = $('#yt-find-msg'); if (m) m.textContent = t; };
  say('AI 正在想搜索词…');
  const q = await ai(tutor(), `${learner()}\n学生想找${C.langName}的 YouTube 视频练听力。他的要求：${want}\n给出 5 个用${C.langName}写的 YouTube 搜索词，角度各不相同，目标是母语者自己在说话的视频（见闻、随笔、讲解、访谈）。除非他明确要求，不要语言教学类视频。只输出 JSON：{"queries":["…"]}`);
  const qs = (q.queries || []).filter(x => typeof x === 'string').slice(0, 6); if (!qs.length) throw new Error('AI 没有给出搜索词');
  say(`正在 YouTube 搜索：${qs.join(' / ')}`);
  const lists = await Promise.all(qs.map(x => fetch('/api/ytsearch?n=8&q=' + encodeURIComponent(x)).then(r => r.json()).catch(e => ({ error: e.message }))));
  const seen = new Set(), cand = [];
  for (const l of lists) for (const v of l.items || []) if (!seen.has(v.id) && (!v.duration || (v.duration >= 150 && v.duration <= 3600))) { seen.add(v.id); cand.push(v); }
  if (!cand.length) throw new Error(lists.find(l => l.error)?.error || '没有搜到视频');
  say(`搜到 ${cand.length} 个，AI 正在按你的要求挑…`);
  const pick = await ai(tutor(), `学生的要求：${want}\n候选视频（编号. 标题 | 频道 | 分钟）：\n${cand.map((v, i) => `${i}. ${v.title} | ${v.channel || ''} | ${v.duration ? Math.round(v.duration / 60) : '?'}`).join('\n')}\n\n挑出最符合要求的，最多 12 个。优先用${C.langName}讲的、有人在认真说话的；去掉明显不相关、纯音乐、短视频合集，以及他没要求的语言教学视频。只凭标题和频道判断，拿不准就不要选。只输出 JSON：{"items":[{"n":编号,"why_zh":"一句话：为什么可能适合他"}],"note_zh":"一句话说明这批的取向"}`);
  const items = (pick.items || []).map(p => ({ v: cand[+p.n], why: p.why_zh })).filter(x => x.v).map(x => ({ yt: x.v.id, title: x.v.title, channel: x.v.channel || '', minutes: x.v.duration ? Math.round(x.v.duration / 60) : 0, why_zh: String(x.why || '') }));
  if (!items.length) throw new Error('AI 觉得搜到的都不合适，换个说法再试');
  if (st !== S0) throw new Error('课程已经切换，没有保存');
  st.suggest = { prompt: want, at: dstr(), note: String(pick.note_zh || ''), items }; save();
}
/* a new course starts empty: the AI lays out a first set from what the learner said about themselves */
let BOOT = null;
async function bootstrap() {
  const cid = C.id, step = m => { BOOT = { cid, msg: m, running: true }; if (C.id === cid && (location.hash === '#/home' || !location.hash)) home(); };
  try {
    step('AI 正在规划起步内容…');
    const plan = await ai(tutor(), `${learner()}\n学生刚建了一门${C.langName}课程，里面还是空的。根据他的情况规划起步内容。只输出 JSON：{"texts":[{"topic":"一篇听写短文的话题和角度","level":1}],"scenes":"一句话：他最需要练的几类对话情景","deck":"一句话：第一组词该覆盖什么"}。texts 给 3 篇，level 是 1、2 或 3。`);
    const texts = (plan.texts || []).slice(0, 3);
    for (let i = 0; i < texts.length; i++) { if (C.id !== cid) return; step(`AI 正在写听写材料 ${i + 1}/${texts.length}…`); await makeText(String(texts[i].topic), [1, 2, 3].includes(+texts[i].level) ? +texts[i].level : 1); }
    if (C.id !== cid) return; step('AI 正在设计实战场景…'); await makeScenes(String(plan.scenes || C.about));
    if (C.id !== cid) return; step('AI 正在准备第一组词…'); await makeDeck(String(plan.deck || C.about));
    BOOT = { cid, msg: '起步内容备好了：几篇听写、几个实战场景和一组词。之后在每个页面顶部继续提要求。', running: false };
  } catch (e) { BOOT = { cid, msg: '起步内容没有全部备好：' + e.message, running: false }; }
  if (C.id === cid && (location.hash === '#/home' || !location.hash)) home();
}
function newCourse() {
  view.innerHTML = `<div class="head"><a class="back" href="#/home" aria-label="返回">‹</a><h1>新建课程</h1></div>
  <p class="small muted" style="margin-bottom:12px">一门课程是一种语言加上你自己的学习内容和记录。新课程一开始是空的，内容由你在各个页面向本机 AI 提要求来生成。</p>
  <div class="card stack">
    <label class="small muted" for="nc-name">课程名</label><input type="text" id="nc-name" placeholder="例如：去克拉科夫前的波兰语" autocomplete="off">
    <label class="small muted" for="nc-lang">学什么语言</label><select id="nc-lang">${Object.entries(LANGS).map(([k, l]) => `<option value="${k}">${l.zh}</option>`).join('')}</select>
    <label class="small muted" for="nc-var">口音或风格（可不填）</label><input type="text" id="nc-var" placeholder="例如：巴西口语；柏林年轻人的说法" autocomplete="off">
    <label class="small muted" for="nc-goal">你的情况和想学的内容</label><textarea id="nc-goal" rows="4" placeholder="像对老师说话一样写：现在的水平、为什么学、对什么话题感兴趣、想听懂什么场合。AI 之后出的所有内容都会参考这段话。"></textarea>
    <div class="row wrap">${LOCAL.ai ? '<button class="btn primary grow" data-act="ncreate" data-boot="1">创建，并让 AI 先搭一套起步内容</button>' : ''}<button class="btn ${LOCAL.ai ? '' : 'primary grow'}" data-act="ncreate">只创建</button></div>
    ${LOCAL.ai ? '' : '<p class="small muted">现在没有连上本机 AI，新课程建好后是空的。在电脑上启动本地服务后才能生成内容（见设置）。</p>'}
  </div>`;
}

/* ---------- dictation ---------- */
let D = null;
const voiceOf = (r, i) => { if (r.type !== 'dialogue') return 'f'; const sp = [...new Set(r.sentences.map(s => s.sp))]; return sp.indexOf(r.sentences[i].sp) % 2 ? 'm' : 'f'; };
function startDict(id, q) {
  const r = findText(id); if (!r) return home();
  const prev = st.dict[id], from = q.get('i') !== null ? +q.get('i') : prev && !prev.done ? prev.first.length : 0;
  D = { r, queue: r.sentences.map((_, i) => ({ id, i })).slice(from), k: 0, res: null, kept: 0, retry: false };
  if (!prev) st.dict[id] = { first: [], done: null }; else if (prev.done) prev.again = true;
  document.body.classList.add('focus'); drawDict(true);
}
function startRetry() {
  const queue = Object.keys(st.miss).map(k => { const [id, i] = k.split('#'); return { id, i: +i }; }).filter(x => findText(x.id)?.sentences[x.i]);
  if (!queue.length) return home();
  D = { r: null, queue, k: 0, res: null, kept: 0, retry: true, won: 0 };
  document.body.classList.add('focus'); drawDict(true);
}
const cur = () => { const q = D.queue[D.k], r = findText(q.id); return { q, r, s: r.sentences[q.i], key: `${q.id}#${q.i}` }; };
function playCur(words) { const { r, s, q } = cur(); if (r.yt) return ytSegment(s); speak(s.es, voiceOf(r, q.i), words); }
function drawDict(auto) {
  if (D.k >= D.queue.length) return endDict();
  const { r, s, key } = cur(), old = st.miss[key];
  view.innerHTML = `<div class="head"><a class="back" href="${r.yt ? '#/real/' + r.id : '#/home'}" aria-label="退出">✕</a><div class="grow">${meter(D.k, D.queue.length)}</div><span class="small muted">${D.k + 1}/${D.queue.length}</span></div>
  <p class="small muted">${esc(r.title_zh || r.title)}${old ? ` · 上次听出 ${Math.round(old.best * 100)}%` : ''}</p>
  ${r.yt ? '<div class="yt" id="ytbox" style="margin:8px 0"></div>' : ''}
  <div class="row" style="margin:12px 0"><button class="btn primary grow" data-act="play">▶ 播放</button>${r.yt ? '' : '<button class="btn" data-act="play" data-words="1">逐词</button>'}</div>${speedBar()}${r.yt ? '' : voiceNote()}
  <div id="dbody"></div>`;
  if (r.yt) ytMount(r.yt, s.t);
  drawDictBody(); if (auto && !r.yt) playCur();
  const nq = D.queue[D.k + 1], nr = nq && findText(nq.id); if (LOCAL.tts && nr && !nr.yt) clip(nr.sentences[nq.i].es, voiceOf(nr, nq.i)).catch(() => {}); // have the next sentence ready
}
function drawDictBody() {
  const { r, s } = cur(), box = $('#dbody'), res = D.res;
  if (!res) {
    box.innerHTML = `<textarea id="dtext" rows="3" placeholder="听到什么写什么。听不出来的词可以空着，重音符号不用打。" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false"></textarea>
    <button class="btn primary block" style="margin-top:10px" data-act="dcheck">对答案</button>`;
    const ta = $('#dtext'); ta.focus(); ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); checkDict(); } });
    return;
  }
  box.innerHTML = `${resultHtml(r, s, res)}
  <div class="row wrap" style="margin-top:12px">${LOCAL.ai ? `<button class="btn" data-act="dexplain">${s.zh ? 'AI 说说我错在哪' : 'AI 解释这句'}</button>` : ''}<button class="btn" data-act="dredo">再写一次</button><button class="btn primary grow" data-act="dnext">${D.k + 1 === D.queue.length ? '完成' : '下一句'}</button></div>`;
  if (!s.zh && LOCAL.ai) explainLine();
}
let KC = null; // the sentence whose words are on screen: word taps and "keep" chips refer to it
function resultHtml(r, s, res) { // what you wrote against what was said, then the text, then words worth keeping
  KC = { r, s };
  const g = glossFor(r, s), low = s.es.toLowerCase();
  const sugg = [...new Set(res.missed)].filter(k => !STOP.has(k) && k.length > 2);
  const phr = Object.entries(r.phrases || {}).filter(([p]) => low.includes(p.toLowerCase()));
  const chips = [...sugg.map(k => ({ k, label: k, sub: g[k]?.[1] || '', on: true })), ...phr.map(([p, zh]) => ({ k: 'p:' + p, label: p, sub: zh, on: sugg.some(k => (p.toLowerCase().match(TOK) || []).includes(k)) }))].filter(c => !saved(c.k.replace(/^p:/, '')));
  return `<div class="card"><div class="row"><b class="grow">${res.frac === 1 ? '全对' : res.frac >= .85 ? '基本听出来了' : res.frac >= .5 ? '听出了一部分' : '这句有点难'}</b><span class="pill ${res.frac >= .85 ? 'good' : res.frac >= .5 ? 'warn' : 'bad'}">${res.ok}/${res.total} 词</span></div>
    ${res.was !== undefined && res.frac > res.was ? `<p class="fb ok">上次这句听出 ${Math.round(res.was * 100)}%，这次 ${Math.round(res.frac * 100)}%。</p>` : ''}
    <p class="difline es">${diffHtml(res)}</p><p class="small muted"><span class="dk">绿</span> 听对 · <span class="da">黄</span> 只差重音 · <span class="dm">红</span> 没听出 · <span class="dx">划线</span> 多写的</p></div>
  <div class="sent" style="border:0">${s.sp ? `<div class="sp">${esc(s.sp)}</div>` : ''}<div class="txt">${wordsHtml(s.es, g, Object.fromEntries(phr), s.key)}</div>${s.zh ? `<div class="zh">${esc(s.zh)}</div>` : ''}${s.note ? `<div class="note">${esc(s.note)}</div>` : ''}<div id="aiexp"></div></div>
  ${chips.length ? `<div class="card stack"><b>记下来</b><div class="row wrap">${chips.map(c => `<button class="chip keepc" data-act="tog" data-k="${esc(c.k)}" aria-pressed="${c.on}"><span class="es">${esc(c.label)}</span>${c.sub ? ` <span class="small">${esc(c.sub.slice(0, 16))}</span>` : ''}</button>`).join('')}</div><button class="btn" data-act="keepsel">记下选中的词</button></div>` : ''}`;
}
function checkDict() {
  const { s, q, key } = cur(), typed = $('#dtext').value, res = diff(s.es, typed);
  res.typed = typed; const old = st.miss[key]; if (old) res.was = old.best;
  const d = st.dict[q.id] ||= { first: [], done: null };
  if (!D.retry && !d.again && d.first[q.i] == null) d.first[q.i] = res.frac;
  if (res.frac >= .85) { if (old) { delete st.miss[key]; if (D.retry) D.won++; } }
  else st.miss[key] = { best: Math.max(old?.best || 0, res.frac), w: res.missed.filter(k => !STOP.has(k)) };
  D.res = res; save(); drawDictBody();
}
function itemFor(r, k, s) { // the notebook keeps the form you actually heard, with its lemma
  if (k.startsWith('p:')) { const p = k.slice(2); return W.get(p) || { es: p, zh: r.phrases?.[p] || s.ph?.[p] || '', pos: 'phrase', ex: s.es, ex_zh: s.zh || '' }; }
  const g = glossFor(r, s)[k]; if (!g) return W.get(k) || { es: k, zh: '', ex: s.es, ex_zh: s.zh || '' };
  if (W.has(g[0]) && bare(g[0]).toLowerCase() === k) return W.get(g[0]);
  return W.get(k) || { es: k, zh: g[1], en: g[2], lemma: g[0], ex: s.es, ex_zh: s.zh || '' };
}
async function explainLine() { // AI: gloss a caption line that has no authored translation, or explain the learner's mistake
  const { r, s, q } = cur(), box = $('#aiexp'), res = D.res; if (!box) return;
  box.innerHTML = '<p class="small muted">AI 正在看…</p>';
  try {
    if (!s.zh) {
      const j = await ai(tutor(), `这是一段${C.langName}视频自动字幕里的一句（可能有识别错误，没有标点）："${s.es}"\n学生听写的是："${res.typed}"\n只输出 JSON：{"zh":"这句的中文意思","note":"1-2 句：学生没听出来的地方为什么难（连读、吞音、生词）","w":{"句中每个词形（小写）":["原形","此处中文意思（动词注明时态人称）"]},"phrases":{"句中的多词短语":"意思"}}`);
      const v = st.vids[r.id]; v.gloss ||= {}; v.phrases ||= {};
      for (const [k, g] of Object.entries(j.w || {})) v.gloss[k.toLowerCase()] = [g[0], g[1], ''];
      Object.assign(v.phrases, j.phrases || {}); v.segs[q.i].zh = j.zh; v.segs[q.i].note = j.note; save();
      if (D && cur().key === `${r.id}#${q.i}`) drawDictBody();
      return;
    }
    const txt = await ai(tutor(), `${learner()}\n原句：${s.es}\n学生听写：${res.typed || '（空）'}\n没听出来的词：${res.missed.join('、') || '无'}\n用 2-3 句中文告诉他：这次主要是听音问题（连读、弱读、吞音）、生词问题还是词形变化没认出来，并给一个下次能用上的具体提示。不要重复翻译整句。`, false);
    box.innerHTML = `<div class="note" style="border-color:var(--hot)">${esc(txt)}</div>`;
    st.notes.push(`${dstr()} 听写「${s.es}」写成「${res.typed}」：${txt.slice(0, 80)}`); st.notes = st.notes.slice(-25); save();
  } catch (e) { box.innerHTML = `<p class="small" style="color:var(--bad)">AI 没连上：${esc(e.message)}</p>`; }
}
function endDict() {
  document.body.classList.remove('focus'); stopAudio();
  if (D.retry) {
    view.innerHTML = `<div class="head"><a class="back" href="#/home" aria-label="返回">‹</a><h1>重听完成</h1></div><div class="card stack"><div class="scorebig">${D.won}<span class="muted" style="font-size:24px">/${D.queue.length}</span></div><p>${D.won ? `这 ${D.won} 句上次没听出来，现在听出来了。` : '这几句还是难，过两天再来。'}${D.kept ? ` 记下了 ${D.kept} 个词。` : ''}</p><a class="btn primary" href="#/home">回到列表</a></div>`;
    return updateProfile(`重听错句 ${D.queue.length} 句，其中 ${D.won} 句现在听出来了`);
  }
  const r = D.r, d = st.dict[r.id], first = (d.first || []).filter(x => x != null), good = first.filter(x => x >= .85).length;
  const wasDone = d.done; d.done = dstr(); delete d.again; save();
  const hard = r.sentences.map((s, i) => ({ s, f: d.first[i] })).filter(x => x.f != null && x.f < .85);
  const missedWords = Object.entries(st.miss).filter(([k]) => k.startsWith(r.id + '#')).flatMap(([, m]) => m.w || []).slice(0, 20);
  const next = texts().find(t => !st.dict[t.id]?.done);
  view.innerHTML = `<div class="head"><a class="back" href="${r.yt ? '#/real' : '#/home'}" aria-label="返回">‹</a><h1>${esc(r.title_zh || r.title)}</h1></div>
  <div class="card stack"><div class="scorebig">${good}<span class="muted" style="font-size:24px">/${first.length} 句</span></div><p>第一遍就听出来的句子。${D.kept ? `这次记下了 ${D.kept} 个词。` : ''}</p>
  <div class="row wrap">${r.yt ? `<a class="btn" href="#/real/${r.id}">回到视频</a>` : `<a class="btn" href="#/read/${r.id}">看原文</a>`}${LOCAL.ai && !r.yt ? `<a class="btn" href="#/sim/t/${r.id}">就这个话题实战</a>` : ''}${next && !r.yt ? `<a class="btn primary" href="#/d/${next.id}">下一篇</a>` : ''}</div></div>
  ${hard.length ? `<h2>这几句没听出来，已经放进“重听”</h2>${hard.map(x => `<div class="sent"><div class="txt" style="font-size:17px">${esc(x.s.es)}</div><div class="zh">${esc(x.s.zh || '')}</div></div>`).join('')}` : ''}
  <div id="prof"></div>`;
  if (!wasDone) updateProfile(`听写《${r.title_zh || r.title}》(难度${r.level || '?'}) ${first.length} 句，一遍听对 ${good} 句；没听出的词：${missedWords.join('、') || '无'}`).then(() => { const p = $('#prof'); if (p && st.profile) p.innerHTML = `<h2>AI 对你的观察</h2><div class="card small">${esc(st.profile)}</div>`; });
}

/* ---------- reader (after listening) ---------- */
let R = null;
function reader(id) {
  const r = findText(id); if (!r) return home();
  R = { r };
  view.innerHTML = `<div class="head"><a class="back" href="#/home" aria-label="返回">‹</a><div class="grow"><h1 class="es">${esc(r.title)}</h1><p class="small muted">${esc(r.title_zh || '')}</p></div></div>
  <p class="small muted">点任何一个词看意思并记下；点 ▶ 再听这句。</p>
  ${r.sentences.map((s, i) => `<div class="sent" data-i="${i}">${s.sp ? `<div class="sp">${esc(s.sp)}</div>` : ''}<div class="txt">${wordsHtml(s.es, r.gloss, r.phrases)}</div><div class="zh">${esc(s.zh || '')}</div>${s.note ? `<div class="note">${esc(s.note)}</div>` : ''}<div class="tools"><button class="btn sm ghost" data-act="rplay" data-i="${i}">▶ 听这句</button></div></div>`).join('')}`;
}
function wordSheet(k, el) {
  const holder = el.closest('[data-i]');
  const ctx = holder && R ? { r: R.r, s: R.r.sentences[+holder.dataset.i] } : KC; if (!ctx) return;
  const { r, s } = ctx, g = glossFor(r, s)[k], low = s.es.toLowerCase();
  el.classList.add('on');
  const item = itemFor(r, k, s), phr = Object.entries(Object.assign({}, r.phrases, s.ph)).filter(([p]) => low.includes(p.toLowerCase()) && (p.toLowerCase().match(TOK) || []).includes(k));
  const phrHtml = phr.map(([p, m]) => `<div class="phbox"><div class="row"><span class="grow"><span class="pill">在短语里</span> <b class="es" style="font-size:19px">${esc(p)}</b></span><button class="btn sm" data-act="keep1" data-k="p:${esc(p)}" ${saved(p) ? 'disabled' : ''}>${saved(p) ? '已记下' : '记下短语'}</button></div><div class="mean" style="margin-top:4px">${esc(m)}</div></div>`).join('');
  sheet(`<div class="row"><div class="grow"><div class="lemma">${esc(k)}</div>${g && bare(g[0]).toLowerCase() !== k ? `<div class="muted">原形：<span class="es">${esc(g[0])}</span></div>` : ''}</div><button class="btn sm ghost" data-act="close">关闭</button></div>
  ${phrHtml}${phr.length ? `<div class="small muted" style="margin-top:10px">单看 ${esc(k)} 这个词：</div>` : ''}
  ${g ? `<div class="${phr.length ? '' : 'mean'}">${esc(g[1])}</div><div class="muted">${esc(g[2] || '')}</div>` : `<div class="muted" style="margin-top:8px">${LOCAL.ai ? '这个词的解释还没准备好。' : '这句还没有释义，可以用下面的词典。'}</div>`}
  <div class="row wrap" style="margin-top:12px"><button class="btn primary" data-act="keep1" data-k="${esc(k)}" ${saved(item.es) ? 'disabled' : ''}>${saved(item.es) ? '已记下' : `记下「${esc(item.es)}」`}</button>${g && item.es !== g[0] && isVerb(g[0]) && W.has(g[0]) ? `<button class="btn" data-act="keeplemma" data-es="${esc(g[0])}" ${saved(g[0]) ? 'disabled' : ''}>也记原形 ${esc(g[0])}</button>` : ''}</div>
  <div class="row wrap" style="margin-top:14px">${dictLinks(g ? g[0] : k)}</div>`);
  sheet.ctx = ctx;
}

/* ---------- simulation ---------- */
const GENERIC_SCENES = [
  ['g-taxi', '打车进城', '刚到，司机很健谈。', 'm', '你是当地的出租车司机，在机场接到这位学生，送他去市中心。你爱聊天：问他从哪来、来做什么，推荐值得去的地方，顺便抱怨一下堵车。'],
  ['g-hotel', '入住和房间问题', '办入住，然后发现房间有问题。', 'f', '你是一家小旅馆的老板娘。先给这位学生办入住、介绍房子的规矩；之后他会发现房间里有东西坏了，你们要一起想办法解决。'],
  ['g-food', '餐馆点菜', '服务员会追问细节。', 'm', '你是当地一家家常菜馆的服务员。介绍菜单，追问细节（喝什么、要不要辣、堂食还是打包），推荐招牌菜，最后结账。'],
  ['g-way', '问路', '在老城里迷路了。', 'm', '你是一位在广场上散步的当地老人。这位学生向你问路；你用当地人的方式指路，还会顺口讲一点这个地方的故事。'],
  ['g-shop', '小店买东西', '买水和零食，问价钱。', 'f', '你是街角小店的店员。学生来买东西；你报价、问还要不要别的、和他闲聊两句。'],
  ['g-pharmacy', '药店', '感冒了，嗓子疼。', 'f', '你是药剂师。学生描述症状；你追问（多久了、有没有过敏），推荐买什么并说明怎么吃。'],
  ['g-chat', '和当地人聊天', '对方好奇你怎么看这里。', 'f', '你是一位爱思考的当地人，在咖啡馆里和这位学生聊起来。问他从哪来、觉得这里怎么样，也说说你对自己国家和对中国的看法，请他讲讲中国是什么样。'],
];
const scenes = () => [...st.scenes, ...(C.id === 'spanish-example' ? SCENES : GENERIC_SCENES)];
const SCENES = [
  ['uber', '机场打车', '刚落地，司机很健谈。', 'm', 'Eres Luis, chofer de Uber en San Juan. Recoges al estudiante en el aeropuerto SJU y lo llevas a Condado. Te gusta conversar: preguntas de dónde viene, recomiendas sitios, te quejas del tapón.'],
  ['hotel', '入住和房间问题', '办入住，然后发现空调坏了。', 'f', 'Eres Marisol, dueña de una casa de huéspedes en Ocean Park. Registras al estudiante, explicas la casa y luego hay un problema con el aire acondicionado que tienen que resolver.'],
  ['restaurante', '餐厅点菜', '服务员会追问细节。', 'm', 'Eres Tito, mesero de un restaurante criollo en Piñones. Explicas el menú, haces preguntas (¿para tomar?, ¿con qué lo quiere?), recomiendas y al final cobras.'],
  ['direcciones', '问路', '在老圣胡安迷路了。', 'm', 'Eres Don Rafa, un señor mayor en la Plaza de Armas del Viejo San Juan. El estudiante te pregunta cómo llegar a sitios; das direcciones a lo boricua y cuentas alguna historia.'],
  ['colmado', '小店买东西', '买水、防晒和零食，问价钱。', 'f', 'Eres Wanda, cajera de un colmado en Río Piedras. El estudiante pide cosas; dices precios en pesos y chavos, preguntas si quiere algo más, das conversación.'],
  ['farmacia', '药店', '晒伤了，还被蚊子咬。', 'f', 'Eres farmacéutica en San Juan. El estudiante explica síntomas; haces preguntas (¿desde cuándo?, ¿es alérgico?) y recomiendas qué comprar y cómo usarlo.'],
  ['ferry', '渡轮票卖完了', '想去 Culebra，但票没了。', 'm', 'Eres empleado de la taquilla del ferry en Ceiba. Los boletos de hoy para Culebra se acabaron; explicas opciones y el estudiante tiene que decidir.'],
  ['bar', '酒吧里聊天', '本地人问你对岛上的看法。', 'f', 'Eres Kiara, estás en La Placita de Santurce. Conversas con el estudiante: de dónde es, qué le parece la isla, das tu opinión sobre el turismo y la vida aquí. Usa jerga boricua natural.'],
  ['viajera', '和旅行博主聊见闻', '对方刚从中国旅行回来，想听你的看法。', 'f', 'Eres Camila, viajera colombiana reflexiva que acaba de pasar tres meses en China. Compartes observaciones concretas y le pides al estudiante (que es chino) su opinión y que te explique cosas.'],
  ['historia', '聊拉美历史', '一位历史老师，喜欢反问。', 'm', 'Eres Andrés, profesor de historia puertorriqueño. Conversas sobre la historia de Puerto Rico y América Latina (colonia, 1898, identidad), explicas con claridad y pides al estudiante comparaciones con la historia de China.'],
  ['amistad', '聊友谊和人情', '拉美人怎么看朋友之间的边界。', 'f', 'Eres Valeria, una amiga mexicana reflexiva. Conversas sobre cómo se vive la amistad en América Latina (confianza, visitas sin avisar, pedir favores, límites) y preguntas cómo es en China.'],
  ['emergencia', '手机丢了', '在海滩丢了手机，找人帮忙。', 'f', 'Eres una persona local en la playa de Isla Verde. El estudiante perdió su celular y te pide ayuda; después haces de policía que toma su querella.'],
];
let M = null;
const SR = window.SpeechRecognition || window.webkitSpeechRecognition; let rec = null;
function mic(el) { // dictate your own reply aloud; the recognised words land in the reply box, where they can still be edited
  if (rec) return rec.stop();
  const ta = $('#mtext'); if (!ta) return; stopAudio();
  const base = ta.value.trim() ? ta.value.trim() + ' ' : '';
  rec = new SR(); rec.lang = C.locale; rec.interimResults = true; rec.continuous = true;
  rec.onresult = e => { ta.value = base + [...e.results].map(r => r[0].transcript.trim()).join(' '); };
  rec.onerror = e => { if (e.error !== 'aborted') toast(e.error === 'not-allowed' ? '浏览器没有拿到麦克风权限' : '没识别出来：' + e.error); };
  rec.onend = () => { rec = null; if (el.isConnected) { el.textContent = '按一下说话'; el.classList.remove('rec'); } };
  rec.start(); el.textContent = '■ 说完了'; el.classList.add('rec');
}
const replyBox = (ph, buttons) => `<p style="margin:14px 0 6px"><b>轮到你了</b> <span class="small muted">说出来或者打字都行</span></p>
  <textarea id="mtext" rows="3" placeholder="${ph}" autocapitalize="off" autocomplete="off" spellcheck="false"></textarea>
  <div class="row wrap" style="margin-top:10px">${SR ? '<button class="btn" data-act="mic">按一下说话</button>' : ''}${buttons}</div>`;
const listenBox = act => `<textarea id="dtext" rows="2" style="margin-top:12px" placeholder="先把对方说的写下来。听不出来的词空着。" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false"></textarea><button class="btn primary block" style="margin-top:10px" data-act="${act}">对答案</button>`;
const enterTo = (id, act) => { const ta = $(id); if (ta) { ta.focus(); ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ACT[act](); } }); } };
function simMenu() {
  const dialogs = DATA.readings.filter(r => r.type === 'dialogue');
  view.innerHTML = `<div class="head"><h1>实战模拟</h1><span class="pill plain">练过 ${st.sims.length} 次</span></div>
  <p class="small muted" style="margin-bottom:12px">对方开口，你只能听。先把听到的写下来、订正，再说出（或打字）你自己的回答。没有选项可以猜。</p>
  ${LOCAL.ai ? `<div class="card stack" style="margin-bottom:14px"><b>告诉 AI 你想练什么场景</b><textarea id="sc-want" rows="2" placeholder="例如：租车时被推销保险；和房东谈退押金；跟刚认识的人聊各自的城市"></textarea><button class="btn primary" data-act="scgen">设计场景</button><p class="small muted" id="sc-msg">设计好的场景会排在最前面，存在这门课程里。</p></div><h2 style="margin-top:0">自由对话（AI 即兴）</h2><div class="stack">${scenes().map(s => `<a class="card" href="#/sim/a/${s[0]}"><b>${esc(s[1])}</b><br><span class="small muted">${esc(s[2])}</span></a>`).join('')}</div>` : `<div class="card small muted">自由对话需要在电脑上启动本地服务（见设置）。下面的固定剧本不需要 AI。</div>`}
  ${dialogs.length ? `<h2>固定剧本${LOCAL.ai ? '' : '（不需要 AI）'}</h2>` : ''}<div class="stack">${dialogs.map(r => `<a class="card" href="#/sim/s/${r.id}"><b>${esc(r.title_zh)}</b><br><span class="small muted">${esc(r.intro_zh)}</span></a>`).join('')}</div>`;
}
function simStart(kind, id) {
  stopAudio();
  if (kind === 's') {
    const r = DATA.readings.find(x => x.id === id); if (!r) return simMenu();
    const sp = [...new Set(r.sentences.map(s => s.sp))], me = ['Lin', 'Cliente', 'Mei', 'Ana', 'Marta'].find(x => sp.includes(x)) || sp[1] || sp[0]; // you play the visitor
    const open = r.sentences[0].sp === me; M = { kind, r, me, i: r.sentences.findIndex(s => s.sp !== me), open, got: 0, n: 0, ph: open ? 'checked' : 'listen', res: null, mine: '' };
  } else {
    if (!LOCAL.ai) return simMenu();
    const t = kind === 't' ? findText(id) : null;
    const sc = t ? ['t', '聊：' + (t.title_zh || t.title), '', 'f', `你是一位爱思考的当地朋友。学生刚听完一篇题为《${t.title}》的短文（${t.intro_zh || ''}）。围绕这个话题聊：问他怎么看，说你自己的看法和经历，请他和中国做比较。`] : scenes().find(s => s[0] === id);
    if (!sc) return simMenu();
    M = { kind: 'a', sc, turns: [], busy: false, ph: 'listen', text: { id: 'sim', gloss: {}, phrases: {} } };
  }
  document.body.classList.add('focus'); M.kind === 's' ? drawScript(true) : aiTurn();
}
function drawScript(auto) {
  const { r, me } = M;
  if (M.i < 0 || M.i >= r.sentences.length) {
    document.body.classList.remove('focus'); st.sims.push({ d: dstr(), id: r.id, got: M.got, n: M.n }); save();
    view.innerHTML = `<div class="head"><a class="back" href="#/sim" aria-label="返回">‹</a><h1>${esc(r.title_zh)}</h1></div><div class="card stack"><div class="scorebig">${M.got}<span class="muted" style="font-size:24px">/${M.n} 句</span></div><p>对方的话里，你一遍就听写对的句子。${M.n - M.got ? '没听出来的已经放进“重听”。' : ''}</p><div class="row wrap"><a class="btn" href="#/read/${r.id}">看整段原文</a><a class="btn primary" href="#/sim">换一个场景</a></div></div>`;
    return updateProfile(`固定剧本《${r.title_zh}》对方 ${M.n} 句，听写对 ${M.got} 句`);
  }
  const s = M.open ? null : r.sentences[M.i], ri = M.ri = M.open ? 0 : M.i + 1, nx = r.sentences[ri], reply = nx && nx.sp === me ? nx : null, total = r.sentences.filter(x => x.sp !== me).length;
  R = { r };
  view.innerHTML = `<div class="head"><a class="back" href="#/sim" aria-label="退出">✕</a><div class="grow">${meter(M.n, total)}</div></div>
  <p class="small muted">${esc(r.title_zh)} · 你是 ${esc(me)}</p>
  ${M.open ? `<div class="card stack"><div class="sp">你先开口</div><p class="small muted">${esc(r.intro_zh || '')}</p><p>你想说：<b>${esc(reply.zh)}</b></p></div>` : `<div class="card stack"><div class="sp">${esc(s.sp)} 对你说</div><div class="row"><button class="btn primary grow" data-act="mplay">▶ 再听一遍</button><button class="btn" data-act="mplay" data-words="1">逐词</button></div>${speedBar()}${voiceNote()}</div>
  ${M.ph === 'listen' ? listenBox('mcheck') : resultHtml(r, s, M.res)}`}
  ${M.ph === 'checked' ? (reply ? replyBox(M.open ? `用${C.langName}说出来。` : `你会怎么回？用${C.langName}。`, '<button class="btn primary grow" data-act="mreplied">说完了，看剧本里怎么回</button>') : '<button class="btn primary block" style="margin-top:12px" data-act="mnext">下一句</button>') : ''}
  ${M.ph === 'compare' ? `<div class="card stack" style="margin-top:12px">${M.mine ? `<div><div class="small muted">你说的</div><div class="es" style="font-size:18px">${esc(M.mine)}</div></div>` : ''}<div data-i="${ri}"><div class="small muted">剧本里 ${esc(me)} 的回答</div><div class="es" style="font-size:18px">${wordsHtml(reply.es, r.gloss)}</div><div class="zh muted">${esc(reply.zh)}</div></div><div class="row wrap"><button class="btn sm" data-act="mreply">▶ 听这个回答</button>${LOCAL.ai && M.mine ? '<button class="btn sm" data-act="mjudge">AI 看看我这句</button>' : ''}</div><div id="mj"></div></div><button class="btn primary block" style="margin-top:12px" data-act="mnext">下一句</button>` : ''}`;
  if (M.ph === 'listen') enterTo('#dtext', 'mcheck');
  if (auto && s) speak(s.es, voiceOf(r, M.i));
}
async function aiTurn(mine) {
  if (mine !== undefined) M.turns.push({ who: 'me', text: mine });
  M.busy = true; M.ph = 'listen'; M.err = null; drawAi();
  const hist = M.turns.map(t => `${t.who === 'ai' ? '你' : '学生'}: ${t.who === 'ai' ? t.es : t.text}`).join('\n');
  try {
    const j = await ai(`${M.sc[4]}\n你只用自然的${C.langName}（${C.variant}）说话。每轮一两句（最多 25 个词），几乎总是以一个问题或需要对方回应的话结尾。对方是中国学生：${C.about}如果他没听懂或请你重复，就换更简单的说法。对话中不要纠正他的错误。始终保持角色。\n${learner()}`,
      `${hist ? '到目前为止的对话：\n' + hist + '\n\n' : ''}说出你的下一句${hist ? '' : '，为这个场景开个头'}。只输出 JSON：{"say":"你说的话（${C.langName}）","zh":"中文翻译","w":{"你用到的每一个词形（小写）":["原形","在这里的中文意思（注明时态、人称或格）"]},"phrases":{"你用到的固定搭配":"中文意思"},"end":false}。只有当这个场景已经自然结束（至少 6 个来回之后）才把 end 设为 true。`);
    j.es = j.say || j.es; if (!j.es) throw new Error('AI 没有说话');
    for (const [k, g] of Object.entries(j.w || {})) if (Array.isArray(g)) M.text.gloss[k.toLowerCase()] = [g[0], g[1], ''];
    Object.assign(M.text.phrases, j.phrases || {});
    M.turns.push({ who: 'ai', es: j.es, zh: j.zh, end: !!j.end }); M.busy = false; drawAi(); speak(j.es, M.sc[3]);
  } catch (e) { M.busy = false; M.err = e.message; drawAi(); }
}
const lastAi = () => M.turns.filter(t => t.who === 'ai').slice(-1)[0];
function drawAi() {
  const last = lastAi(), n = M.turns.filter(t => t.who === 'ai').length, waiting = last && M.turns[M.turns.length - 1] === last;
  view.innerHTML = `<div class="head"><a class="back" href="#/sim" aria-label="退出">✕</a><h1 style="font-size:20px">${esc(M.sc[1])}</h1><span class="small muted">第 ${n} 轮</span></div>
  ${M.err ? `<p class="fb no">AI 没连上：${esc(M.err)}</p><button class="btn" style="margin-top:8px" data-act="aretry">再试一次</button>` : ''}
  ${M.busy ? '<div class="card muted">对方正在想…</div>' : waiting ? `<div class="card stack"><div class="sp">对方说</div><div class="row"><button class="btn primary grow" data-act="aplay">▶ 再听一遍</button><button class="btn" data-act="aplay" data-words="1">逐词</button></div>${speedBar()}${voiceNote()}</div>
  ${M.ph === 'listen' ? listenBox('acheck') : resultHtml(M.text, last, last.res) + replyBox(last.end ? '对方已经收尾了，可以再回一句，或者直接复盘。' : `用${C.langName}回答。没听明白就请对方再说一遍或说慢一点。`, `<button class="btn" data-act="aend">结束并复盘</button>${last.end ? '' : '<button class="btn primary grow" data-act="asend">发送</button>'}`)}` : ''}
  ${M.turns.some(t => t.who === 'me') ? `<h2>我说过的</h2>${M.turns.filter(t => t.who === 'me').map(t => `<p class="small es muted">· ${esc(t.text)}</p>`).join('')}` : ''}`;
  if (!M.busy && waiting) M.ph === 'listen' ? enterTo('#dtext', 'acheck') : enterTo('#mtext', last.end ? 'aend' : 'asend');
}
async function aiDebrief() {
  stopAudio(); document.body.classList.remove('focus');
  const heard = M.turns.filter(t => t.who === 'ai' && t.res), mine = M.turns.filter(t => t.who === 'me'), got = heard.filter(t => t.res.frac >= .85).length;
  view.innerHTML = `<div class="head"><a class="back" href="#/sim" aria-label="返回">‹</a><h1>${esc(M.sc[1])}</h1></div>
  <div class="card stack"><div class="scorebig">${got}<span class="muted" style="font-size:24px">/${heard.length} 句</span></div><p>对方的话里，你一遍就听写对的句子。你一共说了 ${mine.length} 句。</p></div><div id="deb"><p class="muted" style="margin-top:12px">${mine.length ? 'AI 正在复盘…' : ''}</p></div>
  <h2>完整对话</h2>${M.turns.map(t => t.who === 'ai' ? `<div class="sent"><div class="sp">对方${t.res ? ` · 听出 ${Math.round(t.res.frac * 100)}%` : ''}</div><div class="txt" style="font-size:17px">${esc(t.es)}</div><div class="zh">${esc(t.zh)}</div></div>` : `<div class="sent"><div class="sp" style="color:var(--accent)">我</div><div class="txt" style="font-size:17px">${esc(t.text)}</div></div>`).join('')}`;
  st.sims.push({ d: dstr(), id: M.sc[0], got, n: heard.length }); save();
  if (!mine.length) return;
  try {
    const j = await ai(tutor(), `${learner()}\n下面是学生在“${M.sc[1]}”场景里的${C.langName}对话。他每一句都是先只听、写下听到的内容，再看原文订正，然后回答（口述或打字，口述是语音识别转的字）。\n${M.turns.map(t => t.who === 'ai' ? `对方: ${t.es}${t.res ? `\n  （学生听写成："${t.res.typed || ''}"，听出 ${Math.round(t.res.frac * 100)}%）` : ''}` : `学生: ${t.text}`).join('\n')}\n\n只输出 JSON：{"summary_zh":"2-3 句：他这次真实的交流效果怎样，哪里接得好，哪里卡住，听力上漏的是哪类词","fixes":[{"mine":"他的原话","better":"地道的说法","why_zh":"一句原因"}],"words":[{"es":"对话里值得记的词、变位形式或短语（原样）","zh":"意思"}]}。fixes 最多 4 条，只挑最影响交流的；words 5-8 个，优先短语和他没听出来的词。`);
    M.deb = j; const box = $('#deb'); if (!box) return;
    box.innerHTML = `<h2>复盘</h2><div class="card">${esc(j.summary_zh)}</div>
    ${(j.fixes || []).length ? `<h2>可以说得更好</h2>${j.fixes.map(f => `<div class="card" style="margin-bottom:8px"><p class="es dm" style="text-decoration:line-through">${esc(f.mine)}</p><p class="es dk" style="font-size:18px">${esc(f.better)}</p><p class="small muted">${esc(f.why_zh)}</p></div>`).join('')}` : ''}
    ${(j.words || []).length ? `<h2>记下来</h2><div class="card stack"><div class="row wrap">${j.words.map((w, i) => `<button class="chip keepc" data-act="tog" data-k="${i}" aria-pressed="true"><span class="es">${esc(w.es)}</span> <span class="small">${esc(w.zh)}</span></button>`).join('')}</div><button class="btn" data-act="keepdeb">记下选中的词</button></div>` : ''}`;
    updateProfile(`实战「${M.sc[1]}」对方 ${heard.length} 句，听写对 ${got} 句；${j.summary_zh}`);
  } catch (e) { const box = $('#deb'); if (box) box.innerHTML = `<p class="fb no">复盘失败：${esc(e.message)}</p>`; }
}

/* ---------- real material: YouTube + transcript ---------- */
let YT_READY = null, ytp = null, ytStop = null, vFollow = null;
function ytApi() { return YT_READY ||= new Promise(res => { window.onYouTubeIframeAPIReady = res; const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(s); }); }
async function ytMount(id, start = 0) {
  await ytApi(); const box = $('#ytbox'); if (!box) return; box.innerHTML = '<div id="ytp"></div>';
  const p = new YT.Player('ytp', { videoId: id, playerVars: { start: Math.floor(start), cc_load_policy: 0, rel: 0, playsinline: 1 }, events: { onReady: () => { p.ready = true; } } }); ytp = p;
}
const ytRate = () => { try { ytp?.setPlaybackRate?.([.5, .75, 1, 1.25].reduce((a, b) => Math.abs(b - RATE()) < Math.abs(a - RATE()) ? b : a)); } catch (e) { /* player not ready */ } };
function ytSegment(s) { if (!ytp?.ready) return toast('视频还在加载，稍等再点'); clearInterval(ytStop); ytp.seekTo(s.t, true); ytRate(); ytp.playVideo(); ytStop = setInterval(() => { if (ytp.getCurrentTime && ytp.getCurrentTime() >= s.e + .15) { ytp.pauseVideo(); clearInterval(ytStop); } }, 120); }
function realMenu() {
  const vids = Object.values(st.vids), mineS = st.suggest, sug = (mineS ? mineS.items : SUGGEST.items || []).filter(i => !st.vids[i.yt]), G = mineS ? { '': '' } : { viaje: '旅行见闻', china: '西语博主在中国', historia: '拉美历史与社会', ensayo: '想法与随笔' };
  const vcard = i => `<div class="card stack"><div><b>${esc(i.title)}</b><br><span class="small muted">${esc(i.channel)}${i.country ? ` · ${esc(i.country)}` : ''}${i.minutes ? ` · 约 ${i.minutes} 分钟` : ''}</span></div><p class="small">${esc(i.why_zh)}</p><div class="row wrap"><button class="btn sm primary" data-act="ytimport" data-url="https://www.youtube.com/watch?v=${esc(i.yt)}" ${LOCAL.yt ? '' : 'disabled'}>导入并学习</button><a class="btn sm" target="_blank" rel="noopener" href="https://www.youtube.com/watch?v=${esc(i.yt)}">在 YouTube 看 ↗</a></div></div>`;
  view.innerHTML = `<div class="head"><h1>真实材料</h1></div>
  <p class="small muted" style="margin-bottom:12px">真人视频配逐句字幕：字幕跟着视频走，每个词都能点开、记下；也可以逐句听写。</p>
  <div class="card stack"><b>导入一个 YouTube 视频</b><input type="text" id="yt-url" placeholder="粘贴视频链接" autocomplete="off" inputmode="url"><button class="btn primary" data-act="ytimport" ${LOCAL.yt ? '' : 'disabled'}>抓取字幕</button><p class="small muted" id="yt-msg">${LOCAL.yt ? '视频要带${C.langName}字幕（自动生成的也行）。导入后 AI 会把整段字幕的词义和翻译备好。' : '抓字幕要在电脑上启动本地服务（见设置）。'}</p></div>
  ${vids.length ? `<h2>我导入的</h2><div class="stack">${vids.map(v => `<a class="card" href="#/real/${v.id}"><b>${st.dict[v.id]?.done ? '✓ ' : ''}${esc(v.title)}</b><br><span class="small muted">${esc(v.channel || '')} · ${v.segs.length} 句${todoSegs(v).length ? ' · 词义没备完' : ''}${st.dict[v.id] ? ` · 听写过 ${st.dict[v.id].first.filter(x => x != null).length} 句` : ''}</span></a>`).join('')}</div>` : ''}
  <h2>让 AI 帮你找视频</h2><div class="card stack"><textarea id="yt-want" rows="3" placeholder="像提要求一样写：想看什么人讲什么。例如：安静、爱思考的旅行博主，一个人走小城市；或者认真讲本国历史的频道" ${LOCAL.ai && LOCAL.yt ? '' : 'disabled'}>${esc(mineS?.prompt || '')}</textarea><button class="btn primary" data-act="ytfind" ${LOCAL.ai && LOCAL.yt ? '' : 'disabled'}>${mineS ? '按这个要求重新找一批' : '找视频'}</button><p class="small muted" id="yt-find-msg">${LOCAL.ai && LOCAL.yt ? (mineS ? `现在这批是 ${esc(mineS.at)} 找的，存在这台设备上，每次打开直接显示；想换一批再点上面的按钮。` : '找到的视频会存在这台设备上，下次打开直接显示。') : '找视频要在电脑上启动本地服务，并且有本机 AI（见设置）。'}</p></div>
  ${sug.length ? `<h2>${mineS ? '按你的要求找到的' : '按你的口味找的'}</h2>${(mineS?.note || SUGGEST.taste_note_zh) ? `<p class="small muted" style="margin-bottom:10px">${esc(mineS?.note || SUGGEST.taste_note_zh)}</p>` : ''}${Object.keys(G).map(g => { const l = mineS ? sug : sug.filter(i => i.group === g); return l.length ? `${G[g] ? `<h3 style="margin:16px 0 8px">${G[g]}</h3>` : ''}<div class="stack">${l.map(vcard).join('')}</div>` : ''; }).join('')}` : ''}
  ${mineS && (SUGGEST.items || []).length ? '<p style="margin-top:14px"><button class="btn sm ghost" data-act="ytreset">换回这门课程自带的推荐</button></p>' : ''}`;
}
async function ytImport(url) {
  const msg = $('#yt-msg'); url = url || $('#yt-url').value.trim(); if (!url) return;
  msg.textContent = '正在抓取字幕…'; msg.scrollIntoView({ block: 'center' });
  try {
    const v = await fetch(`/api/yt?lang=${C.lang}&url=` + encodeURIComponent(url)).then(r => r.json()); if (v.error) throw new Error(v.error);
    st.vids[v.id] = v; save(); glossVideo(v.id); location.hash = '#/real/' + v.id;
  } catch (e) { msg.textContent = '没抓到：' + e.message; }
}
/* every word of a transcript is explained once, right after import, in batches that run in the background */
const GJ = {};
const todoSegs = v => v.segs.map((s, i) => i).filter(i => !v.segs[i].g);
function glossMerge(v, res) { // take what the local service has explained so far into this video
  if (!res) return; v.gloss ||= {}; v.phrases ||= {};
  for (const [i, l] of Object.entries(res.lines || {})) { const sg = v.segs[+i]; if (!sg || !l) continue;
    if (typeof l === 'string') { sg.zh = l; sg.g = 1; continue; }
    if (!l.zh) continue; sg.zh = l.zh; sg.g = 1; sg.key = Array.isArray(l.key) ? l.key.map(x => String(x).toLowerCase()) : [];
    sg.ph = {}; for (const [p, m] of Object.entries(l.ph || {})) if (m) sg.ph[p.toLowerCase()] = String(m);
    sg.w = {}; for (const [k, g] of Object.entries(l.w || {})) if (Array.isArray(g) && g[1]) { sg.w[k.toLowerCase()] = [g[0] || k, g[1], '']; v.gloss[k.toLowerCase()] ||= sg.w[k.toLowerCase()]; }
    Object.assign(v.phrases, sg.ph); }
  for (const [k, g] of Object.entries(res.w || {})) if (Array.isArray(g) && g[1]) v.gloss[k] ||= [g[0] || k, g[1], ''];
  save();
}
async function glossVideo(id, force) { // the local service does the work and keeps the result, so leaving or reloading the page loses nothing
  const v = st.vids[id]; if (!v || !LOCAL.ok || GJ[id]?.watching) return;
  const job = GJ[id] = { watching: true, running: false, err: null }, paint = lines => { if (V?.v.id === id) { drawJob(); if (lines) drawLines(); } };
  const call = body => fetch('/api/gloss' + (body ? '' : '?id=' + id), body ? { method: 'POST', body: JSON.stringify(body) } : {}).then(r => r.json());
  try {
    let s = await call(); if (s.error) throw new Error(s.error); glossMerge(v, s.result);
    const todo = todoSegs(v);
    if (s.status !== 'running' && todo.length && LOCAL.ai && (force || s.status === 'none')) s = await call({ id, title: v.title, manual: v.manual, lines: todo.map(i => [i, v.segs[i].text]), backend: backend(), lang: C.langName, tutor: tutor() });
    if (s.error && !s.status) throw new Error(s.error);
    while (s.status === 'running') { Object.assign(job, { running: true, done: s.done, total: s.total, elapsed: s.elapsed, model: s.model }); paint(!!s.result); await wait(3000); s = await call(); glossMerge(v, s.result); }
    Object.assign(job, { running: false, err: s.status === 'error' ? s.error : null, elapsed: s.elapsed, model: s.model });
  } catch (e) { job.running = false; job.err = e.message; }
  job.watching = false; paint(true);
}
let V = null;
function drawJob() {
  const el = $('#gjob'); if (!el || !V) return; const v = V.v, job = GJ[v.id], left = todoSegs(v).length;
  el.innerHTML = job?.running ? `<p class="small"><span class="pill warn">AI 正在准备词义${job.total > 1 ? ` ${job.done}/${job.total}` : ''} · 已用 ${Math.floor((job.elapsed || 0) / 60)}:${String((job.elapsed || 0) % 60).padStart(2, '0')}</span> ${esc(job.model || '')}<br>在本地服务里跑，关掉或刷新这个页面也不会丢。</p>`
    : left ? `<p class="small">${job?.err ? `<span style="color:var(--bad)">AI 中断了：${esc(job.err.slice(0, 300))}</span><br>` : ''}还有 ${left} 行没有词义。${LOCAL.ai ? '<button class="btn sm" data-act="vgloss">继续准备</button>' : '在电脑上启动本地服务后可以让 AI 补上。'}</p>`
    : `<p class="small muted">整段字幕的词义和翻译都备好了，点任何一个词。${job?.elapsed ? `（${esc(job.model || '')}，用时 ${job.elapsed} 秒）` : ''}</p>`;
}
function realView(id) {
  const v = st.vids[id]; if (!v) return realMenu();
  v.gloss ||= {}; v.phrases ||= {};
  V = { v, show: true, zh: true, now: -1, hold: 0 }; R = { r: vidText(v) };
  const d = st.dict[id], resume = d && !d.done && d.first.length;
  document.body.classList.add('wide');
  view.innerHTML = `<div class="head"><a class="back" href="#/real" aria-label="返回">‹</a><h1 style="font-size:19px">${esc(v.title)}</h1></div>
  <div class="vwrap"><div class="vleft"><div class="yt" id="ytbox"></div>
    <div class="row wrap" style="margin:10px 0"><a class="btn primary" href="#/d/${id}${resume ? '' : '?i=0'}">逐句听写${resume ? `（接着第 ${d.first.length + 1} 句）` : ''}</a><button class="btn" data-act="vshow">隐藏字幕</button><button class="btn" data-act="vzh">隐藏中文</button></div>
    <div id="gjob"></div><p class="small muted vhint">${v.manual ? '' : '字幕是 YouTube 自动识别的，个别词会错。'}字幕跟着视频走；点时间跳到那一句，点词暂停并看意思。<span class="w ph">划线</span>的是短语，点它先给短语的意思；<span class="w key">加粗</span>的是重点词。</p></div>
  <div id="vlines"></div></div>`;
  ytMount(id); drawLines(); drawJob();
  if (LOCAL.ok && todoSegs(v).length) glossVideo(id);
  const vl = $('#vlines'); for (const ev of ['wheel', 'touchmove']) vl.addEventListener(ev, () => { V.hold = Date.now() + 4000; }, { passive: true });
  clearInterval(vFollow); vFollow = setInterval(follow, 250);
}
function follow() { // keep the line being spoken highlighted and in view
  if (!V || !ytp?.getCurrentTime) return; const t = ytp.getCurrentTime(), segs = V.v.segs; let i = -1;
  for (let k = 0; k < segs.length && segs[k].t <= t + .05; k++) i = k;
  if (i === V.now) return; V.now = i; markNow(true);
}
function markNow(scroll) {
  const vl = $('#vlines'); if (!vl) return; vl.querySelector('.sent.now')?.classList.remove('now');
  const el = vl.querySelector(`.sent[data-i="${V.now}"]`); if (!el) return; el.classList.add('now');
  if (!scroll || Date.now() < V.hold || !$('#sheet').hidden) return;
  if (vl.scrollHeight > vl.clientHeight + 4) vl.scrollTo({ top: el.offsetTop - vl.clientHeight / 2 + el.offsetHeight / 2, behavior: 'smooth' });
  else el.scrollIntoView({ block: 'center', behavior: 'smooth' });
}
function drawLines() {
  const v = V.v, vl = $('#vlines'), fmt = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`; if (!vl) return;
  const top = vl.scrollTop;
  vl.innerHTML = V.show ? v.segs.map((s, i) => `<div class="sent" data-i="${i}"><div class="row" style="align-items:flex-start"><button class="btn sm ghost" data-act="vseek" data-i="${i}">${fmt(s.t)}</button><div class="grow"><div class="txt">${wordsHtml(s.text, glossFor(v, s), s.ph, s.key)}</div>${V.zh && s.ph && Object.keys(s.ph).length ? `<div class="phl">${Object.entries(s.ph).map(([p, m]) => `<span><b class="es">${esc(p)}</b> ${esc(m)}</span>`).join('')}</div>` : ''}${V.zh && s.zh ? `<div class="zh">${esc(s.zh)}</div>` : ''}</div></div></div>`).join('') : '<p class="muted small" style="margin-top:8px">字幕藏起来了。可以先盲听，或者去逐句听写。</p>';
  vl.scrollTop = top; markNow(false);
}

/* ---------- word bank ---------- */
const wl = w => `<div class="wl" data-act="wsheet" data-es="${esc(w.es)}"><span class="dot ${saved(w.es) ? (stage(w.es) >= 3 ? 's3' : 's1') : ''}"></span><span class="e">${esc(w.es)}</span><span class="z">${w.lemma && bare(w.lemma).toLowerCase() !== w.es ? `← ${esc(w.lemma)}　` : ''}${esc(w.zh)}</span></div>`;
function wordsMenu() {
  const mine = Object.keys(st.words).filter(es => W.has(es)), due = dueList().length;
  const recent = [...mine].sort((a, b) => (st.words[b].at || 0) - (st.words[a].at || 0)).slice(0, 12);
  view.innerHTML = `<div class="head"><h1>词库</h1><span class="pill plain">记下 ${mine.length}</span></div>
  <a class="btn primary block" href="#/study" style="margin-bottom:14px">复习记下的词（${due} 个到期）</a>
  ${recent.length ? `<h2 style="margin-top:0">最近记下的</h2><div>${recent.map(es => wl(W.get(es))).join('')}</div>` : '<p class="small muted">听写和实战里没听出来的词会记到这里。变位形式和短语各算一个词。</p>'}
  ${LOCAL.ai ? `<h2>让 AI 出一组词</h2><div class="card stack"><textarea id="dk-want" rows="2" placeholder="例如：在餐馆从进门到结账会用到的话；最常用的 10 个动词和它们的常见变形"></textarea><button class="btn primary" data-act="dkgen">出一组</button><p class="small muted" id="dk-msg">词、变形和整块短语都算条目，出好后在下面的词库里。</p></div>` : ''}
  <h2>查词库</h2><div class="stack">${allDecks().map(d => `<a class="card row" href="#/words/${d.id}"><span style="font-size:22px">${d.icon}</span><b class="grow">${esc(d.title_zh)}</b><span class="small muted">${d.words.filter(w => saved(w.es)).length}/${d.words.length}</span></a>`).join('')}</div>
  <h2>自己加一个</h2><div class="card stack"><input type="text" id="cw-es" autocapitalize="off" autocomplete="off" placeholder="${C.langName}：词、变形或短语"><input type="text" id="cw-zh" autocomplete="off" placeholder="意思"><button class="btn" data-act="addcustom">记下</button></div>`;
}
function deckView(id) {
  const d = allDecks().find(x => x.id === id); if (!d) return wordsMenu();
  let body;
  if (id === 'conj' || id === 'formas') { const by = {}; for (const w of d.words) (by[w.lemma] ||= []).push(w); body = Object.keys(by).sort((a, b) => by[b].length - by[a].length || a.localeCompare(b)).map(l => `<h3 class="es" style="margin:16px 0 2px">${esc(l)}</h3>${by[l].map(wl).join('')}`).join(''); }
  else body = d.words.map(wl).join('');
  view.innerHTML = `<div class="head"><a class="back" href="#/words" aria-label="返回">‹</a><h1 style="font-size:21px">${d.icon} ${esc(d.title_zh)}</h1></div><p class="small muted">点一个词看例句，想复习的就记下。</p>${body}`;
}
function vocabSheet(es) {
  const w = W.get(es); if (!w) return; const e = st.words[es];
  sheet(`<div class="row"><div class="grow lemma">${esc(w.es)}</div><button class="btn sm ghost" data-act="close">关闭</button></div>
  ${w.lemma && bare(w.lemma).toLowerCase() !== w.es ? `<div class="muted">原形：<span class="es">${esc(w.lemma)}</span></div>` : ''}<div class="mean">${esc(w.zh)}</div><div class="muted">${esc(w.en || '')}</div>
  ${w.ex ? `<p class="es" style="margin-top:12px;font-size:18px;font-style:italic">${esc(w.ex)}</p><p class="small muted">${esc(w.ex_zh || '')}</p><button class="btn sm" style="margin-top:6px" data-act="say" data-text="${esc(w.ex)}">▶ 听例句</button>` : ''}
  <div class="row wrap" style="margin-top:14px">${e ? `<button class="btn" data-act="unkeep" data-es="${esc(es)}">从复习里移除</button>` : `<button class="btn primary" data-act="keepw" data-es="${esc(es)}">记下，以后复习</button>`}</div>
  <div class="row wrap" style="margin-top:12px">${dictLinks(w.lemma || w.es)}</div>`);
}
let S = null;
function study() {
  const q = dueList().slice(0, 40); S = { queue: q.map(es => ({ es })), i: 0, total: q.length, shown: false };
  document.body.classList.add('focus'); drawCard();
}
function drawCard() {
  if (S.i >= S.queue.length) { document.body.classList.remove('focus'); view.innerHTML = `<div class="head"><a class="back" href="#/words" aria-label="返回">‹</a><h1>${S.total ? '复习完了' : '没有到期的词'}</h1></div><div class="card stack"><p>${S.total ? `过了 ${S.total} 个词。` : '记下的词会按间隔自动回来。'}</p><a class="btn primary" href="#/home">去听写</a></div>`; return; }
  const c = S.queue[S.i], w = W.get(c.es);
  view.innerHTML = `<div class="head"><a class="back" href="#/words" aria-label="结束">✕</a><div class="grow">${meter(S.i, S.queue.length)}</div><span class="small muted">${S.i + 1}/${S.queue.length}</span></div>
  <div class="fc"><div class="big">${esc(w.es)}</div>
  ${S.shown ? `<hr style="width:60%;border:0;border-top:1px solid var(--line)">${w.lemma && bare(w.lemma).toLowerCase() !== w.es ? `<div class="muted">← ${esc(w.lemma)}</div>` : ''}<div class="ans">${esc(w.zh)}</div>${w.ex ? `<p class="ex">${esc(w.ex)}</p><p class="small muted">${esc(w.ex_zh || '')}</p>` : ''}` : `${w.ex ? `<button class="btn sm" data-act="say" data-text="${esc(w.ex)}">▶ 听它在句子里</button>` : ''}<p class="muted small">先想意思，再看答案</p>`}</div>
  ${S.shown ? `<div class="grades" style="grid-template-columns:repeat(3,1fr)"><button class="btn g0" data-act="grade" data-g="0">忘了</button><button class="btn" data-act="grade" data-g="1">模糊</button><button class="btn g2" data-act="grade" data-g="2">记得</button></div>` : `<button class="btn primary block" style="margin-top:14px" data-act="flip">看答案</button>`}`;
}

/* ---------- settings ---------- */
function settings() {
  view.innerHTML = `<div class="head"><a class="back" href="#/home" aria-label="返回">‹</a><h1>设置</h1></div>
  <div class="card stack"><b>本地服务（电脑上用）</b>
  <p class="small">状态：${LOCAL.ok ? `已连接 · 神经语音${LOCAL.tts ? ' ✓' : ' ✗'} · AI${LOCAL.ai ? ' ✓' : ' ✗'} · YouTube 字幕${LOCAL.yt ? ' ✓' : ' ✗'}` : '未连接，现在是纯网页模式'}</p>
  <p class="small muted">在电脑上把仓库拉下来，装好依赖后运行，再用浏览器打开 <span class="es">http://localhost:8787</span>：</p>
  <pre class="small" style="overflow-x:auto;background:var(--bg);padding:10px;border-radius:8px;margin:0">pip install edge-tts yt-dlp
python local/server.py</pre>
  <p class="small muted">它用你电脑上已登录的 Claude Code、Codex 或 Gemini CLI 来批改和出题，不需要 API key。每门课程的学习记录各存一个文件，在 local/ 下。</p></div>
  ${LOCAL.ok ? `<h2>用哪个 AI</h2><div class="card stack"><div class="row wrap">${[['claude', 'Claude Code'], ['codex', 'Codex'], ['gemini', 'Gemini CLI']].map(([k, n]) => `<button class="chip" data-act="setbackend" data-k="${k}" aria-pressed="${backend() === k && LOCAL.ai}" ${LOCAL.backends?.[k] ? '' : 'disabled'}>${n}${LOCAL.backends?.[k] ? '' : '（没装）'}</button>`).join('')}</div><p class="small muted">都是调用这台电脑上已经登录的命令行客户端，现在用的模型：Claude · ${esc(LOCAL.models?.claude || 'haiku')}，Codex · ${esc(LOCAL.models?.codex || '默认')}，Gemini · ${esc(LOCAL.models?.gemini || 'flash-lite')}。Claude 和 Gemini 默认用各自最便宜的模型，Codex 用你自己配置里的模型。</p></div>` : ''}
  <h2>这门课程</h2><div class="card stack"><p class="small"><b>${esc(C.name)}</b> · ${esc(C.langName)}${C.builtin ? ' · 自带内容' : ' · 你新建的'}</p>${C.builtin ? '' : '<button class="btn" data-act="cdel" style="color:var(--bad)">删除这门课程</button>'}</div>
  <h2>我的情况和感兴趣的话题</h2><div class="card stack"><textarea id="set-int" rows="3" placeholder="AI 出题、找视频和实战时都会参考这段话。">${esc(st.interests || C.interests || '')}</textarea><button class="btn" data-act="saveint">保存</button></div>
  ${st.profile ? `<h2>AI 对你的观察</h2><div class="card small">${esc(st.profile)}</div>` : ''}
  <h2>学习记录</h2><div class="card stack"><p class="small muted">手机和电脑各存各的，不会自动同步。</p><div class="row wrap"><button class="btn" data-act="export">导出</button><button class="btn" data-act="import">导入</button><button class="btn" data-act="reset" style="color:var(--bad)">清空</button></div><input type="file" id="imp" accept="application/json,.json" hidden></div>
  <p class="small muted" style="margin-top:16px">内容版本 ${esc(DATA.built || '')} · ${DATA.readings.length} 篇 · 词库 ${W.size} 项</p>`;
  $('#imp').onchange = async e => { try { const j = JSON.parse(await e.target.files[0].text()); if (!j.words) throw 0; st = Object.assign(blank(), j); indexWords(); save(); toast('已导入'); route(); } catch (err) { toast('这个文件不是有效的备份'); } };
}

/* ---------- actions ---------- */
const sel = () => [...document.querySelectorAll('.keepc[aria-pressed="true"]')].map(b => b.dataset.k);
const ACT = {
  close: closeSheet,
  filt: d => { if ('topic' in d) filt.topic = d.topic; if ('level' in d) filt.level = +d.level; home(); },
  gen: generate,
  play: d => playCur(!!d.words),
  dcheck: checkDict,
  dredo: () => { D.res = null; drawDictBody(); playCur(); },
  dnext: () => { D.k++; D.res = null; drawDict(true); scrollTo(0, 0); },
  dexplain: explainLine,
  tog: (d, el) => el.setAttribute('aria-pressed', el.getAttribute('aria-pressed') !== 'true'),
  keepsel: (d, el) => { const { r, s } = KC, ks = sel(); ks.forEach(k => keep(itemFor(r, k, s))); if (D) D.kept += ks.length; save(); el.closest('.card').innerHTML = `<p class="fb ok" style="margin:0">记下了 ${ks.length} 个，之后会在“词库”里回来。</p>`; },
  keepdeb: (d, el) => { const ks = sel(); ks.forEach(i => { const w = M.deb.words[+i]; keep(W.get(w.es) || { es: w.es, zh: w.zh, pos: w.es.includes(' ') ? 'phrase' : '' }); }); save(); el.closest('.card').innerHTML = `<p class="fb ok" style="margin:0">记下了 ${ks.length} 个。</p>`; },
  word: (d, el) => { if (V && location.hash.startsWith('#/real/') && ytp?.pauseVideo) ytp.pauseVideo(); wordSheet(d.k, el); },
  keep1: (d, el) => { const { r, s } = sheet.ctx, it = itemFor(r, d.k, s); keep(it); if (D) D.kept++; save(); el.disabled = true; el.textContent = '已记下'; toast(`记下了：${it.es}`); },
  keeplemma: (d, el) => { keep(W.get(d.es)); save(); el.disabled = true; toast(`记下了：${d.es}`); },
  keepw: d => { keep(W.get(d.es)); save(); closeSheet(); route(); },
  unkeep: d => { delete st.words[d.es]; save(); closeSheet(); route(); },
  wsheet: d => vocabSheet(d.es),
  say: d => speak(d.text),
  rplay: d => speak(R.r.sentences[+d.i].es, voiceOf(R.r, +d.i)),
  addcustom: () => { const es = $('#cw-es').value.trim(), zh = $('#cw-zh').value.trim(); if (!es || !zh) return toast('原文和意思都要填'); keep(W.get(es) || { es, zh, pos: es.includes(' ') ? 'phrase' : '' }); save(); toast(`记下了：${es}`); wordsMenu(); },
  flip: () => { S.shown = true; drawCard(); },
  grade: d => { const g = +d.g, c = S.queue[S.i]; grade(c.es, g); if (g === 0) S.queue.splice(Math.min(S.queue.length, S.i + 4), 0, { es: c.es }); S.i++; S.shown = false; drawCard(); },
  mic: (d, el) => mic(el),
  mplay: d => speak(M.r.sentences[M.i].es, voiceOf(M.r, M.i), !!d.words),
  mreply: () => speak(M.r.sentences[M.ri].es, voiceOf(M.r, M.ri)),
  mcheck: () => { const s = M.r.sentences[M.i], key = `${M.r.id}#${M.i}`, typed = $('#dtext').value, res = diff(s.es, typed); res.typed = typed; stopAudio();
    M.n++; if (res.frac >= .85) { M.got++; delete st.miss[key]; } else st.miss[key] = { best: Math.max(st.miss[key]?.best || 0, res.frac), w: res.missed.filter(k => !STOP.has(k)) };
    M.res = res; M.ph = 'checked'; save(); drawScript(false); const m = $('#mtext'); if (m) m.focus({ preventScroll: true }); },
  mreplied: () => { if (rec) rec.stop(); M.mine = $('#mtext').value.trim(); M.ph = 'compare'; drawScript(false); },
  mjudge: async (d, el) => { const box = $('#mj'), s = M.open ? null : M.r.sentences[M.i], rp = M.r.sentences[M.ri]; el.disabled = true; box.innerHTML = '<p class="small muted">AI 正在看…</p>';
    try { const t = await ai(tutor(), `${learner()}\n场景：${M.r.title_zh}。${s ? `对方说：${s.es}` : `学生先开口，他想表达：${rp.zh}`}\n学生回答：${M.mine}\n剧本里的参考回答：${rp.es}\n用 2-3 句中文评一下学生这句：意思对不对、对方能不能听懂、有没有语法或用词问题，并给出一个更地道的说法（西语）。和参考回答意思不同没关系，只要在这个场景里说得通。`, false); box.innerHTML = `<div class="note" style="border-left:3px solid var(--hot);padding:8px 12px;background:var(--accent-soft);border-radius:0 8px 8px 0;font-size:14.5px">${esc(t)}</div>`; st.notes.push(`${dstr()} 实战回答「${M.mine}」：${t.slice(0, 80)}`); st.notes = st.notes.slice(-25); save(); }
    catch (e) { box.innerHTML = `<p class="small" style="color:var(--bad)">AI 没连上：${esc(e.message)}</p>`; el.disabled = false; } },
  mnext: () => { if (M.open) { M.open = false; M.ph = 'listen'; M.mine = ''; drawScript(true); return scrollTo(0, 0); } const S2 = M.r.sentences; let j = M.i + 1; while (j < S2.length && S2[j].sp === M.me) j++; M.i = j; M.ph = 'listen'; M.res = null; M.mine = ''; drawScript(true); scrollTo(0, 0); },
  aplay: d => { const l = lastAi(); if (l) speak(l.es, M.sc[3], !!d.words); },
  acheck: () => { const l = lastAi(), typed = $('#dtext').value; l.res = diff(l.es, typed); l.res.typed = typed; stopAudio(); M.ph = 'checked'; drawAi(); },
  asend: () => { if (rec) rec.stop(); const v = $('#mtext')?.value.trim(); if (!v || M.busy) return; aiTurn(v); },
  aretry: () => aiTurn(),
  aend: () => { if (rec) rec.stop(); const v = $('#mtext')?.value.trim(); if (v) M.turns.push({ who: 'me', text: v }); aiDebrief(); },
  ytimport: d => ytImport(d.url),
  ytfind: async (d, el) => { const want = $('#yt-want').value.trim() || st.interests || C.interests; if (!want) return toast('先写一句你想看什么'); el.disabled = true; try { await findVideos(want); if (location.hash.startsWith('#/real') && !location.hash.slice(7)) realMenu(); else toast('视频找好了'); } catch (e) { const m = $('#yt-find-msg'); if (m) m.textContent = '没找成：' + e.message; else toast('没找成：' + e.message); el.disabled = false; } },
  ytreset: () => { st.suggest = null; save(); realMenu(); },
  scgen: async (d, el) => { const want = $('#sc-want').value.trim(); if (!want) return toast('先写一句你想练什么'); el.disabled = true; $('#sc-msg').textContent = 'AI 正在设计场景…'; try { await makeScenes(want); if (location.hash === '#/sim') simMenu(); else toast('场景设计好了'); } catch (e) { const m = $('#sc-msg'); if (m) m.textContent = '没设计成：' + e.message; else toast('没设计成：' + e.message); el.disabled = false; } },
  dkgen: async (d, el) => { const want = $('#dk-want').value.trim(); if (!want) return toast('先写一句你想补什么词'); el.disabled = true; $('#dk-msg').textContent = 'AI 正在出词，大约半分钟…'; try { const dk = await makeDeck(want); if (location.hash === '#/words') location.hash = '#/words/' + dk.id; else toast('新的一组词出好了'); } catch (e) { const m = $('#dk-msg'); if (m) m.textContent = '没出成：' + e.message; else toast('没出成：' + e.message); el.disabled = false; } },
  ncreate: async d => { const name = $('#nc-name').value.trim(), lang = $('#nc-lang').value, goal = $('#nc-goal').value.trim(); if (!name) return toast('给课程起个名字'); if (d.boot && !goal) return toast('写一下你的情况，AI 才知道搭什么内容');
    const id = 'c' + Date.now(); META.courses[id] = { id, name, lang, variant: $('#nc-var').value.trim() || undefined, about: goal ? goal.replace(/[。.]?$/, '。') : undefined, interests: goal }; saveMeta();
    await loadCourse(id); st.interests = goal; save(); location.hash = '#/home'; route(); if (d.boot) bootstrap(); },
  cdel: async () => { if (C.builtin || !confirm(`确定删除课程「${C.name}」和它的全部学习记录吗？这个操作无法撤销。`)) return; try { localStorage.removeItem(stKey(C)); } catch (e) { /* nothing stored */ } delete META.courses[C.id]; saveMeta(); await loadCourse('spanish-example'); location.hash = '#/home'; route(); },
  vshow: (d, el) => { V.show = !V.show; el.textContent = V.show ? '隐藏字幕' : '显示字幕'; drawLines(); },
  vzh: (d, el) => { V.zh = !V.zh; el.textContent = V.zh ? '隐藏中文' : '显示中文'; drawLines(); },
  vseek: d => { if (!ytp?.ready) return toast('视频还在加载，稍等再点'); V.hold = 0; ytp.seekTo(V.v.segs[+d.i].t, true); ytp.playVideo(); },
  vgloss: () => glossVideo(V.v.id, true),
  setbackend: d => { META.backend = d.k; saveMeta(); settings(); },
  saveint: () => { st.interests = $('#set-int').value.trim(); save(); toast('已保存'); },
  export: () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(st)], { type: 'application/json' })); a.download = `boricua-${dstr()}.json`; a.click(); },
  import: () => $('#imp').click(),
  reset: () => { if (confirm('确定清空全部学习记录吗？这个操作无法撤销。')) { st = blank(); indexWords(); save(); toast('已清空'); route(); } },
};
document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (el && ACT[el.dataset.act]) ACT[el.dataset.act](el.dataset, el, e); });
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('span[data-act][tabindex]')) { e.preventDefault(); e.target.click(); } if (e.key === 'Escape') closeSheet(); });

/* ---------- router ---------- */
function route() {
  closeSheet(); stopAudio(); clearInterval(ytStop); clearInterval(vFollow); if (rec) rec.abort(); document.body.classList.remove('focus', 'wide'); D = null; KC = null; V = null;
  const [path, qs] = (location.hash.slice(2) || 'home').split('?'), p = path.split('/'), q = new URLSearchParams(qs || '');
  const tab = { d: 'home', retry: 'home', read: 'home', settings: 'home', new: 'home', study: 'words' }[p[0]] || p[0];
  document.querySelectorAll('#tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === tab));
  if (p[0] === 'd') startDict(p[1], q);
  else if (p[0] === 'retry') startRetry();
  else if (p[0] === 'read') reader(p[1]);
  else if (p[0] === 'sim') p[1] ? simStart(p[1], p[2]) : simMenu();
  else if (p[0] === 'real') p[1] ? realView(p[1]) : realMenu();
  else if (p[0] === 'words') p[1] ? deckView(p[1]) : wordsMenu();
  else if (p[0] === 'study') study();
  else if (p[0] === 'settings') settings();
  else if (p[0] === 'new') newCourse();
  else home();
  scrollTo(0, 0);
}
window.addEventListener('hashchange', route);
document.addEventListener('input', e => { if (e.target.id !== 'spd') return; META.rate = +e.target.value; $('#spdv').textContent = META.rate.toFixed(2) + '×'; player.playbackRate = META.rate; ytRate(); try { localStorage.setItem(MKEY, JSON.stringify(META)); } catch (err) { /* keeps working without storage */ } });
document.addEventListener('change', async e => { if (e.target.id !== 'course') return; const v = e.target.value; if (v === '__new') { drawTop(); location.hash = '#/new'; return; } await loadCourse(v); if (location.hash === '#/home') route(); else location.hash = '#/home'; });
(async function init() {
  const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
  const [keys, ping] = await Promise.all([getJ('audio/index.json'), isLocal ? getJ('/api/ping') : null]);
  if (Array.isArray(keys)) AUDIOKEYS = new Set(keys); if (ping?.ok) LOCAL = ping;
  if (LOCAL.ok) { const remote = await getJ('/api/state?c=_meta'); if (remote?.t > META.t) Object.assign(META, remote); }
  await loadCourse(META.cur);
  if (C.dir && !DATA.readings.length && !DATA.decks.length) toast('这门课程的内容没加载出来，请检查网络后刷新');
  route();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
