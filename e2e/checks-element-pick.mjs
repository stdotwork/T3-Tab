// "Pick element" in the side panel, on the live panel page and its tab (the owner's site tab): the browser's own picker
// highlights and takes the click, the panel shows the element as a chip, and the next message carries it. It checks that
// - the control turns the picker on (the panel's `panel.pickStart`, as the panel sends it) and a real click in the page
//   picks the element under it, which the page never receives;
// - Escape in the panel and the control pressed again stop it;
// - the chip names the element, and a direct run's message carries its address, its line as `read` prints it, a selector,
//   its HTML and its crop as an image block;
// - a password field's value is in none of it, nor a secret the page echoes into an attribute;
// - the page has no new global and no change in its DOM;
// - a T3 thread's launch carries T3's `element` record, referenced from the message text, and the crop as an upload.
import { assert, panelRequest, sleep } from './harness.mjs';

const SECRET = 'Pick-Secret-9137';

/** Starts the picker from the panel's control and clicks the element `selector` names in the site page. */
export async function pickElement(livePanel, sitePage, selector) {
  const before = await livePanel.locator('[data-element-chip]').count();
  await livePanel.getByRole('button', { name: 'Pick element', exact: true }).click();
  await livePanel.getByRole('button', { name: 'Stop picking', exact: true }).waitFor();
  // The owner looks at the page while picking, so it is the tab in front.
  await sitePage.bringToFront();
  const box = await sitePage.locator(selector).boundingBox();
  assert(box !== null, `Nothing to pick at ${selector}`);
  // A hover first, as a person moves to it; the browser draws the highlight from the move.
  await sitePage.mouse.move(box.x + 3, box.y + 3);
  await sleep(100);
  await sitePage.mouse.click(box.x + 3, box.y + 3);
  await livePanel.locator('[data-element-chip]').nth(before).waitFor({ timeout: 10_000 });
  await livePanel.getByRole('button', { name: 'Pick element', exact: true }).waitFor();
}

/** What a page holds that a script or a change could have left: its own globals and its whole DOM. */
async function pageTrace(sitePage) {
  return await sitePage.evaluate(() => ({ globals: Object.getOwnPropertyNames(window).sort(), dom: document.documentElement.outerHTML }));
}

export async function checkElementPick({ livePanel, sitePage, siteUrl, serviceWorker, tabId, fakes, calls }) {
  await sitePage.goto(`${siteUrl}/pick`);
  await sitePage.getByRole('heading', { name: 'Pick' }).waitFor();
  // The owner's password, typed into the field (a property, not an attribute), and the page echoing it into an attribute
  // and into the value attribute, so the outer HTML holds it twice.
  await sitePage.locator('#pw').fill(SECRET);
  await sitePage.evaluate((secret) => {
    document.getElementById('pw').setAttribute('value', secret);
    document.getElementById('signin').dataset.echo = secret;
  }, SECRET);
  await livePanel.locator('#btn-new').isEnabled().then(async (enabled) => (enabled ? await livePanel.locator('#btn-new').click() : undefined));
  await livePanel.locator('.hero h1').waitFor();
  await livePanel.locator('.composer-row').getByRole('button', { name: 'Pick element', exact: true }).waitFor();
  const before = await pageTrace(sitePage);

  // Escape in the panel stops the picker; so does the control pressed again.
  await livePanel.getByRole('button', { name: 'Pick element', exact: true }).click();
  await livePanel.getByRole('button', { name: 'Stop picking', exact: true }).waitFor();
  assert((await panelRequest(serviceWorker, { type: 'panel.state', tabId })).pick === 'picking', 'The worker is not picking');
  await livePanel.locator('.composer-input').focus();
  await livePanel.keyboard.press('Escape');
  await livePanel.getByRole('button', { name: 'Pick element', exact: true }).waitFor();
  assert((await panelRequest(serviceWorker, { type: 'panel.state', tabId })).pick === undefined, 'Escape left the worker picking');
  await livePanel.getByRole('button', { name: 'Pick element', exact: true }).click();
  await livePanel.getByRole('button', { name: 'Stop picking', exact: true }).click();
  await livePanel.getByRole('button', { name: 'Pick element', exact: true }).waitFor();
  // Stopped, a click is the page's again.
  await sitePage.locator('#add').click();
  assert((await sitePage.evaluate(() => window.addClicks)) === 1, 'A click after the picker stopped did not reach the page');
  console.log('Element pick: Escape in the panel and the control again both stop the picker');

  // Pick the button, then the whole form.
  await pickElement(livePanel, sitePage, '#add');
  await pickElement(livePanel, sitePage, '#signin');
  assert((await sitePage.evaluate(() => window.addClicks)) === 1, 'The picking click reached the page');
  const labels = await livePanel.locator('[data-element-chip] .file-chip-name').allTextContents();
  assert(labels[0] === 'button “Add to cart”' && labels[1] === 'form “Sign in”', `The chips say: ${JSON.stringify(labels)}`);
  const after = await pageTrace(sitePage);
  const newGlobals = after.globals.filter((name) => !before.globals.includes(name));
  assert(newGlobals.length === 0, `Picking left globals in the page: ${newGlobals.join(', ')}`);
  assert(after.dom === before.dom, 'Picking changed the page\'s DOM');
  console.log(`Element pick: two chips (${labels.join(', ')}); the page got no click, no global and no DOM change`);

  // A direct run (T3 is off here): the message ends in a block per element and carries the crops as image blocks.
  const sentBefore = (await calls(fakes)).filter((call) => call.name === 'claude').length;
  await livePanel.locator('.composer-input').fill('Why is this button grey?');
  await livePanel.getByRole('button', { name: 'Send', exact: true }).click();
  await livePanel.locator('.screen[data-thread-id]').waitFor();
  let sent;
  for (let attempt = 0; attempt < 100 && sent === undefined; attempt += 1) {
    sent = (await calls(fakes)).filter((call) => call.name === 'claude')[sentBefore];
    if (sent === undefined) await sleep(100);
  }
  assert(sent !== undefined, 'No Claude Code run started with the picked elements');
  assert(!sent.input.includes(SECRET) && !JSON.stringify(sent.args).includes(SECRET), 'The password reached Claude Code');
  const blocks = JSON.parse(sent.input).message?.content ?? [];
  const text = blocks.find((block) => block.type === 'text')?.text ?? '';
  const images = blocks.filter((block) => block.type === 'image');
  for (const part of [
    'Why is this button grey?',
    'Picked element: button “Add to cart”',
    `url: ${siteUrl}/pick`,
    'title: Pick',
    'selector: #add',
    '<button id="add" type="button">Add to cart</button>',
    'Picked element: form “Sign in”',
    'textbox "Password" value=<redacted>',
    'selector: #signin',
  ]) {
    assert(text.includes(part), `The message lacks ${JSON.stringify(part)}:\n${text}`);
  }
  assert(!/\be\d+ /.test(text), `The message carries refs: ${text}`);
  assert(images.length === 2 && images.every((image) => image.source?.media_type === 'image/jpeg' && image.source.data.length > 100), `Image blocks: ${JSON.stringify(images.map((image) => image.source?.media_type))}`);
  console.log(`Element pick: Claude Code got the message with both elements (${text.length} characters) and ${images.length} crops; no password`);

  // The owner's own bubble shows their words and each element by its label, as a T3 thread does, and names each crop
  // once: the block the agent got stays out of it.
  const bubble = livePanel.locator('[data-user-message-bubble]').first();
  await bubble.waitFor();
  const shown = (await bubble.textContent()) ?? '';
  const cropNames = shown.match(/element-[0-9a-f]{8}\.jpg/g) ?? [];
  assert(
    /^Why is this button grey\?\n\nbutton “Add to cart”\n\nform “Sign in”\n\n\[image: element-[0-9a-f]{8}\.jpg\] \[image: element-[0-9a-f]{8}\.jpg\]$/.test(shown) && new Set(cropNames).size === 2,
    `The owner's message shows:\n${shown}`,
  );
  console.log("Element pick: the owner's message shows the words, both elements by label and each crop once");

  // T3 connected: the launch carries T3's element record, the text its link, and the crop goes as an upload. The panel's
  // T3 client records the commands instead of sending them.
  await livePanel.locator('#btn-new').click();
  await livePanel.locator('.hero h1').waitFor();
  await livePanel.evaluate(() => {
    const client = window.__backseatBrowserT3;
    window.__pickSent = [];
    window.__pickKept = { rpc: client.rpc, uploadAttachment: client.uploadAttachment, ensureScratchProject: client.ensureScratchProject };
    client.rpc = async (tag, payload) => {
      window.__pickSent.push({ tag, payload });
      return tag === 'orchestration.launchThread' ? { threadId: 'pick-thread' } : {};
    };
    client.uploadAttachment = async (item) => {
      window.__pickSent.push({ tag: 'upload', payload: { name: item.name, mimeType: item.mimeType, size: item.size } });
      return { type: 'image', id: `upload-${item.name}`, name: item.name, mimeType: item.mimeType, sizeBytes: item.size };
    };
    client.ensureScratchProject = async () => 'pick-project';
    client.onConfig({
      type: 'snapshot',
      config: { providers: [{ instanceId: 'claudeAgent', driver: 'claudeAgent', enabled: true, installed: true, status: 'ready', models: [{ slug: 'claude-opus-5-5', name: 'Claude Opus 5.5', isDefault: true }] }], settings: {}, environment: {} },
    });
    client.set({ status: 'ready' });
  });
  await livePanel.locator('.composer-row .model-chip').filter({ hasText: 'Opus 5.5' }).waitFor();
  await pickElement(livePanel, sitePage, '#add');
  await livePanel.locator('.composer-input').fill('Make this green');
  await livePanel.getByRole('button', { name: 'Send', exact: true }).click();
  let launch;
  for (let attempt = 0; attempt < 100 && launch === undefined; attempt += 1) {
    launch = (await livePanel.evaluate(() => window.__pickSent)).find((entry) => entry.tag === 'orchestration.launchThread');
    if (launch === undefined) await sleep(100);
  }
  assert(launch !== undefined, 'No T3 launch with the picked element');
  const sentT3 = await livePanel.evaluate(() => window.__pickSent);
  const message = launch.payload.initialMessage;
  const record = message.context?.records?.[0];
  assert(message.context?.version === 1 && message.context.records.length === 1, `The launch's context: ${JSON.stringify(message.context)}`);
  assert(record.kind === 'element' && record.version === 1 && record.label === 'button “Add to cart”' && record.tagName === 'button' && record.selector === '#add', `The record: ${JSON.stringify(record)}`);
  assert(record.pageUrl === `${siteUrl}/pick` && record.pageTitle === 'Pick' && record.componentName === null && record.source === null && record.styles === '', `The record's page fields: ${JSON.stringify(record)}`);
  assert(record.htmlPreview.includes('<button id="add" type="button">Add to cart</button>') && record.htmlPreview.includes('button "Add to cart"'), `The record's HTML: ${record.htmlPreview}`);
  assert(message.text.includes(`[button “Add to cart”](t3-context://v1/element/${record.contextId})`) && message.text.startsWith('Make this green'), `The launch's text: ${message.text}`);
  assert(message.attachments.length === 1 && message.attachments[0].mimeType === 'image/jpeg', `The launch's attachments: ${JSON.stringify(message.attachments)}`);
  assert(sentT3.some((entry) => entry.tag === 'upload' && entry.payload.mimeType === 'image/jpeg'), 'The crop was not uploaded');
  assert(!JSON.stringify(sentT3).includes(SECRET), 'The password reached T3');
  // The tab goes with it: the launch's text carries a claim for the tab.
  assert(/"claim": "/.test(message.text), 'The picked element did not share its tab with the thread');
  console.log('Element pick: the T3 launch carried an element record referenced from its text, the crop as an upload, and a claim for the tab');
  // The made-up thread gives the tab back, and the client is the panel's own again.
  await panelRequest(serviceWorker, { type: 'panel.agentRemoveTab', id: 't3:pick-thread', tabId });
  await livePanel.evaluate(() => {
    const client = window.__backseatBrowserT3;
    for (const [key, value] of Object.entries(window.__pickKept)) {
      if (Object.hasOwn(client, key)) delete client[key];
      if (client[key] !== value) client[key] = value;
    }
    client.set({ status: 'off', providers: [] });
  });
  await livePanel.locator('#btn-new').click().catch(() => undefined);
  await sitePage.goto(`${siteUrl}/?agent=1`);
  await sitePage.getByRole('heading', { name: 'Backseat Browser E2E' }).waitFor();
}
