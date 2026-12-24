import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || 'Unexpected rendering error' };
  }

  componentDidCatch(error, info) {
    console.error('[UI ErrorBoundary]', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F4F4F5] flex items-center justify-center p-6">
          <div className="mono-card max-w-md w-full p-6 space-y-4 border-[#FECACA]">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-[#FEF2F2] text-[#DC2626] shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-[#09090B]">Display Recovery Needed</h2>
                <p className="text-xs text-[#52525B] mt-1">
                  A component encountered an unexpected error ({this.state.message}). Reload to restore normal telemetry view.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mono-btn-primary w-full py-2.5 text-xs inline-flex items-center justify-center gap-1.5"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Reload Smart Mine
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
