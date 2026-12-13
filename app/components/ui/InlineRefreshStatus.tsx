"use client";

import { useEffect, useState } from "react";
import { Button } from "./Button";
import "./inline-refresh-status.css";

import { INLINE_REFRESH_DELAY_MS, inlineRefreshMessage } from "@/lib/inline-refresh-message";

/** The status is polite; the retry stays a separate, reachable control. */
export function InlineRefreshStatus({ pending, failed = false, hasFigures = false, conciseSavedFigures = false, label, onRetry }: {
  pending: boolean; failed?: boolean; hasFigures?: boolean; conciseSavedFigures?: boolean; label: string; onRetry?: () => void;
}) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (!pending) return;
    const timer = window.setTimeout(() => setSlow(true), INLINE_REFRESH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [pending]);
  const message = inlineRefreshMessage({ pending, slow, failed, hasFigures, conciseSavedFigures });
  return <div className="inline-refresh-status" data-visible={message ? "" : undefined}>
    <span role="status" aria-atomic="true">{message && <><span className="sr-only">{label}: </span>{message}</>}</span>
    {!pending && failed && onRetry && <Button variant="quiet" size="compact" className="inline-refresh-retry" aria-label={`Retry ${label.toLowerCase()}`} onClick={onRetry}>Retry</Button>}
  </div>;
}
