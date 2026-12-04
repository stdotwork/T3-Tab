/** Thrown when the background program stopped waiting for a request before its page work started. */
export class RequestCancelledError extends Error {
  constructor() {
    super('The agent stopped waiting for this request, so it was not run.');
    this.name = 'RequestCancelledError';
  }
}

/**
 * Stops a request the background program no longer waits for (`browser.cancel`, or its link closed). Called before each
 * piece of page work the request has not sent yet; work already sent is not taken back.
 */
export function assertStillWanted(signal: AbortSignal | undefined): void {
  if (signal?.aborted === true) throw new RequestCancelledError();
}
