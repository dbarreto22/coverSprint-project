-- Keep privileged round processing behind the trusted service role.
revoke execute on function public.close_outreach_round(uuid)
  from public, anon, authenticated;
grant execute on function public.close_outreach_round(uuid)
  to service_role;

revoke execute on function public.commit_round_assignments(uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.commit_round_assignments(uuid, jsonb)
  to service_role;

revoke execute on function public.mark_round_assignment_review_required(uuid, text)
  from public, anon, authenticated;
grant execute on function public.mark_round_assignment_review_required(uuid, text)
  to service_role;
