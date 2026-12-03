import { ownerUsingMessage, PROTOCOL_VERSION, type BrowserMethod, type BrowserMethods, type PageReadResult, type ToolSession } from '@backseat-browser/protocol';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FakeBrowser } from './fake-browser';

const daemon = vi.hoisted(() => ({
  askDaemon: vi.fn(),
  daemonLinkState: vi.fn(),
  sendPromptNotice: vi.fn(),
}));
vi.mock('../src/daemon-link', () => daemon);

/** Settling and the page read are stand-ins, as in the other request tests: the read echoes the tab. */
vi.mock('../src/settle', () => ({
  sleep: async () => undefined,
  settlePage: async () => ({ settled: true, timedOut: false, elapsedMs: 0 }),
  pageTextLength: async () => 100,
  settleSnapshot: async () => ({ ready: true, revision: 0, layout: 'layout', networkRevision: 0 }),
}));
vi.mock('../src/page', () => ({
  readPage: async (_session: unknown, tab: number): Promise<PageReadResult> => {
    const current = await chrome.tabs.get(tab);
    return { tab, title: current.title ?? '', url: current.url ?? '', epoch: 0, nodes: [] };
  },
  rememberPageSecrets: async (): Promise<void> => undefined,
}));

/** Drawing the screenshot needs the browser's image decoder; what matters here is that the request reaches it. */
const captured = vi.hoisted(() => ({ tabs: [] as number[] }));
vi.mock('../src/screenshot', () => ({
  captureViewport: async (tabId: number) => {
    captured.tabs.push(tabId);
    return { data: 'AAAA', mimeType: 'image/jpeg', width: 1, height: 1 };
  },
}));

const browser = new FakeBrowser();
const alice: ToolSession = { id: 'session-alice', name: 'Alice · 1' };
const SHOP = 'https://shop.test';
const OTHER = 'https://other.test';
const MINE = 7;
const THEIRS = 8;

/** The stored areas, kept so a test can see which keys are in session storage. */
let sessionArea: Record<string, unknown>;

async function load() {
  // The runtime builds its stores from `chrome` when it is first imported, so the stubs come first.
  const [runtime, requests, cdp, ownerUse, panel] = await Promise.all([
    import('../src/runtime'),
    import('../src/requests'),
    import('../src/cdp'),
    import('../src/owner-use'),
    import('../src/panel'),
  ]);
  cdp.initCdp();
  const call = async <M extends BrowserMethod>(method: M, params: BrowserMethods[M]['params']): Promise<BrowserMethods[M]['result']> =>
    (await requests.handleRequest({ type: 'browser.request', protocolVersion: PROTOCOL_VERSION, requestId: 'r', method, session: alice, params } as never)) as BrowserMethods[M]['result'];
  return { ...runtime, ...ownerUse, handlePanelRequest: panel.handlePanelRequest, call };
}

beforeEach(() => {
  vi.resetModules();
  daemon.askDaemon.mockReset();
  daemon.daemonLinkState.mockReset();
  daemon.sendPromptNotice.mockReset();
  browser.reset();
  browser.install();
  captured.tabs.length = 0;
  const storage = (data: Record<string, unknown>) => ({
    get: async (keys: string | string[]) => Object.fromEntries([keys].flat().filter((key) => key in data).map((key) => [key, structuredClone(data[key])])),
    set: async (values: Record<string, unknown>) => {
      for (const [key, value] of Object.entries(values)) data[key] = structuredClone(value);
    },
    remove: async (keys: string | string[]) => {
      for (const key of [keys].flat()) delete data[key];
    },
  });
  sessionArea = {};
  (globalThis as unknown as { chrome: Record<string, unknown> }).chrome.storage = { session: storage(sessionArea), local: storage({}) };
  (globalThis as unknown as { chrome: Record<string, unknown> }).chrome.webNavigation = { onCommitted: { addListener: () => undefined } };
  browser.addTab({ id: MINE, url: `${SHOP}/cart`, title: 'Cart', groupId: 5, active: true });
  browser.addTab({ id: THEIRS, url: `${SHOP}/orders`, title: 'Orders', groupId: 5 });
});

afterEach(() => {
  vi.restoreAllMocks();
});

const stored = (): unknown => sessionArea['ownerUsing'];
const inputCommands = (): string[] => browser.commands.filter((command) => command.method.startsWith('Input.')).map((command) => command.method);
const navigations = (): string[] => browser.commands.filter((command) => command.method === 'Page.navigate').map((command) => String(command.params?.url));
const keyEvents = (): number => browser.commands.filter((command) => command.method === 'Input.dispatchKeyEvent').length;
const press = [{ press: { key: 'Enter' } }, { press: { key: 'Tab' } }];

describe('the owner-use marks', () => {
  it('marks a tab, once however often it is set, and hands it back', async () => {
    const { setOwnerUsing, ownerUsingTabs, isOwnerUsing } = await load();
    expect(await ownerUsingTabs()).toEqual([]);
    await setOwnerUsing(MINE, true);
    await setOwnerUsing(MINE, true);
    expect(await ownerUsingTabs()).toEqual([MINE]);
    expect(stored()).toEqual([MINE]);
    expect(await isOwnerUsing(MINE)).toBe(true);
    expect(await isOwnerUsing(THEIRS)).toBe(false);
    await setOwnerUsing(MINE, false);
    expect(await ownerUsingTabs()).toEqual([]);
    expect(await isOwnerUsing(MINE)).toBe(false);
  });

  it('keeps other tabs marked when one is handed back, and handing back an unmarked tab changes nothing', async () => {
    const { setOwnerUsing, ownerUsingTabs } = await load();
    await setOwnerUsing(MINE, true);
    await setOwnerUsing(THEIRS, true);
    await setOwnerUsing(MINE, false);
    expect(await ownerUsingTabs()).toEqual([THEIRS]);
    await setOwnerUsing(99, false);
    expect(await ownerUsingTabs()).toEqual([THEIRS]);
  });

  it('forgets a tab that closed, and only that one', async () => {
    const { setOwnerUsing, forgetOwnerUse, ownerUsingTabs } = await load();
    await setOwnerUsing(MINE, true);
    await setOwnerUsing(THEIRS, true);
    await forgetOwnerUse(MINE);
    expect(await ownerUsingTabs()).toEqual([THEIRS]);
    await forgetOwnerUse(MINE);
    expect(await ownerUsingTabs()).toEqual([THEIRS]);
  });

  it('moves a mark to the tab that replaced the marked one, and leaves unmarked tabs alone', async () => {
    const { setOwnerUsing, replaceOwnerUseTab, ownerUsingTabs } = await load();
    await setOwnerUsing(MINE, true);
    await setOwnerUsing(THEIRS, true);
    await replaceOwnerUseTab(40, MINE);
    expect((await ownerUsingTabs()).sort()).toEqual([THEIRS, 40].sort());
    // 41 replaced a tab that was never marked: nothing is marked on its account.
    await replaceOwnerUseTab(41, 99);
    expect((await ownerUsingTabs()).sort()).toEqual([THEIRS, 40].sort());
  });

  it('removes the storage key when the last mark goes, whichever way', async () => {
    const { setOwnerUsing, forgetOwnerUse, replaceOwnerUseTab } = await load();
    await setOwnerUsing(MINE, true);
    expect('ownerUsing' in sessionArea).toBe(true);
    await setOwnerUsing(MINE, false);
    expect('ownerUsing' in sessionArea).toBe(false);
    await setOwnerUsing(MINE, true);
    await forgetOwnerUse(MINE);
    expect('ownerUsing' in sessionArea).toBe(false);
    // A replacement keeps one mark, so the key stays.
    await setOwnerUsing(MINE, true);
    await replaceOwnerUseTab(40, MINE);
    expect(stored()).toEqual([40]);
  });

  it('refuses with the owner message through assertNotOwnerUsing only while marked', async () => {
    const { setOwnerUsing, assertNotOwnerUsing, OwnerUsingError } = await load();
    await expect(assertNotOwnerUsing(MINE)).resolves.toBeUndefined();
    await setOwnerUsing(MINE, true);
    await expect(assertNotOwnerUsing(MINE)).rejects.toThrow(ownerUsingMessage(MINE));
    await expect(assertNotOwnerUsing(MINE)).rejects.toBeInstanceOf(OwnerUsingError);
    await expect(assertNotOwnerUsing(THEIRS)).resolves.toBeUndefined();
  });

  it('ignores a stored value that is not a list of tab ids', async () => {
    const { ownerUsingTabs } = await load();
    sessionArea['ownerUsing'] = 'nope';
    expect(await ownerUsingTabs()).toEqual([]);
    sessionArea['ownerUsing'] = [MINE, 'x', 1.5, null];
    expect(await ownerUsingTabs()).toEqual([MINE]);
  });
});

describe('requests on a tab the owner is using', () => {
  const act = (tab: number) => ({ tab, steps: press, backendIds: [null, null], epoch: 0 });

  it('refuses act at once: no prompt, no input', async () => {
    const { sessionStore, setOwnerUsing, permissionPrompts, call } = await load();
    await sessionStore.register(alice);
    await sessionStore.share(alice.id, MINE, SHOP);
    const asked = vi.spyOn(permissionPrompts, 'authorize');
    await setOwnerUsing(MINE, true);
    await expect(call('page.act', act(MINE))).rejects.toThrow(ownerUsingMessage(MINE));
    expect(asked).not.toHaveBeenCalled();
    expect(permissionPrompts.list()).toEqual([]);
    expect(inputCommands()).toEqual([]);
  });

  it('refuses act without naming a tab when the current tab is the marked one', async () => {
    const { sessionStore, setOwnerUsing, call } = await load();
    await sessionStore.register(alice);
    await sessionStore.share(alice.id, MINE, SHOP);
    await setOwnerUsing(MINE, true);
    await expect(call('page.act', { steps: press, backendIds: [null, null], epoch: 0 })).rejects.toThrow(ownerUsingMessage(MINE));
    expect(inputCommands()).toEqual([]);
  });

  it('refuses run_js at once: no prompt, nothing evaluated', async () => {
    const { sessionStore, setOwnerUsing, permissionPrompts, call } = await load();
    await sessionStore.register(alice);
    await sessionStore.share(alice.id, MINE, SHOP);
    const asked = vi.spyOn(permissionPrompts, 'authorize');
    await setOwnerUsing(MINE, true);
    await expect(call('page.eval', { tab: MINE, expression: '1 + 1' })).rejects.toThrow(ownerUsingMessage(MINE));
    expect(asked).not.toHaveBeenCalled();
    expect(browser.evaluated).toEqual([]);
  });

  it.each([
    ['goto', { action: 'goto' as const, url: `${SHOP}/checkout` }],
    ['reload', { action: 'reload' as const }],
    ['back', { action: 'back' as const }],
    ['forward', { action: 'forward' as const }],
  ])('refuses %s at once: no prompt, no navigation or history command', async (_name, params) => {
    const { sessionStore, setOwnerUsing, permissionPrompts, call } = await load();
    await sessionStore.register(alice);
    await sessionStore.share(alice.id, MINE, SHOP);
    const asked = vi.spyOn(permissionPrompts, 'authorize');
    await setOwnerUsing(MINE, true);
    await expect(call('tabs.navigate', { tab: MINE, ...params })).rejects.toThrow(ownerUsingMessage(MINE));
    expect(asked).not.toHaveBeenCalled();
    expect(permissionPrompts.list()).toEqual([]);
    expect(browser.commands.filter((command) => /^Page\.(navigate|reload|navigateToHistoryEntry|getNavigationHistory)$/.test(command.method))).toEqual([]);
    expect(navigations()).toEqual([]);
    expect(browser.tabs.get(MINE)?.url).toBe(`${SHOP}/cart`);
  });

  it('refuses tabs.close and leaves the tab open, but still switches to it', async () => {
    const { sessionStore, setOwnerUsing, call } = await load();
    await sessionStore.register(alice);
    await sessionStore.share(alice.id, MINE, SHOP);
    await sessionStore.share(alice.id, THEIRS, SHOP);
    await setOwnerUsing(MINE, true);
    await expect(call('tabs.close', { tab: MINE })).rejects.toThrow(ownerUsingMessage(MINE));
    expect(browser.tabs.has(MINE)).toBe(true);
    const switched = await call('tabs.switch', { tab: MINE });
    expect(switched.tab.id).toBe(MINE);
    expect(browser.tabs.get(MINE)?.active).toBe(true);
    // Another tab of the session closes as before, and the marked one once handed back.
    await expect(call('tabs.close', { tab: THEIRS })).resolves.toEqual({ closed: THEIRS });
    await setOwnerUsing(MINE, false);
    await expect(call('tabs.close', { tab: MINE })).resolves.toEqual({ closed: MINE });
    expect(browser.tabs.has(MINE)).toBe(false);
  });

  it('still reads and screenshots the tab', async () => {
    const { sessionStore, siteStore, setOwnerUsing, call } = await load();
    await sessionStore.register(alice);
    await sessionStore.share(alice.id, MINE, SHOP);
    await siteStore.set(SHOP, 'read');
    await setOwnerUsing(MINE, true);
    const read = await call('page.read', { tab: MINE });
    expect(read).toMatchObject({ tab: MINE, url: `${SHOP}/cart` });
    await call('page.screenshot', { tab: MINE, maxEdge: 800 });
    expect(captured.tabs).toEqual([MINE]);
  });

  it('leaves tabs.open alone', async () => {
    const { sessionStore, siteStore, setOwnerUsing, call } = await load();
    await sessionStore.register(alice);
    await sessionStore.share(alice.id, MINE, SHOP);
    await siteStore.set(OTHER, 'allow');
    await setOwnerUsing(MINE, true);
    const opened = await call('tabs.open', { url: `${OTHER}/home` });
    expect(opened.tab.url).toBe(`${OTHER}/home`);
    expect(opened.tab.id).not.toBe(MINE);
    expect(opened.tab.ownerUsing).toBeUndefined();
  });

  it('sets ownerUsing in tabs.list on the marked tab only, and drops it when the tab is handed back', async () => {
    const { sessionStore, siteStore, setOwnerUsing, call } = await load();
    await sessionStore.register(alice);
    await sessionStore.share(alice.id, MINE, SHOP);
    await sessionStore.share(alice.id, THEIRS, SHOP);
    await siteStore.set(SHOP, 'read');
    await setOwnerUsing(MINE, true);
    const marked = (await call('tabs.list', {})).tabs;
    expect(marked.find((tab) => tab.id === MINE)?.ownerUsing).toBe(true);
    expect(marked.find((tab) => tab.id === THEIRS)).toBeDefined();
    expect(marked.find((tab) => tab.id === THEIRS)?.ownerUsing).toBeUndefined();
    await setOwnerUsing(MINE, false);
    const handedBack = (await call('tabs.list', {})).tabs;
    expect(handedBack.every((tab) => tab.ownerUsing === undefined)).toBe(true);
  });

  it('acts, runs script and moves the tab again after it is handed back', async () => {
    const { sessionStore, siteStore, setOwnerUsing, call } = await load();
    await sessionStore.register(alice);
    await sessionStore.share(alice.id, MINE, SHOP);
    await siteStore.set(SHOP, 'allow');
    await setOwnerUsing(MINE, true);
    await expect(call('page.act', act(MINE))).rejects.toThrow(ownerUsingMessage(MINE));
    await setOwnerUsing(MINE, false);
    const result = await call('page.act', act(MINE));
    expect(result.failure).toBeUndefined();
    expect(keyEvents()).toBe(4);
    await expect(call('page.eval', { tab: MINE, expression: '1 + 1' })).resolves.toEqual({ value: 2 });
    await call('tabs.navigate', { tab: MINE, action: 'goto', url: `${SHOP}/checkout` });
    expect(navigations()).toEqual([`${SHOP}/checkout`]);
  });

  it('does not refuse a tab the owner marked in a session that holds another tab', async () => {
    const { sessionStore, siteStore, setOwnerUsing, call } = await load();
    await sessionStore.register(alice);
    await sessionStore.share(alice.id, MINE, SHOP);
    await sessionStore.share(alice.id, THEIRS, SHOP);
    await siteStore.set(SHOP, 'allow');
    await setOwnerUsing(MINE, true);
    const result = await call('page.act', act(THEIRS));
    expect(result.failure).toBeUndefined();
    expect(keyEvents()).toBe(4);
  });

  it('refuses an act whose permission prompt was open when the owner took the tab, after the owner allows', async () => {
    const { sessionStore, setOwnerUsing, permissionPrompts, call } = await load();
    await sessionStore.register(alice);
    await sessionStore.share(alice.id, MINE, SHOP);
    const waiting = call('page.act', act(MINE));
    const outcome = waiting.then(() => 'done', (error: unknown) => (error instanceof Error ? error.message : String(error)));
    await vi.waitFor(() => expect(permissionPrompts.list()).toHaveLength(1));
    await setOwnerUsing(MINE, true);
    await permissionPrompts.decide(permissionPrompts.list()[0]?.id ?? '', 'allow-once');
    expect(await outcome).toBe(ownerUsingMessage(MINE));
    expect(inputCommands()).toEqual([]);
  });

  it('refuses a load whose permission prompt was open when the owner took the tab, after the owner allows', async () => {
    const { sessionStore, setOwnerUsing, permissionPrompts, call } = await load();
    await sessionStore.register(alice);
    await sessionStore.share(alice.id, MINE, SHOP);
    const waiting = call('tabs.navigate', { tab: MINE, action: 'goto', url: `${OTHER}/home` });
    const outcome = waiting.then(() => 'done', (error: unknown) => (error instanceof Error ? error.message : String(error)));
    await vi.waitFor(() => expect(permissionPrompts.list()).toHaveLength(1));
    await setOwnerUsing(MINE, true);
    await permissionPrompts.decide(permissionPrompts.list()[0]?.id ?? '', 'allow-once');
    expect(await outcome).toBe(ownerUsingMessage(MINE));
    expect(navigations()).toEqual([]);
  });

  it('refuses a run_js whose permission prompt was open when the owner took the tab, after the owner allows', async () => {
    const { sessionStore, setOwnerUsing, permissionPrompts, call } = await load();
    await sessionStore.register(alice);
    await sessionStore.share(alice.id, MINE, SHOP);
    const waiting = call('page.eval', { tab: MINE, expression: '1 + 1' });
    const outcome = waiting.then(() => 'done', (error: unknown) => (error instanceof Error ? error.message : String(error)));
    await vi.waitFor(() => expect(permissionPrompts.list()).toHaveLength(1));
    await setOwnerUsing(MINE, true);
    await permissionPrompts.decide(permissionPrompts.list()[0]?.id ?? '', 'allow-once');
    expect(await outcome).toBe(ownerUsingMessage(MINE));
    expect(browser.evaluated).toEqual([]);
  });
});

describe('a batch running when the owner takes the tab', () => {
  it('stops at its next step, reports it as that step\'s failure, and sends no more input', async () => {
    const { sessionStore, siteStore, setOwnerUsing, call } = await load();
    await sessionStore.register(alice);
    await sessionStore.share(alice.id, MINE, SHOP);
    await siteStore.set(SHOP, 'allow');
    browser.beforeCommand = async (id, method) => {
      if (id !== MINE || method !== 'Input.dispatchKeyEvent') return;
      browser.beforeCommand = undefined;
      await setOwnerUsing(MINE, true);
    };
    const result = await call('page.act', { tab: MINE, steps: press, backendIds: [null, null], epoch: 0 });
    expect(result.failure).toEqual({ step: 2, action: 'press', error: ownerUsingMessage(MINE) });
    // Step 1 ran whole (key down and up); step 2 sent nothing.
    expect(keyEvents()).toBe(2);
    expect(result.tab).toBe(MINE);
  });

  it('runs a batch whose last step was the one running to its end, with no failure', async () => {
    const { sessionStore, siteStore, setOwnerUsing, call } = await load();
    await sessionStore.register(alice);
    await sessionStore.share(alice.id, MINE, SHOP);
    await siteStore.set(SHOP, 'allow');
    browser.beforeCommand = async (id, method) => {
      if (id !== MINE || method !== 'Input.dispatchKeyEvent') return;
      browser.beforeCommand = undefined;
      await setOwnerUsing(MINE, true);
    };
    const result = await call('page.act', { tab: MINE, steps: [press[0]!], backendIds: [null], epoch: 0 });
    expect(result.failure).toBeUndefined();
    expect(keyEvents()).toBe(2);
  });

  it('stops a longer batch at the first step after the mark, not later', async () => {
    const { sessionStore, siteStore, setOwnerUsing, call } = await load();
    await sessionStore.register(alice);
    await sessionStore.share(alice.id, MINE, SHOP);
    await siteStore.set(SHOP, 'allow');
    let presses = 0;
    browser.beforeCommand = async (id, method) => {
      if (id !== MINE || method !== 'Input.dispatchKeyEvent') return;
      presses += 1;
      // The second step's key down.
      if (presses === 3) await setOwnerUsing(MINE, true);
    };
    const steps = [press[0]!, press[1]!, press[0]!];
    const result = await call('page.act', { tab: MINE, steps, backendIds: [null, null, null], epoch: 0 });
    expect(result.failure).toEqual({ step: 3, action: 'press', error: ownerUsingMessage(MINE) });
    expect(keyEvents()).toBe(4);
  });
});

describe('the panel\'s part', () => {
  it('marks the tab, reports it in panel.state, and hands it back', async () => {
    const { handlePanelRequest } = await load();
    expect(((await handlePanelRequest({ type: 'panel.state', tabId: MINE })) as { ownerUsing: number[] }).ownerUsing).toEqual([]);
    expect(await handlePanelRequest({ type: 'panel.ownerUse', tabId: MINE, using: true })).toEqual({ ok: true });
    expect(((await handlePanelRequest({ type: 'panel.state', tabId: MINE })) as { ownerUsing: number[] }).ownerUsing).toEqual([MINE]);
    expect(stored()).toEqual([MINE]);
    await handlePanelRequest({ type: 'panel.ownerUse', tabId: MINE, using: false });
    expect(((await handlePanelRequest({ type: 'panel.state', tabId: MINE })) as { ownerUsing: number[] }).ownerUsing).toEqual([]);
    expect('ownerUsing' in sessionArea).toBe(false);
  });

  it('marks the panel\'s own tab when the request names none', async () => {
    const { handlePanelRequest } = await load();
    await handlePanelRequest({ type: 'panel.ownerUse', using: true });
    // The active tab of the window, which is MINE.
    expect(stored()).toEqual([MINE]);
  });

  it('says the current tab is held when a registered session shares it, and not otherwise', async () => {
    const { handlePanelRequest, sessionStore } = await load();
    const state = async () => (await handlePanelRequest({ type: 'panel.state', tabId: THEIRS })) as { currentTabHeld?: boolean };
    expect((await state()).currentTabHeld ?? false).toBe(false);
    await sessionStore.register(alice);
    // A session with no group and no share does not hold it.
    expect((await state()).currentTabHeld ?? false).toBe(false);
    await sessionStore.share(alice.id, THEIRS, undefined);
    expect((await state()).currentTabHeld).toBe(true);
    // Another tab of the same session is not the panel's tab.
    const other = (await handlePanelRequest({ type: 'panel.state', tabId: MINE })) as { currentTabHeld?: boolean };
    expect(other.currentTabHeld ?? false).toBe(false);
  });

  it('refuses a request with no boolean using', async () => {
    const { handlePanelRequest } = await load();
    for (const request of [
      { type: 'panel.ownerUse' },
      { type: 'panel.ownerUse', tabId: MINE },
      { type: 'panel.ownerUse', tabId: MINE, using: 'true' },
      { type: 'panel.ownerUse', tabId: MINE, using: 1 },
      { type: 'panel.ownerUse', tabId: MINE, using: null },
    ]) {
      await expect(handlePanelRequest(request as never), JSON.stringify(request)).rejects.toThrow('Invalid panel request');
    }
    expect(stored()).toBeUndefined();
  });
});
