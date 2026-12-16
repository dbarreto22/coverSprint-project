import { createClient } from "@supabase/supabase-js";

export const FIXTURE = Object.freeze({
  id: "coversprint-local-manual-qa-v1",
  institutionId: "a0000000-0000-4000-8000-000000000001",
  institutionName: "CoverSprint LOCAL MANUAL QA FIXTURE — synthetic data only",
  managerEmail: "manual-qa-manager@coversprint.local.test",
  managerUserMetadataKey: "coversprint_manual_qa_fixture",
  managerUserMetadataValue: "coversprint-local-manual-qa-v1",
  responseWindowMinutes: 60,
  urgentThresholdMinutes: 10080,
  timezone: "America/Montevideo",
});

const uuid = (number) => `a0000000-0000-4000-8000-${String(number).padStart(12, "0")}`;

const instructorDefinitions = [
  [101, "absent_range", "QA Absent · date range"],
  [102, "absent_normal", "QA Absent · normal outreach"],
  [103, "absent_mixed", "QA Absent · mixed urgency"],
  [104, "absent_no_candidate", "QA Absent · no eligible candidate"],
  [105, "absent_urgent", "QA Absent · urgent with candidates"],
  [106, "absent_cross", "QA Absent · cross-round conflict"],
  [107, "absent_max", "QA Absent · maximum coverage"],
  [108, "absent_tie", "QA Absent · response tie-break"],
  [109, "absent_multi", "QA Absent · non-overlapping classes"],
  [110, "absent_busy", "QA Absent · busy instructor exclusion"],
  [111, "candidate_urgent", "QA Instructor · urgent"],
  [112, "candidate_cross", "QA Instructor · cross-round"],
  [113, "candidate_max_flex", "QA Instructor · flexible"],
  [114, "candidate_max_a", "QA Instructor · class A"],
  [115, "candidate_max_b", "QA Instructor · class B"],
  [116, "candidate_tie_early", "QA Instructor · tie first response"],
  [117, "candidate_tie_late", "QA Instructor · tie second response"],
  [118, "candidate_multi", "QA Instructor · two non-overlapping classes"],
  [119, "candidate_busy", "QA Instructor · schedule conflict"],
  [120, "candidate_busy_alternative", "QA Instructor · schedule alternative"],
  [121, "candidate_range", "QA Instructor · date range"],
  [122, "candidate_normal", "QA Instructor · normal outreach"],
];

export const instructors = Object.freeze(Object.fromEntries(instructorDefinitions.map(([number, alias, displayName]) => [
  alias,
  { id: uuid(number), alias, displayName },
])));

const activityDefinitions = [
  [201, "range", "QA Date Range"],
  [202, "normal", "QA Normal"],
  [203, "mixed_urgent", "QA Mixed Urgent"],
  [204, "mixed_normal", "QA Mixed Normal"],
  [205, "no_candidate", "QA No Candidate"],
  [206, "urgent", "QA Urgent"],
  [207, "cross", "QA Cross Round"],
  [208, "max_a", "QA Maximum Coverage A"],
  [209, "max_b", "QA Maximum Coverage B"],
  [210, "tie", "QA Response Tie"],
  [211, "multi", "QA Non-overlap"],
  [212, "busy", "QA Busy Instructor"],
];

export const activities = Object.freeze(Object.fromEntries(activityDefinitions.map(([number, alias, name]) => [
  alias,
  { id: uuid(number), alias, name },
])));

export const fixtureQualifications = Object.freeze(Object.entries({
  candidate_range: ["range"],
  candidate_normal: ["normal", "mixed_normal"],
  candidate_urgent: ["urgent"],
  candidate_cross: ["cross"],
  candidate_max_flex: ["max_a", "max_b"],
  candidate_max_a: ["max_a"],
  candidate_max_b: ["max_b"],
  candidate_tie_early: ["tie"],
  candidate_tie_late: ["tie"],
  candidate_multi: ["multi"],
  candidate_busy: ["busy"],
  candidate_busy_alternative: ["busy"],
}).flatMap(([instructorAlias, activityAliases]) =>
  activityAliases.map((activityAlias) => ({
    institution_id: FIXTURE.institutionId,
    instructor_id: instructors[instructorAlias].id,
    activity_id: activities[activityAlias].id,
  }))));

const classDefinitions = [
  [301, "range_prev", "absent_range", "range", "previous day 23:30", "range", -1, 23, 30, false],
  [302, "range_first", "absent_range", "range", "first day 00:30", "range", 0, 0, 30, false],
  [303, "range_last", "absent_range", "range", "last day 23:30 (UTC date is next day)", "range", 1, 23, 30, false],
  [304, "range_after", "absent_range", "range", "day after range 00:30", "range", 2, 0, 30, false],
  [305, "range_cancelled", "absent_range", "range", "cancelled class inside range", "range", 1, 12, 0, true],
  [306, "normal", "absent_normal", "normal", "normal outreach", "normal", 0, 9, 0, false],
  [307, "mixed_urgent", "absent_mixed", "mixed_urgent", "urgent occurrence in mixed absence", "mixed_urgent", 0, 9, 0, false],
  [308, "mixed_normal", "absent_mixed", "mixed_normal", "non-urgent occurrence in mixed absence", "mixed_normal", 0, 9, 0, false],
  [309, "no_candidate", "absent_no_candidate", "no_candidate", "urgent occurrence with no eligible instructor", "no_candidate", 0, 10, 0, false],
  [310, "urgent", "absent_urgent", "urgent", "urgent occurrence with eligible instructors", "urgent", 0, 11, 0, false],
  [311, "cross_a", "absent_cross", "cross", "cross-round occurrence A", "cross", 0, 9, 0, false],
  [312, "cross_b", "absent_cross", "cross", "cross-round overlapping occurrence B", "cross", 0, 9, 0, false],
  [313, "max_a", "absent_max", "max_a", "maximum coverage occurrence A", "max", 0, 9, 0, false],
  [314, "max_b", "absent_max", "max_b", "maximum coverage overlapping occurrence B", "max", 0, 9, 30, false],
  [315, "tie", "absent_tie", "tie", "response-time tie-break occurrence", "tie", 0, 13, 0, false],
  [316, "multi_a", "absent_multi", "multi", "non-overlapping occurrence A", "multi", 0, 15, 0, false],
  [317, "multi_b", "absent_multi", "multi", "non-overlapping occurrence B", "multi", 0, 17, 0, false],
  [318, "busy_target", "absent_busy", "busy", "busy-instructor target occurrence", "busy", 0, 12, 0, false],
  [319, "busy_schedule", "candidate_busy", "busy", "candidate's conflicting scheduled class", "busy", 0, 11, 30, false],
];

export const classOccurrences = Object.freeze(Object.fromEntries(classDefinitions.map(([
  number, alias, ownerAlias, activityAlias, label, dateGroup, dayOffset, hour, minute, cancelled,
]) => [
  alias,
  {
    id: uuid(number),
    alias,
    owner: instructors[ownerAlias],
    activity: activities[activityAlias],
    label,
    dateGroup,
    dayOffset,
    hour,
    minute,
    cancelled,
  },
])));

export const scenarios = Object.freeze({
  range: { owner: "absent_range", primaryClass: "range_first", selectedClasses: ["range_first", "range_last"] },
  normal: { owner: "absent_normal", primaryClass: "normal", selectedClasses: ["normal"] },
  mixed_normal: { owner: "absent_mixed", primaryClass: "mixed_normal", selectedClasses: ["mixed_normal"] },
  mixed_urgent: { owner: "absent_mixed", primaryClass: "mixed_urgent", selectedClasses: ["mixed_urgent"] },
  no_candidate: { owner: "absent_no_candidate", primaryClass: "no_candidate", selectedClasses: ["no_candidate"] },
  urgent: { owner: "absent_urgent", primaryClass: "urgent", selectedClasses: ["urgent"] },
  cross_round_a: { owner: "absent_cross", primaryClass: "cross_a", selectedClasses: ["cross_a"] },
  cross_round_b: { owner: "absent_cross", primaryClass: "cross_b", selectedClasses: ["cross_b"] },
  max_coverage: { owner: "absent_max", primaryClass: "max_a", selectedClasses: ["max_a", "max_b"] },
  tie_break: { owner: "absent_tie", primaryClass: "tie", selectedClasses: ["tie"] },
  nonoverlap: { owner: "absent_multi", primaryClass: "multi_a", selectedClasses: ["multi_a", "multi_b"] },
  busy_instructor: { owner: "absent_busy", primaryClass: "busy_target", selectedClasses: ["busy_target"] },
});

export const seededInstructorIds = Object.freeze(Object.values(instructors).map(({ id }) => id));
export const seededAbsentInstructorIds = Object.freeze([
  "absent_range", "absent_normal", "absent_mixed", "absent_no_candidate", "absent_urgent",
  "absent_cross", "absent_max", "absent_tie", "absent_multi", "absent_busy",
].map((alias) => instructors[alias].id));
export const seededActivityIds = Object.freeze(Object.values(activities).map(({ id }) => id));
export const seededClassIds = Object.freeze(Object.values(classOccurrences).map(({ id }) => id));

export function createLocalAdminClient() {
  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!rawUrl || !secret) {
    throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and server-only SUPABASE_SECRET_KEY in .env.local.");
  }

  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL is not a valid URL.");
  }
  const hostname = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (url.protocol !== "http:" || !["localhost", "127.0.0.1", "::1"].includes(hostname)
    || url.username || url.password || url.search || url.hash || url.pathname !== "/") {
    throw new Error("Manual QA helpers only allow an http Supabase URL on localhost, 127.0.0.1, or ::1; hosted URLs are refused.");
  }
  if (process.env.NEXT_PUBLIC_SUPABASE_SECRET_KEY || process.env.NEXT_PUBLIC_SERVICE_ROLE_KEY) {
    throw new Error("Do not place a Supabase service-role secret in a NEXT_PUBLIC_* variable.");
  }
  let isServiceKey = secret.startsWith("sb_secret_");
  if (!isServiceKey) {
    try {
      const payload = JSON.parse(Buffer.from(secret.split(".")[1] ?? "", "base64url").toString("utf8"));
      isServiceKey = payload.role === "service_role";
    } catch {
      isServiceKey = false;
    }
  }
  if (!isServiceKey) throw new Error("SUPABASE_SECRET_KEY must be a local Supabase secret/service_role key.");

  return createClient(url.origin, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function localDayKey(date, timezone = FIXTURE.timezone) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const value = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${value.year}-${value.month}-${value.day}`;
}

export function shiftDayKey(dayKey, delta) {
  const [year, month, day] = dayKey.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + delta));
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}-${String(shifted.getUTCDate()).padStart(2, "0")}`;
}

export function localDateTimeToIso(dayKey, hour, minute, timezone = FIXTURE.timezone) {
  const [year, month, day] = dayKey.split("-").map(Number);
  const desiredWallTime = Date.UTC(year, month - 1, day, hour, minute);
  let timestamp = desiredWallTime;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(timestamp));
    const value = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    const representedWallTime = Date.UTC(
      Number(value.year), Number(value.month) - 1, Number(value.day), Number(value.hour), Number(value.minute),
    );
    const delta = desiredWallTime - representedWallTime;
    if (delta === 0) break;
    timestamp += delta;
  }
  return new Date(timestamp).toISOString();
}

export function checkSupabaseResult(result, context) {
  if (result.error) throw new Error(`${context}: ${result.error.message}`);
  return result.data;
}

export async function deleteRows(client, table, filters) {
  if (Object.values(filters).some((value) => Array.isArray(value) && value.length === 0)) return;
  let query = client.from(table).delete();
  for (const [column, value] of Object.entries(filters)) {
    query = Array.isArray(value) ? query.in(column, value) : query.eq(column, value);
  }
  const { error } = await query;
  if (error) throw new Error(`Delete ${table}: ${error.message}`);
}
