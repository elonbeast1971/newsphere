import type { ReactNode } from 'react'

export type GalleryStatus = 'loading' | 'ready' | 'error'

export interface GalleryIndicatorProps {
  status: GalleryStatus
  src: string
  viewportOverlay?: boolean
  children?: ReactNode
}

/**
 * Original Newsphere 4.6.17 Magnific Popup (.mfp-preloader) gallery loading indicator.
 * Exposes loading, ready, and error class states including the original error link text.
 */
export function GalleryIndicator({
  status,
  src,
  viewportOverlay = false,
  children,
}: GalleryIndicatorProps) {
  return (
    <div
      className={`mfp-container mfp-s-${status}${viewportOverlay ? ' mfp-viewport-overlay' : ''}`}
      aria-busy={status === 'loading'}
    >
      <div className={`mfp-content${status === 'loading' ? ' mfp-loading mfp-figure' : ''}`}>
        {children}
      </div>
      <div className="mfp-preloader" role="status">
        {status === 'error' ? (
          <>
            <a href={src}>The image</a> could not be loaded.
          </>
        ) : (
          'Loading...'
        )}
      </div>
    </div>
  )
}

export type RingColor = 'default' | 'white' | 'black'

export interface SwiperLazyPreloaderProps {
  color?: RingColor
  compact?: boolean
  label?: string
}

/**
 * Original Newsphere 4.6.17 / Swiper 11.2.10 lazy image loading ring.
 * Supports default (#007aff), white (#fff), and black (#000) variants.
 */
export function SwiperLazyPreloader({
  color = 'default',
  compact = false,
  label = 'Loading slide image',
}: SwiperLazyPreloaderProps) {
  const colorClass = color === 'default' ? '' : ` swiper-lazy-preloader-${color}`
  const sizeClass = compact ? ' swiper-lazy-preloader-compact' : ''
  return (
    <div
      className={`swiper-lazy-preloader${colorClass}${sizeClass}`}
      role="status"
      aria-label={label}
    />
  )
}
