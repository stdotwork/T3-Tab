import { forgetPrivateWorld, privateWorld, sendCommand } from './cdp';

/** Where the page got a click that did not arrive where it was sent. */
export interface MissedClick {
  x: number;
  y: number;
}

/** Longer than a click takes in a hidden tab, where the browser can hold the move for about a second. */
const GUARD_LIFETIME_MS = 5_000;
const GUARD_KEY = '__backseatBrowserClickGuard';

/**
 * Runs in Backseat Browser's own world of the top document, so the page's scripts do not see it. Watches the press, the
 * release and the click from the capture phase of the window, and holds back each one that arrives neither within 2
 * pixels of the point it was sent to nor on the element (`this`, when the element is in this document); once one is
 * held back, the rest of that click is too. It stops listening after the click, or after its lifetime when no click
 * comes (a dialog held the release back), so the owner's own clicks are not checked later.
 */
const ARM = `function (x, y, lifetimeMs, key) {
  globalThis[key]?.stop();
  const element = this instanceof Element ? this : null;
  const until = performance.now() + lifetimeMs;
  const types = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'];
  const state = { missed: null };
  const check = (event) => {
    if (performance.now() > until) return state.done();
    if (!event.isTrusted) return;
    if (event.type === 'click') state.done();
    if (state.missed === null) {
      const near = Math.abs(event.clientX - x) <= 2 && Math.abs(event.clientY - y) <= 2;
      if (near || (element !== null && event.composedPath().includes(element))) return;
      state.missed = { x: event.clientX, y: event.clientY };
    }
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  state.done = () => {
    for (const type of types) removeEventListener(type, check, true);
  };
  state.stop = () => {
    state.done();
    if (globalThis[key] === state) delete globalThis[key];
  };
  for (const type of types) addEventListener(type, check, true);
  globalThis[key] = state;
}`;

const DISARM = `(() => { const state = globalThis[${JSON.stringify(GUARD_KEY)}]; if (!state) return null; state.stop(); return state.missed; })()`;

/** A guard armed for one click; `disarm` answers where the page got the click when it was held back. */
export interface ClickGuard {
  disarm(): Promise<MissedClick | undefined>;
}

/**
 * Arms the guard for a click at `x`, `y` (CSS pixels of the top frame's viewport, as `Input.dispatchMouseEvent` takes
 * them) on the element `backendId`. Returns undefined when the page cannot be watched (a document replaced meanwhile):
 * the click then goes unchecked, as it would without the guard.
 */
export async function armClickGuard(tabId: number, backendId: number, x: number, y: number): Promise<ClickGuard | undefined> {
  let contextId: number;
  try {
    contextId = await privateWorld(tabId);
  } catch {
    forgetPrivateWorld(tabId);
    return undefined;
  }
  // The element in this world, when it is in the top document; one inside a frame is watched by its point alone.
  const objectId = await sendCommand<{ object?: { objectId?: string } }>(tabId, 'DOM.resolveNode', { backendNodeId: backendId, executionContextId: contextId }).then(
    (resolved) => resolved.object?.objectId,
    () => undefined,
  );
  try {
    const armed = await sendCommand<{ exceptionDetails?: unknown }>(tabId, 'Runtime.callFunctionOn', {
      functionDeclaration: ARM,
      ...(objectId === undefined ? { executionContextId: contextId } : { objectId }),
      arguments: [{ value: x }, { value: y }, { value: GUARD_LIFETIME_MS }, { value: GUARD_KEY }],
      returnByValue: true,
    });
    if (armed.exceptionDetails !== undefined) return undefined;
  } catch {
    forgetPrivateWorld(tabId);
    return undefined;
  }
  return {
    async disarm() {
      try {
        const answer = await sendCommand<{ result?: { value?: unknown } }>(tabId, 'Runtime.evaluate', {
          contextId,
          expression: DISARM,
          returnByValue: true,
        });
        return parseMissed(answer.result?.value);
      } catch {
        // The click replaced the document, or a dialog holds the page: the guard ends with its world or its lifetime.
        return undefined;
      }
    },
  };
}

function parseMissed(value: unknown): MissedClick | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const { x, y } = value as { x?: unknown; y?: unknown };
  return typeof x === 'number' && typeof y === 'number' && Number.isFinite(x) && Number.isFinite(y) ? { x, y } : undefined;
}
