// The For businesses page (/business/): how a listing works, the house rules, and the form a
// business sends a new listing, a correction or its own photos through.
//
// It is written here and put in the same frame as every other page (scripts/build-pages.mjs),
// so its menu, top photo, type, cards and footer can't drift from the rest of the site.
// The app links here from About and from every place's page ("Is this your business?"),
// with ?place=<id>&name=<name>, which opens the form on Correct a listing with the place filled in.
//
// The form posts to the Supabase function submit-business. Keep the field names and ids as they
// are: the function and the script below both read them.

// When the words on this page last changed.
const UPDATED = '2026-12-23';

const ENDPOINT = 'https://umktkwggbjhwotnvafjo.supabase.co/functions/v1/submit-business';

const CSS = `
  .hero a.glass.go { padding: 0 18px; }
  .steps { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; margin: 0; padding: 0; list-style: none; }
  .steps > li { display: flex; flex-direction: column; gap: 8px; padding: 24px; background: var(--surface); border-radius: 20px; }
  .steps .num { display: flex; align-items: center; justify-content: center; width: 36px; height: 36px; margin-bottom: 4px; border-radius: 999px; background: var(--tint); color: var(--laguna); font-size: 15px; font-weight: 600; }
  .reach { padding: 24px; background: var(--surface); border-radius: 20px; }
  .reach p { margin: 0; max-width: 40em; font-size: 17px; line-height: 1.6; color: var(--ink-soft); }
  .reach a { font-weight: 600; }
  .steps p { margin: 0; font-size: 15px; line-height: 1.55; color: var(--ink-soft); }
  .line { display: inline-flex; align-items: center; min-height: 48px; margin-top: 4px; padding: 0 22px; border: 1px solid var(--line); border-radius: 999px; color: var(--ink); font-size: 15px; font-weight: 600; text-decoration: none; transition: border-color 0.25s ease, color 0.25s ease, transform 0.4s cubic-bezier(0.3, 1.5, 0.5, 1); }
  .line:hover { border-color: var(--ink); color: var(--ink); }
  .line:active { transform: scale(0.96); transition-duration: 0.25s, 0.25s, 0.09s; }

  /* Ask for cards: a button that opens a small form. It works with no mail app and, as a plain fold, with no scripts to open it. */
  .ask > summary { cursor: pointer; list-style: none; }
  .ask > summary::-webkit-details-marker { display: none; }
  .ask[open] > summary { display: none; }
  .ask .bf .fc { margin: 4px 0 0; }
  .ask .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 0 14px; }
  .ask .bf .fc > label:first-of-type { margin-top: 0; }
  .ask .bf select { height: 48px; }
  .bf { max-width: 640px; }
  .bf .fc { margin: 0 0 12px; padding: 24px; background: var(--surface); border-radius: 20px; }
  .bf .hint { margin: 4px 0 0; font-size: 14px; color: var(--muted); }
  .bf label { display: block; margin: 18px 0 6px; font-size: 15px; font-weight: 600; }
  .bf .opt { font-size: 15px; font-weight: 400; color: var(--muted); }
  .bf input[type=text], .bf input[type=email], .bf input[type=tel], .bf input[type=url], .bf select, .bf textarea { width: 100%; min-height: 48px; padding: 11px 14px; border: 1px solid var(--border); border-radius: 12px; background: #F7F9F9; color: var(--ink); font: inherit; transition: border-color 0.2s ease, background-color 0.2s ease; }
  .bf input:hover, .bf select:hover, .bf textarea:hover { border-color: var(--knob); }
  .bf input[type=text]:focus, .bf input[type=email]:focus, .bf input[type=tel]:focus, .bf input[type=url]:focus, .bf select:focus, .bf textarea:focus { outline: 2px solid var(--laguna); outline-offset: 1px; border-color: transparent; background: var(--surface); }
  .bf textarea { min-height: 130px; resize: vertical; }
  .bf input[type=file] { max-width: 100%; margin-top: 14px; font: inherit; font-size: 14px; color: var(--ink-soft); }
  .bf input[type=file]::file-selector-button { min-height: 40px; margin-right: 12px; padding: 0 18px; border: 1px solid var(--line); border-radius: 999px; background: transparent; color: var(--ink); font: inherit; font-size: 14px; font-weight: 600; cursor: pointer; transition: border-color 0.25s ease; }
  .bf input[type=file]::file-selector-button:hover { border-color: var(--ink); }
  .bf .choice { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
  .bf .choice label { display: flex; align-items: center; min-height: 44px; margin: 0; padding: 0 18px; border: 1px solid var(--border); border-radius: 999px; font-weight: 500; color: var(--ink-soft); cursor: pointer; transition: color 0.25s ease, background-color 0.25s ease, border-color 0.25s ease, transform 0.4s cubic-bezier(0.3, 1.5, 0.5, 1); }
  .bf .choice label:hover { border-color: var(--ink); color: var(--ink); }
  .bf .choice label:active { transform: scale(0.96); transition-duration: 0.25s, 0.25s, 0.25s, 0.09s; }
  .bf .choice input { position: absolute; opacity: 0; pointer-events: none; }
  .bf .choice label:has(input:checked) { background: var(--ink); border-color: var(--ink); color: #fff; font-weight: 600; }
  .bf .choice label:has(input:focus-visible) { outline: 2px solid var(--laguna); outline-offset: 3px; }
  .bf .tick { display: flex; align-items: flex-start; gap: 12px; margin-top: 16px; font-size: 15px; font-weight: 400; color: var(--ink-soft); }
  .bf .tick input { flex: none; width: 22px; height: 22px; margin-top: 1px; accent-color: var(--ink); }
  .bf .count { margin: 8px 0 0; white-space: normal; }
  .bf .trap { position: absolute; left: -9999px; width: 1px; height: 1px; overflow: hidden; }
  .bf .send { display: flex; justify-content: center; width: 100%; margin-top: 24px; border: 0; font: inherit; font-size: 16px; font-weight: 600; cursor: pointer; }
  .bf .send:disabled { opacity: 0.55; cursor: default; }
  .bf .message { margin: 14px 0 0; font-size: 15px; }
  .bf .message:empty { display: none; }
  .bf .message.error { color: #A3402E; }
  .bf .small { margin: 16px 0 0; font-size: 13px; color: var(--muted); }
  .bf .done { padding: 40px 24px; text-align: center; }
  .bf .done p { margin: 8px auto 0; max-width: 30em; font-size: 15px; color: var(--ink-soft); }
  @keyframes done-in { from { opacity: 0; transform: translateY(12px); } }
  @media screen and (prefers-reduced-motion: no-preference) { .bf .done { animation: done-in 0.6s cubic-bezier(0.2, 0.7, 0.2, 1) both; } }
  @media (max-width: 800px) {
    .steps > li, .reach, .bf .fc { padding: 20px 18px; }
    .ask .pair { grid-template-columns: 1fr; }
  }
`;

const FORM = `      <div class="bf">
        <form id="form" novalidate>
          <div class="fc">
            <h3>The business</h3>
            <div class="choice" role="radiogroup" aria-label="What would you like to do">
              <label><input type="radio" name="kind" value="new" checked><span>Add a business</span></label>
              <label><input type="radio" name="kind" value="edit"><span>Correct a listing</span></label>
            </div>
            <input type="hidden" name="place_id" id="place_id">

            <label for="business_name">Business name</label>
            <input type="text" id="business_name" name="business_name" required maxlength="120" autocomplete="organization">

            <label for="website">Website <span class="opt">(optional)</span></label>
            <input type="url" id="website" name="website" maxlength="300" inputmode="url" placeholder="yourbusiness.com.au" autocomplete="url">

            <label for="details" id="details_label">About the business</label>
            <p class="hint" id="details_hint">What it is, where it is, opening hours, and anything a visitor should know.</p>
            <textarea id="details" name="details" required maxlength="4000" aria-describedby="details_hint"></textarea>
          </div>

          <div class="fc">
            <h3>Photos <span class="opt">(optional)</span></h3>
            <p class="hint">Up to 6 of your own photos. Landscape or portrait, the bigger the better. We remove location data from them.</p>
            <input type="file" id="photos" name="photos" accept="image/jpeg,image/png,image/heic,image/heif,image/webp" multiple aria-label="Choose photos">
            <p class="count" id="photo_count" aria-live="polite"></p>
            <label class="tick" for="photos_permission">
              <input type="checkbox" id="photos_permission" name="photos_permission">
              <span>I own these photos, or have the photographer's permission, and I let the Noosa App use them, with credit, in the app, on its website and to promote the app.</span>
            </label>
          </div>

          <div class="fc">
            <h3>Your details</h3>
            <p class="hint">So we can check with you before anything changes. We don't publish them.</p>
            <label for="contact_name">Your name</label>
            <input type="text" id="contact_name" name="contact_name" required maxlength="120" autocomplete="name">

            <label for="email">Email</label>
            <input type="email" id="email" name="email" required maxlength="200" autocomplete="email">

            <label for="phone">Phone <span class="opt">(optional)</span></label>
            <input type="tel" id="phone" name="phone" maxlength="40" autocomplete="tel">

            <label for="relationship">Your connection to the business</label>
            <select id="relationship" name="relationship" required>
              <option value="">Choose one</option>
              <option value="Owner">Owner</option>
              <option value="Manager">Manager</option>
              <option value="Staff">Staff</option>
              <option value="Marketing or agency">Marketing or agency</option>
              <option value="Other">Other</option>
            </select>

            <div class="trap" aria-hidden="true">
              <label for="company_fax">Leave this empty</label>
              <input type="text" id="company_fax" name="company_fax" tabindex="-1" autocomplete="off">
            </div>

            <button type="submit" class="btn send" id="submit">Send</button>
            <p class="message" id="message" role="status" aria-live="polite"></p>
            <p class="small">We use your details only to check this and reply. See our <a href="/privacy/">privacy policy</a>.</p>
          </div>
        </form>

        <div class="fc done" id="done" hidden>
          <h3>Thanks, it's on its way</h3>
          <p>We'll check it and be in touch if we need anything. Nothing changes in the app until we have.</p>
        </div>
      </div>`;

// The cards go through the same form function as a listing, marked so nobody takes them for one.
const CARDS = `      <details class="ask" id="ask">
        <summary class="line">Ask for cards</summary>
        <div class="bf">
          <form class="fc" id="cards-form" novalidate>
            <label for="c_business">Business name</label>
            <input type="text" id="c_business" name="business" required maxlength="100" autocomplete="organization">

            <label for="c_where">Where to drop them</label>
            <input type="text" id="c_where" name="where" required maxlength="300" autocomplete="street-address" placeholder="Street and suburb">

            <label for="c_many">About how many</label>
            <select id="c_many" name="many">
              <option value="A handful">A handful</option>
              <option value="About 50" selected>About 50</option>
              <option value="About 100">About 100</option>
              <option value="More than 100">More than 100</option>
            </select>

            <div class="pair">
              <div>
                <label for="c_name">Your name</label>
                <input type="text" id="c_name" name="contact" required maxlength="120" autocomplete="name">
              </div>
              <div>
                <label for="c_email">Email</label>
                <input type="email" id="c_email" name="email" required maxlength="200" autocomplete="email">
              </div>
            </div>

            <div class="trap" aria-hidden="true">
              <label for="c_fax">Leave this empty</label>
              <input type="text" id="c_fax" name="company_fax" tabindex="-1" autocomplete="off">
            </div>

            <button type="submit" class="btn send">Send</button>
            <p class="message" role="status" aria-live="polite"></p>
            <p class="small">Or email <a href="mailto:noosaapp@gmail.com?subject=Cards%20for%20our%20front%20desk">noosaapp@gmail.com</a>. We use your details only to get the cards to you. See our <a href="/privacy/">privacy policy</a>.</p>
          </form>
          <div class="fc done" id="cards-done" tabindex="-1" hidden>
            <h3>Thanks, that's with us</h3>
            <p>We'll email you to sort out a time to drop them in.</p>
          </div>
        </div>
      </details>`;

const SCRIPT = `<script>
(function () {
  // Ask for cards.
  var d = document;
  var ask = d.getElementById('ask');
  var form = d.getElementById('cards-form');
  if (!form) return;
  var message = form.querySelector('.message');
  var send = form.querySelector('.send');
  ask.addEventListener('toggle', function () { if (ask.open) form.elements.business.focus(); });
  function fail(text, field) {
    message.textContent = text;
    message.className = 'message error';
    if (field) field.focus();
  }
  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    var f = form.elements;
    message.textContent = '';
    var empty = [f.business, f.where, f.contact, f.email].find(function (x) { return !x.value.trim(); });
    if (empty) return fail(form.querySelector('label[for=' + empty.id + ']').textContent + ' is missing.', empty);
    if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(f.email.value.trim())) return fail('That email doesn\\u2019t look right.', f.email);
    var data = new FormData();
    data.append('kind', 'new');
    data.append('business_name', 'Cards for ' + f.business.value.trim());
    data.append('details', 'CARDS REQUEST, not a listing.\\nHow many: ' + f.many.value + '\\nWhere: ' + f.where.value.trim());
    data.append('contact_name', f.contact.value.trim());
    data.append('email', f.email.value.trim());
    data.append('relationship', 'Other');
    data.append('company_fax', f.company_fax.value);
    send.disabled = true;
    send.textContent = 'Sending\\u2026';
    try {
      var res = await fetch('${ENDPOINT}', { method: 'POST', body: data });
      var body = await res.json().catch(function () { return {}; });
      if (!res.ok) throw new Error(body.error || '');
      form.hidden = true;
      var done = d.getElementById('cards-done');
      done.hidden = false;
      done.focus();
    } catch (err) {
      fail((err && !(err instanceof TypeError) && err.message) || 'That didn\\u2019t send. Please try again, or email us at noosaapp@gmail.com.');
    } finally {
      send.disabled = false;
      send.textContent = 'Send';
    }
  });
})();
(function () {
  var ENDPOINT = '${ENDPOINT}';
  var MAX_PHOTOS = 6;
  var MAX_SIDE = 2560; // big enough for a full-screen photo; also keeps the upload small
  var d = document;
  var form = d.getElementById('form');
  var message = d.getElementById('message');
  var submit = d.getElementById('submit');
  var photosInput = d.getElementById('photos');
  var photoCount = d.getElementById('photo_count');
  var area = d.getElementById('form-area');
  if (!form) return;

  // Opened from a place in the app: ?place=season&name=Season
  var params = new URLSearchParams(location.search);
  if (params.get('place')) {
    form.kind.value = 'edit';
    form.place_id.value = params.get('place');
    form.business_name.value = params.get('name') || '';
    // From a place in the app, go straight to the form, past the intro.
    area.scrollIntoView({ behavior: 'auto' });
  }

  function updateKind() {
    var edit = form.kind.value === 'edit';
    d.getElementById('details_label').textContent = edit ? 'What should we change?' : 'About the business';
    d.getElementById('details_hint').textContent = edit
      ? 'Tell us what\\u2019s wrong or out of date, and what it should say.'
      : 'What it is, where it is, opening hours, and anything a visitor should know.';
  }
  [].forEach.call(form.querySelectorAll('input[name=kind]'), function (r) { r.addEventListener('change', updateKind); });
  updateKind();

  photosInput.addEventListener('change', function () {
    var n = photosInput.files.length;
    photoCount.textContent = n === 0 ? '' : n > MAX_PHOTOS ? 'That\\u2019s ' + n + '. Please choose up to ' + MAX_PHOTOS + '.' : n + ' photo' + (n === 1 ? '' : 's') + ' chosen';
  });

  // Redraws a photo as a JPEG no bigger than MAX_SIDE, which also drops its location data.
  // If the browser can't read it (some HEIC files), it goes as it is.
  async function prepare(file) {
    try {
      var url = URL.createObjectURL(file);
      var img = await new Promise(function (resolve, reject) {
        var i = new Image();
        i.onload = function () { resolve(i); };
        i.onerror = reject;
        i.src = url;
      });
      var scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
      var canvas = d.createElement('canvas');
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = Math.round(img.naturalHeight * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      var blob = await new Promise(function (resolve) { canvas.toBlob(resolve, 'image/jpeg', 0.9); });
      if (!blob) return file;
      return new File([blob], file.name.replace(/\\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
    } catch (e) {
      return file;
    }
  }

  function fail(text, field) {
    message.textContent = text;
    message.className = 'message error';
    if (field) field.focus();
  }

  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    message.textContent = '';
    var required = [form.business_name, form.details, form.contact_name, form.email, form.relationship];
    var empty = required.find(function (f) { return !f.value.trim(); });
    if (empty) return fail('Please fill in the highlighted field.', empty);
    if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(form.email.value.trim())) return fail('That email doesn\\u2019t look right.', form.email);
    var files = [].slice.call(photosInput.files);
    if (files.length > MAX_PHOTOS) return fail('Please choose up to ' + MAX_PHOTOS + ' photos.', photosInput);
    if (files.length && !form.photos_permission.checked) return fail('Please tick the box to confirm you own the photos or may share them.', form.photos_permission);

    submit.disabled = true;
    submit.textContent = files.length ? 'Sending photos\\u2026' : 'Sending\\u2026';
    try {
      var data = new FormData(form);
      data.delete('photos');
      for (var i = 0; i < files.length; i++) data.append('photos', await prepare(files[i]));
      var res = await fetch(ENDPOINT, { method: 'POST', body: data });
      var body = await res.json().catch(function () { return {}; });
      if (!res.ok) throw new Error(body.error || 'Something went wrong. Please try again.');
      form.hidden = true;
      d.getElementById('done').hidden = false;
      area.scrollIntoView({ behavior: 'smooth' });
    } catch (err) {
      fail(err.message || 'Something went wrong. Please try again.');
    } finally {
      submit.disabled = false;
      submit.textContent = 'Send';
    }
  });
})();
</script>
`;

/** The page. `photo` is its top photo (HERO in build-pages.mjs), the rest are that file's own helpers. */
export function businessPage({ photo, built }, { frame, block, rowsCard }) {
  const content = `${block(
    'how',
    'How it works',
    '',
    `      <ol class="steps">
        <li><span class="num" aria-hidden="true">1</span><h3>Send us your details</h3><p>A new listing or a fix to an old one: your hours, what you do, your website.</p></li>
        <li><span class="num" aria-hidden="true">2</span><h3>We check it</h3><p>We check it against your own site and write it up in the app's voice. A local approves every one before it goes in.</p></li>
        <li><span class="num" aria-hidden="true">3</span><h3>You're in</h3><p>Visitors find you on the map, in Explore, in ideas for a day, and can add you to their plan.</p></li>
      </ol>`,
  )}

${block(
  'contact',
  'Get in touch',
  '',
  `      <div class="reach">
        <p>Email <a href="mailto:noosaapp@gmail.com">noosaapp@gmail.com</a> and you'll get Sam or Jasmin, the two locals who make the app. For a listing, a correction or photos, <a href="#form-area">the form</a> is quickest.</p>
      </div>`,
)}

${block(
  'rules',
  'A few house rules',
  '',
  rowsCard([
    "        <li><strong>Your own photos.</strong> Photos you send must be your own, or ones you're allowed to share.</li>",
    '        <li><strong>Food deals and events are welcome.</strong> We never list happy hours, drink deals or drink prices (Queensland liquor law).</li>',
    "        <li><strong>What's true, kept current.</strong> We write what's true from your own site. Tell us when something changes.</li>",
  ]),
)}

${block(
  'cards',
  'Cards for your front desk',
  "Hotels, cafes and shops can hand guests a small card with a QR code to the app. Free, and we'll drop them in.",
  CARDS,
)}

${block(
  'form-area',
  'Add or update your business',
  'Tell us about a Noosa business that should be in the Noosa App, or what to fix in a listing. We check everything ourselves before it goes into the app.',
  FORM,
)}`;

  return frame({
    path: '/business/',
    title: 'Free listings for Noosa businesses: add or update yours',
    description: 'List your Noosa business in the Noosa App for free, fix your listing, send photos or ask for cards. Use the form, or email Sam and Jasmin at noosaapp@gmail.com.',
    ogTitle: 'Add or update your business',
    ogDescription: 'Listings in the Noosa App are free. Send us your details, your own photos or a correction.',
    name: 'For businesses',
    modified: UPDATED,
    hero: {
      photo,
      pills: ['<a class="glass go" href="#form-area">Add or update a listing</a>'],
      h1: 'Be in the app visitors use to plan their days.',
      sub: 'Listings are free and we choose places on merit. Help us get yours right.',
    },
    rail: 'toc',
    content,
    script: SCRIPT,
    css: CSS,
    built,
  });
}
