-- Run with psql -v ON_ERROR_STOP=1 against the migrated local QA database.
begin read only;

do $verify_grants$
declare
  rpc regprocedure;
begin
  foreach rpc in array array[
    'public.submit_invitation_response(uuid,uuid[])'::regprocedure,
    'public.close_outreach_round(uuid)'::regprocedure,
    'public.commit_round_assignments(uuid,jsonb,integer)'::regprocedure,
    'public.mark_round_assignment_review_required(uuid,text)'::regprocedure
  ] loop
    if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname = (select proname from pg_proc where oid = rpc)) <> 1
      or exists (
        select 1 from pg_proc p
        cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) acl
        where p.oid = rpc and acl.grantee = 0 and acl.privilege_type = 'EXECUTE'
      )
      or has_function_privilege('anon', rpc, 'EXECUTE')
      or has_function_privilege('authenticated', rpc, 'EXECUTE')
      or not has_function_privilege('service_role', rpc, 'EXECUTE') then
      raise exception 'Incorrect execution boundary for %', rpc;
    end if;
  end loop;
end;
$verify_grants$;

do $verify_denials$
declare
  checked_role text;
  probe record;
begin
  foreach checked_role in array array['anon', 'authenticated'] loop
    execute format('set local role %I', checked_role);
    if current_user <> checked_role then raise exception 'Restricted role switch failed'; end if;
    for probe in select * from (values
      ('submit_invitation_response', $call$select public.submit_invitation_response(null::uuid, array[]::uuid[])$call$),
      ('close_outreach_round', $call$select public.close_outreach_round(null::uuid)$call$),
      ('commit_round_assignments', $call$select public.commit_round_assignments(null::uuid, '[]'::jsonb, 30)$call$),
      ('mark_round_assignment_review_required', $call$select public.mark_round_assignment_review_required(null::uuid, null::text)$call$)
    ) as probes(function_name, statement) loop
      begin
        execute probe.statement;
        raise exception '% unexpectedly executed %', checked_role, probe.function_name;
      exception when insufficient_privilege then
        if sqlerrm <> format('permission denied for function %s', probe.function_name) then raise; end if;
        raise notice '%: denied at execution boundary for %', checked_role, probe.function_name;
      end;
    end loop;
    reset role;
  end loop;
end;
$verify_denials$;

rollback;
