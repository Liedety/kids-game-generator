import { loadConfig } from "../config.js";
import { LlmClient } from "../services/llmClient.js";
import { createModerationService } from "../services/moderationService.js";
import {
  createMockFreeEvalLlmClient,
  DEFAULT_EVAL_OUT_DIR,
  DEFAULT_IDEAS_PATH,
  loadFreeEvalIdeas,
  runFreeEval,
  writeFreeEvalReports,
} from "./freeEval.js";

function parseCliArgs(argv: readonly string[]): {
  mock: boolean;
  limit?: number;
  concurrency: number;
  outDir: string;
  ideasPath: string;
  strict: boolean;
} {
  let mock = false;
  let limit: number | undefined;
  let concurrency = 2;
  let outDir = DEFAULT_EVAL_OUT_DIR;
  let ideasPath = DEFAULT_IDEAS_PATH;
  let strict = false;

  for (const arg of argv) {
    if (arg === "--mock") {
      mock = true;
    } else if (arg === "--strict") {
      strict = true;
    } else if (arg.startsWith("--limit=")) {
      const n = Number.parseInt(arg.slice("--limit=".length), 10);
      if (Number.isFinite(n) && n > 0) limit = n;
    } else if (arg.startsWith("--concurrency=")) {
      const n = Number.parseInt(arg.slice("--concurrency=".length), 10);
      if (Number.isFinite(n) && n >= 1) concurrency = Math.min(6, n);
    } else if (arg.startsWith("--out=")) {
      const val = arg.slice("--out=".length).trim();
      if (val) outDir = val;
    } else if (arg.startsWith("--ideas=")) {
      const val = arg.slice("--ideas=".length).trim();
      if (val) ideasPath = val;
    }
  }

  return { mock, limit, concurrency, outDir, ideasPath, strict };
}

async function main(): Promise<void> {
  const args = parseCliArgs(process.argv.slice(2));
  const config = loadConfig();
  const moderationService = createModerationService(config.bannedWordsPath);
  const allIdeas = loadFreeEvalIdeas(args.ideasPath);
  const ideas = args.limit ? allIdeas.slice(0, args.limit) : allIdeas;

  const llmClient = args.mock
    ? createMockFreeEvalLlmClient()
    : new LlmClient({
        baseUrl: config.llm.baseUrl,
        apiKey: config.llm.apiKey,
        model: config.llm.model,
        timeoutMs: config.llm.timeoutMs,
        maxRetries: config.llm.maxRetries,
        allowTestHeaders: false,
      });

  const modelName = args.mock ? "mock-eval" : config.llm.model;
  console.log(
    `[eval:free] mode=${args.mock ? "mock" : "live"} model=${modelName} ideas=${ideas.length} concurrency=${args.concurrency}`
  );

  const report = await runFreeEval({
    ideas,
    llmClient,
    moderationService,
    concurrency: args.concurrency,
    mode: args.mock ? "mock" : "live",
    modelName,
  });

  const written = writeFreeEvalReports(report, args.outDir);
  const s = report.summary;
  console.log(
    `[eval:free] done in ${(report.totalDurationMs / 1000).toFixed(2)}s | pass=${s.passedCount}/${s.total} (${(s.passRate * 100).toFixed(1)}%) | fallback=${s.fallbackCount}/${s.total} (${(s.fallbackRate * 100).toFixed(1)}%) | uniqueCombos=${s.uniqueComboCount}/${s.total} | p95=${(s.p95Ms / 1000).toFixed(2)}s | thresholds=${s.thresholds.allPassed ? "PASS" : "FAIL"}`
  );
  console.log(`[eval:free] report md: ${written.latestMdPath}`);

  if (args.strict && !s.thresholds.allPassed) {
    process.exitCode = 1;
  }
}

void main().catch((err) => {
  console.error("[eval:free] failed:", err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
