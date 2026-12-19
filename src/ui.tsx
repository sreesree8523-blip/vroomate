import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle } from 'react-native';

export const C = {
  navy: '#14214D',
  navyTint: '#E3E8F5',
  orange: '#E85D0C',
  orangeText: '#C2410C',
  orangeTint: '#FDE7DA',
  teal: '#0F6E5C',
  tealTint: '#DCEFEA',
  red: '#B42318',
  redTint: '#FDECEA',
  ink: '#101A3D',
  quiet: '#5B6662',
  line: '#D5D9D3',
  ground: '#F5F6F3',
  white: '#FFFFFF',
};

export function Screen({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  // paddingBottom keeps buttons clear of Android's on-screen navigation bar
  return <View style={[{ flex: 1, backgroundColor: C.ground, paddingTop: 44, paddingBottom: 48 }, style]}>{children}</View>;
}

export function Wordmark({ size = 22 }: { size?: number }) {
  return (
    <Text style={{ fontSize: size, fontWeight: '900', fontStyle: 'italic' }}>
      <Text style={{ color: C.navy }}>Vroo</Text>
      <Text style={{ color: C.orange }}>mate</Text>
    </Text>
  );
}

export function H1({ children }: { children: React.ReactNode }) {
  return <Text style={{ fontSize: 26, fontWeight: '800', color: C.ink }}>{children}</Text>;
}

export function Quiet({ children, style }: { children: React.ReactNode; style?: object }) {
  return <Text style={[{ fontSize: 13, color: C.quiet, lineHeight: 19 }, style]}>{children}</Text>;
}

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[{ backgroundColor: C.white, borderRadius: 16, padding: 14, gap: 10 }, style]}>{children}</View>;
}

type BtnProps = {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'outline' | 'teal' | 'danger' | 'link';
  busy?: boolean;
  disabled?: boolean;
};

export function Btn({ label, onPress, kind = 'primary', busy, disabled }: BtnProps) {
  const s = {
    primary: { bg: C.navy, fg: C.white, bd: C.navy },
    outline: { bg: C.white, fg: C.navy, bd: C.navy },
    teal: { bg: C.teal, fg: C.white, bd: C.teal },
    danger: { bg: C.red, fg: C.white, bd: C.red },
    link: { bg: 'transparent', fg: C.navy, bd: 'transparent' },
  }[kind];
  const off = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      onPress={off ? undefined : onPress}
      style={({ pressed }) => [
        styles.btn,
        { backgroundColor: s.bg, borderColor: s.bd, opacity: off ? 0.5 : pressed ? 0.85 : 1 },
      ]}
    >
      {busy ? <ActivityIndicator color={s.fg} /> : <Text style={{ color: s.fg, fontSize: 16, fontWeight: '700' }}>{label}</Text>}
    </Pressable>
  );
}

export function Chip({ label, on, onPress, tone = 'navy' }: { label: string; on: boolean; onPress: () => void; tone?: 'navy' | 'teal' }) {
  const col = tone === 'teal' ? C.teal : C.navy;
  const tint = tone === 'teal' ? C.tealTint : C.navyTint;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={{ minHeight: 44, flex: 1, borderRadius: 12, borderWidth: 2, borderColor: on ? col : C.line, backgroundColor: on ? tint : C.white, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 }}
    >
      <Text style={{ fontWeight: '700', fontSize: 14, color: on ? C.ink : C.quiet }}>{label}</Text>
    </Pressable>
  );
}

export function Field(props: TextInputProps & { label: string }) {
  const { label, ...rest } = props;
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontSize: 14, fontWeight: '700', color: C.ink }}>{label}</Text>
      <TextInput
        placeholderTextColor="#8A938F"
        {...rest}
        style={{ minHeight: 48, borderWidth: 2, borderColor: C.line, borderRadius: 12, paddingHorizontal: 12, fontSize: 16, color: C.ink, backgroundColor: C.white }}
      />
    </View>
  );
}

export function Banner({ text, tone = 'red' }: { text: string; tone?: 'red' | 'teal' | 'navy' }) {
  const m = { red: [C.redTint, '#5C1A12'], teal: [C.tealTint, '#1F4B40'], navy: [C.navyTint, C.ink] }[tone];
  return (
    <View accessibilityLiveRegion="polite" style={{ backgroundColor: m[0], borderRadius: 12, padding: 12 }}>
      <Text style={{ color: m[1], fontSize: 14, lineHeight: 20 }}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  btn: { minHeight: 52, borderRadius: 14, borderWidth: 2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
});
