import { redirect } from "next/navigation";
import { createManagerAbsence, signOut, startUrgentOutreach } from "../actions";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { MAX_ASSIGNMENT_OCCURRENCES, MAX_ASSIGNMENT_SEARCH_NODES } from "@/lib/domain/assignment";

type Search = { created?: string; error?: string; institution?: string; "urgent-started"?: string };
type OccurrenceStatus = "urgent_paused" | "outreach_open" | "closed" | "assignment_review_required" | "assigned" | "partially_covered" | "uncovered" | "cancelled";
type InstitutionSummary = { id: string; name: string; response_window_minutes: number; timezone: string };
type MembershipRow = { institution_id: string; role: "manager" | "instructor"; institutions: InstitutionSummary | null };
type InstructorOption = { id: string; display_name: string };
type CoverageChoice = {
  status: "can_cover" | "declined" | "no_response";
  campaign_invitations: { instructors: { id: string; display_name: string } | null } | null;
};
type CampaignOccurrence = {
  id: string;
  status: OccurrenceStatus;
  class_occurrences: {
    starts_at: string;
    ends_at: string;
    site_name: string | null;
    activities: { name: string } | null;
  } | null;
  availability_choices: CoverageChoice[];
};
type DashboardCampaign = {
  id: string;
  created_at: string;
  absences: { start_date: string; end_date: string; instructors: { display_name: string } | null } | null;
  campaign_occurrences: CampaignOccurrence[];
};

const statusLabels: Record<OccurrenceStatus, string> = {
  urgent_paused: "Urgente · requiere acción",
  outreach_open: "Convocatoria abierta",
  closed: "Convocatoria cerrada",
  assignment_review_required: "Revisión manual requerida",
  assigned: "Cubierta",
  partially_covered: "Parcialmente cubierta",
  uncovered: "Sin cubrir",
  cancelled: "Cancelada",
};

export default async function Dashboard({ searchParams }: { searchParams: Promise<Search> }) {
  const query = await searchParams;
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const { data: memberships } = await supabase
    .from("institution_memberships")
    .select("institution_id, role, institutions(id, name, response_window_minutes, timezone)")
    .eq("user_id", user.id)
    .eq("role", "manager")
    .overrideTypes<MembershipRow[], { merge: false }>();
  const membership = memberships?.find((item) => item.institution_id === query.institution) ?? memberships?.[0];
  if (!membership) return <main><section className="card"><h1>Sin institución asignada</h1><p>Tu usuario todavía no tiene membresía de encargado.</p><form action={signOut}><button className="secondary">Cerrar sesión</button></form></section></main>;

  const institution = membership.institutions;
  const institutionId = membership.institution_id;
  const [{ data: instructors }, { data: campaigns }] = await Promise.all([
    supabase.from("instructors").select("id, display_name").eq("institution_id", institutionId).order("display_name")
      .overrideTypes<InstructorOption[], { merge: false }>(),
    supabase.from("outreach_campaigns")
      .select("id, created_at, absences(start_date, end_date, instructors(display_name)), campaign_occurrences(id, status, class_occurrences(starts_at, ends_at, site_name, activities(name)), availability_choices(status, campaign_invitations(instructors(id, display_name))))")
      .eq("institution_id", institutionId)
      .order("created_at", { ascending: false }).limit(30)
      .overrideTypes<DashboardCampaign[], { merge: false }>(),
  ]);

  return <main className="stack">
    <header className="topbar">
      <div><span className="pill">{institution?.name ?? "Institución"}</span><h1>Panel de coberturas</h1></div>
      <form action={signOut}><button className="secondary">Cerrar sesión</button></form>
    </header>
    {query.error && <p className="error">No se pudo completar la acción. Revisá los datos y el estado de la campaña.</p>}
    {query.created && <p role="status">La ausencia quedó registrada.</p>}
    {query["urgent-started"] && <p role="status">Se inició la convocatoria urgente.</p>}

    <section className="card stack">
      <div><h2>Registrar ausencia</h2><p className="muted">El sistema encuentra las clases del rango y activa el flujo según urgencia.</p></div>
      <form action={createManagerAbsence} className="stack">
        <input type="hidden" name="institutionId" value={institutionId} />
        <div className="grid">
          <label>Instructor ausente<select name="instructorId" required defaultValue=""><option value="" disabled>Seleccionar instructor</option>{instructors?.map((item) => <option value={item.id} key={item.id}>{item.display_name}</option>)}</select></label>
          <label>Desde<input name="startDate" type="date" required /></label>
          <label>Hasta (inclusive)<input name="endDate" type="date" required /></label>
        </div>
        <label>Nota privada para el encargado (opcional)<textarea name="privateNote" maxLength={500} rows={2} /></label>
        <p className="muted">La nota privada no se incluye en las convocatorias a instructores.</p>
        <div><button type="submit">Crear ausencia</button></div>
      </form>
    </section>

    <section className="stack">
      <div><h2>Ausencias recientes</h2><p className="muted">Las convocatorias se cierran por ronda. Una ronda normal cerrada no bloquea iniciar la gestión de una clase urgente pausada.</p></div>
      {campaigns?.length ? campaigns.map((campaign) => {
        const absence = campaign.absences;
        const absentInstructor = absence?.instructors;
        const statuses = campaign.campaign_occurrences.map((item) => item.status);
        const campaignStatus = statuses.some((status) => status === "outreach_open") ? "Convocatoria activa"
          : statuses.some((status) => status === "assignment_review_required") ? "Revisión manual requerida"
          : statuses.some((status) => status === "urgent_paused") ? "Requiere acción del encargado"
          : statuses.every((status) => ["assigned", "partially_covered", "uncovered", "cancelled"].includes(status)) ? "Completada"
          : "En seguimiento";
        return <article className="card stack" key={campaign.id}>
          <div className="row"><div><h3>{absentInstructor?.display_name ?? "Ausencia"}</h3><span className="muted">{absence?.start_date} — {absence?.end_date}</span></div><div className="row"><span className="pill">{campaignStatus}</span><span className="pill">{campaign.campaign_occurrences?.length ?? 0} clases</span></div></div>
          {campaign.campaign_occurrences.map((item) => {
            const occurrence = item.class_occurrences;
            const activity = occurrence?.activities;
            const choices = item.availability_choices;
            return <div className={`card stack ${item.status === "urgent_paused" ? "urgent" : ""}`} key={item.id}>
              <div className="row"><strong>{activity?.name ?? "Clase"} · {occurrence?.starts_at ? new Date(occurrence.starts_at).toLocaleString("es-UY", { dateStyle: "medium", timeStyle: "short", timeZone: institution?.timezone ?? "America/Montevideo" }) : "Horario sin datos"}</strong><span className="pill">{statusLabels[item.status] ?? item.status}</span></div>
              {item.status === "assignment_review_required" && <p className="muted">La ronda excedió el límite automático de {MAX_ASSIGNMENT_OCCURRENCES} clases o {MAX_ASSIGNMENT_SEARCH_NODES.toLocaleString("es-UY")} estados de búsqueda, o tuvo conflictos concurrentes repetidos. Requiere revisión del encargado.</p>}
              {occurrence?.site_name && <span className="muted">Sede: {occurrence.site_name}</span>}
              <div className="grid">
                <div><strong>Pueden cubrir</strong><ul>{choices.filter((choice) => choice.status === "can_cover").map((choice) => <li key={choice.campaign_invitations?.instructors?.id ?? "unknown-instructor"}>{instructorName(choice)}</li>)}{!choices.some((choice) => choice.status === "can_cover") && <li className="muted">Sin respuestas afirmativas</li>}</ul></div>
                <div><strong>Declinaron</strong><ul>{choices.filter((choice) => choice.status === "declined").map((choice) => <li key={choice.campaign_invitations?.instructors?.id ?? "unknown-instructor"}>{instructorName(choice)}</li>)}{!choices.some((choice) => choice.status === "declined") && <li className="muted">Ninguno</li>}</ul></div>
                <div><strong>Sin responder</strong><ul>{choices.filter((choice) => choice.status === "no_response").map((choice) => <li key={choice.campaign_invitations?.instructors?.id ?? "unknown-instructor"}>{instructorName(choice)}</li>)}{!choices.some((choice) => choice.status === "no_response") && <li className="muted">Ninguno</li>}</ul></div>
              </div>
              {item.status === "urgent_paused" && <form action={startUrgentOutreach}><input type="hidden" name="campaignOccurrenceId" value={item.id} /><button type="submit">Iniciar convocatoria urgente</button></form>}
            </div>;
          })}
        </article>;
      }) : <section className="card"><p className="muted">Todavía no hay ausencias registradas.</p></section>}
    </section>
  </main>;
}

function instructorName(choice: CoverageChoice): string {
  return choice.campaign_invitations?.instructors?.display_name ?? "Instructor";
}
