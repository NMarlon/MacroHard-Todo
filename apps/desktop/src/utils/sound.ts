let sharedContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedContext || sharedContext.state === "closed") {
    sharedContext = new Ctor();
  }
  return sharedContext;
}

interface BellPartial {
  freq: number;
  delay: number;
  attack: number;
  decay: number;
  gain: number;
}

/**
 * 共享 Fluent 2 钢片琴/风铃物理建模音色配方：
 * 极短敲击瞬态 + 八度谐波 + 2.76× 钟琴泛音 + 轻微拍频空气尾音。
 * 桌面 Web Audio 与移动端离线 WAV 生成脚本使用同一套声学参数保持听感统一。
 */
const TASK_COMPLETE_PARTIALS: BellPartial[] = [
  // 轻柔上行前导音 B5 (987.77 Hz)
  { freq: 987.77, delay: 0, attack: 0.003, decay: 0.145, gain: 0.11 },
  { freq: 1975.53, delay: 0, attack: 0.002, decay: 0.065, gain: 0.032 },
  { freq: 2726.24, delay: 0, attack: 0.0015, decay: 0.024, gain: 0.018 },
  // 明亮收尾主音 E6 (1318.51 Hz) + 轻空气拍频 (1321.5 Hz)
  { freq: 1318.51, delay: 0.052, attack: 0.003, decay: 0.39, gain: 0.155 },
  { freq: 1321.5, delay: 0.052, attack: 0.005, decay: 0.34, gain: 0.025 },
  { freq: 2637.02, delay: 0.052, attack: 0.002, decay: 0.13, gain: 0.046 },
  { freq: 3639.09, delay: 0.052, attack: 0.0015, decay: 0.028, gain: 0.02 },
];

const STEP_COMPLETE_PARTIALS: BellPartial[] = [
  // 更轻、更短的单点清脆子步骤完成音
  { freq: 1318.51, delay: 0, attack: 0.0025, decay: 0.15, gain: 0.085 },
  { freq: 2637.02, delay: 0, attack: 0.0018, decay: 0.055, gain: 0.024 },
  { freq: 3639.09, delay: 0, attack: 0.0012, decay: 0.018, gain: 0.012 },
];

function scheduleBellPartials(partials: BellPartial[]): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {
        /* 浏览器自动播放策略限制时静默忽略 */
      });
    }

    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.95, now);
    master.connect(ctx.destination);

    for (const p of partials) {
      const startAt = now + p.delay;
      const peakAt = startAt + p.attack;
      const endAt = startAt + p.decay;

      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(p.freq, startAt);

      env.gain.setValueAtTime(0.0001, startAt);
      env.gain.linearRampToValueAtTime(p.gain, peakAt);
      env.gain.exponentialRampToValueAtTime(0.0001, endAt);

      osc.connect(env);
      env.connect(master);
      osc.start(startAt);
      osc.stop(endAt + 0.02);
    }
  } catch {
    /* 测试或无音频设备环境静默跳过 */
  }
}

/** 完成主任务时播放清脆柔和的 Fluent 2 钢片琴双音提示音（支持连点多音叠加） */
export function playCompletionChime(): void {
  scheduleBellPartials(TASK_COMPLETE_PARTIALS);
}

/** 完成子步骤时播放更轻短的单点提示音，与主任务完成形成层级区分 */
export function playStepCompletionChime(): void {
  scheduleBellPartials(STEP_COMPLETE_PARTIALS);
}
