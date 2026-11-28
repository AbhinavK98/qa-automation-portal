export type Item = Record<string, unknown>;

export interface QueryOpts {
  pk: string;
  skBeginsWith?: string;
  indexName?: "GSI1" | "GSI2";
}

export interface DbStore {
  get(table: string, pk: string, sk: string): Promise<Item | undefined>;
  put(table: string, item: Item): Promise<void>;
  delete(table: string, pk: string, sk: string): Promise<void>;
  query(table: string, opts: QueryOpts): Promise<Item[]>;
  ensureTables(): Promise<void>;
}

class MemoryTable {
  items: Item[] = [];

  constructor(
    readonly gsIs: { name: "GSI1" | "GSI2"; pk: string; sk: string }[],
  ) {}

  private alive(item: Item): boolean {
    const ttl = item.ttl;
    if (typeof ttl === "number" && ttl < Math.floor(Date.now() / 1000)) return false;
    return true;
  }

  get(pk: string, sk: string): Item | undefined {
    return this.items.find((i) => i.PK === pk && i.SK === sk && this.alive(i));
  }

  put(item: Item): void {
    this.items = this.items.filter((i) => !(i.PK === item.PK && i.SK === item.SK));
    this.items.push({ ...item });
  }

  delete(pk: string, sk: string): void {
    this.items = this.items.filter((i) => !(i.PK === pk && i.SK === sk));
  }

  query(opts: QueryOpts): Item[] {
    if (opts.indexName) {
      const gsi = this.gsIs.find((g) => g.name === opts.indexName);
      if (!gsi) return [];
      return this.items.filter((i) => {
        if (!this.alive(i)) return false;
        if (i[gsi.pk] !== opts.pk) return false;
        const sk = String(i[gsi.sk] ?? "");
        if (opts.skBeginsWith) return sk.startsWith(opts.skBeginsWith);
        return true;
      });
    }
    return this.items.filter((i) => {
      if (!this.alive(i)) return false;
      if (i.PK !== opts.pk) return false;
      const sk = String(i.SK ?? "");
      if (opts.skBeginsWith) return sk.startsWith(opts.skBeginsWith);
      return true;
    });
  }
}

export class MemoryStore implements DbStore {
  private tables = new Map<string, MemoryTable>();

  private table(name: string): MemoryTable {
    let t = this.tables.get(name);
    if (!t) {
      t = new MemoryTable([
        { name: "GSI1", pk: "GSI1PK", sk: "GSI1SK" },
        { name: "GSI2", pk: "GSI2PK", sk: "GSI2SK" },
      ]);
      this.tables.set(name, t);
    }
    return t;
  }

  async get(table: string, pk: string, sk: string): Promise<Item | undefined> {
    return this.table(table).get(pk, sk);
  }

  async put(table: string, item: Item): Promise<void> {
    this.table(table).put(item);
  }

  async delete(table: string, pk: string, sk: string): Promise<void> {
    this.table(table).delete(pk, sk);
  }

  async query(table: string, opts: QueryOpts): Promise<Item[]> {
    return this.table(table).query(opts);
  }

  async ensureTables(): Promise<void> {
    this.table("catalog");
    this.table("users_operational");
    this.table("feedback");
  }
}
