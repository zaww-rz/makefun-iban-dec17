// Standalone tests for main.ts: brief example, edge cases, constructed
// valid IBANs (incl. XX and check digits 00/01/99), and the
// MAKEFUN_INPUT_DIR / MAKEFUN_OUTPUT_DIR file mode. Uses only tmp files.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const mainTs = join(dirname(fileURLToPath(import.meta.url)), 'main.ts');
const runStdin = (input) =>
  execFileSync('node', [mainTs], { input, encoding: 'utf8' });

// Brief example.
assert.equal(
  runStdin('GB82 WEST 1234 5698 7654 32\nDE89 3704 0044 0532 0130 01\n12345\n'),
  'GB VALID\nDE INVALID\nXX INVALID\n');

// Edges: case, spacing, lengths, check digits, non-ASCII, punctuation, empty.
const edges = [
  ['gb82 west 1234 5698 7654 32', 'GB VALID'],
  ['  GB82  WEST 1234 5698 7654 32  ', 'GB VALID'],
  ['Gb82wEsT12345698765432', 'GB VALID'],
  ['GB82 WEST 1234 5698 7654 33', 'GB INVALID'],
  ['DE89 3704 0044 0532 0130 00', 'DE VALID'],
  ['NO71Q1223811277', 'NO VALID'], // 15 chars
  ['PL228327O90T70N1Z5C468B5YQ3484B8X4', 'PL VALID'], // 34 chars
  ['AZ17206969X829', 'AZ INVALID'], // 14 chars, checksum passes
  ['AL273010411261D26162815820287B11031', 'AL INVALID'], // 35 chars
  ['BX679992518568711090', 'BX VALID'],
  ['VA005729125735O2340', 'VA VALID'], // check digits 00
  ['RS01W904999B58R535IJ490L756', 'RS VALID'], // check digits 01
  ['IL9997128536H0L0OD3097218XA133605', 'IL VALID'], // check digits 99
  ['XX831234567890123456', 'XX VALID'],
  ['', 'XX INVALID'],
  ['   ', 'XX INVALID'],
  ['1GB82WEST12345698765432', 'XX INVALID'],
  ['G1', 'XX INVALID'],
  ['ÉB363604407884533003', 'XX INVALID'],
  ['GÉ82540050944221304033634906526', 'XX INVALID'],
  ['GI811427ü393U9019L7W', 'GI INVALID'],
  ['GB8A WEST 1234 5698 7654 32', 'GB INVALID'], // letter in check digits
  ['GB82-WEST-1234-5698-7654-32', 'GB INVALID'],
  ['A', 'XX INVALID'],
  ['AB', 'AB INVALID'],
  ['-GB82WEST12345698765432', 'XX INVALID'],
  ['G-B82WEST12345698765432', 'XX INVALID'],
  ['G[B82WEST12345698765432', 'XX INVALID'],
  ['`GB82WEST12345698765432', 'XX INVALID'],
  ['g{b82west12345698765432', 'XX INVALID'],
  ['GB82WEST1234569876543@', 'GB INVALID'],
];
assert.equal(
  runStdin(edges.map(([line]) => line).join('\n') + '\n'),
  edges.map(([, want]) => want).join('\n') + '\n');

// Constructed valid IBANs across lengths, verified against a naive BigInt
// reference written independently here.
function naive(line) {
  const s = line.replace(/ /g, '').toUpperCase();
  if (!/^[A-Z][A-Z]/.test(s)) return 'XX INVALID';
  const cc = s.slice(0, 2);
  if (s.length < 15 || s.length > 34 || !/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(s)) return cc + ' INVALID';
  const rot = s.slice(4) + s.slice(0, 4);
  let digits = '';
  for (const ch of rot) digits += ch >= 'A' && ch <= 'Z' ? String(ch.charCodeAt(0) - 55) : ch;
  return cc + (BigInt(digits) % 97n === 1n ? ' VALID' : ' INVALID');
}
let seed = 42;
const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
const lines = [];
for (let t = 0; t < 3000; t++) {
  const len = 10 + Math.floor(rnd() * 30);
  let s = '';
  for (let k = 0; k < len; k++) s += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 '[Math.floor(rnd() * 37)];
  lines.push(s);
}
assert.equal(
  runStdin(lines.join('\n') + '\n'),
  lines.map(naive).join('\n') + '\n');

// Empty input produces no output; a lone LF is one empty line.
assert.equal(runStdin(''), '');
assert.equal(runStdin('\n'), 'XX INVALID\n');

// File mode via MAKEFUN_INPUT_DIR / MAKEFUN_OUTPUT_DIR.
const dir = mkdtempSync(join(tmpdir(), 'iban-test-'));
try {
  const inDir = join(dir, 'in'), outDir = join(dir, 'out');
  execFileSync('mkdir', ['-p', inDir, outDir]);
  writeFileSync(join(inDir, 'case1.in'), 'GB82 WEST 1234 5698 7654 32\n12345\n');
  execFileSync('node', [mainTs], {
    env: { ...process.env, MAKEFUN_INPUT_DIR: inDir, MAKEFUN_OUTPUT_DIR: outDir },
    input: '',
  });
  assert.equal(readFileSync(join(outDir, 'case1.out'), 'utf8'), 'GB VALID\nXX INVALID\n');
} finally {
  rmSync(dir, { recursive: true, force: true });
}

console.log('all tests passed');
