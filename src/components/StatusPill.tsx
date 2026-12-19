import { formatClock, formatClockSeconds } from '../lib/time';

interface Props {
  demo: boolean;
  loading: boolean;
  error: string | null;
  hasData: boolean;
  updatedAt: number | null;
  trains: number | null;
  delayed: number;
  onRetry: () => void;
}

export function StatusPill({ demo, loading, error, hasData, updatedAt, trains, delayed, onRetry }: Props) {
  let tone: 'live' | 'demo' | 'warn' | 'idle' = 'idle';
  let text = 'Connecting';

  if (demo) {
    tone = 'demo';
    text = 'Demo, simulated trains';
  } else if (error && hasData) {
    tone = 'warn';
    text = `Offline, last update ${updatedAt ? formatClock(updatedAt) : 'unknown'}`;
  } else if (error) {
    tone = 'warn';
    text = error;
  } else if (!loading && updatedAt) {
    tone = 'live';
    text = `Updated ${formatClockSeconds(updatedAt)}`;
  }

  return (
    <div className={`status status-${tone}`} role="status" aria-live="polite">
      <span className="led" />
      <span>{text}</span>
      {trains != null && (
        <span className="status-dim">
          {trains} {trains === 1 ? 'train' : 'trains'}
        </span>
      )}
      {delayed > 0 && <span className="status-delay">{delayed} delayed</span>}
      {error && (
        <button className="status-retry" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}
