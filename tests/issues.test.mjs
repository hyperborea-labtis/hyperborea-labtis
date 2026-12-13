import { test } from "node:test";
import assert from "node:assert/strict";
import { issueStart } from "../src/data/issues.ts";

test("an undated paper sorts at the start of its issue year", () => {
  assert.equal(issueStart(9), Date.UTC(2026, 0, 1));
  assert.ok(issueStart(9) > Date.UTC(2025, 10, 30), "issue 9 goes above the dated papers of issue 8");
});

test("without a known issue there is nothing to fall back to", () => {
  assert.equal(issueStart(undefined), 0);
  assert.equal(issueStart(99), 0);
});
