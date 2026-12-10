"use client";

import { Button } from "./ui/Button";
import { SheetCloseButton } from "./ui/SheetCloseButton";
import { Workspace } from "./ui/Workspace";

export function rebalanceGate({ loading, monthMatches, error }: { loading: boolean; monthMatches: boolean; error: boolean }) {
  if (loading) return "loading";
  return error || !monthMatches ? "retry" : "ready";
}

/** The first tap has a visible result even before verified balances or the editor arrive. */
export function RebalancePending({ failed, onClose, onRetry }: { failed?: boolean; onClose: () => void; onRetry?: () => void }) {
  return <Workspace open onClose={onClose} label="Rebalance" compact>
    <section className="workspace-pending" aria-busy={!failed}>
      <div className="workspace-pending-header"><h2>Rebalance</h2><SheetCloseButton onClick={onClose} /></div>
      <p role="status">{failed ? "Verified contribution balances couldn’t load. No changes were made." : "Checking contribution balances…"}</p>
      {failed && onRetry && <Button onClick={onRetry} variant="primary">Retry</Button>}
    </section>
  </Workspace>;
}
