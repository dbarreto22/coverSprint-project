import { randomBytes } from "node:crypto";
import {
  activities,
  checkSupabaseResult,
  classOccurrences,
  createLocalAdminClient,
  FIXTURE,
  instructors,
  localDateTimeToIso,
  localDayKey,
  shiftDayKey,
} from "./common.mjs";

function responseWindowFromArgs() {
  const option = process.argv.slice(2).find((arg) => arg.startsWith("--response-window="));
  if (!option) return FIXTURE.responseWindowMinutes;
  const value = Number(option.split("=")[1]);
  if (!Number.isInteger(value) || value < 1 || value > 1440) {
    throw new Error("--response-window must be an integer from 1 through 1440 minutes.");
  }
  return value;
}

const supabase = createLocalAdminClient();
const responseWindowMinutes = responseWindowFromArgs();
async function assertFixtureScopedIds(table, ids) {
  const rows = checkSupabaseResult(await supabase.from(table)
    .select("id, institution_id")
    .in("id", ids), `Check ${table} fixture IDs`);
  if ((rows ?? []).some(({ institution_id: institutionId }) => institutionId !== FIXTURE.institutionId)) {
    throw new Error(`A deterministic ${table} fixture ID already belongs to another institution; refusing to overwrite it.`);
  }
}

const institutionLookup = checkSupabaseResult(await supabase.from("institutions")
  .select("id, name")
  .eq("id", FIXTURE.institutionId)
  .maybeSingle(), "Check QA institution");
if (institutionLookup && institutionLookup.name !== FIXTURE.institutionName) {
  throw new Error("The fixed QA institution ID exists with a different name; refusing to modify it.");
}

const { data: authUsers, error: authListError } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
if (authListError) throw new Error(`List Auth users: ${authListError.message}`);
const existingManager = authUsers.users.find((user) => user.email === FIXTURE.managerEmail);
if (existingManager && existingManager.user_metadata?.[FIXTURE.managerUserMetadataKey] !== FIXTURE.managerUserMetadataValue) {
  throw new Error("The reserved local QA manager email is already used by an unmarked Auth user; refusing to modify it.");
}
if (existingManager) {
  const memberships = checkSupabaseResult(await supabase.from("institution_memberships")
    .select("institution_id")
    .eq("user_id", existingManager.id), "Check synthetic manager memberships");
  if ((memberships ?? []).some(({ institution_id: institutionId }) => institutionId !== FIXTURE.institutionId)) {
    throw new Error("The marked synthetic manager is linked to another institution; refusing to modify it.");
  }
  const instructorProfiles = checkSupabaseResult(await supabase.from("instructors")
    .select("institution_id")
    .eq("user_id", existingManager.id), "Check synthetic manager instructor profiles");
  if ((instructorProfiles ?? []).some(({ institution_id: institutionId }) => institutionId !== FIXTURE.institutionId)) {
    throw new Error("The marked synthetic manager is linked to another institution's instructor profile; refusing to modify it.");
  }
}

const managerPassword = randomBytes(24).toString("base64url");
let managerUser;
if (existingManager) {
  const { data, error } = await supabase.auth.admin.updateUserById(existingManager.id, {
    password: managerPassword,
    email_confirm: true,
    user_metadata: {
      ...existingManager.user_metadata,
      [FIXTURE.managerUserMetadataKey]: FIXTURE.managerUserMetadataValue,
    },
  });
  if (error) throw new Error(`Refresh synthetic QA manager: ${error.message}`);
  managerUser = data.user;
} else {
  const { data, error } = await supabase.auth.admin.createUser({
    email: FIXTURE.managerEmail,
    password: managerPassword,
    email_confirm: true,
    user_metadata: { [FIXTURE.managerUserMetadataKey]: FIXTURE.managerUserMetadataValue },
  });
  if (error) throw new Error(`Create synthetic QA manager: ${error.message}`);
  managerUser = data.user;
}

checkSupabaseResult(await supabase.from("institutions").upsert({
  id: FIXTURE.institutionId,
  name: FIXTURE.institutionName,
  timezone: FIXTURE.timezone,
  response_window_minutes: responseWindowMinutes,
  urgent_threshold_minutes: FIXTURE.urgentThresholdMinutes,
}, { onConflict: "id" }), "Seed QA institution");

checkSupabaseResult(await supabase.from("institution_memberships").upsert({
  institution_id: FIXTURE.institutionId,
  user_id: managerUser.id,
  role: "manager",
}, { onConflict: "institution_id,user_id" }), "Seed manager membership");

const activityRows = Object.values(activities).map((activity) => ({
  id: activity.id,
  institution_id: FIXTURE.institutionId,
  name: activity.name,
}));
await assertFixtureScopedIds("activities", activityRows.map(({ id }) => id));
checkSupabaseResult(await supabase.from("activities").upsert(activityRows, { onConflict: "id" }), "Seed QA activities");

const nonCandidates = new Set([
  "absent_range", "absent_normal", "absent_mixed", "absent_no_candidate", "absent_urgent",
  "absent_cross", "absent_max", "absent_tie", "absent_multi", "absent_busy",
]);
const candidateDefinitions = Object.values(instructors).filter(({ alias }) => !nonCandidates.has(alias));
const instructorRows = Object.values(instructors).map((instructor, index) => {
  const isCandidate = !nonCandidates.has(instructor.alias);
  return {
    id: instructor.id,
    institution_id: FIXTURE.institutionId,
    display_name: instructor.displayName,
    phone_e164: isCandidate ? `+999000000${String(index + 1).padStart(2, "0")}` : null,
    accepts_coverage: isCandidate,
    whatsapp_opted_in_at: isCandidate ? new Date().toISOString() : null,
  };
});
if (candidateDefinitions.length === 0) throw new Error("The fixture has no candidate instructors.");
await assertFixtureScopedIds("instructors", instructorRows.map(({ id }) => id));
checkSupabaseResult(await supabase.from("instructors").upsert(instructorRows, { onConflict: "id" }), "Seed QA instructors");

const qualificationAliases = {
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
};
const qualificationRows = Object.entries(qualificationAliases).flatMap(([instructorAlias, activityAliases]) =>
  activityAliases.map((activityAlias) => ({
    institution_id: FIXTURE.institutionId,
    instructor_id: instructors[instructorAlias].id,
    activity_id: activities[activityAlias].id,
  })));
checkSupabaseResult(await supabase.from("instructor_qualifications").upsert(qualificationRows, {
  onConflict: "institution_id,instructor_id,activity_id",
}), "Seed QA qualifications");

const today = localDayKey(new Date());
const groupStartDay = {
  range: shiftDayKey(today, 10),
  normal: shiftDayKey(today, 8),
  mixed_urgent: shiftDayKey(today, 3),
  mixed_normal: shiftDayKey(today, 8),
  no_candidate: shiftDayKey(today, 3),
  urgent: shiftDayKey(today, 3),
  cross: shiftDayKey(today, 3),
  max: shiftDayKey(today, 10),
  tie: shiftDayKey(today, 10),
  multi: shiftDayKey(today, 10),
  busy: shiftDayKey(today, 10),
};
const nowIso = new Date().toISOString();
const classRows = Object.values(classOccurrences).map((occurrence) => {
  const day = shiftDayKey(groupStartDay[occurrence.dateGroup], occurrence.dayOffset);
  const startsAt = localDateTimeToIso(day, occurrence.hour, occurrence.minute);
  return {
    id: occurrence.id,
    institution_id: FIXTURE.institutionId,
    activity_id: occurrence.activity.id,
    instructor_id: occurrence.owner.id,
    starts_at: startsAt,
    ends_at: new Date(new Date(startsAt).getTime() + 60 * 60 * 1000).toISOString(),
    site_name: "Synthetic QA Studio",
    cancelled_at: occurrence.cancelled ? nowIso : null,
  };
});
await assertFixtureScopedIds("class_occurrences", classRows.map(({ id }) => id));
checkSupabaseResult(await supabase.from("class_occurrences").upsert(classRows, { onConflict: "id" }), "Seed QA class occurrences");

console.log("Synthetic CoverSprint local QA fixture is ready.");
console.log(`Institution: ${FIXTURE.institutionName} (${FIXTURE.institutionId})`);
console.log(`Timezone: ${FIXTURE.timezone}; response window: ${responseWindowMinutes} minutes; urgent threshold: ${FIXTURE.urgentThresholdMinutes} minutes.`);
console.log(`Manager sign-in: ${FIXTURE.managerEmail}`);
console.log(`Temporary manager password (shown only here): ${managerPassword}`);
console.log(`Scenario dates in ${FIXTURE.timezone}: date-range ${groupStartDay.range} through ${shiftDayKey(groupStartDay.range, 1)}; urgent/mixed ${groupStartDay.mixed_urgent}; normal ${groupStartDay.normal}; non-urgent/assignment fixtures ${groupStartDay.max}.`);
console.log("All instructor phone values use the non-routable +999 test range. No WhatsApp credentials or sender are configured.");
console.log("Create absences through the manager UI using the scenario dates documented in Docs/manual-qa-local.md.");
