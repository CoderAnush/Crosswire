// Small helpers shared by every data file (docs/DATA_MODEL.md section 6).
// All values go in as parameters (the ? marks), never built into the SQL text.
import { sql } from '@forge/sql';

// Run one SQL statement with its parameters and return the rows.
// Forge SQL allows one statement per call, so never join several with a semicolon.
// One database row before it is turned into a shared type. Callers read the columns they need.
export type Row = Record<string, unknown>;

export async function query<T = Row>(text: string, params: unknown[] = []): Promise<T[]> {
  const res = await sql.prepare(text).bindParams(...params).execute();
  return res.rows as T[];
}

// Run a statement that changes data and returns nothing useful.
export async function exec(text: string, params: unknown[] = []): Promise<void> {
  await sql.prepare(text).bindParams(...params).execute();
}

// Increment a named counter, creating it at 1 if it does not exist yet.
// The ON DUPLICATE KEY form is safe when several queue consumers run at once.
export async function bumpCounter(name: string): Promise<void> {
  await exec(
    'INSERT INTO counters (name, value) VALUES (?, 1) ON DUPLICATE KEY UPDATE value = value + 1',
    [name],
  );
}

// Read a counter. A missing counter counts as zero.
export async function readCounter(name: string): Promise<number> {
  const rows = await query<{ value: number }>('SELECT value FROM counters WHERE name = ?', [name]);
  return rows[0] ? Number(rows[0].value) : 0;
}

// Set a counter to a fixed value (used when a scan starts).
export async function setCounter(name: string, value: number): Promise<void> {
  await exec(
    'INSERT INTO counters (name, value) VALUES (?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value)',
    [name, value],
  );
}
