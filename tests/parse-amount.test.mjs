import assert from "node:assert/strict";
import { test } from "node:test";
import { parseAmount } from "../src/lib/parse-amount.ts";

test("amounts are read the way people type them in Belgium", () => {
  for (const [typed, expected] of [
    ["12,50", 12.5],
    ["12.50", 12.5],
    ["1250", 1250],
    ["1 250,50", 1250.5],
    ["1.250,50", 1250.5],
    ["1.250", 1250],
    ["1,250.50", 1250.5],
    ["-20", -20],
    ["45 €", 45],
    ["0", 0],
  ]) {
    assert.equal(parseAmount(typed), expected, typed);
  }
});

test("a text that is not an amount is refused, never guessed", () => {
  for (const typed of ["", "abc", "12a", "1,2,3", "--5", "1e5"]) {
    assert.ok(Number.isNaN(parseAmount(typed)), typed);
  }
});
