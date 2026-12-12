// Clicking the header's magnifier means "I want to type a search": the search page then puts the
// caret in its box. The intent travels in sessionStorage, so a direct visit to /buscar (bookmark,
// typed URL, a keyboard user landing there) keeps the usual start, where the skip link is the
// first Tab stop. The mark expires after a few seconds so that a stale one (left by a click whose
// page never loaded) cannot move the focus on a later visit. Without storage (some privacy modes)
// the page simply does not focus the box.
const KEY = "hb-search-focus";
const MAX_AGE_MS = 10_000;

export function markSearchIntent(): void {
  try {
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    // no storage: nothing to remember
  }
}

/** Reads and clears the mark: true only if the magnifier was clicked moments ago. */
export function takeSearchIntent(): boolean {
  try {
    const at = Number(sessionStorage.getItem(KEY));
    sessionStorage.removeItem(KEY);
    return at > 0 && Date.now() - at < MAX_AGE_MS;
  } catch {
    return false;
  }
}
