// A photo card growing into its page, and folding back into the card on the way out, as in the app
// (its src/store/cardGrow.ts; Sam, 27 Dec 2026). It rides on the soft page-to-page change every page
// already has: a tapped card's photo and the next page's own top photo are given the same name, and
// the browser moves one into the other. A browser that can't do that just opens the page, as it does
// with Reduce Motion (the change itself is only asked for without it).
//
// Both pieces go on every page, the hand-written home page too (between its grow:start and grow:end
// lines). A page a card can grow into has id="top-photo" on it.

export const GROW_CSS = `
  @keyframes grow-round { from { border-radius: var(--grow-from, 14px); } to { border-radius: var(--grow-to, 14px); } }
  @keyframes grow-in { from { opacity: 0; } }
  @keyframes grow-out { to { opacity: 0; } }
  @media screen and (prefers-reduced-motion: no-preference) {
    ::view-transition-group(grow) { animation-duration: 0.46s; animation-timing-function: cubic-bezier(0.32, 0.72, 0, 1); }
    ::view-transition-image-pair(grow) { overflow: clip; animation: grow-round 0.46s cubic-bezier(0.32, 0.72, 0, 1) both; }
    ::view-transition-old(grow), ::view-transition-new(grow) { width: 100%; height: 100%; object-fit: cover; mix-blend-mode: normal; animation: none; }
    ::view-transition-new(grow) { animation: grow-in 0.24s ease 0.06s both; }
    /* Its other half isn't in view: it only fades. */
    ::view-transition-old(grow):only-child { animation: grow-out 0.24s ease both; }
    /* A photo with another standing in for it is already in view: it doesn't fade in again. */
    img.held, .g-p img.held { opacity: 1; animation: none; }
    /* A page that was grown into doesn't settle its photo as well. */
    .js.grown .hero > img, .js.grown .hero > picture img { animation: none; }
  }
`;

const SCRIPT = `(function () {
  var d = document, w = window, root = d.documentElement, KEY = 'noosa-grow', tapped;
  // The home page glides to its own links. Going back must not glide down from the top as well: the
  // page goes straight to where it was left, with the card in view to fold back into.
  root.style.scrollBehavior = 'auto';
  w.addEventListener('pageshow', function () { setTimeout(function () { root.style.scrollBehavior = ''; }, 400); });
  if (!('onpagereveal' in w)) return;
  function read() { try { return JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function write(o) { try { sessionStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} }
  function path(url) { try { var u = new URL(url, location.href); return u.origin === location.origin ? u.pathname : ''; } catch (e) { return ''; } }
  function seen(el) {
    if (!el) return false;
    var b = el.getBoundingClientRect();
    return b.width > 0 && b.height > 0 && b.bottom > 40 && b.top < w.innerHeight - 40 && b.right > 0 && b.left < w.innerWidth;
  }
  // The photo of the card a link belongs to.
  function photoOf(a) {
    var li = a.closest('li'), img = a.querySelector('img') || (li && li.querySelector('img'));
    // Never one of Google's: this keeps a photo's address for the next page, and Google's may not be kept.
    return seen(img) && !img.hasAttribute('data-google') ? img : undefined;
  }
  function loaded(img) { return img.complete && img.naturalWidth > 0; }
  // Until a photo is here, the one the card was showing stands in for it.
  function stand(img, now) {
    if (!img || loaded(img) || !now.src) return;
    img.style.background = 'url("' + now.src + '") ' + now.at + ' / cover';
    img.classList.add('held');
  }
  function cardFor(to) {
    var all = d.querySelectorAll('a[href]');
    for (var i = 0; i < all.length; i++) {
      var img = path(all[i].href) === to && !all[i].closest('.top, .foot') && photoOf(all[i]);
      if (img) return img;
    }
  }
  function lead() { var el = d.getElementById('top-photo'); return el && (el.classList.contains('hero') ? el : el.querySelector('img')); }
  function round(el) {
    if (el.classList.contains('hero')) return getComputedStyle(el).borderRadius; // square on top, round at its foot
    for (var i = 0; el && i < 3; i++, el = el.parentElement) {
      var r = parseFloat(getComputedStyle(el).borderTopLeftRadius);
      if (r) return r + 'px';
    }
    return '0px';
  }
  function name(el, change) {
    el.style.viewTransitionName = 'grow';
    function off() { el.style.viewTransitionName = ''; }
    change.finished.then(off, off);
  }
  function corners(from, to) { root.style.setProperty('--grow-from', from); root.style.setProperty('--grow-to', to); }
  d.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    var to = a && !a.target && path(a.href), img = to && to !== location.pathname && !a.closest('.top, .foot') && photoOf(a);
    tapped = img && loaded(img) ? { to: to, img: img } : undefined;
  }, true);
  w.addEventListener('pageswap', function (e) {
    var now = read(), here = location.pathname, t = tapped, el;
    var next = e.activation && e.activation.entry && path(e.activation.entry.url);
    tapped = undefined;
    if (t && (!next || next === t.to) && seen(t.img)) {
      el = t.img;
      now = { from: here, to: t.to, src: el.currentSrc || el.src, at: getComputedStyle(el).objectPosition, round: round(el) };
    } else if (now.to === here && (!next || next === now.from)) {
      el = lead();
      if (el) now.lead = round(el);
    }
    now.left = here;
    write(now);
    if (e.viewTransition && seen(el)) name(el, e.viewTransition);
  });
  w.addEventListener('pagereveal', function (e) {
    if (!e.viewTransition) return;
    var now = read(), here = location.pathname, el;
    if (now.left === now.from && here === now.to) {
      el = lead();
      if (!seen(el)) return;
      var img = el.tagName === 'IMG' ? el : el.querySelector('img');
      stand(img, now);
      root.classList.add('grown');
      corners(now.round, round(el));
    } else if (now.left === now.to && here === now.from) {
      el = cardFor(now.to);
      if (!el) return;
      stand(el, now);
      corners(now.lead || '0px', round(el));
    } else return;
    name(el, e.viewTransition);
  });
})();`;

/** Goes in the head: the browser asks for the names before it draws the page. `lead` waits for the page's top photo to be read. */
export const growHead = (lead) => `<script>${SCRIPT}</script>${lead ? '\n<link rel="expect" href="#top-photo" blocking="render">' : ''}`;
