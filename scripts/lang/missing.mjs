// What still shows in English, per language: node scripts/lang/missing.mjs [code]
// Reads the live listings with the app's public key. Add the translations with
//   node scripts/lang/missing.mjs --add <code> [--site] < file.json    ({ "English": "translated", ... })
// --site is for the website's own sentences (words/site), which the app never shows, and --head for the
// titles and descriptions only search engines see (words/head; seven languages have pages of their own).
// This lists the listings' words. For every line still English on the website's pages, titles included:
//   node scripts/lang/pages.mjs <a fresh copy of the site, in a folder outside the repo> --missing
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { contentWords } from './content.mjs';
import { LANGUAGES } from './languages.mjs';

const fileOf = (code, site) => fileURLToPath(new URL(`words/${site ? `${site}/` : ''}${code}.json`, import.meta.url));
const load = (code, site) => (existsSync(fileOf(code, site)) ? JSON.parse(readFileSync(fileOf(code, site), 'utf8')) : {});
const gaps = (s) => (s.match(/\{\d\}|<\/?\d+\/?>/g) ?? []).sort().join();
const args = process.argv.slice(2);

if (args[0] === '--add') {
  const site = args.includes('--site') ? 'site' : args.includes('--head') && 'head';
  const words = load(args[1], site);
  let n = 0;
  for (const [en, to] of Object.entries(JSON.parse(readFileSync(0, 'utf8')))) {
    if (!to?.trim() || gaps(en) !== gaps(to)) console.error('Left out, its gaps don’t match:', en);
    else (words[en] = to.trim()), n++;
  }
  writeFileSync(fileOf(args[1], site), JSON.stringify(words, null, 0).replace(/","/g, '",\n"').replace('{"', '{\n"').replace(/"}$/, '"\n}\n'));
  console.log(`${args[1]}: ${n} added, ${Object.keys(words).length} in all`);
} else {
  const { table } = await import('./supabase.mjs');
  const [places, areas, categories, events, bigEvents, guides, bigDays] = await Promise.all(['places', 'areas', 'categories', 'events', 'big_events', 'guides', 'big_days'].map(table));
  const today = new Date(Date.now() + 10 * 3600e3).toISOString().slice(0, 10);
  const shown = (p) => p.published !== false;
  const want = contentWords({ places: places.filter(shown), areas, categories, events: events.filter(shown), bigEvents: bigEvents.filter(shown), guides: guides.filter(shown), bigDays }, today);
  const all = new Set(want);
  const packs = LANGUAGES.map((l) => [l.code, load(l.code)]);
  // The app's own wording isn't in Supabase, so a phrase any language has is wanted in them all.
  for (const [, w] of packs) for (const k of Object.keys(w)) if (!want.includes(k)) all.add(k);
  const siteAll = new Set(LANGUAGES.flatMap((l) => Object.keys(load(l.code, 'site'))));
  for (const [code, words] of packs) {
    if (args[0] && !args[0].startsWith('--') && args[0] !== code) continue;
    const gone = [...all].filter((s) => !(s in words) && !/^[\d\s:.,–-]+$/.test(s));
    console.log(`## ${code}: ${gone.length} missing`);
    gone.forEach((s) => console.log(JSON.stringify(s)));
    const own = [...siteAll].filter((s) => !(s in load(code, 'site')));
    if (own.length) console.log(`## ${code}, website only: ${own.length} missing`);
    own.forEach((s) => console.log(JSON.stringify(s)));
  }
}
