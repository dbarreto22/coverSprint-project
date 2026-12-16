-- Application roles must submit responses through the trusted backend.
revoke execute on function public.submit_invitation_response(uuid, uuid[])
  from public, anon, authenticated;
grant execute on function public.submit_invitation_response(uuid, uuid[])
  to service_role;
