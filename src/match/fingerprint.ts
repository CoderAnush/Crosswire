// Builds the identity of a clash (docs/EXTRACTION_AND_MATCHING.md section 9).
// The fingerprint is a hash of the clash type, the Thing and the two item keys.
// It uses item keys, not claim IDs, because claim IDs change every time an item is read.
// This file imports nothing from Forge.
import { createHash } from 'node:crypto';
import type { ClashType } from '../types';

export function fingerprint(type: ClashType, thingId: string, itemKeyA: string, itemKeyB: string): string {
  // Join the four parts with "|" so that different combinations cannot produce the same text.
  return createHash('sha256').update([type, thingId, itemKeyA, itemKeyB].join('|')).digest('hex');
}
