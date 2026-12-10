import path from "node:path";
import { pathToFileURL } from "node:url";
import { buildApp } from "./app.js";
import { loadConfig } from "./config.js";

export { buildApp } from "./app.js";

async function start(): Promise<void> {
  const config = loadConfig();
  const app = await buildApp({ config, logger: true });

  const shutdown = async () => {
    try {
      await app.close();
      process.exit(0);
    } catch (err) {
      app.log.error(err);
      process.exit(1);
    }
  };

  process.on("SIGINT", () => {
    void shutdown();
  });
  process.on("SIGTERM", () => {
    void shutdown();
  });

  try {
    await app.listen({ port: config.port, host: config.host });
  } catch (err) {
    app.log.error(err);
    await app.close();
    process.exit(1);
  }
}

const isEntrypoint =
  typeof process.argv[1] === "string" &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isEntrypoint) {
  void start();
}
