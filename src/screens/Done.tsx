import React, { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Profile, Trip, supabase, friendlyError } from '../supabase';
import { Banner, Btn, C, Card, H1, Quiet, Screen } from '../ui';

const TAGS = ['On time', 'Safe driving', 'Clean vehicle', 'Friendly'];

export default function Done({ profile, tripId, onHome }: { profile: Profile; tripId: string; onHome: () => void }) {
  const [trip, setTrip] = useState<Trip | null>(null);
  const [other, setOther] = useState<Profile | null>(null);
  const [stars, setStars] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [report, setReport] = useState('');
  const [showReport, setShowReport] = useState(false);
  const [rated, setRated] = useState(false);
  const [buddy, setBuddy] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  async function load() {
    const { data: t, error: e } = await supabase.from('trips').select('*').eq('id', tripId).single();
    if (e) return setError(friendlyError(e));
    setTrip(t as Trip);
    const otherId = t.host_id === profile.id ? t.rider_id : t.host_id;
    const { data: p } = await supabase.from('profiles').select('*').eq('id', otherId).single();
    if (p) setOther(p as Profile);
    const { data: r } = await supabase.from('ratings').select('id').eq('trip_id', tripId).eq('rater_id', profile.id).maybeSingle();
    if (r) setRated(true);
  }

  useEffect(() => {
    load();
    const ch = supabase.channel('done-' + tripId)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'trips', filter: `id=eq.${tripId}` }, load).subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [tripId]);

  const isHost = trip?.host_id === profile.id;
  const share = Number(trip?.rider_share ?? 0);
  const free = trip?.vehicle_type === 'bike' || share === 0;

  async function pay() {
    if (!other?.upi_id) return setError(`${other?.full_name ?? 'The host'} has not added a UPI ID. Settle in cash or ask them to add it in Profile.`);
    const url = `upi://pay?pa=${encodeURIComponent(other.upi_id)}&pn=${encodeURIComponent(other.full_name)}&am=${share.toFixed(2)}&cu=INR&tn=${encodeURIComponent('Vroomate cost share')}`;
    // canOpenURL needs extra Android setup for upi://, so try to open and explain if nothing handles it
    try { await Linking.openURL(url); }
    catch { setError('No UPI app found on this phone. Install GPay, PhonePe or Paytm, or pay in cash.'); }
  }

  async function markPaid() {
    setBusy('paid');
    const col = isHost ? { host_received: true } : { rider_paid: true };
    const { error: e } = await supabase.from('trips').update(col).eq('id', tripId);
    setBusy('');
    if (e) return setError(friendlyError(e));
    load();
  }

  async function submitRating() {
    if (!stars && !report.trim()) return setError('Tap the stars to rate, or write what went wrong.');
    setBusy('rate'); setError('');
    const { error: e } = await supabase.from('ratings').insert({
      trip_id: tripId, rater_id: profile.id, ratee_id: other?.id, stars: stars || null, tags, report_text: report.trim() || null,
    });
    setBusy('');
    if (e && !/duplicate/i.test(e.message)) return setError(friendlyError(e));
    setRated(true);
  }

  async function saveBuddy() {
    if (!other) return;
    const { error: e } = await supabase.from('buddies').upsert({ user_id: profile.id, buddy_id: other.id });
    if (e) return setError(friendlyError(e));
    setBuddy(true);
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
        <Quiet>Ride complete</Quiet>
        <H1>You've arrived</H1>
        <Card>
          <Text style={{ fontSize: 14, fontWeight: '700', color: C.ink }}>Cost share {isHost ? `from ${other?.full_name ?? ''}` : `with ${other?.full_name ?? ''}`}</Text>
          {free ? (
            <Quiet>{trip?.vehicle_type === 'bike' ? 'Bike rides are free in the beta. Nothing to pay.' : 'Nothing to pay for this ride.'}</Quiet>
          ) : (
            <>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Quiet>Trip cost for this stretch (fuel, wear)</Quiet><Quiet>₹{trip?.trip_cost}</Quiet></View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Quiet>Rider share, capped</Quiet><Quiet>₹{share}</Quiet></View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <Text style={{ fontSize: 14, fontWeight: '600', color: C.ink }}>{isHost ? 'You receive' : 'You pay'}</Text>
                <Text style={{ fontSize: 28, fontWeight: '800', color: C.ink }}>₹{share}</Text>
              </View>
              {!isHost && !trip?.rider_paid ? (
                <>
                  <Btn label={`Pay ₹${share} by UPI`} onPress={pay} />
                  <Btn kind="outline" label="I've paid" onPress={markPaid} busy={busy === 'paid'} />
                </>
              ) : null}
              {!isHost && trip?.rider_paid ? <Banner tone="teal" text={trip.host_received ? 'Paid, and the host confirmed it.' : 'Marked as paid. Waiting for the host to confirm.'} /> : null}
              {isHost && !trip?.host_received ? (
                <>
                  <Quiet>{trip?.rider_paid ? `${other?.full_name ?? 'The rider'} says they've paid.` : 'Waiting for the rider to pay.'}</Quiet>
                  <Btn kind="outline" label="Mark as received" onPress={markPaid} busy={busy === 'paid'} />
                </>
              ) : null}
              {isHost && trip?.host_received ? <Banner tone="teal" text="Received. Thanks for sharing your ride." /> : null}
            </>
          )}
        </Card>

        <Card>
          <Text style={{ fontSize: 14, fontWeight: '700', color: C.ink }}>How was the ride?</Text>
          {rated ? <Banner tone="teal" text="Thanks. Your rating is saved." /> : (
            <>
              <View style={{ flexDirection: 'row', gap: 6 }} accessibilityRole="radiogroup" accessibilityLabel="Rating">
                {[1, 2, 3, 4, 5].map((n) => (
                  <Pressable key={n} accessibilityRole="radio" accessibilityLabel={`${n} star${n > 1 ? 's' : ''}`} accessibilityState={{ selected: stars === n }} onPress={() => setStars(n)}
                    style={{ width: 48, height: 48, borderRadius: 12, borderWidth: 2, borderColor: n <= stars ? C.orange : C.line, backgroundColor: n <= stars ? C.orangeTint : C.white, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ fontSize: 22, color: n <= stars ? C.orangeText : '#9AA39F' }}>★</Text>
                  </Pressable>
                ))}
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {TAGS.map((t) => {
                  const on = tags.includes(t);
                  return (
                    <Pressable key={t} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setTags(on ? tags.filter((x) => x !== t) : [...tags, t])}
                      style={{ minHeight: 40, paddingHorizontal: 12, borderRadius: 999, borderWidth: 2, borderColor: on ? C.navy : C.line, backgroundColor: on ? C.navyTint : C.white, justifyContent: 'center' }}>
                      <Text style={{ fontSize: 13, fontWeight: '600', color: C.ink }}>{t}</Text>
                    </Pressable>
                  );
                })}
              </View>
              {showReport ? (
                <TextInput value={report} onChangeText={setReport} placeholder="What went wrong? Only you and the Vroomate team see this." placeholderTextColor="#8A938F" multiline maxLength={1000}
                  accessibilityLabel="Report a problem privately"
                  style={{ minHeight: 80, borderWidth: 2, borderColor: C.line, borderRadius: 12, padding: 12, fontSize: 15, color: C.ink, textAlignVertical: 'top' }} />
              ) : (
                <Pressable accessibilityRole="button" onPress={() => setShowReport(true)} style={{ minHeight: 44, justifyContent: 'center' }}>
                  <Text style={{ color: C.red, fontWeight: '700' }}>Something felt wrong? Report privately</Text>
                </Pressable>
              )}
              <Btn kind="outline" label="Submit rating" onPress={submitRating} busy={busy === 'rate'} />
            </>
          )}
        </Card>

        {error ? <Banner text={error} /> : null}
        <Btn kind="outline" label={buddy ? `${other?.full_name ?? 'Saved'} saved as a commute buddy` : `Save ${other?.full_name ?? 'them'} as a commute buddy`} onPress={saveBuddy} disabled={buddy} />
        <Btn label="Done" onPress={onHome} />
      </ScrollView>
    </Screen>
  );
}
