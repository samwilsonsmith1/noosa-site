// Just enough of a browser's page for js/lang.js to swap a page's words as the site is published
// (scripts/lang/pages.mjs), with nothing to install. It reads our own pages, which close every tag
// they open, and says so when one doesn't. Anything that isn't changed is written back letter for letter.
const VOID = new Set('area base br col embed hr img input link meta source track wbr'.split(' '));
const RAW = new Set(['script', 'style', 'textarea', 'title']); // no tags inside
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', larr: '←', rarr: '→', middot: '·', ndash: '–', mdash: '—', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', copy: '©', deg: '°', times: '×' };
export const decode = (s) =>
  s.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) => {
    if (hex || dec) return String.fromCodePoint(hex ? parseInt(hex, 16) : Number(dec));
    if (!(name in NAMED)) throw new Error(`a character we don't know: ${all}`);
    return NAMED[name];
  });
const safe = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\u00a0/g, '&nbsp;');

class Node {
  parentNode = null;
  get parentElement() {
    return this.parentNode instanceof Element ? this.parentNode : null;
  }
}
class Text extends Node {
  nodeType = 3;
  #data;
  #raw;
  constructor(data, raw) {
    super();
    this.#data = data;
    this.#raw = raw;
  }
  get data() {
    return this.#data;
  }
  set data(s) {
    if (s !== this.#data) this.#raw = undefined;
    this.#data = s;
  }
  get textContent() {
    return this.#data;
  }
  get html() {
    return this.#raw ?? safe(this.#data);
  }
}
/** What's inside a <style> or a <script>, written as it is. */
export const rawText = (s) => new Text(s, s);
/** A comment, the doctype: kept as it is. */
class Other extends Node {
  nodeType = 8;
  constructor(raw) {
    super();
    this.html = raw;
  }
}
export class Element extends Node {
  nodeType = 1;
  childNodes = [];
  attrs = new Map();
  isContentEditable = false;
  constructor(name, tag, inSvg) {
    super();
    this.name = name;
    this.tag = tag; // as it was written, till an attribute changes
    this.tagName = inSvg ? name : name.toUpperCase();
  }
  get children() {
    return this.childNodes.filter((c) => c.nodeType === 1);
  }
  get firstElementChild() {
    return this.childNodes.find((c) => c.nodeType === 1) ?? null;
  }
  get textContent() {
    return this.childNodes.map((c) => c.textContent ?? '').join('');
  }
  get translate() {
    for (let e = this; e; e = e.parentElement) if (e.attrs.has('translate')) return e.attrs.get('translate') !== 'no';
    return true;
  }
  getAttribute(name) {
    return this.attrs.get(name) ?? null;
  }
  setAttribute(name, value) {
    if (this.attrs.get(name) === String(value)) return;
    this.attrs.set(name, String(value));
    this.tag = undefined;
  }
  *all() {
    for (const c of this.childNodes)
      if (c.nodeType === 1) {
        yield c;
        yield* c.all();
      }
  }
  /** Names, [attribute] and [attribute="what it says"], with commas: all js/lang.js asks for. */
  querySelectorAll(selector) {
    const tests = selector.split(',').map((one) => {
      const m = /^([\w-]+)?(?:\[([\w-]+)(?:(\^?)="([^"]*)")?\])?$/.exec(one.trim());
      if (!m) throw new Error(`page-dom doesn't know ${one}`);
      const [, name, attr, starts, value] = m;
      return (e) => (!name || e.name === name) && (!attr || (e.attrs.has(attr) && (value === undefined || (starts ? e.attrs.get(attr).startsWith(value) : e.attrs.get(attr) === value))));
    });
    return [...this.all()].filter((e) => tests.some((t) => t(e)));
  }
  closest(selector) {
    if (selector !== '[translate="no"]') throw new Error(`page-dom doesn't know ${selector}`);
    for (let e = this; e; e = e.parentElement) if (e.attrs.get('translate') === 'no') return e;
    return null;
  }
  replaceChildren(...kids) {
    this.childNodes = kids;
    for (const k of kids) k.parentNode = this;
  }
  append(...kids) {
    for (const k of kids) {
      k.parentNode = this;
      this.childNodes.push(k);
    }
  }
  get inner() {
    return this.childNodes.map((c) => c.html).join('');
  }
  get html() {
    const tag = this.tag ?? `<${this.name}${[...this.attrs].map(([k, v]) => (v === '' ? ` ${k}` : ` ${k}="${v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')}"`)).join('')}${this.shut ? ' /' : ''}>`;
    return this.shut || VOID.has(this.name) ? tag : `${tag}${this.inner}</${this.name}>`;
  }
}

const TAG = /<!--[\s\S]*?-->|<![^>]*>|<\/([\w-]+)\s*>|<([a-zA-Z][\w-]*)((?:\s+[^\s=>/"']+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?|\s+)*)\s*(\/?)>/g;
const ATTR = /([^\s=>/"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;

/** A page as a tree: `{ root, html, head, body, title }`. Throws on a tag that's left open or shut twice. */
export function parsePage(source) {
  const root = new Element('#page', '', false);
  let at = root;
  let pos = 0;
  const text = (raw) => raw && at.append(new Text(decode(raw), raw));
  TAG.lastIndex = 0;
  for (let m; (m = TAG.exec(source)); ) {
    text(source.slice(pos, m.index));
    pos = TAG.lastIndex;
    const [raw, close, name, attrs, slash] = m;
    if (close) {
      if (at.name !== close.toLowerCase() && at.name !== close) throw new Error(`</${close}> where <${at.name}> is open, near "${source.slice(Math.max(0, m.index - 60), m.index)}"`);
      at = at.parentNode;
    } else if (name) {
      const inSvg = at.tagName === at.name && at !== root ? at.name !== 'foreignObject' : name === 'svg';
      const e = new Element(inSvg ? name : name.toLowerCase(), raw, inSvg);
      for (const [, k, a, b, c] of attrs.matchAll(ATTR)) if (!e.attrs.has(k)) e.attrs.set(k, decode(a ?? b ?? c ?? ''));
      at.append(e);
      if (slash && inSvg) e.shut = true;
      else if (!VOID.has(e.name)) {
        at = e;
        if (RAW.has(e.name) && !inSvg) {
          const end = source.indexOf(`</${e.name}`, pos);
          if (end < 0) throw new Error(`<${e.name}> is never shut`);
          const inside = source.slice(pos, end);
          if (inside) e.append(new Text(e.name === 'title' || e.name === 'textarea' ? decode(inside) : inside, inside));
          TAG.lastIndex = pos = end;
        }
      }
    } else at.append(new Other(raw));
  }
  text(source.slice(pos));
  if (at !== root) throw new Error(`<${at.name}> is never shut`);
  const one = (name) => root.querySelectorAll(name)[0];
  return { root, html: one('html'), head: one('head'), body: one('body'), title: one('title') };
}

/** That page as js/lang.js's `document`, and the few other things it asks a browser for. */
export function asDocument(page) {
  return {
    documentElement: page.html,
    body: page.body,
    get title() {
      return page.title.textContent;
    },
    set title(s) {
      page.title.replaceChildren(new Text(s));
    },
    createTextNode: (s) => new Text(s),
    createTreeWalker(from) {
      const list = [];
      (function walk(e) {
        for (const c of e.childNodes) c.nodeType === 3 ? list.push(c) : c.nodeType === 1 && walk(c);
      })(from);
      return {
        currentNode: from,
        nextNode() {
          if (!list.length) return null;
          return (this.currentNode = list.shift());
        },
      };
    },
  };
}
