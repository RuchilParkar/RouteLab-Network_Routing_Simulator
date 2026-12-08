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
      <div className="flex min-h-screen items-center justify-center bg-[#F5F6F8] p-6 text-[#252B36]">
        <div className="w-full max-w-md space-y-3 rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-6">
          <div className="text-sm font-semibold text-[#DC2626]">
            RouteLab recovered from an unexpected error
          </div>
          <p className="text-xs leading-relaxed text-[#667085]">
            {this.state.message}
          </p>
          <div className="flex items-center gap-2 pt-2">
            <button
              onClick={() => window.location.reload()}
              className="h-8 rounded-lg bg-[#4F46E5] px-3 text-xs font-medium text-white transition-colors hover:bg-[#4338CA]"
            >
              Reload app
            </button>
            <button
              onClick={this.handleResetAndReload}
              className="h-8 rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] px-3 text-xs font-medium text-[#667085] transition-colors hover:bg-[#F5F6F8] hover:text-[#252B36]"
            >
              Reset saved state
            </button>
          </div>
        </div>
      </div>
    );
  }
}
