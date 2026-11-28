import { getFirebaseProjectId, getGoogleAccessToken } from "../firebase/google-auth.js";
import type { DbStore, Item, QueryOpts } from "./store.js";

type FsValue =
  | { nullValue: null }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { stringValue: string }
  | { arrayValue: { values?: FsValue[] } }
  | { mapValue: { fields?: Record<string, FsValue> } };

function toFsValue(val: unknown): FsValue {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === "boolean") return { booleanValue: val };
  if (typeof val === "number") {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (typeof val === "string") return { stringValue: val };
  if (Array.isArray(val)) return { arrayValue: { values: val.map(toFsValue) } };
  if (typeof val === "object") {
    const fields: Record<string, FsValue> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) fields[k] = toFsValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function fromFsValue(val: FsValue): unknown {
  if ("nullValue" in val) return null;
  if ("booleanValue" in val) return val.booleanValue;
  if ("integerValue" in val) return Number(val.integerValue);
  if ("doubleValue" in val) return val.doubleValue;
  if ("stringValue" in val) return val.stringValue;
  if ("arrayValue" in val) return (val.arrayValue.values ?? []).map(fromFsValue);
  if ("mapValue" in val) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val.mapValue.fields ?? {})) {
      out[k] = fromFsValue(v);
    }
    return out;
  }
  return undefined;
}

function toDoc(item: Item): { fields: Record<string, FsValue> } {
  const fields: Record<string, FsValue> = {};
  for (const [k, v] of Object.entries(item)) {
    if (v !== undefined) fields[k] = toFsValue(v);
  }
  return { fields };
}

function fromDoc(doc: { fields?: Record<string, FsValue> }): Item {
  const out: Item = {};
  for (const [k, v] of Object.entries(doc.fields ?? {})) {
    out[k] = fromFsValue(v);
  }
  return out;
}

function docId(pk: string, sk: string): string {
  return encodeURIComponent(`${pk}__${sk}`);
}

export class FirestoreStore implements DbStore {
  private baseUrl(): string {
    const projectId = getFirebaseProjectId();
    return `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`;
  }

  private async headers(): Promise<Record<string, string>> {
    const token = await getGoogleAccessToken();
    return {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    };
  }

  private alive(item: Item): boolean {
    const ttl = item.ttl;
    if (typeof ttl === "number" && ttl < Math.floor(Date.now() / 1000)) return false;
    return true;
  }

  async get(table: string, pk: string, sk: string): Promise<Item | undefined> {
    const res = await fetch(`${this.baseUrl()}/${table}/${docId(pk, sk)}`, {
      headers: await this.headers(),
    });
    if (res.status === 404) return undefined;
    if (!res.ok) throw new Error(`Firestore get failed (${res.status})`);
    const doc = (await res.json()) as { fields?: Record<string, FsValue> };
    const item = fromDoc(doc);
    return this.alive(item) ? item : undefined;
  }

  async put(table: string, item: Item): Promise<void> {
    const pk = String(item.PK ?? "");
    const sk = String(item.SK ?? "");
    const res = await fetch(`${this.baseUrl()}/${table}/${docId(pk, sk)}`, {
      method: "PATCH",
      headers: await this.headers(),
      body: JSON.stringify(toDoc(item)),
    });
    if (!res.ok) throw new Error(`Firestore put failed (${res.status})`);
  }

  async delete(table: string, pk: string, sk: string): Promise<void> {
    const res = await fetch(`${this.baseUrl()}/${table}/${docId(pk, sk)}`, {
      method: "DELETE",
      headers: await this.headers(),
    });
    if (!res.ok && res.status !== 404) throw new Error(`Firestore delete failed (${res.status})`);
  }

  async query(table: string, opts: QueryOpts): Promise<Item[]> {
    const pkField = opts.indexName ? `${opts.indexName}PK` : "PK";
    const skField = opts.indexName ? `${opts.indexName}SK` : "SK";
    const structuredQuery = {
      from: [{ collectionId: table }],
      where: {
        fieldFilter: {
          field: { fieldPath: pkField },
          op: "EQUAL",
          value: { stringValue: opts.pk },
        },
      },
    };
    const res = await fetch(`${this.baseUrl()}:runQuery`, {
      method: "POST",
      headers: await this.headers(),
      body: JSON.stringify({ structuredQuery }),
    });
    if (!res.ok) throw new Error(`Firestore query failed (${res.status})`);
    const rows = (await res.json()) as Array<{ document?: { fields?: Record<string, FsValue> } }>;
    const items: Item[] = [];
    for (const row of rows) {
      if (!row.document) continue;
      const item = fromDoc(row.document);
      if (!this.alive(item)) continue;
      if (opts.skBeginsWith && !String(item[skField] ?? "").startsWith(opts.skBeginsWith)) {
        continue;
      }
      items.push(item);
    }
    return items;
  }

  async ensureTables(): Promise<void> {
    // Firestore creates collections automatically on first document write.
  }
}
