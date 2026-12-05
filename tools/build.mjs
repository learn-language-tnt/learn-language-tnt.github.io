#!/usr/bin/env node
// Bundle data/readings/*.json + data/vocab/*.json into data/content.json
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DECK_ORDER = ['core-verbos-1', 'viaje-aeropuerto', 'frases-conversacion', 'comida-restaurante', 'core-adjetivos-1',
  'viaje-transporte', 'boricua-jerga', 'core-conectores', 'viaje-hotel', 'comida-ingredientes', 'core-verbos-2', 'playa-mar',
  'core-tiempo', 'comida-bebidas', 'compras-dinero', 'gente-familia', 'ciudad-lugares', 'core-adjetivos-2', 'naturaleza-clima',
  'sentimientos-opiniones', 'cuerpo-salud', 'core-verbos-3', 'musica-fiesta', 'casa-objetos', 'emergencias',
  'tecnologia-trabajo', 'deportes', 'historia-cultura'];
const TOPIC_ORDER = ['viaje', 'comida', 'vida', 'musica', 'naturaleza', 'historia'];
const read = d => fs.readdirSync(path.join(root, d)).filter(f => f.endsWith('.json')).map(f => JSON.parse(fs.readFileSync(path.join(root, d, f), 'utf8')));
const rank = (arr, x) => { const i = arr.indexOf(x); return i < 0 ? 999 : i; };
const decks = read('data/vocab').sort((a, b) => rank(DECK_ORDER, a.id) - rank(DECK_ORDER, b.id) || a.id.localeCompare(b.id));
const seen = new Set(); let dropped = 0;
for (const d of decks) d.words = d.words.filter(w => { const k = w.es.toLowerCase().trim(); if (seen.has(k)) { dropped++; console.log('dup dropped:', w.es, 'in', d.id); return false; } seen.add(k); return true; });
const readings = read('data/readings').sort((a, b) => a.level - b.level || a.id.slice(-20).localeCompare(b.id.slice(-20)));
// interleave topics inside each level so the path feels varied
const out = [];
for (const lv of [1, 2, 3]) {
  const byT = {}; for (const r of readings.filter(r => r.level === lv)) (byT[r.topic] ||= []).push(r);
  const ts = Object.keys(byT).sort((a, b) => rank(TOPIC_ORDER, a) - rank(TOPIC_ORDER, b));
  for (const t of ts) byT[t].sort((a, b) => a.id.localeCompare(b.id));
  for (let i = 0; ts.some(t => byT[t][i]); i++) for (const t of ts) if (byT[t][i]) out.push(byT[t][i]);
}
const content = { built: new Date().toISOString().slice(0, 10), decks, readings: out };
fs.writeFileSync(path.join(root, 'data/content.json'), JSON.stringify(content));
console.log(`decks ${decks.length}, words ${seen.size} (dropped ${dropped}), readings ${out.length}, bytes ${fs.statSync(path.join(root, 'data/content.json')).size}`);
