import {
  AlertTriangle,
  CheckCircle2,
  CircleAlert,
  Info,
  LoaderCircle,
  X,
} from 'lucide-react';
import type { Notice } from '../types';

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
      <LoaderCircle className="spinner" size={30} aria-hidden="true" />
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
        <AlertTriangle className="error-card__icon" size={30} aria-hidden="true" />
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
  const Icon =
    notice.kind === 'error' ? CircleAlert : notice.kind === 'success' ? CheckCircle2 : Info;
  return (
    <div className="toast-region" aria-live={notice.kind === 'error' ? 'assertive' : 'polite'}>
      <div
        className={`toast toast--${notice.kind}`}
        role={notice.kind === 'error' ? 'alert' : 'status'}
        data-testid="toast"
        data-kind={notice.kind}
      >
        <Icon className="toast__icon" size={19} aria-hidden="true" />
        <span className="toast__message">{notice.message}</span>
        <button
          type="button"
          className="toast__close"
          aria-label="Dismiss notification"
          title="Dismiss"
          onClick={onDismiss}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
