// Tests for the extraction flow: rich text to plain text, the empty-body rule, and parsing
// the model's answer. The real @forge/llm only runs inside Forge, so it is replaced by a fake here.
import { describe, it, expect, vi, beforeEach } from 'vitest';

// Replace the Forge model library with a fake that tests can control.
vi.mock('@forge/llm', () => ({
  chat: vi.fn(),
}));

import { chat } from '@forge/llm';
import { extractClaims } from '../src/extract/extract';
import { toText } from '../src/extract/toText';
import type { ItemText } from '../src/types';

const mockedChat = vi.mocked(chat);

// A minimal item. Tests override the fields they need.
const item = (over: Partial<ItemText> = {}): ItemText => ({
  ref: { source: 'conf', id: '555' },
  title: 'Auth platform cleanup',
  body: 'We will switch off the v1 login endpoint on 12 January.',
  url: 'https://example.invalid/page/555',
  createdAt: '2027-01-01T09:00:00Z',
  dueDate: null,
  teamId: 'PAY',
  ownerId: null,
  state: 'active',
  isFollowup: false,
  ...over,
});

beforeEach(() => {
  mockedChat.mockReset();
});

describe('extractClaims', () => {
  it('returns no claims for an empty body and never calls the model', async () => {
    const claims = await extractClaims(item({ title: '', body: '   ' }), []);
    expect(claims).toEqual([]);
    expect(mockedChat).not.toHaveBeenCalled();
  });

  it('turns a valid tool answer into checked claims', async () => {
    mockedChat.mockResolvedValue({
      choices: [{
        finish_reason: 'tool_use',
        message: {
          role: 'assistant',
          content: [],
          tool_calls: [{
            id: 't1', type: 'function', index: 0,
            function: {
              name: 'report_claims',
              // The SDK gives arguments as an object. A string is also accepted below.
              arguments: {
                claims: [{
                  action: 'removes', thing: 'v1 login endpoint', thingKind: 'api',
                  aliases: [], date: '2027-01-12',
                  quote: 'switch off the v1 login endpoint on 12 January',
                  confidence: 0.95,
                }],
              },
            },
          }],
        },
      }],
      usage: { input_tokens: 10, output_tokens: 5, total_tokens: 15 },
    });
    const claims = await extractClaims(item(), []);
    expect(claims).toHaveLength(1);
    expect(claims[0]).toMatchObject({ action: 'removes', thing: 'v1 login endpoint', date: '2027-01-12' });
  });

  it('returns no claims when the model gives no tool call', async () => {
    mockedChat.mockResolvedValue({
      choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: [] } }],
    });
    expect(await extractClaims(item(), [])).toEqual([]);
  });

  it('lets a model error through so the queue can retry', async () => {
    mockedChat.mockRejectedValue(new Error('rate limited'));
    await expect(extractClaims(item(), [])).rejects.toThrow('rate limited');
  });

  it('never sends temperature or top_p to the model', async () => {
    mockedChat.mockResolvedValue({ choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: [] } }] });
    await extractClaims(item(), []);
    const sent = mockedChat.mock.calls[0][0] as unknown as Record<string, unknown>;
    expect(sent).not.toHaveProperty('temperature');
    expect(sent).not.toHaveProperty('top_p');
  });
});

describe('toText', () => {
  it('reads paragraphs and keeps text in order', () => {
    const doc = {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'First line.' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Second line.' }] },
      ],
    };
    expect(toText(doc)).toBe('First line.\nSecond line.');
  });

  it('turns a date node into YYYY-MM-DD', () => {
    const doc = {
      type: 'doc',
      content: [{ type: 'paragraph', content: [
        { type: 'text', text: 'Due ' },
        { type: 'date', attrs: { timestamp: String(Date.UTC(2027, 0, 12)) } },
      ] }],
    };
    expect(toText(doc)).toBe('Due 2027-01-12');
  });
});
