import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Terranoova ErrorBoundary:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh w-full flex items-center justify-center p-6 bg-gradient-to-br from-sky-100 via-white to-teal-100">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-[0_18px_50px_rgba(15,23,42,0.14)] border border-white">
            <h1 className="text-[18px] font-extrabold text-slate-900">
              Terjadi Kendala
            </h1>
            <p className="mt-2 text-[13px] text-slate-500 leading-relaxed">
              Aplikasi mengalami gangguan sementara. Silakan muat ulang halaman untuk melanjutkan.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex items-center justify-center gap-2 w-full h-11 rounded-2xl bg-teal-600 hover:bg-teal-700 text-white text-[13.5px] font-bold transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Muat Ulang
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
