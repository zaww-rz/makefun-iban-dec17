// Fastest Bulk IBAN Checksum Validator — single byte pass, no per-line strings.
//
// Per line: strip U+0020 spaces, upper-case a-z. Fewer than 2 leading ASCII
// letters -> "XX INVALID". Otherwise CC is those letters and the line is
// VALID iff cleaned length is 15..34, it matches /^[A-Z]{2}\d{2}[A-Z0-9]+$/,
// and the first 4 characters moved to the end (letters as 10..35) are 1 mod 97.
//
// Speed (measured against variants on the practice test): the body
// (characters 5..end) is consumed two alphanumeric bytes at a time into one
// accumulator, reduced mod 97 whenever it passes 107374. That bound keeps
// every intermediate below 2^30 (107374 * 10000 + 3535 < 2^30), so V8 keeps
// the accumulator a Smi and the arithmetic stays in fast integer ops —
// letting it grow into a large double before reducing measured ~35% slower,
// and reducing at every character was slower too. The rotated head (CC as
// 4 digits + 2 check digits, a 6-digit number) is folded in at the end:
// total = body * 10^6 + head, and 10^6 mod 97 = 27. Bytes >= 0x80 and ASCII
// punctuation classify as invalid via the table, so non-ASCII letters can
// never be leading letters nor match the pattern. A fast path takes the
// common "LLDD" head with no intervening spaces; anything else falls back
// to the general space-skipping parse. Output is written byte-wise into a
// preallocated Buffer; no string is built per line.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

// VAL[b]: digit value 0..9, letter value 10..35 (either case), else -1.
const VAL = new Int8Array(256).fill(-1);
// MUL[b]: decimal width multiplier for appending b (10 digit, 100 letter).
const MUL = new Uint8Array(256);
for (let d = 0; d < 10; d++) { VAL[48 + d] = d; MUL[48 + d] = 10; }
for (let k = 0; k < 26; k++) {
  VAL[65 + k] = 10 + k; MUL[65 + k] = 100;
  VAL[97 + k] = 10 + k; MUL[97 + k] = 100;
}

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
let inName = null;
try {
  for (const f of readdirSync(inDir)) {
    if (f.endsWith('.in')) { inName = f; break; }
  }
} catch { /* no input directory: fall back to stdin */ }

let buf;
let outPath = null;
if (inName !== null) {
  buf = readFileSync(inDir + '/' + inName);
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
  outPath = outDir + '/' + inName.slice(0, -3) + '.out';
} else {
  buf = readFileSync(0);
}

const n = buf.length;
let out = Buffer.allocUnsafe(n + 1024);
let o = 0;
let i = 0;

while (i < n) {
  if (o + 11 > out.length) {
    const bigger = Buffer.allocUnsafe(out.length * 2 + 1024);
    out.copy(bigger, 0, 0, o);
    out = bigger;
  }
  // Skip leading spaces.
  while (i < n && buf[i] === 32) i++;
  if (i >= n) {
    // A final line of spaces with no LF.
    out[o] = 88; out[o + 1] = 88; out[o + 2] = 32;
    out[o + 3] = 73; out[o + 4] = 78; out[o + 5] = 86; out[o + 6] = 65;
    out[o + 7] = 76; out[o + 8] = 73; out[o + 9] = 68; out[o + 10] = 10;
    o += 11;
    break;
  }
  let b = buf[i];
  if (b === 10) { // empty line
    out[o] = 88; out[o + 1] = 88; out[o + 2] = 32;
    out[o + 3] = 73; out[o + 4] = 78; out[o + 5] = 86; out[o + 6] = 65;
    out[o + 7] = 76; out[o + 8] = 73; out[o + 9] = 68; out[o + 10] = 10;
    o += 11;
    i++;
    continue;
  }
  const v0 = VAL[b];
  if (v0 < 10) { // first cleaned character is not an ASCII letter
    out[o] = 88; out[o + 1] = 88; out[o + 2] = 32;
    out[o + 3] = 73; out[o + 4] = 78; out[o + 5] = 86; out[o + 6] = 65;
    out[o + 7] = 76; out[o + 8] = 73; out[o + 9] = 68; out[o + 10] = 10;
    o += 11;
    while (i < n && buf[i] !== 10) i++;
    if (i < n) i++;
    continue;
  }
  const c0 = b >= 97 ? b - 32 : b;
  let c1;
  let head;
  let fast = false;
  // Fast head: "LLDD" with no spaces between (compact and grouped layouts).
  // Out-of-range reads give undefined, whose VAL lookup fails every test
  // below, so no explicit bounds check is needed.
  if (VAL[buf[i + 1]] >= 10) {
    const d2 = VAL[buf[i + 2]];
    const d3 = VAL[buf[i + 3]];
    if (d2 >= 0 && d2 < 10 && d3 >= 0 && d3 < 10) {
      const b1 = buf[i + 1];
      c1 = b1 >= 97 ? b1 - 32 : b1;
      head = (v0 * 100 + VAL[b1]) * 100 + d2 * 10 + d3;
      i += 4;
      fast = true;
    }
  }
  if (!fast) {
    i++;
    while (i < n && buf[i] === 32) i++;
    if (i >= n || buf[i] === 10 || VAL[buf[i]] < 10) {
      // Second cleaned character missing or not an ASCII letter.
      out[o] = 88; out[o + 1] = 88; out[o + 2] = 32;
      out[o + 3] = 73; out[o + 4] = 78; out[o + 5] = 86; out[o + 6] = 65;
      out[o + 7] = 76; out[o + 8] = 73; out[o + 9] = 68; out[o + 10] = 10;
      o += 11;
      while (i < n && buf[i] !== 10) i++;
      if (i < n) i++;
      continue;
    }
    b = buf[i];
    const v1 = VAL[b];
    c1 = b >= 97 ? b - 32 : b;
    i++;

    // Two check digits (spaces may intervene).
    head = (v0 * 100 + v1) * 100;
    let ok = true;
    for (let k = 0; k < 2; k++) {
      while (i < n && buf[i] === 32) i++;
      if (i >= n || buf[i] === 10) { ok = false; break; }
      const dv = VAL[buf[i]];
      if (dv < 0 || dv > 9) { ok = false; break; }
      head += k === 0 ? dv * 10 : dv;
      i++;
    }
    if (!ok) {
      out[o] = c0; out[o + 1] = c1; out[o + 2] = 32;
      out[o + 3] = 73; out[o + 4] = 78; out[o + 5] = 86; out[o + 6] = 65;
      out[o + 7] = 76; out[o + 8] = 73; out[o + 9] = 68; out[o + 10] = 10;
      o += 11;
      while (i < n && buf[i] !== 10) i++;
      if (i < n) i++;
      continue;
    }
  }

  // Body: cleaned positions 4..end, two alphanumeric bytes at a time.
  // Length is judged at the end (pos), so long lines are still accumulated;
  // the frequent mod-97 reduction keeps acc a Smi however long they are.
  let pos = 4;
  let acc = 0;
  let bad = false;
  while (i < n) {
    b = buf[i];
    const v = VAL[b];
    if (v >= 0) {
      const b2 = buf[i + 1];
      const v2 = VAL[b2]; // undefined past the end: v2 >= 0 is false
      if (v2 >= 0) {
        pos += 2;
        acc = acc * (MUL[b] * MUL[b2]) + v * MUL[b2] + v2;
        if (acc > 107374) acc %= 97;
        i += 2;
        continue;
      }
      pos++;
      acc = acc * MUL[b] + v;
      if (acc > 107374) acc %= 97;
      i++;
      continue;
    }
    if (b === 32) { i++; continue; }
    if (b === 10) { i++; break; }
    bad = true;
    break;
  }
  if (bad) {
    while (i < n && buf[i] !== 10) i++;
    if (i < n) i++;
  }
  const valid = !bad && pos >= 15 && pos <= 34 &&
    ((acc % 97) * 27 + head) % 97 === 1;
  out[o] = c0; out[o + 1] = c1; out[o + 2] = 32;
  if (valid) {
    out[o + 3] = 86; out[o + 4] = 65; out[o + 5] = 76; out[o + 6] = 73;
    out[o + 7] = 68; out[o + 8] = 10;
    o += 9;
  } else {
    out[o + 3] = 73; out[o + 4] = 78; out[o + 5] = 86; out[o + 6] = 65;
    out[o + 7] = 76; out[o + 8] = 73; out[o + 9] = 68; out[o + 10] = 10;
    o += 11;
  }
}

const result = out.subarray(0, o);
if (outPath !== null) writeFileSync(outPath, result);
else writeFileSync(1, result);
