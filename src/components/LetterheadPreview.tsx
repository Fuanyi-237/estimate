import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from 'react-native-paper';

import type { LetterheadTemplate } from '../types';

const BAR = '#cbd5e1';
const INK = '#0f172a';
const MUTED = '#64748b';

// Simplified visual mock of each PDF letterhead template, used in the
// template picker so users can see the design before applying it.
export default function LetterheadPreview({
  template,
  accentColor,
  compact = false,
}: {
  template: LetterheadTemplate;
  accentColor?: string | null;
  compact?: boolean;
}) {
  const theme = useTheme();
  const accent = accentColor || '#1e3a8a';
  const surface = theme.dark ? '#1e293b' : '#ffffff';
  const border = theme.dark ? '#334155' : BAR;

  const line = (w: string | number, color = border, h = 4) => (
    <View style={{ width: w as any, height: h, borderRadius: h / 2, backgroundColor: color, marginVertical: 2 }} />
  );

  let body: React.ReactNode;
  switch (template) {
    case 'modern':
      body = (
        <View style={{ borderTopWidth: 5, borderTopColor: accent, paddingTop: 8 }}>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              {line('70%', accent, 7)}
              {line('45%', MUTED)}
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              {line(34, accent, 8)}
              {line(28, MUTED)}
            </View>
          </View>
        </View>
      );
      break;
    case 'minimal':
      body = (
        <View>
          <View style={[styles.row, { borderBottomWidth: 1.5, borderBottomColor: INK, paddingBottom: 8 }]}>
            <View>
              {line('65%', INK, 6)}
              {line('40%', MUTED)}
            </View>
            <View style={{ alignItems: 'flex-end' }}>{line(30, MUTED)}{line(24, MUTED)}</View>
          </View>
          {line('55%', INK, 8)}
          {line('35%', MUTED)}
        </View>
      );
      break;
    case 'elegant':
      body = (
        <View style={{ alignItems: 'center' }}>
          {line(26, MUTED, 6)}
          {line('60%', INK, 5)}
          {line('45%', MUTED)}
          <View style={{ flexDirection: 'row', gap: 3, marginTop: 6 }}>
            <View style={{ width: 40, height: 1, backgroundColor: accent }} />
            <View style={{ width: 40, height: 1, backgroundColor: accent }} />
          </View>
          {line('35%', MUTED)}
        </View>
      );
      break;
    case 'classic':
    default:
      body = (
        <View style={{ alignItems: 'center' }}>
          {line(26, MUTED, 6)}
          {line('60%', INK, 7)}
          {line('45%', MUTED)}
          <View style={{ width: '100%', borderTopWidth: 3, borderBottomWidth: 1, borderColor: accent, marginTop: 8 }} />
          {line('40%', INK, 8)}
          {line('30%', MUTED)}
        </View>
      );
  }

  return (
    <View style={[styles.card, { backgroundColor: surface, borderColor: border }, compact && styles.compact]}>
      {body}
      {!compact && <Text style={[styles.caption, { color: MUTED }]}>Letterhead preview</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    gap: 2,
    flex: 1,
  },
  compact: { padding: 10 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  caption: { fontSize: 10, marginTop: 8, textAlign: 'center' },
});
