-- Run only in an isolated migrated database with psql -v ON_ERROR_STOP=1.
begin;

do $regression$
declare
  tenant uuid := gen_random_uuid();
  other_tenant uuid := gen_random_uuid();
  manager uuid := gen_random_uuid();
  absent_a uuid := gen_random_uuid();
  absent_c uuid := gen_random_uuid();
  candidate uuid := gen_random_uuid();
  busy uuid := gen_random_uuid();
  activity uuid := gen_random_uuid();
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  c uuid := gen_random_uuid();
  scheduled uuid := gen_random_uuid();
  day_start timestamptz := ((now() at time zone 'UTC')::date + 2)::timestamp at time zone 'UTC';
  test_day date := (day_start at time zone 'UTC')::date;
  a_start timestamptz := day_start + interval '9 hours';
  a_end timestamptz := day_start + interval '10 hours';
  b_start timestamptz := a_end + interval '15 minutes';
  main_round uuid;
  stale_round uuid;
  no_candidate_round uuid;
  urgent_round uuid;
  urgent_campaign uuid;
  urgent_target uuid;
  invitation uuid;
  a_target uuid;
  b_target uuid;
  c_target uuid;
  main_plan jsonb;
  stale_plan jsonb;
  outcome jsonb;
  counts_before bigint[];
  sample record;
begin
  insert into public.institutions(id,name,timezone,urgent_threshold_minutes) values
    (tenant,'DEV-001 primary','UTC',0), (other_tenant,'DEV-001 secondary','UTC',0);
  assert (select minimum_class_transition_minutes from public.institutions where id = tenant) = 30;
  update public.institutions set minimum_class_transition_minutes = 120 where id = other_tenant;
  update public.institutions set minimum_class_transition_minutes = 0 where id = other_tenant;
  foreach outcome in array array['-1'::jsonb,'121'::jsonb,'null'::jsonb,'"30.5"'::jsonb] loop
    begin
      update public.institutions set minimum_class_transition_minutes = (outcome #>> '{}')::integer where id = other_tenant;
      raise exception 'Invalid configuration accepted: %', outcome;
    exception when check_violation or not_null_violation or invalid_text_representation then null;
    end;
  end loop;

  for sample in select * from (values
    (interval '0 minutes', interval '60 minutes', 0, true),
    (interval '45 minutes', interval '105 minutes', 30, true),
    (interval '15 minutes', interval '45 minutes', 30, true),
    (interval '60 minutes', interval '120 minutes', 30, true),
    (interval '75 minutes', interval '120 minutes', 30, true),
    (interval '90 minutes' - interval '1 microsecond', interval '120 minutes', 30, true),
    (interval '90 minutes', interval '120 minutes', 30, false),
    (interval '91 minutes', interval '120 minutes', 30, false),
    (interval '60 minutes', interval '120 minutes', 0, false)
  ) as examples(start_offset,end_offset,gap,conflicts) loop
    assert public.class_intervals_conflict(a_start,a_end,a_start+sample.start_offset,
      a_start+sample.end_offset,sample.gap) = sample.conflicts;
    assert public.class_intervals_conflict(a_start+sample.start_offset,a_start+sample.end_offset,
      a_start,a_end,sample.gap) = sample.conflicts;
  end loop;
  assert not public.class_intervals_conflict('2026-12-15 23:00-03','2026-12-16 00:00-03',
    '2026-12-16 03:30+00','2026-12-16 04:30+00',30);

  insert into auth.users(id) values (manager);
  insert into public.institution_memberships(institution_id,user_id,role) values (tenant,manager,'manager');
  perform set_config('request.jwt.claim.sub',manager::text,true);
  insert into public.instructors(id,institution_id,display_name,accepts_coverage,phone_e164,whatsapp_opted_in_at) values
    (absent_a,tenant,'Absent A',false,null,null), (absent_c,tenant,'Absent C',false,null,null),
    (candidate,tenant,'Candidate',true,'+59890000001',now()), (busy,tenant,'Scheduled candidate',true,'+59890000002',now());
  insert into public.activities(id,institution_id,name) values (activity,tenant,'Coverage');
  insert into public.instructor_qualifications values (tenant,candidate,activity), (tenant,busy,activity);
  insert into public.class_occurrences(id,institution_id,activity_id,starts_at,ends_at,instructor_id) values
    (a,tenant,activity,a_start,a_end,absent_a),
    (b,tenant,activity,b_start,b_start+interval '1 hour',absent_a),
    (c,tenant,activity,b_start,b_start+interval '1 hour',absent_c),
    (scheduled,tenant,activity,a_start-interval '1 hour',a_start-interval '15 minutes',busy);
  assert public.instructor_has_class_conflict(tenant,busy,a,a_start,a_end,30);
  assert not public.instructor_has_class_conflict(other_tenant,busy,a,a_start,a_end,30);
  assert not public.instructor_has_class_conflict(tenant,busy,a,a_start,a_end,0);

  select initial_round_id into strict main_round from public.create_manager_absence(tenant,absent_a,test_day,test_day);
  select co.id into strict a_target from public.campaign_occurrences co where co.active_round_id=main_round and co.occurrence_id=a;
  select co.id into strict b_target from public.campaign_occurrences co where co.active_round_id=main_round and co.occurrence_id=b;
  assert (select count(*) from public.campaign_invitations where round_id=main_round) = 2;
  assert (select count(*) from public.availability_choices where round_id=main_round) = 3;
  assert not exists (select 1 from public.availability_choices ch join public.campaign_invitations inv
    on inv.id=ch.invitation_id where ch.campaign_occurrence_id=a_target and inv.instructor_id=busy);

  -- Leave a second candidate invitation pending until the first assignment exists.
  update public.instructors set accepts_coverage=false where id=busy;
  select initial_round_id into strict stale_round from public.create_manager_absence(tenant,absent_c,test_day,test_day);
  select co.id into strict c_target from public.campaign_occurrences co where co.active_round_id=stale_round and co.occurrence_id=c;
  assert (select count(*) from public.campaign_invitations where round_id=stale_round) = 1;
  select id into strict invitation from public.campaign_invitations where round_id=main_round and instructor_id=candidate;
  perform public.submit_invitation_response(invitation,array[a_target,b_target]);
  select id into strict invitation from public.campaign_invitations where round_id=main_round and instructor_id=busy;
  perform public.submit_invitation_response(invitation,array[]::uuid[]);
  select jsonb_agg(jsonb_build_object('campaign_occurrence_id',ch.campaign_occurrence_id,
      'instructor_id',candidate,'response_id',ch.response_id)) into main_plan
    from public.availability_choices ch where ch.round_id=main_round and ch.status='can_cover';
  counts_before := array[(select count(*) from public.assignments),(select count(*) from public.audit_events),
    (select count(*) from public.outbox_events)];
  for sample in select * from (values (b_start),(a_end-interval '15 minutes')) as starts(at) loop
    update public.class_occurrences set starts_at=sample.at where id=b;
    begin
      perform public.commit_round_assignments(main_round,main_plan,30);
      raise exception 'Incompatible batch accepted';
    exception when raise_exception then
      if sqlerrm <> 'Assignment batch contains incompatible proposals' then raise; end if;
    end;
    assert counts_before = array[(select count(*) from public.assignments),(select count(*) from public.audit_events),
      (select count(*) from public.outbox_events)];
    assert (select status from public.outreach_rounds where id=main_round) = 'closed';
  end loop;
  update public.class_occurrences set starts_at=a_end+interval '30 minutes' where id=b;
  outcome := public.commit_round_assignments(main_round,main_plan,30);
  assert outcome->>'status' = 'assigned' and outcome->>'covered_count' = '2';
  assert public.commit_round_assignments(main_round,'[]',0)->>'already_finalized' = 'true';

  select initial_round_id into strict no_candidate_round from public.create_manager_absence(tenant,absent_c,test_day,test_day);
  assert (select status from public.outreach_rounds where id=no_candidate_round) = 'uncovered';
  assert not exists (select 1 from public.campaign_invitations where round_id=no_candidate_round);
  update public.institutions set urgent_threshold_minutes=10080 where id=tenant;
  select campaign_id into strict urgent_campaign from public.create_manager_absence(tenant,absent_c,test_day,test_day);
  select co.id into strict urgent_target from public.campaign_occurrences co where co.campaign_id=urgent_campaign;
  select round_id into strict urgent_round from public.start_urgent_outreach(urgent_target);
  assert (select status from public.outreach_rounds where id=urgent_round) = 'uncovered';
  assert not exists (select 1 from public.campaign_invitations where round_id=urgent_round);

  select id into strict invitation from public.campaign_invitations where round_id=stale_round;
  perform public.submit_invitation_response(invitation,array[c_target]);
  select jsonb_build_array(jsonb_build_object('campaign_occurrence_id',c_target,
    'instructor_id',candidate,'response_id',response_id)) into strict stale_plan
    from public.availability_choices where round_id=stale_round;
  counts_before := array[(select count(*) from public.assignments),(select count(*) from public.audit_events),
    (select count(*) from public.outbox_events)];
  update public.institutions set minimum_class_transition_minutes=0 where id=tenant;
  assert public.commit_round_assignments(stale_round,stale_plan,30)->>'reason' = 'configuration_changed';
  update public.institutions set minimum_class_transition_minutes=30 where id=tenant;
  assert public.commit_round_assignments(stale_round,stale_plan,0)->>'reason' = 'configuration_changed';
  outcome := public.commit_round_assignments(stale_round,stale_plan,30);
  assert outcome #>> '{conflicts,0,reason}' = 'schedule_conflict';
  assert counts_before = array[(select count(*) from public.assignments),(select count(*) from public.audit_events),
    (select count(*) from public.outbox_events)];
  assert public.commit_round_assignments(stale_round,'[]',30)->>'status' = 'uncovered';
  assert exists (select 1 from public.availability_responses where invitation_id=invitation and valid);

  assert public.instructor_has_class_conflict(tenant,absent_a,c,a_start,a_end,0),
    'Original instructor remains committed after substitution';
  update public.assignments set active=false where campaign_occurrence_id=a_target;
  assert not public.instructor_has_class_conflict(tenant,candidate,c,a_start,a_end,0);
  update public.assignments set active=true where campaign_occurrence_id=a_target;
  update public.class_occurrences set cancelled_at=now() where id in (a,scheduled);
  assert not public.instructor_has_class_conflict(tenant,candidate,c,a_start,a_end,0);
  assert not public.instructor_has_class_conflict(tenant,busy,a,a_start,a_end,30);
  assert exists (select 1 from public.assignments where campaign_occurrence_id=a_target and active),
    'Canceled coverage is ignored without silently repairing the record';

  -- With the conflict removed, urgent outreach offers the expected candidate.
  update public.assignments set active=false where campaign_occurrence_id=b_target;
  select campaign_id into strict urgent_campaign from public.create_manager_absence(tenant,absent_c,test_day,test_day);
  select co.id into strict urgent_target from public.campaign_occurrences co where co.campaign_id=urgent_campaign;
  select round_id into strict urgent_round from public.start_urgent_outreach(urgent_target);
  assert (select count(*) from public.campaign_invitations where round_id=urgent_round and instructor_id=candidate) = 1;
  assert (select count(*) from public.availability_choices where round_id=urgent_round) = 1;
end;
$regression$;

rollback;
