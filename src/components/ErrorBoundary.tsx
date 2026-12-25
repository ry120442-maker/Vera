import React from "react";

interface ErrorBoundaryState {
  hasError: boolean;
}

interface ErrorBoundaryProps {
  children: React.ReactNode;
  onReset?: () => void;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    console.error("Chat UI error caught:", error);
  }

  handleRecover = () => {
    this.setState({ hasError: false });
    this.props.onReset?.();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex-1 flex items-center justify-center bg-white p-8">
          <div className="max-w-sm text-center space-y-4">
            <h2 className="text-xl font-bold font-display text-neutral-900">
              השיחה נתקלה בתקלה זמנית
            </h2>
            <p className="text-sm text-neutral-600 leading-relaxed">
              ההודעות שלך נשמרו. לחץ למטה כדי לחזור לשיחה מיד.
            </p>
            <button
              type="button"
              onClick={this.handleRecover}
              className="min-h-[44px] px-6 rounded-lg bg-[#d6284f] hover:bg-[#b81f42] text-white text-sm font-medium transition-colors cursor-pointer"
            >
              טען מחדש את הצ׳אט
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
