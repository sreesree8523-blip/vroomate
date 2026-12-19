import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Share, Text, TextInput, View } from 'react-native';
import * as Location from 'expo-location';
import { Pin, Profile, Trip as TripT, supabase, friendlyError } from '../supabase';
import { Banner, Btn, C, Card, H1, Quiet, Screen } from '../ui';

type Msg = { id: number; sender_id: string; body: string; created_at: string };
type Loc = { user_id: string; lat: number; lng: number; updated_at: string };

function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = 6371, d = Math.PI / 180;
  const x = Math.sin(((b.lat - a.lat) * d) / 2) ** 2 + Math.cos(a.lat * d) * Math.cos(b.lat * d) * Math.sin(((b.lng - a.lng) * d) / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(x));
}

export default function Trip({ profile, pins, tripId, onDone, onBack }: {
  profile: Profile; pins: Pin[]; tripId: string; onDone: (tripId: string) => void; onBack: () => void;
}) {
  const [trip, setTrip] = useState<TripT | null>(null);
  const [other, setOther] = useState<Profile | null>(null);
  const [seg, setSeg] = useState<{ from: number; to: number } | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [mine, setMine] = useState<{ lat: number; lng: number } | null>(null);
  const [theirs, setTheirs] = useState<Loc | null>(null);
  const [locError, setLocError] = useState('');
  const [error, setError] = useState('');
  const [ending, setEnding] = useState(false);
  const left = useRef(false);
  const pinName = (s?: number) => pins.find((p) => p.seq === s)?.name ?? '';
  const isHost = trip?.host_id === profile.id;

  const load = useCallback(async () => {
    const { data: t, error: e } = await supabase.from('trips').select('*').eq('id', tripId).single();
    if (e) return setError(friendlyError(e));
    setTrip(t as TripT);
    if ((t as TripT).status !== 'ongoing' && !left.current) { left.current = true; onDone(tripId); return; }
    const otherId = t.host_id === profile.id ? t.rider_id : t.host_id;
    const [p, r, m, l] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', otherId).single(),
      supabase.from('ride_requests').select('from_seq,to_seq').eq('id', t.request_id).single(),
      supabase.from('messages').select('*').eq('request_id', t.request_id).order('created_at'),
      supabase.from('locations').select('*').eq('trip_id', tripId).eq('user_id', otherId).maybeSingle(),
    ]);
    if (p.data) setOther(p.data as Profile);
    if (r.data) setSeg({ from: r.data.from_seq, to: r.data.to_seq });
    if (m.data) setMsgs(m.data as Msg[]);
    if (l.data) setTheirs(l.data as Loc);
  }, [tripId, profile.id, onDone]);

  useEffect(() => {
    load();
    const ch = supabase.channel('trip-' + tripId)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trips', filter: `id=eq.${tripId}` }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'locations', filter: `trip_id=eq.${tripId}` }, load)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, load)
      .subscribe();
    const poll = setInterval(load, 15000);
    return () => { supabase.removeChannel(ch); clearInterval(poll); };
  }, [tripId, load]);

  // share my location with my ride partner while this screen is open
  useEffect(() => {
    let sub: Location.LocationSubscription | null = null;
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') { setLocError('Location is off. Your partner cannot see where you are. Turn it on in Settings → Apps → Vroomate → Permissions.'); return; }
      sub = await Location.watchPositionAsync({ accuracy: Location.Accuracy.Balanced, timeInterval: 15000, distanceInterval: 40 }, async (pos) => {
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setMine(p);
        await supabase.from('locations').upsert({ trip_id: tripId, user_id: profile.id, ...p, updated_at: new Date().toISOString() });
      });
    })();
    return () => { sub?.remove(); };
  }, [tripId, profile.id]);

  async function send(quick?: string) {
    const body = (quick ?? text).trim();
    if (!body || !trip) return;
    if (!quick) setText('');
    const { error: e } = await supabase.from('messages').insert({ request_id: trip.request_id, sender_id: profile.id, body });
    if (e) { setError(friendlyError(e)); if (!quick) setText(body); } else load();
  }

  const quickReplies = isHost
    ? ['🚗 On my way', '⏱️ 5 min away', '📍 Reached the pin', '🔍 Where are you?', '👍 OK', '🙏 Thanks!']
    : ['👋 At the pin', '🚶 Walking to the pin', '⏱️ 2 min away', '🔍 Where are you?', '👍 OK', '🙏 Thanks!'];

  function mapLink(p: { lat: number; lng: number }) { return `https://maps.google.com/?q=${p.lat.toFixed(5)},${p.lng.toFixed(5)}`; }

  async function shareTrip() {
    const where = mine ? mapLink(mine) : 'location not available yet';
    const who = isHost ? `giving ${other?.full_name ?? 'a friend'} a ride` : `riding with ${other?.full_name ?? 'a friend'} (${other?.vehicle_desc ?? trip?.vehicle_type})`;
    await Share.share({ message: `Vroomate: I'm ${who}, ${pinName(seg?.from)} → ${pinName(seg?.to)}. My location now: ${where}` });
  }

  function sos() {
    Alert.alert('Get help now?', 'This calls 112. If you added a trusted contact, a text with your location opens too.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Call 112', style: 'destructive', onPress: async () => {
          await supabase.from('trips').update({ sos_at: new Date().toISOString() }).eq('id', tripId);
          if (profile.trusted_contact_phone) {
            const body = encodeURIComponent(`SOS from Vroomate. ${mine ? mapLink(mine) : ''}`);
            await Linking.openURL(`sms:${profile.trusted_contact_phone.replace(/\s/g, '')}?body=${body}`).catch(() => {});
          }
          await Linking.openURL('tel:112');
        },
      },
    ]);
  }

  async function end() {
    setEnding(true); setError('');
    const { error: e } = await supabase.rpc('complete_trip', { p_trip: tripId });
    setEnding(false);
    if (e) return setError(friendlyError(e));
    left.current = true; onDone(tripId);
  }

  const dist = mine && theirs ? km(mine, theirs) : null;
  // phone clocks differ a little, so never show a negative age
  const ago = theirs ? Math.max(0, Math.round((Date.now() - new Date(theirs.updated_at).getTime()) / 1000)) : null;
  const agoText = ago == null ? '' : ago < 5 ? 'just now' : ago < 120 ? `${ago}s ago` : `${Math.round(ago / 60)} min ago`;
  const distText = dist == null ? 'sharing location' : dist < 1 ? `${Math.round(dist * 1000)} m away` : `${dist.toFixed(1)} km away`;

  return (
    <Screen>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <View style={{ padding: 20, gap: 12 }}>
          {isHost ? <Btn kind="link" label="← Back to your riders" onPress={onBack} /> : null}
          <Quiet>{pinName(seg?.from)} → {pinName(seg?.to)}</Quiet>
          <H1>{isHost ? `Picking up ${other?.full_name ?? ''}` : `Riding with ${other?.full_name ?? ''}`}</H1>
          <Card>
            <Text style={{ fontSize: 15, fontWeight: '700', color: C.ink }}>
              {isHost ? `${other?.full_name ?? 'Rider'} waits at ${pinName(seg?.from)}` : `${other?.vehicle_desc ?? ''} · ${trip?.vehicle_type === 'bike' ? 'Bike' : 'Car'}`}
            </Text>
            <Quiet>
              {theirs ? `${isHost ? 'Rider' : 'Host'} is ${distText} · updated ${agoText}` : 'Waiting for their location…'}
            </Quiet>
            {dist != null && dist > 50 ? <Banner tone="navy" text="Their phone shows a location far from the corridor. A VPN or a location-faking app can cause this. Ask them to switch it off." /> : null}
            {theirs ? <Btn kind="outline" label="See them on Google Maps" onPress={() => Linking.openURL(mapLink(theirs))} /> : null}
          </Card>
          {locError ? <Banner text={locError} /> : null}
          <Btn kind="outline" label="Share live trip with a contact" onPress={shareTrip} />
          <Btn kind="danger" label="SOS · Get help now" onPress={sos} />
        </View>
        <View style={{ flex: 1, paddingHorizontal: 20 }}>
          <Text style={{ fontSize: 13, fontWeight: '700', color: C.quiet, marginBottom: 6 }}>CHAT</Text>
          <FlatList
            data={msgs}
            keyExtractor={(m) => String(m.id)}
            renderItem={({ item }) => {
              const me = item.sender_id === profile.id;
              return (
                <View style={{ alignSelf: me ? 'flex-end' : 'flex-start', backgroundColor: me ? C.navy : C.white, borderRadius: 12, padding: 10, marginBottom: 6, maxWidth: '80%' }}>
                  <Text style={{ color: me ? C.white : C.ink, fontSize: 14 }}>{item.body}</Text>
                </View>
              );
            }}
            ListEmptyComponent={<Quiet>Say where you are standing, e.g. "Blue shirt, near the bus stop".</Quiet>}
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 6, paddingTop: 6 }} style={{ flexGrow: 0 }}>
            {quickReplies.map((q) => (
              <Pressable key={q} accessibilityRole="button" accessibilityLabel={`Send: ${q}`} onPress={() => send(q)}
                style={{ minHeight: 40, paddingHorizontal: 12, borderRadius: 999, borderWidth: 2, borderColor: C.line, backgroundColor: C.white, justifyContent: 'center' }}>
                <Text style={{ fontSize: 14, color: C.ink }}>{q}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <View style={{ flexDirection: 'row', gap: 8, paddingVertical: 8 }}>
            <TextInput value={text} onChangeText={setText} placeholder="Message" placeholderTextColor="#8A938F" maxLength={500}
              accessibilityLabel="Message" onSubmitEditing={() => send()}
              style={{ flex: 1, minHeight: 48, borderWidth: 2, borderColor: C.line, borderRadius: 12, paddingHorizontal: 12, fontSize: 16, backgroundColor: C.white, color: C.ink }} />
            <View style={{ width: 90 }}><Btn label="Send" onPress={() => send()} disabled={!text.trim()} /></View>
          </View>
        </View>
        <View style={{ padding: 20, paddingTop: 0, gap: 8 }}>
          {error ? <Banner text={error} /> : null}
          <Btn kind="teal" label="Reached · end ride" onPress={end} busy={ending} />
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}
