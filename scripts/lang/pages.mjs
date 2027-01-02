// The languages with pages of their own (Sam, 2 Jan 2027: German, then "do the same thing for all these
// languages" and Spanish): https://noosaapp.com.au/de/ has every page in German, and so on, for Google
// and anyone else who reads a page without running its scripts.
//
//   node scripts/lang/pages.mjs <folder the site was gathered in>
//
// The workflow runs it on the gathered site just before it's published, every time, so a German page is
// never older than its English one. Nothing it makes is saved in the repo: change the English page, or
// the words (words/de.json, words/site/de.json), never a page under de/. The photos, scripts and fonts are
// the English site's own; only the pages are new.
//
// The words are swapped by js/lang.js itself, the same as in a visitor's browser. What only Google and a
// shared link see (titles and descriptions) is in words/head/<code>.json. What's still English:
//   node scripts/lang/pages.mjs <folder> --missing
// To add a language: put it in PAGES_IN with its folder. Each is about as big as all the English pages
// together (27 MB on 2 Jan 2027), and GitHub allows 1 GB for the whole site.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANGUAGES } from './languages.mjs';
import { asDocument, decode, parsePage, rawText } from './page-dom.mjs';

const PAGES_IN = { de: 'de', fr: 'fr', nl: 'nl', it: 'it', es: 'es', sv: 'sv', 'zh-Hans': 'zh' };
// --in=de does one of them, for a quick look.
const CODES = Object.keys(PAGES_IN).filter((c) => !process.argv.some((a) => a.startsWith('--in=') && a !== `--in=${c}`));
const OWN = CODES.map((c) => (PAGES_IN[c] === c ? c : `${c}:${PAGES_IN[c]}`)).join(' ');
// A page with more than this share of its letters still in English (a guide that went up today) opens as
// usual, but search engines are sent to the English one till its words are in. Then it sorts itself out.
const MOST_ENGLISH = 0.2;
const SITE = 'https://noosaapp.com.au';
const site = resolve(process.argv[2] ?? '');
const asked = process.argv.includes('--missing');
if (!process.argv[2] || !existsSync(join(site, 'sitemap.xml'))) throw new Error('Which folder is the site in? node scripts/lang/pages.mjs _site');

const read = (path) => readFileSync(join(site, path), 'utf8');
const attr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const fileOf = (path) => join(site, path.slice(1), 'index.html');

// ---------------------------------------------------------------- which pages

const paths = [];
(function look(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory() && !['img', 'video', 'fonts', 'js', 'lang', ...Object.values(PAGES_IN)].includes(e.name) && !e.name.startsWith('.')) look(join(dir, e.name));
    else if (e.name === 'index.html') paths.push(`/${relative(site, dir).split('\\').join('/')}/`.replace('//', '/'));
  }
})(site);
paths.sort();
const english = new Map();
const only = new Set();
for (const path of paths) {
  const source = read(`${path}index.html`);
  // The privacy policy and the terms, whose English is the one that counts.
  if (!source.includes('js/lang.js')) {
    only.add(path);
    continue;
  }
  try {
    parsePage(source);
    english.set(path, source);
  } catch (e) {
    // Left in English, and linked to in English, till its page is put right.
    only.add(path);
    console.log(`::warning::${path} has no page of its own in other languages: ${e.message}`);
  }
}

// ---------------------------------------------------------------- the translator, js/lang.js's own

const core = { NoosaLang: undefined };
new Function('window', read('js/lang-core.js'))(core);
/** js/lang.js run for one language, as if on a page of it: gives its `start`. */
function starterFor(code, doc) {
  let start;
  const made = new Map();
  const w = {
    noosaMake: (x) => (start = x),
    NoosaLang: { makeTranslator: (pack) => made.get(code) ?? made.set(code, core.NoosaLang.makeTranslator(pack)).get(code) },
  };
  const d = new Proxy({}, { get: (_, k) => doc.now[k], set: (_, k, v) => ((doc.now[k] = v), true) });
  doc.now = { currentScript: { dataset: { root: '/', own: OWN, only: [...only].join(' ') } }, documentElement: { dataset: {} } };
  class Watch {
    observe() {}
    takeRecords() {}
  }
  new Function('window', 'document', 'navigator', 'location', 'MutationObserver', read('js/lang.js'))(w, d, { language: code, languages: [code] }, { pathname: `/${PAGES_IN[code]}/` }, Watch);
  return { start: (...given) => start(...given), w };
}

// ---------------------------------------------------------------- one page

const ABSOLUTE = /^(?:[a-z][a-z\d+.-]*:|\/|#|\?|$)/i;
/** "img/a.jpg" on the front page is "/img/a.jpg" from anywhere. */
function fromTop(page, path) {
  const abs = (to) => (ABSOLUTE.test(to) ? to : new URL(to, SITE + path).href.slice(SITE.length));
  const urls = (css) => css.replace(/url\((['"]?)([^)'"]+)\1\)/g, (_, q, to) => `url(${q}${abs(to)}${q})`);
  for (const e of page.root.all()) {
    for (const name of ['href', 'src', 'poster', 'data-src', 'data-trip', 'data-touch', 'data-google', 'data-look']) {
      const to = e.getAttribute(name);
      // The scripts' own are from data-root, and stay so.
      if (to && !(e.name === 'script' && name.startsWith('data-'))) e.setAttribute(name, abs(to));
    }
    for (const name of ['srcset', 'imagesrcset']) {
      const list = e.getAttribute(name);
      if (list) e.setAttribute(name, list.split(/,\s+/).map((one) => one.trim().replace(/^\S+/, abs)).join(', '));
    }
    if (e.getAttribute('style')?.includes('url(')) e.setAttribute('style', urls(e.getAttribute('style')));
    if (e.name === 'style' && e.inner.includes('url(')) setRaw(e, urls(e.inner));
  }
}
const setRaw = (e, raw) => e.replaceChildren(rawText(raw));

/** Keeps what the page says, so js/lang.js can tell it from what the other scripts add in English. */
const SAID = `<script>(function(s,w,n){while(n=w.nextNode())s.push(n.data.trim());document.querySelectorAll('[aria-label],[placeholder],[title],[alt]').forEach(function(e){['aria-label','placeholder','title','alt'].forEach(function(a){if(e.hasAttribute(a))s.push(e.getAttribute(a).trim())})})})(window.noosaSaid=[document.title],document.createTreeWalker(document.body,4))</script>\n`;

const SENTENCES = /(?<=[.!?]) (?=[A-Z0-9"'$])/;
/** "Noosa的What's open on Australia Day": a pattern that fitted round words nobody has written yet. */
const LEFT = /(?<![\p{L}'’])(the|and|with|what['’]?s|where|which|from|who|how|when)(?![\p{L}'’])/giu;
function half(out, s, kit) {
  if (kit.app.keep.includes(s)) return false;
  const bare = (x) => x.replace(/’/g, "'");
  let left = bare(out).replace(/fish and chips/gi, '');
  for (const n of kit.app.keep) if (n.includes(' ') && left.includes(bare(n))) left = left.split(bare(n)).join(' ');
  if ((left.match(LEFT) ?? []).length > 1) return true;
  // Or four plain English words in a row.
  const said = bare(s).split(/\s+/);
  return said.some((_, i) => said.slice(i, i + 4).length === 4 && said.slice(i, i + 4).every((x) => /^[a-z']+,?$/.test(x)) && left.includes(said.slice(i, i + 4).join(' ')));
}

/** The sentences in it that aren't known, so one line in the words does for all the places. */
function unknown(s, t, kit) {
  const bits = s.split(SENTENCES);
  const fine = (x) => t.sure(x) !== undefined && !half(t.sure(x), x, kit);
  const out = [];
  for (let i = 0; i < bits.length; i++) {
    let end = bits.length;
    while (end > i && !fine(bits.slice(i, end).join(' '))) end--;
    if (end > i) i = end - 1;
    else out.push(bits[i]);
  }
  return out;
}

const headOf = (page, name, key = 'name') => page.head.querySelectorAll('meta').find((m) => m.getAttribute(key) === name);

function makePage(path, source, lang, kit) {
  const { code, locale } = lang;
  const dir = `/${PAGES_IN[code]}`;
  const page = parsePage(source);
  const url = `${SITE}${dir}${path}`;
  const has = (p) => english.has(p);
  fromTop(page, path);

  // What only the head says: looked up the same way as the page's own words.
  kit.doc.now = asDocument(page);
  kit.w.noosaMissed = new Set();
  const t = kit.start(code, kit.app, kit.site);
  const missed = kit.w.noosaMissed;
  const head = new Set();
  const cuts = new Map();
  const say = (s) => {
    if (cuts.has(s)) return cuts.get(s);
    // "Noosa Ultra-Trail, 20 March 2027; …" on the festivals page: each name as it is, each date in the language.
    const dated = s.includes('; ') && s.split(SENTENCES).map((x) => x.split('; ').map((y) => /^(.+), (\d[\w ]* \d{4})(\.?)$/.exec(y) ?? y));
    if (dated && dated.flat().some((x) => Array.isArray(x))) {
      const zh = code.startsWith('zh');
      return dated.map((x) => x.map((y) => (Array.isArray(y) ? `${y[1]}${zh ? '，' : ', '}${t(y[2])}${y[3] && (zh ? '。' : '.')}` : say(y))).join(zh ? '；' : '; ')).join(zh ? '' : ' ');
    }
    const sure = t.sure(s);
    if (sure !== undefined && !half(sure, s, kit)) return sure;
    if (kit.app.keep.includes(s)) return t(s);
    for (const x of unknown(s, t, kit)) head.add(x);
    // A sentence at a time, and one that's half done stays in English: search engines show it on its own.
    return s.split(SENTENCES).map((x) => (half(t(x), x, kit) ? x : t(x))).join(code.startsWith('zh') ? '' : ' ');
  };
  // js/lang.js has done the title, perhaps in part: again from the English, to know if it's whole.
  page.title.replaceChildren();
  const title = decode(/<title>([\s\S]*?)<\/title>/.exec(source)[1]);
  kit.doc.now.title = say(title);
  const meta = headOf(page, 'description');
  const full = meta?.getAttribute('data-full');
  if (full) {
    // Cut to fit a search result in English: translated whole, then cut again.
    const long = say(full);
    const cut = long.slice(0, MOST - 1);
    const words = long.length <= MOST ? long : `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:.–-]$/, '')}…`;
    const was = meta.getAttribute('content');
    cuts.set(was, words);
    meta.attrs.delete('data-full');
  }
  for (const [name, key] of [['description'], ['og:title', 'property'], ['og:description', 'property']]) {
    const m = headOf(page, name, key);
    if (m) m.setAttribute('content', say(m.getAttribute('content')));
  }
  headOf(page, 'og:url', 'property')?.setAttribute('content', url);
  headOf(page, 'og:locale', 'property')?.setAttribute('content', locale.replace('-', '_'));

  // What the page tells search engines about itself.
  for (const s of page.root.querySelectorAll('script[type="application/ld+json"]')) {
    const graph = JSON.parse(s.inner);
    const ours = (to) => {
      const m = typeof to === 'string' && to.startsWith(SITE) && /^(\/(?:[^?#]*\/)?)(#page)?$/.exec(to.slice(SITE.length));
      return m && has(m[1]) ? `${SITE}${dir}${m[1]}${m[2] ?? ''}` : to;
    };
    (function walk(o) {
      // Who we are and the app itself are the same whichever language they're read about in.
      const named = ['Person', 'Organization', 'WebSite'].includes(o['@type']);
      for (const [k, v] of Object.entries(o)) {
        if (v && typeof v === 'object') Array.isArray(v) ? v.forEach((x, i) => (x && typeof x === 'object' ? walk(x) : typeof x === 'string' && k === 'featureList' && (v[i] = say(x)))) : walk(v);
        else if (typeof v !== 'string') continue;
        else if (['name', 'description', 'text', 'servesCuisine'].includes(k) && !(named && k === 'name')) o[k] = say(v);
        else if (k === 'inLanguage' && !named) o[k] = code;
        else if (k === 'item' || (k === '@id' && v.endsWith('#page')) || k === 'mainEntityOfPage' || (k === 'url' && v === `${SITE}${path}` && !named)) o[k] = ours(v);
      }
    })(graph);
    setRaw(s, `\n${JSON.stringify(graph).replace(/</g, '\\u003c')}\n`);
  }

  page.html.setAttribute('lang', code);
  page.html.setAttribute('data-made', code);
  page.html.setAttribute('data-dir', dir);
  for (const s of page.root.querySelectorAll('script[data-root]')) s.setAttribute('data-root', '/');
  let html = page.root.html;
  const swap = (from, to) => {
    if (!from.test(html)) return false;
    html = html.replace(from, () => to);
    return true;
  };
  // Its words for the other scripts are always these, whatever the browser's own language.
  swap(/<script>\(function\(l,n,c\)\{[\s\S]*?<\/script>/, `<script>(function(c){function f(p){p=fetch('/lang/'+p+c+'.json');p.catch(function(){});return p}window.noosaWords={lang:c,app:f(''),site:f('site/')}})('${code}')</script>`);
  // Safari's banner opens the same page in the app, which knows the English address.
  html = html.replace("app-argument=' + location.href", `app-argument=' + location.href.replace('${dir}/', '/')`);
  const note = `<p>${kit.app.words[NOTE] ?? kit.site.words[NOTE] ?? NOTE}</p>`;
  const foot = page.root.querySelectorAll('div').find((e) => e.getAttribute('class') === 'foot-b');
  if (foot) html = html.replace(foot.html, () => foot.html.replace(/\s*<\/div>$/, (end) => `\n      ${note}${end}`));
  html = ownWords(html);
  // Before any other script has had a chance to add to it.
  if (!swap(/<\/footer>/, `</footer>\n${SAID}`)) throw new Error(`${path} has no footer`);
  const letters = (list) => list.reduce((n, s) => n + (s.match(/\p{L}/gu)?.length ?? 0), 0);
  const all = letters([words(parsePage(source).body)]);
  return { html, missed, head, share: letters([...missed]) / all };
}
const words = (e) => (e.name === 'script' || e.name === 'style' || e.name === 'svg' ? '' : e.childNodes.map((c) => (c.nodeType === 3 ? c.data : c.nodeType === 1 ? words(c) : '')).join(' '));
const MOST = 160; // letters of a description a search result shows
const NOTE = 'Translated from English by computer, so some of it may read oddly. For anything about safety, go by the signs, the flags and the lifeguards. If the two differ, the English is the one to trust.';

/** The languages a page is in, for search engines: every version names them all. */
const ready = new Map([...english.keys()].map((path) => [path, []]));
const others = (path) => (ready.get(path).length ? ['en', ...ready.get(path), 'x-default'].map((c) => `\n<link rel="alternate" hreflang="${c}" href="${SITE}${PAGES_IN[c] ? `/${PAGES_IN[c]}` : ''}${path}">`).join('') : '');
const CANONICAL = /<link rel="canonical"[^>]*>/;
/** js/lang.js hears which languages have pages, and which pages are only in English, from its own tag. */
const ownWords = (html) => html.replace(/(<script[^>]*\bsrc="\/?js\/lang\.js[^"]*")/, (tag) => `${tag} data-own="${OWN}" data-only="${[...only].join(' ')}"`);

// ---------------------------------------------------------------- all of them

const json = (path) => (existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {});
const made = [];
for (const code of CODES) {
  const lang = LANGUAGES.find((l) => l.code === code);
  const dir = `/${PAGES_IN[code]}`;
  rmSync(join(site, dir), { recursive: true, force: true });
  const app = JSON.parse(read(`lang/${code}.json`));
  const own = JSON.parse(read(`lang/site/${code}.json`));
  const heads = json(fileURLToPath(new URL(`words/head/${code}.json`, import.meta.url)));
  const doc = { now: undefined };
  const { start, w } = starterFor(code, doc);
  // A sentence with a link in it is one line with its tags numbered; search engines get it without them.
  const bare = (s) => s.replace(/<\/?\d+\/?>/g, '').trim();
  for (const [en, to] of Object.entries(own.words)) if (/<\d/.test(en) && /\S \S/.test(bare(en))) heads[bare(en)] ??= bare(to);
  // And an answer without the "read more" link at its end.
  const more = /(?<=[.?!。？！])\s*<1>[^<]*<\/1>[.。]?$/;
  for (const [en, to] of Object.entries(own.words)) if (more.test(en) && more.test(to) && bare(en.replace(more, ''))) heads[bare(en.replace(more, ''))] ??= bare(to.replace(more, ''));
  const kit = { doc, w, start, app, site: { ...own, words: { ...heads, ...own.words } } };
  const gone = new Map();
  const held = [];
  let bytes = 0;
  for (const [path, source] of english) {
    const { html, missed, head, share } = makePage(path, source, lang, kit);
    if (share > MOST_ENGLISH) held.push(`${path} ${Math.round(share * 100)}%`);
    else ready.get(path).push(code);
    made.push({ code, path, html });
    bytes += Buffer.byteLength(html);
    for (const [where, list] of [['page', missed], ['head', head]]) for (const s of list) gone.set(`${where}\t${s}`, [...(gone.get(`${where}\t${s}`) ?? []), path]);
  }
  console.log(`${code}: ${english.size} pages, ${(bytes / 1e6).toFixed(1)} MB in ${dir}/. ${gone.size} lines still have some English in them.${held.length ? ` Mostly English, so not for search engines yet: ${held.join(', ')}` : ''}`);
  if (asked) for (const [s, on] of [...gone].sort((a, b) => b[1].length - a[1].length)) console.log(`${code}\t${on.length}\t${on[0]}\t${s}`);
}
for (const { code, path, html } of made) {
  const file = fileOf(`/${PAGES_IN[code]}${path}`);
  const own = ready.get(path).includes(code);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html.replace(CANONICAL, () => `<link rel="canonical" href="${SITE}${own ? `/${PAGES_IN[code]}` : ''}${path}">${own ? others(path) : ''}`));
}

const plain = (html) => html.replace(/(<meta name="description" content="[^"]*") data-full="[^"]*"/, '$1');
// The English pages name the others too, and their language switch knows where to go.
for (const [path, source] of english) writeFileSync(fileOf(path), ownWords(plain(source).replace(CANONICAL, (tag) => tag + others(path))));
for (const path of ['404.html', ...[...only].map((p) => `${p.slice(1)}index.html`)]) if (existsSync(join(site, path))) writeFileSync(join(site, path), ownWords(plain(read(path))));

// The sitemap, and the list of changed pages for the other search engines (see the workflow).
const map = read('sitemap.xml');
writeFileSync(
  join(site, 'sitemap.xml'),
  map.replace(/[ \t]*<url>[\s\S]*?<\/url>\n?/g, (entry) => {
    const path = /<loc>https:\/\/noosaapp\.com\.au(\/[^<]*)<\/loc>/.exec(entry)?.[1];
    return entry + ((ready.get(path) ?? []).map((c) => entry.replace(`${SITE}${path}`, `${SITE}/${PAGES_IN[c]}${path}`)).join(''));
  }),
);
if (process.env.CHANGED_FILE && existsSync(process.env.CHANGED_FILE)) {
  const changed = readFileSync(process.env.CHANGED_FILE, 'utf8').split('\n').filter(Boolean);
  writeFileSync(process.env.CHANGED_FILE, changed.flatMap((p) => [p, ...(ready.get(p) ?? []).map((c) => `/${PAGES_IN[c]}${p}`)]).join('\n'));
}
