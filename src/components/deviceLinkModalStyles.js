import { btnSm } from "./styles";

// The backup status row and code warning in DeviceLinkModal
export const deviceLinkStyles = {
  status:{display:"flex",alignItems:"center",gap:8,padding:"8px 8px 8px 12px",marginBottom:18,border:"1px solid var(--cp-border)",borderRadius:6,fontSize:13,lineHeight:1.4,color:"var(--cp-text-muted)"},
  dot:{width:7,height:7,borderRadius:"50%",flexShrink:0},
  statusText:{flex:1,minWidth:0},
  statusMain:{fontWeight:500,color:"var(--cp-text)"},
  syncNow:{...btnSm,display:"inline-flex",alignItems:"center",gap:6,fontSize:12,padding:"5px 10px",flexShrink:0,whiteSpace:"nowrap"},
  keepPrivate:{display:"flex",gap:8,marginTop:8,fontSize:12,lineHeight:1.5,color:"var(--cp-text-secondary)"},
};
