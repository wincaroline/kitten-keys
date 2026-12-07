#!/usr/bin/env node
// Validates every entry of the SONGS array in "index.html" against what the game can render and play.
// Usage: node check-songs.mjs ["path/to/index.html"] [song-id]
// Exit code 1 if any ERROR is found. WARN lines are arrangement hints, not failures.
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const file = process.argv[2] || resolve(here, '../../../../index.html');
const only = process.argv[3];
const html = readFileSync(file, 'utf8');

const start = html.indexOf('const SONGS = ');
const end = html.indexOf('\nconst $ = ', start);
if (start < 0 || end < 0) { console.error('ERROR: could not find the SONGS array'); process.exit(1); }
const src = html.slice(start, end);
const P = s => s.trim().split(/\s+/).map(x => x.split(',').map(Number));
let SONGS;
try { SONGS = new Function('P', src + '\nreturn SONGS;')(P); }
catch (e) { console.error('ERROR: SONGS does not parse: ' + e.message); process.exit(1); }

const DURS = [4, 3, 2, 1.5, 1, 0.5];
const NAMES = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const nm = m => NAMES[m % 12] + (Math.floor(m / 12) - 1);
const RANGE = { rh: [60, 72, 'piano right hand (C4–C5)'], lh: [36, 59, 'piano left hand (C2–B3)'], violin: [55, 83, 'violin first position (G3–B5)'] };
const KEYS = [36, 72]; // on-screen keyboard: C2..C5
let errors = 0, warns = 0;
const ids = new Set();

for (const s of SONGS) {
  if (only && s.id !== only) continue;
  const out = [];
  const err = m => { out.push('  ERROR ' + m); errors++; };
  const warn = m => { out.push('  WARN  ' + m); warns++; };

  for (const k of ['id', 'title', 'by', 'level', 'bpm', 'beats', 'bars', 'violin', 'rh', 'lh', 'lyrics', 'fingers', 'lfingers'])
    if (s[k] === undefined) err(`missing field "${k}"`);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s.id || '')) err(`id "${s.id}" must be kebab-case`);
  if (ids.has(s.id)) err(`duplicate id "${s.id}"`); ids.add(s.id);
  if (![2, 3, 4].includes(s.beats)) err(`beats must be 2, 3 or 4 (only x/4 time is drawn), got ${s.beats}`);
  if (!(s.bpm >= 40 && s.bpm <= 160)) err(`bpm ${s.bpm} outside the slider range 40–160`);
  const total = s.bars * s.beats;

  for (const p of ['rh', 'lh', 'violin']) {
    const list = s[p] || [];
    if (!list.length) { err(`${p} has no notes`); continue; }
    let prevEnd = 0;
    list.forEach((n, i) => {
      const [t, d, m] = n, at = `${p}[${i}] (bar ${Math.floor(t / s.beats) + 1}, ${nm(m)})`;
      if (n.length !== 3 || n.some(Number.isNaN)) return err(`${p}[${i}] is not "start,length,midi"`);
      if (!DURS.includes(d)) err(`${at}: length ${d} not drawable; use one of ${DURS.join(', ')}`);
      if (d > s.beats) err(`${at}: length ${d} longer than a ${s.beats}/4 bar`);
      if (Math.abs(t * 2 - Math.round(t * 2)) > 1e-9) err(`${at}: start ${t} not on an eighth-note grid`);
      if (t < prevEnd - 1e-9) err(`${at}: starts at ${t} before the previous note ends (${prevEnd}); each part is one note at a time, in order`);
      const bar0 = Math.floor(t / s.beats + 1e-9), barEnd = (bar0 + 1) * s.beats;
      if (t + d > barEnd + 1e-9) err(`${at}: crosses the barline at beat ${barEnd}; split it (ties are not drawn) or shorten it`);
      if (t + d > total + 1e-9) err(`${at}: ends after the last bar (${total} beats)`);
      if (d === 1.5 && Math.abs(t - Math.round(t)) > 1e-9) warn(`${at}: dotted quarter off the beat is hard to read`);
      const [lo, hi, label] = RANGE[p];
      if (m < lo || m > hi) (p === 'violin' && m < 55 ? err : warn)(`${at}: outside ${label}`);
      if (p !== 'violin' && (m < KEYS[0] || m > KEYS[1])) err(`${at}: outside the on-screen keyboard C2–C5, the key cannot light up`);
      prevEnd = t + d;
    });
    if (prevEnd < total - s.beats) warn(`${p} ends in bar ${Math.ceil(prevEnd / s.beats)} but the song has ${s.bars} bars`);

    // Accidentals: only sharps are drawn, once per bar, and naturals are never drawn.
    for (let b = 0; b < s.bars; b++) {
      const inBar = list.filter(n => n[0] >= b * s.beats - 1e-9 && n[0] < (b + 1) * s.beats - 1e-9);
      const sharps = new Set(inBar.filter(n => NAMES[n[2] % 12].includes('#')).map(n => n[2]));
      for (const m of sharps) if (inBar.some(n => n[2] === m - 1 && inBar.indexOf(n) > inBar.findIndex(x => x[2] === m)))
        err(`${p} bar ${b + 1}: ${nm(m - 1)} after ${nm(m)} in the same bar would read as sharp (no natural sign is drawn); move or respell`);
    }
  }

  // Level-1 piano and level-2 violin hints
  const rh = s.rh || [], lh = s.lh || [];
  const eighths = rh.filter(n => n[1] === 0.5).length;
  if (eighths > rh.length * 0.25) warn(`rh: ${eighths}/${rh.length} notes are eighths — a lot for piano level 1`);
  rh.forEach((n, i) => { if (i && Math.abs(n[2] - rh[i - 1][2]) > 7) warn(`rh[${i}] (bar ${Math.floor(n[0] / s.beats) + 1}): leap of ${Math.abs(n[2] - rh[i - 1][2])} semitones — large for level 1`); });
  for (let b = 0; b < s.bars; b++) { const c = lh.filter(n => Math.floor(n[0] / s.beats + 1e-9) === b).length; if (c > 2) warn(`lh bar ${b + 1}: ${c} notes — level 1 left hand should be 1–2 per bar`); }
  if (rh.some(n => NAMES[n[2] % 12].includes('#'))) warn('rh uses black keys; fine, but level 1 reads easiest in C or G major');

  // Lyrics: one token per rh note (empty token = no syllable), bars separated by "|"
  if (typeof s.lyrics === 'string' && s.lyrics !== '') {
    const barsTx = s.lyrics.split('|'), toks = barsTx.flatMap(b => b.split(' '));
    if (barsTx.length !== s.bars) warn(`lyrics have ${barsTx.length} "|"-separated bars, song has ${s.bars}`);
    if (toks.length !== rh.length) err(`lyrics have ${toks.length} syllables but rh has ${rh.length} notes — they are matched one-to-one`);
  }
  // Finger numbers: one per note (1 = thumb … 5 = little finger), bars separated by "|".
  // fingers = right hand (rh), lfingers = left hand (lh). An empty bar (no notes) stays empty: "|5|2".
  for (const [key, part, list] of [['fingers', 'rh', rh], ['lfingers', 'lh', lh]]) {
    if (typeof s[key] !== 'string') continue;
    const barsF = s[key].split('|'), f = barsF.flatMap(b => b.trim().split(/\s+/)).filter(x => x !== '');
    if (barsF.length !== s.bars) warn(`${key} have ${barsF.length} "|"-separated bars, song has ${s.bars}`);
    if (f.length !== list.length) err(`${key} have ${f.length} numbers but ${part} has ${list.length} notes — they are matched one-to-one`);
    f.forEach((x, i) => { if (!/^[1-5]$/.test(x)) err(`${key}[${i}] is "${x}" — must be 1 to 5`); });
    // Only quick notes matter here: on long notes (a half note or more) there is time to move the hand.
    list.forEach((n, i) => {
      if (!i || i >= f.length || list[i - 1][1] >= 2) return;
      const step = Math.abs(n[2] - list[i - 1][2]);
      if (step && step <= 2 && f[i] === f[i - 1]) warn(`${part}[${i}] (bar ${Math.floor(n[0] / s.beats) + 1}): finger ${f[i]} plays two neighbouring notes in a row`);
    });
  }
  if (s.bars % 4) warn(`${s.bars} bars is not a multiple of 4; the last line of music will be short`);

  console.log(`${s.id}: ${out.length ? '\n' + out.join('\n') : 'OK'}`);
}
console.log(`\n${errors} error(s), ${warns} warning(s)`);
process.exit(errors ? 1 : 0);
