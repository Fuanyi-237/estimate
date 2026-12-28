import * as SQLite from 'expo-sqlite';
import { DB_NAME, DEFAULT_UNITS, SCHEMA_SQL } from './schema';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = SQLite.openDatabaseAsync(DB_NAME, {
      enableChangeListener: false,
    });
  }
  return dbPromise;
}

export async function initDb(): Promise<void> {
  const db = await getDb();
  await db.execAsync(SCHEMA_SQL);
  await migrate(db);

  const row = await db.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) as count FROM units'
  );
  const count = row?.count ?? 0;
  if (count === 0) {
    await db.withTransactionAsync(async () => {
      for (const name of DEFAULT_UNITS) {
        await db.runAsync(
          'INSERT INTO units (name, is_default) VALUES (?, 1)',
          [name]
        );
      }
    });
  }
}

async function migrate(db: SQLite.SQLiteDatabase): Promise<void> {
  const docCols = await db.getAllAsync<{ name: string }>('PRAGMA table_info(documents)');
  const hasDocCol = (name: string) => docCols.some((c) => c.name === name);
  if (!hasDocCol('due_date')) {
    await db.execAsync('ALTER TABLE documents ADD COLUMN due_date TEXT');
  }
  if (!hasDocCol('valid_until')) {
    await db.execAsync('ALTER TABLE documents ADD COLUMN valid_until TEXT');
  }
  if (!hasDocCol('paid')) {
    await db.execAsync('ALTER TABLE documents ADD COLUMN paid INTEGER NOT NULL DEFAULT 0');
  }

  const liCols = await db.getAllAsync<{ name: string }>('PRAGMA table_info(line_items)');
  const hasLiCol = (name: string) => liCols.some((c) => c.name === name);
  if (!hasLiCol('sort_order')) {
    await db.execAsync('ALTER TABLE line_items ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0');
    await db.execAsync('UPDATE line_items SET sort_order = id WHERE sort_order = 0');
  }
  if (!hasLiCol('discount')) {
    await db.execAsync('ALTER TABLE line_items ADD COLUMN discount REAL NOT NULL DEFAULT 0');
  }
}
