// Turns Jira rich text and Confluence page trees into plain text (docs/EXTRACTION_AND_MATCHING.md section 5).
// The model reads plain text only. Dates matter here: Confluence dates are not plain text.
// Each node type is handled in walk(); unknown node types just pass their children through.

// Node types that end with a line break, so separate paragraphs stay separate.
const BLOCKS = new Set(['paragraph', 'heading', 'listItem', 'tableRow', 'blockquote', 'codeBlock']);

export function toText(node: unknown): string {
  // Build the text, then tidy: remove spaces before line breaks and more than two blank lines in a row.
  return walk(node).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

// The parts of a rich-text node this file reads. Every field is optional, because the input is untrusted.
interface TextNode {
  type?: string;
  text?: string;
  content?: unknown[];
  attrs?: { text?: string; url?: string; timestamp?: unknown };
}

// Recursively turn one node (and its children) into text.
function walk(input: unknown): string {
  // Plain strings are returned as they are; anything else that is not a node gives nothing.
  if (!input || typeof input !== 'object') return typeof input === 'string' ? input : '';
  const node = input as TextNode;
  if (node.type === 'text') return node.text ?? '';
  if (node.type === 'hardBreak') return '\n';
  // Mentions, status lozenges and links keep their visible words or URL.
  if (node.type === 'mention') return node.attrs?.text ?? '';
  if (node.type === 'status') return node.attrs?.text ?? '';
  if (node.type === 'inlineCard') return node.attrs?.url ?? '';
  // A date node holds milliseconds since 1970; show it as YYYY-MM-DD in UTC.
  if (node.type === 'date') {
    const ms = Number(node.attrs?.timestamp);
    return Number.isFinite(ms) ? new Date(ms).toISOString().slice(0, 10) : '';
  }
  // Everything else: read the children first.
  const inner = Array.isArray(node.content) ? node.content.map(walk).join('') : '';
  // Table cells are separated by a bar so the model can see the columns.
  if (node.type === 'tableCell' || node.type === 'tableHeader') return inner.trim() + ' | ';
  return node.type !== undefined && BLOCKS.has(node.type) ? inner + '\n' : inner;
}
