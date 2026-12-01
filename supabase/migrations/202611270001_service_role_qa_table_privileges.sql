grant select, insert, update, delete on table
  public.institutions,
  public.institution_memberships,
  public.instructors,
  public.activities,
  public.instructor_qualifications,
  public.class_occurrences
to service_role;

grant select, delete on table
  public.absences,
  public.outreach_campaigns,
  public.campaign_occurrences,
  public.outreach_rounds,
  public.outreach_round_occurrences,
  public.campaign_invitations,
  public.availability_responses,
  public.availability_choices,
  public.assignments,
  public.audit_events
to service_role;

grant select, update, delete on table public.outbox_events to service_role;

alter default privileges for role postgres in schema public
  grant select, insert, update, delete on tables to service_role;
