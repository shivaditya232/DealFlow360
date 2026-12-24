import React from 'react';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    // eslint-disable-next-line no-console
    console.error('[DealFlow360] Unhandled UI error:', error, info?.componentStack);
  }

  handleReload = () => {
    this.setState({ hasError: false });
    window.location.reload();
  };

  handleGoHome = () => {
    this.setState({ hasError: false });
    window.location.href = '/';
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="df-crash-screen" role="alert">
        <div className="df-crash-icon" aria-hidden="true">
          <AlertTriangle size={26} />
        </div>
        <h1>Something went wrong</h1>
        <p>The page hit an unexpected error. Your data is safe — try reloading or returning home.</p>
        <div className="df-row-gap-8">
          <button type="button" className="df-btn df-btn-primary df-btn-sm" onClick={this.handleReload}>
            <RefreshCw size={14} aria-hidden="true" /> Reload
          </button>
          <button type="button" className="df-btn df-btn-outline df-btn-sm" onClick={this.handleGoHome}>
            <Home size={14} aria-hidden="true" /> Go Home
          </button>
        </div>
      </div>
    );
  }
}
