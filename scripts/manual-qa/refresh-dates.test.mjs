import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { FIXTURE } from "./common.mjs";
import { calculateFixtureDates } from "./dates.mjs";
import { refreshTransactionSql, validateUpdatedSql } from "./refresh-dates.mjs";

const now = new Date("2030-01-02T02:30:00Z");
const plan = calculateFixtureDates(now, FIXTURE.timezone, FIXTURE.urgentThresholdMinutes);
const rows = plan.map((p) => ({
  id: p.id, starts_at: p.startsAt, ends_at: p.endsAt,
  instructor_id: p.owner.id, activity_id: p.activity.id, cancelled_at: p.cancelled ? now.toISOString() : null,
}));
const baseline = {
  institution: { timezone: FIXTURE.timezone, urgent_threshold_minutes: FIXTURE.urgentThresholdMinutes },
  occurrences: rows, business: [0], pendingOutbox: 0,
};
const docker = process.env.COVERSPRINT_TEST_DOCKER;
const host = process.env.COVERSPRINT_TEST_DOCKER_HOST;

test("transaction places validation after mutation and before commit", () => {
  const transaction = refreshTransactionSql(baseline, now, plan);
  const commands = ["begin;", "lock table", "QA fixture or business state changed since validation",
    "QA date plan is stale", "update public.class_occurrences", "get diagnostics changed = row_count",
    "do $verify$", "Updated QA occurrence differs from its validated plan", "commit;"];
  let previous = -1;
  for (const command of commands) {
    const current = transaction.indexOf(command);
    assert.ok(current > previous, command);
    previous = current;
  }
});

const scenarios = [
  ["correct rows with equivalent timestamp formatting", (s) => { s.occurrences[0].starts_at = rows[0].starts_at.replace("Z", "+00:00"); }],
  ["wrong start", (s) => { s.occurrences[0].starts_at = rows[1].starts_at; }, /differs from its validated plan/],
  ["wrong end and duration", (s) => { s.occurrences[0].ends_at = rows[1].ends_at; }, /differs from its validated plan/],
  ["missing identity", (s) => { s.occurrences.pop(); }, /state changed/],
  ["unexpected identity", (s) => { s.occurrences[0].id = "00000000-0000-4000-8000-000000000000"; }, /differs from its validated plan/],
  ["changed relationship", (s) => { s.occurrences[0].instructor_id = rows[5].instructor_id; }, /differs from its validated plan/],
  ["changed cancellation timestamp", (s) => { s.occurrences[4].cancelled_at = null; }, /differs from its validated plan/],
  ["pending outbox", (s) => { s.pendingOutbox = 1; }, /state changed/],
  ["workflow records", (s) => { s.business = [1]; }, /state changed/],
  ["incorrect urgency", (_s, p) => { p.find((r) => r.alias === "urgent").urgency = "normal"; }, /differs from its validated plan/],
  ["broken overlap even with matching planned timestamps", (s, p) => {
    const index = p.findIndex((r) => r.alias === "cross_b");
    const shift = (value) => new Date(Date.parse(value) + 86_400_000).toISOString();
    p[index].startsAt = s.occurrences[index].starts_at = shift(p[index].startsAt);
    p[index].endsAt = s.occurrences[index].ends_at = shift(p[index].endsAt);
    p[index].localDay = shift(p[index].localDay).slice(0, 10);
  }, /overlaps are invalid/],
  ["broken non-overlap", (s) => {
    const a = plan.findIndex((r) => r.alias === "multi_a");
    const b = plan.findIndex((r) => r.alias === "multi_b");
    s.occurrences[b].starts_at = rows[a].starts_at;
    s.occurrences[b].ends_at = rows[a].ends_at;
  }, /differs from its validated plan/],
  ["stale clock", () => {}, /expired before commit/],
];

for (const [label, alter, expectedError] of scenarios) {
  test(`read-only PostgreSQL validation: ${label}`, { skip: !docker || !host }, () => {
    assert.match(host, /^(?:unix:\/\/\/[^\r\n]+|npipe:\/\/\/\/\.\/pipe\/docker(?:DesktopLinuxEngine|_engine))$/);
    const updated = structuredClone(baseline);
    const proposed = structuredClone(plan);
    alter(updated, proposed);
    const json = Buffer.from(JSON.stringify(updated)).toString("base64");
    const actualSql = `convert_from(decode('${json}', 'base64'), 'UTF8')::jsonb`;
    const clock = label === "stale clock" ? new Date(now.getTime() + 31_000) : now;
    const validation = validateUpdatedSql(baseline, now, proposed, actualSql, `'${clock.toISOString()}'::timestamptz`);
    const result = spawnSync(docker, ["--host", host, "exec", "-i", "supabase_db_coversprint-local-manual-qa",
      "psql", "-XAt", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "postgres"], {
      encoding: "utf8", timeout: 15_000,
      input: `begin read only; do $test$ ${validation} $test$; select 'commit reached'; commit;`,
    });
    assert.equal(result.error, undefined);
    if (expectedError) {
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, expectedError);
      assert.doesNotMatch(result.stdout, /commit reached|COMMIT/);
    } else {
      assert.equal(result.status, 0, result.stderr);
      assert.match(result.stdout, /commit reached[\s\S]*COMMIT/);
    }
  });
}

