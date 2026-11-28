import { resolve } from "node:path";
import { cfg } from "./config.js";
import { getStore } from "./db/index.js";
import { bootstrapUsers, seedCatalog } from "./db/seed.js";
import { startHttpServer } from "./http/server.js";
import { sampleAllureZip } from "./reports/zip-build.js";
import { artifactKey, ensureBucket, memoryPut } from "./storage/minio.js";
import { startScheduler } from "./workers/scheduler.js";
import { startWatcher } from "./workers/watcher.js";

async function main(): Promise<void> {
  await getStore().ensureTables();
  await seedCatalog(resolve(process.cwd(), "catalog.seed.yaml"));
  await bootstrapUsers();
  await ensureBucket();
  memoryPut(artifactKey("commerce", "101", "9"), sampleAllureZip());
  memoryPut(artifactKey("commerce", "102", "9"), sampleAllureZip());
  startHttpServer(cfg.PORT);
  startWatcher();
  startScheduler();
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
