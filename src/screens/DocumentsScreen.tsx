import React from 'react';
import { Alert, RefreshControl, ScrollView, View } from 'react-native';
import { Button, Card, Chip, Divider, FAB, Text, TextInput } from 'react-native-paper';
import { useFocusEffect, type NavigationProp } from '@react-navigation/native';

import type { DocumentsStackParamList } from '../navigation/types';
import { createDocument, deleteDocument, duplicateDocument, listDocuments } from '../db/repo';
import { formatMoney } from '../utils/money';
import type { Document, DocumentStatus, DocumentType } from '../types';

type TypeFilter = 'all' | DocumentType;

const STATUS_COLORS: Record<DocumentStatus, string> = {
  draft: '#64748b',
  sent: '#1d4ed8',
  accepted: '#15803d',
  rejected: '#b91c1c',
};

export default function DocumentsScreen({
  navigation,
}: {
  navigation: NavigationProp<DocumentsStackParamList>;
}) {
  const [docs, setDocs] = React.useState<Document[]>([]);
  const [refreshing, setRefreshing] = React.useState(false);
  const [fabOpen, setFabOpen] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const [typeFilter, setTypeFilter] = React.useState<TypeFilter>('all');

  const load = React.useCallback(async () => {
    const d = await listDocuments();
    setDocs(d);
  }, []);

  useFocusEffect(
    React.useCallback(() => {
      void load();
    }, [load])
  );

  const onRefresh = React.useCallback(async () => {
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  }, [load]);

  const q = query.trim().toLowerCase();
  const filtered = docs.filter((d) => {
    if (typeFilter !== 'all' && d.type !== typeFilter) return false;
    if (!q) return true;
    return (
      d.number.toLowerCase().includes(q) ||
      (d.customerName ?? '').toLowerCase().includes(q) ||
      (d.notes ?? '').toLowerCase().includes(q)
    );
  });

  const quoteCount = filtered.filter((d) => d.type === 'quote').length;
  const invoiceCount = filtered.length - quoteCount;
  const shownCurrency = filtered[0]?.currency ?? 'XAF';
  const sameCurrency = filtered.filter((d) => d.currency === shownCurrency);
  const shownTotal = sameCurrency.reduce((s, d) => s + (d.total ?? 0), 0);
  const outstanding = sameCurrency
    .filter((d) => d.type === 'invoice' && !d.paid)
    .reduce((s, d) => s + (d.total ?? 0), 0);

  async function onDuplicate(doc: Document) {
    try {
      const newId = await duplicateDocument(doc.id);
      if (newId != null) {
        navigation.navigate('DocumentEditor', { id: newId });
        await load();
      }
    } catch (e: any) {
      Alert.alert('Cannot duplicate', e?.message ?? 'Unknown error');
    }
  }

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 12 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        keyboardShouldPersistTaps="handled"
      >
        <TextInput
          mode="outlined"
          label="Search number, customer, notes"
          value={query}
          onChangeText={setQuery}
        />

        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(['all', 'quote', 'invoice'] as const).map((t) => (
            <Chip
              key={t}
              selected={typeFilter === t}
              onPress={() => setTypeFilter(t)}
            >
              {t === 'all' ? 'All' : t === 'quote' ? 'Quotes' : 'Invoices'}
            </Chip>
          ))}
        </View>

        {filtered.length > 0 ? (
          <Card>
            <Card.Content style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
              <View style={{ alignItems: 'center' }}>
                <Text variant="titleLarge">{filtered.length}</Text>
                <Text variant="bodySmall" style={{ color: '#666' }}>
                  {quoteCount} quote{quoteCount === 1 ? '' : 's'} · {invoiceCount} invoice
                  {invoiceCount === 1 ? '' : 's'}
                </Text>
              </View>
              <View style={{ alignItems: 'center' }}>
                <Text variant="titleLarge">{formatMoney(shownTotal, shownCurrency)}</Text>
                <Text variant="bodySmall" style={{ color: '#666' }}>
                  Shown total
                </Text>
              </View>
              <View style={{ alignItems: 'center' }}>
                <Text variant="titleLarge" style={{ color: outstanding > 0 ? '#b45309' : undefined }}>
                  {formatMoney(outstanding, shownCurrency)}
                </Text>
                <Text variant="bodySmall" style={{ color: '#666' }}>
                  Unpaid invoices
                </Text>
              </View>
            </Card.Content>
          </Card>
        ) : null}

        {filtered.length === 0 ? (
          <Card>
            <Card.Title
              title={docs.length === 0 ? 'Welcome' : 'No matches'}
              subtitle={docs.length === 0 ? 'Create your first quote or invoice' : 'Try a different search or filter'}
            />
            <Card.Content>
              <Text variant="bodyMedium">
                {docs.length === 0
                  ? 'Use the + button to create a document. Units are included on every item line.'
                  : null}
              </Text>
            </Card.Content>
          </Card>
        ) : null}

        {filtered.map((doc) => (
          <Card key={doc.id} onPress={() => navigation.navigate('DocumentEditor', { id: doc.id })}>
            <Card.Title
              title={`${doc.type === 'quote' ? 'Quote' : 'Invoice'} ${doc.number}`}
              subtitle={
                [
                  doc.customerName || 'No customer',
                  doc.type === 'invoice' && doc.paid ? 'Paid' : null,
                  doc.type === 'invoice' && doc.dueDate ? `Due ${doc.dueDate}` : null,
                  doc.type === 'quote' && doc.validUntil ? `Valid until ${doc.validUntil}` : null,
                ]
                  .filter(Boolean)
                  .join(' • ')
              }
              right={() => (
                <Chip style={{ marginRight: 12, backgroundColor: `${STATUS_COLORS[doc.status]}22` }} textStyle={{ color: STATUS_COLORS[doc.status] }}>
                  {doc.status}
                </Chip>
              )}
            />
            <Card.Content style={{ gap: 8 }}>
              <Text variant="bodySmall">
                {new Date(doc.createdAt).toLocaleString()}
                {doc.total != null ? `  •  ${formatMoney(doc.total, doc.currency)}` : ''}
              </Text>
              <Divider />
              <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'flex-end' }}>
                <Button
                  mode="text"
                  onPress={() => {
                    Alert.alert(
                      'Delete document?',
                      `${doc.type === 'quote' ? 'Quote' : 'Invoice'} ${doc.number} and its items will be permanently deleted.`,
                      [
                        { text: 'Cancel', style: 'cancel' },
                        {
                          text: 'Delete',
                          style: 'destructive',
                          onPress: async () => {
                            await deleteDocument(doc.id);
                            await load();
                          },
                        },
                      ]
                    );
                  }}
                >
                  Delete
                </Button>
                <Button mode="text" onPress={() => void onDuplicate(doc)}>
                  Duplicate
                </Button>
                <Button mode="contained" onPress={() => navigation.navigate('DocumentEditor', { id: doc.id })}>
                  Open
                </Button>
              </View>
            </Card.Content>
          </Card>
        ))}
      </ScrollView>

      <FAB.Group
        open={fabOpen}
        visible
        icon="plus"
        actions={[
          {
            icon: 'file-document-outline',
            label: 'New Quote',
            onPress: async () => {
              const id = await createDocument('quote');
              navigation.navigate('DocumentEditor', { id });
            },
          },
          {
            icon: 'receipt-text-outline',
            label: 'New Invoice',
            onPress: async () => {
              const id = await createDocument('invoice');
              navigation.navigate('DocumentEditor', { id });
            },
          },
        ]}
        onStateChange={({ open }) => setFabOpen(open)}
        style={{ position: 'absolute' }}
      />
    </View>
  );
}
