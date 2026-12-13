export const INLINE_REFRESH_DELAY_MS = 10000;

export function inlineRefreshMessage({ pending, slow, failed, hasFigures }: {
  pending: boolean; slow: boolean; failed: boolean; hasFigures: boolean;
}) {
  if (pending) return slow ? "Updating…" : "";
  if (failed) return hasFigures ? "Showing last saved figures" : "Couldn’t refresh";
  return "";
}
