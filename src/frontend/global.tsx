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

// TEMPORARY (prompt 1): one button that proves the AI call works. Removed in prompt 8.
const App = () => {
  // busy stops a second press while the first check is still running.
  const [busy, setBusy] = useState(false);
  // The text shown under the button.
  const [output, setOutput] = useState('Not run yet.');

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
    </Stack>
  );
};

ForgeReconciler.render(<App />);
