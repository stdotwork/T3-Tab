import type { AgentImage } from '@backseat-browser/protocol';

import type { PickedElement } from '../../../src/element-pick';

/**
 * A picked element as a message carries it. To a T3 thread it goes as T3 Code's own composer context, an `element` record
 * (`ElementContextRecord` in T3's `packages/contracts/src/composerContext.ts`), referenced from the text by the link T3's
 * composer writes (`[label](t3-context://v1/element/<id>)`), which T3's server turns into the context the provider reads.
 * To a direct run it goes as a short block of text after the message. The crop goes as an image attachment either way.
 */
export interface DraftElement {
  /** The panel's own id for it, also the record's `contextId`. */
  key: string;
  element: PickedElement;
}

/** T3's element record, version 1, with every field it requires. */
export interface T3ElementRecord {
  version: 1;
  contextId: string;
  label: string;
  kind: 'element';
  pageUrl: string;
  pageTitle: string | null;
  tagName: string;
  selector: string | null;
  htmlPreview: string;
  componentName: null;
  source: null;
  styles: string;
}

export interface T3MessageContext {
  version: 1;
  records: T3ElementRecord[];
}

/** T3's limits (`composerContext.ts`): labels 200, short strings 2,048, the HTML preview 8,000 characters. */
const LABEL_MAX = 200;
const SHORT_MAX = 2_048;
const HTML_PREVIEW_MAX = 8_000;
const CONTEXT_HREF = 't3-context://v1/element/';

const cut = (text: string, max: number): string => (text.length <= max ? text : `${text.slice(0, max - 1)}…`);

/** A label that cannot end the link it sits in or start a new line. */
export function linkLabel(label: string): string {
  return cut(label.replace(/[[\]]/g, (bracket) => (bracket === '[' ? '(' : ')')).replace(/\s+/g, ' ').trim() || 'element', LABEL_MAX);
}

/** A new id for a picked element, in the form T3 takes for a context id (`[a-z0-9_-]{1,128}`). */
export function newElementKey(): string {
  return `backseatbrowser-element-${crypto.randomUUID()}`;
}

/** The element's lines as Backseat Browser reads it, as an HTML comment ahead of its HTML, since T3's record has no field for them. */
function readComment(lines: readonly string[]): string {
  if (lines.length === 0) return '';
  const body = lines.join('\n').replace(/--/g, '- -');
  return `<!-- As Backseat Browser reads it:\n${body}\n-->\n`;
}

export function t3Record(draft: DraftElement): T3ElementRecord {
  const { element } = draft;
  return {
    version: 1,
    contextId: draft.key,
    label: linkLabel(element.label),
    kind: 'element',
    pageUrl: cut(element.url, SHORT_MAX),
    pageTitle: element.title === '' ? null : cut(element.title, SHORT_MAX),
    tagName: cut(element.tagName.trim() || 'element', 255),
    selector: element.selector === null ? null : cut(element.selector, SHORT_MAX),
    htmlPreview: cut(`${readComment(element.lines)}${element.html}`, HTML_PREVIEW_MAX),
    componentName: null,
    source: null,
    styles: '',
  };
}

/** The message's context for T3, or nothing when no element was picked. */
export function t3Context(drafts: readonly DraftElement[]): T3MessageContext | undefined {
  return drafts.length === 0 ? undefined : { version: 1, records: drafts.map(t3Record) };
}

/** The links T3's server reads the records from, on lines after the owner's words. */
export function t3References(drafts: readonly DraftElement[]): string {
  return drafts.map((draft) => `\n\n[${linkLabel(draft.element.label)}](${CONTEXT_HREF}${draft.key})`).join('');
}

const indent = (text: string): string =>
  text
    .split('\n')
    .map((line) => `  ${line}`)
    .join('\n');

/** The element as text, for an agent that takes no structured context (a direct run). */
export function elementText(draft: DraftElement): string {
  const { element } = draft;
  const lines = [`Picked element: ${linkLabel(element.label)}`, `url: ${element.url}`];
  if (element.title !== '') lines.push(`title: ${element.title}`);
  if (element.lines.length > 0) lines.push('as read:', indent(element.lines.join('\n')));
  if (element.selector !== null) lines.push(`selector: ${element.selector}`);
  if (element.html.trim() !== '') lines.push('html:', indent(element.html.trim()));
  if (element.image !== undefined) lines.push(`image: ${imageName(draft)}`);
  return lines.join('\n');
}

/** The text a direct run's message ends in, one block a picked element. */
export function directElementsText(drafts: readonly DraftElement[]): string {
  return drafts.map((draft) => `\n\n${elementText(draft)}`).join('');
}

const BLOCK_HEAD = 'Picked element: ';
/** A line of `elementText` after its first two: a field, a heading, or an indented line under one. */
const BLOCK_LINE = /^(?:(?:title|selector|image): .*|as read:|html:|  .*)$/;
/** The helper's own line naming a message's images (`withImageNames` in the server's `agents/conversations.ts`). */
const IMAGE_NAMES = /^\[image: [^\n]*\]$/;

/** The element's label when `paragraph` is one of `elementText`'s blocks. */
function blockLabel(paragraph: string): string | undefined {
  const lines = paragraph.split('\n');
  const head = lines[0] ?? '';
  if (!head.startsWith(BLOCK_HEAD) || !(lines[1] ?? '').startsWith('url: ')) return undefined;
  return lines.slice(2).every((line) => BLOCK_LINE.test(line)) ? head.slice(BLOCK_HEAD.length) : undefined;
}

/**
 * A direct run's message as the thread shows it: the blocks `directElementsText` put after the owner's words read as
 * their labels, as a T3 thread shows the same pick. Only the blocks at the end count, ahead of the helper's line naming
 * the images, which already names each crop.
 */
export function withoutElementBlocks(text: string): string {
  const paragraphs = text.split('\n\n');
  let end = paragraphs.length;
  if (end > 1 && IMAGE_NAMES.test(paragraphs[end - 1] ?? '')) end -= 1;
  let start = end;
  while (start > 1 && blockLabel(paragraphs[start - 1] ?? '') !== undefined) start -= 1;
  if (start === end) return text;
  const labels = paragraphs.slice(start, end).map((paragraph) => blockLabel(paragraph) ?? paragraph);
  return [...paragraphs.slice(0, start), ...labels, ...paragraphs.slice(end)].join('\n\n');
}

export function imageName(draft: DraftElement): string {
  return `element-${draft.key.slice(-8)}.jpg`;
}

/** The crops, as a direct run takes images. */
export function elementImages(drafts: readonly DraftElement[]): AgentImage[] {
  return drafts.flatMap((draft) => (draft.element.image === undefined ? [] : [{ name: imageName(draft), mimeType: draft.element.image.mimeType, data: draft.element.image.data }]));
}

/** The crops as files, for T3's upload. */
export function elementFiles(drafts: readonly DraftElement[]): File[] {
  return drafts.flatMap((draft) => {
    const image = draft.element.image;
    if (image === undefined) return [];
    const binary = atob(image.data);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return [new File([bytes], imageName(draft), { type: image.mimeType })];
  });
}

const CONTEXT_LINK = /\[([^[\]\n]{0,512})\]\(t3-context:\/\/v1\/[a-z-]+\/[^\s)]{1,200}\)/g;

/** A message as the thread shows it: a context link reads as its label. */
export function withoutContextLinks(text: string): string {
  return text.replace(CONTEXT_LINK, '$1');
}
