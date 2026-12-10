import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw, Trash2 } from 'lucide-react';
import { storageService } from '../services/storageService';

interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class AppErrorBoundary extends Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  state: AppErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected rendering fault in J.A.R.V.I.S. core.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('J.A.R.V.I.S. UI Fault:', error, info.componentStack);
  }

  private handleReload = () => {
    this.setState({ hasError: false, errorMessage: '' });
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  private handleResetAndReload = () => {
    try {
      storageService.clearAll();
    } catch {
      // Ignore storage errors during recovery
    }
    this.handleReload();
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-dvh bg-black text-slate-100 flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-xl border border-rose-500/50 bg-[#050A14] p-6 shadow-[0_0_32px_rgba(244,63,94,0.2)] space-y-4">
          <div className="flex items-center gap-3 text-rose-300">
            <AlertTriangle className="w-6 h-6 shrink-0" />
            <div>
              <h1 className="font-display text-base font-semibold tracking-wider uppercase">
                J.A.R.V.I.S. Core Fault
              </h1>
              <p className="text-xs text-slate-400">
                Interface recovery mode engaged
              </p>
            </div>
          </div>

          <p className="text-xs font-mono text-rose-200 bg-black/60 border border-rose-900/60 rounded-lg p-3 break-words">
            {this.state.errorMessage}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={this.handleReload}
              className="min-h-[42px] px-4 py-2 rounded-lg text-xs font-semibold bg-cyan-400 text-slate-950 hover:bg-cyan-300 flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reload Interface</span>
            </button>

            <button
              type="button"
              onClick={this.handleResetAndReload}
              className="min-h-[42px] px-4 py-2 rounded-lg text-xs font-semibold border border-rose-700/70 text-rose-200 hover:bg-rose-950/50 flex items-center gap-2 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Reset Local Cache</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
