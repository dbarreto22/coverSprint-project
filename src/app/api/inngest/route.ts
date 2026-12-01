import { serve } from "inngest/next";
import { assignClosedRound, closeOutreachRound, dispatchOutbox, reconcileOutreachDeadlines } from "@/inngest/functions";
import { inngest } from "@/inngest/client";

export const { GET, POST, PUT } = serve({ client: inngest, functions: [closeOutreachRound, assignClosedRound, reconcileOutreachDeadlines, dispatchOutbox] });
