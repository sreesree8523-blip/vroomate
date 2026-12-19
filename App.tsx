import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import type { Session } from '@supabase/supabase-js';
import { Pin, Profile, supabase } from './src/supabase';
import { Banner, Btn, C, Screen, Wordmark } from './src/ui';
import SignIn from './src/screens/SignIn';
import ProfileSetup from './src/screens/ProfileSetup';
import Home, { Route } from './src/screens/Home';
import Matches from './src/screens/Matches';
import Host from './src/screens/Host';
import Trip from './src/screens/Trip';
import Done from './src/screens/Done';

type View_ =
  | { name: 'home' }
  | { name: 'profile' }
  | { name: 'matches'; broadcastId: string; route: Route; modes: string[] }
  | { name: 'host'; route: Route }
  | { name: 'trip'; tripId: string }
  | { name: 'done'; tripId: string };

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [pins, setPins] = useState<Pin[]>([]);
  const [view, setView] = useState<View_>({ name: 'home' });
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  const loadUser = useCallback(async (uid: string) => {
    setLoadError('');
    const [p, pn, t] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', uid).single(),
      supabase.from('pins').select('seq,name,lat,lng,km_from_start').order('seq'),
      supabase.from('trips').select('id').or(`host_id.eq.${uid},rider_id.eq.${uid}`).eq('status', 'ongoing').limit(1),
    ]);
    if (p.error || pn.error) { setLoadError('Could not reach Vroomate. Check your internet and try again.'); return; }
    setProfile(p.data as Profile);
    setPins((pn.data ?? []) as Pin[]);
    // pick up where the person left off if a ride is still going
    if (t.data?.length) setView({ name: 'trip', tripId: t.data[0].id });
  }, []);

  useEffect(() => {
    if (session?.user) loadUser(session.user.id);
    else { setProfile(null); setView({ name: 'home' }); }
  }, [session?.user?.id, loadUser]);

  const goHome = useCallback(() => setView({ name: 'home' }), []);
  const openTrip = useCallback((tripId: string) => setView({ name: 'trip', tripId }), []);
  const openDone = useCallback((tripId: string) => setView({ name: 'done', tripId }), []);

  if (!ready) return <Center />;
  if (!session) return <><StatusBar style="dark" /><SignIn /></>;
  if (loadError) return (
    <Screen style={{ padding: 20, gap: 14 }}>
      <Wordmark />
      <Banner text={loadError} />
      <Btn label="Try again" onPress={() => loadUser(session.user.id)} />
    </Screen>
  );
  if (!profile) return <Center />;

  const needsSetup = !profile.full_name || view.name === 'profile';
  let screen: React.ReactNode;
  if (needsSetup) {
    screen = <ProfileSetup profile={profile} onSaved={(p) => { setProfile(p); goHome(); }} onBack={profile.full_name ? goHome : undefined} />;
  } else if (view.name === 'matches') {
    screen = <Matches profile={profile} pins={pins} broadcastId={view.broadcastId} route={view.route} modes={view.modes} onTrip={openTrip} onBack={goHome} />;
  } else if (view.name === 'host') {
    screen = <Host profile={profile} pins={pins} initialRoute={view.route} onOpenTrip={openTrip} onBack={goHome} />;
  } else if (view.name === 'trip') {
    screen = <Trip profile={profile} pins={pins} tripId={view.tripId} onDone={openDone} onBack={() => setView({ name: 'host', route: { from: 1, to: 5 } })} />;
  } else if (view.name === 'done') {
    screen = <Done profile={profile} tripId={view.tripId} onHome={goHome} />;
  } else {
    screen = (
      <Home profile={profile} pins={pins}
        onRiderLive={(broadcastId, route, modes) => setView({ name: 'matches', broadcastId, route, modes })}
        onHost={(route) => setView({ name: 'host', route })}
        onEditProfile={() => setView({ name: 'profile' })}
        onSignOut={() => supabase.auth.signOut()} />
    );
  }
  return <><StatusBar style="dark" />{screen}</>;
}

function Center() {
  return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.ground }}><ActivityIndicator color={C.navy} /></View>;
}
