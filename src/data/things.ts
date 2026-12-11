// Things: the shared APIs, services and tables teams talk about (DATA_MODEL sections 4.1, 4.2, 6.1).
// Alias keys are unique, so two readers creating the same name at once cannot make two Things.
import { aliasKey } from '../match/alias';
import { query, exec } from './db';

// Follow merged_into links until we reach a Thing that was not merged away.
async function followMerge(id: string): Promise<string> {
  let current = id;
  // Stop after a few hops so a bad merge loop cannot hang the code.
  for (let i = 0; i < 5; i += 1) {
    const rows = await query<{ merged_into: string | null }>(
      'SELECT merged_into FROM things WHERE id = ?', [current]);
    const next = rows[0]?.merged_into;
    if (!next) return current;
    current = next;
  }
  return current;
}

// Find a Thing by any of its names, following merges. Never creates one.
export async function findThing(name: string): Promise<string | null> {
  const key = aliasKey(name);
  if (!key) return null;
  const rows = await query<{ id: string }>(
    `SELECT t.id, t.merged_into
     FROM thing_aliases a
     JOIN things t ON t.id = a.thing_id
     WHERE a.alias_key = ?`, [key]);
  return rows[0] ? followMerge(rows[0].id) : null;
}

// Find or create the Thing for a name and its aliases (DATA_MODEL 6.1, steps 1 to 5).
export async function resolveThing(name: string, kind: string, aliases: string[]): Promise<string> {
  // Every key we might match on, without empty ones.
  const keys = [name, ...aliases].map(aliasKey).filter(Boolean);
  for (const key of keys) {
    const existing = await findThing(key);
    if (existing) return existing;
  }

  // Nothing matched: create a Thing, then claim its primary alias.
  const id = crypto.randomUUID();
  const primary = aliasKey(name);
  await exec(
    'INSERT INTO things (id, name, kind, merged_into, created_at) VALUES (?, ?, ?, NULL, NOW())',
    [id, name.slice(0, 200), kind.slice(0, 30)]);
  await exec('INSERT IGNORE INTO thing_aliases (alias_key, thing_id, display) VALUES (?, ?, ?)',
    [primary, id, name.slice(0, 200)]);

  // If another reader won the race for this name, use their Thing and remove ours.
  const winner = await query<{ thing_id: string }>(
    'SELECT thing_id FROM thing_aliases WHERE alias_key = ?', [primary]);
  if (winner[0] && winner[0].thing_id !== id) {
    await exec('DELETE FROM things WHERE id = ?', [id]);
    return winner[0].thing_id;
  }

  // Add the other names. An alias already owned by another Thing stays with that Thing.
  for (const alias of aliases) {
    const key = aliasKey(alias);
    if (!key) continue;
    await exec('INSERT IGNORE INTO thing_aliases (alias_key, thing_id, display) VALUES (?, ?, ?)',
      [key, id, alias.slice(0, 200)]);
  }
  return id;
}

// Names of current Things, newest first, for the model to reuse (DATA_MODEL 6.1).
export async function findSimilarThingNames(text: string, limit: number): Promise<string[]> {
  const rows = await query<{ name: string }>(
    'SELECT name FROM things WHERE merged_into IS NULL ORDER BY created_at DESC LIMIT 500');
  // Rank by how many words each name shares with the text, then keep the best.
  const words = new Set(aliasKey(text).split(' ').filter(Boolean));
  const score = (name: string) =>
    aliasKey(name).split(' ').filter((w) => words.has(w)).length;
  return rows
    .map((r) => r.name)
    .sort((a, b) => score(b) - score(a))
    .slice(0, limit);
}

// Merge one Thing into another (DATA_MODEL section 8). Each step is safe to run again.
export async function mergeThingRows(keepId: string, mergeId: string): Promise<void> {
  await exec('UPDATE claims SET thing_id = ? WHERE thing_id = ?', [keepId, mergeId]);
  await exec('UPDATE thing_aliases SET thing_id = ? WHERE thing_id = ?', [keepId, mergeId]);
  await exec('UPDATE things SET merged_into = ? WHERE id = ?', [keepId, mergeId]);
}
