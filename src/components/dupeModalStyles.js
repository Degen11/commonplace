// Styles used only by DupeModal.jsx
import { CP_ACCENT_10 } from "./styles";

const choice = {padding:"5px 12px",borderRadius:4,border:"1px solid var(--cp-border)",background:"var(--cp-bg-card)",color:"var(--cp-text-secondary)",fontSize:13,fontWeight:500,fontFamily:"inherit",cursor:"pointer",transition:"all 0.15s ease"};

export const dupeModalStyles = {
  choice,
  choiceOn:{...choice,border:"1px solid var(--cp-accent)",background:CP_ACCENT_10,color:"var(--cp-accent)"},
};
