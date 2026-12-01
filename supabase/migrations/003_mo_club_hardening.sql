-- MO CLUB & Dispatch Security, Economics, Audit & Atomic RPC Hardening
-- Run in Supabase SQL Editor after 001_mo_club.sql and 002_mo_orders_and_staff.sql

-- 1. Update welcome bonus defaults to +250 pts
alter table public.mo_club_members
  alter column points_balance set default 250,
  alter column lifetime_points set default 250;

-- 2. Add staff audit & idempotency columns to mo_club_transactions
alter table public.mo_club_transactions
  add column if not exists staff_id uuid references public.mo_staff_users(id) on delete set null,
  add column if not exists staff_name text,
  add column if not exists order_id uuid references public.mo_orders(id) on delete set null,
  add column if not exists idempotency_key text;

create unique index if not exists idx_mo_club_tx_idempotency
  on public.mo_club_transactions (idempotency_key)
  where idempotency_key is not null;

create index if not exists idx_mo_club_tx_order_id
  on public.mo_club_transactions (order_id)
  where order_id is not null;

create index if not exists idx_mo_club_tx_staff_id
  on public.mo_club_transactions (staff_id)
  where staff_id is not null;

create index if not exists idx_mo_club_tx_branch_created
  on public.mo_club_transactions (branch_id, created_at desc);

-- Helper: generate unambiguous 8-character MO-XXXXXXXX code
create or replace function public.mo_generate_member_code()
returns text
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  v_bytes bytea := gen_random_bytes(8);
  v_code text := 'MO-';
  v_i integer;
begin
  for v_i in 0..7 loop
    v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, v_i) % length(v_alphabet)) + 1, 1);
  end loop;
  return v_code;
end;
$$;

revoke all on function public.mo_generate_member_code() from public, anon, authenticated;
grant execute on function public.mo_generate_member_code() to service_role;

-- 3. Atomic enrollment RPC (creates member + welcome transaction in one DB transaction)
create or replace function public.mo_club_enroll_member(
  p_full_name text,
  p_phone_e164 text,
  p_branch_id text default 'oran',
  p_member_code text default null,
  p_welcome_pts integer default 250
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_member public.mo_club_members%rowtype;
  v_tx public.mo_club_transactions%rowtype;
  v_existing_txs jsonb;
  v_clean_branch text;
  v_candidate_code text;
  v_attempt integer := 0;
  v_pts integer := greatest(0, coalesce(p_welcome_pts, 250));
begin
  select *
    into v_member
    from public.mo_club_members
   where phone_e164 = p_phone_e164
   limit 1;

  if found then
    select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb)
      into v_existing_txs
      from (
        select *
          from public.mo_club_transactions
         where member_id = v_member.id
         order by created_at desc
         limit 10
      ) t;

    return jsonb_build_object(
      'is_existing', true,
      'member', to_jsonb(v_member),
      'transactions', v_existing_txs
    );
  end if;

  v_clean_branch := case
    when lower(trim(coalesce(p_branch_id, ''))) in ('oran', 'batna', 'kouba', 'sidiyahia', 'mostaganem')
      then lower(trim(p_branch_id))
    else 'oran'
  end;

  loop
    v_attempt := v_attempt + 1;
    v_candidate_code := case
      when v_attempt = 1 and nullif(trim(coalesce(p_member_code, '')), '') is not null
        then upper(trim(p_member_code))
      else public.mo_generate_member_code()
    end;

    begin
      insert into public.mo_club_members (
        member_code,
        full_name,
        phone_e164,
        preferred_branch,
        points_balance,
        lifetime_points,
        visits_count
      )
      values (
        v_candidate_code,
        trim(p_full_name),
        p_phone_e164,
        v_clean_branch,
        v_pts,
        v_pts,
        0
      )
      returning * into v_member;
      exit;
    exception when unique_violation then
      select *
        into v_member
        from public.mo_club_members
       where phone_e164 = p_phone_e164
       limit 1;

      if found then
        select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb)
          into v_existing_txs
          from (
            select *
              from public.mo_club_transactions
             where member_id = v_member.id
             order by created_at desc
             limit 10
          ) t;

        return jsonb_build_object(
          'is_existing', true,
          'member', to_jsonb(v_member),
          'transactions', v_existing_txs
        );
      end if;

      if v_attempt >= 5 then
        raise exception 'CODE_GENERATION_FAILED';
      end if;
    end;
  end loop;

  insert into public.mo_club_transactions (
    member_id,
    tx_type,
    points_delta,
    amount_dzd,
    branch_id,
    note,
    idempotency_key
  )
  values (
    v_member.id,
    'welcome',
    v_pts,
    0,
    v_clean_branch,
    'Bonus de bienvenue MO CLUB (+' || v_pts || ' pts)',
    'welcome:' || v_member.id::text
  )
  returning * into v_tx;

  return jsonb_build_object(
    'is_existing', false,
    'member', to_jsonb(v_member),
    'transactions', jsonb_build_array(to_jsonb(v_tx))
  );
end;
$$;

revoke all on function public.mo_club_enroll_member(text, text, text, text, integer) from public, anon, authenticated;
grant execute on function public.mo_club_enroll_member(text, text, text, text, integer) to service_role;

-- 4. Idempotent & audited transaction RPC (v2)
create or replace function public.mo_club_apply_tx_v2(
  p_member_id uuid,
  p_tx_type text,
  p_points_delta integer,
  p_amount_dzd integer default 0,
  p_branch_id text default 'oran',
  p_note text default null,
  p_staff_id uuid default null,
  p_staff_name text default null,
  p_order_id uuid default null,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_member public.mo_club_members%rowtype;
  v_tx public.mo_club_transactions%rowtype;
  v_clean_key text := nullif(trim(coalesce(p_idempotency_key, '')), '');
  v_clean_branch text;
begin
  if p_tx_type not in ('welcome', 'earn', 'redeem', 'adjust') then
    raise exception 'INVALID_TX_TYPE';
  end if;

  if v_clean_key is not null then
    select *
      into v_tx
      from public.mo_club_transactions
     where idempotency_key = v_clean_key
     limit 1;

    if found then
      select *
        into v_member
        from public.mo_club_members
       where id = v_tx.member_id
       limit 1;

      return jsonb_build_object(
        'member', to_jsonb(v_member),
        'transaction', to_jsonb(v_tx),
        'duplicate', true
      );
    end if;
  end if;

  select *
    into v_member
    from public.mo_club_members
   where id = p_member_id
   for update;

  if not found then
    raise exception 'MEMBER_NOT_FOUND';
  end if;

  if v_member.points_balance + p_points_delta < 0 then
    raise exception 'INSUFFICIENT_POINTS';
  end if;

  v_clean_branch := coalesce(nullif(trim(p_branch_id), ''), v_member.preferred_branch, 'oran');

  begin
    update public.mo_club_members
       set points_balance = points_balance + p_points_delta,
           lifetime_points = lifetime_points + greatest(p_points_delta, 0),
           visits_count = visits_count + case when p_tx_type = 'earn' then 1 else 0 end,
           updated_at = now()
     where id = p_member_id
     returning * into v_member;

    insert into public.mo_club_transactions (
      member_id,
      tx_type,
      points_delta,
      amount_dzd,
      branch_id,
      note,
      staff_id,
      staff_name,
      order_id,
      idempotency_key
    )
    values (
      p_member_id,
      p_tx_type,
      p_points_delta,
      coalesce(p_amount_dzd, 0),
      v_clean_branch,
      p_note,
      p_staff_id,
      nullif(trim(coalesce(p_staff_name, '')), ''),
      p_order_id,
      v_clean_key
    )
    returning * into v_tx;
  exception when unique_violation then
    if v_clean_key is not null then
      select *
        into v_tx
        from public.mo_club_transactions
       where idempotency_key = v_clean_key
       limit 1;

      if found then
        select *
          into v_member
          from public.mo_club_members
         where id = v_tx.member_id
         limit 1;

        return jsonb_build_object(
          'member', to_jsonb(v_member),
          'transaction', to_jsonb(v_tx),
          'duplicate', true
        );
      end if;
    end if;
    raise;
  end;

  return jsonb_build_object(
    'member', to_jsonb(v_member),
    'transaction', to_jsonb(v_tx),
    'duplicate', false
  );
end;
$$;

revoke all on function public.mo_club_apply_tx_v2(uuid, text, integer, integer, text, text, uuid, text, uuid, text) from public, anon, authenticated;
grant execute on function public.mo_club_apply_tx_v2(uuid, text, integer, integer, text, text, uuid, text, uuid, text) to service_role;

-- 5. Hardened mo_order_transition (respects club_opt_in, atomically enrolls & logs staff audit)
create or replace function public.mo_order_transition(
  p_order_id uuid,
  p_next_status text,
  p_staff_id uuid,
  p_staff_name text,
  p_branch_scope text default null,
  p_rejection_reason text default null,
  p_club_member_id uuid default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_order public.mo_orders%rowtype;
  v_target_member_id uuid;
  v_club_result jsonb := null;
  v_enroll_result jsonb := null;
  v_auto_enrolled boolean := false;
  v_points_awarded integer := 0;
begin
  if p_next_status not in ('pending', 'calling', 'accepted', 'completed', 'rejected') then
    raise exception 'INVALID_TRANSITION';
  end if;

  select *
    into v_order
    from public.mo_orders
   where id = p_order_id
   for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND';
  end if;

  if p_branch_scope is not null and v_order.branch_id <> p_branch_scope then
    raise exception 'BRANCH_FORBIDDEN';
  end if;

  if v_order.status = 'pending' and p_next_status not in ('calling', 'accepted', 'rejected') then
    raise exception 'INVALID_TRANSITION';
  elsif v_order.status = 'calling' and p_next_status not in ('pending', 'accepted', 'rejected') then
    raise exception 'INVALID_TRANSITION';
  elsif v_order.status = 'accepted' and p_next_status not in ('completed', 'rejected') then
    raise exception 'INVALID_TRANSITION';
  elsif v_order.status in ('completed', 'rejected') then
    raise exception 'INVALID_TRANSITION';
  end if;

  v_target_member_id := coalesce(p_club_member_id, v_order.club_member_id);

  if p_next_status = 'completed' and v_order.points_awarded = 0 and v_order.club_opt_in = true then
    if v_target_member_id is null then
      select id
        into v_target_member_id
        from public.mo_club_members
       where phone_e164 = v_order.customer_phone_e164
       limit 1;
    end if;

    if v_target_member_id is null then
      v_enroll_result := public.mo_club_enroll_member(
        v_order.customer_name,
        v_order.customer_phone_e164,
        v_order.branch_id,
        null,
        250
      );
      v_target_member_id := (v_enroll_result -> 'member' ->> 'id')::uuid;
      v_auto_enrolled := not coalesce((v_enroll_result ->> 'is_existing')::boolean, false);
    end if;

    if v_target_member_id is not null then
      v_club_result := public.mo_club_apply_tx_v2(
        v_target_member_id,
        'earn',
        v_order.total_dzd,
        v_order.total_dzd,
        v_order.branch_id,
        'Commande livrée ' || v_order.order_code,
        p_staff_id,
        p_staff_name,
        v_order.id,
        'order_complete:' || v_order.id::text
      );
      v_points_awarded := v_order.total_dzd;
    end if;
  end if;

  update public.mo_orders
     set status = p_next_status,
         calling_started_at = case
           when p_next_status = 'calling' then coalesce(calling_started_at, now())
           when p_next_status = 'pending' then null
           else calling_started_at
         end,
         accepted_at = case
           when p_next_status = 'accepted' then coalesce(accepted_at, now())
           else accepted_at
         end,
         completed_at = case
           when p_next_status = 'completed' then now()
           else completed_at
         end,
         rejected_at = case
           when p_next_status = 'rejected' then now()
           else rejected_at
         end,
         handled_by = coalesce(p_staff_id, handled_by),
         handled_by_name = coalesce(nullif(trim(p_staff_name), ''), handled_by_name),
         rejection_reason = case
           when p_next_status = 'rejected' then coalesce(nullif(trim(p_rejection_reason), ''), rejection_reason)
           else rejection_reason
         end,
         club_member_id = coalesce(v_target_member_id, club_member_id),
         points_awarded = case
           when v_points_awarded > 0 then v_points_awarded
           else points_awarded
         end,
         updated_at = now()
   where id = p_order_id
   returning * into v_order;

  return jsonb_build_object(
    'order', to_jsonb(v_order),
    'club', v_club_result,
    'auto_enrolled', v_auto_enrolled
  );
end;
$$;

revoke all on function public.mo_order_transition(uuid, text, uuid, text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.mo_order_transition(uuid, text, uuid, text, text, text, uuid) to service_role;

-- 6. Server-side unified customer aggregation & pagination RPC (no 1000/1500 truncation)
create or replace function public.mo_admin_list_customers(
  p_branch_scope text default null,
  p_q text default null,
  p_segment text default 'all',
  p_sort text default 'recent',
  p_limit integer default 100,
  p_offset integer default 0
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_scope text := nullif(trim(coalesce(p_branch_scope, '')), '');
  v_segment text := case
    when p_segment in ('all', 'club', 'non_club', 'reward_ready') then p_segment
    else 'all'
  end;
  v_sort text := case
    when p_sort in ('recent', 'spent', 'points', 'orders') then p_sort
    else 'recent'
  end;
  v_limit integer := greatest(1, least(coalesce(p_limit, 100), 200));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_q text := trim(coalesce(p_q, ''));
  v_q_like text := replace(replace(replace(trim(coalesce(p_q, '')), '\', '\\'), '%', '\%'), '_', '\_');
  v_q_digits text := regexp_replace(trim(coalesce(p_q, '')), '\D+', '', 'g');
  v_summary jsonb;
  v_total_matched integer;
  v_customers jsonb;
begin
  with scoped_orders as (
    select
      o.id,
      o.branch_id,
      o.customer_name,
      coalesce(m.phone_e164, o.customer_phone_e164) as canonical_phone,
      o.customer_address,
      o.total_dzd,
      o.status,
      o.created_at,
      o.completed_at
    from public.mo_orders o
    left join public.mo_club_members m
      on m.id = o.club_member_id
    where v_scope is null or o.branch_id = v_scope
  ),
  order_agg as (
    select
      so.canonical_phone as phone_e164,
      count(*)::integer as orders_count,
      count(*) filter (where so.status = 'completed')::integer as completed_orders_count,
      count(*) filter (where so.status in ('pending', 'calling', 'accepted'))::integer as active_orders_count,
      count(*) filter (where so.status = 'rejected')::integer as rejected_orders_count,
      coalesce(sum(so.total_dzd) filter (where so.status = 'completed'), 0)::integer as total_spent_dzd,
      max(so.created_at) as last_order_at,
      min(so.created_at) as first_order_at,
      max(greatest(so.created_at, coalesce(so.completed_at, so.created_at))) as max_order_activity_at,
      (array_agg(so.customer_name order by so.created_at desc))[1] as latest_order_name,
      (array_agg(so.branch_id order by so.created_at desc))[1] as latest_order_branch,
      (array_agg(nullif(trim(so.customer_address), '') order by so.created_at desc)
        filter (where nullif(trim(so.customer_address), '') is not null))[1] as last_address,
      array_agg(distinct so.branch_id) as order_branches
    from scoped_orders so
    group by so.canonical_phone
  ),
  tx_agg as (
    select
      t.member_id,
      max(t.created_at) as max_tx_at
    from public.mo_club_transactions t
    where v_scope is null or t.branch_id = v_scope
    group by t.member_id
  ),
  scoped_members as (
    select m.*
    from public.mo_club_members m
    where v_scope is null
       or m.preferred_branch = v_scope
       or exists (select 1 from order_agg oa where oa.phone_e164 = m.phone_e164)
       or exists (select 1 from tx_agg ta where ta.member_id = m.id)
  ),
  unified as (
    select
      coalesce(m.phone_e164, oa.phone_e164) as phone_e164,
      coalesce(nullif(trim(m.full_name), ''), nullif(trim(oa.latest_order_name), ''), coalesce(m.phone_e164, oa.phone_e164)) as name,
      array(
        select distinct b
        from unnest(
          case when m.preferred_branch is not null then array[m.preferred_branch] else array[]::text[] end ||
          case when v_scope is not null and ta.member_id is not null then array[v_scope] else array[]::text[] end ||
          coalesce(oa.order_branches, array[]::text[])
        ) as b
        where b is not null and b <> ''
      ) as branches,
      coalesce(m.preferred_branch, oa.latest_order_branch, v_scope, 'oran') as primary_branch,
      oa.last_address,
      (m.id is not null) as is_club_member,
      m.id as member_id,
      m.member_code,
      coalesce(m.points_balance, 0)::integer as points_balance,
      coalesce(m.lifetime_points, 0)::integer as lifetime_points,
      coalesce(m.visits_count, 0)::integer as visits_count,
      (m.google_wallet_object_id is not null) as has_google_wallet,
      coalesce(oa.orders_count, 0)::integer as orders_count,
      coalesce(oa.completed_orders_count, 0)::integer as completed_orders_count,
      coalesce(oa.active_orders_count, 0)::integer as active_orders_count,
      coalesce(oa.rejected_orders_count, 0)::integer as rejected_orders_count,
      coalesce(oa.total_spent_dzd, 0)::integer as total_spent_dzd,
      oa.last_order_at,
      greatest(
        coalesce(m.updated_at, '-infinity'::timestamptz),
        coalesce(m.created_at, '-infinity'::timestamptz),
        coalesce(ta.max_tx_at, '-infinity'::timestamptz),
        coalesce(oa.max_order_activity_at, '-infinity'::timestamptz)
      ) as last_activity_at,
      least(
        coalesce(m.created_at, 'infinity'::timestamptz),
        coalesce(oa.first_order_at, 'infinity'::timestamptz)
      ) as created_at
    from scoped_members m
    full outer join order_agg oa
      on oa.phone_e164 = m.phone_e164
    left join tx_agg ta
      on ta.member_id = m.id
  ),
  filtered as (
    select u.*
    from unified u
    where (
      v_segment = 'all'
      or (v_segment = 'club' and u.is_club_member)
      or (v_segment = 'non_club' and not u.is_club_member)
      or (v_segment = 'reward_ready' and u.is_club_member and u.points_balance >= 8000)
    )
    and (
      v_q = ''
      or u.name ilike '%' || v_q_like || '%' escape '\'
      or coalesce(u.member_code, '') ilike '%' || v_q_like || '%' escape '\'
      or coalesce(u.last_address, '') ilike '%' || v_q_like || '%' escape '\'
      or u.phone_e164 ilike '%' || v_q_like || '%' escape '\'
      or (case when u.phone_e164 like '+213%' then '0' || substr(u.phone_e164, 5) else u.phone_e164 end) ilike '%' || v_q_like || '%' escape '\'
      or (
        length(v_q_digits) >= 2 and (
          regexp_replace(u.phone_e164, '\D+', '', 'g') like '%' || v_q_digits || '%'
          or regexp_replace(case when u.phone_e164 like '+213%' then '0' || substr(u.phone_e164, 5) else u.phone_e164 end, '\D+', '', 'g') like '%' || v_q_digits || '%'
        )
      )
    )
  ),
  paged as (
    select
      f.*,
      row_number() over (
        order by
          case when v_sort = 'spent' then f.total_spent_dzd end desc nulls last,
          case when v_sort = 'points' then f.points_balance end desc nulls last,
          case when v_sort = 'orders' then f.completed_orders_count end desc nulls last,
          case when v_sort = 'orders' then f.orders_count end desc nulls last,
          f.last_activity_at desc nulls last
      ) as sort_ord
    from filtered f
    order by sort_ord asc
    limit v_limit offset v_offset
  )
  select
    (
      select jsonb_build_object(
        'totalCustomers', count(*)::integer,
        'clubMembersCount', count(*) filter (where u.is_club_member)::integer,
        'rewardReadyCount', count(*) filter (where u.is_club_member and u.points_balance >= 8000)::integer,
        'totalOrdersRevenueDzd', coalesce(sum(u.total_spent_dzd), 0)::integer
      )
      from unified u
    ),
    (select count(*)::integer from filtered),
    (
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'phoneE164', p.phone_e164,
            'name', p.name,
            'branches', to_jsonb(p.branches),
            'primaryBranch', p.primary_branch,
            'lastAddress', p.last_address,
            'isClubMember', p.is_club_member,
            'memberId', p.member_id,
            'memberCode', p.member_code,
            'pointsBalance', p.points_balance,
            'lifetimePoints', p.lifetime_points,
            'visitsCount', p.visits_count,
            'hasGoogleWallet', p.has_google_wallet,
            'ordersCount', p.orders_count,
            'completedOrdersCount', p.completed_orders_count,
            'activeOrdersCount', p.active_orders_count,
            'rejectedOrdersCount', p.rejected_orders_count,
            'totalSpentDzd', p.total_spent_dzd,
            'lastOrderAt', p.last_order_at,
            'lastActivityAt', p.last_activity_at,
            'createdAt', p.created_at
          )
          order by p.sort_ord asc
        ),
        '[]'::jsonb
      )
      from paged p
    )
  into v_summary, v_total_matched, v_customers;

  return jsonb_build_object(
    'summary', v_summary,
    'totalMatched', coalesce(v_total_matched, 0),
    'customers', coalesce(v_customers, '[]'::jsonb)
  );
end;
$$;

revoke all on function public.mo_admin_list_customers(text, text, text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.mo_admin_list_customers(text, text, text, text, integer, integer) to service_role;
