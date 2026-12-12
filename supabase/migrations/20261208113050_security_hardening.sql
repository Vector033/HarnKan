-- Security hardening, 2026-12-08.
--
-- 1. Move slip rate-limit tracking to a service_role-only RPC so clients cannot
--    pass a large p_limit to bypass the hourly cap or bloat public.slip_reads.
-- 2. Enforce duplicate slip rejection atomically in Postgres via a partial
--    unique index on (trip_id, slip ->> 'referenceHash').
-- 3. Tighten table-level privileges (revoke TRUNCATE/TRIGGER/REFERENCES and
--    unneeded INSERT/DELETE grants left by Supabase default ACLs).
-- 4. Move internal RLS helpers out of the exposed public schema into `private`
--    and revoke EXECUTE on internal SECURITY DEFINER helpers from authenticated.
-- 5. Protect placeholders with a pending claim from edits/deletion by other
--    members, hide trip_preview from banned users, and bound validate_split
--    payload size before iterating.
-- 6. Add primary key on public.slip_reads and indexes for hot FK lookups.

-- ---------------------------------------------------------------------------
-- 1. Private schema for internal RLS helpers (not exposed via PostgREST)
-- ---------------------------------------------------------------------------

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create function private.is_trip_member(t uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.members m
    where m.trip_id = t and m.user_id = (select auth.uid())
  );
$$;

create function private.trip_has_room(t uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select count(*) from public.members m where m.trip_id = t) < 50;
$$;

revoke execute on function private.is_trip_member(uuid), private.trip_has_room(uuid) from public, anon;
grant execute on function private.is_trip_member(uuid), private.trip_has_room(uuid) to authenticated;

-- Update RLS policies to call private.* before dropping the public.* copies.
drop policy "members read their trips" on public.trips;
create policy "members read their trips" on public.trips
  for select to authenticated using (private.is_trip_member(id));

drop policy "members rename their trips" on public.trips;
create policy "members rename their trips" on public.trips
  for update to authenticated
  using (private.is_trip_member(id))
  with check (private.is_trip_member(id));

drop policy "members read trip members" on public.members;
create policy "members read trip members" on public.members
  for select to authenticated using (private.is_trip_member(trip_id));

drop policy "members add placeholders" on public.members;
create policy "members add placeholders" on public.members
  for insert to authenticated
  with check (
    private.is_trip_member(trip_id) and private.trip_has_room(trip_id)
    and user_id is null and pending_user_id is null
    and promptpay_id is null and payee_name is null
  );

drop policy "edit own row or a placeholder" on public.members;
create policy "edit own row or a placeholder" on public.members
  for update to authenticated
  using (
    private.is_trip_member(trip_id)
    and (user_id = (select auth.uid()) or (user_id is null and pending_user_id is null))
  )
  with check (
    private.is_trip_member(trip_id)
    and (
      user_id = (select auth.uid())
      or (user_id is null and pending_user_id is null and promptpay_id is null and payee_name is null)
    )
  );

drop policy "remove unused placeholders" on public.members;
create policy "remove unused placeholders" on public.members
  for delete to authenticated using (
    private.is_trip_member(trip_id)
    and user_id is null
    and pending_user_id is null
    and not exists (
      select 1 from public.expenses e
      where e.trip_id = members.trip_id and (e.paid_by = members.id or e.split ? members.id::text)
    )
    and not exists (select 1 from public.payments p where p.from_member = members.id or p.to_member = members.id)
  );

drop policy "members read expenses" on public.expenses;
create policy "members read expenses" on public.expenses
  for select to authenticated using (private.is_trip_member(trip_id));

drop policy "members read payments" on public.payments;
create policy "members read payments" on public.payments
  for select to authenticated using (private.is_trip_member(trip_id));

create or replace function public.require_member(t uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.require_user();
  if not private.is_trip_member(t) then
    raise exception 'not_member' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.join_trip(p_code text, p_nickname text default null, p_member_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := public.require_user();
  v_trip uuid;
  v_closed boolean;
  v_member uuid;
begin
  select id, locked or invite_expires_at < now() into v_trip, v_closed
  from public.trips where invite_code = lower(btrim(p_code));
  if v_trip is null then
    raise exception 'trip_not_found' using errcode = 'P0002';
  end if;

  select id into v_member from public.members where trip_id = v_trip and user_id = v_user;
  if v_member is not null then
    return jsonb_build_object('trip_id', v_trip, 'member_id', v_member, 'status', 'member');
  end if;
  if v_closed or exists (select 1 from public.trip_bans where trip_id = v_trip and user_id = v_user) then
    raise exception 'trip_locked' using errcode = 'P0001';
  end if;

  if p_member_id is not null then
    -- One pending claim per person per trip.
    update public.members set pending_user_id = null where trip_id = v_trip and pending_user_id = v_user;
    update public.members set pending_user_id = v_user
    where id = p_member_id and trip_id = v_trip and user_id is null and pending_user_id is null
    returning id into v_member;
    if v_member is null then
      raise exception 'member_already_claimed' using errcode = 'P0001';
    end if;
    return jsonb_build_object('trip_id', v_trip, 'member_id', v_member, 'status', 'pending');
  end if;

  if not private.trip_has_room(v_trip) then
    raise exception 'trip_full' using errcode = 'P0001';
  end if;
  begin
    insert into public.members (trip_id, user_id, nickname)
    values (v_trip, v_user, btrim(p_nickname))
    returning id into v_member;
  exception when unique_violation then
    raise exception 'nickname_taken' using errcode = 'P0001';
  end;
  return jsonb_build_object('trip_id', v_trip, 'member_id', v_member, 'status', 'member');
end;
$$;

drop function public.is_trip_member(uuid);
drop function public.trip_has_room(uuid);

-- Revoke direct RPC access to internal helper functions from authenticated.
revoke execute on function
  public.require_creator(uuid),
  public.require_member(uuid),
  public.require_user(),
  public.new_invite_code()
from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Service-role-only slip rate limiting
-- ---------------------------------------------------------------------------

drop function if exists public.note_slip_read(integer);

create function public.note_slip_read_for(p_user uuid, p_limit integer default 20)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_user is null then
    raise exception 'not_signed_in' using errcode = '28000';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 100 then
    raise exception 'invalid_limit' using errcode = '22023';
  end if;
  if (select count(*) from public.slip_reads where user_id = p_user and read_at > now() - interval '1 hour') >= p_limit then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  insert into public.slip_reads (user_id) values (p_user);
  delete from public.slip_reads where read_at < now() - interval '1 day';
end;
$$;

revoke execute on function public.note_slip_read_for(uuid, integer) from public, anon, authenticated;
grant execute on function public.note_slip_read_for(uuid, integer) to service_role;

-- ---------------------------------------------------------------------------
-- 3. Tighten table grants (removes TRUNCATE/TRIGGER/REFERENCES/excess grants)
-- ---------------------------------------------------------------------------

revoke all on public.trips, public.members, public.expenses, public.payments, public.slip_reads, public.trip_bans
  from anon, authenticated;

grant select, delete on public.trips to authenticated;
grant update (name) on public.trips to authenticated;

grant select, insert, delete on public.members to authenticated;
grant update (nickname, promptpay_id, payee_name) on public.members to authenticated;

grant select on public.expenses, public.payments to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Duplicate slip protection, ban-aware trip_preview, split size guard
-- ---------------------------------------------------------------------------

create unique index payments_unique_slip_ref
  on public.payments (trip_id, (slip ->> 'referenceHash'))
  where source = 'slip' and status in ('claimed', 'confirmed') and slip ? 'referenceHash';

create or replace function public.trip_preview(p_code text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'trip_id', t.id,
    'name', t.name,
    'locked', t.locked or t.invite_expires_at < now(),
    'already_member', exists (
      select 1 from public.members m where m.trip_id = t.id and m.user_id = (select auth.uid())
    ),
    'pending_member', (
      select m.id from public.members m where m.trip_id = t.id and m.pending_user_id = (select auth.uid()) limit 1
    ),
    'members', case when t.locked or t.invite_expires_at < now() then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('id', m.id, 'nickname', m.nickname,
                                          'claimed', m.user_id is not null or m.pending_user_id is not null)
                       order by m.created_at)
      from public.members m where m.trip_id = t.id
    ), '[]'::jsonb) end
  )
  from public.trips t
  where t.invite_code = lower(btrim(p_code))
    and not exists (
      select 1 from public.trip_bans b
      where b.trip_id = t.id and b.user_id = (select auth.uid())
    );
$$;

create or replace function public.validate_split(p_trip uuid, p_mode text, p_split jsonb, p_amount integer)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  k text;
  v jsonb;
  n numeric;
  total numeric := 0;
  positive int := 0;
begin
  if jsonb_typeof(p_split) <> 'object' then
    raise exception 'invalid_split: not an object' using errcode = '22023';
  end if;
  if pg_column_size(p_split) > 8192 then
    raise exception 'invalid_split: too large' using errcode = '22023';
  end if;
  for k, v in select * from jsonb_each(p_split) loop
    if jsonb_typeof(v) <> 'number' then
      raise exception 'invalid_split: % is not a number', k using errcode = '22023';
    end if;
    if not exists (select 1 from public.members m where m.trip_id = p_trip and m.id::text = k) then
      raise exception 'invalid_split: % is not in this trip', k using errcode = '22023';
    end if;
    n := (v::text)::numeric;
    if n < 0 then
      raise exception 'invalid_split: negative share' using errcode = '22023';
    end if;
    if p_mode = 'equal' and n not in (0, 1) then
      raise exception 'invalid_split: equal shares must be 0 or 1' using errcode = '22023';
    end if;
    if p_mode = 'weights' and (n > 1000 or scale(n) > 3) then
      raise exception 'invalid_split: weights are 0 to 1000 with at most 3 decimals' using errcode = '22023';
    end if;
    if p_mode = 'exact' and n <> trunc(n) then
      raise exception 'invalid_split: exact shares are whole satang' using errcode = '22023';
    end if;
    total := total + n;
    if n > 0 then positive := positive + 1; end if;
  end loop;
  if positive = 0 then
    raise exception 'invalid_split: nobody shares this expense' using errcode = '22023';
  end if;
  if p_mode = 'exact' and total <> p_amount then
    raise exception 'invalid_split: exact shares add up to % not %', total, p_amount using errcode = '22023';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Primary key and hot foreign-key indexes
-- ---------------------------------------------------------------------------

alter table public.slip_reads add column if not exists id uuid primary key default gen_random_uuid();
create index if not exists members_user_idx on public.members (user_id) where user_id is not null;
create index if not exists trips_created_by_idx on public.trips (created_by, created_at);
