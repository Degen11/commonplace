import { CP_ACCENT, CP_ACCENT_ON } from "./styles";

const button = {padding:"8px 16px",borderRadius:4,border:"1px solid transparent",fontSize:13,fontWeight:500,fontFamily:"inherit",cursor:"pointer"};

// The "start this collection" list in EmptyState
export const emptyStyles = {
  title:{fontSize:16,fontWeight:700,letterSpacing:"-0.01em",color:"var(--cp-text)",marginBottom:4},
  starter:{width:"100%",maxWidth:520,margin:"0 auto",textAlign:"left"},
  starterHint:{fontSize:13,lineHeight:1.55,color:"var(--cp-text-muted)",marginBottom:14},
  starterList:{background:"var(--cp-bg-card)",border:"1px solid var(--cp-border)",borderRadius:6,overflow:"hidden"},
  starterRow:{display:"flex",alignItems:"center",gap:12,width:"100%",padding:"11px 14px",border:"none",background:"transparent",fontFamily:"inherit",textAlign:"left",cursor:"pointer"},
  starterRowRule:{borderTop:"1px solid var(--cp-border-light)"},
  starterRowOn:{background:"var(--cp-bg-selected)"},
  starterText:{display:"block",fontSize:14,lineHeight:1.45,color:"var(--cp-text)",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"},
  starterSource:{display:"block",fontSize:12,lineHeight:1.4,color:"var(--cp-text-muted)"},
  starterAdd:{...button,background:CP_ACCENT,color:CP_ACCENT_ON},
  starterBrowse:{...button,padding:"8px 12px",background:"none",color:"var(--cp-accent)"},
};
