/**
 * Inputs the browser draws as controls of its own (`time`, `date`, `datetime-local`, `month`, `week`, `color` and
 * `range`). They take no inserted text: a date's or a time's inner fields answer key presses only, one part at a time,
 * and a color well or a slider no text at all. So `fill` and `type` set their value whole, in the format the input's
 * `value` uses, and send `input` and `change` as a person's edit does.
 */

/** How each such input writes its value, and an example. */
const FORMATS: Record<string, { pattern: RegExp; says: string }> = {
  time: { pattern: /^\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?$/, says: 'a time as HH:MM, 24-hour, such as 19:30' },
  date: { pattern: /^\d{4,}-\d{2}-\d{2}$/, says: 'a date as YYYY-MM-DD, such as 2026-12-01' },
  'datetime-local': {
    pattern: /^\d{4,}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?$/,
    says: 'a date and time as YYYY-MM-DDTHH:MM, such as 2026-12-01T19:30',
  },
  month: { pattern: /^\d{4,}-\d{2}$/, says: 'a month as YYYY-MM, such as 2026-12' },
  week: { pattern: /^\d{4,}-W\d{2}$/, says: 'a week as YYYY-Www, such as 2026-W49' },
  color: { pattern: /^#[0-9a-fA-F]{6}$/, says: 'a color as #rrggbb, such as #ff8800' },
  range: { pattern: /^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?$/, says: 'a number, such as 70' },
};

/** The input types whose value `fill` and `type` set whole. */
export const SET_VALUE_TYPES: readonly string[] = Object.keys(FORMATS);

/** Whether `value` is written the way an input of `type` takes it. An empty value clears a date or a time. */
export function fitsFormat(type: string, value: string): boolean {
  const format = FORMATS[type];
  if (format === undefined) return false;
  if (value === '') return type !== 'color' && type !== 'range';
  return format.pattern.test(value);
}

/** For each such type, whether `value` fits it: what the page function below is given. */
export function formatChecks(value: string): Record<string, boolean> {
  return Object.fromEntries(SET_VALUE_TYPES.map((type) => [type, fitsFormat(type, value)]));
}

/** The one-line error of a value an input of `type` does not take. */
export function formatError(ref: string, type: string, value: string): string {
  const says = FORMATS[type]?.says ?? 'another format';
  return `${ref} is a ${type} input and takes ${says}; ${JSON.stringify(value)} is not one it accepts`;
}

/** What `SET_VALUE_IN` did: set the value, found an input of another kind, or refused the value for this type. */
export type SetValueResult = { set: true } | { text: true } | { refused: string };

/**
 * A function declaration for `Runtime.callFunctionOn`, run in the page with `this` the element and the arguments
 * `(fits, wanted, prepare)`. On an input of a type above: refuses a value that does not fit its format (`fits`, from
 * `formatChecks`) or that the browser then empties (an hour of 25, say: the value it had is put back), else sets it through the input's own setter,
 * which a page's framework cannot have wrapped on the element, and sends `input` and `change`; it answers `{ set: true }`
 * or `{ refused: <type> }`. Any other element: when `prepare` is set, does what a fill does before its text goes in
 * (focus it and select what it holds); it answers `{ text: true }`.
 */
export const SET_VALUE_IN = `function (fits, wanted, prepare) {
  const input = this instanceof HTMLInputElement ? this : undefined;
  const type = input === undefined ? undefined : input.type.toLowerCase();
  if (type === undefined || !Object.prototype.hasOwnProperty.call(fits, type)) {
    if (!prepare) return { text: true };
    if (typeof this.focus === 'function') this.focus();
    if (typeof this.select === 'function') {
      this.select();
      return { text: true };
    }
    const selection = getSelection();
    if (selection === null) return { text: true };
    const range = document.createRange();
    range.selectNodeContents(this);
    selection.removeAllRanges();
    selection.addRange(range);
    return { text: true };
  }
  if (fits[type] !== true) return { refused: type };
  const own = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  const write = (value) => {
    if (own === undefined || own.set === undefined) input.value = value;
    else own.set.call(input, value);
  };
  const before = input.value;
  input.focus();
  write(wanted);
  if (wanted !== '' && input.value === '') {
    write(before);
    return { refused: type };
  }
  input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  return { set: true };
}`;

/**
 * An expression that runs `SET_VALUE_IN` on the focused element (inside open shadow roots), for a `type` with no ref,
 * or answers that it takes text when nothing is focused.
 */
export function setFocusedValueExpression(wanted: string): string {
  return `(() => {
    let element = document.activeElement ?? null;
    while (element !== null && element.shadowRoot && element.shadowRoot.activeElement) {
      element = element.shadowRoot.activeElement;
    }
    if (element === null) return { text: true };
    return (${SET_VALUE_IN}).call(element, ${JSON.stringify(formatChecks(wanted))}, ${JSON.stringify(wanted)}, false);
  })()`;
}
