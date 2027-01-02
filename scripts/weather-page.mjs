// Noosa's weather for the next seven days: /weather/. The forecast itself is read and drawn in the
// visitor's browser (js/weather.js), so it's never older than the app's; this writes the page
// round it. It matches the app's day sheets (Sam, 29 Dec 2026: "a more detailed version of
// weather for future days", "but dont make it too overcluttered"), so one day shows at a time.
export function weatherPage({ built, photo }, h) {
  const { block, rowsCard } = h;
  return h.frame({
    path: '/weather/',
    title: 'Noosa weather and tide times: the next seven days',
    description: 'The Noosa forecast for the next seven days, hour by hour: temperature, rain, wind, UV and surf, and high and low tide times for the week.',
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

    <section class="wt" id="tides" aria-labelledby="tides-h" hidden>
      <h2 id="tides-h">The week’s tides</h2>
      <p class="wt-sub"></p>
      <div class="wt-card">
        <p class="wx-say wt-say"></p>
        <div class="wt-wave" tabindex="0" role="slider" aria-label="The week’s tides, one after another"></div>
        <table role="table">
          <thead><tr><td></td><th scope="col">High</th><th scope="col">Low</th></tr></thead>
          <tbody></tbody>
        </table>
        <p class="wx-note">Daylight tides are in bold. All of these are estimates for Laguna Bay, not for boating or crossing the bar.</p>
      </div>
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
    '        <li><strong><a href="/months/">Coming later in the year</a></strong><span class="s">What each month is usually like, and how warm the sea is.</span></li>',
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
  .wt { margin-top: 48px; scroll-margin-top: 96px; }
  .wt h2 { margin: 0; }
  .wt-sub { margin: 6px 0 16px; color: var(--ink-soft); }
  .wt-card { padding: 28px 32px 24px; background: var(--surface); border-radius: 20px; }
  .wt-say { margin-top: 0; margin-bottom: 4px; }
  .wt-wave { height: 132px; overflow: hidden; border-radius: 12px; cursor: crosshair; touch-action: pan-y; -webkit-user-select: none; user-select: none; }
  .wt-wave svg { display: block; }
  .wt-wave .a { fill: var(--tint); opacity: 0.6; }
  .wt-wave .s { stroke: var(--surface); }
  .wt-wave .l { fill: none; stroke: var(--laguna); stroke-width: 2; stroke-linejoin: round; }
  .wt-wave .dot { fill: var(--ink); }
  .wt-wave .now { fill: var(--surface); stroke: var(--ink); stroke-width: 2; }
  .wt-wave text { text-anchor: middle; font-size: 13px; font-weight: 600; fill: var(--ink); }
  .wt-wave .t { font-size: 12px; font-weight: 400; fill: var(--muted); }
  .wt table { width: 100%; margin-top: 14px; border-collapse: collapse; table-layout: fixed; font-size: 15px; line-height: 1.4; }
  .wt th, .wt td { padding: 11px 0; white-space: nowrap; text-align: left; font-weight: 400; color: var(--muted); }
  .wt thead td { width: 20%; }
  .wt thead th { padding-top: 0; font-size: 13px; }
  .wt tbody tr { border-top: 1px solid var(--hairline); }
  .wt tbody th { font-weight: 600; color: var(--ink); }
  .wt td span { display: inline-block; width: 50%; }
  .wt td .day { font-weight: 600; color: var(--ink); }
  /* With room, each day's times sit under its own part of the wave. */
  @media (min-width: 760px) {
    .wt table, .wt tbody { display: block; }
    .wt thead { display: none; }
    .wt tbody { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); }
    .wt tbody tr { display: block; border-top: 0; }
    .wt tbody th, .wt tbody td { display: block; padding: 0 4px; text-align: center; }
    .wt tbody th { padding-bottom: 8px; }
    .wt tbody td { padding-bottom: 12px; }
    .wt tbody td::before { content: attr(data-l); display: block; font-size: 13px; }
    .wt td span { display: block; width: auto; }
    .wt tbody td { min-height: 76px; }
    .wt-wave { height: 110px; }
    .wt td span:empty { display: none; }
  }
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
    .wt-card { padding: 22px 18px 20px; }
    .wt table { font-size: clamp(11.5px, 3.6vw, 14px); }
    .wt thead td { width: 18%; }
    .wx-turns { gap: 6px; font-size: 12px; }
    .wx-turns b { font-size: 14px; letter-spacing: -0.01em; }
  }
`;
