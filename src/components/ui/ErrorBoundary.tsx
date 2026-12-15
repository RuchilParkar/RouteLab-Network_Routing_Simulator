import React from 'react';
import { resetCorruptedAppStorage } from '../../utils/storage';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'Unexpected workstation error.',
    };
  }

  handleResetAndReload = () => {
    resetCorruptedAppStorage();
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F3F2ED] p-6 text-[#202A35]">
        <div className="w-full max-w-md space-y-3 rounded-md border border-[#D9D9D2] bg-[#FFFFFF] p-6">
          <div className="text-sm font-semibold text-[#C84C45]">
            RouteLab recovered from an unexpected error
          </div>
          <p className="text-xs leading-relaxed text-[#68717D]">
            {this.state.message}
          </p>
          <div className="flex items-center gap-2 pt-2">
            <button
              onClick={() => window.location.reload()}
              className="h-8 rounded bg-[#315BEA] px-3 text-xs font-medium text-white transition-colors hover:bg-[#254AC9]"
            >
              Reload app
            </button>
            <button
              onClick={this.handleResetAndReload}
              className="h-8 rounded border border-[#D9D9D2] bg-[#FFFFFF] px-3 text-xs font-medium text-[#68717D] transition-colors hover:bg-[#EAE9E3] hover:text-[#202A35]"
            >
              Reset saved state
            </button>
          </div>
        </div>
      </div>
    );
  }
}
