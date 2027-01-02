// The languages the app and this website can be read in (Sam, 2 Jan 2027). `locale` is whose
// dates and day names are used. The app has the same list in its src/lib/i18n/languages.ts, so a
// new one goes in both, with its words in words/<code>.json.
export const LANGUAGES = [
  { code: 'id', name: 'Bahasa Indonesia', english: 'Indonesian', locale: 'id-ID' },
  { code: 'ms', name: 'Bahasa Melayu', english: 'Malay', locale: 'ms-MY', dot: true },
  { code: 'cs', name: 'Čeština', english: 'Czech', locale: 'cs-CZ' },
  { code: 'da', name: 'Dansk', english: 'Danish', locale: 'da-DK' },
  { code: 'de', name: 'Deutsch', english: 'German', locale: 'de-DE' },
  { code: 'es', name: 'Español', english: 'Spanish', locale: 'es-ES' },
  { code: 'fr', name: 'Français', english: 'French', locale: 'fr-FR' },
  { code: 'it', name: 'Italiano', english: 'Italian', locale: 'it-IT' },
  { code: 'nl', name: 'Nederlands', english: 'Dutch', locale: 'nl-NL' },
  { code: 'pl', name: 'Polski', english: 'Polish', locale: 'pl-PL' },
  { code: 'pt', name: 'Português', english: 'Portuguese', locale: 'pt-BR' },
  { code: 'nb', name: 'Norsk', english: 'Norwegian', locale: 'nb-NO' },
  { code: 'fi', name: 'Suomi', english: 'Finnish', locale: 'fi-FI' },
  { code: 'sv', name: 'Svenska', english: 'Swedish', locale: 'sv-SE' },
  { code: 'vi', name: 'Tiếng Việt', english: 'Vietnamese', locale: 'vi-VN' },
  { code: 'hi', name: 'हिन्दी', english: 'Hindi', locale: 'hi-IN', stop: '।', dot: true },
  { code: 'th', name: 'ไทย', english: 'Thai', locale: 'th-TH-u-ca-gregory', stop: '', dot: true },
  { code: 'ja', name: '日本語', english: 'Japanese', locale: 'ja-JP', stop: '。', gap: '', dot: true },
  { code: 'ko', name: '한국어', english: 'Korean', locale: 'ko-KR', dot: true },
  { code: 'zh-Hans', name: '简体中文', english: 'Chinese, simplified', locale: 'zh-CN', stop: '。', gap: '', dot: true },
  { code: 'zh-Hant', name: '繁體中文', english: 'Chinese, traditional', locale: 'zh-TW', stop: '。', gap: '', dot: true },
];
