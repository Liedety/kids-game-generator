import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { hasEmoji } from "@kids-game/shared";
import {
  computeFreeEvalSummary,
  computePercentile,
  createMockFreeEvalLlmClient,
  extractGameComboSignature,
  formatFreeEvalMarkdown,
  loadFreeEvalIdeas,
  runFreeEval,
  writeFreeEvalReports,
  type FreeEvalItemResult,
} from "../eval/freeEval.js";
import { createModerationService } from "../services/moderationService.js";
import { LlmClient, LlmError } from "../services/llmClient.js";
import { buildFreeFromBlueprint } from "../services/builders/freeBuilder.js";
import { FREE_ARCHETYPES } from "../services/freeArchetypes.js";

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("eval:free harness & 30-idea dataset", () => {
  it("loads 30 unique Russian ideas with zero emojis across >= 5 categories", () => {
    const ideas = loadFreeEvalIdeas();
    expect(ideas).toHaveLength(30);
    expect(hasEmoji(JSON.stringify(ideas))).toBe(false);

    const ids = new Set(ideas.map((i) => i.id));
    expect(ids.size).toBe(30);

    const categories = new Set(ideas.map((i) => i.category));
    expect(categories.size).toBeGreaterThanOrEqual(5);

    for (const item of ideas) {
      expect(item.idea.length).toBeGreaterThanOrEqual(12);
      expect(/[а-яё]/i.test(item.idea)).toBe(true);
    }
  });

  it("extracts deterministic combo signatures distinguishing layouts, win types, and behaviors", () => {
    const defA = buildFreeFromBlueprint(FREE_ARCHETYPES[0].blueprint, 1001);
    const defA2 = buildFreeFromBlueprint(FREE_ARCHETYPES[0].blueprint, 2002);
    const defB = buildFreeFromBlueprint(FREE_ARCHETYPES[1].blueprint, 1001);

    const sigA = extractGameComboSignature(defA);
    const sigA2 = extractGameComboSignature(defA2);
    const sigB = extractGameComboSignature(defB);

    expect(sigA).toBe(sigA2);
    expect(sigA).not.toBe(sigB);
    expect(sigA.split(" | ")).toHaveLength(3);
  });

  it("computes percentiles, summary rates, and spec thresholds accurately", () => {
    expect(computePercentile([10, 20, 30, 40, 50], 95)).toBe(50);

    const results: FreeEvalItemResult[] = Array.from({ length: 30 }, (_, idx) => ({
      id: `idea-${String(idx + 1).padStart(2, "0")}`,
      category: "maze",
      idea: "Тестовая идея игры",
      passed: idx < 28,
      status: idx < 25 ? "llm" : idx < 28 ? "autofixed" : "archetype_fallback",
      retries: idx >= 25 ? 1 : 0,
      lintCodes: idx >= 25 ? ["CHASER_TOO_FAST"] : [],
      durationMs: 1200 + idx * 100,
      validationMs: 12,
      comboSignature: `sig-${idx % 22}`,
      title: `Игра ${idx + 1}`,
      failureReasons: idx < 28 ? [] : ["sim failed"],
    }));

    const summary = computeFreeEvalSummary(results);
    expect(summary.total).toBe(30);
    expect(summary.passedCount).toBe(28);
    expect(summary.passRate).toBeCloseTo(28 / 30, 4);
    expect(summary.fallbackCount).toBe(2);
    expect(summary.fallbackRate).toBeCloseTo(2 / 30, 4);
    expect(summary.uniqueComboCount).toBe(22);
    expect(summary.p95Ms).toBeLessThanOrEqual(30_000);
    expect(summary.thresholds.allPassed).toBe(true);
  });

  it("runs full mock eval across all 30 ideas, passes thresholds, and writes clean reports", async () => {
    const ideas = loadFreeEvalIdeas();
    const llmClient = createMockFreeEvalLlmClient();
    const moderationService = createModerationService();

    const report = await runFreeEval({
      ideas,
      llmClient,
      moderationService,
      concurrency: 4,
      mode: "mock",
      modelName: "mock-eval",
    });

    expect(report.results).toHaveLength(30);
    expect(report.summary.passRate).toBeGreaterThanOrEqual(0.9);
    expect(report.summary.fallbackRate).toBeLessThanOrEqual(0.15);
    expect(report.summary.uniqueComboCount).toBeGreaterThanOrEqual(20);
    expect(report.summary.p95Ms).toBeLessThanOrEqual(30_000);
    expect(report.summary.thresholds.allPassed).toBe(true);

    const md = formatFreeEvalMarkdown(report);
    expect(hasEmoji(md)).toBe(false);
    expect(md).toContain("Успешность проверок");
    expect(md).toContain("OK");

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "free-eval-test-"));
    tempDirs.push(tmpDir);
    const written = writeFreeEvalReports(report, tmpDir);
    expect(fs.existsSync(written.latestJsonPath)).toBe(true);
    expect(fs.existsSync(written.latestMdPath)).toBe(true);
    expect(fs.existsSync(written.timestampedJsonPath)).toBe(true);
  });

  it("isolates individual LLM failures without aborting the eval batch", async () => {
    const ideas = loadFreeEvalIdeas().slice(0, 3);
    let callCount = 0;
    const mockClient = createMockFreeEvalLlmClient();
    const flakyClient = new LlmClient({
      baseUrl: "http://localhost:11434/v1",
      maxRetries: 0,
      fetchImpl: (async (url: string | URL | Request, init?: RequestInit) => {
        callCount += 1;
        if (callCount === 1) {
          throw new LlmError("LLM_NETWORK_ERROR", "Simulated network drop", true);
        }
        return mockClient.config.fetchImpl!(url, init);
      }) as typeof fetch,
    });

    const report = await runFreeEval({
      ideas,
      llmClient: flakyClient,
      moderationService: createModerationService(),
      concurrency: 1,
      mode: "mock",
      modelName: "flaky-mock",
    });

    expect(report.results).toHaveLength(3);
    expect(report.results[0].passed).toBe(false);
    expect(report.results[0].status).toBe("error");
    expect(report.results[1].passed).toBe(true);
    expect(report.results[2].passed).toBe(true);
  });
});
