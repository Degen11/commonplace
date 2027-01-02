import React from "react";
import { isChunkLoadError } from "../utils/lazyLoad";

// Catches a crash in one part of the screen. Pass `fallback` to show something
// else in its place (null for nothing), and `onError` to carry on without it.
export default class SectionErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error) {
    this.props.onError?.(error);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (!this.state.hasError) return this.props.children;
    if (this.props.fallback !== undefined) return this.props.fallback;

    // React remembers a chunk that failed to download, so only a reload fetches it again
    const missingCode = isChunkLoadError(this.state.error);
    return (
      <div role="alert" style={{
        padding: "24px 16px", textAlign: "center",
        background: "var(--cp-error-bg)", border: "1px solid var(--cp-error-border)",
        borderRadius: 6, margin: "12px 0",
      }}>
        <p style={{ fontSize: 13, lineHeight: 1.5, color: "var(--cp-error-text)", marginBottom: 12 }}>
          {missingCode
            ? "This part of the app didn’t load. You may be offline, or a new version just came out. Your saved quotes are safe."
            : this.props.name ? `${this.props.name} hit a problem. Your saved quotes are safe.` : "Something went wrong in this section. Your saved quotes are safe."}
        </p>
        <button
          onClick={missingCode ? () => window.location.reload() : this.handleReset}
          style={{
            padding: "6px 16px", fontSize: 12, fontFamily: "inherit",
            background: "var(--cp-bg-card)", color: "var(--cp-error-text)", border: "1px solid var(--cp-error-border)",
            borderRadius: 4, cursor: "pointer",
          }}
        >
          {missingCode ? "Reload" : "Try again"}
        </button>
      </div>
    );
  }
}
