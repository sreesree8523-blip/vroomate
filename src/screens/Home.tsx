import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Pin, Profile, supabase, friendlyError } from '../supabase';
import { Banner, Btn, C, Card, Chip, H1, Quiet, Screen, Wordmark } from '../ui';

export type Route = { from: number; to: number };

export function PinPicker({ pins, route, onChange }: { pins: Pin[]; route: Route; onChange: (r: Route) => void }) {
  const name = (s: number) => pins.find((p) => p.seq === s)?.name ?? '';
  function pick(which: 'from' | 'to', seq: number) {
    const next = { ...route, [which]: seq };
    if (next.from === next.to) {
      // keep the two ends different
      if (which === 'from') next.to = route.from; else next.from = route.to;
    }
    onChange(next);
  }
  return (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ fontSize: 15, fontWeight: '700', color: C.ink }}>{name(route.from)} → {name(route.to)}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Swap direction" onPress={() => onChange({ from: route.to, to: route.from })} style={{ minHeight: 44, minWidth: 64, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: C.orangeText, fontWeight: '700' }}>⇄ Swap</Text>
        </Pressable>
      </View>
      {(['from', 'to'] as const).map((which) => (
        <View key={which} style={{ gap: 6 }}>
          <Text style={{ fontSize: 12, fontWeight: '700', color: C.quiet }}>{which === 'from' ? 'FROM PIN' : 'TO PIN'}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {pins.map((p) => {
              const on = route[which] === p.seq;
              return (
                <Pressable key={p.seq} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => pick(which, p.seq)}
                  style={{ minHeight: 40, paddingHorizontal: 12, borderRadius: 999, borderWidth: 2, borderColor: on ? C.orange : C.line, backgroundColor: on ? C.orangeTint : C.white, justifyContent: 'center' }}>
                  <Text style={{ fontSize: 13, fontWeight: '600', color: C.ink }}>{p.name}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
    </Card>
  );
}

export default function Home({ profile, pins, onRiderLive, onHost, onEditProfile, onSignOut }: {
  profile: Profile; pins: Pin[];
  onRiderLive: (broadcastId: string, route: Route, modes: string[]) => void;
  onHost: (route: Route) => void; onEditProfile: () => void; onSignOut: () => void;
}) {
  const evening = new Date().getHours() >= 14;
  const [route, setRoute] = useState<Route>(evening ? { from: 5, to: 1 } : { from: 1, to: 5 });
  const [open, setOpen] = useState<'both' | 'car' | 'bike'>('both');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function goLive() {
    setError('');
    const modes = open === 'both' ? ['car', 'bike'] : [open];
    setBusy(true);
    // close any older live broadcast of mine first, so I never appear twice
    await supabase.from('broadcasts').update({ status: 'closed' }).eq('user_id', profile.id).eq('status', 'live');
    const { data, error: e } = await supabase.from('broadcasts')
      .insert({ user_id: profile.id, role: 'rider', modes, from_seq: route.from, to_seq: route.to })
      .select('id').single();
    setBusy(false);
    if (e) return setError(friendlyError(e));
    onRiderLive(data.id, route, modes);
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Wordmark />
          <Pressable accessibilityRole="button" onPress={onEditProfile} style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={{ color: C.navy, fontWeight: '700' }}>Profile</Text>
          </Pressable>
        </View>
        <Quiet>{evening ? 'Good evening' : 'Good morning'}, {profile.full_name.split(' ')[0]}</Quiet>
        <H1>Where to today?</H1>
        {pins.length ? <PinPicker pins={pins} route={route} onChange={setRoute} /> : <Banner tone="navy" text="Loading pins…" />}
        <Text style={{ fontSize: 13, fontWeight: '700', color: C.quiet }}>Ride in</Text>
        <View style={{ flexDirection: 'row', gap: 8 }} accessibilityRole="radiogroup">
          <Chip label="Car or bike" on={open === 'both'} onPress={() => setOpen('both')} />
          <Chip label="Car only" on={open === 'car'} onPress={() => setOpen('car')} />
          <Chip label="Bike only" on={open === 'bike'} onPress={() => setOpen('bike')} />
        </View>
        <Quiet>{open === 'bike' ? 'Bike rides are free in the beta.' : open === 'car' ? 'Car rides have a capped cost share, paid by UPI.' : 'You see both. Car rides have a capped cost share; bikes are free in the beta.'}</Quiet>
        {error ? <Banner text={error} /> : null}
        <Btn label="I'm heading out now" onPress={goLive} busy={busy} disabled={!pins.length} />
        <Quiet style={{ textAlign: 'center' }}>Goes live for 15 minutes. Hosts passing your pin can see you.</Quiet>
        {profile.vehicle_type ? (
          <Btn kind="outline" label={`Driving today? Offer your ${profile.vehicle_type} seats`} onPress={() => onHost(route)} />
        ) : (
          <Btn kind="link" label="Have a car or bike? Add it in Profile to host" onPress={onEditProfile} />
        )}
        <Btn kind="link" label="Sign out" onPress={onSignOut} />
      </ScrollView>
    </Screen>
  );
}
