// A place's photos, full screen: swipe or use the arrows, Escape or the cross to close.
// js/noosa.js asks for this file the first time someone taps a photo.
(() => {
  const N = window.Noosa;
  if (!N || N.shots) return;
  const { el } = N;
  const d = document;

  const CSS = `
  .sh-v { width: 100%; height: 100%; max-width: none; max-height: none; margin: 0; padding: 0; border: 0; background: #10181D; color: #fff; font: 400 14px/1.45 Manrope, system-ui, sans-serif; overflow: hidden; }
  .sh-v[open] { display: grid; grid-template-rows: auto minmax(0, 1fr) auto; }
  .sh-v::backdrop { background: #10181D; }
  .sh-t { display: flex; align-items: center; justify-content: space-between; padding: 12px 12px 12px 20px; font-size: 15px; font-weight: 600; }
  .sh-v button { display: flex; align-items: center; justify-content: center; width: 48px; height: 48px; padding: 0; border: 0; border-radius: 48px; background: rgba(255,255,255,0.12); color: #fff; cursor: pointer; }
  .sh-v button:hover { background: rgba(255,255,255,0.22); }
  .sh-v button[hidden] { display: none; }
  .sh-v :focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
  .sh-s { display: flex; overflow-x: auto; overflow-y: hidden; scroll-snap-type: x mandatory; scrollbar-width: none; overscroll-behavior: contain; }
  .sh-s::-webkit-scrollbar { display: none; }
  .sh-s > div { flex: 0 0 100%; display: flex; align-items: center; justify-content: center; min-width: 0; padding: 0 12px; box-sizing: border-box; scroll-snap-align: center; scroll-snap-stop: always; }
  .sh-s img { display: block; width: min(100%, 860px); height: 100%; max-height: 860px; object-fit: contain; }
  .sh-c { min-height: 44px; margin: 0; padding: 12px 20px max(20px, env(safe-area-inset-bottom)); color: rgba(255,255,255,0.82); text-align: center; }
  .sh-p, .sh-n { position: absolute; top: 50%; margin-top: -24px; z-index: 1; }
  .sh-p { left: 16px; } .sh-n { right: 16px; }
  @media (pointer: coarse) { .sh-v .sh-p, .sh-v .sh-n { display: none; } }
  @media (prefers-reduced-motion: no-preference) {
    @keyframes sh-in { from { opacity: 0; } }
    .sh-v[open] { animation: sh-in 0.22s ease; }
  }`;
  const icon = (path) => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
  const button = (cls, label, path) => {
    const b = el('button', cls);
    b.type = 'button';
    b.setAttribute('aria-label', label);
    b.innerHTML = icon(path);
    return b;
  };

  let box;
  function build(shots, name) {
    const css = el('style');
    css.textContent = CSS;
    d.head.append(css);
    box = el('dialog', 'sh-v');
    box.setAttribute('aria-label', `Photos of ${name}`);
    const count = el('span');
    count.setAttribute('role', 'status');
    const shut = button('sh-x', 'Close', 'M6 6l12 12M18 6L6 18');
    const top = el('div', 'sh-t');
    top.append(count, shut);
    const row = el('div', 'sh-s');
    row.tabIndex = -1;
    const pages = shots.map((s, i) => {
      const page = el('div');
      const img = el('img');
      img.alt = s.a || `${name}, photo ${i + 1}`;
      img.decoding = 'async';
      page.append(img);
      return { page, img, s };
    });
    row.append(...pages.map((p) => p.page));
    const words = el('p', 'sh-c');
    const back = button('sh-p', 'Photo before', 'm15 18-6-6 6-6');
    const next = button('sh-n', 'Next photo', 'm9 18 6-6-6-6');
    box.append(top, row, words, back, next);
    d.body.append(box);

    let at = -1;
    // The one showing and its neighbours load; the rest wait their turn.
    const show = (i) => {
      if (i === at) return;
      at = i;
      [i, i + 1, i - 1].forEach((n) => {
        const p = pages[n];
        if (p && !p.img.src) p.img.src = N.at(p.s.u);
      });
      count.textContent = `${i + 1} of ${shots.length}`;
      words.textContent = shots[i].c || '';
      back.hidden = i === 0;
      next.hidden = i === shots.length - 1;
    };
    const go = (i, soft) => {
      const to = Math.max(0, Math.min(shots.length - 1, i));
      show(to);
      row.scrollTo({ left: to * row.clientWidth, behavior: soft && !N.still ? 'smooth' : 'instant' });
    };
    let tick;
    row.addEventListener('scroll', () => {
      clearTimeout(tick);
      tick = setTimeout(() => show(Math.round(row.scrollLeft / row.clientWidth)), 60);
    });
    addEventListener('resize', () => box.open && go(at));
    back.addEventListener('click', () => go(at - 1, true));
    next.addEventListener('click', () => go(at + 1, true));
    shut.addEventListener('click', () => box.close());
    row.addEventListener('click', (e) => e.target.tagName !== 'IMG' && box.close());
    box.addEventListener('keydown', (e) => {
      const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (!step) return;
      e.preventDefault();
      go(at + step, true);
    });
    return go;
  }

  let go;
  let from;
  N.shots = {
    open(gallery, i, button) {
      from = button;
      if (!box) {
        go = build(JSON.parse(gallery.dataset.all), gallery.dataset.name);
        box.addEventListener('close', () => {
          d.documentElement.style.overflow = '';
          if (from) from.focus({ preventScroll: true });
        });
      }
      d.documentElement.style.overflow = 'hidden';
      box.showModal();
      go(i);
    },
  };
})();
