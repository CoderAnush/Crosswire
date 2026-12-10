// Checks that the shared settings still match docs/ARCHITECTURE.md section 5.
// If one of these fails, someone changed a setting on purpose or by accident. Check which.
import { describe, it, expect } from 'vitest';
import { CHUNK_CHARS, DEFAULT_SETTINGS, MAX_CLAIMS, MODEL } from '../src/config';

describe('config', () => {
  it('uses the agreed model', () => {
    expect(MODEL).toBe('claude-haiku-5-5');
  });

  it('uses the agreed limits', () => {
    expect(CHUNK_CHARS).toBe(8000);
    expect(MAX_CLAIMS).toBe(15);
  });

  it('uses the agreed defaults', () => {
    expect(DEFAULT_SETTINGS.minConfidence).toBe(0.6);
    expect(DEFAULT_SETTINGS.dailyLimit).toBe(500);
  });
});
