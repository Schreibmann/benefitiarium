import type { ReactNode } from 'react';
import './status-plate.css';

export type StatusPlateTone = 'neutral' | 'positive' | 'warning' | 'negative';

export type LiveRuntimeStatus = 'STOPPED' | 'STARTING' | 'RUNNING' | 'STOPPING' | 'DEGRADED';

export type StatusPlateProps = {
  tone?: StatusPlateTone;
  /** Main text. When omitted, a tone default is used. Pass `null` to hide text. */
  label?: ReactNode;
  /** When true, exposes `role="status"` with polite live region. */
  live?: boolean;
  className?: string;
};

const DEFAULT_LABEL: Record<StatusPlateTone, string> = {
  neutral: 'STANDBY',
  positive: 'NOMINAL',
  warning: 'WARNING',
  negative: 'ALERT',
};

export function statusPlateToneFromLiveStatus(status: LiveRuntimeStatus): StatusPlateTone {
  if (status === 'RUNNING') {
    return 'positive';
  }
  if (status === 'DEGRADED') {
    return 'negative';
  }
  if (status === 'STARTING' || status === 'STOPPING') {
    return 'warning';
  }
  return 'neutral';
}

export function classNamesForStatusPlate(
  tone: StatusPlateTone,
  className: string | undefined,
): string {
  const parts = ['ui-status-plate', `ui-status-plate--${tone}`];
  if (className !== undefined && className.length > 0) {
    parts.push(className);
  }
  return parts.join(' ');
}

export function StatusPlate(props: StatusPlateProps) {
  const tone = props.tone ?? 'neutral';
  const live = props.live ?? true;
  const text = props.label === undefined ? DEFAULT_LABEL[tone] : props.label;

  return (
    <div
      role={live ? 'status' : undefined}
      aria-live={live ? 'polite' : undefined}
      className={classNamesForStatusPlate(tone, props.className)}
      data-tone={tone}
    >
      {text}
    </div>
  );
}
