import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SecretRequests, type SecretRequest } from '../src/secret-fill';

const session = { id: 's1', name: 'Claude Code · 1' };
const ask = { origin: 'https://bank.test', session, tab: { id: 7, title: 'Sign in' }, field: { role: 'textbox', name: 'Password' } };

let changes: SecretRequest[][];
let requests: SecretRequests;
let ids = 0;

beforeEach(() => {
  vi.useFakeTimers();
  changes = [];
  requests = new SecretRequests({ timeoutMs: 1_000, onChange: (pending) => changes.push(pending), makeId: () => `r${(ids += 1)}` });
});

afterEach(() => vi.useRealTimers());

const waiting = async (): Promise<string> => {
  await vi.advanceTimersByTimeAsync(0);
  const [first] = requests.list();
  if (first === undefined) throw new Error('nothing waits');
  return first.id;
};

describe('a request for a value only the owner enters', () => {
  it('waits with the field, site and tab, and hands the value the owner entered to the step alone', async () => {
    const value = requests.ask(ask);
    const id = await waiting();
    expect(requests.list()).toEqual([{ id, ...ask }]);
    requests.fill(id, 'hunter2-long');
    await expect(value).resolves.toBe('hunter2-long');
    expect(requests.list()).toEqual([]);
    // What the panel and the badge are told never holds the value.
    expect(changes.length).toBeGreaterThan(0);
    expect(JSON.stringify(changes)).not.toContain('hunter2');
  });

  it('fails the step when the owner declines, the request times out or the session ends', async () => {
    const declined = requests.ask(ask);
    requests.decline(await waiting());
    await expect(declined).rejects.toThrow('The owner declined to enter the value on https://bank.test.');

    const lapsed = requests.ask(ask);
    const check = expect(lapsed).rejects.toThrow('The owner did not enter the value on https://bank.test in time.');
    await vi.advanceTimersByTimeAsync(1_000);
    await check;

    const ended = requests.ask(ask);
    await waiting();
    requests.cancelSession('s1');
    await expect(ended).rejects.toThrow('The session ended before the owner entered the value.');
    expect(requests.list()).toEqual([]);
  });

  it('withdraws the request when the daemon stops waiting for the batch, so a value entered after that types nothing', async () => {
    const batch = new AbortController();
    const value = requests.ask(ask, batch.signal);
    value.catch(() => undefined);
    const id = await waiting();
    batch.abort();
    expect(requests.list()).toEqual([]);
    expect(changes.at(-1)).toEqual([]);
    expect(() => requests.fill(id, 'hunter2-long')).toThrow('That request is no longer waiting');
    await expect(value).rejects.toThrow('The agent stopped waiting for this batch, so the request for the value was withdrawn.');
  });

  it('shows nothing for a batch the daemon stopped waiting for before it asked', async () => {
    const batch = new AbortController();
    batch.abort();
    await expect(requests.ask(ask, batch.signal)).rejects.toThrow('withdrawn');
    expect(changes).toEqual([]);
  });

  it('refuses an empty value or one already answered, and leaves the request waiting on an empty one', async () => {
    const value = requests.ask(ask);
    const id = await waiting();
    expect(() => requests.fill(id, '')).toThrow('Enter a value, or decline');
    expect(requests.list()).toHaveLength(1);
    requests.fill(id, 'x');
    await expect(value).resolves.toBe('x');
    expect(() => requests.fill(id, 'again')).toThrow('That request is no longer waiting');
    expect(() => requests.decline(id)).toThrow('That request is no longer waiting');
  });
});
