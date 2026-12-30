const key = "kamerbiz-recent-stores";
const validPath = (path) =>
  typeof path === "string" && /^\/(store|agents)\/[a-zA-Z0-9_-]+$/.test(path);
export function recentStores() {
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(stored)
      ? stored
          .filter((entry) => entry && validPath(entry.path) && typeof entry.name === "string")
          .slice(0, 6)
      : [];
  } catch {
    return [];
  }
}
export function rememberStore(name, path) {
  if (!validPath(path)) return;
  try {
    localStorage.setItem(
      key,
      JSON.stringify(
        [
          { name: String(name).slice(0, 160), path },
          ...recentStores().filter((entry) => entry.path !== path),
        ].slice(0, 6),
      ),
    );
  } catch {
    /* Public navigation remains usable without storage. */
  }
}
const agentKey = "kamerbiz-agent-return";
function agentEntries() {
  try {
    const entries = JSON.parse(localStorage.getItem(agentKey) ?? "[]");
    return Array.isArray(entries)
      ? entries
          .filter(
            (entry) =>
              entry &&
              validPath(entry.storePath) &&
              /^[a-zA-Z0-9_-]+$/.test(entry.agentSlug) &&
              Number.isFinite(entry.expiresAt) &&
              entry.expiresAt > Date.now(),
          )
          .slice(0, 6)
      : [];
  } catch {
    return [];
  }
}
export function rememberAgent(storePath, agentSlug) {
  if (!validPath(storePath) || !/^[a-zA-Z0-9_-]+$/.test(agentSlug)) return;
  try {
    localStorage.setItem(
      agentKey,
      JSON.stringify(
        [
          { storePath, agentSlug, expiresAt: Date.now() + 30 * 86400000 },
          ...agentEntries().filter((entry) => entry.storePath !== storePath),
        ].slice(0, 6),
      ),
    );
  } catch {
    /* Optional public navigation. */
  }
}
export function agentReturn(storePath) {
  const entry = agentEntries().find((value) => value.storePath === storePath);
  return entry ? "/agents/" + entry.agentSlug : null;
}
