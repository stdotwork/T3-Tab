import './inter.css';
import './styles.css';

import { createRoot } from 'react-dom/client';

import { App } from './App';
import { guardPanelDrops } from './Composer';
import { applyHeadlessState, headlessRender } from './lib/store';
import { t3 } from './lib/t3-client';
import { loadAppearance } from './lib/theme';

// The end-to-end run draws prompts, the site list and the helper's state from state it supplies.
if (headlessRender) {
  (globalThis as typeof globalThis & { __backseatBrowserRenderPanelState?: typeof applyHeadlessState }).__backseatBrowserRenderPanelState = applyHeadlessState;
}

// The harness that carries the panel's requests, or draws the panel from state it supplies, can also hand the panel's
// T3 client threads and answer a thread's request the way T3's own app would.
if (window.__backseatBrowserPanelBridge !== undefined || headlessRender) (globalThis as typeof globalThis & { __backseatBrowserT3?: typeof t3 }).__backseatBrowserT3 = t3;

guardPanelDrops();

void loadAppearance().finally(() => {
  const host = document.querySelector('#app');
  if (host !== null) createRoot(host).render(<App />);
});
