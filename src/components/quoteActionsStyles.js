// The ··· menu's collection list (QuoteActions.jsx)
export const quoteActionStyles = {
  inCount:{marginLeft:"auto",fontSize:11,color:"var(--cp-text-muted)"},
  chevron:{marginLeft:"auto",flexShrink:0,transition:"transform .15s ease"},
  // Scrolls on its own, so a long list can't push Delete off the screen
  collectionList:{padding:"2px 0",maxHeight:"min(40dvh, 264px)",overflowY:"auto"},
  collectionOn:{color:"var(--cp-text)",fontWeight:500},
  collectionName:{flex:1,minWidth:0,maxWidth:200,lineHeight:1.3,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"},
  collectionIcon:{color:"var(--cp-text-muted)",flexShrink:0},
};
