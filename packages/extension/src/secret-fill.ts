import type { ActTarget, ToolSession } from '@backseat-browser/protocol';

import type { PromptTab } from './permissions';

/**
 * An agent's `fill` with `secret`: the owner enters the value in the side panel, and the extension types it into the field.
 * The value goes from the panel to the service worker and into the page; it is never part of a request, a reply or a
 * prompt notice, so neither the daemon, the MCP server nor the agent sees it.
 */
export interface SecretRequest {
  id: string;
  origin: string;
  session: ToolSession;
  tab: PromptTab;
  /** The field as the session's reads printed it (role and name), when the MCP server described the step. */
  field?: ActTarget;
}

export interface SecretRequestsOptions {
  timeoutMs?: number | (() => number | Promise<number>);
  onChange?: (pending: SecretRequest[]) => void;
  makeId?: () => string;
}

interface Pending extends SecretRequest {
  resolve(value: string): void;
  reject(error: Error): void;
  timer: ReturnType<typeof setTimeout>;
}

/** Why a step fails whose request was withdrawn; the daemon has stopped waiting, so nobody reads it. */
const WITHDRAWN = 'The agent stopped waiting for this batch, so the request for the value was withdrawn.';

/** Most characters of a value the owner may enter; more is not a secret a field takes. */
export const MAX_SECRET_LENGTH = 5_000;

/**
 * The waiting requests for a value only the owner may enter. Each waits like a permission prompt: until the owner fills or
 * declines it in the side panel, the request times out, the session ends, or the daemon stops waiting for the batch. A
 * declined, lapsed or withdrawn request fails the step.
 */
export class SecretRequests {
  private readonly pending = new Map<string, Pending>();
  private readonly timeoutMs: number | (() => number | Promise<number>);
  private readonly onChange: (pending: SecretRequest[]) => void;
  private readonly makeId: () => string;

  constructor(options: SecretRequestsOptions = {}) {
    this.timeoutMs = options.timeoutMs ?? 60_000;
    this.onChange = options.onChange ?? (() => undefined);
    this.makeId = options.makeId ?? (() => crypto.randomUUID());
  }

  /**
   * Waits for the owner's value. Throws when the owner declines, the request times out or the session ends, and when
   * `signal` aborts (the daemon stopped waiting for the batch), which withdraws the request first.
   */
  async ask(request: Omit<SecretRequest, 'id'>, signal?: AbortSignal): Promise<string> {
    const id = this.makeId();
    const timeoutMs = typeof this.timeoutMs === 'function' ? await this.timeoutMs() : this.timeoutMs;
    if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new Error('The permission timeout is invalid');
    if (signal?.aborted === true) throw new Error(WITHDRAWN);
    return await new Promise<string>((resolve, reject) => {
      const withdraw = (): void => {
        if (this.remove(id) !== undefined) reject(new Error(WITHDRAWN));
      };
      const done = (): void => signal?.removeEventListener('abort', withdraw);
      const timer = setTimeout(() => {
        done();
        if (this.remove(id) !== undefined) reject(new Error(`The owner did not enter the value on ${request.origin} in time.`));
      }, timeoutMs);
      this.pending.set(id, {
        id,
        ...request,
        resolve: (value) => {
          done();
          resolve(value);
        },
        reject: (error) => {
          done();
          reject(error);
        },
        timer,
      });
      signal?.addEventListener('abort', withdraw, { once: true });
      this.emit();
    });
  }

  /** The owner's value for a waiting request. */
  fill(id: string, value: string): void {
    if (typeof value !== 'string' || value === '') throw new Error('Enter a value, or decline');
    if (value.length > MAX_SECRET_LENGTH) throw new Error(`The value is longer than ${MAX_SECRET_LENGTH} characters`);
    const request = this.remove(id);
    if (request === undefined) throw new Error('That request is no longer waiting');
    request.resolve(value);
  }

  decline(id: string): void {
    const request = this.remove(id);
    if (request === undefined) throw new Error('That request is no longer waiting');
    request.reject(new Error(`The owner declined to enter the value on ${request.origin}.`));
  }

  cancelSession(sessionId: string): void {
    for (const request of this.pending.values()) {
      if (request.session.id !== sessionId) continue;
      this.remove(request.id);
      request.reject(new Error('The session ended before the owner entered the value.'));
    }
  }

  list(): SecretRequest[] {
    return [...this.pending.values()].map(({ id, origin, session, tab, field }) => ({ id, origin, session, tab, ...(field === undefined ? {} : { field }) }));
  }

  private remove(id: string): Pending | undefined {
    const request = this.pending.get(id);
    if (request === undefined) return undefined;
    clearTimeout(request.timer);
    this.pending.delete(id);
    this.emit();
    return request;
  }

  private emit(): void {
    try {
      this.onChange(this.list());
    } catch {
      // The request still waits in the side panel.
    }
  }
}
