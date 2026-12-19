import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, Text, Vibration, View } from 'react-native';
import { Pin, Profile, supabase, friendlyError } from '../supabase';
import { Banner, Btn, C, Card, Quiet, Screen } from '../ui';
import { Route } from './Home';

type Host = {
  broadcast_id: string; host_id: string; full_name: string; vehicle_type: 'car' | 'bike';
  vehicle_desc: string | null; spare_helmet: boolean; from_seq: number; to_seq: number; seats_left: number; window_end: string;
};
type Req = { id: string; host_broadcast_id: string; status: string };

export default function Matches({ profile, pins, broadcastId, route, modes, onTrip, onBack }: {
  profile: Profile; pins: Pin[]; broadcastId: string; route: Route; modes: string[];
  onTrip: (tripId: string) => void; onBack: () => void;
}) {
  const [hosts, setHosts] = useState<Host[]>([]);
  const [reqs, setReqs] = useState<Req[]>([]);
  const [endsAt, setEndsAt] = useState<number>(Date.now() + 15 * 60000);
  const [now, setNow] = useState(Date.now());
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');
  const done = useRef(false);
  const pinName = (s: number) => pins.find((p) => p.seq === s)?.name ?? '';

  const refresh = useCallback(async () => {
    const [h, r, t] = await Promise.all([
      supabase.rpc('find_hosts', { p_from: route.from, p_to: route.to, p_modes: modes }),
      supabase.from('ride_requests').select('id,host_broadcast_id,status').eq('rider_id', profile.id).in('status', ['pending', 'accepted', 'declined']).order('created_at', { ascending: false }).limit(20),
      supabase.from('trips').select('id').eq('rider_id', profile.id).eq('status', 'ongoing').limit(1),
    ]);
    if (h.error) setError(friendlyError(h.error)); else { setError(''); setHosts((h.data ?? []) as Host[]); }
    if (r.data) setReqs(r.data as Req[]);
    if (t.data?.length && !done.current) { done.current = true; Vibration.vibrate([0, 400, 200, 400]); onTrip(t.data[0].id); }
  }, [route.from, route.to, modes, profile.id, onTrip]);

  useEffect(() => {
    supabase.from('broadcasts').select('window_end').eq('id', broadcastId).single().then(({ data }) => {
      if (data) setEndsAt(new Date(data.window_end).getTime());
    });
    refresh();
    const poll = setInterval(refresh, 8000);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const ch = supabase.channel('rider-' + broadcastId)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'broadcasts' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ride_requests', filter: `rider_id=eq.${profile.id}` }, refresh)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'trips', filter: `rider_id=eq.${profile.id}` }, refresh)
      .subscribe();
    return () => { clearInterval(poll); clearInterval(tick); supabase.removeChannel(ch); };
  }, [broadcastId, refresh, profile.id]);

  async function request(h: Host) {
    setBusyId(h.broadcast_id); setError('');
    const { error: e } = await supabase.from('ride_requests').insert({
      host_broadcast_id: h.broadcast_id, host_id: h.host_id, rider_id: profile.id, from_seq: route.from, to_seq: route.to,
    });
    setBusyId('');
    if (e && !/duplicate/i.test(e.message)) return setError(friendlyError(e));
    refresh();
  }

  async function cancel() {
    await supabase.from('ride_requests').update({ status: 'cancelled' }).eq('rider_id', profile.id).eq('status', 'pending');
    await supabase.from('broadcasts').update({ status: 'cancelled' }).eq('id', broadcastId);
    onBack();
  }

  async function extend() {
    const end = new Date(Date.now() + 15 * 60000).toISOString();
    const { error: e } = await supabase.from('broadcasts').update({ window_end: end, status: 'live' }).eq('id', broadcastId);
    if (e) return setError(friendlyError(e));
    setEndsAt(new Date(end).getTime());
  }

  const left = Math.max(0, Math.floor((endsAt - now) / 1000));
  const mm = String(Math.floor(left / 60)).padStart(2, '0');
  const ss = String(left % 60).padStart(2, '0');
  const statusFor = (b: string) => reqs.find((r) => r.host_broadcast_id === b)?.status;

  return (
    <Screen style={{ paddingTop: 0 }}>
      <View style={{ backgroundColor: C.navy, paddingTop: 48, paddingHorizontal: 20, paddingBottom: 18, gap: 8 }}>
        <Btn kind="link" label="← Stop and go back" onPress={cancel} />
        <Text style={{ color: C.white, fontSize: 13 }}>Live at {pinName(route.from)} → {pinName(route.to)}</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <Text style={{ color: C.white, fontSize: 26, fontWeight: '800' }}>Heading Now</Text>
          <Text accessibilityLabel={`${mm} minutes ${ss} seconds left`} style={{ color: C.white, fontSize: 28, fontWeight: '800' }}>{mm}:{ss}</Text>
        </View>
        <View style={{ height: 6, backgroundColor: 'rgba(255,255,255,0.25)', borderRadius: 3 }}>
          <View style={{ width: `${Math.min(100, (left / 900) * 100)}%`, height: 6, backgroundColor: '#F26A1B', borderRadius: 3 }} />
        </View>
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 12 }}>
        {error ? <Banner text={error} /> : null}
        {left === 0 ? (
          <Card>
            <Text style={{ fontWeight: '700', color: C.ink }}>Your 15 minutes are up</Text>
            <Quiet>No match yet. Stay live for another 15 minutes?</Quiet>
            <Btn label="Stay live 15 more minutes" onPress={extend} />
          </Card>
        ) : null}
        <Text style={{ fontSize: 15, fontWeight: '700', color: C.ink }}>
          {hosts.length ? `${hosts.length} host${hosts.length > 1 ? 's' : ''} passing your pin` : 'Looking for hosts on your route…'}
        </Text>
        {!hosts.length ? <Quiet>Keep this screen open. New hosts appear here the moment they go live, and your phone buzzes when a host accepts you.{modes.length === 1 ? ` You chose ${modes[0]} only, so ${modes[0] === 'car' ? 'bike' : 'car'} hosts are hidden. Go back and pick "Car or bike" to see everyone.` : ''}</Quiet> : null}
        {hosts.map((h) => {
          const st = statusFor(h.broadcast_id);
          return (
            <Card key={h.broadcast_id}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ fontSize: 15, fontWeight: '700', color: C.ink }}>{h.full_name || 'A friend'}</Text>
                  <Quiet>{h.vehicle_type === 'car' ? 'Car' : 'Bike'} · {h.vehicle_desc ?? ''} · {h.seats_left} seat{h.seats_left > 1 ? 's' : ''} left</Quiet>
                  <Quiet>{pinName(h.from_seq)} → {pinName(h.to_seq)}{h.vehicle_type === 'bike' && h.spare_helmet ? ' · spare helmet' : ''}</Quiet>
                </View>
              </View>
              <Quiet>{h.vehicle_type === 'bike' ? 'Free in beta' : 'Cost share shown at drop, capped at 25%'}</Quiet>
              {st === 'pending' ? <Banner tone="navy" text="Requested. Waiting for the host to accept…" /> :
               st === 'declined' ? <Banner text="The host couldn't take you this time." /> :
               <Btn label="Request seat" onPress={() => request(h)} busy={busyId === h.broadcast_id} />}
            </Card>
          );
        })}
        <Quiet style={{ textAlign: 'center' }}>Auto-split pods come in the next round of the test.</Quiet>
      </ScrollView>
    </Screen>
  );
}
