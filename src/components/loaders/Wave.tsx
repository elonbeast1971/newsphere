import { useEffect, useState } from 'react'

export interface SpinnerWaveProps {
  /** Wait for window load before starting the 500ms dismissal delay (original Newsphere behavior). */
  waitForWindow?: boolean
  /** Optional external ready flag — if provided, dismissal begins once ready is true (or on safety timeout). */
  ready?: boolean
  /** Called once the preloader has faded out and unmounted. */
  onDismiss?: () => void
}

/**
 * Original Newsphere 4.6.17 full-page Spinner Wave preloader.
 * Preserves #af-preloader, .af-preloader-wrap, .af-sp.af-sp-wave,
 * 500ms hold, and 600ms fadeOut ('slow') without requiring jQuery.
 */
export function SpinnerWave({ waitForWindow = true, ready, onDismiss }: SpinnerWaveProps) {
  const [phase, setPhase] = useState<'visible' | 'fading' | 'dismissed'>('visible')

  useEffect(() => {
    if (!waitForWindow && ready === undefined) return

    let delayTimer: number | undefined
    let fadeTimer: number | undefined
    let cancelled = false

    const startDismiss = () => {
      if (cancelled) return
      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches

      delayTimer = window.setTimeout(() => {
        if (cancelled) return
        if (reducedMotion) {
          setPhase('dismissed')
          onDismiss?.()
          return
        }
        setPhase('fading')
        fadeTimer = window.setTimeout(() => {
          if (cancelled) return
          setPhase('dismissed')
          onDismiss?.()
        }, 600)
      }, 500)
    }

    if (ready !== undefined) {
      if (ready) {
        startDismiss()
      }
      return () => {
        cancelled = true
        if (delayTimer !== undefined) window.clearTimeout(delayTimer)
        if (fadeTimer !== undefined) window.clearTimeout(fadeTimer)
      }
    }

    if (document.readyState === 'complete') {
      startDismiss()
    } else {
      window.addEventListener('load', startDismiss, { once: true })
    }

    return () => {
      cancelled = true
      window.removeEventListener('load', startDismiss)
      if (delayTimer !== undefined) window.clearTimeout(delayTimer)
      if (fadeTimer !== undefined) window.clearTimeout(fadeTimer)
    }
  }, [waitForWindow, ready, onDismiss])

  if (phase === 'dismissed') return null

  return (
    <div
      id="af-preloader"
      className={phase === 'fading' ? 'af-preloader-fading' : undefined}
      role="status"
      aria-label="Loading page"
    >
      <div className="af-preloader-wrap">
        <div className="af-sp af-sp-wave" />
      </div>
    </div>
  )
}
