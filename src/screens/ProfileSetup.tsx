import React, { useState } from 'react';
import { ScrollView, Switch, Text, View } from 'react-native';
import { Profile, supabase, friendlyError } from '../supabase';
import { Banner, Btn, C, Card, Chip, Field, H1, Quiet, Screen } from '../ui';

export default function ProfileSetup({ profile, onSaved, onBack }: { profile: Profile; onSaved: (p: Profile) => void; onBack?: () => void }) {
  const [name, setName] = useState(profile.full_name ?? '');
  const [upi, setUpi] = useState(profile.upi_id ?? '');
  const [vehicle, setVehicle] = useState<'none' | 'car' | 'bike'>(profile.vehicle_type ?? 'none');
  const [desc, setDesc] = useState(profile.vehicle_desc ?? '');
  const [helmet, setHelmet] = useState(profile.spare_helmet);
  const [contact, setContact] = useState(profile.trusted_contact_phone ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    setError('');
    if (name.trim().length < 2) return setError('Enter your name.');
    if (upi && !/^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(upi.trim())) return setError('That UPI ID looks wrong. It should look like name@okicici.');
    if (vehicle === 'car' && !upi.trim()) return setError('Car hosts need a UPI ID so riders can pay their cost share.');
    if (vehicle !== 'none' && desc.trim().length < 3) return setError('Describe your vehicle so riders can spot it, e.g. "White hatchback".');
    if (contact && !/^[+\d][\d\s-]{8,}$/.test(contact.trim())) return setError('Enter the trusted contact as a phone number.');
    setBusy(true);
    const patch = {
      full_name: name.trim(),
      upi_id: upi.trim() || null,
      vehicle_type: vehicle === 'none' ? null : vehicle,
      vehicle_desc: vehicle === 'none' ? null : desc.trim(),
      spare_helmet: vehicle === 'bike' ? helmet : false,
      trusted_contact_phone: contact.trim() || null,
    };
    const { data, error: e } = await supabase.from('profiles').update(patch).eq('id', profile.id).select().single();
    setBusy(false);
    if (e) return setError(friendlyError(e));
    onSaved(data as Profile);
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }} keyboardShouldPersistTaps="handled">
        {onBack ? <Btn kind="link" label="← Back" onPress={onBack} /> : null}
        <H1>Your profile</H1>
        <Quiet>Riders and hosts see your name and vehicle. Only your ride partner sees your location, and only during a trip.</Quiet>
        <Field label="Your name" value={name} onChangeText={setName} autoCapitalize="words" />
        <Field label="UPI ID (to receive cost shares)" value={upi} onChangeText={setUpi} placeholder="name@okicici" autoCapitalize="none" />
        <Card>
          <Text style={{ fontWeight: '700', fontSize: 14, color: C.ink }}>Do you drive to work?</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Chip label="No" on={vehicle === 'none'} onPress={() => setVehicle('none')} />
            <Chip label="Car" on={vehicle === 'car'} onPress={() => setVehicle('car')} />
            <Chip label="Bike" on={vehicle === 'bike'} onPress={() => setVehicle('bike')} />
          </View>
          {vehicle !== 'none' && <Field label="Vehicle, as riders will see it" value={desc} onChangeText={setDesc} placeholder={vehicle === 'car' ? 'White hatchback' : 'Black Activa'} />}
          {vehicle === 'bike' && (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 }}>
              <Text style={{ fontSize: 14, color: C.ink }}>I carry a spare helmet</Text>
              <Switch value={helmet} onValueChange={setHelmet} accessibilityLabel="I carry a spare helmet" />
            </View>
          )}
          {vehicle === 'bike' && <Quiet>Bike rides are free during the beta. No money changes hands.</Quiet>}
        </Card>
        <Field label="Trusted contact phone (for SOS)" value={contact} onChangeText={setContact} placeholder="+91 98xxx xxxxx" keyboardType="phone-pad" />
        {error ? <Banner text={error} /> : null}
        <Btn label="Save" onPress={save} busy={busy} />
      </ScrollView>
    </Screen>
  );
}
