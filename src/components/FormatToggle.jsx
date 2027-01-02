import { styles } from "./styles";

// "Clean up formatting" switch, shared by the landing page and the Add quotes panel.
// A real button with role="switch", so it can be reached and flipped from the keyboard.
export default function FormatToggle({ on, onChange, style }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      className="ui-tip ui-tip-below"
      data-tip="Normalize quotes, dashes, and whitespace"
      style={{ ...styles.fmtToggleWrap, background: "none", border: "none", padding: 0, fontFamily: "inherit", ...style }}
      onClick={() => onChange(!on)}
    >
      <span style={{ ...styles.fmtToggleTrack, display: "block", background: on ? "var(--cp-accent)" : "var(--cp-toggle-off)" }}>
        <span style={{ ...styles.fmtToggleThumb, left: on ? 15 : 2 }} />
      </span>
      Clean up formatting
    </button>
  );
}
