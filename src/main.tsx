import React, { Component, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class RootErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const msg = error instanceof Error ? error.message : String(error);
    return { hasError: true, errorMessage: msg };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo) {
    console.error('Simulasi Gempa Kuat UI crash:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 bg-[#0d141e] text-[#f8fafc] flex flex-col items-center justify-center p-6 text-center select-none">
          <div className="w-16 h-16 rounded-2xl bg-[#ef4444]/20 border border-[#ef4444]/40 flex items-center justify-center mb-4 text-2xl font-black text-[#ef4444]">
            !
          </div>
          <h1 className="text-xl font-bold mb-2">Terjadi Gangguan Tampilan</h1>
          <p className="text-sm text-[#94a3b8] max-w-sm mb-6 leading-relaxed">
            Terjadi kendala saat menampilkan halaman. Silakan muat ulang untuk melanjutkan.
          </p>
          <button
            onClick={() => window.location.reload()}
            className="px-6 py-2.5 bg-[#005ea2] hover:bg-[#004c85] text-white font-semibold text-sm rounded-xl shadow-lg transition-colors"
          >
            Muat Ulang Simulasi
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <RootErrorBoundary>
    <App />
  </RootErrorBoundary>,
);

