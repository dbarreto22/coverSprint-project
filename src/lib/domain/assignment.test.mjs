import assert from "node:assert/strict";
import { test } from "node:test";
import { assignMaximumCoverage, AssignmentComplexityLimitError } from "./assignment.ts";

const first = { instructorId: "a", responseId: "response-a", serverReceivedAt: "2026-12-14T00:00:00Z" };
const second = { instructorId: "b", responseId: "response-b", serverReceivedAt: "2026-12-14T00:01:00Z" };
const slot = (id, startsAt, endsAt, candidates = [first]) => ({ id, startsAt, endsAt, candidates });
const at = (time) => "2026-12-15T" + time + "Z";
const base = slot("base", at("09:00:00"), at("10:00:00"));

for (const [label, start, end, gap, count] of [
  ["full overlap", "09:00:00", "10:00:00", 0, 1],
  ["partial overlap", "09:45:00", "10:45:00", 30, 1],
  ["containment", "09:15:00", "09:45:00", 30, 1],
  ["adjacency with gap", "10:00:00", "11:00:00", 30, 1],
  ["15 minutes", "10:15:00", "11:00:00", 30, 1],
  ["one microsecond below boundary", "10:29:59.999999", "11:00:00", 30, 1],
  ["exact boundary", "10:30:00", "11:00:00", 30, 2],
  ["above boundary", "10:31:00", "11:00:00", 30, 2],
  ["zero gap adjacency", "10:00:00", "11:00:00", 0, 2],
  ["15 minute setting", "10:15:00", "11:00:00", 15, 2],
  ["reverse partial overlap", "08:45:00", "09:15:00", 30, 1],
  ["reverse below boundary", "08:00:00", "08:30:00.000001", 30, 1],
  ["reverse exact boundary", "08:00:00", "08:30:00", 30, 2],
]) {
  test(label, () => {
    const other = slot("other", at(start), at(end));
    assert.equal(assignMaximumCoverage([base, other], gap).length, count);
    assert.equal(assignMaximumCoverage([other, base], gap).length, count);
  });
}

test("midnight and offsets use elapsed time", () => {
  const evening = slot("evening", "2026-12-15T23:00:00-03:00", "2026-12-16T00:00:00-03:00");
  const morning = slot("morning", "2026-12-16T03:30:00Z", "2026-12-16T04:30:00Z");
  assert.equal(assignMaximumCoverage([evening, morning], 30).length, 2);
  assert.equal(assignMaximumCoverage([evening, morning], 31).length, 1);
});

test("maximum coverage uses a later response when the earlier candidate is infeasible", () => {
  const next = slot("next", at("10:15:00"), at("11:00:00"), [first, second]);
  assert.deepEqual(assignMaximumCoverage([next, base], 30).map(({ instructorId }) => instructorId), ["a", "b"]);
});

test("ties prefer earlier responses and then stable instructor IDs", () => {
  assert.equal(assignMaximumCoverage([{ ...base, candidates: [second, first] }], 30)[0].instructorId, "a");
  assert.equal(assignMaximumCoverage([{ ...base, candidates: [{ ...second, serverReceivedAt: first.serverReceivedAt }, first] }], 30)[0].instructorId, "a");
});

test("occurrence and search-node limits are preserved", () => {
  assert.throws(() => assignMaximumCoverage(Array(21).fill(base), 30), /assignment limit is 20/);
  const independent = Array.from({ length: 20 }, (_, index) => ({
    ...base, id: String(index), candidates: [
      { ...first, instructorId: "a" + index },
      { ...second, instructorId: "b" + index },
    ],
  }));
  assert.throws(() => assignMaximumCoverage(independent, 30), {
    name: AssignmentComplexityLimitError.name,
    message: /search-node budget/,
  });
});
