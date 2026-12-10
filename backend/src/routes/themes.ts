import type { FastifyPluginAsync } from "fastify";
import type { ThemesResponse } from "@kids-game/shared";

export const themesRoutes: FastifyPluginAsync = async (app) => {
  app.get("/api/themes", async (): Promise<ThemesResponse> => {
    const themes = app.ctx.themeLoader.getThemes();
    return { themes };
  });
};
