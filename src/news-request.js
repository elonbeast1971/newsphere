export const NEWS_REQUEST_TIMEOUT_MS = 25_000

export class NewsRequestCancelledError extends Error {
  constructor() {
    super('News request cancelled during component cleanup')
    this.name = 'NewsRequestCancelledError'
  }
}

export class NewsRequestTimeoutError extends Error {
  constructor(timeoutMs = NEWS_REQUEST_TIMEOUT_MS, cause) {
    super(`News request timed out after ${timeoutMs}ms`, cause === undefined ? undefined : { cause })
    this.name = 'NewsRequestTimeoutError'
  }
}

export function createRewrittenNewsRequest(fetcher = fetch, timeoutMs = NEWS_REQUEST_TIMEOUT_MS) {
  const controller = new AbortController()
  const cancelledError = new NewsRequestCancelledError()
  const timeoutError = new NewsRequestTimeoutError(timeoutMs)
  const timer = setTimeout(() => {
    controller.abort(timeoutError)
  }, timeoutMs)

  const promise = Promise.resolve()
    .then(() => fetcher('/api/rewrite-news', { signal: controller.signal }))
    .then(async response => {
      if (!response.ok) throw new Error('Rewrite endpoint failed')
      const data = await response.json()
      if (controller.signal.reason === timeoutError) throw timeoutError
      return data
    })
    .finally(() => clearTimeout(timer))

  return {
    promise,
    cancel() {
      clearTimeout(timer)
      controller.abort(cancelledError)
    },
  }
}
