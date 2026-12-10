import Fastify from "fastify";
import { SAMPLE_GAMES } from "@kids-game/shared";

const app = Fastify({ logger: true });

app.get("/api/health", async () => ({
  ok: true,
  service: "kids-game-generator-backend",
  sampleCount: SAMPLE_GAMES.length,
}));

const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? "0.0.0.0";

if (import.meta.url === `file://${process.argv[1]}`) {
  app.listen({ port, host }).catch((err) => {
    app.log.error(err);
    process.exit(1);
  });
}

export { app };
