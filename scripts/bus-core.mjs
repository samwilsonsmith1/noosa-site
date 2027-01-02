// The bus trip planner's rules, and how the live feed is read, are the app's own (noosa
// src/lib/busTrip.ts). This turns them into js/bus-core.js for the website:
//   node scripts/bus-core.mjs <path to the noosa repo>
// Run it after changing them there; never edit js/bus-core.js by hand.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const noosa = resolve(process.argv[2] ?? '../noosa');
const ts = createRequire(join(noosa, 'package.json'))('typescript');
const src = readFileSync(join(noosa, 'src/lib/busTrip.ts'), 'utf8');
const { outputText } = ts.transpileModule(src, { compilerOptions: { module: 'esnext', target: 'es2020', removeComments: true } });
const shared = [...outputText.matchAll(/^export (?:function|const) (\w+)/gm)].map((m) => m[1]);
writeFileSync(
  new URL('../js/bus-core.js', import.meta.url),
  `// Made by scripts/bus-core.mjs from the app's own bus rules. Don't edit here.\n(function () {\n${outputText.replace(/^export /gm, '')}window.NoosaBus = { ${shared.join(', ')} };\n})();\n`,
);
console.log('js/bus-core.js written');
