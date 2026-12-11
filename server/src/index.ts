import { config as loadEnv } from "dotenv";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { connectDb } from "../../src/lib/server/mongo/connect.js";
import { DocumentModel } from "../../src/lib/server/mongo/models/Document.js";

/** Monorepo root (npm -w runs with cwd in `server/`). */
const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

loadEnv({ path: resolve(repoRoot, ".env.local") });
loadEnv({ path: resolve(repoRoot, ".env") });

async function main() {
  const config = loadConfig();
  await connectDb(config.MONGODB_URI);
  await DocumentModel.syncIndexes();
  const app = createApp(config);
  app.listen(config.PORT, () => {
    console.log(`DocNest API listening on http://localhost:${config.PORT}`);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
