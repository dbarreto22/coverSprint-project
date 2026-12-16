-- Activate with the matching assignment worker. The old commit signature is removed.
begin;

alter table public.institutions
  add column minimum_class_transition_minutes integer not null default 30
  check (minimum_class_transition_minutes between 0 and 120);

create function public.class_intervals_conflict(
  first_start timestamptz, first_end timestamptz,
  second_start timestamptz, second_end timestamptz, transition_minutes integer
)
returns boolean language sql immutable strict set search_path = '' as $$
  select first_start < second_end + make_interval(mins => transition_minutes)
     and second_start < first_end + make_interval(mins => transition_minutes);
$$;

create function public.instructor_has_class_conflict(
  tenant_id uuid, candidate_id uuid, target_id uuid,
  target_start timestamptz, target_end timestamptz, transition_minutes integer
)
returns boolean language sql stable strict set search_path = '' as $$
  select exists (
    select 1 from public.class_occurrences scheduled
    where scheduled.institution_id = tenant_id and scheduled.instructor_id = candidate_id
      and scheduled.cancelled_at is null and scheduled.id <> target_id
      and public.class_intervals_conflict(scheduled.starts_at, scheduled.ends_at,
        target_start, target_end, transition_minutes)
  ) or exists (
    select 1 from public.assignments coverage
    join public.campaign_occurrences occurrence on occurrence.institution_id = coverage.institution_id
      and occurrence.id = coverage.campaign_occurrence_id
    join public.class_occurrences class on class.institution_id = occurrence.institution_id
      and class.id = occurrence.occurrence_id
    where coverage.institution_id = tenant_id and coverage.instructor_id = candidate_id
      and coverage.active and class.cancelled_at is null
      and public.class_intervals_conflict(class.starts_at, class.ends_at,
        target_start, target_end, transition_minutes)
  );
$$;

revoke all on function public.class_intervals_conflict(timestamptz,timestamptz,timestamptz,timestamptz,integer)
  from public, anon, authenticated, service_role;
revoke all on function public.instructor_has_class_conflict(uuid,uuid,uuid,timestamptz,timestamptz,integer)
  from public, anon, authenticated, service_role;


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
    and not public.instructor_has_class_conflict(target.institution_id, candidate.id, class_row.id,
        class_row.starts_at, class_row.ends_at, inst.minimum_class_transition_minutes);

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

    -- Both inserts consume the same eligible pairs from one statement snapshot.
    with eligible_pairs as materialized (
      select candidate.id as instructor_id, ro.campaign_occurrence_id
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
        and not public.instructor_has_class_conflict(target_institution, candidate.id, affected.id,
          affected.starts_at, affected.ends_at, inst.minimum_class_transition_minutes)
    ), invitations as (
      insert into public.campaign_invitations(institution_id, round_id, instructor_id)
      select distinct target_institution, new_round, instructor_id from eligible_pairs
      returning id, instructor_id
    )
    insert into public.availability_choices(institution_id, round_id, invitation_id, campaign_occurrence_id)
    select target_institution, new_round, invitations.id, pairs.campaign_occurrence_id
    from eligible_pairs pairs join invitations on invitations.instructor_id = pairs.instructor_id;
    get diagnostics invite_total = row_count;

    if invite_total = 0 then
      update public.outreach_rounds set status = 'uncovered', closed_at = clock_timestamp() where id = new_round;
      update public.campaign_occurrences co set status = 'uncovered'
      where co.institution_id = target_institution and co.campaign_id = new_campaign and co.status = 'outreach_open';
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

drop function public.commit_round_assignments(uuid,jsonb);

create or replace function public.commit_round_assignments(target_round uuid, proposed_assignments jsonb, planned_transition_minutes integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  current_round public.outreach_rounds%rowtype;
  item jsonb;
  occurrence_row public.campaign_occurrences%rowtype;
  class_row public.class_occurrences%rowtype;
  candidate_id uuid;
  response_key uuid;
  lock_key text;
  current_gap integer;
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

  -- Lock order: round, institution, then sorted advisory resource keys.
  select minimum_class_transition_minutes into strict current_gap
    from public.institutions where id = current_round.institution_id for share;
  if planned_transition_minutes is distinct from current_gap then
    return jsonb_build_object('replan_required', true, 'reason', 'configuration_changed');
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

    if class_row.cancelled_at is not null or not exists (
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

    if public.instructor_has_class_conflict(current_round.institution_id, candidate_id, class_row.id,
      class_row.starts_at, class_row.ends_at, current_gap) then
      conflict_pairs := conflict_pairs || jsonb_build_array(jsonb_build_object(
        'campaign_occurrence_id', occurrence_row.id, 'instructor_id', candidate_id, 'reason', 'schedule_conflict'));
    end if;
  end loop;

  if jsonb_array_length(conflict_pairs) > 0 then
    return jsonb_build_object('replan_required', true, 'conflicts', conflict_pairs);
  end if;

  -- Validate the complete plan before writing any business records.
  if exists (
    with proposals as (
      select entry.ordinality, co.id as occurrence_id, c.starts_at, c.ends_at,
        (entry.value->>'instructor_id')::uuid as instructor_id
      from jsonb_array_elements(coalesce(proposed_assignments, '[]'::jsonb))
        with ordinality as entry(value, ordinality)
      join public.campaign_occurrences co on co.institution_id = current_round.institution_id
        and co.id = (entry.value->>'campaign_occurrence_id')::uuid
      join public.class_occurrences c on c.institution_id = co.institution_id and c.id = co.occurrence_id
    )
    select 1 from proposals a join proposals b on a.ordinality < b.ordinality
    where a.occurrence_id = b.occurrence_id
      or (a.instructor_id = b.instructor_id and public.class_intervals_conflict(
        a.starts_at, a.ends_at, b.starts_at, b.ends_at, current_gap))
  ) then
    raise exception 'Assignment batch contains incompatible proposals';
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


alter function public.commit_round_assignments(uuid,jsonb,integer) owner to postgres;
revoke all on function public.commit_round_assignments(uuid,jsonb,integer)
  from public, anon, authenticated, service_role;
grant execute on function public.commit_round_assignments(uuid,jsonb,integer) to service_role;

commit;
