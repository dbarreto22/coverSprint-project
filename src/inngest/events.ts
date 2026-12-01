import { eventType } from "inngest";
import { z } from "zod";

export const outreachRoundCreated = eventType("coverage/outreach-round-created", {
  schema: z.object({
    round_id: z.string().uuid(),
    deadline_at: z.string().datetime({ offset: true }),
  }),
});

export const outreachRoundClosed = eventType("coverage/outreach-round-closed", {
  schema: z.object({
    round_id: z.string().uuid(),
    closed_early: z.boolean().optional(),
  }),
});
