import { toast } from "sonner";
import { TOAST_ACTION_MS, TOAST_ERROR_MS } from "../config";

export default function useToasts() {
  // variant: "info" (default) | "success" | "error" | "loading"
  // extra: optional sonner options (e.g. { id } to update an existing toast in place)
  const showToast = (message, action, onAction, variant = "info", extra = {}) => {
    const opts = { ...extra };
    if (action && onAction) {
      opts.action = { label: action, onClick: onAction };
      opts.duration ??= TOAST_ACTION_MS;
    } else if (variant === "error") {
      opts.duration ??= TOAST_ERROR_MS;
    }

    if (variant === "loading") return toast.loading(message, opts);
    if (variant === "success") return toast.success(message, opts);
    if (variant === "error") return toast.error(message, opts);
    return toast.info(message, opts);
  };

  return { showToast };
}
