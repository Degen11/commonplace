import { btnSm, CP_ACCENT, CP_ACCENT_ON } from "./styles";

// ReviewModal's own styles
export const reviewStyles = {
  popup:{width:"100%",maxWidth:600,maxHeight:"calc(100dvh - 40px)",display:"flex",flexDirection:"column",background:"var(--cp-bg-card)",borderRadius:6,boxShadow:"0 16px 48px rgba(0,0,0,.18)",overflow:"hidden",outline:"none"},
  header:{display:"flex",alignItems:"center",gap:14,padding:"14px 14px 14px 24px",flexShrink:0},
  title:{fontSize:13,fontWeight:500,color:"var(--cp-text)",whiteSpace:"nowrap",fontVariantNumeric:"tabular-nums"},
  progress:{flex:1,display:"flex",gap:4},
  segment:{flex:1,height:4,borderRadius:2,background:"var(--cp-bg-tab)",overflow:"hidden"},
  segmentDone:{background:"var(--cp-conf-high)"},
  segmentNow:{background:"var(--cp-accent)"},
  barFill:{display:"block",height:"100%",background:"var(--cp-conf-high)",transition:"width .25s ease"},
  close:{width:28,height:28,border:"none",borderRadius:4,background:"none",color:"var(--cp-text-muted)",cursor:"pointer",display:"inline-flex",alignItems:"center",justifyContent:"center",flexShrink:0},

  step:{display:"flex",flexDirection:"column",minHeight:0},
  scroll:{overflowY:"auto",minHeight:0},
  quote:{margin:0,padding:"26px 24px 28px",background:"var(--cp-bg)",borderTop:"1px solid var(--cp-border-light)",borderBottom:"1px solid var(--cp-border-light)",fontSize:21,lineHeight:1.42,letterSpacing:"-0.01em",color:"var(--cp-text)",textWrap:"balance",whiteSpace:"pre-wrap",overflowWrap:"anywhere"},
  quoteLong:{fontSize:16,lineHeight:1.55,letterSpacing:"normal",textWrap:"wrap",maxHeight:"34dvh",overflowY:"auto"},
  fields:{padding:"20px 24px 18px"},
  label:{display:"block",fontSize:12,fontWeight:500,color:"var(--cp-text-secondary)",marginBottom:6},
  sourceRow:{display:"flex",flexWrap:"wrap",gap:8},
  input:{flex:"1 1 220px",minWidth:0,padding:"9px 12px",fontSize:14,fontFamily:"inherit",color:"var(--cp-text)",background:"var(--cp-bg-input)",border:"1px solid var(--cp-border)",borderRadius:4},
  chips:{display:"flex",flexWrap:"wrap",gap:6},
  chip:{display:"inline-flex",alignItems:"center",gap:5,padding:"5px 11px",borderRadius:50,border:"1px solid var(--cp-border)",background:"transparent",color:"var(--cp-text-secondary)",fontSize:13,fontWeight:500,fontFamily:"inherit",cursor:"pointer"},
  moreChip:{borderColor:"transparent",color:"var(--cp-text-muted)"},

  footer:{display:"flex",flexWrap:"wrap",alignItems:"center",gap:8,padding:"14px 24px",borderTop:"1px solid var(--cp-border-light)",flexShrink:0},
  next:{flex:"1 1 0",minWidth:0,fontSize:12,color:"var(--cp-text-muted)",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"},
  nextMobile:{flexBasis:"100%"},
  button:{...btnSm,display:"inline-flex",alignItems:"center",justifyContent:"center",gap:6,padding:"8px 14px",whiteSpace:"nowrap"},
  save:{gap:8,background:CP_ACCENT,border:"1px solid transparent",color:CP_ACCENT_ON},
  kbd:{fontFamily:"inherit",fontSize:11,padding:"1px 5px",borderRadius:4,background:"var(--cp-bg-hover)",border:"1px solid currentColor",color:"inherit"},
};
