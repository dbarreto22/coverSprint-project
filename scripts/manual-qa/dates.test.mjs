import assert from "node:assert/strict";
import test from "node:test";
import { activities, FIXTURE, fixtureQualifications, instructors } from "./common.mjs";
import { calculateFixtureDates, classifyStart } from "./dates.mjs";
import { verifyRefreshSnapshot } from "./refresh-dates.mjs";

const reference = new Date("2030-01-02T02:30:00Z"); // January 1 in Montevideo
const plan = calculateFixtureDates(reference, FIXTURE.timezone, 10080);
const byAlias = Object.fromEntries(plan.map((row) => [row.alias, row]));
const overlaps = (left, right) => left.startsAt < right.endsAt && right.startsAt < left.endsAt;

test("plans deterministic local dates with each group offset applied once", () => {
  assert.deepEqual(calculateFixtureDates(new Date(reference), FIXTURE.timezone, 10080), plan);
  assert.equal(plan.length, 19);
  assert.equal(byAlias.urgent.startsAt, "2030-01-04T14:00:00.000Z");
  assert.equal(byAlias.normal.startsAt, "2030-01-10T12:00:00.000Z");
  assert.equal(byAlias.max_a.startsAt, "2030-01-12T12:00:00.000Z");
  assert.deepEqual([byAlias.range_prev.localDay, byAlias.range_first.localDay, byAlias.range_last.localDay,
    byAlias.range_after.localDay, byAlias.range_cancelled.localDay],
  ["2030-01-11", "2030-01-12", "2030-01-13", "2030-01-14", "2030-01-13"]);
  assert.equal(byAlias.range_last.startsAt, "2030-01-14T02:30:00.000Z");
  assert.equal(byAlias.range_cancelled.cancelled, true);
  assert.ok(plan.every((row) => Date.parse(row.endsAt) - Date.parse(row.startsAt) === 3_600_000));
});

test("preserves the intended urgency split, threshold boundary and overlap semantics", () => {
  assert.deepEqual(plan.filter(({ urgency }) => urgency === "urgent").map(({ alias }) => alias),
    ["mixed_urgent", "no_candidate", "urgent", "cross_a", "cross_b"]);
  assert.ok(plan.every(({ startsAt }) => Date.parse(startsAt) > reference.getTime()));
  assert.equal(classifyStart("2030-01-09T02:30:00.000Z", reference, 10080), "urgent");
  assert.equal(classifyStart("2030-01-09T02:30:00.001Z", reference, 10080), "normal");
  for (const [a, b] of [["cross_a", "cross_b"], ["max_a", "max_b"], ["busy_target", "busy_schedule"]]) {
    assert.ok(overlaps(byAlias[a], byAlias[b]));
  }
  assert.ok(!overlaps(byAlias.multi_a, byAlias.multi_b));
  assert.throws(() => calculateFixtureDates(reference, FIXTURE.timezone, 60), /urgency threshold cannot fit/);
});

test("rejects unsafe workflow state and altered fixture identities or values", () => {
  const scope = (id) => ({ id, institution_id: FIXTURE.institutionId });
  const manager = "synthetic-manager";
  const valid = {
    migrations: ["202611250001", "202611270001"],
    institution: { id: FIXTURE.institutionId, name: FIXTURE.institutionName, timezone: FIXTURE.timezone },
    manager,
    memberships: [{ role: "manager", user_id: manager }],
    instructors: Object.values(instructors).map(({ id }) => scope(id)),
    activities: Object.values(activities).map(({ id }) => scope(id)),
    qualifications: fixtureQualifications,
    occurrences: plan.map((row) => ({
      ...scope(row.id), instructor_id: row.owner.id, activity_id: row.activity.id,
      starts_at: row.startsAt, ends_at: row.endsAt, cancelled_at: row.cancelled ? reference.toISOString() : null,
    })),
    pendingOutbox: 0,
    business: [0],
  };
  verifyRefreshSnapshot(valid);
  assert.throws(() => verifyRefreshSnapshot({ ...valid, institution: { ...valid.institution, name: "other" } }), /marked synthetic/);
  assert.throws(() => verifyRefreshSnapshot({ ...valid, pendingOutbox: 1 }), /workflow history|pending work/);
  assert.throws(() => verifyRefreshSnapshot({ ...valid, business: [1] }), /workflow history/);
  assert.throws(() => verifyRefreshSnapshot({ ...valid, occurrences: valid.occurrences.slice(1) }), /identities/);
  const altered = structuredClone(valid);
  altered.occurrences[0].instructor_id = altered.occurrences[1].id;
  assert.throws(() => verifyRefreshSnapshot(altered), /association/);
});
