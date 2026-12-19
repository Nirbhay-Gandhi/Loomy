import type { Notice } from '../../../types';

interface LoadingStateProps {
  title: string;
  detail?: string;
  progress?: { loaded: number; total: number } | null;
}

export function LoadingState({ title, detail, progress }: LoadingStateProps) {
  const percentage =
    progress && progress.total > 0
      ? Math.round((progress.loaded / progress.total) * 100)
      : null;
  return (
    <div className="loading-state" role="status" aria-live="polite">
      <span className="msr spin" aria-hidden="true">progress_activity</span>
      <p className="loading-title">{title}</p>
      {detail && <p className="loading-detail">{detail}</p>}
      {progress && progress.total > 0 && (
        <div
          className="loading-progress"
          role="progressbar"
          aria-label="Preparing pages"
          aria-valuemin={0}
          aria-valuemax={progress.total}
          aria-valuenow={progress.loaded}
        >
          <span style={{ width: `${percentage ?? 0}%` }} />
        </div>
      )}
    </div>
  );
}

interface LoadErrorStateProps {
  title?: string;
  message: string;
  onChooseAnother?: () => void;
}

export function LoadErrorState({
  title = 'Couldn’t open this PDF',
  message,
  onChooseAnother,
}: LoadErrorStateProps) {
  return (
    <div className="error-state" role="alert" data-testid="document-error">
      <div className="error-card">
        <span className="msr error-card__icon" aria-hidden="true">error</span>
        <h2>{title}</h2>
        <p>{message}</p>
        {onChooseAnother && (
          <button type="button" className="btn btn--primary" onClick={onChooseAnother}>
            Choose another PDF
          </button>
        )}
      </div>
    </div>
  );
}

interface ToastNoticeProps {
  notice: Notice | null;
  onDismiss: () => void;
}

export function ToastNotice({ notice, onDismiss }: ToastNoticeProps) {
  if (!notice) return null;
  const icon = notice.kind === 'error' ? 'error' : notice.kind === 'success' ? 'check_circle' : 'info';
  return (
    <div className="toast-region" aria-live={notice.kind === 'error' ? 'assertive' : 'polite'}>
      <div
        className={`toast toast--${notice.kind}`}
        role={notice.kind === 'error' ? 'alert' : 'status'}
        data-testid="toast"
        data-kind={notice.kind}
      >
        <span className="msr toast__icon" aria-hidden="true">{icon}</span>
        <span className="toast__message">{notice.message}</span>
        <button
          type="button"
          className="toast__close"
          aria-label="Dismiss notification"
          title="Dismiss"
          onClick={onDismiss}
        >
          <span className="msr" aria-hidden="true">close</span>
        </button>
      </div>
    </div>
  );
}