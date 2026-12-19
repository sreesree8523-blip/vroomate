-- Vroomate friends-test database, part 2: seed data and logic
insert into public.pins (seq, name, lat, lng, km_from_start) values
  (1, 'Hafeezpet', 17.4812, 78.3558, 0),
  (2, 'Kondapur', 17.4695, 78.3633, 1.8),
  (3, 'Kothaguda', 17.4637, 78.3713, 2.9),
  (4, 'Cyber Towers', 17.4504, 78.3810, 4.8),
  (5, 'Mindspace', 17.4410, 78.3822, 6.0)
on conflict (corridor, seq) do nothing;

insert into public.settings (key, value) values
  ('car_cost_per_km', 9),
  ('rider_cap_share', 0.25),
  ('all_riders_cap_share', 0.50),
  ('weekly_trip_cap', 14)
on conflict (key) do nothing;

-- Create a profile row automatically when someone signs up
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Live hosts who can carry this rider: same direction, cover the rider's stretch, window open, seats left
create or replace function public.find_hosts(p_from int, p_to int, p_modes text[])
returns table (
  broadcast_id uuid, host_id uuid, full_name text, vehicle_type text, vehicle_desc text,
  spare_helmet boolean, from_seq int, to_seq int, seats_left int, window_end timestamptz
)
language sql stable security definer set search_path = public as $$
  select b.id, b.user_id, p.full_name, b.vehicle_type, p.vehicle_desc, p.spare_helmet,
         b.from_seq, b.to_seq,
         b.seats - (select count(*) from ride_requests r where r.host_broadcast_id = b.id and r.status = 'accepted')::int,
         b.window_end
  from broadcasts b join profiles p on p.id = b.user_id
  where b.role = 'host' and b.status = 'live' and b.window_end > now()
    and b.user_id <> auth.uid()
    and b.vehicle_type = any(p_modes)
    and (
      (p_from < p_to and b.from_seq < b.to_seq and b.from_seq <= p_from and b.to_seq >= p_to)
      or
      (p_from > p_to and b.from_seq > b.to_seq and b.from_seq >= p_from and b.to_seq <= p_to)
    )
    and b.seats > (select count(*) from ride_requests r where r.host_broadcast_id = b.id and r.status = 'accepted')
  order by b.window_end;
$$;

-- Riders waiting at pins along a host's route
create or replace function public.riders_on_route(p_from int, p_to int, p_vehicle text default null)
returns table (seq int, pin_name text, riders int)
language sql stable security definer set search_path = public as $$
  select pn.seq, pn.name, count(b.id)::int
  from pins pn
  left join broadcasts b on b.role = 'rider' and b.status = 'live' and b.window_end > now()
       and b.from_seq = pn.seq and b.user_id <> auth.uid()
       and (p_vehicle is null or p_vehicle = any(b.modes))
       and ((p_from < p_to and b.from_seq < b.to_seq) or (p_from > p_to and b.from_seq > b.to_seq))
  where pn.seq between least(p_from, p_to) and greatest(p_from, p_to)
  group by pn.seq, pn.name
  order by case when p_from < p_to then pn.seq else -pn.seq end;
$$;

-- Pooled trips a host drove in the last 7 days
create or replace function public.host_trips_last_7_days(p_host uuid default auth.uid())
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from trips
  where host_id = p_host and status = 'completed' and started_at > now() - interval '7 days';
$$;

-- Host accepts a request: starts the trip, refuses past the weekly cap or a full car
create or replace function public.accept_request(p_request uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare r ride_requests; b broadcasts; t_id uuid; used int;
begin
  select * into r from ride_requests where id = p_request for update;
  if r.id is null or r.host_id <> auth.uid() then raise exception 'Not your request'; end if;
  if r.status <> 'pending' then raise exception 'Request is no longer pending'; end if;
  select * into b from broadcasts where id = r.host_broadcast_id;
  select count(*) into used from ride_requests where host_broadcast_id = b.id and status = 'accepted';
  if used >= b.seats then raise exception 'No seats left'; end if;
  if host_trips_last_7_days(auth.uid()) >= (select value from settings where key = 'weekly_trip_cap') then
    raise exception 'Weekly limit of pooled trips reached';
  end if;
  update ride_requests set status = 'accepted' where id = r.id;
  insert into trips (request_id, host_id, rider_id, vehicle_type)
  values (r.id, r.host_id, r.rider_id, b.vehicle_type) returning id into t_id;
  return t_id;
end $$;

-- End a trip and work out the capped cost share (bikes are free in the beta)
create or replace function public.complete_trip(p_trip uuid)
returns numeric language plpgsql security definer set search_path = public as $$
declare t trips; r ride_requests; km numeric; rate numeric; cap numeric; allcap numeric;
        riders int; cost numeric; share numeric;
begin
  select * into t from trips where id = p_trip for update;
  if t.id is null or auth.uid() not in (t.host_id, t.rider_id) then raise exception 'Not your trip'; end if;
  if t.status <> 'ongoing' then return t.rider_share; end if;
  select * into r from ride_requests where id = t.request_id;
  select abs((select km_from_start from pins where seq = r.to_seq) - (select km_from_start from pins where seq = r.from_seq)) into km;
  select value into rate from settings where key = 'car_cost_per_km';
  select value into cap from settings where key = 'rider_cap_share';
  select value into allcap from settings where key = 'all_riders_cap_share';
  select greatest(count(*), 1) into riders from ride_requests where host_broadcast_id = r.host_broadcast_id and status = 'accepted';
  if t.vehicle_type = 'bike' then
    cost := 0; share := 0;
  else
    cost := round(km * rate);
    share := round(cost * least(cap, allcap / riders));
  end if;
  update trips set status = 'completed', ended_at = now(), trip_cost = cost, rider_share = share where id = t.id;
  return share;
end $$;
