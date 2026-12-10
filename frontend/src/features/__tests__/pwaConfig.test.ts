import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_ROOT = path.resolve(__dirname, "../../..");

const EMOJI_REGEX = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

describe("PWA & Capacitor Android configuration", () => {
  it("provides geometric Scratch-style PWA icons with zero emojis", () => {
    const iconsDir = path.join(FRONTEND_ROOT, "public", "icons");
    const expectedFiles = [
      "icon.svg",
      "icon-192.png",
      "icon-512.png",
      "icon-maskable-512.png",
    ];

    for (const file of expectedFiles) {
      const fullPath = path.join(iconsDir, file);
      expect(fs.existsSync(fullPath)).toBe(true);
      expect(fs.statSync(fullPath).size).toBeGreaterThan(0);
    }

    const svgContent = fs.readFileSync(path.join(iconsDir, "icon.svg"), "utf-8");
    expect(EMOJI_REGEX.test(svgContent)).toBe(false);
  });

  it("configures Capacitor with webDir='dist' and Android permissions", () => {
    const capConfig = fs.readFileSync(
      path.join(FRONTEND_ROOT, "capacitor.config.ts"),
      "utf-8"
    );
    expect(capConfig).toContain('webDir: "dist"');

    const manifestPath = path.join(
      FRONTEND_ROOT,
      "android",
      "app",
      "src",
      "main",
      "AndroidManifest.xml"
    );
    expect(fs.existsSync(manifestPath)).toBe(true);
    const manifest = fs.readFileSync(manifestPath, "utf-8");
    expect(manifest).toContain("android.permission.INTERNET");
    expect(manifest).toContain("android.permission.RECORD_AUDIO");
  });
});
