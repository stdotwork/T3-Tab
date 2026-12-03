/** The port a side panel holds open while it picks an element on its tab (`<prefix><tabId>`); closing it ends the pick. */
export const PICK_PORT = 'backseatbrowser-pick:';

export function pickPortTab(name: string): number | undefined {
  if (!name.startsWith(PICK_PORT)) return undefined;
  const tabId = Number(name.slice(PICK_PORT.length));
  return Number.isInteger(tabId) && tabId >= 0 ? tabId : undefined;
}
