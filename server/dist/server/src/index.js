import { config as loadEnv } from "dotenv";
import { resolve } from "node:path";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { connectDb } from "../../src/lib/server/mongo/connect.js";
loadEnv({ path: resolve(process.cwd(), ".env.local") });
loadEnv({ path: resolve(process.cwd(), ".env") });
async function main() {
    const config = loadConfig();
    await connectDb(config.MONGODB_URI);
    const app = createApp(config);
    app.listen(config.PORT, () => {
        console.log(`DocNest API listening on http://localhost:${config.PORT}`);
    });
}
main().catch((err) => {
    console.error(err);
    process.exit(1);
});
