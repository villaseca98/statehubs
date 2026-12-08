-- Virtual tours: what visitors do inside a property's public tour.
-- The tour itself lives in crm_records.data.statehubs_tour (plan, rooms, doors,
-- links). Events are written only by the crm-tour edge function (service role);
-- members of the agency read them to see attention, questions and bookings.

create table if not exists public.crm_tour_events (
  id bigint generated always as identity primary key,
  app_id uuid not null references public.crm_apps(id) on delete cascade,
  record_id uuid not null references public.crm_records(id) on delete cascade,
  kind text not null check (kind in ('view', 'room', 'time', 'question', 'qualified', 'booking')),
  session text not null check (session ~ '^[A-Za-z0-9_-]{8,64}$'),
  room text check (room is null or char_length(room) <= 40),
  text text check (text is null or char_length(text) <= 300),
  seconds integer check (seconds is null or seconds between 0 and 600),
  created_at timestamptz not null default now()
);
create index if not exists crm_tour_events_record_idx on public.crm_tour_events(record_id, created_at desc);
create index if not exists crm_tour_events_session_idx on public.crm_tour_events(record_id, session, created_at desc);

alter table public.crm_tour_events enable row level security;
revoke all on public.crm_tour_events from anon, authenticated;
grant select on public.crm_tour_events to authenticated;

drop policy if exists "crm_tour_events_select" on public.crm_tour_events;
create policy "crm_tour_events_select" on public.crm_tour_events for select to authenticated
using (public.crm_can_access_app(app_id));
-- No insert/update/delete policies: only the edge function writes, and history is kept.

-- Token lookups from the public tour and the owner portal.
create index if not exists crm_records_tour_token_idx on public.crm_records ((data->'statehubs_tour'->>'token'))
  where entity in ('inmueble', 'alojamiento') and data ? 'statehubs_tour';
create index if not exists crm_records_tour_owner_idx on public.crm_records ((data->'statehubs_tour'->>'ownerToken'))
  where entity in ('inmueble', 'alojamiento') and data ? 'statehubs_tour';
-- One conversation per tour visitor.
create index if not exists crm_records_tour_session_idx on public.crm_records (app_id, (data->>'tour_session'))
  where entity = 'conversacion' and data ? 'tour_session';
