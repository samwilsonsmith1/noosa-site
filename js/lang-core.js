// Made by scripts/lang/site-core.mjs from the app's own translator. Don't edit here.
(function () {
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const D = DAYS.join('|');
const D3 = DAYS.map((x) => x.slice(0, 3)).join('|');
const M = MONTHS.join('|');
const M3 = MONTHS.map((x) => x.slice(0, 3)).join('|');
const DATE = new RegExp(`^(?:(${D}|${D3}),? ?)?(?:(\\d{1,2})(?: |$))?(?:(${M}|${M3}))?(?: (\\d{4}))?$`);
const DATE_IN = new RegExp(`\\b(?:(?:${D}|${D3}) )?\\d{1,2} (?:${M}|${M3})(?: \\d{4})?\\b|\\b(?:${D3}) \\d{1,2}\\b`, 'g');
const TIME_IN = /(\d{1,2})(?:[:.](\d\d))?(?: ?(am|pm))\b/g;
const TIMES_IN = /(\d{1,2})(?:[:.](\d\d))?–(\d{1,2}(?:[:.]\d\d)? ?(am|pm))\b/g;
const DATE_SPAN = new RegExp(`^(\\d{1,2})(?:–| to )(\\d{1,2} (?:${M}|${M3})(?: \\d{4})?)$`);
const DATES_OVER = new RegExp(`^(\\d{1,2} (?:${M}|${M3}))(?: – |–| to )(\\d{1,2} (?:${M}|${M3})) (\\d{4})$`);
const CLOCK = '\\d{1,2}(?:[:.]\\d\\d)?(?:am|pm)?';
const HOURS = new RegExp(`^(?:(${D3})(?:–(${D3}))? )?(${CLOCK}|noon)–(${CLOCK}|midnight|late|noon)$`);
const LONG_HOURS = new RegExp(`^(Open )?(every day|(?:${D3})(?:(?: to |, | and )(?:${D3}))*):? (${CLOCK}|noon) (?:to|till) (.+)$`);
const WHEN = new RegExp(`^(tomorrow|today|${D}|${D3}) (\\d{1,2}(?::\\d\\d)?(?:am|pm)|noon|midnight)$`);
const ADDRESS = /^(?:@[\w.]+|[\w.+-]+@[\w.-]+|(?:[\w-]+\.)+[a-z]{2,}(?:\/\S*)?)$/i;
const LETTER = /[A-Za-zÀ-ɏ]/;
const plain = (s) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ');
const fold = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’‘`]/g, '').replace(/[\s.,!?·/-]+/g, ' ').trim();
const nested = (s) => {
    const open = [];
    for (const c of s.match(/[\uE000-\uF8FF]/g) ?? []) {
        const at = c.charCodeAt(0);
        if (at % 2 === 0)
            open.push(at);
        else if (open.pop() !== at - 1)
            return false;
    }
    return !open.length;
};
const marksOf = (s) => s.replace(/[^\uE000-\uF8FF]+/g, '');
const unmarked = (s) => s.replace(/^[\uE000-\uF8FF]+/, '');
const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function makeTranslator(pack, onMiss) {
    const words = new Map();
    const anyCase = new Map();
    const gapped = [];
    const keep = new Set(pack.keep.map(plain));
    const stop = pack.stop ?? '.';
    const gap = pack.gap ?? ' ';
    const wide = gap === '';
    const comma = !wide ? ', ' : pack.lang.startsWith('zh') ? '，' : '、';
    const dots = pack.lang === 'tr';
    const big = (raw) => {
        const s = unmarked(raw);
        return raw.slice(0, raw.length - s.length) + (dots && s.startsWith('i') ? `İ${s.slice(1)}` : upper(s));
    };
    const small = (s) => (dots && /^[Iİ]/.test(s) ? (s.startsWith('I') ? 'ı' : 'i') + s.slice(1) : lower(s));
    const names = [...keep].filter((n) => n.includes(' ') && n.length < 40).map((n) => n.toLowerCase());
    for (const [en, to] of Object.entries(pack.words)) {
        const key = plain(en);
        if (!/\{\d\}/.test(key)) {
            words.set(key, to);
            anyCase.set(key.toLowerCase(), to);
            continue;
        }
        const bits = key.split(/\{\d\}/);
        const order = [...key.matchAll(/\{(\d)\}/g)].map((x) => x[1]);
        const longest = bits.reduce((a, b) => (b.length > a.length ? b : a), '');
        gapped.push({
            re: new RegExp(`^${bits.map(escape).join('(.+?)')}$`),
            last: bits.length === 3 && bits[1] === ' and ' && !bits[0] && !bits[2] ? /^(.+) and (.+?)$/ : undefined,
            stopped: key.endsWith('.'),
            dot: key.includes(' · '),
            colon: key.includes(':'),
            to: to.replace(/\{(\d)\}/g, (_, n) => `{${order.indexOf(n)}}`),
            letters: bits.join('').replace(/[^A-Za-z]/g, '').length,
            longest,
            names: longest.trim().length > 3 ? names.filter((n) => n.includes(longest.trim().toLowerCase())) : [],
            at: /^[^A-Za-z]* at [^A-Za-z]*$/.test(key) ? bits.findIndex((b) => b === ' at ') : undefined,
        });
    }
    gapped.sort((a, b) => b.letters - a.letters);
    const stopsFirst = [...gapped.filter((g) => g.stopped), ...gapped.filter((g) => !g.stopped)];
    const time = (s) => pack.clock12
        ? s
        : s.replace(TIMES_IN, '$1:$2$4–$3').replace(/:(?=[ap]m–)/, '').replace(TIME_IN, (_, h, m, half) => `${(Number(h) % 12) + (half === 'pm' ? 12 : 0)}:${m ?? '00'}`);
    const { dates } = pack;
    function date(s) {
        const hit = DATE.exec(s);
        if (!hit || !(hit[1] || hit[3]))
            return undefined;
        const [, w, d, m, y] = hit;
        const wi = w ? DAYS.findIndex((x) => x.startsWith(w)) : -1;
        const mi = m ? MONTHS.findIndex((x) => x.startsWith(m)) : -1;
        const long = (w?.length ?? 0) > 3 || (m?.length ?? 0) > 3;
        const fill = (f) => f
            .replace('{w}', dates.w[wi])
            .replace('{W}', dates.W[wi])
            .replace('{d}', d ?? '')
            .replace('{m}', dates.dm[mi])
            .replace('{M}', dates.dM[mi])
            .replace('{y}', y ?? '');
        const f = dates.f;
        let out;
        if (w && d && m)
            out = fill(long ? f.WdM : f.wdm);
        else if (d && m)
            out = fill(long ? f.dM : f.dm);
        else if (w && d)
            out = fill(f.wd);
        else if (w && !m)
            out = long ? dates.W[wi] : dates.w[wi];
        else if (m && y)
            return f.My.replace('{M}', dates.M[mi]).replace('{y}', y);
        else if (m && !w)
            out = m.length > 3 ? dates.M[mi] : dates.m[mi];
        if (!out)
            return undefined;
        if (!y || !d)
            return out;
        const day = fill(long ? f.dM : f.dm);
        return out.replace(day, f.My.replace('{M}', day).replace('{y}', y));
    }
    function figures(s) {
        const day = date(s);
        if (day)
            return day;
        const span = DATE_SPAN.exec(s);
        const last = span && date(span[2]);
        if (span && last)
            return last.replace(/(?<!\d)\d{1,2}(?!\d|月|월)(\.?)/, (d, dot) => `${span[1]}${dot}–${d}`);
        const over = dates.f.My.startsWith('{y}') ? DATES_OVER.exec(s) : null;
        if (over) {
            const [from, to] = [date(`${over[1]} ${over[3]}`), date(over[2])];
            if (from && to)
                return `${from} – ${to}`;
        }
        const ends = s.split(' – ');
        if (ends.length === 2) {
            const [from, to] = ends.map(date);
            if (from && to)
                return `${from} – ${to}`;
        }
        if (ADDRESS.test(s))
            return s;
        const clock = (x) => (/^\d/.test(x) ? time(x) : exact(x));
        const long = LONG_HOURS.exec(s);
        if (long) {
            const [, opens, on, from, rest] = long;
            const days = on === 'every day' ? exact(on) : on.replace(/ to /g, '–').replace(/ and /g, ', ').replace(/[A-Z][a-z]+/g, (x) => date(x) ?? x);
            const times = `${from} to ${rest}`.split(' and ').map((x) => x.split(/ (?:to|till) /).map(clock));
            if (days && times.every((x) => x.length === 2 && x[0] && x[1]))
                return `${opens ? `${exact('Open')} ` : ''}${days} ${times.map((x) => x.join('–')).join(', ')}`;
        }
        const at = WHEN.exec(s);
        if (at) {
            const [day, hour] = [exact(at[1]) ?? date(at[1]), clock(at[2])];
            if (day && hour)
                return `${day} ${hour}`;
        }
        const open = HOURS.exec(s);
        if (open) {
            const [, d1, d2, from, to] = open;
            const days = d1 ? `${date(d1)}${d2 ? `–${date(d2)}` : ''} ` : '';
            const word = /^[a-z]/.test(to) ? exact(to) : '';
            if (word !== undefined)
                return days + (word ? `${time(from)}–${word}` : time(`${from}–${to}`));
        }
        const rest = s.replace(TIME_IN, '').replace(/(?<![A-Za-z])(km|mm|m|°C?|kg|g|ml|UV|°)(?![A-Za-z])/g, '');
        if (LETTER.test(rest))
            return undefined;
        return amount(time(s));
    }
    const amount = (s) => (pack.comma ? s.replace(/(\d)\.(\d+)(?= ?(?:km|m|kg|°)?$)/g, '$1,$2') : s);
    function exact(s) {
        const hit = words.get(s);
        if (hit !== undefined)
            return hit;
        const first = s.charAt(0);
        if (first !== first.toLowerCase()) {
            const low = words.get(lower(s));
            if (low !== undefined)
                return big(low);
        }
        else if (first !== first.toUpperCase()) {
            const up = words.get(upper(s));
            if (up !== undefined)
                return pack.lang === 'de' ? up : small(up);
        }
        if (s === s.toLowerCase()) {
            const any = anyCase.get(s);
            if (any !== undefined)
                return pack.lang === 'de' ? any : small(any);
        }
        return undefined;
    }
    const seen = new Map();
    function one(s, depth) {
        const before = seen.get(s);
        if (before && before.depth <= depth)
            return before;
        const r = work(s, depth);
        if (seen.size > 6000)
            seen.clear();
        seen.set(s, { ...r, depth });
        return r;
    }
    function known(s) {
        const whole = keep.has(s) ? s : (exact(s) ?? figures(s));
        if (whole !== undefined)
            return whole;
        const end = /[.,:]$/.exec(s)?.[0];
        if (!end)
            return exact(`${s}.`)?.replace(/[.。।]$/, '');
        const bare = s.slice(0, -1);
        const hit = keep.has(bare) ? bare : (exact(bare) ?? figures(bare));
        return hit === undefined ? undefined : hit + (end === '.' ? stop : end);
    }
    function monthIn(raw, before) {
        const mi = MONTHS.indexOf((raw ?? '').trim());
        if (mi < 0 || !before.trim() || /[.!?¿¡]\s*$/.test(before))
            return undefined;
        return pack.lang === 'vi' ? small(dates.M[mi]) : dates.M[mi];
    }
    function work(s, depth) {
        const hit = known(s);
        if (hit !== undefined)
            return { text: hit, sure: true };
        if (depth < 6) {
            let nearly;
            let nearlyMissed = [];
            const dotted = s.includes(' · ');
            const marked = /[\uE000-\uF8FF]/.test(s);
            const ended = () => {
                if (!s.endsWith('.') || /[.!?][\uE000-\uF8FF]* /.test(s))
                    return undefined;
                const r = pad(s.slice(0, -1), depth + 1);
                return r.sure ? { text: r.text.replace(/[.。।]$/, '') + stop, sure: true } : undefined;
            };
            let tried = false;
            for (const g of s.endsWith('.') ? stopsFirst : gapped) {
                if (!g.stopped && !tried) {
                    tried = true;
                    const whole = ended();
                    if (whole)
                        return whole;
                }
                if (dotted && !g.dot)
                    continue;
                if (g.letters < 7 && !g.colon && s.includes(': '))
                    continue;
                if (g.longest && !s.toLowerCase().includes(g.longest.toLowerCase()))
                    continue;
                let hit = g.re.exec(s) ?? g.re.exec(lower(s)) ?? g.re.exec(upper(s));
                if (!hit)
                    continue;
                if (g.names.length && !g.names.reduce((rest, n) => rest.split(n).join('|'), s.toLowerCase()).includes(g.longest.trim().toLowerCase()))
                    continue;
                if (hit.slice(1).some((x) => /[.!?][\uE000-\uF8FF]* [\uE000-\uF8FF]*[A-Z]/.test(x)) && g.letters < 25)
                    continue;
                let parts = hit.slice(1).map((x) => pad(x, depth + 1));
                if (g.last && parts.some((p) => !p.sure)) {
                    hit = g.last.exec(s) ?? hit;
                    parts = hit.slice(1).map((x) => pad(x, depth + 1));
                }
                if (g.letters < 7 && parts.some((p) => !p.sure))
                    continue;
                const where = g.at !== undefined && !/^(\d|noon|midnight|sun)/.test(hit[g.at + 2]);
                const text = where ? parts.map((p) => p.text).join(comma) : g.to.replace(/\{(\d)\}/g, (_, n, at) => monthIn(hit[Number(n) + 1], g.to.slice(0, at)) ?? parts[Number(n)]?.text ?? '');
                if (marked && marksOf(text) !== marksOf(s) && !(nested(s) && nested(text)))
                    continue;
                const found = { text: /^[a-z]/.test(unmarked(s)) ? text : big(text), sure: true };
                if (parts.every((p) => p.sure))
                    return found;
                if (!nearly) {
                    nearly = found;
                    nearlyMissed = hit.slice(1).filter((_, i) => !parts[i].sure);
                }
            }
            const split = splits(s, depth);
            if (split?.sure)
                return split;
            if (nearly) {
                if (onMiss)
                    nearlyMissed.forEach(missing);
                return nearly;
            }
            if (split)
                return split;
        }
        return { text: s, sure: false };
    }
    function splits(s, depth) {
        for (const [at, join] of [
            [/\n+/, '\n'],
            [/ · /, ' · '],
            [/(?<=[.!?][\uE000-\uF8FF]*) (?=[\uE000-\uF8FF]*[A-Z0-9"'$])/, gap],
            [/; /, wide ? '；' : '; '],
            [/, /, comma],
            [/: /, wide ? '：' : ': '],
        ]) {
            const bits = s.split(at);
            if (bits.length < 2)
                continue;
            const glue = at.source === '\\n+' ? '\n' : at.source.includes('(?<=') ? ' ' : at.source;
            const done = [];
            for (let i = 0; i < bits.length;) {
                let n = Math.min(bits.length - i, 6);
                let run;
                for (; n > 1 && run === undefined; n--) {
                    if (n < bits.length)
                        run = known(bits.slice(i, i + n).join(glue).trim());
                    if (run !== undefined)
                        break;
                }
                done.push(run === undefined ? pad(bits[i], depth + 1) : { text: run, sure: true });
                i += n;
            }
            const sure = done.filter((x) => x.sure).length;
            if (sure === 0 || ([', ', ': '].includes(at.source) && sure < done.length))
                continue;
            if (done.every((x) => LETTER.test(x.text) && s.includes(x.text)))
                return { text: s, sure: sure === done.length };
            return { text: done.map((x) => x.text).join(join), sure: sure === done.length };
        }
        return undefined;
    }
    function missing(s) {
        const bits = s.split(/\n+| · |(?<=[.!?]) (?=[A-Z0-9"'$])/);
        for (const [i, bit] of bits.entries()) {
            const near = [1, 2, 3].flatMap((n) => [0, 1, 2, 3].map((b) => bits.slice(Math.max(0, i - b), i + n).join(' ')));
            if (!pad(bit, 1).sure && !near.some((x) => known(x) !== undefined))
                onMiss?.(bit.trim());
        }
    }
    function pad(raw, depth) {
        let s = raw.replace(/^[\s·]+|[\s·]+$/g, '');
        if (!s)
            return { text: raw, sure: true };
        let r = one(s, depth);
        if (!r.sure && /^[\uE000-\uF8FF]|[\uE000-\uF8FF]$/.test(s)) {
            const bare = s.replace(/^[\s·\uE000-\uF8FF]+|[\s·\uE000-\uF8FF]+$/g, '');
            const inside = bare ? one(bare, depth) : { text: '', sure: true };
            if (inside.sure || !r.sure)
                [s, r] = [bare, inside];
            if (!bare)
                return { text: raw, sure: true };
        }
        if (s.length === raw.length)
            return r;
        const at = raw.indexOf(s.charAt(0));
        return { text: raw.slice(0, at) + r.text + raw.slice(at + s.length), sure: r.sure };
    }
    const once = (s) => s.replace(/(?<!\.)\.\.(?!\.)/g, '.').replace(/[,、，](?=[,、，])/g, '');
    const sure = (raw) => {
        const r = pad(plain(raw), 0);
        return r.sure ? once(r.text) : undefined;
    };
    const translate = (raw) => {
        const s = plain(raw);
        if (!LETTER.test(s))
            return pack.comma ? amount(raw) : raw;
        const r = pad(s, 0);
        if (r.sure)
            return once(r.text);
        if (onMiss)
            missing(s);
        if (r.text !== s)
            return once(r.text);
        return time(raw).replace(DATE_IN, (x) => date(x) ?? x);
    };
    let finds;
    let named = [];
    const spaced = pack.gap !== '';
    function readFinds() {
        finds = new Map();
        for (const [word, en] of Object.entries(pack.find ?? {}))
            finds.set(fold(word), en);
        for (const [en, word] of Object.entries(pack.words)) {
            const key = fold(word);
            if (en.length < 24 && key.length > 1 && /^[A-Za-z' -]+$/.test(en) && en.split(' ').length < 3 && !finds.has(key))
                finds.set(key, en.toLowerCase());
        }
        named = pack.keep.map(fold);
    }
    const back = (typed) => {
        if (!finds)
            readFinds();
        const known = finds;
        const q = fold(typed);
        if (!q)
            return undefined;
        const whole = known.get(q);
        if (whole)
            return whole;
        if (q.length > 2 && named.some((n) => n.startsWith(q) || ` ${n}`.includes(` ${q}`)))
            return undefined;
        const out = [];
        let hits = 0;
        if (!spaced || !/^[\x00-\x7f]*$/.test(q)) {
            const run = q.replace(/ /g, '');
            const keys = [...known.keys()].filter((k) => !/^[\x00-\x7f]*$/.test(k)).map((k) => [k.replace(/ /g, ''), known.get(k)]).sort((a, b) => b[0].length - a[0].length);
            for (let i = 0; i < run.length;) {
                const hit = keys.find(([k]) => run.startsWith(k, i)) ?? keys.filter(([k]) => k.startsWith(run.slice(i))).pop();
                if (hit)
                    hits = out.push(hit[1]);
                i += hit ? hit[0].length : 1;
            }
        }
        if (!hits) {
            const bits = q.split(' ');
            for (let i = 0; i < bits.length;) {
                let n = Math.min(3, bits.length - i);
                while (n > 0 && !known.has(bits.slice(i, i + n).join(' ')))
                    n--;
                const bit = bits[i];
                let en = n > 0 ? known.get(bits.slice(i, i + n).join(' ')) : undefined;
                if (!en && i === bits.length - 1 && bit.length > 2)
                    en = known.get([...known.keys()].filter((k) => k.startsWith(bits.slice(i).join(' '))).sort((a, b) => a.length - b.length)[0] ?? '');
                if (!en && bit.length > 5)
                    en = known.get([...known.keys()].filter((k) => k.length > 3 && bit.startsWith(k)).sort((a, b) => b.length - a.length)[0] ?? '');
                if (en) {
                    out.push(en);
                    hits++;
                }
                else if (named.some((x) => ` ${x} `.includes(` ${bit} `)) && bit.length > 3)
                    out.push(bit);
                i += Math.max(n, 1);
            }
        }
        return hits ? [...new Set(out)].join(' ') : undefined;
    };
    return Object.assign(translate, { sure, back });
}
window.NoosaLang = { makeTranslator: makeTranslator };
})();
