import type { CSSProperties, ReactNode } from 'react';
import './progress.css';

export type ProgressTone = 'brand' | 'positive' | 'warning' | 'negative' | 'neutral';
export type ProgressSize = 'sm' | 'md' | 'lg';

export type ProgressValueDetails = {
  min: number;
  max: number;
  percent: number;
};

export type ProgressProps = {
  /** Progress between `min` and `max`. `null` is indeterminate. */
  value?: number | null;
  min?: number;
  max?: number;
  label?: ReactNode;
  showValue?: boolean;
  formatValue?: (value: number, details: ProgressValueDetails) => string;
  tone?: ProgressTone;
  size?: ProgressSize;
  indeterminate?: boolean;
  boxed?: boolean;
  className?: string;
  style?: CSSProperties;
  'aria-label'?: string;
};

export function clampProgressPercent(
  value: number | null | undefined,
  min: number,
  max: number,
): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (max <= min) {
    return 0;
  }
  const clamped = Math.min(max, Math.max(min, value));
  return ((clamped - min) / (max - min)) * 100;
}

export function classNamesForProgress(
  tone: ProgressTone,
  boxed: boolean,
  className: string | undefined,
): string {
  const parts = ['ui-progress', `ui-progress--${tone}`];
  if (boxed) {
    parts.push('ui-progress--boxed');
  }
  if (className !== undefined && className.length > 0) {
    parts.push(className);
  }
  return parts.join(' ');
}

export function Progress(props: ProgressProps) {
  const min = props.min ?? 0;
  const max = props.max ?? 100;
  const tone = props.tone ?? 'brand';
  const size = props.size ?? 'md';
  const boxed = props.boxed ?? false;
  const showValue = props.showValue ?? false;
  const indeterminate = props.indeterminate === true;
  const resolvedValue =
    props.value === null || props.value === undefined ? (indeterminate ? null : 0) : props.value;
  const percent = indeterminate ? null : clampProgressPercent(resolvedValue, min, max);
  const hasLabel = props.label !== undefined && props.label !== null && props.label !== false;
  const head = hasLabel || showValue;
  const numericValue = typeof props.value === 'number' ? props.value : null;

  let valueText: string | null = null;
  if (!indeterminate && numericValue !== null && percent !== null) {
    valueText =
      props.formatValue !== undefined
        ? props.formatValue(numericValue, { min, max, percent })
        : `${Math.round(percent)}%`;
  }

  const fillClassName = indeterminate
    ? 'ui-progress__fill ui-progress__fill--indeterminate'
    : 'ui-progress__fill';
  const fillStyle: CSSProperties | undefined =
    percent === null ? undefined : { width: `${percent}%` };
  const ariaValueNow = indeterminate || numericValue === null ? undefined : numericValue;

  return (
    <div className={classNamesForProgress(tone, boxed, props.className)} style={props.style}>
      {head ? (
        <div className="ui-progress__head">
          {hasLabel ? <span className="ui-progress__label">{props.label}</span> : null}
          {showValue && valueText !== null ? (
            <span className="ui-progress__value">{valueText}</span>
          ) : null}
        </div>
      ) : null}
      <div
        className={`ui-progress__track ui-progress__track--${size}`}
        role="progressbar"
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={ariaValueNow}
        aria-label={hasLabel ? undefined : (props['aria-label'] ?? 'Progress')}
      >
        <div className={fillClassName} style={fillStyle} />
      </div>
    </div>
  );
}
