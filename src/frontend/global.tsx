// The Crosswire global page, built only from Forge UI Kit components (@forge/react).
// Do not use plain HTML tags such as <div> or <p>. They will not render.

// React is imported only because the JSX syntax needs it. We use no React components from it.
import React, { useState } from 'react';
import ForgeReconciler, { Button, Heading, Stack, Text } from '@forge/react';
import { invoke } from '@forge/bridge';

// The shape the backend returns. It mirrors the one in src/resolvers/index.ts.
interface AiTestData {
  modelActive: boolean;
  reply: string;
  inputTokens: number;
  outputTokens: number;
  ms: number;
}

type Result<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; message: string };

// One scored case, as the backend returns it. Mirrors CaseResult in src/dev/accuracy.ts.
interface CaseResult {
  id: string;
  group: string;
  note: string;
  expectedType: string | null;
  expectedSeverity: string | null;
  found: { type: string; severity: string }[];
  pass: boolean;
  falseAlarm: boolean;
  modelClaims: number;
  kept: number;
  inTokens: number;
  outTokens: number;
}

// TEMPORARY (prompt 1): one button that proves the AI call works. Removed in prompt 8.
const App = () => {
  // busy stops a second press while the first check is still running.
  const [busy, setBusy] = useState(false);
  // The text shown under the button.
  const [output, setOutput] = useState('Not run yet.');

  // DEVELOPMENT ONLY (prompt 5): the accuracy run. Removed in prompt 17.
  const [accBusy, setAccBusy] = useState(false);
  const [accProgress, setAccProgress] = useState('Not run yet.');
  const [accRows, setAccRows] = useState<CaseResult[]>([]);

  // Run every written case, one backend call per case, then total the results.
  const runAccuracy = async () => {
    setAccBusy(true);
    setAccRows([]);
    try {
      const list = (await invoke('accuracyCases', {})) as Result<{ id: string }[]>;
      if (!list.ok) {
        setAccProgress(`Could not load the cases: ${list.message}`);
        return;
      }
      const rows: CaseResult[] = [];
      for (const c of list.data) {
        setAccProgress(`Running ${c.id} (${rows.length + 1} of ${list.data.length})...`);
        const res = (await invoke('accuracyCase', { caseId: c.id })) as Result<CaseResult>;
        if (res.ok) {
          rows.push(res.data);
        } else {
          setAccProgress(`${c.id} failed: ${res.message}`);
        }
      }
      setAccRows(rows);
      setAccProgress(`Finished ${rows.length} of ${list.data.length} cases.`);
    } catch {
      setAccProgress('The accuracy run could not start. Try again.');
    } finally {
      setAccBusy(false);
    }
  };

  // DEVELOPMENT ONLY (prompt 6): runs the database migrations and lists what is applied.
  const [migrationText, setMigrationText] = useState('Not run yet.');
  const runMigrationsDev = async () => {
    setMigrationText('Running...');
    try {
      const res = (await invoke('runMigrations', {})) as Result<{ ran: string[]; applied: string[] }>;
      setMigrationText(res.ok
        ? `Ran ${res.data.ran.length} new. Applied: ${res.data.applied.join(', ') || 'none'}.`
        : `Migrations failed: ${res.message}`);
    } catch {
      setMigrationText('Migrations could not run. Try again.');
    }
  };

  // Totals for the pass mark: at least 9 of 12 real clashes, at most 2 false alarms.
  const real = accRows.filter((r) => r.expectedType !== null);
  const realFound = real.filter((r) => r.pass).length;
  const falseAlarms = accRows.filter((r) => r.falseAlarm).length;
  const dropped = accRows.reduce((sum, r) => sum + (r.modelClaims - r.kept), 0);
  const tokens = accRows.reduce((sum, r) => sum + r.inTokens + r.outTokens, 0);

  const runTest = async () => {
    setBusy(true);
    setOutput('Checking...');
    try {
      // invoke() calls the backend function named "testAi" in src/resolvers/index.ts.
      // The bridge types allow a wrapped response, but our resolver returns the Result
      // directly, so we tell TypeScript the shape we expect.
      const res = (await invoke('testAi', {})) as Result<AiTestData>;
      if (res.ok) {
        setOutput(
          `Model active: ${res.data.modelActive ? 'yes' : 'no'}. ` +
            `Reply: ${res.data.reply}. ` +
            `Tokens in ${res.data.inputTokens}, out ${res.data.outputTokens}. ` +
            `Time ${res.data.ms} ms.`
        );
      } else {
        setOutput(`The check failed: ${res.message}`);
      }
    } catch {
      setOutput('The check could not run. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Stack space="space.200">
      <Heading>Crosswire</Heading>
      <Text>Temporary AI check.</Text>
      <Button appearance="primary" isDisabled={busy} onClick={runTest}>
        Test AI
      </Button>
      <Text>{output}</Text>

      <Heading>Development: database</Heading>
      <Button onClick={runMigrationsDev}>Run migrations</Button>
      <Text>{migrationText}</Text>

      <Heading>Development: accuracy test</Heading>
      <Button isDisabled={accBusy} onClick={runAccuracy}>
        Run accuracy test
      </Button>
      <Text>{accProgress}</Text>
      {accRows.length > 0 && (
        <Stack space="space.100">
          <Text>
            {`Real clashes found: ${realFound} of ${real.length}. ` +
              `False alarms: ${falseAlarms}. ` +
              `Claims dropped by checks: ${dropped}. ` +
              `Tokens: ${tokens}. ` +
              `Pass mark ${realFound >= 9 && falseAlarms <= 2 ? 'MET' : 'NOT MET'}.`}
          </Text>
          {accRows.map((r) => (
            <Text key={r.id}>
              {`${r.id} (${r.group}) expected ${r.expectedType ?? 'none'}; found ` +
                `${r.found.length ? r.found.map((f) => `${f.type} ${f.severity}`).join(', ') : 'none'}; ` +
                `${r.pass ? 'pass' : 'fail'}${r.falseAlarm ? ' (false alarm)' : ''}`}
            </Text>
          ))}
        </Stack>
      )}
    </Stack>
  );
};

ForgeReconciler.render(<App />);
