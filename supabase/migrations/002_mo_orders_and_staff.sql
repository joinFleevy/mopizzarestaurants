-- MO PIZZA Online Dispatch, Call Queue & 6-User Staff Auth Schema
-- Run in Supabase SQL Editor for project poqkpsiensdwdeihpbzv (after 001_mo_club.sql)

create sequence if not exists public.mo_orders_code_seq start with 1001 increment by 1;

create table if not exists public.mo_staff_users (
  id uuid primary key default gen_random_uuid(),
  username text not null unique,
  display_name text not null,
  role text not null check (role in ('super_admin', 'branch')),
  branch_id text check (
    (role = 'super_admin' and branch_id is null) or
    (role = 'branch' and branch_id in ('oran', 'kouba', 'sidiyahia', 'batna', 'mostaganem'))
  ),
  password_hash text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.mo_orders (
  id uuid primary key default gen_random_uuid(),
  order_code text not null unique default ('MO-' || nextval('public.mo_orders_code_seq')),
  branch_id text not null check (branch_id in ('oran', 'kouba', 'sidiyahia', 'batna', 'mostaganem')),
  customer_name text not null,
  customer_phone_e164 text not null,
  customer_address text not null,
  customer_note text,
  items jsonb not null,
  total_dzd integer not null check (total_dzd > 0),
  status text not null default 'pending' check (status in ('pending', 'calling', 'accepted', 'completed', 'rejected')),
  club_opt_in boolean not null default true,
  club_member_id uuid references public.mo_club_members(id) on delete set null,
  points_awarded integer not null default 0 check (points_awarded >= 0),
  client_ip text,
  status_token text not null,
  calling_started_at timestamptz,
  accepted_at timestamptz,
  completed_at timestamptz,
  rejected_at timestamptz,
  handled_by uuid references public.mo_staff_users(id) on delete set null,
  handled_by_name text,
  rejection_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_mo_orders_branch_status_created
  on public.mo_orders (branch_id, status, created_at desc);

create index if not exists idx_mo_orders_status_created
  on public.mo_orders (status, created_at desc);

create index if not exists idx_mo_orders_phone_created
  on public.mo_orders (customer_phone_e164, created_at desc);

create index if not exists idx_mo_orders_ip_created
  on public.mo_orders (client_ip, created_at desc);

create index if not exists idx_mo_orders_club_member
  on public.mo_orders (club_member_id)
  where club_member_id is not null;

alter table public.mo_staff_users enable row level security;
alter table public.mo_orders enable row level security;

-- Strict server-only access via secret key
revoke all on table public.mo_staff_users from public, anon, authenticated;
revoke all on table public.mo_orders from public, anon, authenticated;
grant all on table public.mo_staff_users to service_role;
grant all on table public.mo_orders to service_role;
grant usage, select on sequence public.mo_orders_code_seq to service_role;

-- Seed the 6 MO PIZZA staff accounts (1 Super-Admin + 5 Branch Accounts)
-- Passwords can be rotated anytime from /admin -> Équipe (super_admin)
insert into public.mo_staff_users (username, display_name, role, branch_id, password_hash)
values
  ('admin', 'Super-Admin HQ', 'super_admin', null, 'scrypt$c7b01418e0748e372efe3ada2ed80ce4$75792eeeaf9417a350a32bd76a79fb60c7f7f4d9fda2342f560d2f4b26f3049a'),
  ('oran', 'Oran (Akid Lotfi)', 'branch', 'oran', 'scrypt$68cad1cbb8dbc64c5acb09bf75d1f7a4$486934bf611ae97a4f302614f47674642fb057e98a2f54d419e876460c4f024d'),
  ('kouba', 'Alger (Kouba)', 'branch', 'kouba', 'scrypt$1200c81420ab1459a1a94f67823ef203$add226277b0363fde025a8d3064d7fc49b1a9d72bc88575cb6f4c6743ca8df39'),
  ('sidiyahia', 'Alger (Sidi Yahia)', 'branch', 'sidiyahia', 'scrypt$b39ce3a6e47669ee5db9d959312bfeeb$9fac07a6d5c7814937e9aac7a6774e5eb827cd4eb61edf099b734bd6f22b208b'),
  ('batna', 'Batna (Centre)', 'branch', 'batna', 'scrypt$b1a5184fe755e8e6cffd1268b234b349$49cce6c1a7b93eff6bbce94270e193ae47dc774d3098a424d452f9695597e744'),
  ('mostaganem', 'Mostaganem (Salamandre)', 'branch', 'mostaganem', 'scrypt$4b9fb07ebb27a15ba83c11c960c8084b$f5c7d6d0eb4201b51c52d2440336bcf9a778e0f1d15db2c38772b835c52a9932')
on conflict (username) do nothing;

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

  -- Enforce strict order lifecycle transitions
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

  if p_next_status = 'completed' and v_order.points_awarded = 0 then
    if v_target_member_id is null then
      select id
        into v_target_member_id
        from public.mo_club_members
       where phone_e164 = v_order.customer_phone_e164
       limit 1;
    end if;

    if v_target_member_id is not null then
      v_club_result := public.mo_club_apply_tx(
        v_target_member_id,
        'earn',
        v_order.total_dzd,
        v_order.total_dzd,
        v_order.branch_id,
        'Commande livrée ' || v_order.order_code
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
    'club', v_club_result
  );
end;
$$;

revoke all on function public.mo_order_transition(uuid, text, uuid, text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.mo_order_transition(uuid, text, uuid, text, text, text, uuid) to service_role;
