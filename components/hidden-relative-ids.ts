/** Combine loaded relationships with server metadata without counting visible relatives twice. */
export function remainingRelativeIds(loadedHiddenIds: string[], recordedIds: string[] | undefined, visibleIds: Set<string>, unavailableIds?: Set<string>) {
  return [...new Set([...loadedHiddenIds, ...(recordedIds ?? [])])].filter(id => !visibleIds.has(id) && !unavailableIds?.has(id));
}

/**
 * Which hidden relatives to fetch, and afterwards which ones can be shown.
 * A relationship can name someone who is not a person of this tree (removed, or kept in
 * another family's tree). The server lists them as relatives but never returns them, so
 * without this the "Show parents" / "Show children" button stayed and did nothing.
 */
export function revealPlan(candidateIds: string[], loadedIds: Set<string>, graphComplete: boolean) {
  const loaded = candidateIds.filter(id => loadedIds.has(id));
  return { loaded, fetch: !graphComplete && loaded.length < candidateIds.length };
}

export function revealOutcome(personId: string, candidateIds: string[], loadedIds: Set<string>, fetchedIds: string[]) {
  // The server answer can include the person themself; that is not a newly shown relative.
  const shown = new Set([...candidateIds.filter(id => loadedIds.has(id)), ...fetchedIds.filter(id => id !== personId)]);
  return {
    // Fetched ids include the relatives the server found for this person in this tree.
    show: [...shown],
    unavailable: candidateIds.filter(id => !shown.has(id)),
  };
}
