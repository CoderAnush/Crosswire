// Admin settings, kept in Forge key-value storage (DATA_MODEL section 9).
// Values are checked on save, so bad numbers never reach the reader.
import { kvs } from '@forge/kvs';
import { DEFAULT_SETTINGS } from '../config';
import type { Settings } from '../types';

const KEY = 'settings';

// Read the saved settings, or the defaults if none have been saved.
export async function getSettings(): Promise<Settings> {
  const saved = await kvs.get<Settings>(KEY);
  return { ...DEFAULT_SETTINGS, ...(saved ?? {}) };
}

// Check the values and save them. Throws on bad input.
export async function saveSettings(s: Settings): Promise<void> {
  if (!(s.minConfidence >= 0.3 && s.minConfidence <= 0.95)) throw new Error('minConfidence out of range');
  if (!(s.dailyLimit >= 10 && s.dailyLimit <= 5000)) throw new Error('dailyLimit out of range');
  if (s.projects.length > 50 || s.spaces.length > 50) throw new Error('too many projects or spaces');
  await kvs.set(KEY, s);
}
