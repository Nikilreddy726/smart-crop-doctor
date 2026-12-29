import React from 'react';

class ErrorBoundary extends React.Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false, error: null, errorInfo: null };
    }

    static getDerivedStateFromError(error) {
        return { hasError: true, error };
    }

    componentDidCatch(error, errorInfo) {
        console.error('Uncaught error:', error, errorInfo);
        this.setState({ errorInfo });
    }

    handleReload = () => {
        window.location.reload();
    };

    handleGoHome = () => {
        window.location.href = '/';
    };

    render() {
        if (this.state.hasError) {
            return (
                <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
                    <div className="max-w-md w-full bg-white rounded-3xl shadow-xl border border-slate-100 p-8 text-center">
                        <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-2xl">
                            ⚠️
                        </div>
                        <h1 className="text-xl font-black text-slate-900 mb-2">
                            Something went wrong
                        </h1>
                        <p className="text-sm text-slate-600 mb-6">
                            A temporary display issue occurred (often caused by browser translation). Reloading the page usually fixes it right away.
                        </p>
                        <div className="flex items-center justify-center gap-3 mb-5">
                            <button
                                onClick={this.handleReload}
                                className="px-5 py-2.5 rounded-xl bg-green-600 hover:bg-green-700 text-white text-sm font-bold shadow-md transition-colors cursor-pointer"
                            >
                                Reload Page
                            </button>
                            <button
                                onClick={this.handleGoHome}
                                className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold transition-colors cursor-pointer"
                            >
                                Go Home
                            </button>
                        </div>
                        <details className="text-left bg-slate-50 rounded-xl p-3 border border-slate-200">
                            <summary className="text-xs font-bold text-slate-500 cursor-pointer">
                                Click for error details
                            </summary>
                            <pre className="mt-2 text-[11px] text-red-600 whitespace-pre-wrap break-words font-mono max-h-40 overflow-auto">
                                {this.state.error && this.state.error.toString()}
                                {this.state.errorInfo && this.state.errorInfo.componentStack}
                            </pre>
                        </details>
                    </div>
                </div>
            );
        }

        return this.props.children;
    }
}

export default ErrorBoundary;
