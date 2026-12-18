#!/usr/bin/env node
// Bundle <course>/readings/*.json + <course>/vocab/*.json into <course>/content.json
// Usage: node tools/build.mjs [course-folder]   (default: spanish-example)
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const course = process.argv[2] || 'spanish-example';
const L = '\\p{L}\\p{M}';
const DECK_ORDER = ['core-verbos-1', 'viaje-aeropuerto', 'frases-conversacion', 'comida-restaurante', 'core-adjetivos-1',
  'viaje-transporte', 'boricua-jerga', 'core-conectores', 'viaje-hotel', 'comida-ingredientes', 'core-verbos-2', 'playa-mar',
  'core-tiempo', 'comida-bebidas', 'compras-dinero', 'gente-familia', 'ciudad-lugares', 'core-adjetivos-2', 'naturaleza-clima',
  'sentimientos-opiniones', 'cuerpo-salud', 'core-verbos-3', 'musica-fiesta', 'casa-objetos', 'emergencias',
  'tecnologia-trabajo', 'deportes', 'historia-cultura'];
const TOPIC_ORDER = ['viaje', 'comida', 'vida', 'musica', 'naturaleza', 'historia'];
const read = d => fs.readdirSync(path.join(root, d)).filter(f => f.endsWith('.json')).map(f => JSON.parse(fs.readFileSync(path.join(root, d, f), 'utf8')));
const rank = (arr, x) => { const i = arr.indexOf(x); return i < 0 ? 999 : i; };
const decks = read(`${course}/vocab`).sort((a, b) => rank(DECK_ORDER, a.id) - rank(DECK_ORDER, b.id) || a.id.localeCompare(b.id));
const seen = new Set(); let dropped = 0;
for (const d of decks) d.words = d.words.filter(w => { const k = w.es.toLowerCase().trim(); if (seen.has(k)) { dropped++; console.log('dup dropped:', w.es, 'in', d.id); return false; } seen.add(k); return true; });
const readings = read(`${course}/readings`).sort((a, b) => a.level - b.level || a.id.slice(-20).localeCompare(b.id.slice(-20)));
// interleave topics inside each level so the path feels varied
const out = [];
for (const lv of [1, 2, 3]) {
  const byT = {}; for (const r of readings.filter(r => r.level === lv)) (byT[r.topic] ||= []).push(r);
  const ts = Object.keys(byT).sort((a, b) => rank(TOPIC_ORDER, a) - rank(TOPIC_ORDER, b));
  for (const t of ts) byT[t].sort((a, b) => a.id.localeCompare(b.id));
  for (let i = 0; ts.some(t => byT[t][i]); i++) for (const t of ts) if (byT[t][i]) out.push(byT[t][i]);
}
// word forms (conjugations, plurals…) and multi-word phrases met in the readings become study items of their own
const forms = new Map(), phrases = new Map();
for (const r of out) {
  const find = t => r.sentences.find(s => s.es.toLowerCase().match(new RegExp(`(^|[^${L}])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^${L}])`, 'u')));
  for (const [f, g] of Object.entries(r.gloss)) {
    const lemma = g[0].replace(/^(el|la|los|las)\s+/i, '').toLowerCase();
    if (lemma === f || forms.has(f) || f.length < 3 || /^\p{Lu}/u.test(g[0])) continue;
    const s = find(f); if (s) forms.set(f, { es: f, zh: g[1], en: g[2], lemma: g[0], ex: s.es, ex_zh: s.zh });
  }
  for (const [p, zh] of Object.entries(r.phrases || {})) { const k = p.toLowerCase(); if (phrases.has(k)) continue; const s = find(k); phrases.set(k, { es: p, zh, ex: s?.es || '', ex_zh: s?.zh || '' }); }
}
const content = { built: new Date().toISOString().slice(0, 10), decks, readings: out, forms: [...forms.values()], phrases: [...phrases.values()] };
fs.writeFileSync(path.join(root, course, 'content.json'), JSON.stringify(content));
console.log(`forms ${forms.size}, phrases ${phrases.size}, decks ${decks.length}, words ${seen.size} (dropped ${dropped}), readings ${out.length}, bytes ${fs.statSync(path.join(root, course, 'content.json')).size}`);
