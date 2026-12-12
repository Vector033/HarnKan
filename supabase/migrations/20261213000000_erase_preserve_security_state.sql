-- Security fix, 2026-12-13.
-- Preserve abuse-prevention records (`trip_bans`, `slip_reads`, `api_rate_limits`)
-- during `erase_harnkan_user`. None of these tables store PII (only UUIDs and
-- timestamps; rate-limit rows auto-expire after 24h), whereas deleting them would
-- let a Google user unban themselves from a trip or reset hourly rate limits.

create or replace function public.erase_harnkan_user(p_user uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_trips_deleted integer := 0;
  v_members_scrubbed integer := 0;
begin
  if p_user is null then
    raise exception 'invalid_user' using errcode = '22023';
  end if;

  delete from public.profiles where user_id = p_user;

  delete from public.trips where created_by = p_user;
  get diagnostics v_trips_deleted = row_count;

  -- Keep member nicknames and expense/payment rows intact on other people's trips
  -- so group math does not shift, while stripping all PII and account links.
  update public.members
  set user_id = null,
      pending_user_id = null,
      promptpay_id = null,
      payee_name = null
  where user_id = p_user;
  get diagnostics v_members_scrubbed = row_count;

  update public.members
  set pending_user_id = null
  where pending_user_id = p_user;

  update public.expenses set created_by = null where created_by = p_user;
  update public.expenses set updated_by = null where updated_by = p_user;
  update public.payments set created_by = null where created_by = p_user;
  update public.payments set decided_by = null where decided_by = p_user;

  return jsonb_build_object(
    'ok', true,
    'trips_deleted', v_trips_deleted,
    'members_scrubbed', v_members_scrubbed
  );
end;
$$;

revoke execute on function public.erase_harnkan_user(uuid) from public, anon, authenticated;
grant execute on function public.erase_harnkan_user(uuid) to service_role;
