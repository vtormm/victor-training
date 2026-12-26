-- VÍCTOR MARTÍNEZ — ENTRENAMIENTO · Esquema Supabase
-- Reconstruido el 18-12-2026 desde el uso real en app.js (primera tanda).
--
-- ⚠ ANTES DE EJECUTARLO SOBRE LA BASE REAL:
--   · Este archivo es IDEMPOTENTE (create if not exists / add column if not
--     exists / create or replace): sirve para crear un proyecto nuevo entero
--     y para completar el existente sin borrar datos.
--   · Lo marcado [INFERIDO] se ha deducido del código de la app, no de la
--     base real: tipos, valores por defecto y políticas de las tablas y
--     columnas que faltaban en el repo. Verifícalo contra tu proyecto
--     (Table Editor / Database → Policies) antes de ejecutarlo en producción.
--   · Haz copia/exportación antes. Repite la prueba de seguridad del README
--     (dos clientes) después de ejecutarlo.
--   · La función nueva save_session es lo único que el cliente v45 necesita
--     de este archivo; sin ella, la app sigue guardando por el camino antiguo.

create extension if not exists pgcrypto;

-- ============ TABLAS ============
create table if not exists public.profiles(
  id uuid primary key references auth.users(id) on delete cascade,
  nombre text not null default '', apellidos text not null default '', email text not null,
  role text not null default 'CLIENT' check (role in ('TRAINER','CLIENT')),
  trainer_id uuid references public.profiles(id) on delete set null,
  theme text, silueta text check (silueta in ('chico','chica')),
  client_color text, client_emoji text,
  created_at timestamptz not null default now(),
  check (trainer_id is null or trainer_id <> id));
-- [INFERIDO] columnas añadidas por migraciones que no estaban en el repo:
alter table public.profiles add column if not exists theme text;
alter table public.profiles add column if not exists silueta text;
alter table public.profiles add column if not exists client_color text;
alter table public.profiles add column if not exists client_emoji text;
create index if not exists profiles_trainer_idx on public.profiles(trainer_id);

-- Todo usuario nuevo es CLIENT. El primer TRAINER se asigna a mano (ver README).
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.profiles(id,email,nombre,apellidos)
  values(new.id,new.email,left(coalesce(new.raw_user_meta_data->>'nombre',''),80),left(coalesce(new.raw_user_meta_data->>'apellidos',''),120));
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create table if not exists public.invitations(
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.profiles(id) on delete cascade,
  code text not null unique default encode(gen_random_bytes(12),'hex'),
  used_by uuid references public.profiles(id), used_at timestamptz,
  expires_at timestamptz not null default now() + interval '7 days',
  created_at timestamptz not null default now());

create table if not exists public.exercises(
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (length(trim(name))>0), category text, muscle_group text,
  description text, video_url text,
  created_at timestamptz not null default now(), unique(trainer_id,name));
alter table public.exercises add column if not exists category text; -- [INFERIDO]

create table if not exists public.workout_weeks(
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  week_number int not null check (week_number>0), week_start date not null,
  created_at timestamptz not null default now(), unique(client_id,week_number));
create index if not exists workout_weeks_client_idx on public.workout_weeks(client_id);

create table if not exists public.workout_days(
  id uuid primary key default gen_random_uuid(),
  week_id uuid not null references public.workout_weeks(id) on delete cascade,
  day_name text not null, title text not null default '', day_order int not null check (day_order>0));
create index if not exists workout_days_week_idx on public.workout_days(week_id);

create table if not exists public.workout_exercises(
  id uuid primary key default gen_random_uuid(),
  workout_day_id uuid not null references public.workout_days(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id) on delete restrict,
  exercise_order int not null check (exercise_order>0),
  sets int not null check (sets between 1 and 20),
  reps_min int not null check (reps_min between 1 and 100),
  reps_max int not null check (reps_max between 1 and 100),
  rir_min int not null check (rir_min between 0 and 10),
  rir_max int not null check (rir_max between 0 and 10),
  trainer_notes text,
  track_mode text not null default 'reps' check (track_mode in ('reps','time')),
  duration_target int check (duration_target between 1 and 3600),
  variant text,
  check (reps_max>=reps_min), check (rir_max>=rir_min));
alter table public.workout_exercises add column if not exists track_mode text not null default 'reps'; -- [INFERIDO]
alter table public.workout_exercises add column if not exists duration_target int; -- [INFERIDO]
alter table public.workout_exercises add column if not exists variant text; -- [INFERIDO]
create index if not exists workout_exercises_day_idx on public.workout_exercises(workout_day_id);
create index if not exists workout_exercises_exercise_idx on public.workout_exercises(exercise_id);

create table if not exists public.workout_sessions(
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  workout_day_id uuid not null references public.workout_days(id) on delete cascade,
  started_at timestamptz not null default now(), completed_at timestamptz,
  rpe int check (rpe between 1 and 10), observations text check (length(observations)<=2000),
  completed boolean not null default false,
  unique(client_id,workout_day_id),
  check (not completed or completed_at is not null));
create index if not exists workout_sessions_client_idx on public.workout_sessions(client_id,completed_at desc);

-- weight/reps son NULL en series por tiempo (duration_seconds); por eso no son NOT NULL.
create table if not exists public.set_logs(
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.workout_sessions(id) on delete cascade,
  workout_exercise_id uuid not null references public.workout_exercises(id) on delete cascade,
  set_number int not null check (set_number between 1 and 20),
  weight numeric(6,2) check (weight between 0 and 1000),
  reps int check (reps between 0 and 200),
  duration_seconds int check (duration_seconds between 1 and 3600),
  variant text,
  created_at timestamptz not null default now(),
  unique(session_id,workout_exercise_id,set_number));
alter table public.set_logs add column if not exists duration_seconds int; -- [INFERIDO]
alter table public.set_logs add column if not exists variant text; -- [INFERIDO]
alter table public.set_logs alter column weight drop not null; -- series por tiempo
alter table public.set_logs alter column reps drop not null;
create index if not exists set_logs_session_idx on public.set_logs(session_id);
create index if not exists set_logs_wex_idx on public.set_logs(workout_exercise_id);

-- [INFERIDO] Descansos marcados en Inicio (movilidad / caminar / estiramientos)
create table if not exists public.rest_checks(
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  check_date date not null, activity text not null,
  created_at timestamptz not null default now(),
  unique(client_id,check_date,activity));
create index if not exists rest_checks_client_idx on public.rest_checks(client_id,check_date);

-- [INFERIDO] Sesiones base del entrenador
create table if not exists public.session_templates(
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (length(trim(name))>0),
  created_at timestamptz not null default now(), unique(trainer_id,name));
create table if not exists public.template_exercises(
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.session_templates(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id) on delete restrict,
  exercise_order int not null check (exercise_order>0),
  sets int not null check (sets between 1 and 20),
  reps_min int not null check (reps_min between 1 and 100),
  reps_max int not null check (reps_max between 1 and 100),
  rir_min int not null check (rir_min between 0 and 10),
  rir_max int not null check (rir_max between 0 and 10),
  trainer_notes text,
  track_mode text not null default 'reps' check (track_mode in ('reps','time')),
  duration_target int check (duration_target between 1 and 3600),
  variant text,
  check (reps_max>=reps_min), check (rir_max>=rir_min));
create index if not exists template_exercises_template_idx on public.template_exercises(template_id);

-- ============ FUNCIONES AUXILIARES (security definer, sin recursión RLS) ============
create or replace function public.is_trainer() returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from profiles where id=auth.uid() and role='TRAINER') $$;
create or replace function public.is_trainer_of(c uuid) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from profiles where id=c and trainer_id=auth.uid()) and public.is_trainer() $$;
create or replace function public.my_trainer() returns uuid language sql stable security definer set search_path=public as $$
  select trainer_id from profiles where id=auth.uid() $$;
create or replace function public.client_of_week(w uuid) returns uuid language sql stable security definer set search_path=public as $$
  select client_id from workout_weeks where id=w $$;
create or replace function public.client_of_day(d uuid) returns uuid language sql stable security definer set search_path=public as $$
  select ww.client_id from workout_days wd join workout_weeks ww on ww.id=wd.week_id where wd.id=d $$;
create or replace function public.client_of_session(s uuid) returns uuid language sql stable security definer set search_path=public as $$
  select client_id from workout_sessions where id=s $$;
create or replace function public.client_of_wex(x uuid) returns uuid language sql stable security definer set search_path=public as $$
  select ww.client_id from workout_exercises we join workout_days wd on wd.id=we.workout_day_id join workout_weeks ww on ww.id=wd.week_id where we.id=x $$;
create or replace function public.trainer_of_template(t uuid) returns uuid language sql stable security definer set search_path=public as $$
  select trainer_id from session_templates where id=t $$;

-- ============ RLS ============
alter table public.profiles enable row level security;
alter table public.invitations enable row level security;
alter table public.exercises enable row level security;
alter table public.workout_weeks enable row level security;
alter table public.workout_days enable row level security;
alter table public.workout_exercises enable row level security;
alter table public.workout_sessions enable row level security;
alter table public.set_logs enable row level security;
alter table public.rest_checks enable row level security;
alter table public.session_templates enable row level security;
alter table public.template_exercises enable row level security;

-- profiles: leer el propio y los de mis clientes. Columnas editables limitadas
-- por grant (role y trainer_id bloqueados siempre).
drop policy if exists p_sel on public.profiles;
create policy p_sel on public.profiles for select to authenticated using (id=auth.uid() or trainer_id=auth.uid());
drop policy if exists p_upd on public.profiles;
create policy p_upd on public.profiles for update to authenticated using (id=auth.uid()) with check (id=auth.uid());
-- [INFERIDO] el entrenador etiqueta a sus clientes (client_color/client_emoji)
drop policy if exists p_upd_tr on public.profiles;
create policy p_upd_tr on public.profiles for update to authenticated
  using (trainer_id=auth.uid() and public.is_trainer())
  with check (trainer_id=auth.uid() and public.is_trainer());
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update(nombre,apellidos,theme,silueta,client_color,client_emoji) on public.profiles to authenticated;

-- invitations
drop policy if exists i_sel on public.invitations;
create policy i_sel on public.invitations for select to authenticated using (trainer_id=auth.uid());
drop policy if exists i_ins on public.invitations;
create policy i_ins on public.invitations for insert to authenticated with check (trainer_id=auth.uid() and public.is_trainer());
revoke insert, update, delete on public.invitations from anon, authenticated;
grant insert(trainer_id) on public.invitations to authenticated;

-- exercises
drop policy if exists e_tr on public.exercises;
create policy e_tr on public.exercises for all to authenticated using (trainer_id=auth.uid() and public.is_trainer()) with check (trainer_id=auth.uid() and public.is_trainer());
drop policy if exists e_cl on public.exercises;
create policy e_cl on public.exercises for select to authenticated using (trainer_id=public.my_trainer());

-- programación: entrenador todo; cliente solo lectura
drop policy if exists w_tr on public.workout_weeks;
create policy w_tr on public.workout_weeks for all to authenticated using (public.is_trainer_of(client_id)) with check (public.is_trainer_of(client_id));
drop policy if exists w_cl on public.workout_weeks;
create policy w_cl on public.workout_weeks for select to authenticated using (client_id=auth.uid());
drop policy if exists d_tr on public.workout_days;
create policy d_tr on public.workout_days for all to authenticated using (public.is_trainer_of(public.client_of_week(week_id))) with check (public.is_trainer_of(public.client_of_week(week_id)));
drop policy if exists d_cl on public.workout_days;
create policy d_cl on public.workout_days for select to authenticated using (public.client_of_week(week_id)=auth.uid());
drop policy if exists x_tr on public.workout_exercises;
create policy x_tr on public.workout_exercises for all to authenticated using (public.is_trainer_of(public.client_of_day(workout_day_id)))
  with check (public.is_trainer_of(public.client_of_day(workout_day_id)) and exists(select 1 from public.exercises e where e.id=exercise_id and e.trainer_id=auth.uid()));
drop policy if exists x_cl on public.workout_exercises;
create policy x_cl on public.workout_exercises for select to authenticated using (public.client_of_day(workout_day_id)=auth.uid());

-- registros: el cliente escribe los suyos; el entrenador solo lee
drop policy if exists s_cl_sel on public.workout_sessions;
create policy s_cl_sel on public.workout_sessions for select to authenticated using (client_id=auth.uid());
drop policy if exists s_cl_ins on public.workout_sessions;
create policy s_cl_ins on public.workout_sessions for insert to authenticated with check (client_id=auth.uid() and public.client_of_day(workout_day_id)=auth.uid());
drop policy if exists s_cl_upd on public.workout_sessions;
create policy s_cl_upd on public.workout_sessions for update to authenticated using (client_id=auth.uid()) with check (client_id=auth.uid() and public.client_of_day(workout_day_id)=auth.uid());
drop policy if exists s_tr on public.workout_sessions;
create policy s_tr on public.workout_sessions for select to authenticated using (public.is_trainer_of(client_id));
drop policy if exists l_cl on public.set_logs;
create policy l_cl on public.set_logs for all to authenticated using (public.client_of_session(session_id)=auth.uid())
  with check (public.client_of_session(session_id)=auth.uid() and public.client_of_wex(workout_exercise_id)=auth.uid());
drop policy if exists l_tr on public.set_logs;
create policy l_tr on public.set_logs for select to authenticated using (public.is_trainer_of(public.client_of_session(session_id)));

-- [INFERIDO] rest_checks: el cliente marca los suyos; el entrenador los lee
drop policy if exists rc_cl on public.rest_checks;
create policy rc_cl on public.rest_checks for all to authenticated using (client_id=auth.uid()) with check (client_id=auth.uid());
drop policy if exists rc_tr on public.rest_checks;
create policy rc_tr on public.rest_checks for select to authenticated using (public.is_trainer_of(client_id));

-- [INFERIDO] sesiones base: solo el entrenador dueño
drop policy if exists st_tr on public.session_templates;
create policy st_tr on public.session_templates for all to authenticated
  using (trainer_id=auth.uid() and public.is_trainer())
  with check (trainer_id=auth.uid() and public.is_trainer());
drop policy if exists te_tr on public.template_exercises;
create policy te_tr on public.template_exercises for all to authenticated
  using (public.trainer_of_template(template_id)=auth.uid() and public.is_trainer())
  with check (public.trainer_of_template(template_id)=auth.uid() and public.is_trainer()
    and exists(select 1 from public.exercises e where e.id=exercise_id and e.trainer_id=auth.uid()));

-- ============ RPC ============
-- Invitaciones: el cliente canjea un código y queda asignado (no puede elegir trainer_id)
create or replace function public.accept_invitation(p_code text) returns void language plpgsql security definer set search_path=public as $$
declare i invitations;
begin
  select * into i from invitations where code=p_code and used_at is null and expires_at>now() for update;
  if not found then raise exception 'Invitación no válida o caducada'; end if;
  update profiles set trainer_id=i.trainer_id where id=auth.uid() and role='CLIENT' and trainer_id is null;
  if not found then raise exception 'La cuenta ya tiene entrenador'; end if;
  update invitations set used_by=auth.uid(), used_at=now() where id=i.id;
end $$;

-- Copiar semana → nueva semana (incluye ejercicios por tiempo y variante)
create or replace function public.copy_week(p_week uuid) returns uuid language plpgsql security definer set search_path=public as $$
declare w workout_weeks; nw uuid; d record; nd uuid;
begin
  select * into w from workout_weeks where id=p_week;
  if not found or not public.is_trainer_of(w.client_id) then raise exception 'No permitido'; end if;
  insert into workout_weeks(client_id,week_number,week_start)
  values(w.client_id,(select max(week_number)+1 from workout_weeks where client_id=w.client_id),w.week_start+7) returning id into nw;
  for d in select * from workout_days where week_id=p_week order by day_order loop
    insert into workout_days(week_id,day_name,title,day_order) values(nw,d.day_name,d.title,d.day_order) returning id into nd;
    insert into workout_exercises(workout_day_id,exercise_id,exercise_order,sets,reps_min,reps_max,rir_min,rir_max,trainer_notes,track_mode,duration_target,variant)
      select nd,exercise_id,exercise_order,sets,reps_min,reps_max,rir_min,rir_max,trainer_notes,track_mode,duration_target,variant
      from workout_exercises where workout_day_id=d.id;
  end loop;
  return nw;
end $$;

-- [INFERIDO] Guardar un día como sesión base
create or replace function public.save_day_as_template(p_day uuid, p_name text) returns uuid language plpgsql security definer set search_path=public as $$
declare t uuid;
begin
  if not public.is_trainer_of(public.client_of_day(p_day)) then raise exception 'No permitido'; end if;
  insert into session_templates(trainer_id,name) values(auth.uid(),trim(p_name)) returning id into t;
  insert into template_exercises(template_id,exercise_id,exercise_order,sets,reps_min,reps_max,rir_min,rir_max,trainer_notes,track_mode,duration_target,variant)
    select t,exercise_id,exercise_order,sets,reps_min,reps_max,rir_min,rir_max,trainer_notes,track_mode,duration_target,variant
    from workout_exercises where workout_day_id=p_day;
  return t;
end $$;

-- [INFERIDO] Crear un día desde una sesión base (título = nombre de la base)
create or replace function public.add_day_from_template(p_week uuid, p_template uuid, p_day_name text) returns uuid language plpgsql security definer set search_path=public as $$
declare t session_templates; nd uuid;
begin
  select * into t from session_templates where id=p_template;
  if not found or t.trainer_id<>auth.uid() or not public.is_trainer_of(public.client_of_week(p_week)) then raise exception 'No permitido'; end if;
  insert into workout_days(week_id,day_name,title,day_order)
  values(p_week,p_day_name,t.name,(select coalesce(max(day_order),0)+1 from workout_days where week_id=p_week)) returning id into nd;
  insert into workout_exercises(workout_day_id,exercise_id,exercise_order,sets,reps_min,reps_max,rir_min,rir_max,trainer_notes,track_mode,duration_target,variant)
    select nd,exercise_id,exercise_order,sets,reps_min,reps_max,rir_min,rir_max,trainer_notes,track_mode,duration_target,variant
    from template_exercises where template_id=p_template;
  return nd;
end $$;

-- NUEVO v45 · Guardar sesión ATÓMICO: sesión + series + borrado de series
-- quitadas + completada, todo o nada. p_rows: [{workout_exercise_id,
-- set_number, weight?, reps?, duration_seconds?, variant?}]
create or replace function public.save_session(
  p_day uuid, p_rpe int, p_obs text, p_rows jsonb,
  p_started_at timestamptz default now(), p_completed_at timestamptz default now()
) returns uuid language plpgsql security definer set search_path=public as $$
declare sid uuid; r jsonb;
begin
  if auth.uid() is null or public.client_of_day(p_day) is distinct from auth.uid() then
    raise exception 'No permitido';
  end if;
  if p_rpe is not null and p_rpe not between 1 and 10 then raise exception 'RPE no válido'; end if;
  if p_rows is null or jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows)=0 then
    raise exception 'Sin series';
  end if;
  insert into workout_sessions(client_id,workout_day_id,started_at,completed_at,rpe,observations,completed)
  values(auth.uid(),p_day,coalesce(p_started_at,now()),coalesce(p_completed_at,now()),p_rpe,left(p_obs,2000),true)
  on conflict (client_id,workout_day_id) do update
    set completed_at=excluded.completed_at, rpe=excluded.rpe,
        observations=excluded.observations, completed=true
  returning id into sid;
  for r in select * from jsonb_array_elements(p_rows) loop
    if public.client_of_wex((r->>'workout_exercise_id')::uuid) is distinct from auth.uid() then
      raise exception 'Ejercicio no permitido';
    end if;
    insert into set_logs(session_id,workout_exercise_id,set_number,weight,reps,duration_seconds,variant)
    values(sid,(r->>'workout_exercise_id')::uuid,(r->>'set_number')::int,
           (r->>'weight')::numeric,(r->>'reps')::int,(r->>'duration_seconds')::int,r->>'variant')
    on conflict (session_id,workout_exercise_id,set_number) do update
      set weight=excluded.weight, reps=excluded.reps,
          duration_seconds=excluded.duration_seconds, variant=excluded.variant;
  end loop;
  delete from set_logs l where l.session_id=sid and not exists(
    select 1 from jsonb_array_elements(p_rows) x
    where (x->>'workout_exercise_id')::uuid=l.workout_exercise_id
      and (x->>'set_number')::int=l.set_number);
  return sid;
end $$;

-- Biblioteca inicial de ejercicios
create or replace function public.seed_default_exercises() returns void language plpgsql security definer set search_path=public as $$
begin
  if not public.is_trainer() then raise exception 'No permitido'; end if;
  insert into exercises(trainer_id,name,muscle_group)
  select auth.uid(),n,g from (values ('Sentadilla','Pierna'),('Sentadilla búlgara','Pierna'),('Peso muerto','Pierna'),('Peso muerto rumano','Pierna'),
   ('Prensa','Pierna'),('Zancadas','Pierna'),('Curl femoral','Pierna'),('Hip thrust','Glúteo'),('Press banca','Pecho'),('Press inclinado','Pecho'),
   ('Aperturas de pecho','Pecho'),('Jalón al pecho','Espalda'),('Remo bilateral','Espalda'),('Curl de bíceps','Brazo'),('Extensión de tríceps','Brazo'),
   ('Fondos','Brazo')) v(n,g) on conflict do nothing;
end $$;

revoke execute on function public.accept_invitation(text), public.copy_week(uuid),
  public.save_day_as_template(uuid,text), public.add_day_from_template(uuid,uuid,text),
  public.save_session(uuid,int,text,jsonb,timestamptz,timestamptz),
  public.seed_default_exercises() from public, anon;
grant execute on function public.accept_invitation(text), public.copy_week(uuid),
  public.save_day_as_template(uuid,text), public.add_day_from_template(uuid,uuid,text),
  public.save_session(uuid,int,text,jsonb,timestamptz,timestamptz),
  public.seed_default_exercises() to authenticated;

-- ============ CIRCUITO GUIADO HIIT / MOVILIDAD (v64, PENDIENTE de ejecutar) ============
-- La app publicada funciona SIN estas columnas: guarda la configuración en
-- marcadores compatibles ([[VM-CIRCUIT:{...}]] en workout_days.title y
-- [[VM-REST:segundos]] en trainer_notes). Al ejecutar este bloque, las
-- columnas tendrán prioridad en el código; migrar los marcadores a columnas
-- es trabajo posterior con copia previa. No ejecutar sin copia y prueba RLS.
alter table public.workout_days add column if not exists session_type text not null default 'gym' check (session_type in ('gym','circuit'));
alter table public.workout_days add column if not exists circuit_kind text check (circuit_kind in ('hiit','movilidad'));
alter table public.workout_days add column if not exists circuit_rounds int check (circuit_rounds between 1 and 12);
alter table public.workout_days add column if not exists circuit_round_rest int check (circuit_round_rest between 0 and 600);
alter table public.workout_exercises add column if not exists rest_seconds int check (rest_seconds between 0 and 600);
alter table public.template_exercises add column if not exists rest_seconds int check (rest_seconds between 0 and 600);

-- ============ v73 · SEGURIDAD/RGPD/TIPOS DE SERIE (PENDIENTE de ejecutar) ============
-- ⚠ NO ejecutado todavía. La app v73 funciona SIN este bloque con fallbacks:
-- contacto vacío/configurable, solicitud y borrado avisan de que faltan por
-- activar, y tipo de serie/sustitución viajan codificados en set_logs.variant.
-- Ejecutar solo con copia previa, verificando lo [INFERIDO] y repitiendo la
-- prueba RLS de dos clientes del README. Idempotente.
alter table public.profiles add column if not exists consent_at timestamptz;
alter table public.profiles add column if not exists contact_phone text
  check (contact_phone is null or contact_phone ~ '^[0-9+ ]{9,20}$');
revoke update on public.profiles from anon, authenticated;
grant update(nombre,apellidos,theme,silueta,client_color,client_emoji,consent_at,contact_phone)
  on public.profiles to authenticated;

alter table public.set_logs add column if not exists set_type text not null default 'normal'
  check (set_type in ('calentamiento','normal','fallo'));
alter table public.set_logs add column if not exists exercise_id uuid
  references public.exercises(id) on delete set null;
create index if not exists set_logs_exercise_idx on public.set_logs(exercise_id);

-- Solicitudes de acceso (registro sin invitación cerrado: solo solicitud)
create table if not exists public.access_requests(
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(trim(nombre)) between 1 and 80),
  email text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email)<=254),
  mensaje text check (length(mensaje)<=500),
  status text not null default 'pendiente' check (status in ('pendiente','aceptada','descartada')),
  created_at timestamptz not null default now());
create unique index if not exists access_requests_pending_email_idx
  on public.access_requests(lower(email)) where status='pendiente';
alter table public.access_requests enable row level security;
-- App de un solo entrenador: solo el entrenador lee/gestiona solicitudes.
-- Si algún día hay varios, añadir trainer_id y acotar estas políticas.
drop policy if exists ar_tr on public.access_requests;
create policy ar_tr on public.access_requests for select to authenticated using (public.is_trainer());
drop policy if exists ar_tr_upd on public.access_requests;
create policy ar_tr_upd on public.access_requests for update to authenticated
  using (public.is_trainer()) with check (public.is_trainer());
revoke insert, update, delete on public.access_requests from anon, authenticated;
grant update(status) on public.access_requests to authenticated;

create or replace function public.request_access(p_nombre text, p_email text, p_mensaje text default null)
returns void language plpgsql security definer set search_path=public as $$
begin
  if length(trim(coalesce(p_nombre,'')))<1 or length(trim(coalesce(p_email,'')))<3 then
    raise exception 'Datos incompletos';
  end if;
  insert into access_requests(nombre,email,mensaje)
  values(left(trim(p_nombre),80), left(lower(trim(p_email)),254), left(p_mensaje,500))
  on conflict do nothing;
end $$;

-- Contacto del entrenador sin teléfono en el repo: solo para sus clientes
create or replace function public.get_trainer_contact() returns jsonb
language sql stable security definer set search_path=public as $$
  select jsonb_build_object('phone', p.contact_phone, 'email', p.email)
  from profiles p
  where p.id = coalesce(public.my_trainer(), auth.uid()) and p.role='TRAINER'
$$;

-- Borrado RGPD de la propia cuenta (la app exige escribir BORRAR)
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null then raise exception 'No permitido'; end if;
  if exists(select 1 from profiles where trainer_id=auth.uid()) then
    raise exception 'Tienes clientes asignados: reasígnalos antes de borrar tu cuenta';
  end if;
  delete from invitations where used_by=auth.uid();
  delete from auth.users where id=auth.uid(); -- cascada: perfil y registros
end $$;

-- Consentimiento recogido en el registro (metadata de Auth)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  insert into public.profiles(id,email,nombre,apellidos,consent_at)
  values(new.id,new.email,left(coalesce(new.raw_user_meta_data->>'nombre',''),80),
         left(coalesce(new.raw_user_meta_data->>'apellidos',''),120),
         nullif(new.raw_user_meta_data->>'consent_at','')::timestamptz);
  return new;
end $$;

-- save_session v73: persiste set_type y ejercicio sustituido (exercise_id),
-- validando que la sustitución es un ejercicio de su entrenador.
create or replace function public.save_session(
  p_day uuid, p_rpe int, p_obs text, p_rows jsonb,
  p_started_at timestamptz default now(), p_completed_at timestamptz default now()
) returns uuid language plpgsql security definer set search_path=public as $$
declare sid uuid; r jsonb; sub uuid;
begin
  if auth.uid() is null or public.client_of_day(p_day) is distinct from auth.uid() then
    raise exception 'No permitido';
  end if;
  if p_rpe is not null and p_rpe not between 1 and 10 then raise exception 'RPE no válido'; end if;
  if p_rows is null or jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows)=0 then
    raise exception 'Sin series';
  end if;
  insert into workout_sessions(client_id,workout_day_id,started_at,completed_at,rpe,observations,completed)
  values(auth.uid(),p_day,coalesce(p_started_at,now()),coalesce(p_completed_at,now()),p_rpe,left(p_obs,2000),true)
  on conflict (client_id,workout_day_id) do update
    set completed_at=excluded.completed_at, rpe=excluded.rpe,
        observations=excluded.observations, completed=true
  returning id into sid;
  for r in select * from jsonb_array_elements(p_rows) loop
    if public.client_of_wex((r->>'workout_exercise_id')::uuid) is distinct from auth.uid() then
      raise exception 'Ejercicio no permitido';
    end if;
    sub := nullif(r->>'exercise_id','')::uuid;
    if sub is not null and not exists(
      select 1 from exercises e where e.id=sub and e.trainer_id=public.my_trainer()) then
      raise exception 'Sustitución no permitida';
    end if;
    insert into set_logs(session_id,workout_exercise_id,set_number,weight,reps,duration_seconds,variant,set_type,exercise_id)
    values(sid,(r->>'workout_exercise_id')::uuid,(r->>'set_number')::int,
           (r->>'weight')::numeric,(r->>'reps')::int,(r->>'duration_seconds')::int,r->>'variant',
           coalesce(nullif(r->>'set_type',''),'normal'), sub)
    on conflict (session_id,workout_exercise_id,set_number) do update
      set weight=excluded.weight, reps=excluded.reps,
          duration_seconds=excluded.duration_seconds, variant=excluded.variant,
          set_type=excluded.set_type, exercise_id=excluded.exercise_id;
  end loop;
  delete from set_logs l where l.session_id=sid and not exists(
    select 1 from jsonb_array_elements(p_rows) x
    where (x->>'workout_exercise_id')::uuid=l.workout_exercise_id
      and (x->>'set_number')::int=l.set_number);
  return sid;
end $$;

revoke execute on function public.request_access(text,text,text),
  public.get_trainer_contact(), public.delete_my_account() from public;
grant execute on function public.request_access(text,text,text) to anon, authenticated;
grant execute on function public.get_trainer_contact(), public.delete_my_account() to authenticated;
revoke execute on function public.get_trainer_contact(), public.delete_my_account() from anon;

-- ============ v74 · CHECK-IN, COMENTARIOS, RECORDATORIO, ONBOARDING (PENDIENTE) ============
-- ⚠ NO ejecutado todavía. La app v74 funciona SIN este bloque con fallbacks
-- compatibles: copiar semana/mesociclo usa las tablas actuales (carga objetivo
-- en marcador [[VM-LOAD:kg]] de trainer_notes), el check-in viaja en
-- rest_checks (actividad vmcheck:...) si weekly_checkins no existe, los
-- comentarios viajan en observations ([[VM-CMT|...]]) y respuestas en
-- trainer_notes/title ([[VM-REPLY|...]]) si session_comments no existe, y
-- recordatorio/onboarding viven en el móvil. Ejecutar solo con copia previa,
-- verificando lo [INFERIDO] y repitiendo la prueba RLS de dos clientes.
-- Idempotente. Tras ejecutarlo, migrar marcadores a tablas es trabajo
-- posterior; la app ya lee/escribe las tablas nuevas con prioridad.
alter table public.profiles add column if not exists onboarded_at timestamptz;
alter table public.profiles add column if not exists reminder_days int
  check (reminder_days is null or reminder_days between 0 and 14);
grant update(onboarded_at, reminder_days) on public.profiles to authenticated;
alter table public.workout_exercises add column if not exists target_weight numeric(6,2)
  check (target_weight is null or target_weight between 0 and 1000);
alter table public.template_exercises add column if not exists target_weight numeric(6,2)
  check (target_weight is null or target_weight between 0 and 1000);

-- Check-in semanal del cliente (una fila por semana, editable)
create table if not exists public.weekly_checkins(
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  week_start date not null,
  sleep_score int not null check (sleep_score between 1 and 5),
  energy_score int not null check (energy_score between 1 and 5),
  discomfort text check (length(discomfort) <= 60),
  note text check (length(note) <= 300),
  weight_kg numeric(5,1) check (weight_kg is null or weight_kg between 30 and 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(client_id, week_start));
create index if not exists weekly_checkins_client_idx on public.weekly_checkins(client_id, week_start desc);
alter table public.weekly_checkins enable row level security;
drop policy if exists ck_cl on public.weekly_checkins;
create policy ck_cl on public.weekly_checkins for all to authenticated
  using (client_id = auth.uid()) with check (client_id = auth.uid());
drop policy if exists ck_tr on public.weekly_checkins;
create policy ck_tr on public.weekly_checkins for select to authenticated
  using (public.is_trainer_of(client_id));

-- Comentarios anclados a sesión o ejercicio; respuesta del entrenador ahí mismo
create table if not exists public.session_comments(
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.workout_sessions(id) on delete cascade,
  client_id uuid not null references public.profiles(id) on delete cascade,
  workout_exercise_id uuid references public.workout_exercises(id) on delete set null,
  author_id uuid not null references public.profiles(id) on delete cascade,
  author_role text not null check (author_role in ('CLIENT','TRAINER')),
  body text not null check (length(trim(body)) between 1 and 500),
  created_at timestamptz not null default now());
create index if not exists session_comments_session_idx on public.session_comments(session_id, created_at);
alter table public.session_comments enable row level security;
drop policy if exists sc_sel on public.session_comments;
create policy sc_sel on public.session_comments for select to authenticated
  using (client_id = auth.uid() or public.is_trainer_of(client_id));
drop policy if exists sc_ins_cl on public.session_comments;
create policy sc_ins_cl on public.session_comments for insert to authenticated
  with check (author_id = auth.uid() and author_role = 'CLIENT'
    and client_id = auth.uid() and public.client_of_session(session_id) = auth.uid());
drop policy if exists sc_ins_tr on public.session_comments;
create policy sc_ins_tr on public.session_comments for insert to authenticated
  with check (author_id = auth.uid() and author_role = 'TRAINER'
    and public.is_trainer_of(client_id)
    and public.client_of_session(session_id) = client_id);


-- ============ v79 · PAGOS SOLO ENTRENADOR (PENDIENTE) ============
-- ⚠ NO ejecutado todavía. La app v79 funciona SIN este bloque guardando
-- pagos solo en el móvil del entrenador y avisándolo en pantalla.
-- Cliente sin lectura: RLS solo entrenador dueño. Ejecutar con copia
-- previa y prueba RLS antes de usarlo con datos reales.
create table if not exists public.trainer_payments(
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.profiles(id) on delete cascade,
  client_id uuid not null references public.profiles(id) on delete cascade,
  month date not null,
  expected_cents int not null default 0 check (expected_cents between 0 and 10000000),
  paid_cents int not null default 0 check (paid_cents between 0 and 10000000),
  due_date date,
  paid_at date,
  method text check (method is null or length(method) <= 40),
  note text check (note is null or length(note) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(trainer_id, client_id, month));
create index if not exists trainer_payments_trainer_month_idx
  on public.trainer_payments(trainer_id, month desc);
alter table public.trainer_payments enable row level security;
drop policy if exists tp_tr on public.trainer_payments;
create policy tp_tr on public.trainer_payments for all to authenticated
  using (trainer_id = auth.uid() and public.is_trainer())
  with check (trainer_id = auth.uid() and public.is_trainer()
    and public.is_trainer_of(client_id));
revoke all on public.trainer_payments from anon;
grant select, insert, update, delete on public.trainer_payments to authenticated;


-- ============ v80 · FICHA DEL CLIENTE, SOLO ENTRENADOR (PENDIENTE) ============
-- ⚠ NO ejecutado todavía. La app v80 funciona SIN este bloque: la ficha
-- manual y las notas privadas se guardan solo en el móvil del entrenador,
-- y los datos opcionales del cliente quedan en su móvil, avisándolo.
-- Privacidad: el cliente solo lee/edita su propio perfil; su entrenador
-- lee los perfiles de sus clientes (política p_sel existente). La tabla
-- trainer_client_profiles, con notas privadas y pago enlazado en la UI,
-- solo la lee/escribe el entrenador dueño: ningún cliente la ve.
alter table public.profiles add column if not exists training_goal text
  check (training_goal is null or length(training_goal) <= 160);
alter table public.profiles add column if not exists training_days_per_week int
  check (training_days_per_week is null or training_days_per_week between 1 and 7);
alter table public.profiles add column if not exists training_place text
  check (training_place is null or length(training_place) <= 120);
alter table public.profiles add column if not exists equipment text
  check (equipment is null or length(equipment) <= 240);
alter table public.profiles add column if not exists limitations text
  check (limitations is null or length(limitations) <= 500);
grant update(training_goal, training_days_per_week, training_place, equipment, limitations)
  on public.profiles to authenticated;

create table if not exists public.trainer_client_profiles(
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.profiles(id) on delete cascade,
  client_id uuid not null references public.profiles(id) on delete cascade,
  phone_manual text check (phone_manual is null or phone_manual ~ '^[0-9+ ]{9,20}$'),
  goal text check (goal is null or length(goal) <= 160),
  start_date date,
  days_per_week int check (days_per_week is null or days_per_week between 1 and 7),
  training_place text check (training_place is null or length(training_place) <= 120),
  equipment text check (equipment is null or length(equipment) <= 240),
  limitations text check (limitations is null or length(limitations) <= 500),
  private_notes text check (private_notes is null or length(private_notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(trainer_id, client_id));
create index if not exists trainer_client_profiles_trainer_idx
  on public.trainer_client_profiles(trainer_id);
alter table public.trainer_client_profiles enable row level security;
drop policy if exists tcp_tr on public.trainer_client_profiles;
create policy tcp_tr on public.trainer_client_profiles for all to authenticated
  using (trainer_id = auth.uid() and public.is_trainer())
  with check (trainer_id = auth.uid() and public.is_trainer()
    and public.is_trainer_of(client_id));
revoke all on public.trainer_client_profiles from anon;
grant select, insert, update, delete on public.trainer_client_profiles to authenticated;

-- ============ v113 · MOVER SESIÓN DENTRO DE LA SEMANA (PENDIENTE de ejecutar) ============
-- El cliente no puede actualizar workout_days por RLS (solo lectura), así que
-- el cambio de día va por esta RPC: valida dueño/entrenador, no mueve sesiones
-- completadas y, si el día destino tiene otra pendiente, las intercambia en la
-- misma transacción. Solo cambia day_name/day_order: id, ejercicios, sesión y
-- series quedan intactos. Sin ejecutar, el entrenador sigue pudiendo mover
-- por actualización directa (fallback en app.js) y el cliente ve un aviso claro.
create or replace function public.move_day_in_week(p_day uuid, p_target text)
returns text language plpgsql security definer set search_path=public as $$
declare
  d record; occ record; owner uuid; to_idx int;
  names text[] := array['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];
  norm text := lower(translate(trim(p_target),'áéíóúÁÉÍÓÚ','aeiouAEIOU'));
begin
  to_idx := array_position(names, p_target);
  if to_idx is null then raise exception 'Día no válido'; end if;
  select wd.id, wd.week_id, wd.day_name, wd.day_order, ww.client_id
    into d
    from workout_days wd join workout_weeks ww on ww.id = wd.week_id
   where wd.id = p_day
   for update of wd;
  if not found then raise exception 'Sesión no encontrada'; end if;
  owner := d.client_id;
  if auth.uid() is distinct from owner and not public.is_trainer_of(owner) then
    raise exception 'No permitido';
  end if;
  if exists (select 1 from workout_sessions s
              where s.workout_day_id = p_day and s.completed) then
    raise exception 'La sesión ya está completada y no se puede mover';
  end if;
  if lower(translate(trim(d.day_name),'áéíóúÁÉÍÓÚ','aeiouAEIOU')) = norm then
    return 'same';
  end if;
  if exists (select 1 from workout_days wd
               join workout_sessions s on s.workout_day_id = wd.id and s.completed
              where wd.week_id = d.week_id and wd.id <> p_day
                and lower(translate(trim(wd.day_name),'áéíóúÁÉÍÓÚ','aeiouAEIOU')) = norm) then
    raise exception 'Ese día ya tiene una sesión completada';
  end if;
  select wd.id, wd.day_name, wd.day_order into occ
    from workout_days wd
   where wd.week_id = d.week_id and wd.id <> p_day
     and lower(translate(trim(wd.day_name),'áéíóúÁÉÍÓÚ','aeiouAEIOU')) = norm
   order by wd.day_order
   limit 1
   for update;
  if found then
    if exists (select 1 from workout_sessions s
                where s.workout_day_id = occ.id and s.completed) then
      raise exception 'Ese día ya tiene una sesión completada';
    end if;
    update workout_days set day_name = d.day_name, day_order = d.day_order where id = occ.id;
    update workout_days set day_name = p_target, day_order = to_idx where id = p_day;
    return 'swapped';
  end if;
  update workout_days set day_name = p_target, day_order = to_idx where id = p_day;
  return 'moved';
end $$;
revoke execute on function public.move_day_in_week(uuid,text) from public, anon;
grant execute on function public.move_day_in_week(uuid,text) to authenticated;

-- ============ v113 facilitadora · RPE OPCIONAL (PENDIENTE de ejecutar) ============
-- Cierre sin examen: una sesión completada puede no llevar RPE (null).
-- Sin ejecutar esto, finalizar sin marcar RPE fallará en el servidor
-- (la RPC actual lo exige y la tabla lo impone con un check).
-- Aditivo y seguro: no borra datos; solo relaja la exigencia.
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.workout_sessions'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%rpe is not null%'
  loop
    execute format('alter table public.workout_sessions drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.workout_sessions
  drop constraint if exists workout_sessions_completed_at_check;
alter table public.workout_sessions
  add constraint workout_sessions_completed_at_check
  check (not completed or completed_at is not null);

create or replace function public.save_session(
  p_day uuid, p_rpe int, p_obs text, p_rows jsonb,
  p_started_at timestamptz default now(), p_completed_at timestamptz default now()
) returns uuid language plpgsql security definer set search_path=public as $$
declare sid uuid; r jsonb; sub uuid;
begin
  if auth.uid() is null or public.client_of_day(p_day) is distinct from auth.uid() then
    raise exception 'No permitido';
  end if;
  if p_rpe is not null and p_rpe not between 1 and 10 then raise exception 'RPE no válido'; end if;
  if p_rows is null or jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows)=0 then
    raise exception 'Sin series';
  end if;
  insert into workout_sessions(client_id,workout_day_id,started_at,completed_at,rpe,observations,completed)
  values(auth.uid(),p_day,coalesce(p_started_at,now()),coalesce(p_completed_at,now()),p_rpe,left(p_obs,2000),true)
  on conflict (client_id,workout_day_id) do update
    set completed_at=excluded.completed_at, rpe=excluded.rpe,
        observations=excluded.observations, completed=true
  returning id into sid;
  for r in select * from jsonb_array_elements(p_rows) loop
    if public.client_of_wex((r->>'workout_exercise_id')::uuid) is distinct from auth.uid() then
      raise exception 'Ejercicio no permitido';
    end if;
    sub := nullif(r->>'exercise_id','')::uuid;
    if sub is not null and not exists(
      select 1 from exercises e where e.id=sub and e.trainer_id=public.my_trainer()) then
      raise exception 'Sustitución no permitida';
    end if;
    insert into set_logs(session_id,workout_exercise_id,set_number,weight,reps,duration_seconds,variant,set_type,exercise_id)
    values(sid,(r->>'workout_exercise_id')::uuid,(r->>'set_number')::int,
           (r->>'weight')::numeric,(r->>'reps')::int,(r->>'duration_seconds')::int,r->>'variant',
           coalesce(nullif(r->>'set_type',''),'normal'), sub)
    on conflict (session_id,workout_exercise_id,set_number) do update
      set weight=excluded.weight, reps=excluded.reps,
          duration_seconds=excluded.duration_seconds, variant=excluded.variant,
          set_type=excluded.set_type, exercise_id=excluded.exercise_id;
  end loop;
  delete from set_logs l where l.session_id=sid and not exists(
    select 1 from jsonb_array_elements(p_rows) x
    where (x->>'workout_exercise_id')::uuid=l.workout_exercise_id
      and (x->>'set_number')::int=l.set_number);
  return sid;
end $$;
