// Claims: the facts extracted from each item (DATA_MODEL sections 4.4, 6.3).
// replaceClaims throws away an item's old claims and writes the new ones.
import { exec, query } from './db';
import type { Action, Claim } from '../types';

// A claim ready to store. The ID is made here, not reused, because claim IDs change on every read.
export interface NewClaim {
  thingId: string;
  action: Action;
  date: string | null;
  quote: string;
  confidence: number;
}

// Replace one item's claims. Returns every Thing the item touched, old or new,
// so the caller knows which Things to match again.
export async function replaceClaims(itemKey: string, claims: NewClaim[]): Promise<string[]> {
  // Remember which Things the old claims were about.
  const before = await query<{ thing_id: string }>(
    'SELECT DISTINCT thing_id FROM claims WHERE item_key = ?', [itemKey]);
  await exec('DELETE FROM claims WHERE item_key = ?', [itemKey]);

  for (const c of claims) {
    await exec(
      `INSERT INTO claims (id, item_key, thing_id, action, due_date, quote, confidence)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [crypto.randomUUID(), itemKey, c.thingId, c.action, c.date, c.quote.slice(0, 500), c.confidence]);
  }
  // Union of old and new Things, without repeats.
  return [...new Set([...before.map((r) => r.thing_id), ...claims.map((c) => c.thingId)])];
}

// Every live claim about one Thing, joined to its item (DATA_MODEL 6.3).
// Dates are formatted in SQL so time zones never shift them.
export async function claimsByThing(thingId: string): Promise<Claim[]> {
  const rows = await query<any>(
    `SELECT c.id, c.item_key, c.thing_id, i.team_id, c.action,
            DATE_FORMAT(c.due_date, '%Y-%m-%d') AS due_date,
            c.quote, c.confidence, i.state
     FROM claims c
     JOIN items i ON i.item_key = c.item_key
     WHERE c.thing_id = ? AND i.state <> 'deleted'`, [thingId]);
  return rows.map((r) => ({
    id: r.id, itemKey: r.item_key, thingId: r.thing_id, teamId: r.team_id, action: r.action,
    date: r.due_date ?? null, quote: r.quote, confidence: Number(r.confidence), itemState: r.state,
  }));
}
