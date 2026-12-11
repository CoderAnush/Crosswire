// Rovo agent and MCP actions (docs/idea.md sections 15 and 16).
// PROMPT 2 STUB: returns an empty list only, to test that installation and sharing work.
// Prompt 11 replaces this with the real list-clashes logic.
export async function listClashesAction(payload: { team?: string; severity?: string }) {
  // Log the shape of the request, not any text from it.
  console.log(`action list-clashes stub team=${payload?.team ? 'set' : 'unset'}`);
  return { clashes: [], note: 'Stub: no clash data yet.' };
}
