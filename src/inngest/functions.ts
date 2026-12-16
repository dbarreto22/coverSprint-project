import { createClient } from "@supabase/supabase-js";
import { cron } from "inngest";
import { inngest } from "./client";
import { assignMaximumCoverage, AssignmentComplexityLimitError, type AssignmentOccurrence } from "@/lib/domain/assignment";
import { outreachRoundClosed, outreachRoundCreated } from "./events";
import { z } from "zod";

type AssignmentRoundResult = {
  id: string;
  institution_id: string;
  outreach_round_occurrences: Array<{
    campaign_occurrences: {
      id: string;
      class_occurrences: { starts_at: string; ends_at: string } | null;
    } | null;
  }>;
};

type AvailabilityChoiceResult = {
  campaign_occurrence_id: string;
  response_id: string | null;
  availability_responses: { server_received_at: string } | null;
  campaign_invitations: { instructor_id: string } | null;
};

type PendingOutboxEvent =
  | {
      id: string;
      event_type: "coverage/outreach-round-created";
      payload: { round_id: string; deadline_at: string };
    }
  | {
      id: string;
      event_type: "coverage/outreach-round-closed";
      payload: { round_id: string; closed_early?: boolean };
    };

const assignmentCommitResult = z.union([
  z.object({
    replan_required: z.literal(true),
    reason: z.literal("configuration_changed"),
  }),
  z.object({
    replan_required: z.literal(true),
    conflicts: z.array(z.object({
      campaign_occurrence_id: z.string().uuid(),
      instructor_id: z.string().uuid(),
      reason: z.string(),
    })),
  }),
  z.object({
    status: z.string(),
    already_finalized: z.boolean().optional(),
    covered_count: z.number().optional(),
    occurrence_count: z.number().optional(),
  }),
]);

function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Server-side Supabase secret is not configured.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export const closeOutreachRound = inngest.createFunction(
  {
    id: "close-outreach-round",
    retries: 5,
    idempotency: "event.data.round_id",
    triggers: [outreachRoundCreated],
  },
  async ({ event, step }) => {
    const roundId = event.data.round_id;
    const deadline = event.data.deadline_at;
    await step.sleepUntil("wait-for-round-deadline", new Date(deadline));
    return step.run("close-round-if-still-open", async () => {
      const { data, error } = await adminClient().rpc("close_outreach_round", { target_round: roundId });
      if (error) throw error;
      return { roundId, closed: data === true };
    });
  },
);

export const assignClosedRound = inngest.createFunction(
  { id: "assign-closed-round", retries: 5, idempotency: "event.data.round_id", triggers: [outreachRoundClosed] },
  async ({ event, step }) => {
    const roundId = event.data.round_id;
    return step.run("assign-maximum-compatible-coverage", async () => {
      const supabase = adminClient();
      const { data: round, error: roundError } = await supabase.from("outreach_rounds")
        .select("id, institution_id, outreach_round_occurrences(campaign_occurrence_id, campaign_occurrences(id, occurrence_id, class_occurrences(id, starts_at, ends_at)))")
        .eq("id", roundId).single()
        .overrideTypes<AssignmentRoundResult, { merge: false }>();
      if (roundError) throw roundError;

      const { data: rows, error: choicesError } = await supabase.from("availability_choices")
        .select("campaign_occurrence_id, invitation_id, response_id, availability_responses(id, server_received_at), campaign_invitations(instructor_id)")
        .eq("round_id", roundId).eq("status", "can_cover")
        .overrideTypes<AvailabilityChoiceResult[], { merge: false }>();
      if (choicesError) throw choicesError;

      const occurrences: AssignmentOccurrence[] = round.outreach_round_occurrences.flatMap((relation) => {
        const occurrence = relation.campaign_occurrences;
        const slot = occurrence?.class_occurrences;
        if (!occurrence || !slot) return [];
        const candidates = (rows ?? []).flatMap((row) => {
          if (row.campaign_occurrence_id !== occurrence.id || !row.response_id || !row.availability_responses || !row.campaign_invitations) return [];
          return [{
            instructorId: row.campaign_invitations.instructor_id,
            responseId: row.response_id,
            serverReceivedAt: row.availability_responses.server_received_at,
          }];
        });
        return [{ id: occurrence.id, startsAt: slot.starts_at, endsAt: slot.ends_at, candidates }];
      });

      const blockedPairs = new Set<string>();
      const maxConflictReplans = 5;
      let previousGap: number | undefined;
      for (let attempt = 0; attempt <= maxConflictReplans; attempt++) {
        const { data: institution, error: institutionError } = await supabase.from("institutions")
          .select("minimum_class_transition_minutes").eq("id", round.institution_id).single();
        if (institutionError) throw institutionError;
        const gap = z.number().int().min(0).max(120).parse(institution.minimum_class_transition_minutes);
        if (previousGap !== gap) blockedPairs.clear();
        previousGap = gap;
        const planInput = occurrences.map((occurrence) => ({
          ...occurrence,
          candidates: occurrence.candidates.filter((candidate) => !blockedPairs.has(`${occurrence.id}:${candidate.instructorId}`)),
        }));

        let assignments;
        try {
          assignments = assignMaximumCoverage(planInput, gap);
        } catch (error) {
          if (!(error instanceof AssignmentComplexityLimitError)) throw error;
          const { error: reviewError } = await supabase.rpc("mark_round_assignment_review_required", {
            target_round: roundId,
            review_reason: error.message,
          });
          if (reviewError) throw reviewError;
          return { status: "assignment_review_required", reason: error.message };
        }

        const { data, error } = await supabase.rpc("commit_round_assignments", {
          target_round: roundId,
          planned_transition_minutes: gap,
          proposed_assignments: assignments.map((assignment) => ({
            campaign_occurrence_id: assignment.occurrenceId,
            instructor_id: assignment.instructorId,
            response_id: assignment.responseId,
          })),
        });
        if (error) throw error;
        const result = assignmentCommitResult.parse(data);
        if (!("replan_required" in result)) return result;

        if ("conflicts" in result) {
          for (const conflict of result.conflicts) {
            blockedPairs.add(`${conflict.campaign_occurrence_id}:${conflict.instructor_id}`);
          }
        } else {
          blockedPairs.clear();
        }
        if (attempt === maxConflictReplans) {
          const { error: reviewError } = await supabase.rpc("mark_round_assignment_review_required", {
            target_round: roundId,
            review_reason: "Repeated scheduling conflicts or configuration changes exceeded the automatic replan limit.",
          });
          if (reviewError) throw reviewError;
          return { status: "assignment_review_required", reason: "Scheduling conflicts or configuration changes need manager review." };
        }
      }
      return { status: "assignment_review_required" };
    });
  },
);

export const reconcileOutreachDeadlines = inngest.createFunction(
  { id: "reconcile-outreach-deadlines", retries: 3, triggers: [cron("* * * * *")] },
  async ({ step }) => step.run("close-expired-rounds", async () => {
    const supabase = adminClient();
    const { data: rounds, error } = await supabase.from("outreach_rounds")
      .select("id")
      .eq("status", "open")
      .lte("deadline_at", new Date().toISOString())
      .limit(100);
    if (error) throw error;
    const closed: string[] = [];
    for (const round of rounds ?? []) {
      const { data, error: closeError } = await supabase.rpc("close_outreach_round", { target_round: round.id });
      if (closeError) throw closeError;
      if (data === true) closed.push(round.id);
    }
    return { expiredRoundsFound: rounds?.length ?? 0, closed };
  }),
);

export const dispatchOutbox = inngest.createFunction(
  { id: "dispatch-transactional-outbox", retries: 5, triggers: [cron("* * * * *")] },
  async ({ step }) => {
    const supabase = adminClient();
    const pending = await step.run("load-pending-round-events", async () => {
      const { data, error } = await supabase.from("outbox_events")
        .select("id, event_type, payload")
        .is("dispatched_at", null)
        .in("event_type", ["coverage/outreach-round-created", "coverage/outreach-round-closed"])
        .order("created_at", { ascending: true })
        .limit(100)
        .overrideTypes<PendingOutboxEvent[], { merge: false }>();
      if (error) throw error;
      return data ?? [];
    });
    let dispatched = 0;
    for (const item of pending) {
      if (item.event_type === "coverage/outreach-round-created") {
        await step.sendEvent(`send-round-event-${item.id}`, outreachRoundCreated.create(item.payload));
      } else {
        await step.sendEvent(`send-round-event-${item.id}`, outreachRoundClosed.create(item.payload));
      }
      await step.run(`mark-outbox-${item.id}-dispatched`, async () => {
        const { error } = await supabase.from("outbox_events")
          .update({ dispatched_at: new Date().toISOString() }).eq("id", item.id).is("dispatched_at", null);
        if (error) throw error;
      });
      dispatched++;
    }
    return { found: pending.length, dispatched };
  },
);
