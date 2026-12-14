#!/usr/bin/env node
// Reports how much of the UI text (every I18N_KEYS entry) each language translates.
//
//   npm run i18n:coverage                 table of languages and coverage
//   npm run i18n:coverage -- --missing zu list the keys Zulu still shows in English
//   npm run i18n:coverage -- --min 80     exit 1 if any language is below 80%
//
// A key counts as translated when translate() returns something other than its English
// fallback, whether the locale keys it by I18N key or by the English phrase.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const ts = require('typescript');

// Transpile i18n/ to CommonJS in a temp folder so plain Node can load it.
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'i18n-coverage-'));
function transpileDir(dir, rel = '') {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const source = path.join(dir, entry.name);
    const target = path.join(outDir, rel, entry.name);
    if (entry.isDirectory()) {
      fs.mkdirSync(target, { recursive: true });
      transpileDir(source, path.join(rel, entry.name));
    } else if (entry.name.endsWith('.ts')) {
      const { outputText } = ts.transpileModule(fs.readFileSync(source, 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
      });
      fs.writeFileSync(target.replace(/\.ts$/, '.js'), outputText);
    }
  }
}
transpileDir(path.join(root, 'i18n'));

const i18n = require(path.join(outDir, 'index.js'));
const { TRANSLATION_FALLBACKS } = require(path.join(outDir, 'keys.js'));
fs.rmSync(outDir, { recursive: true, force: true });

const args = process.argv.slice(2);
const missingFor = args.includes('--missing') ? args[args.indexOf('--missing') + 1] : null;
const min = args.includes('--min') ? Number(args[args.indexOf('--min') + 1]) : null;

const keys = Object.keys(TRANSLATION_FALLBACKS);
const rows = [];
for (const option of i18n.LANGUAGE_OPTIONS) {
  const code = option.code ?? option.value ?? option.id;
  if (!code || code === 'en') continue;
  i18n.setActiveLanguage(code);
  const missing = keys.filter((key) => i18n.translate(key) === TRANSLATION_FALLBACKS[key]);
  rows.push({ code, label: option.englishName ?? code, translated: keys.length - missing.length, missing });
}
i18n.setActiveLanguage('en');

if (missingFor) {
  const row = rows.find((r) => r.code === missingFor);
  if (!row) {
    console.error(`Unknown language "${missingFor}". Known: ${rows.map((r) => r.code).join(', ')}`);
    process.exit(2);
  }
  for (const key of row.missing) console.log(`${key}\t${TRANSLATION_FALLBACKS[key]}`);
  process.exit(0);
}

console.log(`${keys.length} UI strings\n`);
console.log('lang  coverage  translated  missing  language');
for (const row of rows.sort((a, b) => b.translated - a.translated)) {
  const pct = ((row.translated / keys.length) * 100).toFixed(1).padStart(6);
  console.log(`${row.code.padEnd(5)} ${pct}%  ${String(row.translated).padStart(10)}  ${String(row.missing.length).padStart(7)}  ${row.label}`);
}

if (min !== null) {
  const failing = rows.filter((r) => (r.translated / keys.length) * 100 < min);
  if (failing.length) {
    console.error(`\nBelow ${min}%: ${failing.map((r) => r.code).join(', ')}`);
    process.exit(1);
  }
}
