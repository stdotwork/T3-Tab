import { PROTOCOL_VERSION, type BrowserMethod, type BrowserMethods, type PageReadResult, type ToolSession } from '@backseat-browser/protocol';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FakeBrowser } from './fake-browser';

const daemon = vi.hoisted(() => ({
  askDaemon: vi.fn(),
  daemonLinkState: vi.fn(),
  sendPromptNotice: vi.fn(),
}));
vi.mock('../src/daemon-link', () => daemon);

/** Settling and the page read are stand-ins, as in the other request tests: the read echoes the tab. */
const settling = vi.hoisted(() => ({ onSettle: undefined as (() => void) | undefined }));
vi.mock('../src/settle', () => ({
  sleep: async () => undefined,
  settlePage: async () => {
    settling.onSettle?.();
    return { settled: true, timedOut: false, elapsedMs: 0 };
  },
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

const browser = new FakeBrowser();
const alice: ToolSession = { id: 'session-alice', name: 'Alice · 1' };
const SHOP = 'https://shop.test';
const MINE = 7;
const NOT_RUN = 'The agent stopped waiting for this request, so it was not run.';

async function load() {
  // The runtime builds its stores from `chrome` when it is first imported, so the stubs come first.
  const [runtime, requests, cdp] = await Promise.all([import('../src/runtime'), import('../src/requests'), import('../src/cdp')]);
  cdp.initCdp();
  const call = async <M extends BrowserMethod>(method: M, params: BrowserMethods[M]['params'], signal: AbortSignal): Promise<BrowserMethods[M]['result']> =>
    (await requests.handleRequest({ type: 'browser.request', protocolVersion: PROTOCOL_VERSION, requestId: 'r', method, session: alice, params } as never, signal)) as BrowserMethods[M]['result'];
  await runtime.sessionStore.register(alice);
  await runtime.sessionStore.share(alice.id, MINE, SHOP);
  return { ...runtime, call };
}

const outcome = (promise: Promise<unknown>): Promise<string> =>
  promise.then(
    () => 'done',
    (error: unknown) => (error instanceof Error ? error.message : String(error)),
  );

beforeEach(() => {
  vi.resetModules();
  daemon.askDaemon.mockReset();
  daemon.sendPromptNotice.mockReset();
  browser.reset();
  browser.install();
  const storage = (data: Record<string, unknown>) => ({
    get: async (keys: string | string[]) => Object.fromEntries([keys].flat().filter((key) => key in data).map((key) => [key, structuredClone(data[key])])),
    set: async (values: Record<string, unknown>) => {
      for (const [key, value] of Object.entries(values)) data[key] = structuredClone(value);
    },
    remove: async (keys: string | string[]) => {
      for (const key of [keys].flat()) delete data[key];
    },
  });
  (globalThis as unknown as { chrome: Record<string, unknown> }).chrome.storage = { session: storage({}), local: storage({}) };
  (globalThis as unknown as { chrome: Record<string, unknown> }).chrome.webNavigation = { onCommitted: { addListener: () => undefined } };
  browser.addTab({ id: MINE, url: `${SHOP}/cart`, title: 'Cart', groupId: 5, active: true });
});

afterEach(() => {
  vi.restoreAllMocks();
  settling.onSettle = undefined;
});

const keyEvents = (): number => browser.commands.filter((command) => command.method === 'Input.dispatchKeyEvent').length;
const press = [{ press: { key: 'Enter' } }, { press: { key: 'Tab' } }];
const act = { tab: MINE, steps: press, backendIds: [null, null], epoch: 0 };

describe('a request the background program stopped waiting for, on a site that needs no prompt', () => {
  it('runs no script when the cancel came before the script started', async () => {
    const { siteStore, call } = await load();
    await siteStore.set(SHOP, 'allow');
    const request = new AbortController();
    // The cancel arrives while the extension is still finding the page's context, before the script is sent.
    browser.beforeCommand = (_tab, method) => {
      if (method === 'Runtime.compileScript') request.abort();
    };
    expect(await outcome(call('page.eval', { tab: MINE, expression: '1 + 1' }, request.signal))).toBe(NOT_RUN);
    expect(browser.evaluated).toEqual([]);
  });

  it('runs no step of a batch cancelled before it started', async () => {
    const { siteStore, call } = await load();
    await siteStore.set(SHOP, 'allow');
    const request = new AbortController();
    request.abort();
    expect(await outcome(call('page.act', act, request.signal))).toBe(NOT_RUN);
    expect(keyEvents()).toBe(0);
  });

  it('keeps the steps already sent and starts no more once the batch is cancelled', async () => {
    const { siteStore, call } = await load();
    await siteStore.set(SHOP, 'allow');
    const request = new AbortController();
    browser.beforeCommand = (_tab, method) => {
      if (method === 'Input.dispatchKeyEvent') request.abort();
    };
    expect(await outcome(call('page.act', act, request.signal))).toBe(NOT_RUN);
    // Step 1 ran whole (key down and up); step 2 sent nothing.
    expect(keyEvents()).toBe(2);
  });

  it('sends no key when the batch is cancelled while the page settles before that step', async () => {
    const { siteStore, call } = await load();
    await siteStore.set(SHOP, 'allow');
    const request = new AbortController();
    // A field step leaves its settle to the next step that acts on the page's answer: the cancel arrives during it.
    settling.onSettle = () => request.abort();
    const typed = { tab: MINE, steps: [{ type: { text: 'abc' } }, { press: { key: 'Enter' } }], backendIds: [null, null], epoch: 0 };
    expect(await outcome(call('page.act', typed, request.signal))).toBe(NOT_RUN);
    expect(browser.commands.filter((command) => command.method === 'Input.insertText')).toHaveLength(1);
    expect(keyEvents()).toBe(0);
  });

  it('does not move the tab when the load is cancelled while the extension prepares it', async () => {
    const { siteStore, call } = await load();
    await siteStore.set(SHOP, 'allow');
    const request = new AbortController();
    browser.beforeCommand = (_tab, method) => {
      if (method === 'Emulation.setFocusEmulationEnabled') request.abort();
    };
    expect(await outcome(call('tabs.navigate', { tab: MINE, action: 'goto', url: `${SHOP}/next` }, request.signal))).toBe(NOT_RUN);
    expect(browser.commands.filter((command) => command.method === 'Page.navigate')).toEqual([]);
  });

  it('takes no screenshot when it is cancelled while the extension prepares it', async () => {
    const { siteStore, call } = await load();
    await siteStore.set(SHOP, 'read');
    const request = new AbortController();
    browser.beforeCommand = (_tab, method) => {
      if (method === 'Page.getLayoutMetrics') request.abort();
    };
    expect(await outcome(call('page.screenshot', { tab: MINE, maxEdge: 320 }, request.signal))).toBe(NOT_RUN);
    expect(browser.commands.filter((command) => command.method === 'Page.captureScreenshot')).toEqual([]);
  });

  it('closes no tab when the close was cancelled', async () => {
    const { call } = await load();
    const request = new AbortController();
    request.abort();
    expect(await outcome(call('tabs.close', { tab: MINE }, request.signal))).toBe(NOT_RUN);
    expect((await chrome.tabs.get(MINE)).id).toBe(MINE);
  });
});

describe('an Allow once that lands as the request is cancelled', () => {
  it('runs no script', async () => {
    const { permissionPrompts, call } = await load();
    const request = new AbortController();
    const result = outcome(call('page.eval', { tab: MINE, expression: '1 + 1' }, request.signal));
    await vi.waitFor(() => expect(permissionPrompts.list()).toHaveLength(1));
    // The owner's answer and the cancel in the same turn: the answer is applied first.
    const decided = permissionPrompts.decide(permissionPrompts.list()[0]?.id ?? '', 'allow-once');
    request.abort();
    await decided;
    expect(await result).toBe(NOT_RUN);
    expect(browser.evaluated).toEqual([]);
  });

  it('runs no step of a batch', async () => {
    const { permissionPrompts, call } = await load();
    const request = new AbortController();
    const result = outcome(call('page.act', act, request.signal));
    await vi.waitFor(() => expect(permissionPrompts.list()).toHaveLength(1));
    const decided = permissionPrompts.decide(permissionPrompts.list()[0]?.id ?? '', 'allow-once');
    request.abort();
    await decided;
    expect(await result).toBe(NOT_RUN);
    expect(keyEvents()).toBe(0);
  });
});
