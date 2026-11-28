interface Entry<T> {
  value: T;
  expiresAt: number;
}

export class TtlCache<T> {
  private readonly map = new Map<string, Entry<T>>();

  get(key: string): T | undefined {
    const hit = this.map.get(key);
    if (!hit) return undefined;
    if (hit.expiresAt < Date.now()) {
      this.map.delete(key);
      return undefined;
    }
    return hit.value;
  }

  set(key: string, value: T, ttlMs: number): void {
    this.map.set(key, { value, expiresAt: Date.now() + ttlMs });
  }
}

export class LruTtlCache<T> {
  private readonly map = new Map<string, Entry<T>>();

  constructor(private readonly max = 64) {}

  get(key: string): T | undefined {
    const hit = this.map.get(key);
    if (!hit) return undefined;
    if (hit.expiresAt < Date.now()) {
      this.map.delete(key);
      return undefined;
    }
    this.map.delete(key);
    this.map.set(key, hit);
    return hit.value;
  }

  set(key: string, value: T, ttlMs: number): void {
    if (this.map.has(key)) this.map.delete(key);
    this.map.set(key, { value, expiresAt: Date.now() + ttlMs });
    while (this.map.size > this.max) {
      const first = this.map.keys().next().value as string | undefined;
      if (!first) break;
      this.map.delete(first);
    }
  }
}

export const caches = {
  runsList: new TtlCache<unknown>(),
  summary: new TtlCache<unknown>(),
  activeRuns: new TtlCache<unknown>(),
  repoMeta: new TtlCache<unknown>(),
};
