// Traditional Chinese (as written in Taiwan) made from the Simplified words, so it's never
// written twice. Run it after changing words/zh-Hans.json or words/site/zh-Hans.json:
//   npm i --prefix /tmp/opencc opencc-js && node scripts/lang/hant.mjs /tmp/opencc
// opencc-js is free and only used here; the site's build doesn't need it. FIX is for the words
// it leaves the mainland way.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { CODES, ROWS } from './find.mjs';

export const FIX = [
  ['賬號', '帳號'],
  ['稽核', '審核'],
  ['加載', '載入'],
  ['號站臺', '號月臺'],
  ['獲取應用', '取得App'],
  ['應用', 'App'],
  ['許可權', '權限'],
  ['專案', '項目'],
  ['型別', '類型'],
  ['執行', '運行'],
  ['訪問', '前往'],
  ['檢視', '查看'],
  ['視窗', '窗口'],
  ['高階板', '高級板'],
  ['二維碼', 'QR Code'],
  ['複製郵箱地址', '複製電子郵件地址'],
  ['郵箱', '電子信箱'],
  ['看錶演', '看表演'],
  ['姜', '薑'],
  ['巴釐', '峇里'],
  ['劃皮艇', '划皮艇'],
  ['劃獨木舟', '划獨木舟'],
  ['巖池', '岩池'],
  ['徒步', '健行'],
  ['考拉', '無尾熊'],
  ['三臥', '三房'],
  ['水平都', '程度都'],
  ['土豆丸', '馬鈴薯麵疙瘩'],
  ['芝士', '起司'],
  ['檯球', '撞球'],
  ['銀行卡', '信用卡或金融卡'],
  ['澳大利亞', '澳洲'],
  ['演出', '表演'],
  ['攝像頭', '即時影像'],
  ['臺', '台'],
  ['集市', '市集'],
  ['腳踏車', '自行車'],
  ['公交車', '公車'],
  ['公交', '公車'],
];
export const toHant = (convert) => (s) => FIX.reduce((t, [a, b]) => t.replaceAll(a, b), convert(s)).replaceAll('“', '「').replaceAll('”', '」');

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { Converter } = createRequire(`${process.argv[2] ?? '/tmp/opencc'}/`)('opencc-js');
  const hant = toHant(Converter({ from: 'cn', to: 'twp' }));
  for (const dir of ['words', 'words/site']) {
    const at = (code) => fileURLToPath(new URL(`${dir}/${code}.json`, import.meta.url));
    const words = JSON.parse(readFileSync(at('zh-Hans'), 'utf8'));
    const lines = Object.entries(words).map(([en, zh]) => `${JSON.stringify(en)}:${JSON.stringify(zh === en ? en : hant(zh))}`);
    writeFileSync(at('zh-Hant'), `{\n${lines.join(',\n')}\n}\n`);
    console.log(dir, lines.length);
  }
  const at = CODES.indexOf('zh-Hans') + 1;
  const find = ROWS.trim().split('\n').flatMap((row) => row.split('|')[at].split(',')).map((w) => [w, hant(w)]);
  writeFileSync(new URL('./find-hant.json', import.meta.url), `${JSON.stringify(Object.fromEntries(find), null, 1)}\n`);
}
