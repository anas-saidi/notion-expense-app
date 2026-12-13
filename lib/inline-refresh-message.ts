export const INLINE_REFRESH_DELAY_MS = 10000;

export function inlineRefreshMessage({ pending, slow, failed, hasFigures, conciseSavedFigures = false }: {
  pending: boolean; slow: boolean; failed: boolean; hasFigures: boolean; conciseSavedFigures?: boolean;
}) {
  if (pending) return slow ? "Updating…" : "";
  if (failed) return hasFigures ? (conciseSavedFigures ? "Showing saved figures" : "Showing last saved figures") : "Couldn’t refresh";
  return "";
}
