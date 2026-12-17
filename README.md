[![make.fun](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![rank](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/zaww-rz/makefun-iban-dec17/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![reward](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/zaww-rz/makefun-iban-dec17/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)

# Fastest Bulk IBAN Checksum Validator in Node

Entry for the make.fun bounty above. `main.ts` (plain JavaScript with an
import line, Node 22 standard library only) reads the single
`/input/<id>.in` file (or `MAKEFUN_INPUT_DIR`) and writes one answer per
line to `/output/<id>.out` (or `MAKEFUN_OUTPUT_DIR`); with no input
directory it falls back to stdin/stdout for local use.

Per line: spaces (U+0020) are stripped and the rest upper-cased. Fewer
than two leading ASCII letters gives `XX INVALID`. Otherwise `CC` is
those letters and the line is `VALID` iff the cleaned length is 15–34,
it matches `/^[A-Z]{2}\d{2}[A-Z0-9]+$/`, and the first four characters
moved to the end (letters as 10–35) are 1 mod 97. No country list is
checked, so `XX` can be valid and check digits `00`/`01`/`99` can pass.

## Method

One pass over the input `Buffer`, no per-line strings:

- A 256-entry table classifies each byte (digit value 0–9, letter value
  10–35 in either case, everything else — punctuation and bytes ≥ 0x80
  from non-ASCII letters — invalid) and gives its decimal width
  multiplier (10 or 100).
- A fast path takes the common `LLDD` head with no intervening spaces;
  anything else falls back to a general space-skipping parse.
- The body is consumed two alphanumeric bytes at a time into one
  accumulator, reduced mod 97 whenever it passes 107374. That bound
  keeps every intermediate below 2^30, so V8 keeps the accumulator a
  Smi and arithmetic stays in fast integer ops. Variants measured on
  the practice test: letting the accumulator grow to a large double
  before reducing was ~35% slower in-process; reducing at every
  character and template-copy output were also slower.
- The rotated head (CC as 4 digits + 2 check digits) is folded in at
  the end: `total = body * 10^6 + head`, with `10^6 mod 97 = 27`.
- Output is written byte-wise into a preallocated `Buffer`.

## Verification

- All three public examples (brief, edges, 95,189-line practice)
  reproduce the reference output byte for byte.
- Differential fuzzing against an independent naive reference
  (string/regex/`BigInt`): 60,013 generated lines — constructed valid
  IBANs including `XX` and check digits 00/01/02/97/98/99, one-char
  mutations, neighbour swaps, checksum-passing lengths 13–70, random
  spacing/casing, punctuation, non-ASCII letters (é, Ω, Ж), empty and
  spaces-only lines — 0 mismatches.
- `node test_main.mjs` runs standalone checks (brief example, edges,
  3,000 random lines vs a naive reference, file mode via tmp dirs).
- Benchmark (interleaved child-process CPU time, median of 7, local
  machine): practice test net of a do-nothing program ≈154 ms vs
  ≈280 ms for a naive split/regex/`BigInt` baseline (~1.8×); a
  synthetic 100,000-line mixed test ≈139 ms vs ≈251 ms.

## License

MIT — see [LICENSE](LICENSE).
