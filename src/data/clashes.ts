// Clashes: the saved warnings (DATA_MODEL sections 4.5, 6.4 and 7).
// insertClash never touches a clash's status, so a person's verdict survives a re-read.
import { exec, query } from './db';
import type { Clash, ClashType, Severity, Status } from '../types';

// Turn one database row into the Clash shape the rest of the code uses.
function toClash(r: any): Clash {
  return {
    id: r.id, fingerprint: r.fingerprint, type: r.type, severity: r.severity, status: r.status,
    thingId: r.thing_id, itemA: r.item_a, itemB: r.item_b, claimA: r.claim_a, claimB: r.claim_b,
    hitDate: r.hit_date ?? null, verdictBy: r.verdict_by ?? null, verdictNote: r.verdict_note ?? null,
    followupKey: r.followup_key ?? null, updatedAt: String(r.updated_at),
  };
}

// Clashes for one Thing (used by the matcher).
export async function listClashes(filter: { thingId: string }): Promise<Clash[]> {
  const rows = await query<any>('SELECT * FROM clashes WHERE thing_id = ?', [filter.thingId]);
  return rows.map(toClash);
}

// Open or acknowledged clashes that involve one item (used by the issue panel later).
export async function clashesByItem(itemKey: string): Promise<Clash[]> {
  const rows = await query<any>(
    `SELECT * FROM clashes
     WHERE (item_a = ? OR item_b = ?) AND status IN ('open', 'acknowledged')`, [itemKey, itemKey]);
  return rows.map(toClash);
}

// One clash by ID, or null.
export async function getClash(id: string): Promise<Clash | null> {
  const rows = await query<any>('SELECT * FROM clashes WHERE id = ?', [id]);
  return rows[0] ? toClash(rows[0]) : null;
}

// The radar query: one page of clashes with the most urgent first (DATA_MODEL 6.4).
export async function radarPage(status: Status, offset: number): Promise<Clash[]> {
  const rows = await query<any>(
    `SELECT * FROM clashes WHERE status = ?
     ORDER BY FIELD(severity, 'critical', 'warning', 'watch'),
              hit_date IS NULL, hit_date, updated_at DESC
     LIMIT 50 OFFSET ?`, [status, offset]);
  return rows.map(toClash);
}

// Insert a new clash, or refresh an existing one with the same fingerprint.
// The status column is deliberately not in the UPDATE part.
export async function insertClash(d: {
  id: string; fingerprint: string; type: ClashType; severity: Severity; thingId: string;
  itemA: string; itemB: string; claimA: string; claimB: string; hitDate: string | null;
}): Promise<void> {
  await exec(
    `INSERT INTO clashes (id, fingerprint, type, severity, status, thing_id,
       item_a, item_b, claim_a, claim_b, hit_date, updated_at)
     VALUES (?, ?, ?, ?, 'open', ?, ?, ?, ?, ?, ?, NOW())
     ON DUPLICATE KEY UPDATE
       severity = VALUES(severity), claim_a = VALUES(claim_a), claim_b = VALUES(claim_b),
       hit_date = VALUES(hit_date), updated_at = NOW()`,
    [d.id, d.fingerprint, d.type, d.severity, d.thingId, d.itemA, d.itemB, d.claimA, d.claimB, d.hitDate]);
}

// Change a clash's status and record who did it (DATA_MODEL 6.4).
export async function updateClashStatus(
  id: string, status: Status, verdictBy: string | null, verdictNote: string | null,
): Promise<void> {
  await exec(
    'UPDATE clashes SET status = ?, verdict_by = ?, verdict_note = ?, updated_at = NOW() WHERE id = ?',
    [status, verdictBy, verdictNote, id]);
}
