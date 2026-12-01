import {
  checkSupabaseResult,
  createLocalAdminClient,
  FIXTURE,
  seededAbsentInstructorIds,
  seededActivityIds,
  seededClassIds,
  seededInstructorIds,
  deleteRows,
} from "./common.mjs";

const supabase = createLocalAdminClient();
const institution = checkSupabaseResult(await supabase.from("institutions")
  .select("id, name")
  .eq("id", FIXTURE.institutionId)
  .maybeSingle(), "Find QA institution");
if (institution && institution.name !== FIXTURE.institutionName) {
  throw new Error("The fixed QA institution ID does not have the fixture marker; refusing cleanup.");
}

const { data: authUsers, error: authListError } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
if (authListError) throw new Error(`List Auth users: ${authListError.message}`);
const manager = authUsers.users.find((user) => user.email === FIXTURE.managerEmail);
if (manager && manager.user_metadata?.[FIXTURE.managerUserMetadataKey] !== FIXTURE.managerUserMetadataValue) {
  throw new Error("The reserved manager email is not marked as the synthetic QA user; refusing cleanup.");
}
if (manager) {
  const memberships = checkSupabaseResult(await supabase.from("institution_memberships")
    .select("institution_id")
    .eq("user_id", manager.id), "Inspect synthetic manager memberships");
  if ((memberships ?? []).some(({ institution_id: institutionId }) => institutionId !== FIXTURE.institutionId)) {
    throw new Error("Cleanup refused: the synthetic manager is a member of another institution.");
  }
  const instructorProfiles = checkSupabaseResult(await supabase.from("instructors")
    .select("institution_id")
    .eq("user_id", manager.id), "Inspect synthetic manager instructor profiles");
  if ((instructorProfiles ?? []).some(({ institution_id: institutionId }) => institutionId !== FIXTURE.institutionId)) {
    throw new Error("Cleanup refused: the synthetic manager is linked to another institution's instructor profile.");
  }
}

if (institution) {
  const instructorRows = checkSupabaseResult(await supabase.from("instructors")
    .select("id")
    .eq("institution_id", FIXTURE.institutionId), "Inspect tenant instructors");
  if ((instructorRows ?? []).some(({ id }) => !seededInstructorIds.includes(id))) {
    throw new Error("Cleanup refused: the QA institution contains instructor rows outside this fixture.");
  }

  const activityRows = checkSupabaseResult(await supabase.from("activities")
    .select("id")
    .eq("institution_id", FIXTURE.institutionId), "Inspect tenant activities");
  if ((activityRows ?? []).some(({ id }) => !seededActivityIds.includes(id))) {
    throw new Error("Cleanup refused: the QA institution contains activity rows outside this fixture.");
  }

  const classRows = checkSupabaseResult(await supabase.from("class_occurrences")
    .select("id")
    .eq("institution_id", FIXTURE.institutionId), "Inspect tenant class occurrences");
  if ((classRows ?? []).some(({ id }) => !seededClassIds.includes(id))) {
    throw new Error("Cleanup refused: the QA institution contains class occurrences outside this fixture.");
  }

  const membershipRows = checkSupabaseResult(await supabase.from("institution_memberships")
    .select("user_id")
    .eq("institution_id", FIXTURE.institutionId), "Inspect tenant memberships");
  if ((membershipRows ?? []).some(({ user_id: userId }) => !manager || userId !== manager.id)) {
    throw new Error("Cleanup refused: the QA institution contains a membership outside the synthetic manager.");
  }

  const absenceRows = checkSupabaseResult(await supabase.from("absences")
    .select("id, absent_instructor_id")
    .eq("institution_id", FIXTURE.institutionId), "Inspect tenant absences");
  if ((absenceRows ?? []).some(({ absent_instructor_id: instructorId }) => !seededAbsentInstructorIds.includes(instructorId))) {
    throw new Error("Cleanup refused: the QA institution contains an absence outside this fixture.");
  }

  const absenceIds = (absenceRows ?? []).map(({ id }) => id);
  const campaignRows = absenceIds.length
    ? checkSupabaseResult(await supabase.from("outreach_campaigns")
      .select("id")
      .eq("institution_id", FIXTURE.institutionId)
      .in("absence_id", absenceIds), "Find fixture campaigns")
    : [];
  const campaignIds = (campaignRows ?? []).map(({ id }) => id);
  const campaignOccurrenceRows = campaignIds.length
    ? checkSupabaseResult(await supabase.from("campaign_occurrences")
      .select("id")
      .eq("institution_id", FIXTURE.institutionId)
      .in("campaign_id", campaignIds), "Find fixture campaign occurrences")
    : [];
  const campaignOccurrenceIds = (campaignOccurrenceRows ?? []).map(({ id }) => id);
  const roundRows = campaignIds.length
    ? checkSupabaseResult(await supabase.from("outreach_rounds")
      .select("id")
      .eq("institution_id", FIXTURE.institutionId)
      .in("campaign_id", campaignIds), "Find fixture outreach rounds")
    : [];
  const roundIds = (roundRows ?? []).map(({ id }) => id);
  const invitationRows = roundIds.length
    ? checkSupabaseResult(await supabase.from("campaign_invitations")
      .select("id")
      .eq("institution_id", FIXTURE.institutionId)
      .in("round_id", roundIds), "Find fixture invitations")
    : [];
  const invitationIds = (invitationRows ?? []).map(({ id }) => id);

  await deleteRows(supabase, "assignments", {
    institution_id: FIXTURE.institutionId,
    campaign_occurrence_id: campaignOccurrenceIds,
  });
  await deleteRows(supabase, "availability_choices", {
    institution_id: FIXTURE.institutionId,
    round_id: roundIds,
  });
  await deleteRows(supabase, "availability_responses", {
    institution_id: FIXTURE.institutionId,
    invitation_id: invitationIds,
  });
  await deleteRows(supabase, "campaign_invitations", {
    institution_id: FIXTURE.institutionId,
    round_id: roundIds,
  });
  await deleteRows(supabase, "outreach_round_occurrences", {
    institution_id: FIXTURE.institutionId,
    round_id: roundIds,
  });
  await deleteRows(supabase, "campaign_occurrences", {
    institution_id: FIXTURE.institutionId,
    id: campaignOccurrenceIds,
  });
  await deleteRows(supabase, "outreach_rounds", {
    institution_id: FIXTURE.institutionId,
    id: roundIds,
  });
  await deleteRows(supabase, "outreach_campaigns", {
    institution_id: FIXTURE.institutionId,
    id: campaignIds,
  });
  await deleteRows(supabase, "absences", {
    institution_id: FIXTURE.institutionId,
    id: absenceIds,
  });
  await deleteRows(supabase, "class_occurrences", {
    institution_id: FIXTURE.institutionId,
    id: seededClassIds,
  });
  await deleteRows(supabase, "instructor_qualifications", {
    institution_id: FIXTURE.institutionId,
    instructor_id: seededInstructorIds,
  });
  await deleteRows(supabase, "instructors", {
    institution_id: FIXTURE.institutionId,
    id: seededInstructorIds,
  });
  await deleteRows(supabase, "activities", {
    institution_id: FIXTURE.institutionId,
    id: seededActivityIds,
  });
  await deleteRows(supabase, "audit_events", { institution_id: FIXTURE.institutionId });
  await deleteRows(supabase, "outbox_events", { institution_id: FIXTURE.institutionId });
  if (manager) {
    await deleteRows(supabase, "institution_memberships", {
      institution_id: FIXTURE.institutionId,
      user_id: manager.id,
    });
  }

  const { error: institutionDeleteError } = await supabase.from("institutions")
    .delete()
    .eq("id", FIXTURE.institutionId)
    .eq("name", FIXTURE.institutionName);
  if (institutionDeleteError) throw new Error(`Delete QA institution: ${institutionDeleteError.message}`);
}

if (manager) {
  const { error } = await supabase.auth.admin.deleteUser(manager.id);
  if (error) throw new Error(`Delete synthetic QA manager: ${error.message}`);
}

console.log("Removed only the marked CoverSprint Manual QA fixture and its marked synthetic Auth manager.");
