# SmartQuote

A mobile app for creating and managing quotes and invoices, built with Expo / React Native. All data is stored locally in SQLite — no account or backend required.

## Features

- **Documents** — quotes and invoices with line items, per-line discounts, categories, document-level tax/discount, currency, notes, status workflow (draft → sent → accepted/rejected), invoice due dates and paid tracking, quote validity dates
- **PDF export** — branded quotes/invoices via the share sheet, including your business profile and customer contact details
- **Customers** — saved contacts with phone/email, linked to documents
- **Units** — default + custom units (item, bag, litre, kg, m², hour, …) used on every line
- **Document list** — search, type filters, totals, duplicate
- **Settings** — business profile (printed on PDFs), default currency, full JSON backup/restore
- **Dark mode** — follows the system theme

## Tech stack

- Expo SDK 55 (stable), React Native 0.83, React 19
- React Navigation (bottom tabs + native stack)
- React Native Paper (Material Design 3)
- expo-sqlite (local database, WAL mode, foreign keys enforced)
- expo-print / expo-sharing (PDF generation and sharing)
- expo-document-picker (backup import)

## Getting started

```bash
npm install
npx expo start
```

Runs in Expo Go (Android/iOS) or a development build. Web is not supported — `expo-sqlite` has no web implementation.

## Scripts

| Command              | Purpose                          |
| -------------------- | -------------------------------- |
| `npm start`          | Start the Expo dev server        |
| `npm run android`    | Start and open on Android        |
| `npm run ios`        | Start and open on iOS            |
| `npm run lint`       | ESLint (eslint-config-expo)      |
| `npm run format`     | Prettier write                   |
| `npm run typecheck`  | `tsc --noEmit`                   |
| `npm test`           | Jest unit tests                  |

## Project structure

```
App.tsx                  App entry — DB init, theme, navigation
index.ts                 registerRootComponent
app.json / eas.json      Expo & EAS Build config
src/
  db/                    SQLite layer (schema, migrations, repository)
  navigation/            Tabs + document stack, typed params
  screens/               Documents, editor, customers, units, settings
  components/            NumericInput (decimal-safe numeric field)
  utils/                 money, totals, debounce, PDF generation
  types.ts               Shared types
  theme.ts               Light/dark MD3 themes
AUDIT.md                 Original code audit checklist (mostly resolved)
```

## Database

`smartquote.db` is created on first launch with `PRAGMA journal_mode = WAL` and `PRAGMA foreign_keys = ON`. Schema changes are applied by `migrate()` in `src/db/db.ts` via `PRAGMA table_info` + `ALTER TABLE` — extend it when adding columns.

Back up your data anytime from **Settings → Data → Export backup** (JSON file via the share sheet).

## Building

```bash
eas build --profile development   # debug APK
eas build --profile preview       # release APK
eas build --profile production    # Play Store AAB
```

Bundle IDs are `com.smartquote.app` (change in `app.json` if needed).
