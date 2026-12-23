import { CP_ACCENT, CP_ACCENT_ON } from "./styles";
import { Z } from "../data/constants";

// ToolbarSection's own styles (moved out of styles.js, which keeps the
// tokens, baseCSS and styles shared across components).
export const toolbarStyles = {
  sortOpt:{display:"flex",alignItems:"center",gap:16,minHeight:34,padding:"0 10px",borderRadius:4,fontSize:13,color:"var(--cp-text-secondary)",cursor:"pointer"},
  sortOptOn:{color:"var(--cp-text)",fontWeight:500},

  // Category pills — horizontal scroll with fade
  cats:{display:"flex",gap:6,padding:"10px 0",flexWrap:"nowrap",alignItems:"center",borderBottom:"1px solid var(--cp-border)",position:"sticky",top:0,background:"var(--cp-bg)",backdropFilter:"blur(12px)",WebkitBackdropFilter:"blur(12px)",zIndex:Z.CATEGORY_PILLS,overflowX:"auto",overflowY:"hidden",WebkitOverflowScrolling:"touch"},
  catPill:{display:"flex",alignItems:"center",gap:5,padding:"4px 10px",borderRadius:50,borderWidth:1,borderStyle:"solid",borderColor:"transparent",background:"transparent",fontSize:12,color:"var(--cp-text-secondary)",cursor:"pointer",fontFamily:"inherit",fontWeight:500,letterSpacing:"0.02em",whiteSpace:"nowrap",flexShrink:0,transition:"background .15s ease, color .15s ease, opacity .15s ease"},
  catOn:{background:"var(--cp-select)",color:"var(--cp-select-text)"},
  searchKbd:{fontSize:10,fontFamily:"inherit",lineHeight:"14px",padding:"0 5px",marginRight:6,border:"1px solid var(--cp-border)",borderRadius:4,color:"var(--cp-text-muted)",flexShrink:0},
  addCatBtn:{width:26,height:26,borderRadius:50,borderWidth:1,borderStyle:"dashed",borderColor:"var(--cp-border-dim)",background:"transparent",color:"var(--cp-text-muted)",cursor:"pointer",fontSize:14,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0},
  newCatPopup:{background:"var(--cp-bg-card)",border:"1px solid var(--cp-border)",borderRadius:6,boxShadow:"var(--cp-shadow-md)",padding:12,width:260,animation:"menuIn .14s ease"},
  newCatTitle:{fontSize:13,fontWeight:500,color:"var(--cp-text)",marginBottom:8},
  newCatIn:{flex:1,minWidth:0,height:32,border:"1px solid var(--cp-border)",borderRadius:4,padding:"0 10px",fontSize:13,fontFamily:"inherit",background:"var(--cp-bg-input)",color:"var(--cp-text)"},
  newCatSv:{height:32,padding:"0 14px",borderRadius:4,border:"none",background:CP_ACCENT,color:CP_ACCENT_ON,fontSize:13,fontWeight:500,cursor:"pointer",fontFamily:"inherit"},
};
