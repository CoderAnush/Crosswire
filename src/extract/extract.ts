// The only place that calls the AI model (docs/ARCHITECTURE.md section 7.3).
// It splits long text into chunks, asks the model, reads the answer safely, and checks it.
// Model or network errors are thrown on purpose, so the queue retries the item later.
import { chat } from '@forge/llm';
import type { ItemText, RawClaim } from '../types';
import { MODEL, CHUNK_CHARS, MAX_CLAIMS, MAX_KNOWN_THINGS, DEFAULT_SETTINGS } from '../config';
import { buildMessages, REPORT_CLAIMS } from './prompt';
import { validateClaims } from './validate';

// Split text into pieces of at most maxChars characters.
// Paragraphs (separated by blank lines) are kept whole when they fit.
// A paragraph that is too long is split at sentence ends, and only as a last resort in the middle of a sentence.
export function chunkText(body: string, maxChars: number = CHUNK_CHARS): string[] {
  const paragraphs = body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const chunks: string[] = [];
  let current = '';

  // Add one piece to the current chunk, or start a new chunk if it would be too long.
  const push = (piece: string) => {
    if (current && current.length + piece.length + 2 > maxChars) {
      chunks.push(current);
      current = piece;
    } else {
      current = current ? `${current}\n\n${piece}` : piece;
    }
  };

  for (const paragraph of paragraphs) {
    if (paragraph.length <= maxChars) {
      push(paragraph);
      continue;
    }
    // Too long: break it into sentences, then into fixed-size pieces if a sentence is still too long.
    const sentences = paragraph.match(/[^.!?]+[.!?]+|\S[^.!?]*$/g) ?? [paragraph];
    for (const sentence of sentences) {
      for (let i = 0; i < sentence.length; i += maxChars) {
        push(sentence.slice(i, i + maxChars).trim());
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

// Read the claims out of the model's answer. Returns null when there is no usable answer.
function readToolAnswer(response: Awaited<ReturnType<typeof chat>>): unknown {
  const call = response.choices[0]?.message.tool_calls?.find((t) => t.function.name === 'report_claims');
  if (!call) return null;
  const args: unknown = call.function.arguments;
  // The SDK normally gives an object. If it ever gives text, parse it safely.
  if (typeof args === 'string') {
    try {
      return JSON.parse(args);
    } catch {
      return null;
    }
  }
  return args;
}

// Squash text so the same claim written twice is recognised.
const dedupeKey = (c: RawClaim) => `${c.action}|${c.thing.toLowerCase()}|${c.quote.toLowerCase().replace(/\s+/g, ' ')}`;

// Counts for one extraction run. The accuracy test reads these; normal reads ignore them.
export interface ExtractStats {
  modelClaims: number;   // claims the model returned, before any check
  kept: number;          // claims that passed every check
  inTokens: number;
  outTokens: number;
}

// Count the claims in a raw answer, without trusting its shape.
function countModelClaims(raw: unknown): number {
  const list = (raw as { claims?: unknown })?.claims;
  return Array.isArray(list) ? list.length : 0;
}

// Read one item and return its checked claims.
// knownThings are existing Thing names to reuse. today defaults to the real date; tests pass a fixed one.
// stats, when given, is filled with counts for this run.
export async function extractClaims(
  item: ItemText,
  knownThings: string[],
  today: string = new Date().toISOString().slice(0, 10),
  stats?: ExtractStats,
): Promise<RawClaim[]> {
  const title = item.title.trim();
  const body = item.body.trim();
  // Nothing to read: no model call at all.
  if (!title && !body) return [];

  // An empty body is read through its title only, so use a single chunk with no body text.
  const chunks = body ? chunkText(body) : [''];
  const known = knownThings.slice(0, MAX_KNOWN_THINGS);
  const collected: RawClaim[] = [];
  let inTokens = 0;
  let outTokens = 0;
  let modelClaims = 0;

  for (const chunk of chunks) {
    const response = await chat({
      model: MODEL,
      messages: buildMessages(item, chunk, known, today),
      tools: [REPORT_CLAIMS],
      tool_choice: { type: 'function', function: { name: 'report_claims' } },
      max_completion_tokens: 2000,
    });
    inTokens += response.usage?.input_tokens ?? 0;
    outTokens += response.usage?.output_tokens ?? 0;

    // Every quote is checked against the title and this chunk only.
    const haystack = `${title}\n${chunk}`;
    const raw = readToolAnswer(response);
    modelClaims += countModelClaims(raw);
    collected.push(...validateClaims(raw, haystack, DEFAULT_SETTINGS.minConfidence));
  }

  // Remove repeats across chunks, then cap the count.
  const seen = new Set<string>();
  const unique = collected.filter((c) => {
    const key = dedupeKey(c);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const kept = unique.slice(0, MAX_CLAIMS);
  if (stats) Object.assign(stats, { modelClaims, kept: kept.length, inTokens, outTokens });

  // Log IDs and counts only, never the item text.
  console.log(`extract item=${item.ref.source}:${item.ref.id} chunks=${chunks.length} claims=${kept.length} in=${inTokens} out=${outTokens}`);
  return kept;
}
