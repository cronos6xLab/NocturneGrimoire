import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Ha ocurrido un error inesperado.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Grimoire ErrorBoundary caught:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#07090F] text-[#EDE3CE] flex items-center justify-center p-6">
          <div className="max-w-lg w-full gothic-stone-panel border border-[#9E1B24] p-6 space-y-4">
            <h1 className="font-gothic text-xl font-bold text-[#F2E6CE]">
              Se interrumpió el grimorio
            </h1>
            <p className="text-sm text-[#A99F8C] font-mono break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-xs font-gothic font-bold uppercase tracking-wider bg-[#8A1620] border border-[#C8A253] text-[#F7EFE0] cursor-pointer"
            >
              Recargar aplicación
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
