// The trigger: notices a change and queues its ID. It fetches nothing and calls no model
// (docs/ARCHITECTURE.md section 6.1 and 7.1).
import { Queue } from '@forge/events';
import { QUEUE_KEY } from './config';
import { getSettings } from './data/settings';
import type { ReadMessage, Source } from './types';

// TEMPORARY: until the settings screen exists (prompt 14), watch every project and space
// on the development site. Prompt 14 deletes this constant and the code that reads it.
const DEV_WATCH_EVERYTHING = true;

// Is this project or space one the admin chose? Always yes while DEV_WATCH_EVERYTHING is on.
async function isWatched(source: Source, key: string): Promise<boolean> {
  if (DEV_WATCH_EVERYTHING) return true;
  const settings = await getSettings();
  return source === 'jira' ? settings.projects.includes(key) : settings.spaces.includes(key);
}

// Work out which item changed from the event. Returns null for events we do not watch.
export async function onChange(event: any): Promise<void> {
  const eventType = String(event?.eventType ?? '');
  let msg: ReadMessage | null = null;

  if (eventType.startsWith('avi:jira:') && event?.issue?.id) {
    // Issue keys look like PAY-123, so the project is the part before the dash.
    const project = String(event.issue.key ?? '').split('-')[0];
    if (await isWatched('jira', project)) {
      msg = { source: 'jira', id: String(event.issue.id) };
      if (eventType.endsWith(':deleted:issue')) msg.deleted = true;
    }
  } else if (eventType.startsWith('avi:confluence:') && event?.content?.id) {
    const space = String(event.content.space?.key ?? '');
    if (await isWatched('conf', space)) {
      msg = { source: 'conf', id: String(event.content.id) };
    }
  }

  if (!msg) return;
  // Queue messages carry IDs only, never titles or text.
  await new Queue({ key: QUEUE_KEY }).push({ body: { ...msg } });
}

// When the app is installed or upgraded, queue the schema migrations (ARCHITECTURE 7.1).
export async function onLifecycle(_event: any): Promise<void> {
  await new Queue({ key: 'schema-migration-queue' }).push({ body: {} });
}
