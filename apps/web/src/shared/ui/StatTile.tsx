import type { ReactNode } from 'react';
import './stat-tile.css';

export type StatTileTone = 'default' | 'positive' | 'warning' | 'negative';

export type StatTileProps = {
  label?: ReactNode;
  value?: ReactNode;
  unit?: ReactNode;
  caption?: ReactNode;
  tone?: StatTileTone;
  className?: string;
};

export function classNamesForStatTile(tone: StatTileTone, className: string | undefined): string {
  const parts = ['ui-stat-tile', `ui-stat-tile--${tone}`];
  if (className !== undefined && className.length > 0) {
    parts.push(className);
  }
  return parts.join(' ');
}

function hasContent(node: ReactNode | undefined): boolean {
  return node !== undefined && node !== null;
}

export function StatTile(props: StatTileProps) {
  const tone = props.tone ?? 'default';
  const showValueRow = hasContent(props.value) || hasContent(props.unit);

  return (
    <div className={classNamesForStatTile(tone, props.className)} data-tone={tone}>
      {hasContent(props.label) ? <span className="ui-stat-tile__label">{props.label}</span> : null}
      {showValueRow ? (
        <span className="ui-stat-tile__value">
          {hasContent(props.value) ? <strong>{props.value}</strong> : null}
          {hasContent(props.unit) ? <small>{props.unit}</small> : null}
        </span>
      ) : null}
      {hasContent(props.caption) ? (
        <span className="ui-stat-tile__caption">{props.caption}</span>
      ) : null}
    </div>
  );
}
