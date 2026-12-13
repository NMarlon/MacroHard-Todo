#!/usr/bin/env node
/**
 * 离线合成移动端 Fluent 2 钢片琴/风铃完成提示音 WAV 资产（与桌面 Web Audio 同一声学配方）。
 * 运行：node scripts/generate-sounds.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, "..", "apps", "mobile", "assets", "sounds");

const SAMPLE_RATE = 22050;

const TASK_COMPLETE_PARTIALS = [
  // B5 (987.77 Hz) 前导轻敲
  { freq: 987.77, delay: 0, attack: 0.003, decay: 0.145, gain: 0.28 },
  { freq: 1975.53, delay: 0, attack: 0.002, decay: 0.065, gain: 0.085 },
  { freq: 2726.24, delay: 0, attack: 0.0015, decay: 0.024, gain: 0.048 },
  // E6 (1318.51 Hz) 明亮收尾 + 轻微空气拍频
  { freq: 1318.51, delay: 0.052, attack: 0.003, decay: 0.39, gain: 0.42 },
  { freq: 1321.5, delay: 0.052, attack: 0.005, decay: 0.34, gain: 0.07 },
  { freq: 2637.02, delay: 0.052, attack: 0.002, decay: 0.13, gain: 0.12 },
  { freq: 3639.09, delay: 0.052, attack: 0.0015, decay: 0.028, gain: 0.05 },
];

const STEP_COMPLETE_PARTIALS = [
  // 更轻短的单点子步骤完成音
  { freq: 1318.51, delay: 0, attack: 0.0025, decay: 0.15, gain: 0.25 },
  { freq: 2637.02, delay: 0, attack: 0.0018, decay: 0.055, gain: 0.07 },
  { freq: 3639.09, delay: 0, attack: 0.0012, decay: 0.018, gain: 0.032 },
];

function synthesizeMonoPcm16(partials, durationSec) {
  const totalSamples = Math.ceil(durationSec * SAMPLE_RATE);
  const floats = new Float64Array(totalSamples);

  for (const p of partials) {
    const startSample = Math.floor(p.delay * SAMPLE_RATE);
    const endSample = Math.min(
      totalSamples,
      Math.ceil((p.delay + p.decay + 0.02) * SAMPLE_RATE),
    );
    // 指数衰减常数：在 decay 处衰减到 -60dB (0.001)
    const tau = p.decay / Math.log(1000);
    for (let i = startSample; i < endSample; i++) {
      const t = (i - startSample) / SAMPLE_RATE;
      let env;
      if (t < p.attack) {
        env = t / p.attack;
      } else {
        env = Math.exp(-(t - p.attack) / tau);
      }
      floats[i] += Math.sin(2 * Math.PI * p.freq * t) * p.gain * env;
    }
  }

  // 尾部 8ms 平滑淡出，防止尾帧爆音
  const fadeSamples = Math.min(totalSamples, Math.floor(0.008 * SAMPLE_RATE));
  for (let i = 0; i < fadeSamples; i++) {
    const idx = totalSamples - fadeSamples + i;
    floats[idx] *= 1 - i / fadeSamples;
  }

  // 软限幅防削波（峰值控制在 0.85 以内，听感柔和不刺耳）
  let maxAbs = 0;
  for (let i = 0; i < totalSamples; i++) {
    const a = Math.abs(floats[i]);
    if (a > maxAbs) maxAbs = a;
  }
  const scale = maxAbs > 0.82 ? 0.82 / maxAbs : 1;

  const pcm = Buffer.alloc(totalSamples * 2);
  for (let i = 0; i < totalSamples; i++) {
    const v = Math.max(-1, Math.min(1, floats[i] * scale));
    pcm.writeInt16LE(Math.round(v * 32767), i * 2);
  }
  return pcm;
}

function encodeWavMono16(pcmBuffer) {
  const dataSize = pcmBuffer.length;
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // PCM format
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * 2, 28); // byte rate
  header.writeUInt16LE(2, 32); // block align
  header.writeUInt16LE(16, 34); // bits per sample
  header.write("data", 36);
  header.writeUInt32LE(dataSize, 40);
  return Buffer.concat([header, pcmBuffer]);
}

fs.mkdirSync(OUT_DIR, { recursive: true });

const files = [
  { name: "complete.wav", partials: TASK_COMPLETE_PARTIALS, duration: 0.48 },
  { name: "step-complete.wav", partials: STEP_COMPLETE_PARTIALS, duration: 0.2 },
];

for (const f of files) {
  const pcm = synthesizeMonoPcm16(f.partials, f.duration);
  const wav = encodeWavMono16(pcm);
  const outPath = path.join(OUT_DIR, f.name);
  fs.writeFileSync(outPath, wav);
  console.log(`Generated ${path.relative(process.cwd(), outPath)} (${wav.length} bytes)`);
}
