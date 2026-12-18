export const NEWS_REQUEST_TIMEOUT_MS: number

export class NewsRequestCancelledError extends Error {}

export class NewsRequestTimeoutError extends Error {
  constructor(timeoutMs?: number, cause?: unknown)
}

export function createRewrittenNewsRequest(
  fetcher?: typeof fetch,
  timeoutMs?: number,
): { promise: Promise<unknown>; cancel: () => void }
