import type { UsageStore } from '../../netlify/lib/budget.mts';

/** An in-memory stand-in for a Netlify Blobs store, with the same ETag rules for conditional writes. */
export class MemoryStore implements UsageStore {
  private entries = new Map<string, { data: unknown; etag: string }>();
  private version = 0;
  /** Set to make every call fail, as when Blobs is down. */
  broken = false;
  /** Number of writes, so tests can see how many calls were counted. */
  writes = 0;

  async getWithMetadata(key: string) {
    if (this.broken) throw new Error('blobs down');
    const e = this.entries.get(key);
    return e ? { data: structuredClone(e.data), etag: e.etag } : null;
  }

  async setJSON(key: string, value: unknown, options: { onlyIfMatch?: string; onlyIfNew?: boolean } = {}) {
    if (this.broken) throw new Error('blobs down');
    const current = this.entries.get(key);
    if (options.onlyIfNew && current) return { modified: false };
    if (options.onlyIfMatch !== undefined && current?.etag !== options.onlyIfMatch) return { modified: false };
    this.entries.set(key, { data: structuredClone(value), etag: `v${++this.version}` });
    this.writes++;
    return { modified: true };
  }

  async list(options: { prefix: string }) {
    if (this.broken) throw new Error('blobs down');
    return { blobs: [...this.entries.keys()].filter((k) => k.startsWith(options.prefix)).map((key) => ({ key })) };
  }

  clear() {
    this.entries.clear();
    this.broken = false;
    this.writes = 0;
  }
}
