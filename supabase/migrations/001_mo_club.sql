-- MO CLUB Loyalty Schema for MO PIZZA
-- Run in Supabase SQL Editor for project poqkpsiensdwdeihpbzv

create extension if not exists pgcrypto;

create table if not exists public.mo_club_members (
  id uuid primary key default gen_random_uuid(),
  member_code text not null unique,
  full_name text not null,
  phone_e164 text not null unique,
  preferred_branch text not null default 'oran',
  points_balance integer not null default 150 check (points_balance >= 0),
  lifetime_points integer not null default 150 check (lifetime_points >= 0),
  visits_count integer not null default 0 check (visits_count >= 0),
  google_wallet_object_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.mo_club_transactions (
  id bigint generated always as identity primary key,
  member_id uuid not null references public.mo_club_members(id) on delete cascade,
  tx_type text not null check (tx_type in ('welcome', 'earn', 'redeem', 'adjust')),
  points_delta integer not null,
  amount_dzd integer not null default 0,
  branch_id text not null,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists idx_mo_club_tx_member_created
  on public.mo_club_transactions (member_id, created_at desc);

alter table public.mo_club_members enable row level security;
alter table public.mo_club_transactions enable row level security;

-- Strict server-only access: no direct anon/authenticated client access.
revoke all on table public.mo_club_members from anon, authenticated;
revoke all on table public.mo_club_transactions from anon, authenticated;
grant all on table public.mo_club_members to service_role;
grant all on table public.mo_club_transactions to service_role;

create or replace function public.mo_club_apply_tx(
  p_member_id uuid,
  p_tx_type text,
  p_points_delta integer,
  p_amount_dzd integer default 0,
  p_branch_id text default 'oran',
  p_note text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_member public.mo_club_members%rowtype;
  v_tx public.mo_club_transactions%rowtype;
begin
  if p_tx_type not in ('welcome', 'earn', 'redeem', 'adjust') then
    raise exception 'INVALID_TX_TYPE';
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
    note
  )
  values (
    p_member_id,
    p_tx_type,
    p_points_delta,
    coalesce(p_amount_dzd, 0),
    coalesce(nullif(trim(p_branch_id), ''), v_member.preferred_branch, 'oran'),
    p_note
  )
  returning * into v_tx;

  return jsonb_build_object(
    'member', to_jsonb(v_member),
    'transaction', to_jsonb(v_tx)
  );
end;
$$;

revoke all on function public.mo_club_apply_tx(uuid, text, integer, integer, text, text) from public, anon, authenticated;
grant execute on function public.mo_club_apply_tx(uuid, text, integer, integer, text, text) to service_role;
