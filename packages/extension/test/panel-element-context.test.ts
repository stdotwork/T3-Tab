import { describe, expect, it } from 'vitest';

import type { PickedElement } from '../src/element-pick';
import { directElementsText, elementImages, t3Context, t3References, withoutContextLinks, type DraftElement } from '../entrypoints/sidepanel/lib/element-context';
import { directThreadView } from '../entrypoints/sidepanel/lib/thread-model';

const element: PickedElement = {
  tabId: 7,
  url: 'https://shop.test/cart',
  title: 'Cart',
  label: 'button “Add to cart”',
  tagName: 'button',
  lines: ['button "Add to cart"'],
  selector: '#add',
  html: '<button id="add">Add to cart</button>',
  image: { mimeType: 'image/jpeg', data: 'AAAA', width: 20, height: 10 },
};
const draft: DraftElement = { key: 'backseatbrowser-element-0123456789abcdef', element };

describe('a picked element for T3 Code', () => {
  it('is an element record with every field T3 requires, referenced from the text', () => {
    const context = t3Context([draft]);
    expect(context).toEqual({
      version: 1,
      records: [
        {
          version: 1,
          contextId: draft.key,
          label: 'button “Add to cart”',
          kind: 'element',
          pageUrl: 'https://shop.test/cart',
          pageTitle: 'Cart',
          tagName: 'button',
          selector: '#add',
          htmlPreview: '<!-- As Backseat Browser reads it:\nbutton "Add to cart"\n-->\n<button id="add">Add to cart</button>',
          componentName: null,
          source: null,
          styles: '',
        },
      ],
    });
    expect(context?.records[0]?.contextId).toMatch(/^[a-z0-9_-]{1,128}$/i);
    expect(t3References([draft])).toBe(`\n\n[button “Add to cart”](t3-context://v1/element/${draft.key})`);
    expect(t3Context([])).toBeUndefined();
  });

  it('keeps a label from ending its link, and a comment from ending early', () => {
    const odd: DraftElement = { key: 'k', element: { ...element, label: 'link “a] (x) [b”', lines: ['text "a -- b"'] } };
    expect(t3References([odd])).toBe('\n\n[link “a) (x) (b”](t3-context://v1/element/k)');
    expect(t3Context([odd])?.records[0]?.htmlPreview).toContain('text "a - - b"');
  });

  it('reads as its label in the thread', () => {
    expect(withoutContextLinks(`Fix this${t3References([draft])}`)).toBe('Fix this\n\nbutton “Add to cart”');
  });
});

describe('a picked element for a direct run', () => {
  it('is a block of text after the message and the crop as an image', () => {
    expect(directElementsText([draft])).toBe(
      '\n\nPicked element: button “Add to cart”\nurl: https://shop.test/cart\ntitle: Cart\nas read:\n  button "Add to cart"\nselector: #add\nhtml:\n  <button id="add">Add to cart</button>\nimage: element-89abcdef.jpg',
    );
    expect(elementImages([draft])).toEqual([{ name: 'element-89abcdef.jpg', mimeType: 'image/jpeg', data: 'AAAA' }]);
  });
});

describe("a direct run's thread", () => {
  /** The owner's row, for a user item as the helper stores it: the text the agent got, then the images' names. */
  const ownerRow = (text: string): string => {
    const view = directThreadView({ id: 'c', via: 'claude', title: 'T', status: 'idle', messages: [], updatedAt: 0, items: [{ id: 'u', kind: 'user', text }] });
    const row = view.rows[0];
    return row?.kind === 'user' ? row.text : '';
  };
  const form: DraftElement = {
    key: 'backseatbrowser-element-fedcba9876543210',
    element: { ...element, label: 'form “Sign in”', tagName: 'form', lines: ['form "Sign in"', '', '  textbox "Password" value=<redacted>'], selector: '#signin', html: '<form id="signin">\n\n  <input type="password">\n</form>' },
  };

  it("shows the owner's words and each picked element as its label, and each crop once", () => {
    const sent = `Why is this button grey?${directElementsText([draft, form])}\n\n[image: shot.png] [image: element-89abcdef.jpg] [image: element-76543210.jpg]`;
    expect(ownerRow(sent)).toBe('Why is this button grey?\n\nbutton “Add to cart”\n\nform “Sign in”\n\n[image: shot.png] [image: element-89abcdef.jpg] [image: element-76543210.jpg]');
  });

  it('shows a picked element without a title, a reading or a crop as its label', () => {
    const { image: _crop, ...uncropped } = element;
    const plain: DraftElement = { key: draft.key, element: { ...uncropped, title: '', lines: [] } };
    expect(ownerRow(`Look${directElementsText([plain])}`)).toBe('Look\n\nbutton “Add to cart”');
  });

  it("keeps the owner's own words that only look like a block", () => {
    const typed = 'Picked element: my notes\nurl: https://x.test\n\nwhat do you think?';
    expect(ownerRow(typed)).toBe(typed);
  });
});
