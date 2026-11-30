-- Visa Sach community database.
-- Stores ONLY anonymous fraud signals: business names, agent names, agent phone numbers,
-- email domains, scores. Never document images, applicant names, passport or CNIC data.
-- Run this once in Supabase → SQL Editor.

create table if not exists checks (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  risk_score int not null check (risk_score between 0 and 100),
  verdict text not null check (verdict in ('LOW_RISK','CAUTION','HIGH_RISK')),
  country text,
  job_title text,
  flag_ids text[] not null default '{}'
);

create table if not exists entities (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('company','agent','phone','email_domain')),
  value_normalized text not null,
  display_value text not null,
  check_count int not null default 0,
  high_risk_count int not null default 0,
  last_seen timestamptz not null default now(),
  unique (kind, value_normalized)
);

create table if not exists check_entities (
  check_id uuid not null references checks(id) on delete cascade,
  entity_id uuid not null references entities(id) on delete cascade,
  primary key (check_id, entity_id)
);

-- Atomic counter update used by /api/save.
create or replace function bump_entity(p_kind text, p_norm text, p_display text, p_high boolean)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare v_id uuid;
begin
  insert into entities (kind, value_normalized, display_value, check_count, high_risk_count)
  values (p_kind, p_norm, p_display, 1, case when p_high then 1 else 0 end)
  on conflict (kind, value_normalized) do update
    set check_count = entities.check_count + 1,
        high_risk_count = entities.high_risk_count + case when p_high then 1 else 0 end,
        last_seen = now()
  returning id into v_id;
  return v_id;
end $$;

-- Lock everything down: no public access. Only the server (service role key) can read/write.
alter table checks enable row level security;
alter table entities enable row level security;
alter table check_entities enable row level security;
revoke all on function bump_entity(text, text, text, boolean) from public, anon, authenticated;

-- Newer Supabase projects don't auto-grant API roles on new tables: give the server role access.
grant select, insert, update on checks, entities, check_entities to service_role;
grant execute on function bump_entity(text, text, text, boolean) to service_role;
