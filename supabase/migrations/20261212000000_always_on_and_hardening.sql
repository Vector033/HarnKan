-- Always-on keepalive, API rate limiting, and PDPA erasure (2026-12-12).
-- Shared-DB safe: touches ONLY `public` and `private` schemas (never `slipjot`,
-- `factfit`, or non-anonymous `auth.users`).

-- ---------------------------------------------------------------------------
-- 1. Always-on DB heartbeat (private.keepalive + service_role RPCs)
-- ---------------------------------------------------------------------------

create table if not exists private.keepalive (
  id integer primary key check (id = 1),
  last_ping timestamptz not null default now(),
  hits bigint not null default 0
);

insert into private.keepalive (id) values (1) on conflict (id) do nothing;
revoke all on table private.keepalive from public, anon, authenticated;

create function public.keepalive_ping()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_last_ping timestamptz;
  v_hits bigint;
begin
  insert into private.keepalive (id, last_ping, hits)
  values (1, now(), 1)
  on conflict (id) do update
    set last_ping = now(),
        hits = private.keepalive.hits + 1
  returning last_ping, hits into v_last_ping, v_hits;

  return jsonb_build_object('ok', true, 'last_ping', v_last_ping, 'hits', v_hits);
end;
$$;

create function public.health_check()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'ok', (select 1) = 1,
    'last_ping', (select last_ping from private.keepalive where id = 1)
  );
$$;

revoke execute on function public.keepalive_ping(), public.health_check() from public, anon, authenticated;
grant execute on function public.keepalive_ping(), public.health_check() to service_role;

-- ---------------------------------------------------------------------------
-- 2. Generic service-role API rate limiter (merge-guest, slips/record)
-- ---------------------------------------------------------------------------

create table if not exists private.api_rate_limits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  action text not null,
  created_at timestamptz not null default now()
);

create index if not exists api_rate_limits_lookup_idx
  on private.api_rate_limits (user_id, action, created_at desc);

revoke all on table private.api_rate_limits from public, anon, authenticated;

create function public.note_api_action(
  p_user uuid,
  p_action text,
  p_limit integer,
  p_window_secs integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_action text := btrim(coalesce(p_action, ''));
begin
  if p_user is null then
    raise exception 'not_signed_in' using errcode = '28000';
  end if;
  if v_action = '' or char_length(v_action) > 64 then
    raise exception 'invalid_action' using errcode = '22023';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 1000 then
    raise exception 'invalid_limit' using errcode = '22023';
  end if;
  if p_window_secs is null or p_window_secs < 1 or p_window_secs > 86400 then
    raise exception 'invalid_window' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext(p_user::text || ':' || v_action));

  if (
    select count(*)
    from private.api_rate_limits
    where user_id = p_user
      and action = v_action
      and created_at > now() - make_interval(secs => p_window_secs)
  ) >= p_limit then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  insert into private.api_rate_limits (user_id, action) values (p_user, v_action);
  delete from private.api_rate_limits where created_at < now() - interval '1 day';
end;
$$;

revoke execute on function public.note_api_action(uuid, text, integer, integer) from public, anon, authenticated;
grant execute on function public.note_api_action(uuid, text, integer, integer) to service_role;

-- ---------------------------------------------------------------------------
-- 3. PDPA Right to Erasure (HarnKan-scoped; preserves shared auth.users)
-- ---------------------------------------------------------------------------

create function public.erase_harnkan_user(p_user uuid)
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
  delete from public.slip_reads where user_id = p_user;
  delete from private.api_rate_limits where user_id = p_user;
  delete from public.trip_bans where user_id = p_user;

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
