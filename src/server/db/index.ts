import { cfg, useMemoryDb } from "../config.js";
import { FirestoreStore } from "./firestore.js";
import { MemoryStore, type DbStore } from "./store.js";

let store: DbStore | undefined;

export function getStore(): DbStore {
  if (!store) {
    store = useMemoryDb ? new MemoryStore() : new FirestoreStore();
  }
  return store;
}

export function tables() {
  return {
    catalog: cfg.CATALOG_TABLE,
    users: cfg.USERS_TABLE,
    accessRequests: cfg.ACCESS_REQUESTS_TABLE,
    feedback: cfg.FEEDBACK_TABLE,
    runConfigs: cfg.RUN_CONFIGS_TABLE,
    userdata: cfg.USERDATA_TABLE,
  };
}

export function setStoreForTests(next: DbStore): void {
  store = next;
}
