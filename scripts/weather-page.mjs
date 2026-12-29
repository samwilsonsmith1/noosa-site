// Noosa's weather for the next seven days: /weather/. The forecast itself is read and drawn in the
// visitor's browser (js/weather.js), so it's never older than the app's; this writes the page
// round it. It matches the app's day sheets (Sam, 29 Dec 2026: "a more detailed version of
// weather for future days", "but dont make it too overcluttered"), so one day shows at a time.
export function weatherPage({ built, photo }, h) {
  const { block, rowsCard } = h;
  return h.frame({
    path: '/weather/',
    title: 'Noosa weather: the next seven days, hour by hour',
    description: 'The Noosa forecast for the next seven days: temperature and rain hour by hour, wind, UV, surf, tides, sunrise and sunset, and what each day suits.',
    name: 'Noosa weather',
    modified: built,
    built,
    css: CSS,
    hero: { photo, h1: 'Noosa weather', sub: 'The next seven days, hour by hour' },
    intro: `${h.fromLine}    <p class="lead">Pick a day to see how it runs, and what it suits.</p>`,
    content: `    <section class="wx" aria-label="The next seven days">
      <div class="wx-days" role="group" aria-label="Which day"></div>
      <div class="wx-day" aria-live="off"></div>
      <p class="wx-wait" role="status">Getting the forecast</p>
      <noscript><p class="text">The forecast needs scripts turned on. The <a href="${BOM}" rel="noopener">Bureau of Meteorology</a> has one that doesn’t.</p></noscript>
      <p class="wx-by">Weather data by <a href="https://open-meteo.com/" rel="noopener">Open-Meteo.com</a>. For warnings, go by the <a href="${BOM}" rel="noopener">Bureau of Meteorology</a>.</p>
    </section>

${block(
  'suits',
  'What suits the day',
  '',
  rowsCard([
    '        <li><strong><a href="/beaches/">Sunny</a></strong><span class="s">Beaches, and which have lifeguards.</span></li>',
    '        <li><strong><a href="/rainy-day/">Wet</a></strong><span class="s">Galleries, the cinema and a long lunch.</span></li>',
    '        <li><strong><a href="/surf/">A bit of swell</a></strong><span class="s">The 13 breaks, and the wind each one likes.</span></li>',
    '        <li><strong><a href="/sunset/">Clear at the end of it</a></strong><span class="s">Where to watch the sun go down.</span></li>',
  ]),
)}`,
    script: h.jsTag('js/weather.js'),
  });
}

const BOM = 'https://www.bom.gov.au/';

const CSS = `  .wx-days { display: none; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; }
  .wx.ready .wx-days { display: grid; }
  .wx.ready .wx-wait { display: none; }
  .wx-wait { margin: 0; padding: 48px 24px; background: var(--surface); border-radius: 20px; color: var(--muted); text-align: center; }
  .wx-days button { display: grid; justify-items: center; align-content: start; min-height: 128px; padding: 14px 2px 12px; border: 0; border-radius: 18px; background: none; color: var(--ink-soft); font: inherit; font-size: 14px; line-height: 1.35; cursor: pointer; transition: background-color 0.2s ease; }
  .wx-days button:hover { background: rgba(255,255,255,0.6); }
  .wx-days button[aria-pressed="true"] { background: var(--surface); color: var(--ink); }
  .wx-days .d { font-weight: 500; }
  .wx-days .i { margin: 10px 0 0; color: var(--laguna); }
  .wx-days .i svg { width: 24px; height: 24px; }
  .wx-days .c { height: 19px; font-size: 12px; font-weight: 500; line-height: 19px; color: var(--laguna); }
  .wx-days b { margin-top: 2px; font-size: 17px; font-weight: 600; color: var(--ink); }
  .wx-days .lo { color: var(--muted); }
  .wx-day { display: none; margin-top: 10px; padding: 28px 32px 24px; background: var(--surface); border-radius: 20px; }
  .wx.ready .wx-day { display: block; }
  .wx-day.in > * { animation: wx-in 0.35s ease both; }
  @keyframes wx-in { from { opacity: 0; } }
  .wx-date { margin: 0; font-size: 14px; color: var(--muted); }
  .wx-day h3 { margin: 4px 0 0; font-size: 24px; font-weight: 500; line-height: 1.25; letter-spacing: -0.02em; }
  .wx-sub { margin: 6px 0 0; color: var(--ink-soft); }
  .wx-say { margin: 24px 0 12px; font-size: 14px; color: var(--muted); font-variant-numeric: tabular-nums; }
  .wx-say.on { font-weight: 600; color: var(--ink); }
  .wx-icons { position: relative; height: 22px; color: var(--laguna); }
  .wx-icons span { position: absolute; margin-left: -11px; }
  .wx-icons svg { width: 22px; height: 22px; }
  .wx-chart { height: 176px; border-radius: 12px; cursor: crosshair; touch-action: pan-y; -webkit-user-select: none; user-select: none; }
  .wx-chart .a { fill: var(--tint); opacity: 0.6; }
  .wx-chart .b { fill: #B5CDD6; }
  .wx-chart .b.dim { opacity: 0.45; }
  .wx-chart .l { fill: none; stroke: var(--laguna); stroke-width: 2.5; stroke-linecap: round; }
  .wx-chart .at { stroke: var(--ink); stroke-dasharray: 2 3; }
  .wx-chart .dot { fill: var(--ink); }
  .wx-chart text { text-anchor: middle; font-size: 13px; fill: var(--muted); }
  .wx-chart .n { font-size: 14px; font-weight: 600; fill: var(--ink); }
  .wx-chart .r { font-size: 12px; font-weight: 500; fill: var(--laguna); }
  .wx-facts { margin: 16px 0 0; }
  .wx-facts > div { display: flex; justify-content: space-between; gap: 20px; padding: 14px 0; border-top: 1px solid var(--hairline); font-size: 15px; line-height: 1.45; }
  .wx-facts > div:first-child { border-top: 0; }
  .wx-facts dt { flex: none; color: var(--muted); }
  .wx-facts dd { margin: 0; font-weight: 600; text-align: right; }
  .wx-turns { display: flex; gap: 8px; margin: 6px 0 0; padding: 18px 0 0; border-top: 1px solid var(--hairline); list-style: none; font-size: 13px; line-height: 1.4; color: var(--muted); }
  .wx-turns li { flex: 1; }
  .wx-turns b { display: block; font-size: 16px; font-weight: 600; color: var(--ink); }
  .wx-note, .wx-by { margin: 18px 0 0; font-size: 13px; line-height: 1.5; color: var(--muted); }
  .wx-by { margin-top: 14px; }
  @media (min-width: 1000px) {
    .wx.ready .wx-day { display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr); gap: 48px; }
    .wx-told { display: flex; flex-direction: column; justify-content: flex-end; }
    .wx-facts { margin: 0; }
  }
  @media (max-width: 600px) {
    .wx-days { gap: 2px; margin: 0 -6px; }
    .wx-days button { border-radius: 14px; font-size: 13px; }
    .wx-days b { font-size: 16px; }
    .wx-day { padding: 22px 18px 20px; }
    .wx-day h3 { font-size: 22px; }
    .wx-turns { gap: 6px; font-size: 12px; }
    .wx-turns b { font-size: 14px; letter-spacing: -0.01em; }
  }
`;
