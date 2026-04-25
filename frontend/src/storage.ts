const KEY = "love-counter:tokens:v1";

export interface StoredPair {
  pair_id: string;
  member_token: string;
  saved_at: number;
}

interface Store {
  pairs: StoredPair[];
  active_pair_id: string | null;
}

function read(): Store {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { pairs: [], active_pair_id: null };
    const parsed = JSON.parse(raw) as Store;
    if (!parsed.pairs) parsed.pairs = [];
    if (parsed.active_pair_id === undefined) parsed.active_pair_id = null;
    return parsed;
  } catch {
    return { pairs: [], active_pair_id: null };
  }
}

function write(store: Store) {
  localStorage.setItem(KEY, JSON.stringify(store));
}

export function savePair(entry: { pair_id: string; member_token: string }) {
  const store = read();
  store.pairs = store.pairs.filter((p) => p.pair_id !== entry.pair_id);
  store.pairs.unshift({ ...entry, saved_at: Date.now() });
  store.active_pair_id = entry.pair_id;
  write(store);
}

export function setActivePair(pairId: string | null) {
  const store = read();
  store.active_pair_id = pairId;
  write(store);
}

export function getActivePair(): StoredPair | null {
  const store = read();
  if (!store.active_pair_id) return store.pairs[0] ?? null;
  return store.pairs.find((p) => p.pair_id === store.active_pair_id) ?? null;
}

export function listPairs(): StoredPair[] {
  return read().pairs;
}

export function removePair(pairId: string) {
  const store = read();
  store.pairs = store.pairs.filter((p) => p.pair_id !== pairId);
  if (store.active_pair_id === pairId) {
    store.active_pair_id = store.pairs[0]?.pair_id ?? null;
  }
  write(store);
}
