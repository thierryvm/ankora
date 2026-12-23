import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

/**
 * This repository is PUBLIC. Seed data must be visibly invented: every amount
 * is a whole multiple of 5. Real bills almost always carry cents, so a real
 * figure pasted here fails the test. No banned value is listed (not even
 * hashed), because such a list would itself reveal the figures.
 */
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SELF = "tests/no-real-data.test.mjs";
const read = (file) => readFileSync(resolve(root, file), "utf8");

const isInvented = (value) => Number.isInteger(value) && value % 5 === 0;

const TS_MONEY =
  /\b(?:balance|amount|provisioned_so_far|total_initial|remaining_balance|monthly_amount|monthly_limit|target_amount|current_amount|savings_target_amount|living_floor_amount)\s*:\s*(\d+(?:\.\d+)?)/g;
const SQL_MONEY = /(?<![\d.\w-])(\d+\.\d{2})(?![\d.\w-])/g;
const TEXT_MONEY = /(\d{1,3}(?:[ \u00a0\u202f]\d{3})*(?:,\d{1,2})?)[ \u00a0\u202f]?€/g;

function amountsIn(text, pattern) {
  return [...text.matchAll(pattern)].map((m) => ({
    raw: m[1],
    value: Number(m[1].replace(/[ \u00a0\u202f]/g, "").replace(",", ".")),
  }));
}

const REAL_DATA_LABELS = [
  /factures? r[ée]elles?/i,
  /cas r[ée]el/i,
  /relev[ée] (?:janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[ûu]t|septembre|octobre|novembre|d[ée]cembre) \d{4}/i,
  /_donnees-thierry/i,
];

for (const [file, pattern] of [
  ["src/lib/seed-fallback.ts", TS_MONEY],
  ["db/init.sql", SQL_MONEY],
]) {
  test(`${file} only holds invented amounts`, () => {
    const text = read(file);
    const amounts = amountsIn(text, pattern);
    assert.ok(amounts.length >= 20, "the scan must actually find the seed amounts");
    const suspicious = [...amounts, ...amountsIn(text, TEXT_MONEY)]
      .filter(({ value }) => !isInvented(value))
      .map(({ raw }) => raw);
    assert.deepEqual(suspicious, [], "seed amounts must be whole multiples of 5");
  });
}

test("the scan catches an amount with cents", () => {
  assert.equal(amountsIn("amount: 123.45,", TS_MONEY).every(({ value }) => isInvented(value)), false);
  assert.equal(amountsIn("('x', 123.45, 1)", SQL_MONEY).every(({ value }) => isInvented(value)), false);
  assert.equal(amountsIn("1 234,56 €", TEXT_MONEY).every(({ value }) => isInvented(value)), false);
});

test("no tracked text file is labelled as real personal data", () => {
  const files = execFileSync("git", ["ls-files", "-z", "--", "src", "db", "tests", "README.md", "public"], {
    cwd: root,
    encoding: "utf8",
  })
    .split("\0")
    .filter((file) => /\.(?:tsx?|mjs|js|sql|md|txt|json)$/.test(file) && file !== SELF);
  assert.ok(files.length > 50, "the scan must actually look somewhere");
  const hits = files.filter((file) => {
    const text = read(file);
    return REAL_DATA_LABELS.some((label) => label.test(text));
  });
  assert.deepEqual(hits, []);
});
