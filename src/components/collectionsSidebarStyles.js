// CollectionsSidebar's own styles (moved out of styles.js, which keeps the
// tokens, baseCSS and styles shared across components).
import { CP_ACCENT, CP_ACCENT_ON } from "./styles";

const smallBtn = {border:"none",borderRadius:4,fontSize:12,fontWeight:500,fontFamily:"inherit",cursor:"pointer"};

export const sidebarStyles = {
  // Sidebar overview card
  sidebarHead:{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"14px 8px 6px 8px"},
  sidebarLabel:{fontSize:11,fontWeight:500,letterSpacing:"0.04em",textTransform:"uppercase",color:"var(--cp-text-muted)"},
  sidebarIconBtn:{width:24,height:24,display:"grid",placeItems:"center",padding:0,border:"none",borderRadius:4,background:"transparent",color:"var(--cp-text-muted)",cursor:"pointer"},
  sidebarDivider:{height:1,background:"var(--cp-border-light)",margin:"10px 16px 12px 8px"},
  sidebarToolBtn:{display:"flex",alignItems:"center",gap:8,width:"100%",padding:"7px 8px",border:"none",borderRadius:6,background:"transparent",fontSize:13,color:"var(--cp-text-secondary)",cursor:"pointer",fontFamily:"inherit",textAlign:"left",transition:"background .12s"},
  // One-line field with a button inside: new collection, rename, smart group
  field:{display:"flex",alignItems:"center",border:"1px solid var(--cp-accent)",borderRadius:6,background:"var(--cp-bg-card)",overflow:"hidden"},
  fieldInput:{flex:1,minWidth:0,padding:"5px 8px",fontSize:13,fontFamily:"inherit",border:"none",outline:"none",background:"transparent",color:"var(--cp-text)"},
  fieldBtn:{...smallBtn,flexShrink:0,display:"flex",justifyContent:"center",alignItems:"center",background:CP_ACCENT,color:CP_ACCENT_ON,padding:"4px 8px",margin:2},
  hintBtn:{border:"none",background:"none",padding:0,font:"inherit",color:"var(--cp-accent)",textDecoration:"underline",textUnderlineOffset:2,cursor:"pointer"},
  fieldHint:{fontSize:12,lineHeight:1.4,color:"var(--cp-text-muted)",padding:"4px 8px 6px"},
  // Delete confirmation, in place of the row
  deleteBox:{padding:8,margin:"2px 0",border:"1px solid var(--cp-border)",borderRadius:6,background:"var(--cp-bg-card)",fontSize:13,lineHeight:1.4},
  deleteNote:{fontSize:12,color:"var(--cp-text-muted)",marginTop:2},
  boxBtn:{...smallBtn,padding:"5px 10px"},
  menuPopup:{background:"var(--cp-bg-card)",border:"1px solid var(--cp-border)",borderRadius:6,boxShadow:"var(--cp-shadow-md)",minWidth:160,padding:4,animation:"menuIn .14s ease",transformOrigin:"var(--transform-origin)"},
  sidebarToolIcon:{color:"var(--cp-text-muted)",flexShrink:0},
};
