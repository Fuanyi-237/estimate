import React from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { Button, Card, Divider, IconButton, Text, TextInput } from 'react-native-paper';
import { useFocusEffect } from '@react-navigation/native';

import { deleteCustomer, listCustomers, upsertCustomer } from '../db/repo';
import type { Customer } from '../types';

export default function CustomersScreen() {
  const [customers, setCustomers] = React.useState<Customer[]>([]);
  const [editingId, setEditingId] = React.useState<number | null>(null);
  const [name, setName] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [email, setEmail] = React.useState('');

  const load = React.useCallback(async () => {
    const c = await listCustomers();
    setCustomers(c);
  }, []);

  useFocusEffect(
    React.useCallback(() => {
      void load();
    }, [load])
  );

  function resetForm() {
    setEditingId(null);
    setName('');
    setPhone('');
    setEmail('');
  }

  function startEdit(c: Customer) {
    setEditingId(c.id);
    setName(c.name);
    setPhone(c.phone ?? '');
    setEmail(c.email ?? '');
  }

  async function save() {
    const trimmed = name.trim();
    if (!trimmed) return;
    try {
      await upsertCustomer({
        id: editingId ?? undefined,
        name: trimmed,
        phone: phone.trim() || null,
        email: email.trim() || null,
      });
      resetForm();
      await load();
    } catch (e: any) {
      Alert.alert('Cannot save customer', e?.message ?? 'Unknown error');
    }
  }

  function confirmDelete(c: Customer) {
    Alert.alert('Delete customer?', `"${c.name}" will be removed. Documents keep the name as a snapshot.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteCustomer(c.id);
            if (editingId === c.id) resetForm();
            await load();
          } catch (e: any) {
            Alert.alert('Cannot delete customer', e?.message ?? 'Unknown error');
          }
        },
      },
    ]);
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled">
      <Card>
        <Card.Title
          title={editingId ? 'Edit customer' : 'Customers'}
          subtitle={editingId ? 'Update the selected customer' : 'Saved on device'}
        />
        <Card.Content style={{ gap: 8 }}>
          <TextInput label="Name" value={name} onChangeText={setName} />
          <TextInput label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
          <TextInput label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button mode="contained" style={{ flex: 1 }} onPress={() => void save()}>
              {editingId ? 'Update customer' : 'Add customer'}
            </Button>
            {editingId ? (
              <Button mode="outlined" onPress={resetForm}>
                Cancel
              </Button>
            ) : null}
          </View>
        </Card.Content>
      </Card>

      <Card>
        <Card.Title title="Saved customers" />
        <Card.Content style={{ gap: 10 }}>
          {customers.length === 0 ? <Text>No customers yet.</Text> : null}
          {customers.map((c) => (
            <View key={c.id} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Text variant="titleMedium">{c.name}</Text>
                {c.phone ? <Text variant="bodySmall">{c.phone}</Text> : null}
                {c.email ? <Text variant="bodySmall">{c.email}</Text> : null}
              </View>
              <IconButton icon="pencil-outline" accessibilityLabel={`Edit ${c.name}`} onPress={() => startEdit(c)} />
              <IconButton icon="delete-outline" accessibilityLabel={`Delete ${c.name}`} onPress={() => confirmDelete(c)} />
            </View>
          ))}
          <Divider />
          <Text variant="bodySmall">Tip: In the editor, you can pick one of these customers.</Text>
        </Card.Content>
      </Card>
    </ScrollView>
  );
}
