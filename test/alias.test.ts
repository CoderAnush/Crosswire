// Tests for aliasKey: turning a name into a comparable key.
// A "key" is the lower-case, punctuation-free form of a name. Two names with the
// same key are treated as the same Thing.
import { describe, it, expect } from 'vitest';
import { aliasKey } from '../src/match/alias';

describe('aliasKey', () => {
  it('normalises paths', () => expect(aliasKey('/v1/Login')).toBe('v1 login'));
  it('drops articles', () => expect(aliasKey('The Login API')).toBe('login api'));
  it('splits separators', () => expect(aliasKey('orders_db.orders')).toBe('orders db orders'));
  it('keeps versions apart', () => expect(aliasKey('v1 login')).not.toBe(aliasKey('v2 login')));
  it('handles nothing', () => expect(aliasKey('  --  ')).toBe(''));
});
