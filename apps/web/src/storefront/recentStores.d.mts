export type RecentStore = { name: string; path: string };
export function recentStores(): RecentStore[];
export function rememberStore(name: string, path: string): void;
export function rememberAgent(storePath: string, agentSlug: string): void;
export function agentReturn(storePath: string): string | null;
