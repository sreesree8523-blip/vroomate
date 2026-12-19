-- Vroomate friends-test database, part 3: who can see and change what
alter table public.pins enable row level security;
alter table public.profiles enable row level security;
alter table public.broadcasts enable row level security;
alter table public.ride_requests enable row level security;
alter table public.trips enable row level security;
alter table public.messages enable row level security;
alter table public.locations enable row level security;
alter table public.ratings enable row level security;
alter table public.buddies enable row level security;
alter table public.settings enable row level security;

create policy pins_read on public.pins for select to authenticated using (true);
create policy settings_read on public.settings for select to authenticated using (true);

create policy profiles_read on public.profiles for select to authenticated using (true);
create policy profiles_update_own on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy broadcasts_read on public.broadcasts for select to authenticated using (true);
create policy broadcasts_insert_own on public.broadcasts for insert to authenticated with check (user_id = auth.uid());
create policy broadcasts_update_own on public.broadcasts for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy requests_read_involved on public.ride_requests for select to authenticated using (auth.uid() in (host_id, rider_id));
create policy requests_insert_rider on public.ride_requests for insert to authenticated with check (rider_id = auth.uid());
create policy requests_update_involved on public.ride_requests for update to authenticated using (auth.uid() in (host_id, rider_id));

create policy trips_read_involved on public.trips for select to authenticated using (auth.uid() in (host_id, rider_id));
create policy trips_update_involved on public.trips for update to authenticated using (auth.uid() in (host_id, rider_id));

create policy messages_read_involved on public.messages for select to authenticated using (
  exists (select 1 from public.ride_requests r where r.id = request_id and auth.uid() in (r.host_id, r.rider_id)));
create policy messages_insert_involved on public.messages for insert to authenticated with check (
  sender_id = auth.uid() and exists (select 1 from public.ride_requests r where r.id = request_id and auth.uid() in (r.host_id, r.rider_id)));

create policy locations_read_involved on public.locations for select to authenticated using (
  exists (select 1 from public.trips t where t.id = trip_id and auth.uid() in (t.host_id, t.rider_id)));
create policy locations_write_own on public.locations for insert to authenticated with check (
  user_id = auth.uid() and exists (select 1 from public.trips t where t.id = trip_id and t.status = 'ongoing' and auth.uid() in (t.host_id, t.rider_id)));
create policy locations_update_own on public.locations for update to authenticated using (user_id = auth.uid());

create policy ratings_insert_own on public.ratings for insert to authenticated with check (
  rater_id = auth.uid() and exists (select 1 from public.trips t where t.id = trip_id and auth.uid() in (t.host_id, t.rider_id)));
create policy ratings_read_own on public.ratings for select to authenticated using (auth.uid() in (rater_id, ratee_id));

create policy buddies_own on public.buddies for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

alter publication supabase_realtime add table public.broadcasts, public.ride_requests, public.trips, public.messages, public.locations;
