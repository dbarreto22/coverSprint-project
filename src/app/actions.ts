"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const absenceSchema = z.object({
  institutionId: z.string().uuid(),
  instructorId: z.string().uuid(),
  startDate: z.iso.date(),
  endDate: z.iso.date(),
  privateNote: z.string().max(500).optional(),
});

export async function signIn(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) redirect("/?error=missing-credentials");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) redirect("/?error=sign-in-failed");
  redirect("/dashboard");
}

export async function signOut() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/");
}

export async function createManagerAbsence(formData: FormData) {
  const parsed = absenceSchema.safeParse({
    institutionId: formData.get("institutionId"),
    instructorId: formData.get("instructorId"),
    startDate: formData.get("startDate"),
    endDate: formData.get("endDate"),
    privateNote: formData.get("privateNote") || undefined,
  });
  if (!parsed.success) redirect("/dashboard?error=invalid-absence");

  const supabase = await createSupabaseServerClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) redirect("/?error=sign-in-required");

  const { error } = await supabase.rpc("create_manager_absence", {
    target_institution: parsed.data.institutionId,
    target_instructor: parsed.data.instructorId,
    absence_start: parsed.data.startDate,
    absence_end: parsed.data.endDate,
    optional_private_note: parsed.data.privateNote ?? null,
  });
  if (error) redirect("/dashboard?error=absence-failed");
  revalidatePath("/dashboard");
  redirect("/dashboard?created=1");
}

export async function startUrgentOutreach(formData: FormData) {
  const id = z.string().uuid().safeParse(formData.get("campaignOccurrenceId"));
  if (!id.success) redirect("/dashboard?error=invalid-occurrence");
  const supabase = await createSupabaseServerClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) redirect("/?error=sign-in-required");

  const { error } = await supabase.rpc("start_urgent_outreach", {
    target_campaign_occurrence: id.data,
  });
  if (error) redirect("/dashboard?error=urgent-outreach-failed");
  revalidatePath("/dashboard");
  redirect("/dashboard?urgent-started=1");
}
