// Styles used only by ShareImageModal.jsx
import { CP_ACCENT, CP_ACCENT_10 } from "./styles";

const styleBtn = {display:"flex",alignItems:"center",gap:8,minWidth:0,padding:7,border:"1px solid var(--cp-border)",borderRadius:6,background:"var(--cp-bg-card)",color:"var(--cp-text-secondary)",fontSize:13,fontWeight:500,fontFamily:"inherit",textAlign:"left",cursor:"pointer"};

export const shareImageStyles = {
  // Long quotes make a tall image, so it's fitted into a fixed square
  preview:{width:"100%",aspectRatio:"1",maxHeight:"min(320px, 45dvh)",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:10,fontSize:13,color:"var(--cp-text-muted)"},
  previewImg:{display:"block",maxWidth:"100%",maxHeight:"100%",boxSizing:"border-box",border:"1px solid var(--cp-border)",borderRadius:6},
  styleBtn,
  styleBtnOn:{...styleBtn,border:"1px solid var(--cp-accent)",background:CP_ACCENT_10,color:"var(--cp-accent)"},
  swatch:{width:24,height:24,borderRadius:4,flexShrink:0,boxSizing:"border-box",display:"flex",alignItems:"center",paddingLeft:6},
  saveBtn:{display:"inline-flex",flexShrink:0,alignItems:"center",gap:6,padding:"8px 16px",border:"none",borderRadius:4,background:CP_ACCENT,color:"#fff",fontSize:13,fontWeight:500,fontFamily:"inherit",cursor:"pointer"},
};
