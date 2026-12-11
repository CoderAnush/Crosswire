// The backend of the Crosswire screens.
// A resolver is a function the screen calls with invoke(). It runs as the signed-in user.
// Every resolver answers with { ok: true, data } or { ok: false, code, message }.

import Resolver from '@forge/resolver';
import { chat, list } from '@forge/llm';
import { MODEL } from '../config';
import { listCases, runAccuracyCase, type CaseResult } from '../dev/accuracy';
import { migrations, runMigrations } from '../migrations';

const resolver = new Resolver();

// The shape every resolver returns. The screen checks ok before it reads data.
type Result<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; message: string };

// What the temporary "Test AI" button shows.
interface AiTestData {
  modelActive: boolean;   // true when the model is listed as "active"
  reply: string;          // the text the model answered with
  inputTokens: number;
  outputTokens: number;
  ms: number;             // how long the whole check took
}

// TEMPORARY (prompt 1). Removed in prompt 8.
// It checks that the model is available and that one real call works.
resolver.define('testAi', async (): Promise<Result<AiTestData>> => {
  const started = Date.now();
  try {
    // Step 1: ask Forge which models this site can use.
    const models = await list();
    const entry = models.models.find((m) => m.model === MODEL);
    const modelActive = entry?.status === 'active';

    // Step 2: make one small real call. Do not send temperature or top_p.
    const response = await chat({
      model: MODEL,
      messages: [
        { role: 'system', content: 'Answer in one short sentence.' },
        { role: 'user', content: 'Say that the Crosswire AI check worked.' },
      ],
      max_completion_tokens: 1000,
    });

    // The reply is a list of parts. Join the text parts into one string.
    const content = response.choices[0]?.message.content;
    const reply =
      typeof content === 'string'
        ? content
        : (content ?? [])
            .filter((part) => part.type === 'text')
            .map((part) => part.text)
            .join(' ');

    // Log counts and timing only. Never log the text itself.
    console.log(`testAi model=${MODEL} active=${modelActive} ms=${Date.now() - started}`);

    return {
      ok: true,
      data: {
        modelActive,
        reply,
        inputTokens: response.usage?.input_tokens ?? 0,
        outputTokens: response.usage?.output_tokens ?? 0,
        ms: Date.now() - started,
      },
    };
  } catch (err) {
    // Show the failure so it can be fixed. This is temporary test output.
    const message = err instanceof Error ? err.message : String(err);
    console.log(`testAi failed: ${message}`);
    return { ok: false, code: 'error', message };
  }
});

// DEVELOPMENT ONLY (prompt 5). The list of written accuracy cases.
resolver.define('accuracyCases', async (): Promise<Result<ReturnType<typeof listCases>>> => {
  return { ok: true, data: listCases() };
});

// DEVELOPMENT ONLY (prompt 5). Runs one written case. The screen calls this once per case,
// so each call stays inside the 25 second limit for a resolver.
resolver.define('accuracyCase', async (req): Promise<Result<CaseResult>> => {
  // Check the ID from the screen before using it.
  const caseId = (req.payload as { caseId?: unknown })?.caseId;
  if (typeof caseId !== 'string' || !/^[A-Z]\d{1,2}$/.test(caseId)) {
    return { ok: false, code: 'invalid', message: 'Unknown case.' };
  }
  try {
    const result = await runAccuracyCase(caseId);
    if (!result) return { ok: false, code: 'not_found', message: 'Unknown case.' };
    console.log(`accuracy case=${caseId} pass=${result.pass} found=${result.found.length}`);
    return { ok: true, data: result };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.log(`accuracy case=${caseId} failed: ${message}`);
    return { ok: false, code: 'error', message };
  }
});

// DEVELOPMENT ONLY (prompt 6). Runs the database migrations and shows what has been applied.
resolver.define('runMigrations', async (): Promise<Result<{ ran: string[]; applied: string[] }>> => {
  try {
    const ran = await runMigrations();
    const applied = (await migrations.list()).map((m) => m.name);
    console.log(`migrations ran=${ran.length} applied=${applied.length}`);
    return { ok: true, data: { ran, applied } };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.log(`migrations failed: ${message}`);
    return { ok: false, code: 'error', message };
  }
});

// Forge calls this handler for every invoke() from the screens.
export const handler = resolver.getDefinitions();
