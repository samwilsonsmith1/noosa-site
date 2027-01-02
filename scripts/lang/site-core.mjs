// The translator is the app's own (noosa src/lib/i18n/engine.ts). This turns it into js/lang-core.js
// for the website: node scripts/lang/site-core.mjs <path to the noosa repo>. Run it after changing
// the engine there; never edit js/lang-core.js by hand.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const noosa = resolve(process.argv[2] ?? '../noosa');
const ts = createRequire(join(noosa, 'package.json'))('typescript');
const src = readFileSync(join(noosa, 'src/lib/i18n/engine.ts'), 'utf8');
const { outputText } = ts.transpileModule(src, { compilerOptions: { module: 'esnext', target: 'es2020', removeComments: true } });
const body = outputText.replace(/^export /gm, '');
writeFileSync(new URL('../../js/lang-core.js', import.meta.url), `// Made by scripts/lang/site-core.mjs from the app's own translator. Don't edit here.\n(function () {\n${body}window.NoosaLang = { makeTranslator: makeTranslator };\n})();\n`);
console.log('js/lang-core.js written');
