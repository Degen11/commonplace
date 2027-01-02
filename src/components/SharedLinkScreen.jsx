import { useEffect } from "react";
import { RefreshCw } from "lucide-react";
import ResultsSkeleton, { PlainTopBar } from "./ResultsSkeleton";
import { styles } from "./styles";
import { sharedLinkStyles as S } from "./sharedLinkScreenStyles";
import { useQuotesStore } from "../stores/quotesStore";
import { loadString } from "../utils/storage";
import { LS_QUOTES } from "../config";

const FAILURES = {
  expired: { title: "This link has expired", body: "Shared pages last 30 days. Ask the person who sent it for a new link." },
  not_found: { title: "We can’t find this collection", body: "The link may be missing a few characters. Check that you have all of it, or ask for it again." },
  empty: { title: "This collection is empty", body: "The link works, but there are no quotes in it." },
  corrupted: { title: "This link is incomplete", body: "Long links sometimes get cut off in messages. Ask for it again, or for a public page link, which is shorter." },
  offline: { title: "You’re offline", body: "This collection will open once you’re connected again.", retry: true },
  unreachable: { title: "This collection didn’t load", body: "Your connection may be slow, or something went wrong on our end. The link itself should be fine.", retry: true },
};

// Shown for a shared link until its quotes arrive, and when they can't
export default function SharedLinkScreen({ sharedLink }) {
  const retry = useQuotesStore(s => s.retrySharedLink);
  const { status, reason } = sharedLink;
  const waitingForConnection = status === "failed" && reason === "offline";

  useEffect(() => {
    if (!waitingForConnection) return undefined;
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [waitingForConnection, retry]);

  if (status === "loading") return <ResultsSkeleton title="Opening shared collection…" />;

  const failure = FAILURES[reason] || FAILURES.unreachable;
  return (
    <div className="cp-wrap" style={styles.wrap}>
      <PlainTopBar />
      <div role="alert" style={S.message}>
        <h1 style={S.title}>{failure.title}</h1>
        <p style={S.body}>{failure.body}</p>
      </div>
      <div style={S.actions}>
        {failure.retry && (
          <button type="button" className="hov-accent-solid" style={S.primary} onClick={retry}>
            <RefreshCw size={14} strokeWidth={2} aria-hidden="true" /> Try again
          </button>
        )}
        {/* A real page load, so the visitor's own library is read from storage */}
        <a href="/" className={failure.retry ? "hdr-btn" : "hov-accent-solid"} style={failure.retry ? S.secondary : S.primary}>
          {loadString(LS_QUOTES) ? "Open my library" : "Go to Commonplace"}
        </a>
      </div>
    </div>
  );
}
