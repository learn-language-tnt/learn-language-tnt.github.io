#!/usr/bin/env node
// Validate content files. Usage: node tools/validate.mjs <file.json>...   or   node tools/validate.mjs --course <folder>   (no args = spanish-example)
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
let files = process.argv.slice(2);
if (!files.length || files[0] === '--course') {
  const course = files[1] || 'spanish-example'; files = [];
  for (const d of [`${course}/readings`, `${course}/vocab`])
    for (const f of fs.readdirSync(path.join(root, d))) if (f.endsWith('.json')) files.push(path.join(root, d, f));
}
const TOK = /[\p{L}\p{M}]+/gu;
const POS = new Set(['n', 'v', 'adj', 'adv', 'prep', 'conj', 'pron', 'phrase', 'interj']);
let bad = 0;
for (const f of files) {
  const errs = [];
  let j;
  try { j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { console.log(`FAIL ${f}: invalid JSON: ${e.message}`); bad++; continue; }
  const base = path.basename(f, '.json');
  if (j.id !== base) errs.push(`id "${j.id}" != filename "${base}"`);
  if (f.includes('readings')) {
    for (const k of ['topic', 'title', 'title_zh', 'intro_zh']) if (!j[k] || typeof j[k] !== 'string') errs.push(`missing ${k}`);
    if (![1, 2, 3].includes(j.level)) errs.push('level must be 1|2|3');
    if (!['story', 'dialogue'].includes(j.type)) errs.push('type must be story|dialogue');
    const S = j.sentences || [];
    if (S.length < 10 || S.length > 24) errs.push(`sentence count ${S.length} out of range`);
    const g = j.gloss || {};
    const missing = new Set();
    S.forEach((s, i) => {
      for (const k of ['es', 'zh', 'note']) if (!s[k] || typeof s[k] !== 'string') errs.push(`sentence ${i}: missing ${k}`);
      if (j.type === 'dialogue' && !s.sp) errs.push(`sentence ${i}: dialogue needs sp`);
      for (const t of (s.es || '').match(TOK) || []) if (!g[t.toLowerCase()]) missing.add(t.toLowerCase());
    });
    if (missing.size) errs.push(`gloss missing for: ${[...missing].join(', ')}`);
    for (const [k, v] of Object.entries(g)) {
      if (k !== k.toLowerCase()) errs.push(`gloss key not lowercase: ${k}`);
      if (!Array.isArray(v) || v.length !== 3 || v.some(x => typeof x !== 'string' || !x)) errs.push(`gloss "${k}" must be [lemma, zh, en]`);
    }
    const text = S.map(s => s.es).join(' ').toLowerCase();
    for (const p of Object.keys(j.phrases || {})) if (!text.includes(p.toLowerCase())) errs.push(`phrase "${p}" does not literally appear in text`);
    const Q = j.quiz || [];
    if (Q.length && Q.length !== 3) errs.push('quiz, when present, must have exactly 3 questions');
    Q.forEach((q, i) => {
      if (!q.q || !q.why) errs.push(`quiz ${i}: missing q/why`);
      if (!Array.isArray(q.options) || q.options.length !== 4) errs.push(`quiz ${i}: need 4 options`);
      if (!(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < 4)) errs.push(`quiz ${i}: bad answer index`);
    });
  } else {
    for (const k of ['title_zh', 'icon']) if (!j[k]) errs.push(`missing ${k}`);
    const W = j.words || [];
    if (W.length < 30 || W.length > 50) errs.push(`deck has ${W.length} words, need 30-50`);
    const seen = new Set();
    W.forEach((w, i) => {
      for (const k of ['es', 'zh', 'en', 'pos', 'ex', 'ex_zh']) if (!w[k] || typeof w[k] !== 'string') errs.push(`word ${i} (${w.es}): missing ${k}`);
      if (!POS.has(w.pos)) errs.push(`word ${i} (${w.es}): bad pos ${w.pos}`);
      if (seen.has(w.es)) errs.push(`duplicate word ${w.es}`);
      seen.add(w.es);
    });
  }
  if (errs.length) { bad++; console.log(`FAIL ${f}\n  - ` + errs.join('\n  - ')); } else console.log(`OK   ${path.relative(root, f)}`);
}
process.exit(bad ? 1 : 0);
