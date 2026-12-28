import React from 'react';
import { AlertTriangle } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let message = 'Something went wrong while rendering this view.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed?.error) message = parsed.error;
    } catch {
      if (error?.message) message = error.message;
    }
    return { hasError: true, message };
  }

  componentDidCatch(error: Error) {
    console.error('ErrorBoundary caught error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#07090D] text-[#E8ECF2] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-lg border border-[#252D3C] bg-[#11151D] p-8 text-center">
            <AlertTriangle className="h-8 w-8 text-amber-400 mx-auto mb-4" />
            <h1 className="font-display text-xl font-semibold">Unable to load view</h1>
            <p className="mt-2 text-sm text-[#93A0B4] break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 rounded-md bg-[#2E8BFF] px-5 py-2 text-sm font-medium text-white hover:bg-[#52A0FF] transition-colors"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
