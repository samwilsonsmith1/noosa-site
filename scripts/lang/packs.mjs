// Makes the file each language is read from, for the app and for this website: lang/<code>.json,
// with lang/index.json listing the languages there are and which version is current (the app offers
// what's in that list, so a new language needs no app update). Called by build-pages.mjs, so names kept
// as they are (places, photo titles) follow the listings by themselves.
//
// The words themselves are in words/<code>.json, English to translated, {0} for a gap. To see
// what's missing: node scripts/lang/missing.mjs. Anything missing shows in English.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { keepNames } from './content.mjs';
import { findWords } from './find.mjs';
import { LANGUAGES } from './languages.mjs';

const hash = (x) => createHash('sha1').update(JSON.stringify(x)).digest('hex').slice(0, 10);

/** Day and month names and how a date is put together, from the language itself (Intl), never by hand. */
export function datesOf(locale) {
  const utc = (y, m, d) => new Date(Date.UTC(y, m, d));
  const part = (date, options, type) => new Intl.DateTimeFormat(locale, { timeZone: 'UTC', ...options }).formatToParts(date).find((p) => p.type === type)?.value ?? '';
  const days = [...Array(7).keys()].map((i) => utc(2023, 0, 1 + i)); // 1 Jan 2023 was a Sunday
  const months = [...Array(12).keys()].map((i) => utc(2023, i, 11));
  const cap = (s) => s;
  const alone = (date, options, type) => cap(part(date, options, type));
  const shape = (options, names) =>
    new Intl.DateTimeFormat(locale, { timeZone: 'UTC', ...options })
      .formatToParts(utc(2023, 2, 15))
      .map((p) => (p.type === 'literal' ? p.value : names[p.type] ?? p.value))
      .join('');
  const s = 'short';
  const l = 'long';
  const out = {
    w: days.map((d) => alone(d, { weekday: s }, 'weekday')),
    W: days.map((d) => alone(d, { weekday: l }, 'weekday')),
    m: months.map((d) => alone(d, { month: s }, 'month')),
    M: months.map((d) => alone(d, { month: l }, 'month')),
    dm: months.map((d) => part(d, { day: 'numeric', month: s }, 'month')),
    dM: months.map((d) => part(d, { day: 'numeric', month: l }, 'month')),
    f: {
      wd: shape({ weekday: s, day: 'numeric' }, { weekday: '{w}', day: '{d}' }),
      dm: shape({ day: 'numeric', month: s }, { day: '{d}', month: '{m}' }),
      wdm: shape({ weekday: s, day: 'numeric', month: s }, { weekday: '{w}', day: '{d}', month: '{m}' }),
      dM: shape({ day: 'numeric', month: l }, { day: '{d}', month: '{M}' }),
      WdM: shape({ weekday: l, day: 'numeric', month: l }, { weekday: '{W}', day: '{d}', month: '{M}' }),
      My: shape({ month: l, year: 'numeric' }, { month: '{M}', year: '{y}' }),
    },
  };
  // Japanese and Chinese months are a number and 月, which Intl only writes beside a day or a year.
  if (out.f.dm.includes('月')) {
    out.m = out.M = months.map((_, i) => `${i + 1}月`);
    out.f.My = '{y}年{M}';
  }
  return out;
}

// "Good Friday 2026", over the look back on the public holiday pages.
const DAYS = ['New Year’s Day', 'Australia Day', 'Easter', 'Good Friday', 'Easter Saturday', 'Easter Sunday', 'Easter Monday', 'Anzac Day', 'Labour Day', 'King’s Birthday', 'Christmas Day', 'Boxing Day', 'New Year’s Eve'];
function dayYears(words) {
  const now = new Date().getUTCFullYear();
  const straight = Object.fromEntries(Object.entries(words).map(([k, v]) => [k.replace(/’/g, "'"), v]));
  const out = {};
  for (const day of DAYS) {
    const name = straight[day.replace(/’/g, "'")];
    if (name) for (let y = now - 2; y <= now + 1; y++) out[`${day} ${y}`] = /[가-힣]/.test(words.Today) ? `${y}년 ${name}` : /[一-龠]/.test(words.Today) ? `${y}年${name}` : `${name} ${y}`;
  }
  return out;
}

export function makePack(lang, given, keep) {
  const words = { ...dayYears(given), ...given };
  const pack = { lang: lang.code, v: '', words, keep, find: findWords(lang.code), ...(lang.dot ? {} : { comma: true }), ...(lang.stop !== undefined ? { stop: lang.stop, gap: lang.gap } : {}), dates: datesOf(lang.locale) };
  pack.v = hash(pack);
  return pack;
}

/** The languages with words, in the order of lang/index.json. */
export const langCodes = (root) => LANGUAGES.map((l) => l.code).filter((code) => existsSync(join(root, 'scripts/lang/words', `${code}.json`)));

/** Writes every pack that has words, and returns what was written. */
export function langPacks({ root, ...content }) {
  const out = join(root, 'lang');
  mkdirSync(join(out, 'site'), { recursive: true });
  const keep = keepNames(content, LANGUAGES);
  const index = {};
  const save = (file, text) => {
    if (!existsSync(file) || readFileSync(file, 'utf8') !== text) writeFileSync(file, text);
  };
  for (const lang of LANGUAGES) {
    const file = join(root, 'scripts/lang/words', `${lang.code}.json`);
    if (!existsSync(file)) continue;
    const pack = makePack(lang, JSON.parse(readFileSync(file, 'utf8')), keep);
    index[lang.code] = { v: pack.v, name: lang.name, english: lang.english };
    save(join(out, `${lang.code}.json`), JSON.stringify(pack));
    // Words only the website has, which the app never needs to download. A line with a link or bold
    // words in it is written with its tags numbered: "From the <1>Noosa App</1>, a free local guide".
    const site = join(root, 'scripts/lang/words/site', `${lang.code}.json`);
    if (existsSync(site)) {
      const words = { words: JSON.parse(readFileSync(site, 'utf8')) };
      index[lang.code].s = hash(words);
      save(join(out, 'site', `${lang.code}.json`), JSON.stringify(words));
    }
  }
  save(join(out, 'index.json'), JSON.stringify(index));
  return index;
}
