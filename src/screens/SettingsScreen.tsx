import React from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { Button, Card, Divider, Text, TextInput } from 'react-native-paper';
import { useFocusEffect } from '@react-navigation/native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';

import {
  exportBackup,
  getBusinessProfile,
  getDefaultCurrency,
  importBackup,
  saveBusinessProfile,
  setDefaultCurrency,
} from '../db/repo';
import type { BusinessProfile } from '../types';

const CURRENCIES = ['XAF', 'XOF', 'EUR', 'USD', 'MAD', 'DZD', 'TND', 'NGN', 'GHS', 'KES', 'ZAR', 'GBP'];

export default function SettingsScreen() {
  const [profile, setProfile] = React.useState<BusinessProfile>({});
  const [defaultCurrency, setDefaultCurrencyText] = React.useState('XAF');
  const [currencyPickerOpen, setCurrencyPickerOpen] = React.useState(false);

  const load = React.useCallback(async () => {
    const [p, c] = await Promise.all([getBusinessProfile(), getDefaultCurrency()]);
    setProfile(p);
    setDefaultCurrencyText(c);
  }, []);

  useFocusEffect(
    React.useCallback(() => {
      void load();
    }, [load])
  );

  async function save() {
    try {
      await saveBusinessProfile({
        name: profile.name?.trim() || null,
        phone: profile.phone?.trim() || null,
        email: profile.email?.trim() || null,
        address: profile.address?.trim() || null,
      });
      await setDefaultCurrency(defaultCurrency);
      Alert.alert('Saved', 'Business profile updated.');
    } catch (e: any) {
      Alert.alert('Save failed', e?.message ?? 'Unknown error');
    }
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled">
      <Card>
        <Card.Title title="Business profile" subtitle="Shown on exported PDFs" />
        <Card.Content style={{ gap: 10 }}>
          <TextInput
            mode="outlined"
            label="Business name"
            value={profile.name ?? ''}
            onChangeText={(t) => setProfile((p) => ({ ...p, name: t }))}
          />
          <TextInput
            mode="outlined"
            label="Phone"
            value={profile.phone ?? ''}
            onChangeText={(t) => setProfile((p) => ({ ...p, phone: t }))}
            keyboardType="phone-pad"
          />
          <TextInput
            mode="outlined"
            label="Email"
            value={profile.email ?? ''}
            onChangeText={(t) => setProfile((p) => ({ ...p, email: t }))}
            keyboardType="email-address"
          />
          <TextInput
            mode="outlined"
            label="Address"
            value={profile.address ?? ''}
            onChangeText={(t) => setProfile((p) => ({ ...p, address: t }))}
            multiline
          />
        </Card.Content>
      </Card>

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
            Export saves all documents, customers, units and settings to a JSON file you can share or keep safe.
            Import replaces ALL current data with the backup contents.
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

      <Button mode="contained" icon="content-save-outline" onPress={() => void save()}>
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
        'This will permanently replace ALL current data (documents, customers, units, settings) with the backup contents.',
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
