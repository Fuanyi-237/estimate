import React from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import {
  Button,
  Card,
  Dialog,
  Divider,
  IconButton,
  List,
  Menu,
  Portal,
  SegmentedButtons,
  Text,
  TextInput,
} from 'react-native-paper';

import type { DocumentEditorProps } from '../navigation/types';
import type { Customer, Document, DocumentStatus, DocumentType, LineItem, Unit } from '../types';
import { NumericInput } from '../components/NumericInput';
import { debounce } from '../utils/debounce';
import {
  addLineItem,
  deleteLineItem,
  ensureLetterheads,
  getActiveLetterhead,
  getDocument,
  getNextDocumentNumber,
  listCustomers,
  listLineItems,
  listUnits,
  moveLineItem,
  updateDocument,
  updateLineItem,
} from '../db/repo';
import { formatMoney } from '../utils/money';
import { calcTotals, lineAmount } from '../utils/totals';
import { exportDocumentPdf } from '../utils/pdf';

type Scheduler = { (): void; cancel: () => void };

const CURRENCIES = ['XAF', 'XOF', 'EUR', 'USD', 'MAD', 'DZD', 'TND', 'NGN', 'GHS', 'KES', 'ZAR', 'GBP'];

export default function DocumentEditorScreen({ route, navigation }: DocumentEditorProps) {
  const { id } = route.params;

  const [doc, setDoc] = React.useState<Document | null>(null);
  const [items, setItems] = React.useState<LineItem[]>([]);
  const [units, setUnits] = React.useState<Unit[]>([]);
  const [customers, setCustomers] = React.useState<Customer[]>([]);

  const [unitPicker, setUnitPicker] = React.useState<{ itemId: number } | null>(null);
  const [customerPickerOpen, setCustomerPickerOpen] = React.useState(false);
  const [statusMenuOpen, setStatusMenuOpen] = React.useState(false);
  const [currencyMenuOpen, setCurrencyMenuOpen] = React.useState(false);
  const [currencyDialogOpen, setCurrencyDialogOpen] = React.useState(false);
  const [currencyText, setCurrencyText] = React.useState('');

  const pendingDocPatch = React.useRef<Partial<Document>>({});
  const pendingItemPatches = React.useRef(new Map<number, Partial<LineItem>>());

  const flushDocSave = React.useCallback(() => {
    const patch = pendingDocPatch.current;
    pendingDocPatch.current = {};
    if (Object.keys(patch).length === 0) return Promise.resolve();
    return updateDocument({ id, ...patch }).catch((e: any) => {
      Alert.alert('Save failed', e?.message ?? 'Unknown error');
    });
  }, [id]);

  const flushItemSaves = React.useCallback(() => {
    const patches = pendingItemPatches.current;
    pendingItemPatches.current = new Map();
    return Promise.all(
      [...patches].map(([itemId, patch]) =>
        updateLineItem({ id: itemId, ...patch }).catch((e: any) => {
          Alert.alert('Save failed', e?.message ?? 'Unknown error');
        })
      )
    ).then(() => undefined);
  }, []);

  const schedulersRef = React.useRef<{ doc: Scheduler; items: Scheduler } | null>(null);

  React.useEffect(() => {
    schedulersRef.current = {
      doc: debounce(() => void flushDocSave(), 500),
      items: debounce(() => void flushItemSaves(), 500),
    };
    return () => {
      schedulersRef.current?.doc.cancel();
      schedulersRef.current?.items.cancel();
      schedulersRef.current = null;
      void flushDocSave();
      void flushItemSaves();
    };
  }, [flushDocSave, flushItemSaves]);

  const load = React.useCallback(async () => {
    const [d, li, u, c] = await Promise.all([
      getDocument(id),
      listLineItems(id),
      listUnits(),
      listCustomers(),
    ]);
    setDoc(d);
    setItems(li);
    setUnits(u);
    setCustomers(c);
    if (d) navigation.setOptions({ title: d.number });
  }, [id, navigation]);

  useFocusEffect(
    React.useCallback(() => {
      void load();
      return () => {
        void flushDocSave();
        void flushItemSaves();
      };
    }, [load, flushDocSave, flushItemSaves])
  );

  if (!doc) {
    return (
      <View style={{ flex: 1, padding: 16, justifyContent: 'center' }}>
        <Text>Loading…</Text>
      </View>
    );
  }

  const totals = calcTotals(items, doc.taxRate, doc.discountRate);

  function patchDoc(patch: Partial<Document>) {
    setDoc((prev) => (prev ? { ...prev, ...patch } : prev));
    pendingDocPatch.current = { ...pendingDocPatch.current, ...patch };
    schedulersRef.current?.doc();
  }

  function patchItem(itemId: number, patch: Partial<LineItem>) {
    setItems((prev) => prev.map((x) => (x.id === itemId ? { ...x, ...patch } : x)));
    pendingItemPatches.current.set(itemId, { ...pendingItemPatches.current.get(itemId), ...patch });
    schedulersRef.current?.items();
  }

  async function changeType(t: DocumentType) {
    if (t === doc?.type) return;
    try {
      const number = await getNextDocumentNumber(t);
      patchDoc({ type: t, number });
    } catch {
      patchDoc({ type: t });
    }
  }

  async function onMoveItem(itemId: number, direction: -1 | 1) {
    try {
      await moveLineItem(id, itemId, direction);
      setItems(await listLineItems(id));
    } catch (e: any) {
      Alert.alert('Cannot reorder', e?.message ?? 'Unknown error');
    }
  }

  async function onAddItem() {
    const defaultUnit = units[0];
    if (!defaultUnit) {
      Alert.alert('No units found', 'Go to Units tab and add a unit.');
      return;
    }
    const newId = await addLineItem(id, {
      name: 'New item',
      qty: 1,
      unitId: defaultUnit.id,
      unitName: defaultUnit.name,
      unitPrice: 0,
      category: null,
    });
    setItems((prev) => [
      ...prev,
      {
        id: newId,
        documentId: id,
        name: 'New item',
        qty: 1,
        unitId: defaultUnit.id,
        unitName: defaultUnit.name,
        unitPrice: 0,
        category: null,
      },
    ]);
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 64 : 0}
    >
      <Portal>
        <Dialog visible={customerPickerOpen} onDismiss={() => setCustomerPickerOpen(false)}>
          <Dialog.Title>Select customer</Dialog.Title>
          <Dialog.ScrollArea style={{ paddingHorizontal: 0 }}>
            <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ paddingVertical: 8 }}>
              <List.Item
                title="None"
                onPress={() => {
                  setCustomerPickerOpen(false);
                  patchDoc({ customerId: null, customerName: null });
                }}
              />
              {customers.map((c) => (
                <List.Item
                  key={c.id}
                  title={c.name}
                  description={[c.phone, c.email].filter(Boolean).join(' • ')}
                  onPress={() => {
                    setCustomerPickerOpen(false);
                    patchDoc({ customerId: c.id, customerName: c.name });
                  }}
                />
              ))}
            </ScrollView>
          </Dialog.ScrollArea>
          <Dialog.Actions>
            <Button onPress={() => setCustomerPickerOpen(false)}>Close</Button>
          </Dialog.Actions>
        </Dialog>

        <Dialog visible={currencyDialogOpen} onDismiss={() => setCurrencyDialogOpen(false)}>
          <Dialog.Title>Custom currency</Dialog.Title>
          <Dialog.Content>
            <TextInput
              mode="outlined"
              label="Currency code"
              value={currencyText}
              onChangeText={setCurrencyText}
              autoCapitalize="characters"
              autoFocus
            />
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setCurrencyDialogOpen(false)}>Cancel</Button>
            <Button
              onPress={() => {
                const c = currencyText.trim().toUpperCase();
                if (c) patchDoc({ currency: c });
                setCurrencyDialogOpen(false);
              }}
            >
              Save
            </Button>
          </Dialog.Actions>
        </Dialog>

        <Dialog visible={!!unitPicker} onDismiss={() => setUnitPicker(null)}>
          <Dialog.Title>Select unit</Dialog.Title>
          <Dialog.ScrollArea style={{ paddingHorizontal: 0 }}>
            <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ paddingVertical: 8 }}>
              {units.map((u) => (
                <List.Item
                  key={u.id}
                  title={u.name}
                  description={u.isDefault ? 'Default' : undefined}
                  onPress={() => {
                    const targetId = unitPicker?.itemId;
                    setUnitPicker(null);
                    if (targetId) patchItem(targetId, { unitId: u.id, unitName: u.name });
                  }}
                />
              ))}
            </ScrollView>
          </Dialog.ScrollArea>
          <Dialog.Actions>
            <Button onPress={() => setUnitPicker(null)}>Close</Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>

      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 96 }}>
        <Card>
          <Card.Title title={doc.type === 'quote' ? 'Quote' : 'Invoice'} subtitle={doc.number} />
          <Card.Content style={{ gap: 10 }}>
            <SegmentedButtons
              value={doc.type}
              onValueChange={(v) => void changeType(v as DocumentType)}
              buttons={[
                { value: 'quote', label: 'Quote' },
                { value: 'invoice', label: 'Invoice' },
              ]}
            />

            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <Text variant="titleSmall">Customer</Text>
              <Button mode="outlined" onPress={() => setCustomerPickerOpen(true)}>
                {doc.customerName ? doc.customerName : 'Pick'}
              </Button>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <Text variant="titleSmall">Status</Text>
              <Menu
                visible={statusMenuOpen}
                onDismiss={() => setStatusMenuOpen(false)}
                anchor={
                  <Button mode="outlined" onPress={() => setStatusMenuOpen(true)}>
                    {doc.status}
                  </Button>
                }
              >
                {(['draft', 'sent', 'accepted', 'rejected'] as DocumentStatus[]).map((s) => (
                  <Menu.Item
                    key={s}
                    title={s.charAt(0).toUpperCase() + s.slice(1)}
                    onPress={() => {
                      setStatusMenuOpen(false);
                      patchDoc({ status: s });
                    }}
                  />
                ))}
              </Menu>
            </View>

            <View style={{ gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text variant="titleSmall">{doc.type === 'invoice' ? 'Due date' : 'Valid until'}</Text>
                <Text variant="bodyMedium">
                  {(doc.type === 'invoice' ? doc.dueDate : doc.validUntil) ?? 'None'}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                <Button
                  compact
                  mode={(doc.type === 'invoice' ? doc.dueDate : doc.validUntil) == null ? 'contained-tonal' : 'outlined'}
                  onPress={() =>
                    patchDoc(doc.type === 'invoice' ? { dueDate: null } : { validUntil: null })
                  }
                >
                  None
                </Button>
                {[7, 15, 30].map((days) => (
                  <Button
                    key={days}
                    compact
                    mode="outlined"
                    onPress={() => {
                      const dt = new Date();
                      dt.setDate(dt.getDate() + days);
                      const iso = dt.toISOString().slice(0, 10);
                      patchDoc(doc.type === 'invoice' ? { dueDate: iso } : { validUntil: iso });
                    }}
                  >
                    +{days}d
                  </Button>
                ))}
              </View>
            </View>

            {doc.type === 'invoice' ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text variant="titleSmall">Payment</Text>
                <Button mode={doc.paid ? 'contained' : 'outlined'} onPress={() => patchDoc({ paid: !doc.paid })}>
                  {doc.paid ? 'Paid' : 'Mark as paid'}
                </Button>
              </View>
            ) : null}

            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <Text variant="titleSmall">Currency</Text>
              <Menu
                visible={currencyMenuOpen}
                onDismiss={() => setCurrencyMenuOpen(false)}
                anchor={
                  <Button mode="outlined" onPress={() => setCurrencyMenuOpen(true)}>
                    {doc.currency}
                  </Button>
                }
              >
                {CURRENCIES.map((c) => (
                  <Menu.Item
                    key={c}
                    title={c}
                    onPress={() => {
                      setCurrencyMenuOpen(false);
                      patchDoc({ currency: c });
                    }}
                  />
                ))}
                <Divider />
                <Menu.Item
                  title="Custom…"
                  onPress={() => {
                    setCurrencyMenuOpen(false);
                    setCurrencyText(doc.currency);
                    setCurrencyDialogOpen(true);
                  }}
                />
              </Menu>
            </View>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <NumericInput
                mode="outlined"
                style={{ flex: 1 }}
                label="Tax %"
                value={doc.taxRate}
                onChange={(n) => patchDoc({ taxRate: n })}
              />
              <NumericInput
                mode="outlined"
                style={{ flex: 1 }}
                label="Discount %"
                value={doc.discountRate}
                onChange={(n) => patchDoc({ discountRate: n })}
              />
            </View>

            <TextInput
              mode="outlined"
              label="Notes"
              value={doc.notes ?? ''}
              onChangeText={(t) => patchDoc({ notes: t })}
              multiline
            />

            <Button
              mode="contained"
              icon="share-variant-outline"
              onPress={async () => {
                try {
                  await Promise.all([flushDocSave(), flushItemSaves()]);
                  await ensureLetterheads();
                  const [freshDoc, freshItems, letterhead] = await Promise.all([
                    getDocument(id),
                    listLineItems(id),
                    getActiveLetterhead(),
                  ]);
                  if (!freshDoc) return;
                  const customer =
                    freshDoc.customerId != null
                      ? customers.find((c) => c.id === freshDoc.customerId) ?? null
                      : null;
                  await exportDocumentPdf(freshDoc, freshItems, { letterhead, customer });
                } catch (e: any) {
                  Alert.alert('Export failed', e?.message ?? 'Unknown error');
                }
              }}
            >
              Export PDF
            </Button>
          </Card.Content>
        </Card>

        <Card>
          <Card.Title title="Items" />
          <Card.Content style={{ gap: 12 }}>
            {items.length === 0 ? <Text>No items yet. Add one.</Text> : null}

            {items.map((it, index) => (
              <ItemRow
                key={it.id}
                item={it}
                currency={doc.currency}
                isFirst={index === 0}
                isLast={index === items.length - 1}
                onMove={(dir) => void onMoveItem(it.id, dir)}
                onPickUnit={() => setUnitPicker({ itemId: it.id })}
                onChange={(patch) => patchItem(it.id, patch)}
                onDelete={async () => {
                  pendingItemPatches.current.delete(it.id);
                  await deleteLineItem(it.id);
                  setItems((prev) => prev.filter((x) => x.id !== it.id));
                }}
              />
            ))}

            <Divider />
            <View style={{ gap: 4 }}>
              <Text>Subtotal: {formatMoney(totals.subtotal, doc.currency)}</Text>
              <Text>Discount: -{formatMoney(totals.discount, doc.currency)}</Text>
              <Text>Tax: {formatMoney(totals.tax, doc.currency)}</Text>
              <Text variant="titleMedium">Total: {formatMoney(totals.total, doc.currency)}</Text>
            </View>
          </Card.Content>
        </Card>
      </ScrollView>

      <View
        style={{
          position: 'absolute',
          left: 16,
          right: 16,
          bottom: 16,
        }}
      >
        <Button mode="contained" icon="plus" onPress={onAddItem} contentStyle={{ height: 48 }}>
          Add item
        </Button>
      </View>
    </KeyboardAvoidingView>
  );
}

function ItemRow({
  item,
  currency,
  isFirst,
  isLast,
  onMove,
  onPickUnit,
  onChange,
  onDelete,
}: {
  item: LineItem;
  currency: string;
  isFirst: boolean;
  isLast: boolean;
  onMove: (direction: -1 | 1) => void;
  onPickUnit: () => void;
  onChange: (patch: Partial<LineItem>) => void;
  onDelete: () => Promise<void>;
}) {
  return (
    <Card mode="outlined">
      <Card.Content style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text variant="titleSmall">Line</Text>
          <View style={{ flexDirection: 'row' }}>
            <IconButton icon="arrow-up" accessibilityLabel="Move item up" disabled={isFirst} onPress={() => onMove(-1)} />
            <IconButton icon="arrow-down" accessibilityLabel="Move item down" disabled={isLast} onPress={() => onMove(1)} />
            <IconButton icon="delete-outline" accessibilityLabel="Delete item" onPress={() => void onDelete()} />
          </View>
        </View>

        <TextInput
          mode="outlined"
          label="Item name"
          value={item.name}
          onChangeText={(t) => onChange({ name: t })}
        />

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <NumericInput
            mode="outlined"
            style={{ flex: 1 }}
            label="Qty"
            value={item.qty}
            onChange={(n) => onChange({ qty: n })}
          />

          <Button
            style={{ alignSelf: 'flex-end' }}
            mode="outlined"
            onPress={onPickUnit}
          >
            {item.unitName}
          </Button>
        </View>

        <NumericInput
          mode="outlined"
          label={`Unit price (${currency})`}
          value={item.unitPrice}
          onChange={(n) => onChange({ unitPrice: n })}
        />

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <NumericInput
            mode="outlined"
            style={{ flex: 1 }}
            label="Discount %"
            value={item.discount ?? 0}
            onChange={(n) => onChange({ discount: n })}
          />
          <TextInput
            mode="outlined"
            style={{ flex: 1 }}
            label="Category (optional)"
            value={item.category ?? ''}
            onChangeText={(t) => onChange({ category: t || null })}
          />
        </View>

        <Text variant="bodySmall">Amount: {formatMoney(lineAmount(item), currency)}</Text>
      </Card.Content>
    </Card>
  );
}
