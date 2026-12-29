import React from 'react';
import { Alert, Image, Pressable, ScrollView, View } from 'react-native';
import { Button, Card, Chip, Divider, IconButton, Text, TextInput } from 'react-native-paper';
import { useFocusEffect } from '@react-navigation/native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';

import LetterheadPreview from '../components/LetterheadPreview';
import {
  deleteLetterhead,
  ensureLetterheads,
  exportBackup,
  getActiveLetterheadId,
  getDefaultCurrency,
  getLetterheads,
  importBackup,
  setActiveLetterhead,
  setDefaultCurrency,
  upsertLetterhead,
} from '../db/repo';
import type { Letterhead, LetterheadTemplate } from '../types';

const CURRENCIES = ['XAF', 'XOF', 'EUR', 'USD', 'MAD', 'DZD', 'TND', 'NGN', 'GHS', 'KES', 'ZAR', 'GBP'];

const TEMPLATES: { id: LetterheadTemplate; label: string; blurb: string }[] = [
  { id: 'classic', label: 'Classic', blurb: 'Centered, double rule' },
  { id: 'modern', label: 'Modern', blurb: 'Accent bar, split layout' },
  { id: 'minimal', label: 'Minimal', blurb: 'Clean lines, no color' },
  { id: 'elegant', label: 'Elegant', blurb: 'Serif, formal spacing' },
];

const ACCENT_COLORS = [
  '#1e3a8a',
  '#0f766e',
  '#166534',
  '#7f1d1d',
  '#6d28d9',
  '#b45309',
  '#be185d',
  '#111827',
];

function blankLetterhead(): Letterhead {
  return {
    id: `lh-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    name: '',
    template: 'classic',
    businessName: '',
    tagline: '',
    phone: '',
    email: '',
    address: '',
    accentColor: '#1e3a8a',
  };
}

export default function SettingsScreen() {
  const [letterheads, setLetterheads] = React.useState<Letterhead[]>([]);
  const [activeId, setActiveId] = React.useState('');
  const [editing, setEditing] = React.useState<Letterhead | null>(null);
  const [defaultCurrency, setDefaultCurrencyText] = React.useState('XAF');
  const [currencyPickerOpen, setCurrencyPickerOpen] = React.useState(false);
  const [logoBusy, setLogoBusy] = React.useState(false);

  const load = React.useCallback(async () => {
    await ensureLetterheads();
    const [list, active, c] = await Promise.all([
      getLetterheads(),
      getActiveLetterheadId(),
      getDefaultCurrency(),
    ]);
    setLetterheads(list);
    setActiveId(active || list[0]?.id || '');
    setDefaultCurrencyText(c);
  }, []);

  useFocusEffect(
    React.useCallback(() => {
      void load();
    }, [load])
  );

  function startEdit(lh: Letterhead) {
    setEditing({ ...lh });
  }

  async function pickLogo() {
    if (!editing) return;
    setLogoBusy(true);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [3, 1],
        quality: 0.9,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const manipulated = await ImageManipulator.manipulateAsync(
        result.assets[0].uri,
        [{ resize: { width: 480 } }],
        { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG, base64: true }
      );
      if (manipulated.base64) {
        setEditing((e) => (e ? { ...e, logo: `data:image/jpeg;base64,${manipulated.base64}` } : e));
      }
    } catch (e: any) {
      Alert.alert('Logo failed', e?.message ?? 'Could not process the image.');
    } finally {
      setLogoBusy(false);
    }
  }

  async function saveLetterhead() {
    if (!editing) return;
    try {
      const cleaned: Letterhead = {
        ...editing,
        name: editing.name.trim() || editing.businessName?.trim() || 'Letterhead',
        businessName: editing.businessName?.trim() || null,
        tagline: editing.tagline?.trim() || null,
        phone: editing.phone?.trim() || null,
        email: editing.email?.trim() || null,
        address: editing.address?.trim() || null,
      };
      await upsertLetterhead(cleaned);
      if (!activeId) await setActiveLetterhead(cleaned.id);
      setEditing(null);
      await load();
    } catch (e: any) {
      Alert.alert('Save failed', e?.message ?? 'Unknown error');
    }
  }

  async function removeLetterhead(id: string) {
    Alert.alert('Delete letterhead?', 'Documents already exported are not affected.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteLetterhead(id);
            if (editing?.id === id) setEditing(null);
            await load();
          } catch (e: any) {
            Alert.alert('Delete failed', e?.message ?? 'Unknown error');
          }
        },
      },
    ]);
  }

  async function selectActive(id: string) {
    try {
      await setActiveLetterhead(id);
      setActiveId(id);
    } catch (e: any) {
      Alert.alert('Failed', e?.message ?? 'Unknown error');
    }
  }

  async function saveCurrency() {
    try {
      await setDefaultCurrency(defaultCurrency);
      Alert.alert('Saved', 'Default currency updated.');
    } catch (e: any) {
      Alert.alert('Save failed', e?.message ?? 'Unknown error');
    }
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled">
      <Card>
        <Card.Title
          title="Letterheads"
          subtitle="Pick a design and details shown at the top of exported PDFs"
        />
        <Card.Content style={{ gap: 10 }}>
          {letterheads.map((lh) => {
            const isActive = lh.id === activeId;
            const templateLabel = TEMPLATES.find((t) => t.id === lh.template)?.label ?? lh.template;
            return (
              <View
                key={lh.id}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  borderWidth: 1,
                  borderColor: isActive ? '#1e3a8a' : '#e5e7eb',
                  borderRadius: 10,
                  padding: 8,
                  gap: 8,
                }}
              >
                <IconButton
                  icon={isActive ? 'radiobox-marked' : 'radiobox-blank'}
                  size={22}
                  onPress={() => void selectActive(lh.id)}
                  accessibilityLabel={isActive ? 'Active letterhead' : 'Set as active letterhead'}
                />
                <View style={{ flex: 1 }}>
                  <Text variant="titleSmall">{lh.name}</Text>
                  <Text variant="bodySmall" style={{ color: '#666' }}>
                    {templateLabel}
                    {lh.businessName ? ` · ${lh.businessName}` : ''}
                  </Text>
                </View>
                {isActive ? <Chip compact mode="flat">Active</Chip> : null}
                <IconButton icon="pencil-outline" size={20} onPress={() => startEdit(lh)} accessibilityLabel="Edit letterhead" />
                <IconButton icon="delete-outline" size={20} onPress={() => void removeLetterhead(lh.id)} accessibilityLabel="Delete letterhead" />
              </View>
            );
          })}
          <Button
            mode="outlined"
            icon="plus"
            onPress={() => {
              setEditing(blankLetterhead());
            }}
          >
            New letterhead
          </Button>
        </Card.Content>
      </Card>

      {editing ? (
        <Card>
          <Card.Title title={letterheads.some((l) => l.id === editing.id) ? 'Edit letterhead' : 'New letterhead'} />
          <Card.Content style={{ gap: 12 }}>
            <Text variant="titleSmall">Template</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {TEMPLATES.map((t) => {
                const selected = editing.template === t.id;
                return (
                  <View key={t.id} style={{ width: '48%', gap: 4 }}>
                    <Pressable
                      onPress={() => setEditing((e) => (e ? { ...e, template: t.id } : e))}
                      style={{
                        borderWidth: 2,
                        borderColor: selected ? '#1e3a8a' : '#e5e7eb',
                        borderRadius: 10,
                        overflow: 'hidden',
                      }}
                    >
                      <LetterheadPreview template={t.id} accentColor={editing.accentColor} compact />
                    </Pressable>
                    <Text variant="labelMedium" style={{ textAlign: 'center' }}>
                      {t.label}
                    </Text>
                  </View>
                );
              })}
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1 }}>
                {editing.logo ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View
                      style={{
                        width: 64,
                        height: 40,
                        borderRadius: 6,
                        backgroundColor: '#f1f5f9',
                        alignItems: 'center',
                        justifyContent: 'center',
                        overflow: 'hidden',
                      }}
                    >
                      <Image source={{ uri: editing.logo }} style={{ width: 64, height: 40 }} resizeMode="contain" />
                    </View>
                    <Text variant="bodySmall" style={{ color: '#666' }}>
                      Logo set
                    </Text>
                  </View>
                ) : (
                  <Text variant="bodySmall" style={{ color: '#666' }}>
                    No logo — optional
                  </Text>
                )}
              </View>
              <View style={{ flexDirection: 'row', gap: 4 }}>
                <Button mode="outlined" compact loading={logoBusy} onPress={() => void pickLogo()}>
                  {editing.logo ? 'Change' : 'Add logo'}
                </Button>
                {editing.logo ? (
                  <Button mode="text" compact onPress={() => setEditing((e) => (e ? { ...e, logo: null } : e))}>
                    Remove
                  </Button>
                ) : null}
              </View>
            </View>

            <TextInput
              mode="outlined"
              label="Letterhead name"
              placeholder="e.g. Main office, Shop front"
              value={editing.name}
              onChangeText={(t) => setEditing((e) => (e ? { ...e, name: t } : e))}
            />
            <TextInput
              mode="outlined"
              label="Business name"
              placeholder="Shown large on the PDF"
              value={editing.businessName ?? ''}
              onChangeText={(t) => setEditing((e) => (e ? { ...e, businessName: t } : e))}
            />
            <TextInput
              mode="outlined"
              label="Tagline (optional)"
              value={editing.tagline ?? ''}
              onChangeText={(t) => setEditing((e) => (e ? { ...e, tagline: t } : e))}
            />
            <TextInput
              mode="outlined"
              label="Phone"
              value={editing.phone ?? ''}
              onChangeText={(t) => setEditing((e) => (e ? { ...e, phone: t } : e))}
              keyboardType="phone-pad"
            />
            <TextInput
              mode="outlined"
              label="Email"
              value={editing.email ?? ''}
              onChangeText={(t) => setEditing((e) => (e ? { ...e, email: t } : e))}
              keyboardType="email-address"
            />
            <TextInput
              mode="outlined"
              label="Address"
              value={editing.address ?? ''}
              onChangeText={(t) => setEditing((e) => (e ? { ...e, address: t } : e))}
              multiline
            />

            {(editing.template === 'modern' || editing.template === 'elegant' || editing.template === 'classic') && (
              <>
                <Text variant="titleSmall">Accent color</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                  {ACCENT_COLORS.map((c) => {
                    const selected = editing.accentColor === c;
                    return (
                      <Pressable
                        key={c}
                        onPress={() => setEditing((e) => (e ? { ...e, accentColor: c } : e))}
                        accessibilityLabel={`Accent color ${c}`}
                        style={{
                          width: 32,
                          height: 32,
                          borderRadius: 16,
                          backgroundColor: c,
                          borderWidth: selected ? 3 : 1,
                          borderColor: selected ? '#0f172a' : '#cbd5e1',
                        }}
                      />
                    );
                  })}
                </View>
              </>
            )}

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button mode="contained" style={{ flex: 1 }} onPress={() => void saveLetterhead()}>
                Save letterhead
              </Button>
              <Button mode="outlined" onPress={() => setEditing(null)}>
                Cancel
              </Button>
            </View>
          </Card.Content>
        </Card>
      ) : null}

      <Card>
        <Card.Title title="Defaults" />
        <Card.Content style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <Text variant="titleSmall">Default currency</Text>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <Text variant="titleMedium">{defaultCurrency}</Text>
              <Button mode="outlined" onPress={() => setCurrencyPickerOpen((v) => !v)}>
                Change
              </Button>
            </View>
          </View>
          {currencyPickerOpen ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {CURRENCIES.map((c) => (
                <Button
                  key={c}
                  mode={c === defaultCurrency ? 'contained' : 'outlined'}
                  compact
                  onPress={() => {
                    setDefaultCurrencyText(c);
                    setCurrencyPickerOpen(false);
                  }}
                >
                  {c}
                </Button>
              ))}
            </View>
          ) : null}
          <Divider />
          <Text variant="bodySmall">Used for new documents. Existing documents keep their currency.</Text>
        </Card.Content>
      </Card>

      <Card>
        <Card.Title title="Data" subtitle="Backup and restore everything stored on this device" />
        <Card.Content style={{ gap: 10 }}>
          <Text variant="bodySmall">
            Export saves all documents, customers, units, letterheads and settings to a JSON file you can share or
            keep safe. Import replaces ALL current data with the backup contents.
          </Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button
              mode="outlined"
              icon="export-variant"
              style={{ flex: 1 }}
              onPress={() => void exportData()}
            >
              Export backup
            </Button>
            <Button
              mode="outlined"
              icon="import-variant"
              style={{ flex: 1 }}
              onPress={() => void importData()}
            >
              Import backup
            </Button>
          </View>
        </Card.Content>
      </Card>

      <Button mode="contained" icon="content-save-outline" onPress={() => void saveCurrency()}>
        Save settings
      </Button>
    </ScrollView>
  );

  async function exportData() {
    try {
      const json = await exportBackup();
      const uri = `${FileSystem.cacheDirectory}smartquote-backup-${Date.now()}.json`;
      await FileSystem.writeAsStringAsync(uri, json);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri);
      } else {
        Alert.alert('Export ready', `Backup saved to ${uri}`);
      }
    } catch (e: any) {
      Alert.alert('Export failed', e?.message ?? 'Unknown error');
    }
  }

  async function importData() {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/json', '*/*'],
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const json = await FileSystem.readAsStringAsync(result.assets[0].uri);
      Alert.alert(
        'Import backup?',
        'This will permanently replace ALL current data (documents, customers, units, letterheads, settings) with the backup contents.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Import',
            style: 'destructive',
            onPress: async () => {
              try {
                await importBackup(json);
                await load();
                Alert.alert('Import complete', 'All data was restored from the backup.');
              } catch (e: any) {
                Alert.alert('Import failed', e?.message ?? 'Unknown error');
              }
            },
          },
        ]
      );
    } catch (e: any) {
      Alert.alert('Import failed', e?.message ?? 'Unknown error');
    }
  }
}
