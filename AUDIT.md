# SmartQuote — Audit Checklist

Audit of the Expo / React Native quoting app (`smartquote/`). Status legend: `[ ]` open, `[x]` fixed.

## Critical bugs

- [x] **`updateDocument` wipes customer + notes on partial updates** — FIXED: both `updateDocument` and `updateLineItem` now build dynamic `SET` clauses and only write fields present in the patch (`undefined` = untouched, `null` = explicit clear). `src/db/repo.ts`
- [x] **Same bug in `updateLineItem` for `category`** — FIXED (same change).
- [x] **Decimals impossible to type** — FIXED: new `NumericInput` component uses `decimal-pad`, keeps raw text while typing, parses on change, normalizes on blur, and ignores empty input instead of coercing to `0`. `src/components/NumericInput.tsx`
- [x] **DB write per keystroke** — FIXED: doc/item patches are merged into pending refs and flushed by a 500 ms debounce; pending saves also flush on screen blur, unmount, and before PDF export. `src/screens/DocumentEditorScreen.tsx`, `src/utils/debounce.ts`

## Data integrity

- [x] **Delete document has no confirmation** — FIXED: destructive `Alert.alert` confirmation added. `src/screens/DocumentsScreen.tsx`
- [x] **Document numbers can collide** — FIXED: `nextDocumentNumber()` checks existing numbers and appends `-2`, `-3`, … on collision; shared by create + duplicate.
- [x] **Changing type doesn't renumber** — FIXED: toggling Quote↔Invoice generates a fresh number with the correct prefix via `getNextDocumentNumber`.
- [x] **Foreign keys declared but not enforced** — FIXED: `PRAGMA foreign_keys = ON` added; `deleteUnit` surfaces a "cannot delete, in use" alert; `deleteCustomer` unlinks documents first.
- [x] **No schema versioning/migrations** — FIXED (minimal): `migrate()` in `initDb` adds missing columns via `PRAGMA table_info` + `ALTER TABLE`. Enough for additive changes; a versioned migration runner is still advisable as the schema grows.
- [x] **Duplicate customers allowed** — FIXED: `upsertCustomer` rejects case-insensitive name duplicates before insert/update.

## Missing features

- [x] **Status workflow is dead code** — FIXED: status `Menu` picker (draft/sent/accepted/rejected) added to the document editor.
- [x] **Customer edit not implemented** — FIXED: edit mode in the customer form (pencil populates fields, Update/Cancel), plus delete with confirmation (documents keep the name snapshot, `customer_id` unlinked).
- [x] **No document list utilities** — FIXED: search (number/customer/notes), All/Quotes/Invoices filter chips, computed total + paid/due-date shown on cards.
- [x] **No duplicate/copy document** — FIXED: "Duplicate" button copies doc + all line items as a new draft with a fresh unique number.
- [x] **Line-item reorder** — FIXED: up/down arrows per row; persisted via new `sort_order` column (migrated, backfilled from `id`).
- [x] **Per-line discount** — FIXED: `discount` column + per-item "Discount %" field; `lineAmount()` applies it before doc-level discount; shown as a PDF column.
- [x] **`category` column exists but has no UI** — FIXED: "Category (optional)" text field per item, rendered under the item name on the PDF.
- [x] **Invoice lacks invoice features** — FIXED: due date + paid toggle; quotes get "Valid until" (`valid_until` column) with the same quick-date chips; both appear on PDF and document cards.
- [x] **PDF has no seller identity** — FIXED: new `settings` table + Settings tab store a business profile (name/phone/email/address) rendered at the top of exported PDFs; customer phone/email now included too. `src/utils/pdf.ts`, `src/screens/SettingsScreen.tsx`
- [x] **Currency is free text** — FIXED: picker Menu with common currencies + "Custom…" dialog; default currency for new docs configurable in Settings.
- [x] **`formatMoney()` is dead code** — FIXED: now used for all in-app totals/amounts.
- [x] **No settings screen** — FIXED: new Settings tab (business profile + default currency).
- [x] **No backup/export/import** — FIXED: Settings → Data card exports all tables to a timestamped JSON (share sheet) and imports a backup with replace-all confirmation. `exportBackup`/`importBackup` in repo, `expo-document-picker` added.
- [ ] **`expo start --web` broken by design** — `expo-sqlite` has no web support.

## Not properly done / code quality

- [x] **`@expo/vector-icons` used but not declared** — FIXED: added `@expo/vector-icons@15.1.1` to `package.json` (matches Expo's bundled `^15.0.2`).
- [x] **All Expo packages pinned to canary builds** — FIXED: moved to stable SDK 55 (`expo ~55.0.32`, `expo-* ~55.0.x`, `react-native 0.83.10`, `babel-preset-expo ~55.0.10`); `npx expo install --check` passes.
- [ ] **Unhandled promise rejections** — PARTIALLY FIXED: doc/item saves and PDF export now catch errors with an Alert; `onAddItem`, item delete, and customer/unit screens still unguarded.
- [x] **PDF export failure is silent** — FIXED: export handler now wraps in try/catch and shows an Alert (sharing-unavailable still silently no-ops inside `pdf.ts`).
- [x] **`navigation: any`** — FIXED: `DocumentEditorProps = NativeStackScreenProps<...>` in `navigation/types.ts`.
- [ ] **Keyboard handling gaps** — PARTIALLY FIXED: `keyboardShouldPersistTaps="handled"` added to all screens; Android relies on `adjustResize` (verify on device that the "Add item" button stays visible above the keyboard).
- [x] **No input validation** — FIXED: `toNumber` returns fallback on blank/invalid input; per-line discount clamped to 0–100 in `lineAmount`.
- [x] **No tests, no lint/format config, no README** — FIXED: Jest + 14 unit tests for `totals`/`money`, ESLint flat config (`eslint-config-expo`), Prettier, `README.md`, npm scripts (`lint`, `format`, `typecheck`, `test`).
- [x] **`toNumber` doesn't handle** spaces/thousand separators — FIXED: whitespace is stripped and `,` → `.` before parsing (handles "1 234,56" pasted values). Thousand-separator dots remain ambiguous by design.

## Release blockers

- [x] **`app.json` missing `ios.bundleIdentifier` and `android.package`** — FIXED: both set to `com.smartquote.app` (change if you have a real domain).
- [x] **`eas.json` has no production profile** — FIXED: added `production` profile (Android app-bundle). iOS builds still need Apple credentials/config.
- [x] **Dark mode disabled** — FIXED: `userInterfaceStyle: "automatic"` + light/dark MD3 themes via `useColorScheme`.
- [x] Minor: `accessibilityLabel` added to all icon-only buttons.
- [ ] **`npm audit` reports 35 vulnerabilities** (23 moderate, 10 high, 2 critical) — nearly all transitive build-tool deps of the Expo/Metro toolchain (`cross-spawn`, `shell-quote`, `ws`, `@xmldom/xmldom`, …), not shipped app code; `npm audit fix` already applied, the remainder need breaking `--force` upgrades. Re-check before release.

## Suggested fix order

1. Fix partial-update data-loss bug in `repo.ts` ✅
2. Fix numeric inputs + debounce DB writes ✅
3. Delete confirmations + status UI ✅
4. Seller info + customer contact on PDF; currency picker ✅
5. `bundleIdentifier`/`package`, stable Expo versions, declare `@expo/vector-icons` ✅
6. Feature work: customer edit/delete, doc search/duplicates, invoice due-date/payment tracking, backup/export ✅
