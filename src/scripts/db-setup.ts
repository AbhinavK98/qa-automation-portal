import { resolve } from "node:path";
import { getStore } from "../server/db/index.js";
import { bootstrapUsers, seedCatalog } from "../server/db/seed.js";
import { ensureBucket } from "../server/storage/minio.js";

await getStore().ensureTables();
await seedCatalog(resolve(process.cwd(), "catalog.seed.yaml"));
await bootstrapUsers();
await ensureBucket();
process.stdout.write("Tables created and catalog seeded.\n");
