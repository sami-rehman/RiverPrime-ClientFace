import React, { Component, ErrorInfo, ReactNode } from 'react';
import { ERROR_BOUNDARY } from './constants';

type Props = { children: ReactNode; fallback?: ReactNode };

function DefaultFallback() {
  return (
    <div className="alert alert-warning" role="alert">
      <div className="d-flex align-items-center">
        <i className="fas fa-exclamation-triangle me-2" aria-hidden="true" />
        <div>
          <strong>{ERROR_BOUNDARY.fallbackTitle}</strong>
          <p className="mb-0 small">{ERROR_BOUNDARY.fallbackDescription}</p>
        </div>
      </div>
    </div>
  );
}

class ErrorBoundaryInner extends Component<Props, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(ERROR_BOUNDARY.logPrefix, error, info);
  }

  render(): ReactNode {
    const { children, fallback } = this.props;
    if (!this.state.hasError) return children;
    return fallback ?? <DefaultFallback />;
  }
}

export default function ErrorBoundary({ children, fallback }: Props) {
  return (
    <ErrorBoundaryInner fallback={fallback}>
      {children}
    </ErrorBoundaryInner>
  );
}
