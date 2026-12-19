import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, Vibration, View } from 'react-native';
import { Pin, Profile, supabase, friendlyError } from '../supabase';
import { Banner, Btn, C, Card, H1, Quiet, Screen } from '../ui';
import { PinPicker, Route } from './Home';

type Req = { id: string; status: string; from_seq: number; to_seq: number; rider: { full_name: string } | null };
type OnRoute = { seq: number; pin_name: string; riders: number };

export default function Host({ profile, pins, initialRoute, onOpenTrip, onBack }: {
  profile: Profile; pins: Pin[]; initialRoute: Route; onOpenTrip: (tripId: string) => void; onBack: () => void;
}) {
  const isBike = profile.vehicle_type === 'bike';
  const max = isBike ? 1 : 3;
  const [route, setRoute] = useState<Route>(initialRoute);
  const [seats, setSeats] = useState(isBike ? 1 : 2);
  const [live, setLive] = useState<string | null>(null);
  const [week, setWeek] = useState(0);
  const [cap, setCap] = useState(14);
  const [onRoute, setOnRoute] = useState<OnRoute[]>([]);
  const [reqs, setReqs] = useState<Req[]>([]);
  const [trips, setTrips] = useState<{ id: string; request_id: string }[]>([]);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const seen = useRef(new Set<string>());
  const pinName = (s: number) => pins.find((p) => p.seq === s)?.name ?? '';

  const refresh = useCallback(async () => {
    const w = await supabase.rpc('host_trips_last_7_days', {});
    if (typeof w.data === 'number') setWeek(w.data);
    const o = await supabase.rpc('riders_on_route', { p_from: route.from, p_to: route.to, p_vehicle: profile.vehicle_type });
    if (o.data) setOnRoute(o.data as OnRoute[]);
    if (live) {
      const r = await supabase.from('ride_requests')
        .select('id,status,from_seq,to_seq,rider:profiles!ride_requests_rider_id_fkey(full_name)')
        .eq('host_broadcast_id', live).in('status', ['pending', 'accepted']).order('created_at');
      if (r.error) setError(friendlyError(r.error));
      else {
        const list = (r.data ?? []) as unknown as Req[];
        // buzz when a request arrives that we have not seen before
        const fresh = list.filter((x) => x.status === 'pending' && !seen.current.has(x.id));
        if (fresh.length) { Vibration.vibrate([0, 400, 200, 400]); fresh.forEach((x) => seen.current.add(x.id)); }
        setReqs(list);
      }
      const t = await supabase.from('trips').select('id,request_id').eq('host_id', profile.id).eq('status', 'ongoing');
      if (t.data) setTrips(t.data);
    }
  }, [route.from, route.to, live, profile.id, profile.vehicle_type]);

  useEffect(() => {
    supabase.from('settings').select('value').eq('key', 'weekly_trip_cap').single().then(({ data }) => data && setCap(Number(data.value)));
    // resume a broadcast that is still live, e.g. after the app was closed
    supabase.from('broadcasts').select('id,from_seq,to_seq,seats').eq('user_id', profile.id).eq('role', 'host').eq('status', 'live')
      .gt('window_end', new Date().toISOString()).order('created_at', { ascending: false }).limit(1)
      .then(({ data }) => { if (data?.length) { setLive(data[0].id); setRoute({ from: data[0].from_seq, to: data[0].to_seq }); setSeats(data[0].seats); } });
  }, [profile.id]);

  useEffect(() => {
    refresh();
    const poll = setInterval(refresh, 8000);
    const ch = supabase.channel('host-' + profile.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ride_requests', filter: `host_id=eq.${profile.id}` }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'broadcasts' }, refresh)
      .subscribe();
    return () => { clearInterval(poll); supabase.removeChannel(ch); };
  }, [refresh, profile.id]);

  async function goLive() {
    setError('');
    if (week >= cap) return setError(`You've reached the limit of ${cap} pooled trips this week. This keeps pooling cost-sharing, not commercial.`);
    setBusy('live');
    await supabase.from('broadcasts').update({ status: 'closed' }).eq('user_id', profile.id).eq('status', 'live');
    const { data, error: e } = await supabase.from('broadcasts').insert({
      user_id: profile.id, role: 'host', vehicle_type: profile.vehicle_type, modes: [profile.vehicle_type], from_seq: route.from, to_seq: route.to, seats,
    }).select('id').single();
    setBusy('');
    if (e) return setError(friendlyError(e));
    setLive(data.id);
  }

  async function stop() {
    if (live) await supabase.from('broadcasts').update({ status: 'closed' }).eq('id', live);
    setLive(null); setReqs([]);
  }

  async function accept(id: string) {
    setBusy(id); setError('');
    const { data, error: e } = await supabase.rpc('accept_request', { p_request: id });
    setBusy('');
    if (e) return setError(friendlyError(e));
    await refresh();
    if (data) onOpenTrip(data as string);
  }

  async function decline(id: string) {
    setBusy(id);
    await supabase.from('ride_requests').update({ status: 'declined' }).eq('id', id);
    setBusy(''); refresh();
  }

  const pending = reqs.filter((r) => r.status === 'pending');
  const accepted = reqs.filter((r) => r.status === 'accepted');
  const tripFor = (reqId: string) => trips.find((t) => t.request_id === reqId)?.id;

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
        <Btn kind="link" label="← Home" onPress={onBack} />
        <Quiet>{isBike ? 'Bike' : 'Car'} · {profile.vehicle_desc}</Quiet>
        <H1>{live ? "You're live" : 'Offer your seats'}</H1>
        {!live && pins.length ? <PinPicker pins={pins} route={route} onChange={setRoute} /> : null}
        {live ? <Banner tone="teal" text={`Live for 15 minutes on ${pinName(route.from)} → ${pinName(route.to)}. Riders who want a ${profile.vehicle_type} see you and can request a seat. Your phone buzzes when a request arrives — keep this screen open.`} /> : null}
        {!live && (
          <Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontSize: 15, fontWeight: '600', color: C.ink }}>Seats to offer</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Stepper label="−" a11y="Fewer seats" onPress={() => setSeats(Math.max(1, seats - 1))} />
                <Text style={{ fontSize: 20, fontWeight: '800', color: C.ink, minWidth: 16, textAlign: 'center' }}>{seats}</Text>
                <Stepper label="+" a11y="More seats" onPress={() => setSeats(Math.min(max, seats + 1))} />
              </View>
            </View>
            {isBike ? <Quiet>One pillion seat. {profile.spare_helmet ? 'Spare helmet: yes.' : 'No spare helmet — riders bring their own.'} Free in beta.</Quiet> : null}
          </Card>
        )}
        <Card>
          <Text style={{ fontSize: 14, fontWeight: '700', color: C.ink }}>Riders on your way who want a {profile.vehicle_type}</Text>
          {onRoute.map((o) => (
            <View key={o.seq} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ fontSize: 14, color: C.ink }}>{o.pin_name}</Text>
              <Text style={{ fontSize: 14, fontWeight: '700', color: C.ink }}>{o.riders} rider{o.riders === 1 ? '' : 's'}</Text>
            </View>
          ))}
        </Card>
        {pending.map((r) => (
          <Card key={r.id}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: C.ink }}>{r.rider?.full_name || 'A friend'} wants a seat</Text>
            <Quiet>{pinName(r.from_seq)} → {pinName(r.to_seq)}</Quiet>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}><Btn kind="outline" label="Decline" onPress={() => decline(r.id)} disabled={busy === r.id} /></View>
              <View style={{ flex: 1 }}><Btn label="Accept" onPress={() => accept(r.id)} busy={busy === r.id} /></View>
            </View>
          </Card>
        ))}
        {accepted.map((r) => (
          <Card key={r.id}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: C.ink }}>{r.rider?.full_name || 'A friend'} is riding with you</Text>
            <Quiet>Pick up at {pinName(r.from_seq)} · drop at {pinName(r.to_seq)}</Quiet>
            {tripFor(r.id) ? <Btn kind="teal" label="Open trip" onPress={() => onOpenTrip(tripFor(r.id)!)} /> : null}
          </Card>
        ))}
        <Card>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ fontSize: 14, fontWeight: '700', color: C.ink }}>Pooled trips this week</Text>
            <Text style={{ fontSize: 14, fontWeight: '700', color: C.ink }}>{week} of {cap}</Text>
          </View>
          <View style={{ height: 8, backgroundColor: '#EEF0EC', borderRadius: 4 }}>
            <View style={{ width: `${Math.min(100, (week / cap) * 100)}%`, height: 8, backgroundColor: C.navy, borderRadius: 4 }} />
          </View>
          <Quiet>The weekly limit keeps pooling cost-sharing, not commercial.</Quiet>
        </Card>
        {error ? <Banner text={error} /> : null}
        {live ? <Btn kind="outline" label="Stop offering seats" onPress={stop} /> : <Btn label="Go live for 15 minutes" onPress={goLive} busy={busy === 'live'} disabled={!pins.length} />}
      </ScrollView>
    </Screen>
  );
}

function Stepper({ label, a11y, onPress }: { label: string; a11y: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={a11y} onPress={onPress}
      style={{ width: 44, height: 44, borderRadius: 12, borderWidth: 2, borderColor: C.line, alignItems: 'center', justifyContent: 'center', backgroundColor: C.white }}>
      <Text style={{ fontSize: 20, fontWeight: '800', color: C.ink }}>{label}</Text>
    </Pressable>
  );
}
