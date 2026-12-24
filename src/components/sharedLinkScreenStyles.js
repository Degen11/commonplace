import { CP_ACCENT, CP_ACCENT_ON } from "./styles";

const button = {display:"inline-flex",alignItems:"center",gap:6,padding:"10px 18px",borderRadius:4,border:"1px solid transparent",fontSize:14,fontWeight:500,fontFamily:"inherit",cursor:"pointer",textDecoration:"none"};

// SharedLinkScreen's own styles
export const sharedLinkStyles = {
  message:{maxWidth:440,margin:"0 auto",paddingTop:"min(18vh, 140px)",textAlign:"center"},
  title:{fontSize:26,lineHeight:1.2,fontWeight:700,letterSpacing:"-0.02em",color:"var(--cp-text)",marginBottom:8},
  body:{fontSize:15,lineHeight:1.55,color:"var(--cp-text-secondary)",marginBottom:24},
  actions:{display:"flex",flexWrap:"wrap",justifyContent:"center",gap:8},
  primary:{...button,background:CP_ACCENT,color:CP_ACCENT_ON},
  secondary:{...button,border:"1px solid var(--cp-border)",background:"var(--cp-bg-card)",color:"var(--cp-text)"},
};
