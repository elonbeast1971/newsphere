import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  createRewrittenNewsRequest,
  NEWS_REQUEST_TIMEOUT_MS,
  NewsRequestCancelledError,
  NewsRequestTimeoutError,
} from '../src/news-request.js'

function abortOnSignal(_url, { signal }) {
  return new Promise((_, reject) => {
    const rejectAsAborted = () => reject(signal.reason)
    if (signal.aborted) {
      rejectAsAborted()
    } else {
      signal.addEventListener('abort', rejectAsAborted, { once: true })
    }
  })
}

test('intentional cleanup aborts are classified as cancellation', async () => {
  const request = createRewrittenNewsRequest(abortOnSignal)
  const result = assert.rejects(request.promise, NewsRequestCancelledError)
  request.cancel()
  await result
})

test('the 25-second timeout remains diagnosable, including if cleanup follows it', async () => {
  assert.equal(NEWS_REQUEST_TIMEOUT_MS, 25_000)

  let request
  const fetcher = (_url, { signal }) =>
    new Promise((_, reject) => {
      signal.addEventListener(
        'abort',
        () => {
          reject(signal.reason)
          queueMicrotask(() => request.cancel())
        },
        { once: true },
      )
    })
  request = createRewrittenNewsRequest(fetcher, 5)

  await assert.rejects(request.promise, NewsRequestTimeoutError)
})

test('API and network failures remain errors', async () => {
  const apiRequest = createRewrittenNewsRequest(async () => ({ ok: false }))
  await assert.rejects(apiRequest.promise, /Rewrite endpoint failed/)

  const networkError = new TypeError('Network unavailable')
  const networkRequest = createRewrittenNewsRequest(() => Promise.reject(networkError))
  await assert.rejects(networkRequest.promise, error => error === networkError)
})

test('a genuine failure racing with cleanup is not suppressed', async () => {
  let rejectFetch
  const request = createRewrittenNewsRequest(
    () => new Promise((_, reject) => {
      rejectFetch = reject
    }),
    1_000,
  )
  const result = assert.rejects(request.promise, error => error.message === 'Network failed')

  await Promise.resolve()
  request.cancel()
  rejectFetch(new TypeError('Network failed'))

  await result
})

test('an API failure racing with cleanup is not suppressed', async () => {
  let resolveFetch
  const request = createRewrittenNewsRequest(
    () => new Promise(resolve => {
      resolveFetch = resolve
    }),
    1_000,
  )
  const result = assert.rejects(request.promise, /Rewrite endpoint failed/)

  await Promise.resolve()
  request.cancel()
  resolveFetch({ ok: false })

  await result
})

test('an unrelated AbortError racing with cleanup is not mistaken for cancellation', async () => {
  let rejectFetch
  const request = createRewrittenNewsRequest(
    () => new Promise((_, reject) => {
      rejectFetch = reject
    }),
    1_000,
  )
  const applicationError = new DOMException('Application error', 'AbortError')
  const result = assert.rejects(request.promise, error => error === applicationError)

  await Promise.resolve()
  request.cancel()
  rejectFetch(applicationError)

  await result
})
