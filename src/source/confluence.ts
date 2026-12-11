// Reads one Confluence page as the app (docs/ARCHITECTURE.md section 7.2).
// Archived and trashed pages are reported as deleted (null).
import { asApp, route } from '@forge/api';
import { toText } from '../extract/toText';
import type { ItemRef, ItemText } from '../types';

// The parts of a Confluence page response this file reads. Every field is optional,
// because the response is trusted to be well formed only as far as we check it.
interface ConfluencePage {
  status?: string;
  title?: string;
  body?: { atlas_doc_format?: { value?: unknown } };
  _links?: { base?: string; webui?: string };
  space?: { key?: string };
  history?: { createdDate?: string; createdBy?: { accountId?: string } };
}

// Read one page. Returns null when the page is missing, trashed or archived.
// Throws on any other error, so the queue retries the item later.
export async function fetchConfluenceItem(ref: ItemRef): Promise<ItemText | null> {
  const res = await asApp().requestConfluence(
    route`/wiki/rest/api/content/${ref.id}?expand=body.atlas_doc_format,space,history`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`confluence page read failed status=${res.status}`);
  const data = (await res.json()) as ConfluencePage;

  // Only current pages count. Anything else is treated as deleted.
  if (data.status !== 'current') return null;

  // The body is itself a JSON string in Confluence's document format.
  const rawBody = data.body?.atlas_doc_format?.value;
  let body = '';
  if (typeof rawBody === 'string') {
    try {
      body = toText(JSON.parse(rawBody));
    } catch {
      body = '';
    }
  }

  const base = String(data._links?.base ?? '');
  const webui = String(data._links?.webui ?? '');

  return {
    ref,
    title: String(data.title ?? ''),
    body,
    url: base + webui,
    createdAt: new Date(data.history?.createdDate ?? Date.now()).toISOString(),
    // Pages have no due date; a removal inside a page is dated by its own text.
    dueDate: null,
    teamId: String(data.space?.key ?? ''),
    ownerId: data.history?.createdBy?.accountId ?? null,
    state: 'active',
    isFollowup: false,
  };
}
