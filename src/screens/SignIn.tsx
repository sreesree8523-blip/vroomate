import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { supabase, friendlyError } from '../supabase';
import { Banner, Btn, C, Chip, Field, H1, Quiet, Screen, Wordmark } from '../ui';

export default function SignIn() {
  const [mode, setMode] = useState<'signup' | 'signin'>('signup');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit() {
    setError('');
    const mail = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(mail)) return setError('Enter a valid email address.');
    if (password.length < 8) return setError('Use a password of at least 8 characters.');
    if (mode === 'signup' && name.trim().length < 2) return setError('Enter your name so riders know who you are.');
    setBusy(true);
    try {
      if (mode === 'signup') {
        const { error: e } = await supabase.auth.signUp({ email: mail, password, options: { data: { full_name: name.trim() } } });
        if (e) throw e;
      } else {
        const { error: e } = await supabase.auth.signInWithPassword({ email: mail, password });
        if (e) throw e;
      }
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }} keyboardShouldPersistTaps="handled">
          <Wordmark size={34} />
          <H1>{mode === 'signup' ? 'Join the friends test' : 'Welcome back'}</H1>
          <Quiet>Your Route. Your Ride. Your Mate. Hafeezpet → Mindspace beta.</Quiet>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Chip label="New here" on={mode === 'signup'} onPress={() => setMode('signup')} />
            <Chip label="I have an account" on={mode === 'signin'} onPress={() => setMode('signin')} />
          </View>
          {mode === 'signup' && <Field label="Your name" value={name} onChangeText={setName} placeholder="As your friends know you" autoCapitalize="words" />}
          <Field label="Email" value={email} onChangeText={setEmail} placeholder="name@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
          <Field label="Password" value={password} onChangeText={setPassword} placeholder="At least 8 characters" secureTextEntry autoComplete={mode === 'signup' ? 'new-password' : 'password'} />
          {error ? <Banner text={error} /> : null}
          <Btn label={mode === 'signup' ? 'Create account' : 'Sign in'} onPress={submit} busy={busy} />
          <Quiet style={{ textAlign: 'center', color: C.quiet }}>Friends test only. Your location is shared only with your ride partner, only during a trip.</Quiet>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
