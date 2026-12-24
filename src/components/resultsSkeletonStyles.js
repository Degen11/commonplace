// ResultsSkeleton's own styles
export const skeletonStyles = {
  // The heights HeaderBar comes out at. Phones have 44px buttons in it
  topBar:{minHeight:66,boxSizing:"border-box"},
  topBarPhone:{minHeight:76,boxSizing:"border-box"},
  logo:{display:"flex",alignItems:"center",gap:8,color:"var(--cp-text-secondary)"},
  body:{animation:"overlayFade .25s ease .2s both"},
  title:{height:28,width:170,margin:"3px 0"},
  toolbar:{height:32,width:"min(420px,100%)",margin:"24px 0 14px"},
  quote:{flex:1,minWidth:0,display:"flex",flexDirection:"column",gap:8},
  source:{height:10,width:"14%"},
  category:{height:20,width:"10%"},
};
