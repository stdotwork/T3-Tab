import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { fitsFormat, formatChecks, formatError, SET_VALUE_IN, SET_VALUE_TYPES, type SetValueResult } from '../src/field-values';

describe('the value formats of inputs the browser draws', () => {
  it('takes each type\'s own value format', () => {
    const good: Record<string, string[]> = {
      time: ['19:30', '07:05', '19:30:15', '19:30:15.250'],
      date: ['2026-12-01', '10000-01-01'],
      'datetime-local': ['2026-12-01T19:30', '2026-12-01T19:30:05'],
      month: ['2026-12'],
      week: ['2026-W49'],
      color: ['#ff8800', '#FF8800'],
      range: ['70', '-3', '0.5', '.5', '1e2'],
    };
    for (const [type, values] of Object.entries(good)) {
      for (const value of values) expect(fitsFormat(type, value), `${type} ${value}`).toBe(true);
    }
    expect(SET_VALUE_TYPES).toEqual(Object.keys(good));
  });

  it('refuses what a person would write but the input does not take', () => {
    const bad: Record<string, string[]> = {
      time: ['7:30 pm', '7:30', '1930', '19.30'],
      date: ['12/01/2026', '2026-12-1', 'tomorrow'],
      'datetime-local': ['2026-12-01 19:30', '2026-12-01'],
      month: ['December 2026', '2026-12-01'],
      week: ['2026-49', 'W49'],
      color: ['orange', '#f80', 'ff8800'],
      range: ['seventy', '70%', ''],
    };
    for (const [type, values] of Object.entries(bad)) {
      for (const value of values) expect(fitsFormat(type, value), `${type} ${value}`).toBe(false);
    }
  });

  it('lets an empty value clear a date or a time, and is false for a type it does not know', () => {
    expect(fitsFormat('time', '')).toBe(true);
    expect(fitsFormat('date', '')).toBe(true);
    expect(fitsFormat('color', '')).toBe(false);
    expect(fitsFormat('text', '19:30')).toBe(false);
    expect(formatChecks('19:30')).toMatchObject({ time: true, date: false, range: false });
  });

  it('says the format in one line', () => {
    const error = formatError('e14', 'time', '7:30 pm');
    expect(error).toBe('e14 is a time input and takes a time as HH:MM, 24-hour, such as 19:30; "7:30 pm" is not one it accepts');
    expect(error).not.toContain('\n');
  });
});

/** A stand-in for a page's input: its `value` setter empties what the browser would not take, as Chromium's does. */
class FakeInput {
  type: string;
  events: string[] = [];
  focused = false;
  private stored = '';
  constructor(type: string, value = '') {
    this.type = type;
    this.stored = value;
  }
  focus(): void {
    this.focused = true;
  }
  dispatchEvent(event: { type: string }): boolean {
    this.events.push(event.type);
    return true;
  }
}
Object.defineProperty(FakeInput.prototype, 'value', {
  get(this: { stored: string }) {
    return this.stored;
  },
  set(this: { stored: string; type: string }, value: string) {
    this.stored = this.type === 'time' && /^2[4-9]|^[3-9]\d/.test(value) ? '' : value;
  },
});

class FakeElement {
  selected = false;
  focused = false;
  focus(): void {
    this.focused = true;
  }
  select(): void {
    this.selected = true;
  }
}

describe('setting a drawn input\'s value in the page', () => {
  const globals = globalThis as Record<string, unknown>;
  const saved = { input: globals.HTMLInputElement, event: globals.Event };
  let run: (element: object, fits: Record<string, boolean>, wanted: string, prepare: boolean) => SetValueResult;
  beforeAll(() => {
    globals.HTMLInputElement = FakeInput;
    globals.Event = class {
      constructor(readonly type: string) {}
    };
    // eslint-disable-next-line @typescript-eslint/no-implied-eval -- the page function is a string, as CDP takes it
    const declared = new Function(`return (${SET_VALUE_IN})`)() as (this: object, ...args: unknown[]) => SetValueResult;
    run = (element, fits, wanted, prepare) => declared.call(element, fits, wanted, prepare);
  });
  afterAll(() => {
    globals.HTMLInputElement = saved.input;
    globals.Event = saved.event;
  });

  it('sets a value that fits and sends input and change', () => {
    const input = new FakeInput('time');
    expect(run(input, formatChecks('19:30'), '19:30', true)).toEqual({ set: true });
    expect((input as unknown as { value: string }).value).toBe('19:30');
    expect(input.events).toEqual(['input', 'change']);
    expect(input.focused).toBe(true);
  });

  it('refuses a value that does not fit, and one the browser empties, leaving the value it had', () => {
    const input = new FakeInput('time', '08:00');
    expect(run(input, formatChecks('7:30 pm'), '7:30 pm', true)).toEqual({ refused: 'time' });
    expect(run(input, formatChecks('25:00'), '25:00', true)).toEqual({ refused: 'time' });
    expect((input as unknown as { value: string }).value).toBe('08:00');
    expect(input.events).toEqual([]);
  });

  it('answers that any other element takes text, focusing and selecting it only for a fill', () => {
    const text = new FakeInput('text');
    expect(run(text, formatChecks('19:30'), '19:30', false)).toEqual({ text: true });
    expect(text.focused).toBe(false);
    const field = new FakeElement();
    expect(run(field, formatChecks('x'), 'x', true)).toEqual({ text: true });
    expect(field.focused && field.selected).toBe(true);
  });
});
