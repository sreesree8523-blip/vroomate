-- Vroomate friends-test database, part 1: tables
create table if not exists public.pins (
  id serial primary key,
  corridor text not null default 'hafeezpet-mindspace',
  seq int not null,
  name text not null,
  lat double precision not null,
  lng double precision not null,
  km_from_start numeric not null,
  unique (corridor, seq)
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  upi_id text,
  vehicle_type text check (vehicle_type in ('car','bike')),
  vehicle_desc text,
  spare_helmet boolean not null default false,
  trusted_contact_phone text,
  created_at timestamptz not null default now()
);

create table if not exists public.broadcasts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('host','rider')),
  modes text[] not null default array['car','bike'],
  vehicle_type text check (vehicle_type in ('car','bike')),
  from_seq int not null,
  to_seq int not null,
  seats int not null default 1 check (seats between 1 and 3),
  window_start timestamptz not null default now(),
  window_end timestamptz not null default now() + interval '15 minutes',
  status text not null default 'live' check (status in ('live','closed','cancelled')),
  created_at timestamptz not null default now(),
  check (from_seq <> to_seq)
);

create table if not exists public.ride_requests (
  id uuid primary key default gen_random_uuid(),
  host_broadcast_id uuid not null references public.broadcasts(id) on delete cascade,
  host_id uuid not null references public.profiles(id) on delete cascade,
  rider_id uuid not null references public.profiles(id) on delete cascade,
  from_seq int not null,
  to_seq int not null,
  status text not null default 'pending' check (status in ('pending','accepted','declined','cancelled')),
  created_at timestamptz not null default now(),
  unique (host_broadcast_id, rider_id)
);

create table if not exists public.trips (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique references public.ride_requests(id) on delete cascade,
  host_id uuid not null references public.profiles(id) on delete cascade,
  rider_id uuid not null references public.profiles(id) on delete cascade,
  vehicle_type text not null,
  status text not null default 'ongoing' check (status in ('ongoing','completed','cancelled')),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  trip_cost numeric,
  rider_share numeric,
  rider_paid boolean not null default false,
  host_received boolean not null default false,
  sos_at timestamptz
);

create table if not exists public.messages (
  id bigserial primary key,
  request_id uuid not null references public.ride_requests(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (length(body) between 1 and 500),
  created_at timestamptz not null default now()
);

create table if not exists public.locations (
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  lat double precision not null,
  lng double precision not null,
  updated_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);

create table if not exists public.ratings (
  id bigserial primary key,
  trip_id uuid not null references public.trips(id) on delete cascade,
  rater_id uuid not null references public.profiles(id) on delete cascade,
  ratee_id uuid not null references public.profiles(id) on delete cascade,
  stars int check (stars between 1 and 5),
  tags text[] not null default '{}',
  report_text text,
  created_at timestamptz not null default now(),
  unique (trip_id, rater_id)
);

create table if not exists public.buddies (
  user_id uuid not null references public.profiles(id) on delete cascade,
  buddy_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, buddy_id)
);

create table if not exists public.settings (
  key text primary key,
  value numeric not null
);
