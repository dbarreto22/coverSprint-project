import {
  checkSupabaseResult,
  classOccurrences,
  createLocalAdminClient,
  FIXTURE,
  instructors,
  scenarios,
} from "./common.mjs";

const [scenarioAlias, instructorAlias, selectionArgument] = process.argv.slice(2);
if (!scenarioAlias || !instructorAlias || selectionArgument === undefined) {
  throw new Error("Usage: npm run qa:respond -- <scenario> <instructor> <class-aliases|->. Example: npm run qa:respond -- max_coverage candidate_max_flex max_a,max_b");
}
const scenario = scenarios[scenarioAlias];
const instructor = instructors[instructorAlias];
if (!scenario) throw new Error(`Unknown scenario '${scenarioAlias}'.`);
if (!instructor) throw new Error(`Unknown instructor '${instructorAlias}'.`);

const requestedAliases = selectionArgument === "-" ? [] : selectionArgument.split(",").filter(Boolean);
const allowedAliases = new Set(scenario.selectedClasses);
for (const alias of requestedAliases) {
  if (!classOccurrences[alias] || !allowedAliases.has(alias)) {
    throw new Error(`Class '${alias}' is not part of scenario '${scenarioAlias}'. Allowed classes: ${[...allowedAliases].join(", ")}.`);
  }
}

const supabase = createLocalAdminClient();
const primaryClass = classOccurrences[scenario.primaryClass];
const campaignOccurrences = checkSupabaseResult(await supabase.from("campaign_occurrences")
  .select("id, campaign_id, active_round_id, created_at, status")
  .eq("institution_id", FIXTURE.institutionId)
  .eq("occurrence_id", primaryClass.id)
  .not("active_round_id", "is", null)
  .order("created_at", { ascending: false })
  .limit(20), "Find fixture campaign occurrences");

let chosenOccurrence;
let chosenRound;
for (const campaignOccurrence of campaignOccurrences ?? []) {
  const round = checkSupabaseResult(await supabase.from("outreach_rounds")
    .select("id, campaign_id, status, deadline_at")
    .eq("institution_id", FIXTURE.institutionId)
    .eq("id", campaignOccurrence.active_round_id)
    .maybeSingle(), "Find fixture outreach round");
  if (!round) continue;
  chosenOccurrence ??= campaignOccurrence;
  if (round.status === "open") {
    chosenOccurrence = campaignOccurrence;
    chosenRound = round;
    break;
  }
  chosenRound ??= round;
}
if (!chosenOccurrence || !chosenRound) {
  throw new Error(`No outreach round has been started for '${scenarioAlias}'. Create the absence in the manager UI; urgent classes also require the manager to start outreach.`);
}

const campaignId = chosenOccurrence.campaign_id;
const occurrenceRows = requestedAliases.length
  ? checkSupabaseResult(await supabase.from("campaign_occurrences")
    .select("id, occurrence_id")
    .eq("institution_id", FIXTURE.institutionId)
    .eq("campaign_id", campaignId)
    .in("occurrence_id", requestedAliases.map((alias) => classOccurrences[alias].id)), "Resolve selected campaign classes")
  : [];
if (occurrenceRows.length !== requestedAliases.length) {
  throw new Error("One or more selected classes are not included in this absence campaign.");
}

const invitation = checkSupabaseResult(await supabase.from("campaign_invitations")
  .select("id, status")
  .eq("institution_id", FIXTURE.institutionId)
  .eq("round_id", chosenRound.id)
  .eq("instructor_id", instructor.id)
  .maybeSingle(), "Find instructor invitation");
if (!invitation) throw new Error(`Instructor '${instructorAlias}' was not invited in this outreach round.`);

const allowedChoices = checkSupabaseResult(await supabase.from("availability_choices")
  .select("campaign_occurrence_id")
  .eq("institution_id", FIXTURE.institutionId)
  .eq("round_id", chosenRound.id)
  .eq("invitation_id", invitation.id), "Validate invitation class choices");
const validOccurrenceIds = new Set((allowedChoices ?? []).map(({ campaign_occurrence_id: id }) => id));
for (const occurrence of occurrenceRows) {
  if (!validOccurrenceIds.has(occurrence.id)) {
    throw new Error(`Instructor '${instructorAlias}' was not offered class '${requestedAliases.find((alias) => classOccurrences[alias].id === occurrence.occurrence_id)}'.`);
  }
}

const result = checkSupabaseResult(await supabase.rpc("submit_invitation_response", {
  target_invitation: invitation.id,
  can_cover_occurrence_ids: occurrenceRows.map(({ id }) => id),
}), "Submit synthetic instructor response");
const response = result?.[0];
if (!response) throw new Error("The response RPC returned no result.");

console.log(`Response accepted at ${response.received_at}.`);
console.log(`Scenario: ${scenarioAlias}; instructor: ${instructorAlias}; selection: ${requestedAliases.length ? requestedAliases.join(", ") : "declined all offered classes"}.`);
console.log(`Round closed immediately: ${response.round_closed ? "yes" : "no"}; current deadline: ${chosenRound.deadline_at}.`);
