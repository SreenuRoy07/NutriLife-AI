import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('NutriLife AI boundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendlyMsg = this.state.message;
      if (friendlyMsg.startsWith('{') && friendlyMsg.includes('operationType')) {
        friendlyMsg = 'Database permission or connection error while syncing your records. Please sign in again or reload.';
      }
      return (
        <div className="min-h-screen bg-[#FAFBF9] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E4E6DF] rounded-xl p-6 space-y-4">
            <h2 className="text-xl font-semibold text-[#14261C]">Something went wrong</h2>
            <p className="text-sm text-[#4D5E53] leading-relaxed">{friendlyMsg}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-sm font-medium bg-[#1B6B46] text-white rounded-lg hover:bg-[#145335] transition-colors"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
