import { Component } from 'react';

/** Catches render errors so one broken page never leaves users with a blank screen. */
export default class ErrorBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error, info) { console.error('UI error:', error, info?.componentStack); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#050b1a', color: '#e2e8f0', fontFamily: 'Inter, system-ui, sans-serif', padding: 24 }}>
        <div style={{ maxWidth: 420, textAlign: 'center' }}>
          <h1 style={{ fontSize: 20, margin: '0 0 8px' }}>Something went wrong</h1>
          <p style={{ fontSize: 14, color: '#94a3b8', margin: '0 0 18px' }}>The page hit an unexpected error. Reloading usually fixes it. If it keeps happening, contact your administrator.</p>
          <button onClick={() => window.location.reload()} style={{ background: '#2563eb', color: '#fff', border: 0, borderRadius: 10, padding: '9px 18px', fontSize: 14, cursor: 'pointer' }}>Reload page</button>
        </div>
      </div>
    );
  }
}
