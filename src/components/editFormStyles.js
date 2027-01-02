// Styles used only by EditForm.jsx (layered over the shared edit* bases in styles.js)
import { styles } from "./styles";

export const editFormStyles = {
  // Source takes a full line of its own so long attributions stay readable
  source:{...styles.editIn,flex:"1 0 100%",height:32,fontSize:13,padding:"0 10px",borderRadius:4,border:"1px solid var(--cp-border)",background:"var(--cp-bg-card)",color:"var(--cp-text)"},
  category:{...styles.editSel,height:32,fontSize:13,padding:"0 28px 0 10px",borderRadius:4,marginRight:"auto"},
  cancel:{...styles.editCancel,height:32,fontSize:13,padding:"0 10px",borderRadius:4},
  save:{...styles.editSave,height:32,fontSize:13,padding:"0 14px",borderRadius:4},
};
