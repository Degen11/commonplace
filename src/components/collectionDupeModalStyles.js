import { dupeChoice, CP_ACCENT, CP_ACCENT_ON } from "./styles";

// CollectionDupeModal's own styles
export const dupeStyles = {
  keepAll:{...dupeChoice,border:"1px solid transparent",background:"none",fontSize:12,padding:"3px 8px",margin:"0 -8px 0 8px",whiteSpace:"nowrap"},
  suggested:{display:"inline-block",marginLeft:8,padding:"2px 8px",borderRadius:4,background:"var(--cp-pick)",color:"var(--cp-pick-line)",fontSize:11,fontWeight:500,letterSpacing:"0.02em",whiteSpace:"nowrap"},
  keepSuggested:{background:CP_ACCENT,borderColor:"transparent",color:CP_ACCENT_ON},
  markers:{display:"flex",flexWrap:"wrap",gap:"4px 12px",marginTop:6,fontSize:12,color:"var(--cp-text-secondary)"},
  marker:{display:"inline-flex",alignItems:"center",gap:4},
  star:{color:"var(--cp-star)"},
};
