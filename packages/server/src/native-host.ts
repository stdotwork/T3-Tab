import { PROTOCOL_VERSION, mismatchReason, type NativeDaemonRequest, type NativeResponse } from '@backseat-browser/protocol';

import { ensureDaemon } from './client.js';
import { otherProtocolVersion } from './daemon-messages.js';
import { readNativeMessage, writeNativeMessage } from './native-json.js';
import { readExtensionState, stateDirectory } from './state.js';

const EXTENSION_STATE_WAIT_MS = 2_000;

export async function runNativeHost(): Promise<void> {
  let response: NativeResponse;
  try {
    const request: unknown = await readNativeMessage(process.stdin);
    const theirs = otherProtocolVersion(request);
    if (theirs !== undefined && isNativeRequestType(request)) throw new Error(mismatchReason(theirs));
    if (!isNativeDaemonRequest(request)) throw new Error('Unsupported native messaging request');
    response = { type: 'native.daemon', protocolVersion: PROTOCOL_VERSION, ...(await extensionConfiguration()) };
  } catch (error) {
    response = {
      type: 'native.error',
      protocolVersion: PROTOCOL_VERSION,
      error: error instanceof Error ? error.message : String(error),
    };
  }
  await writeNativeMessage(process.stdout, response);
}

/** The running daemon's port and the extension's own secret, which is never the control token MCP servers use. */
async function extensionConfiguration(): Promise<{ port: number; token: string }> {
  const directory = stateDirectory();
  const deadline = Date.now() + EXTENSION_STATE_WAIT_MS;
  for (;;) {
    const state = await ensureDaemon();
    const extension = await readExtensionState(directory);
    if (extension !== null && extension.pid === state.pid && extension.port === state.port) {
      return { port: state.port, token: extension.token };
    }
    if (Date.now() >= deadline) {
      throw new Error(`The running Backseat Browser daemon (process ${state.pid}) has no extension token. Stop it, then reopen the browser.`);
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

function isNativeDaemonRequest(value: unknown): value is NativeDaemonRequest {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return candidate.type === 'native.daemon' && candidate.protocolVersion === PROTOCOL_VERSION;
}

function isNativeRequestType(value: unknown): boolean {
  return typeof value === 'object' && value !== null && (value as Record<string, unknown>).type === 'native.daemon';
}
