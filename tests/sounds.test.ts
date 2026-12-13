import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SOUNDS_DIR = path.resolve(
  __dirname,
  "..",
  "apps",
  "mobile",
  "assets",
  "sounds",
);

describe("mobile completion sound WAV assets", () => {
  for (const filename of ["complete.wav", "step-complete.wav"]) {
    it(`ships valid soft-limited mono 16-bit PCM WAV for ${filename}`, () => {
      const filePath = path.join(SOUNDS_DIR, filename);
      expect(fs.existsSync(filePath)).toBe(true);
      const buf = fs.readFileSync(filePath);

      // 保持轻量（< 32 KB），避免膨胀安装包
      expect(buf.length).toBeGreaterThan(1000);
      expect(buf.length).toBeLessThan(32 * 1024);

      // 校验标准 RIFF / WAVE / PCM16 / mono / 22050Hz 头部
      expect(buf.toString("ascii", 0, 4)).toBe("RIFF");
      expect(buf.toString("ascii", 8, 12)).toBe("WAVE");
      expect(buf.toString("ascii", 12, 16)).toBe("fmt ");
      expect(buf.readUInt16LE(20)).toBe(1); // PCM
      expect(buf.readUInt16LE(22)).toBe(1); // mono
      expect(buf.readUInt32LE(24)).toBe(22050); // sample rate
      expect(buf.readUInt16LE(34)).toBe(16); // 16-bit
      expect(buf.toString("ascii", 36, 40)).toBe("data");

      const dataSize = buf.readUInt32LE(40);
      expect(dataSize).toBe(buf.length - 44);

      // 验证非静音且峰值软限幅（不削波失真）
      let maxAbs = 0;
      let rmsSum = 0;
      const samples = dataSize / 2;
      for (let i = 0; i < samples; i++) {
        const s = buf.readInt16LE(44 + i * 2) / 32768;
        const a = Math.abs(s);
        if (a > maxAbs) maxAbs = a;
        rmsSum += s * s;
      }
      const rms = Math.sqrt(rmsSum / samples);
      expect(rms).toBeGreaterThan(0.02);
      expect(maxAbs).toBeGreaterThan(0.15);
      expect(maxAbs).toBeLessThanOrEqual(0.9);
    });
  }
});
