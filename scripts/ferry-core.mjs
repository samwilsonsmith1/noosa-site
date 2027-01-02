// The ferry trip planner's rules, and where the ferry is about now, are the app's own (noosa
// src/lib/ferryTrip.ts). This turns them into js/ferry-core.js for the website:
//   node scripts/ferry-core.mjs <path to the noosa repo>
// Run it after changing them there; never edit js/ferry-core.js by hand.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const noosa = resolve(process.argv[2] ?? '../noosa');
const ts = createRequire(join(noosa, 'package.json'))('typescript');
const src = readFileSync(join(noosa, 'src/lib/ferryTrip.ts'), 'utf8');
const { outputText } = ts.transpileModule(src, { compilerOptions: { module: 'esnext', target: 'es2020', removeComments: true } });
const shared = [...outputText.matchAll(/^export function (\w+)/gm)].map((m) => m[1]);
writeFileSync(
  new URL('../js/ferry-core.js', import.meta.url),
  `// Made by scripts/ferry-core.mjs from the app's own ferry rules. Don't edit here.\n(function () {\n${outputText.replace(/^export /gm, '')}window.NoosaFerry = { ${shared.join(', ')} };\n})();\n`,
);
console.log('js/ferry-core.js written');
