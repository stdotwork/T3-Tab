import { ownerUsingMessage } from '@backseat-browser/protocol';

/**
 * Tabs the owner marked as theirs in the side panel ("I'm using this tab"). While a tab is marked, agents may still read
 * it, but act, run_js and loads that move it refuse, until the owner hands it back. Kept in session storage, so it lasts
 * while the browser runs and the worker can stop; the mark goes when the tab closes.
 */
const OWNER_USING_KEY = 'ownerUsing';

let mutation = Promise.resolve();

/** Thrown when a request would act on or move a tab the owner is using. */
export class OwnerUsingError extends Error {
  constructor(tabId: number) {
    super(ownerUsingMessage(tabId));
    this.name = 'OwnerUsingError';
  }
}

/** The tabs the owner is using now. */
export async function ownerUsingTabs(): Promise<number[]> {
  await mutation;
  return await stored();
}

export async function isOwnerUsing(tabId: number): Promise<boolean> {
  return (await ownerUsingTabs()).includes(tabId);
}

/** Refuses at once when the owner is using the tab. */
export async function assertNotOwnerUsing(tabId: number): Promise<void> {
  if (await isOwnerUsing(tabId)) throw new OwnerUsingError(tabId);
}

/** Marks the tab as the owner's, or hands it back. */
export async function setOwnerUsing(tabId: number, using: boolean): Promise<void> {
  await mutate((tabs) => (using ? (tabs.includes(tabId) ? tabs : [...tabs, tabId]) : tabs.filter((id) => id !== tabId)));
}

/** The tab closed: its mark goes with it. */
export async function forgetOwnerUse(tabId: number): Promise<void> {
  await mutate((tabs) => tabs.filter((id) => id !== tabId));
}

/** The browser swapped a tab for another (a prerendered page): a mark on the old one moves to the new one. */
export async function replaceOwnerUseTab(addedTabId: number, removedTabId: number): Promise<void> {
  await mutate((tabs) => (tabs.includes(removedTabId) ? [...tabs.filter((id) => id !== removedTabId && id !== addedTabId), addedTabId] : tabs));
}

async function mutate(change: (tabs: number[]) => number[]): Promise<void> {
  const next = mutation.then(async () => {
    const before = await stored();
    const after = change(before);
    if (after.length === before.length && after.every((id, index) => id === before[index])) return;
    if (after.length === 0) await chrome.storage.session.remove(OWNER_USING_KEY);
    else await chrome.storage.session.set({ [OWNER_USING_KEY]: after });
  });
  mutation = next.catch(() => undefined);
  await next;
}

async function stored(): Promise<number[]> {
  const value = (await chrome.storage.session.get(OWNER_USING_KEY))[OWNER_USING_KEY];
  return Array.isArray(value) ? value.filter((id): id is number => Number.isInteger(id)) : [];
}
