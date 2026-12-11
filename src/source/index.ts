// One door for reading any item: Jira or Confluence (docs/ARCHITECTURE.md section 7.2).
import { fetchConfluenceItem } from './confluence';
import { fetchJiraItem } from './jira';
import type { ItemRef, ItemText } from '../types';

// Read an item from whichever product it came from.
export async function fetchItem(ref: ItemRef): Promise<ItemText | null> {
  return ref.source === 'jira' ? fetchJiraItem(ref) : fetchConfluenceItem(ref);
}
