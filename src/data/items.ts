// Items: one row per Jira issue or Confluence page we have read (DATA_MODEL sections 4.3 and 6.2).
// Page and ticket text is never stored here, only title, link, team, owner, hash and state.
import { exec, query, type Row } from './db';
import type { ItemState } from '../types';


// One stored item row, in the shape the rest of the code uses.
export interface ItemRow {
  itemKey: string;
  source: 'jira' | 'conf';
  sourceId: string;
  title: string;
  url: string;
  teamId: string;
  ownerId: string | null;
  contentHash: string;
  state: ItemState;
}

// Read one item by its key, or null if we have never read it.
export async function getItem(itemKey: string): Promise<ItemRow | null> {
  const rows = await query<Row>('SELECT * FROM items WHERE item_key = ?', [itemKey]);
  const r = rows[0];
  if (!r) return null;
  return {
    itemKey: String(r.item_key), source: r.source as 'jira' | 'conf', sourceId: String(r.source_id),
    title: String(r.title), url: String(r.url), teamId: String(r.team_id),
    ownerId: (r.owner_id as string | null) ?? null, contentHash: String(r.content_hash),
    state: r.state as ItemState,
  };
}

// Insert or update an item. Running it twice with the same data changes nothing.
export async function saveItem(row: ItemRow): Promise<void> {
  await exec(
    `INSERT INTO items (item_key, source, source_id, title, url, team_id, owner_id, content_hash, state, read_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
     ON DUPLICATE KEY UPDATE
       title = VALUES(title), url = VALUES(url), team_id = VALUES(team_id),
       owner_id = VALUES(owner_id), content_hash = VALUES(content_hash),
       state = VALUES(state), read_at = NOW()`,
    [row.itemKey, row.source, row.sourceId, row.title.slice(0, 300), row.url.slice(0, 500),
      row.teamId, row.ownerId, row.contentHash, row.state]);
}

// Mark an item deleted: keep the row, blank the title and link (DATA_MODEL 6.2).
export async function deleteItem(itemKey: string): Promise<void> {
  await exec(
    "UPDATE items SET state = 'deleted', title = '', url = '', read_at = NOW() WHERE item_key = ?",
    [itemKey]);
}
