import type { ButtonHTMLAttributes } from 'react'

export interface LoadingSpinnerProps {
  label?: string
  /** Render centered inside its parent container instead of fixed full-viewport. */
  contained?: boolean
}

/**
 * Original Newsphere 4.6.17 Admin Dashboard (Useful Plugins) loading spinner.
 */
export function LoadingSpinner({
  label = 'Loading plugins',
  contained = false,
}: LoadingSpinnerProps) {
  return (
    <div
      className={`spinner-container${contained ? ' spinner-contained' : ''}`}
      role="status"
      aria-label={label}
    >
      <div className="loading-spinner" />
    </div>
  )
}

export interface TemplatesPareSpinnerProps {
  label?: string
  className?: string
}

/**
 * Original Newsphere 4.6.17 TemplatesPare CSS-only spinner.
 */
export function TemplatesPareSpinner({
  label = 'Loading templates',
  className = '',
}: TemplatesPareSpinnerProps) {
  return (
    <div
      className={`templatespare-demo-lists${className ? ` ${className}` : ''}`}
      role="status"
      aria-label={label}
    >
      <div className="templatespare-spinner-container">
        <div className="templatespare-loading-spinner" />
      </div>
    </div>
  )
}

export interface StarterSitesLoadingProps {
  text?: string
  className?: string
}

/**
 * Original Newsphere 4.6.17 Starter Sites text loading state.
 */
export function StarterSitesLoading({
  text = 'Loading...',
  className = '',
}: StarterSitesLoadingProps) {
  return (
    <span role="status" className={className || undefined}>
      {text}
    </span>
  )
}

export interface StripedProgressBarProps {
  /** Percentage value between 0 and 100. */
  value?: number
  active?: boolean
  label?: string
  className?: string
}

/**
 * Original Newsphere 4.6.17 / Bootstrap 3.3.6 animated striped progress bar.
 */
export function StripedProgressBar({
  value = 65,
  active = true,
  label = 'Loading progress',
  className = '',
}: StripedProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, value))
  return (
    <div
      className={`progress progress-striped${active ? ' active' : ''}${className ? ` ${className}` : ''}`}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clamped}
    >
      <div className="progress-bar" style={{ width: `${clamped}%` }} />
    </div>
  )
}

export interface InstallerButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  installing?: boolean
  label?: string
}

/**
 * Original Newsphere 4.6.17 Installer Button with .aft-notice-wrapper and .button.installing state.
 */
export function InstallerButton({
  installing = false,
  label = 'Install plugin',
  className = '',
  children,
  ...rest
}: InstallerButtonProps) {
  return (
    <span className="aft-notice-wrapper">
      <button
        type="button"
        className={`button${installing ? ' installing' : ''}${className ? ` ${className}` : ''}`}
        aria-busy={installing}
        {...rest}
      >
        {children ?? label}
      </button>
    </span>
  )
}
