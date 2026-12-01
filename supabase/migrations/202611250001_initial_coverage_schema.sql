create extension if not exists pgcrypto;

create type public.membership_role as enum ('manager', 'instructor');
create type public.occurrence_outreach_status as enum (
  'urgent_paused', 'outreach_open', 'closed', 'assignment_review_required', 'assigned', 'partially_covered', 'uncovered', 'cancelled'
);
create type public.round_kind as enum ('automatic', 'manager_urgent');
create type public.round_status as enum ('open', 'closed', 'assignment_review_required', 'assigned', 'partially_covered', 'uncovered', 'cancelled');
create type public.invitation_status as enum ('pending', 'responded', 'delivery_failed');
create type public.availability_choice_status as enum ('can_cover', 'declined', 'no_response');

create table public.institutions (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  timezone text not null default 'America/Montevideo',
  response_window_minutes integer not null default 60 check (response_window_minutes between 1 and 1440),
  urgent_threshold_minutes integer check (urgent_threshold_minutes between 0 and 10080),
  created_at timestamptz not null default now()
);

create table public.institution_memberships (
  institution_id uuid not null references public.institutions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.membership_role not null,
  created_at timestamptz not null default now(),
  primary key (institution_id, user_id)
);
create index institution_memberships_user_id_idx on public.institution_memberships(user_id);

create table public.instructors (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  display_name text not null,
  phone_e164 text,
  accepts_coverage boolean not null default false,
  whatsapp_opted_in_at timestamptz,
  created_at timestamptz not null default now(),
  unique (institution_id, id),
  unique (institution_id, phone_e164)
);

create table public.activities (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  name text not null,
  unique (institution_id, id),
  unique (institution_id, name)
);

create table public.instructor_qualifications (
  institution_id uuid not null,
  instructor_id uuid not null,
  activity_id uuid not null,
  primary key (institution_id, instructor_id, activity_id),
  foreign key (institution_id, instructor_id) references public.instructors(institution_id, id) on delete cascade,
  foreign key (institution_id, activity_id) references public.activities(institution_id, id) on delete cascade
);

create table public.class_occurrences (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  activity_id uuid not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  instructor_id uuid not null,
  site_name text,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  unique (institution_id, id),
  foreign key (institution_id, activity_id) references public.activities(institution_id, id),
  foreign key (institution_id, instructor_id) references public.instructors(institution_id, id)
);
create index class_occurrences_instructor_time_idx on public.class_occurrences(institution_id, instructor_id, starts_at, ends_at);

create table public.absences (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  absent_instructor_id uuid not null,
  created_by uuid references auth.users(id) on delete set null,
  source text not null check (source in ('manager_web', 'whatsapp')),
  start_date date not null,
  end_date date not null,
  private_note text,
  created_at timestamptz not null default now(),
  check (end_date >= start_date),
  unique (institution_id, id),
  foreign key (institution_id, absent_instructor_id) references public.instructors(institution_id, id)
);

create table public.outreach_campaigns (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  absence_id uuid not null,
  created_at timestamptz not null default now(),
  version integer not null default 1,
  unique (institution_id, id),
  unique (institution_id, absence_id),
  foreign key (institution_id, absence_id) references public.absences(institution_id, id) on delete cascade
);

create table public.campaign_occurrences (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null,
  campaign_id uuid not null,
  occurrence_id uuid not null,
  status public.occurrence_outreach_status not null,
  active_round_id uuid,
  created_at timestamptz not null default now(),
  unique (institution_id, campaign_id, occurrence_id),
  unique (institution_id, id),
  foreign key (institution_id, campaign_id) references public.outreach_campaigns(institution_id, id) on delete cascade,
  foreign key (institution_id, occurrence_id) references public.class_occurrences(institution_id, id)
);

create table public.outreach_rounds (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null,
  campaign_id uuid not null,
  kind public.round_kind not null,
  status public.round_status not null default 'open',
  started_by uuid references auth.users(id) on delete set null,
  started_at timestamptz not null default now(),
  deadline_at timestamptz not null,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (institution_id, id),
  foreign key (institution_id, campaign_id) references public.outreach_campaigns(institution_id, id) on delete cascade,
  check (deadline_at > started_at)
);

alter table public.campaign_occurrences
  add constraint campaign_occurrences_active_round_fk
  foreign key (institution_id, active_round_id) references public.outreach_rounds(institution_id, id);

create table public.outreach_round_occurrences (
  institution_id uuid not null,
  round_id uuid not null,
  campaign_occurrence_id uuid not null,
  primary key (institution_id, round_id, campaign_occurrence_id),
  foreign key (institution_id, round_id) references public.outreach_rounds(institution_id, id) on delete cascade,
  foreign key (institution_id, campaign_occurrence_id) references public.campaign_occurrences(institution_id, id) on delete cascade
);

create table public.campaign_invitations (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null,
  round_id uuid not null,
  instructor_id uuid not null,
  status public.invitation_status not null default 'pending',
  created_at timestamptz not null default now(),
  unique (institution_id, id),
  unique (institution_id, round_id, instructor_id),
  foreign key (institution_id, round_id) references public.outreach_rounds(institution_id, id) on delete cascade,
  foreign key (institution_id, instructor_id) references public.instructors(institution_id, id)
);

create table public.availability_responses (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null,
  invitation_id uuid not null,
  provider_event_at timestamptz,
  server_received_at timestamptz not null default clock_timestamp(),
  external_event_id text,
  payload jsonb not null default '{}'::jsonb,
  valid boolean not null default false,
  late boolean not null default false,
  created_at timestamptz not null default now(),
  unique (institution_id, id),
  foreign key (institution_id, invitation_id) references public.campaign_invitations(institution_id, id) on delete cascade
);
create unique index availability_response_external_event_idx
  on public.availability_responses(external_event_id) where external_event_id is not null;

create table public.availability_choices (
  institution_id uuid not null,
  round_id uuid not null,
  invitation_id uuid not null,
  campaign_occurrence_id uuid not null,
  status public.availability_choice_status not null default 'no_response',
  response_id uuid,
  updated_at timestamptz not null default now(),
  primary key (institution_id, invitation_id, campaign_occurrence_id),
  foreign key (institution_id, round_id) references public.outreach_rounds(institution_id, id) on delete cascade,
  foreign key (institution_id, invitation_id) references public.campaign_invitations(institution_id, id) on delete cascade,
  foreign key (institution_id, campaign_occurrence_id) references public.campaign_occurrences(institution_id, id) on delete cascade,
  foreign key (institution_id, response_id) references public.availability_responses(institution_id, id)
);

create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null,
  campaign_occurrence_id uuid not null,
  instructor_id uuid not null,
  source text not null check (source in ('automatic', 'manager_override')),
  response_id uuid,
  explanation jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (institution_id, id),
  foreign key (institution_id, campaign_occurrence_id) references public.campaign_occurrences(institution_id, id),
  foreign key (institution_id, instructor_id) references public.instructors(institution_id, id),
  foreign key (institution_id, response_id) references public.availability_responses(institution_id, id)
);
create unique index assignments_one_active_per_occurrence_idx
  on public.assignments(institution_id, campaign_occurrence_id) where active;

create table public.audit_events (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  event_type text not null,
  entity_type text not null,
  entity_id uuid not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.outbox_events (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  event_type text not null,
  aggregate_id uuid not null,
  payload jsonb not null default '{}'::jsonb,
  dispatched_at timestamptz,
  created_at timestamptz not null default now()
);

create or replace function public.current_user_is_manager(target_institution uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.institution_memberships m
    where m.institution_id = target_institution and m.user_id = (select auth.uid()) and m.role = 'manager'
  );
$$;
revoke all on function public.current_user_is_manager(uuid) from public;
grant execute on function public.current_user_is_manager(uuid) to authenticated;

alter table public.institution_memberships enable row level security;
create policy membership_self_read on public.institution_memberships for select to authenticated using (user_id = (select auth.uid()));
alter table public.institutions enable row level security;
create policy institution_manager_read on public.institutions for select to authenticated using (public.current_user_is_manager(id));

do $$
declare t text;
begin
  foreach t in array array[
    'instructors','activities','instructor_qualifications','class_occurrences','absences',
    'outreach_campaigns','campaign_occurrences','outreach_rounds','outreach_round_occurrences',
    'campaign_invitations','availability_responses','availability_choices','assignments','audit_events','outbox_events'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy manager_tenant_read on public.%I for select to authenticated using (public.current_user_is_manager(institution_id))', t);
  end loop;
end $$;

-- All operational writes go through authenticated, tenant-checked RPCs or server-side service code.
revoke all on all tables in schema public from anon, authenticated;
grant select on public.institutions, public.institution_memberships, public.instructors, public.activities,
  public.instructor_qualifications, public.class_occurrences, public.absences, public.outreach_campaigns,
  public.campaign_occurrences, public.outreach_rounds, public.outreach_round_occurrences,
  public.campaign_invitations, public.availability_responses, public.availability_choices,
  public.assignments, public.audit_events to authenticated;

create or replace function public.start_urgent_outreach(target_campaign_occurrence uuid)
returns table (round_id uuid, deadline_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  target public.campaign_occurrences%rowtype;
  class_row public.class_occurrences%rowtype;
  inst public.institutions%rowtype;
  new_round uuid;
  cutoff timestamptz;
  invited_count integer;
begin
  select * into target from public.campaign_occurrences co
  where co.id = target_campaign_occurrence for update;
  if not found then raise exception 'Occurrence not found'; end if;
  if not public.current_user_is_manager(target.institution_id) then raise exception 'Manager access required'; end if;
  if target.status <> 'urgent_paused' then raise exception 'Occurrence is not paused for urgent handling'; end if;

  select * into inst from public.institutions i where i.id = target.institution_id;
  select * into class_row from public.class_occurrences co where co.id = target.occurrence_id;
  cutoff := clock_timestamp() + make_interval(mins => inst.response_window_minutes);

  insert into public.outreach_rounds(institution_id, campaign_id, kind, started_by, deadline_at)
  values (target.institution_id, target.campaign_id, 'manager_urgent', (select auth.uid()), cutoff)
  returning id into new_round;

  insert into public.outreach_round_occurrences(institution_id, round_id, campaign_occurrence_id)
  values (target.institution_id, new_round, target.id);

  insert into public.campaign_invitations(institution_id, round_id, instructor_id)
  select distinct target.institution_id, new_round, candidate.id
  from public.instructors candidate
  join public.instructor_qualifications q
    on q.institution_id = candidate.institution_id and q.instructor_id = candidate.id
  where candidate.institution_id = target.institution_id
    and candidate.id <> class_row.instructor_id
    and candidate.accepts_coverage
    and candidate.whatsapp_opted_in_at is not null
    and candidate.phone_e164 is not null
    and q.activity_id = class_row.activity_id
    and not exists (
      select 1 from public.class_occurrences scheduled
      where scheduled.institution_id = candidate.institution_id
        and scheduled.instructor_id = candidate.id
        and scheduled.cancelled_at is null
        and scheduled.starts_at < class_row.ends_at
        and class_row.starts_at < scheduled.ends_at
    );

  insert into public.availability_choices(institution_id, round_id, invitation_id, campaign_occurrence_id)
  select target.institution_id, new_round, invitation.id, target.id
  from public.campaign_invitations invitation
  where invitation.institution_id = target.institution_id and invitation.round_id = new_round;

  get diagnostics invited_count = row_count;

  if invited_count = 0 then
    update public.outreach_rounds set status = 'uncovered', closed_at = clock_timestamp() where id = new_round;
    update public.campaign_occurrences set status = 'uncovered', active_round_id = new_round where id = target.id;
    insert into public.audit_events(institution_id, actor_id, event_type, entity_type, entity_id, details)
    values (target.institution_id, (select auth.uid()), 'urgent_outreach_no_candidates', 'campaign_occurrence', target.id,
      jsonb_build_object('round_id', new_round));
  else
    update public.campaign_occurrences
    set status = 'outreach_open', active_round_id = new_round
    where id = target.id;

    insert into public.audit_events(institution_id, actor_id, event_type, entity_type, entity_id, details)
    values (target.institution_id, (select auth.uid()), 'urgent_outreach_started', 'campaign_occurrence', target.id,
      jsonb_build_object('round_id', new_round, 'deadline_at', cutoff));

    insert into public.outbox_events(institution_id, event_type, aggregate_id, payload)
    values (target.institution_id, 'coverage/outreach-round-created', new_round,
      jsonb_build_object('round_id', new_round, 'campaign_occurrence_id', target.id, 'deadline_at', cutoff));
  end if;

  return query select new_round, cutoff;
end;
$$;
revoke all on function public.start_urgent_outreach(uuid) from public;
grant execute on function public.start_urgent_outreach(uuid) to authenticated;

create or replace function public.close_outreach_round(target_round uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  current_round public.outreach_rounds%rowtype;
  all_responded boolean;
begin
  select * into current_round from public.outreach_rounds r where r.id = target_round for update;
  if not found or current_round.status <> 'open' then return false; end if;

  select not exists (
    select 1 from public.availability_choices c
    join public.campaign_invitations i on i.id = c.invitation_id and i.round_id = current_round.id
    where c.round_id = current_round.id and c.status = 'no_response'
  ) into all_responded;

  if not all_responded and clock_timestamp() < current_round.deadline_at then return false; end if;

  update public.outreach_rounds set status = 'closed', closed_at = clock_timestamp() where id = current_round.id;
  update public.campaign_occurrences co
    set status = 'closed'
    from public.outreach_round_occurrences ro
    where ro.round_id = current_round.id
      and co.id = ro.campaign_occurrence_id
      and co.active_round_id = current_round.id
      and co.status = 'outreach_open';

  insert into public.outbox_events(institution_id, event_type, aggregate_id, payload)
  values (current_round.institution_id, 'coverage/outreach-round-closed', current_round.id,
    jsonb_build_object('round_id', current_round.id));
  return true;
end;
$$;
revoke all on function public.close_outreach_round(uuid) from public;
grant execute on function public.close_outreach_round(uuid) to service_role;

create or replace function public.commit_round_assignments(target_round uuid, proposed_assignments jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  current_round public.outreach_rounds%rowtype;
  item jsonb;
  occurrence_row public.campaign_occurrences%rowtype;
  class_row public.class_occurrences%rowtype;
  candidate_id uuid;
  response_key uuid;
  lock_key text;
  conflict_pairs jsonb := '[]'::jsonb;
  assigned_count integer := 0;
  affected_count integer := 0;
  final_status public.round_status;
begin
  select * into current_round from public.outreach_rounds r where r.id = target_round for update;
  if not found then raise exception 'Round not found'; end if;
  if current_round.status not in ('closed', 'assigned', 'partially_covered', 'uncovered') then
    raise exception 'Round must be closed before assignment';
  end if;
  if current_round.status <> 'closed' then
    return jsonb_build_object('status', current_round.status, 'already_finalized', true);
  end if;

  -- Serialize competing commits for each instructor and occurrence. Acquiring
  -- all keys in lexical order avoids deadlocks when plans contain many rows.
  for lock_key in
    select resources.resource_key from (
      select distinct 'instructor:' || current_round.institution_id::text || ':' || (entry.value->>'instructor_id') as resource_key
      from jsonb_array_elements(coalesce(proposed_assignments, '[]'::jsonb)) entry(value)
      union
      select distinct 'occurrence:' || current_round.institution_id::text || ':' || (entry.value->>'campaign_occurrence_id') as resource_key
      from jsonb_array_elements(coalesce(proposed_assignments, '[]'::jsonb)) entry(value)
    ) resources order by resources.resource_key
  loop
    perform pg_advisory_xact_lock(hashtextextended(lock_key, 0));
  end loop;

  select count(*) into affected_count from public.outreach_round_occurrences ro where ro.round_id = current_round.id;

  -- Validate the complete plan after taking locks, before writing any assignment.
  -- Stale candidates are returned to the planner instead of raising a retryable
  -- error that could leave this closed round stuck forever.
  for item in select value from jsonb_array_elements(coalesce(proposed_assignments, '[]'::jsonb)) loop
    candidate_id := (item->>'instructor_id')::uuid;
    response_key := (item->>'response_id')::uuid;
    select co.* into occurrence_row from public.campaign_occurrences co
      join public.outreach_round_occurrences ro on ro.campaign_occurrence_id = co.id
      where ro.round_id = current_round.id and co.id = (item->>'campaign_occurrence_id')::uuid;
    if not found then raise exception 'Assignment occurrence is outside this round'; end if;
    select * into class_row from public.class_occurrences c where c.id = occurrence_row.occurrence_id;

    if not exists (
      select 1 from public.availability_choices choice
      join public.campaign_invitations invitation on invitation.id = choice.invitation_id
      join public.availability_responses response on response.id = choice.response_id
      join public.instructor_qualifications q on q.institution_id = choice.institution_id
        and q.instructor_id = invitation.instructor_id
      where choice.institution_id = current_round.institution_id
        and choice.round_id = current_round.id
        and choice.campaign_occurrence_id = occurrence_row.id
        and choice.status = 'can_cover'
        and invitation.instructor_id = candidate_id
        and response.id = response_key
        and response.valid and not response.late
        and response.server_received_at < current_round.deadline_at
        and q.activity_id = class_row.activity_id
    ) then
      conflict_pairs := conflict_pairs || jsonb_build_array(jsonb_build_object(
        'campaign_occurrence_id', occurrence_row.id, 'instructor_id', candidate_id, 'reason', 'eligibility_changed'));
      continue;
    end if;

    if exists (
      select 1 from public.class_occurrences scheduled
      where scheduled.institution_id = current_round.institution_id
        and scheduled.instructor_id = candidate_id
        and scheduled.cancelled_at is null
        and scheduled.id <> class_row.id
        and scheduled.starts_at < class_row.ends_at
        and class_row.starts_at < scheduled.ends_at
    ) or exists (
      select 1 from public.assignments active_assignment
      join public.campaign_occurrences other_co on other_co.id = active_assignment.campaign_occurrence_id
      join public.class_occurrences other_class on other_class.id = other_co.occurrence_id
      where active_assignment.institution_id = current_round.institution_id
        and active_assignment.instructor_id = candidate_id and active_assignment.active
        and other_class.starts_at < class_row.ends_at and class_row.starts_at < other_class.ends_at
    ) then
      conflict_pairs := conflict_pairs || jsonb_build_array(jsonb_build_object(
        'campaign_occurrence_id', occurrence_row.id, 'instructor_id', candidate_id, 'reason', 'schedule_conflict'));
    end if;
  end loop;

  if jsonb_array_length(conflict_pairs) > 0 then
    return jsonb_build_object('replan_required', true, 'conflicts', conflict_pairs);
  end if;

  for item in select value from jsonb_array_elements(coalesce(proposed_assignments, '[]'::jsonb)) loop
    candidate_id := (item->>'instructor_id')::uuid;
    response_key := (item->>'response_id')::uuid;
    select co.* into occurrence_row from public.campaign_occurrences co
      join public.outreach_round_occurrences ro on ro.campaign_occurrence_id = co.id
      where ro.round_id = current_round.id and co.id = (item->>'campaign_occurrence_id')::uuid for update;
    if not found then raise exception 'Assignment occurrence is outside this round'; end if;
    select * into class_row from public.class_occurrences c where c.id = occurrence_row.occurrence_id;

    insert into public.assignments(institution_id, campaign_occurrence_id, instructor_id, source, response_id,
      explanation, created_at)
    values (current_round.institution_id, occurrence_row.id, candidate_id, 'automatic', response_key,
      jsonb_build_object('policy', 'maximum_coverage_then_earliest_server_response'), clock_timestamp());
    update public.campaign_occurrences set status = 'assigned' where id = occurrence_row.id;
    assigned_count := assigned_count + 1;
  end loop;

  update public.campaign_occurrences co set status = 'uncovered'
    from public.outreach_round_occurrences ro
    where ro.round_id = current_round.id and ro.campaign_occurrence_id = co.id and co.status = 'closed';

  final_status := case when assigned_count = affected_count then 'assigned'::public.round_status
    when assigned_count = 0 then 'uncovered'::public.round_status
    else 'partially_covered'::public.round_status end;
  update public.outreach_rounds set status = final_status where id = current_round.id;
  insert into public.audit_events(institution_id, event_type, entity_type, entity_id, details)
    values (current_round.institution_id, 'round_assignments_committed', 'outreach_round', current_round.id,
      jsonb_build_object('assignments', proposed_assignments, 'covered_count', assigned_count, 'occurrence_count', affected_count));
  insert into public.outbox_events(institution_id, event_type, aggregate_id, payload)
    values (current_round.institution_id, 'coverage/round-assigned', current_round.id,
      jsonb_build_object('round_id', current_round.id, 'covered_count', assigned_count, 'occurrence_count', affected_count));
  return jsonb_build_object('status', final_status, 'covered_count', assigned_count, 'occurrence_count', affected_count);
end;
$$;
revoke all on function public.commit_round_assignments(uuid, jsonb) from public;
grant execute on function public.commit_round_assignments(uuid, jsonb) to service_role;

create or replace function public.mark_round_assignment_review_required(target_round uuid, review_reason text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  current_round public.outreach_rounds%rowtype;
begin
  select * into current_round from public.outreach_rounds r where r.id = target_round for update;
  if not found then raise exception 'Round not found'; end if;
  if current_round.status = 'assignment_review_required' then return true; end if;
  if current_round.status <> 'closed' then return false; end if;

  update public.outreach_rounds set status = 'assignment_review_required' where id = current_round.id;
  update public.campaign_occurrences co set status = 'assignment_review_required'
    from public.outreach_round_occurrences ro
    where ro.round_id = current_round.id and ro.campaign_occurrence_id = co.id and co.status = 'closed';
  insert into public.audit_events(institution_id, event_type, entity_type, entity_id, details)
    values (current_round.institution_id, 'assignment_review_required', 'outreach_round', current_round.id,
      jsonb_build_object('reason', review_reason));
  return true;
end;
$$;
revoke all on function public.mark_round_assignment_review_required(uuid, text) from public;
grant execute on function public.mark_round_assignment_review_required(uuid, text) to service_role;

create or replace function public.create_manager_absence(
  target_institution uuid,
  target_instructor uuid,
  absence_start date,
  absence_end date,
  optional_private_note text default null
)
returns table (campaign_id uuid, occurrence_count integer, urgent_count integer, deadline_at timestamptz, initial_round_id uuid)
language plpgsql security definer set search_path = '' as $$
declare
  inst public.institutions%rowtype;
  new_absence uuid;
  new_campaign uuid;
  new_round uuid;
  cutoff timestamptz;
  occurrence_total integer;
  urgent_total integer;
  normal_total integer;
  invite_total integer;
begin
  if not public.current_user_is_manager(target_institution) then raise exception 'Manager access required'; end if;
  if absence_end < absence_start then raise exception 'End date must not precede start date'; end if;
  select * into inst from public.institutions i where i.id = target_institution;
  if not found then raise exception 'Institution not found'; end if;
  if inst.urgent_threshold_minutes is null then raise exception 'Urgency threshold must be configured'; end if;
  if not exists (select 1 from public.instructors i where i.id = target_instructor and i.institution_id = target_institution) then
    raise exception 'Instructor not found in institution';
  end if;

  insert into public.absences(institution_id, absent_instructor_id, created_by, source, start_date, end_date, private_note)
  values (target_institution, target_instructor, (select auth.uid()), 'manager_web', absence_start, absence_end, optional_private_note)
  returning id into new_absence;

  insert into public.outreach_campaigns(institution_id, absence_id)
  values (target_institution, new_absence)
  returning id into new_campaign;

  insert into public.campaign_occurrences(institution_id, campaign_id, occurrence_id, status)
  select target_institution, new_campaign, co.id,
    case when co.starts_at <= clock_timestamp() + make_interval(mins => inst.urgent_threshold_minutes)
      then 'urgent_paused'::public.occurrence_outreach_status
      else 'outreach_open'::public.occurrence_outreach_status end
  from public.class_occurrences co
  where co.institution_id = target_institution
    and co.instructor_id = target_instructor
    and co.cancelled_at is null
    and (co.starts_at at time zone inst.timezone)::date between absence_start and absence_end;

  get diagnostics occurrence_total = row_count;
  if occurrence_total = 0 then raise exception 'No scheduled classes found in this date range'; end if;

  select count(*) into urgent_total from public.campaign_occurrences cc
  where cc.institution_id = target_institution and cc.campaign_id = new_campaign and cc.status = 'urgent_paused';
  normal_total := occurrence_total - urgent_total;

  if normal_total > 0 then
    cutoff := clock_timestamp() + make_interval(mins => inst.response_window_minutes);
    insert into public.outreach_rounds(institution_id, campaign_id, kind, started_by, deadline_at)
    values (target_institution, new_campaign, 'automatic', (select auth.uid()), cutoff)
    returning id into new_round;

    insert into public.outreach_round_occurrences(institution_id, round_id, campaign_occurrence_id)
    select target_institution, new_round, cc.id from public.campaign_occurrences cc
    where cc.institution_id = target_institution and cc.campaign_id = new_campaign and cc.status = 'outreach_open';

    update public.campaign_occurrences cc
    set active_round_id = new_round
    where cc.institution_id = target_institution and cc.campaign_id = new_campaign and cc.status = 'outreach_open';

    insert into public.campaign_invitations(institution_id, round_id, instructor_id)
    select distinct target_institution, new_round, candidate.id
    from public.instructors candidate
    join public.instructor_qualifications q
      on q.institution_id = candidate.institution_id and q.instructor_id = candidate.id
    join public.outreach_round_occurrences ro on ro.institution_id = target_institution and ro.round_id = new_round
    join public.campaign_occurrences cc on cc.id = ro.campaign_occurrence_id
    join public.class_occurrences affected on affected.id = cc.occurrence_id
    where candidate.institution_id = target_institution
      and candidate.id <> target_instructor
      and candidate.accepts_coverage
      and candidate.whatsapp_opted_in_at is not null
      and candidate.phone_e164 is not null
      and q.activity_id = affected.activity_id
      and not exists (
        select 1 from public.class_occurrences scheduled
        where scheduled.institution_id = candidate.institution_id
          and scheduled.instructor_id = candidate.id
          and scheduled.cancelled_at is null
          and scheduled.starts_at < affected.ends_at
          and affected.starts_at < scheduled.ends_at
      );

    insert into public.availability_choices(institution_id, round_id, invitation_id, campaign_occurrence_id)
    select target_institution, new_round, invitation.id, ro.campaign_occurrence_id
    from public.campaign_invitations invitation
    join public.outreach_round_occurrences ro on ro.institution_id = invitation.institution_id and ro.round_id = invitation.round_id
    join public.campaign_occurrences cc on cc.id = ro.campaign_occurrence_id
    join public.class_occurrences affected on affected.id = cc.occurrence_id
    join public.instructor_qualifications q on q.institution_id = invitation.institution_id
      and q.instructor_id = invitation.instructor_id and q.activity_id = affected.activity_id
    where invitation.institution_id = target_institution and invitation.round_id = new_round
      and not exists (
        select 1 from public.class_occurrences scheduled
        where scheduled.institution_id = invitation.institution_id
          and scheduled.instructor_id = invitation.instructor_id
          and scheduled.cancelled_at is null
          and scheduled.starts_at < affected.ends_at
          and affected.starts_at < scheduled.ends_at
      );

    select count(*) into invite_total from public.campaign_invitations ci
    where ci.institution_id = target_institution and ci.round_id = new_round;
    if invite_total = 0 then
      update public.outreach_rounds set status = 'uncovered', closed_at = clock_timestamp() where id = new_round;
      update public.campaign_occurrences set status = 'uncovered'
      where institution_id = target_institution and campaign_id = new_campaign and status = 'outreach_open';
    else
      insert into public.outbox_events(institution_id, event_type, aggregate_id, payload)
      values (target_institution, 'coverage/outreach-round-created', new_round,
        jsonb_build_object('round_id', new_round, 'campaign_id', new_campaign, 'deadline_at', cutoff));
    end if;
  end if;

  insert into public.audit_events(institution_id, actor_id, event_type, entity_type, entity_id, details)
  values (target_institution, (select auth.uid()), 'manager_absence_created', 'absence', new_absence,
    jsonb_build_object('campaign_id', new_campaign, 'occurrence_count', occurrence_total, 'urgent_count', urgent_total));

  return query select new_campaign, occurrence_total, urgent_total, cutoff, new_round;
end;
$$;
revoke all on function public.create_manager_absence(uuid, uuid, date, date, text) from public;
grant execute on function public.create_manager_absence(uuid, uuid, date, date, text) to authenticated;

create or replace function public.submit_invitation_response(
  target_invitation uuid,
  can_cover_occurrence_ids uuid[]
)
returns table (round_closed boolean, received_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  invitation public.campaign_invitations%rowtype;
  current_round public.outreach_rounds%rowtype;
  response_key uuid;
  received timestamptz := clock_timestamp();
  did_close boolean := false;
begin
  select * into invitation from public.campaign_invitations i where i.id = target_invitation for update;
  if not found then raise exception 'Invitation not found'; end if;
  select * into current_round from public.outreach_rounds r where r.id = invitation.round_id for update;
  if current_round.status <> 'open' or received >= current_round.deadline_at then
    raise exception 'This response window is closed';
  end if;
  if exists (
    select 1 from unnest(coalesce(can_cover_occurrence_ids, '{}'::uuid[])) selected(id)
    where not exists (
      select 1 from public.availability_choices c
      where c.institution_id = invitation.institution_id
        and c.round_id = invitation.round_id
        and c.invitation_id = invitation.id
        and c.campaign_occurrence_id = selected.id
    )
  ) then raise exception 'Selection contains a class outside this invitation'; end if;

  insert into public.availability_responses(
    institution_id, invitation_id, server_received_at, payload, valid, late
  ) values (
    invitation.institution_id, invitation.id, received,
    jsonb_build_object('can_cover_occurrence_ids', to_jsonb(coalesce(can_cover_occurrence_ids, '{}'::uuid[]))), true, false
  ) returning id into response_key;

  update public.availability_choices c
    set status = case when c.campaign_occurrence_id = any(coalesce(can_cover_occurrence_ids, '{}'::uuid[]))
      then 'can_cover'::public.availability_choice_status else 'declined'::public.availability_choice_status end,
      response_id = response_key,
      updated_at = received
    where c.institution_id = invitation.institution_id and c.round_id = invitation.round_id and c.invitation_id = invitation.id;

  update public.campaign_invitations set status = 'responded' where id = invitation.id;

  if not exists (
    select 1 from public.campaign_invitations i
    where i.institution_id = invitation.institution_id and i.round_id = invitation.round_id and i.status = 'pending'
  ) then
    update public.outreach_rounds set status = 'closed', closed_at = received where id = current_round.id and status = 'open';
    update public.campaign_occurrences co set status = 'closed'
      from public.outreach_round_occurrences ro
      where ro.round_id = current_round.id and ro.campaign_occurrence_id = co.id
        and co.active_round_id = current_round.id and co.status = 'outreach_open';
    insert into public.outbox_events(institution_id, event_type, aggregate_id, payload)
      values (invitation.institution_id, 'coverage/outreach-round-closed', current_round.id,
        jsonb_build_object('round_id', current_round.id, 'closed_early', true));
    did_close := true;
  end if;

  return query select did_close, received;
end;
$$;
revoke all on function public.submit_invitation_response(uuid, uuid[]) from public;
grant execute on function public.submit_invitation_response(uuid, uuid[]) to service_role;
