// Styles used only by DupeModal.jsx
import { CP_ACCENT_10, dupeChoice } from "./styles";

export const dupeModalStyles = {
  compare:{display:"grid",gridTemplateColumns:"1fr 1fr",gap:1,background:"var(--cp-border)",maxHeight:"min(320px, 45dvh)",overflowY:"auto"},
  colLabel:{padding:"8px 16px",borderBottom:"1px solid var(--cp-border)",background:"var(--cp-bg-panel)",fontSize:12,fontWeight:500,color:"var(--cp-text-muted)"},
  text:{padding:"16px 16px 6px",fontSize:14,color:"var(--cp-text)",lineHeight:1.5},
  source:{padding:"0 16px 16px",fontSize:12,color:"var(--cp-text-muted)"},
  changed:{background:"rgba(234,88,12,0.15)",color:"inherit",borderRadius:2,padding:"1px 2px",margin:"0 -2px"},
  mergeNote:{flexBasis:"100%",textAlign:"right",fontSize:12,color:"var(--cp-text-muted)"},
  choice:dupeChoice,
  choiceOn:{...dupeChoice,border:"1px solid var(--cp-accent)",background:CP_ACCENT_10,color:"var(--cp-accent)"},
};
