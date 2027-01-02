// The site in other languages (Sam, 2 Jan 2027: "make the Noosa app in every single language").
// Every page is written in English. For a visitor whose browser is set to a language we have, or
// who picks one at the foot of the page, this swaps the words as they're drawn, and anything the
// other scripts add later. The words are the app's own (lang/<code>.json) plus the few only the
// site has (lang/site/<code>.json), both made by scripts/lang from its words/ folder; the
// translator is js/lang-core.js. Words it doesn't know stay in English.
//
// An English visitor downloads none of that. The pick is kept in the visitor's own browser.
//
// The languages with pages of their own (German under /de/ and so on) are made from the English ones as the site is
// published (scripts/lang/pages.mjs), with the swapping below, so the two always read the same. On
// one of those this only does what the other scripts add, and keeps links in that language.
(() => {
  const d = document;
  const w = window;
  const me = d.currentScript;
  const root = (me && me.dataset.root) || '/';
  const KEY = 'noosa-lang';
  const memory = (kind, key, value) => {
    try {
      const box = w[kind];
      if (value === undefined) return box.getItem(key);
      box.setItem(key, value);
    } catch {
      // No storage here: the page still works, the pick just isn't remembered.
    }
    return null;
  };
  // The app's spelling of a language: Norwegian is "no" or "nb", Chinese goes by its script.
  const SAME = { no: 'nb', nn: 'nb', iw: 'he', in: 'id', tl: 'fil' };
  function match(locale, codes) {
    const low = String(locale).toLowerCase();
    const base = low.split(/[-_]/)[0];
    if (base === 'en') return 'en';
    if (base === 'zh') return codes.find((c) => c === (/hant|tw|hk|mo/.test(low) ? 'zh-Hant' : 'zh-Hans'));
    const want = SAME[base] || base;
    return codes.find((c) => c.toLowerCase() === low) || codes.find((c) => c.split('-')[0] === want);
  }
  // A page with its language in its address is always in that language, whatever was picked before.
  // data-own is "de fr zh-Hans:zh": the languages, and the folder where it isn't the same.
  const OWN = new Map((me && me.dataset.own ? me.dataset.own : '').split(' ').filter(Boolean).map((c) => [c.split(':')[0], `/${c.split(':').pop()}`]));
  const here = [...OWN.keys()].find((c) => location.pathname.startsWith(`${OWN.get(c)}/`));
  const made = d.documentElement.dataset.made; // its words are already in the page
  const ONLY = new Set(me && me.dataset.only ? me.dataset.only.split(' ') : []); // pages there are in English only
  const picked = here || memory('localStorage', KEY);
  const first = (navigator.languages && navigator.languages[0]) || navigator.language || 'en';
  const english = picked ? picked === 'en' : /^en\b/i.test(first);

  const json = (path, asked) => (asked || fetch(root + path)).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${path} ${r.status}`))));

  // ---------------------------------------------------------------- swapping the words

  // A line with a link or bold words in it is one sentence, so it's looked up whole: each tag is
  // a pair of marks (the words files write them <1>…</1>, in the order they come).
  const INLINE = new Set(['A', 'B', 'STRONG', 'EM', 'I', 'SPAN', 'TIME', 'SMALL', 'SUP', 'ABBR', 'BR', 'IMG', 'svg', 'MARK']);
  const SKIP = new Set(['SCRIPT', 'STYLE', 'svg', 'TEXTAREA', 'NOSCRIPT', 'IFRAME', 'CODE']);
  const SHOWN = ['aria-label', 'placeholder', 'title', 'alt'];
  const open = (n) => String.fromCharCode(0xe000 + n * 2);
  const close = (n) => String.fromCharCode(0xe001 + n * 2);
  const marks = (s) => s.replace(/<(\d+)\/>/g, (_, n) => open(+n) + close(+n)).replace(/<(\d+)>/g, (_, n) => open(+n)).replace(/<\/(\d+)>/g, (_, n) => close(+n));
  const LETTER = /[A-Za-zÀ-ɏ]/;

  /** /beaches/#main-beach -> /de/beaches/#main-beach, for a page of ours there is in that language. */
  function inLang(code, to) {
    const m = /^(\/(?:[^?#]*\/)?)([?#].*)?$/.exec(to);
    return !m || ONLY.has(m[1]) || [...OWN.values()].some((dir) => m[1].startsWith(`${dir}/`)) ? to : OWN.get(code) + to;
  }

  /** `ours` is what a page made in this language already says, so it's never looked up as if it were English. */
  function start(lang, app, site, ours) {
    const words = { ...app.words };
    for (const en in site.words) words[marks(en)] = marks(site.words[en]);
    const t = w.NoosaLang.makeTranslator({ ...app, words, keep: app.keep.concat(site.keep || []) });
    const missed = w.noosaMissed; // ours, while working on the words
    const miss = (s) => missed && missed.add(s.replace(/[\uE000-\uF8FF]/g, (c) => (c.charCodeAt(0) % 2 ? `</${(c.charCodeAt(0) - 0xe001) / 2}>` : `<${(c.charCodeAt(0) - 0xe000) / 2}>`)).replace(/<(\d+)><\/\1>/g, '<$1/>').replace(/\s+/g, ' ').trim());
    const done = new WeakMap(); // what we last wrote there, so our own words are never looked up again

    const empty = (e) => !LETTER.test(e.textContent) && !/\d/.test(e.textContent);
    const allInline = (e) => [...e.children].every((c) => INLINE.has(c.tagName) && (empty(c) || allInline(c)));
    const skipped = (e) => SKIP.has(e.tagName) || e.translate === false || e.isContentEditable;

    /** The line as one string, and the tags in it by number. */
    function read(e, tags = []) {
      let s = '';
      for (const c of e.childNodes) {
        if (c.nodeType === 3) s += c.data;
        else if (c.nodeType === 1) {
          const n = tags.push(c);
          s += open(n) + (empty(c) ? '' : read(c, tags).s) + close(n);
        }
      }
      return { s, tags };
    }
    /** Puts a translated line back, using the page's own tags. False when they don't add up. */
    function write(e, s, tags) {
      const stack = [{ n: 0, kids: [] }];
      const used = new Set();
      for (const bit of s.split(/([\uE000-\uF8FF])/)) {
        if (!bit) continue;
        const code = bit.length === 1 ? bit.charCodeAt(0) - 0xe000 : -1;
        if (code < 0 || code > 0x18ff) stack.at(-1).kids.push(bit);
        else if (code % 2 === 0) {
          const n = code / 2;
          if (!tags[n - 1] || used.has(n)) return false;
          used.add(n);
          stack.push({ n, kids: [] });
        } else {
          const top = stack.pop();
          if (!stack.length || top.n !== (code - 1) / 2) return false;
          stack.at(-1).kids.push(top);
        }
      }
      if (stack.length !== 1 || used.size !== tags.length) return false;
      const fill = (to, kids) => to.replaceChildren(...kids.map((k) => (typeof k === 'string' ? d.createTextNode(k) : (empty(tags[k.n - 1]) || fill(tags[k.n - 1], k.kids), tags[k.n - 1]))));
      fill(e, stack[0].kids);
      return true;
    }

    function text(node) {
      const s = node.data;
      if (done.get(node) === s || (ours && ours.has(s.trim())) || !(LETTER.test(s) || /\d/.test(s))) return;
      const was = t.sure(s);
      const out = was === undefined ? t(s) : was;
      if (was === undefined) miss(s);
      const a = /^\s*/.exec(s)[0];
      const b = /\s*$/.exec(s)[0];
      const full = a.replace(/\s+/g, ' ') + out.trim() + b.replace(/\s+/g, ' ');
      done.set(node, full);
      if (full !== s) node.data = full;
    }
    function shown(e) {
      for (const name of SHOWN) {
        const s = e.getAttribute(name);
        if (!s || !LETTER.test(s)) continue;
        const seen = done.get(e) || {};
        if (seen[name] === s || (ours && ours.has(s.trim()))) continue;
        const was = t.sure(s);
        const out = was === undefined ? t(s) : was;
        if (was === undefined) miss(s);
        done.set(e, { ...seen, [name]: out });
        if (out !== s) e.setAttribute(name, out);
      }
    }
    const lines = new WeakMap();
    const allOurs = (e) => [...e.childNodes].every((c) => (c.nodeType === 3 ? !c.data.trim() || ours.has(c.data.trim()) : c.nodeType !== 1 || allOurs(c)));
    function link(a) {
      const to = a.getAttribute('href');
      const own = to && inLang(here, to);
      if (own && own !== to) a.setAttribute('href', own);
    }
    function visit(e) {
      if (here) for (const a of [e, ...e.querySelectorAll('a[href^="/"]')]) if (a.tagName === 'A') link(a);
      if (skipped(e)) return;
      shown(e);
      for (const c of e.querySelectorAll('[aria-label],[placeholder],[title],[alt]')) if (!c.closest('[translate="no"]')) shown(c);
      swap(e);
    }
    function swap(e) {
      // A chart's own words.
      if (e.tagName === 'svg' && e.translate !== false) for (const c of e.querySelectorAll('text,tspan')) for (const n of c.childNodes) if (n.nodeType === 3) text(n);
      if (skipped(e)) return;
      // A list of days and times with a line each ("Monday: noon till late<br>Tuesday: closed") is looked up line by line.
      if (!e.firstElementChild || (e.tagName === 'DD' && [...e.children].every((c) => c.tagName === 'BR'))) {
        for (const c of e.childNodes) if (c.nodeType === 3) text(c);
        return;
      }
      const own = [...e.childNodes].some((c) => c.nodeType === 3 && c.data.trim());
      if (own && allInline(e) && ![...e.querySelectorAll('[translate="no"]')].length) {
        const { s, tags } = read(e);
        if (lines.get(e) === s || (ours && allOurs(e))) return;
        const out = LETTER.test(s) ? t.sure(s) : undefined;
        if (out === undefined || !write(e, out, tags)) {
          const before = missed && missed.size;
          for (const c of [...e.childNodes]) c.nodeType === 3 ? text(c) : c.nodeType === 1 && swap(c);
          if (missed && missed.size > before) miss(s);
        } else for (const walk = d.createTreeWalker(e, 4); walk.nextNode(); ) done.set(walk.currentNode, walk.currentNode.data);
        lines.set(e, read(e).s);
        return;
      }
      for (const c of [...e.childNodes]) c.nodeType === 3 ? text(c) : c.nodeType === 1 && swap(c);
    }

    // The sentence a changed piece belongs to, so "Open now" and "till 3pm" stay one line.
    function lineOf(e) {
      while (INLINE.has(e.tagName) && e.parentElement && allInline(e.parentElement)) e = e.parentElement;
      return e;
    }
    const watch = new MutationObserver((changes) => {
      const again = new Set();
      for (const c of changes) {
        if (c.type === 'attributes') {
          if (c.attributeName === 'href') c.target.tagName === 'A' && link(c.target);
          else if (!skipped(c.target)) shown(c.target);
        } else if (c.type === 'characterData') c.target.parentElement && again.add(lineOf(c.target.parentElement));
        else if (c.addedNodes.length && c.target.nodeType === 1) again.add(lineOf(c.target));
      }
      for (const e of again) if (e.isConnected && !e.closest('head,[translate="no"]')) visit(e);
      head();
      watch.takeRecords();
    });
    function head() {
      const s = d.title;
      if (done.get(d) === s || (ours && ours.has(s.trim()))) return;
      const out = t(s);
      if (t.sure(s) === undefined) miss(s);
      done.set(d, out);
      if (out !== s) d.title = out;
    }
    d.documentElement.lang = lang;
    visit(d.body);
    head();
    watch.takeRecords();
    watch.observe(d.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: here ? [...SHOWN, 'href'] : SHOWN });
    w.NoosaLang.t = t;
    return t;
  }
  // scripts/lang/pages.mjs runs this file as the site is published, to make the pages themselves.
  if (w.noosaMake) return w.noosaMake(start);

  /** What a page made in its own language says before any other script adds to it (kept by the line at its foot). */
  const said = () => {
    const kept = w.noosaSaid;
    return made && kept ? new Set(kept) : undefined;
  };

  // ---------------------------------------------------------------- the switch

  const GLOBE = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 3.9 5.6 3.9 9s-1.3 6.4-3.9 9c-2.6-2.6-3.9-5.6-3.9-9S9.4 5.6 12 3z"/></svg>';
  function css() {
    const s = d.createElement('style');
    // The list's own names ("Tiếng Việt") would fetch every alphabet of the font for English readers.
    s.textContent = `@font-face{font-family:"Manrope plain";font-weight:200 800;font-display:swap;src:url(/fonts/manrope-latin.woff2) format("woff2")}:lang(en) .lng select{font-family:"Manrope plain",system-ui,sans-serif}.lng{position:relative;display:inline-flex;align-items:center;gap:8px;min-height:44px;color:var(--ink-soft);font-size:14px;font-weight:500}.lng select{appearance:none;-webkit-appearance:none;min-height:44px;padding:0 34px 0 42px;margin-left:-34px;border:1px solid var(--line);border-radius:999px;background:transparent;color:inherit;font:inherit;cursor:pointer}.lng::after{content:"";width:7px;height:7px;margin:-4px 0 0 -30px;border:solid currentColor;border-width:0 1.6px 1.6px 0;transform:rotate(45deg);pointer-events:none}.lng>svg{flex:none;margin-left:14px;pointer-events:none}.lng option{color:#1F2D35;background:#fff}.foot-b .lng{margin-top:14px;margin-left:-1px}.nav .lng{margin:6px 8px 8px}@media(min-width:1001px){.nav .lng{display:none}}:lang(ko) *{word-break:keep-all;overflow-wrap:anywhere}:lang(ja) :is(h1,h2,h3,strong,.sub){word-break:auto-phrase}:is(:lang(ja),:lang(ko),:lang(zh)) :is(h1,h2,h3,strong){letter-spacing:0}:lang(ja) .ideas-head{flex-wrap:wrap}:lang(de) .foot .fl a{hyphens:auto;overflow-wrap:anywhere}`;
    d.head.append(s);
  }
  function theSwitch(list, lang) {
    const label = d.createElement('label');
    label.className = 'lng';
    label.translate = false;
    label.innerHTML = GLOBE;
    const select = d.createElement('select');
    select.setAttribute('aria-label', lang === 'en' ? 'Language' : (w.NoosaLang && w.NoosaLang.t ? w.NoosaLang.t('Language') : 'Language'));
    select.append(new Option('English', 'en'), ...Object.entries(list).map(([code, l]) => new Option(l.name, code)));
    select.value = lang;
    select.addEventListener('change', () => {
      memory('localStorage', KEY, select.value);
      // To that language's own page where it has one, else the English address, which swaps its words.
      const plain = location.pathname.replace(here ? `${OWN.get(here)}/` : '/', '/');
      const to = (OWN.has(select.value) ? inLang(select.value, plain) : plain) + location.search + location.hash;
      if (to === location.pathname + location.search + location.hash) location.reload();
      else location.href = to;
    });
    label.append(select);
    return label;
  }

  const script = (path) =>
    new Promise((ok, no) => {
      const s = d.createElement('script');
      s.src = root + path;
      s.onload = ok;
      s.onerror = no;
      d.head.append(s);
    });

  async function run() {
    // The page's own script tag says which languages there are, so the words are asked for straight
    // away, beside the list (which only the switch needs) and not after it.
    const list$ = json('lang/index.json');
    list$.catch(() => {});
    let lang = 'en';
    if (!english) {
      const codes = me && me.dataset.langs ? me.dataset.langs.split(' ') : Object.keys(await list$);
      for (const l of picked ? [picked] : navigator.languages || [first]) {
        const hit = match(l, codes);
        if (hit) {
          lang = hit;
          break;
        }
      }
    }
    if (lang !== 'en') {
      try {
        // Already on their way, where the top of the page could tell which they'd be (wordsHead in scripts/build-pages.mjs).
        const early = w.noosaWords && w.noosaWords.lang === lang ? w.noosaWords : {};
        const [app, site] = await Promise.all([
          json(`lang/${lang}.json`, early.app),
          json(`lang/site/${lang}.json`, early.site).catch(() => ({ words: {} })),
          script(`js/lang-core.js?v=${me.dataset.core || ''}`),
        ]);
        start(lang, app, site, lang === made ? said() : undefined);
      } catch (e) {
        lang = made || 'en'; // No words, or a browser too old for them: English it is.
        if (!made) d.documentElement.lang = 'en-AU';
      }
    }
    const list = await list$;
    css();
    const foot = d.querySelector('.foot-b');
    const nav = d.querySelector('#nav');
    if (lang !== 'en' && foot && !made) {
      const p = d.createElement('p');
      p.textContent = 'Translated from English by computer, so some of it may read oddly. For anything about safety, go by the signs, the flags and the lifeguards. If the two differ, the English is the one to trust.';
      foot.append(p);
    }
    if (foot) foot.append(theSwitch(list, lang));
    if (nav) nav.append(theSwitch(list, lang));
  }
  run().catch(() => {});
})();
