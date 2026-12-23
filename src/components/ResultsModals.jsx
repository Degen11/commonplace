import ShortcutsModal from "./ShortcutsModal";
import ShareImageModal from "./ShareImageModal";
import ConfirmModal from "./ConfirmModal";
import CollectionDupeModal from "./CollectionDupeModal";
import { Download, Trash2 } from "lucide-react";
import { pluralize } from "../utils/helpers";

/**
 * All modal dialogs used by ResultsPhase, extracted to reduce component size.
 * Each modal is conditionally rendered based on its trigger state.
 */
export default function ResultsModals({
  showShortcuts, setShowShortcuts,
  shareImageQuote, setShareImageQuote, showToast,
  confirmClear, setConfirmClear, handleClear, quotesLength, onExportBeforeClear,
  confirmBulkDel, setConfirmBulkDel, bulkDel, selectedSize,
  collectionDupes, setCollectionDupes, handleDupeDeleteBatch, quotes, collections,
}) {
  return (
    <>
      <CollectionDupeModal
        dupeGroups={collectionDupes}
        onClose={() => setCollectionDupes([])}
        onDeleteQuotes={handleDupeDeleteBatch}
        quotes={quotes}
        collections={collections}
      />

      {showShortcuts && <ShortcutsModal onClose={() => setShowShortcuts(false)} />}

      {shareImageQuote && (
        <ShareImageModal
          quote={shareImageQuote}
          onClose={() => setShareImageQuote(null)}
          showToast={showToast}
        />
      )}

      {confirmClear && (
        <ConfirmModal
          icon={<Trash2 size={18} strokeWidth={1.75} style={{ color: "var(--cp-danger)" }} />}
          iconBg="var(--cp-danger-bg)"
          title={`Clear all ${pluralize(quotesLength, "quote")}?`}
          description="This also deletes them from cloud sync. You can undo for a few seconds, but a backup is safest."
          cancelLabel="Keep my quotes"
          confirmLabel="Clear quotes"
          onCancel={() => setConfirmClear(false)}
          onConfirm={handleClear}
          secondaryLabel="Download backup"
          secondaryIcon={<Download size={14} strokeWidth={1.75} />}
          onSecondary={onExportBeforeClear}
        />
      )}

      {confirmBulkDel && (
        <ConfirmModal
          icon={<Trash2 size={18} strokeWidth={1.75} style={{ color: "var(--cp-danger)" }} />}
          iconBg="var(--cp-danger-bg)"
          title={`Delete ${pluralize(selectedSize, "quote")}?`}
          description={`This will remove the ${pluralize(selectedSize, "selected quote")}. You can undo immediately after.`}
          cancelLabel="Keep quotes"
          confirmLabel={`Delete ${pluralize(selectedSize, "quote")}`}
          onCancel={() => setConfirmBulkDel(false)}
          onConfirm={bulkDel}
        />
      )}
    </>
  );
}
