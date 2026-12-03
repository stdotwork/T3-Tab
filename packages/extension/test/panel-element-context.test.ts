import { describe, expect, it } from 'vitest';

import type { PickedElement } from '../src/element-pick';
import { directElementsText, elementImages, t3Context, t3References, withoutContextLinks, type DraftElement } from '../entrypoints/sidepanel/lib/element-context';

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
