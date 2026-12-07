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
      <div className="flex min-h-screen items-center justify-center bg-[#F7F8FA] p-6 text-[#252B36]">
        <div className="w-full max-w-md space-y-3 rounded-lg border border-[#E8EBF0] bg-[#FFFFFF] p-6 shadow-xs">
          <div className="text-sm font-semibold text-[#BE3B46]">
            RouteLab recovered from an unexpected error
          </div>
          <p className="text-xs leading-relaxed text-[#64748B]">
            {this.state.message}
          </p>
          <div className="flex items-center gap-2 pt-2">
            <button
              onClick={() => window.location.reload()}
              className="h-8 rounded-md bg-[#456FE8] px-3 text-xs font-medium text-white hover:bg-[#355DD0]"
            >
              Reload app
            </button>
            <button
              onClick={this.handleResetAndReload}
              className="h-8 rounded-md border border-[#D9DEE7] bg-[#FFFFFF] px-3 text-xs font-medium text-[#64748B] hover:bg-[#F1F3F6] hover:text-[#252B36]"
            >
              Reset saved state
            </button>
          </div>
        </div>
      </div>
    );
  }
}
