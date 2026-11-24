alter table public.students
  add column if not exists portal_pin_hash text;

create table if not exists public.parent_portal_login_attempts (
  identity_hash text primary key,
  attempt_count integer not null default 0,
  window_expires_at timestamptz not null
);

alter table public.parent_portal_login_attempts enable row level security;
revoke all on public.parent_portal_login_attempts from public, anon, authenticated;

create table if not exists public.parent_portal_sessions (
  token_hash text primary key,
  student_id uuid not null references public.students(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

alter table public.parent_portal_sessions enable row level security;
revoke all on public.parent_portal_sessions from public, anon, authenticated;

create or replace function public.parent_portal_consume_login_attempt(
  p_identity_hash text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempt_count integer;
begin
  if p_identity_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'Identificador de acceso no válido.'
      using errcode = '22023';
  end if;

  insert into public.parent_portal_login_attempts (
    identity_hash,
    attempt_count,
    window_expires_at
  )
  values (
    p_identity_hash,
    1,
    now() + interval '15 minutes'
  )
  on conflict (identity_hash) do update
  set
    attempt_count = case
      when parent_portal_login_attempts.window_expires_at <= now() then 1
      else parent_portal_login_attempts.attempt_count + 1
    end,
    window_expires_at = case
      when parent_portal_login_attempts.window_expires_at <= now()
        then now() + interval '15 minutes'
      else parent_portal_login_attempts.window_expires_at
    end
  returning attempt_count into v_attempt_count;

  return v_attempt_count <= 5;
end;
$$;

revoke all on function public.parent_portal_consume_login_attempt(text)
  from public, authenticated;
grant execute on function public.parent_portal_consume_login_attempt(text)
  to anon, authenticated;
