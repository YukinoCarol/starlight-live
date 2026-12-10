// Web Audio API 实时偶像演出音乐合成器 + 本地音频/视频节拍同步引擎
// 100% 离线可用，带自动浏览器音频解锁、防卡死调度保护、独立 BGM/SE/SFX 总线与压缩限制器

function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16];
const MINOR_SCALE = [0, 2, 3, 5, 7, 8, 10, 12, 14, 15];

// 王道四和弦进行 (IV - V - iii - vi) 和 燃系小调进行 (i - VI - VII - V)
const CHORD_PROGS = {
  major: [
    [5, 9, 12],
    [7, 11, 14],
    [4, 7, 11],
    [9, 12, 16],
  ],
  minor: [
    [0, 3, 7],
    [8, 12, 15],
    [10, 14, 17],
    [7, 10, 14],
  ],
};

// 多套偶像旋律模版 (16 steps per bar, 4 bars = 64 steps)
const MELODY_PATTERNS = {
  'idol-pop': [
    7, -1, 9, 7, 4, -1, 7, -1, 9, 7, 5, 4, 2, -1, 4, 5,
    7, -1, 12, -1, 11, 9, 7, -1, 9, -1, 7, 5, 4, -1, -1, -1,
    12, 12, 11, 9, 7, -1, 9, 11, 12, -1, 14, 12, 11, -1, 9, -1,
    7, 9, 11, 12, 14, -1, 12, 11, 9, -1, 7, -1, 7, -1, -1, -1,
  ],
  'hyper-idol': [
    12, 11, 12, 9, 12, 11, 12, 7, 14, 12, 11, 9, 7, 9, 11, 12,
    14, -1, 14, 12, 11, 9, 7, 9, 11, -1, 9, 7, 5, 7, 9, -1,
    12, 12, 14, 14, 16, -1, 14, 12, 11, 11, 12, 11, 9, -1, 7, -1,
    9, 11, 12, 14, 16, 14, 12, 11, 12, -1, 12, -1, -1, -1, -1, -1,
  ],
  'cyber-edm': [
    0, -1, 7, -1, 10, 7, 3, -1, 0, -1, 7, 10, 12, -1, 10, 7,
    8, -1, 12, -1, 15, 12, 8, -1, 10, -1, 14, 10, 7, -1, 3, -1,
    12, 12, -1, 10, 12, 15, 14, 12, 10, -1, 7, 10, 12, -1, 7, -1,
    8, 10, 12, -1, 14, 12, 10, 7, 12, -1, -1, -1, 10, -1, 7, -1,
  ],
  'kawaii-pop': [
    12, -1, 9, 7, 9, -1, 12, -1, 14, 12, 9, 7, 5, -1, 7, -1,
    9, 9, 12, 9, 7, -1, 4, 7, 9, 12, 14, 12, 12, -1, -1, -1,
    16, -1, 14, 12, 14, -1, 12, 9, 12, 14, 12, 9, 7, -1, 9, 12,
    14, 12, 9, 7, 9, 12, 14, 16, 12, -1, 12, -1, -1, -1, -1, -1,
  ],
  'rock-idol': [
    0, 0, 7, 0, 10, 7, 5, 3, 0, 0, 12, 10, 7, 5, 3, 2,
    3, 3, 7, 10, 12, -1, 10, 7, 5, 7, 10, 7, 5, 3, 0, -1,
    12, 12, 15, 14, 12, 10, 7, 10, 12, 12, 14, 15, 17, -1, 15, 14,
    12, 10, 7, 10, 12, 14, 15, 14, 12, -1, 12, -1, -1, -1, -1, -1,
  ],
  emotional: [
    7, -1, -1, 9, 11, -1, 12, -1, 11, -1, 9, 7, 4, -1, -1, -1,
    5, -1, 7, 9, 7, -1, 4, -1, 2, -1, 4, 5, 4, -1, -1, -1,
    12, -1, 11, 9, 7, -1, 9, 11, 12, -1, 14, -1, 11, -1, 9, -1,
    7, -1, 9, 11, 12, -1, 11, 9, 7, -1, -1, -1, -1, -1, -1, -1,
  ],
};

export class AudioSynthEngine {
  constructor() {
    this.ctx = null;
    this.compressor = null;
    this.masterGain = null;
    this.bgmBus = null;
    this.seBus = null;
    this.sfxBus = null;
    this.analyser = null;
    this.freqData = null;
    this.muted = false;
    this.volume = 0.78;

    // 合成器状态
    this.isPlaying = false;
    this.isPreview = false;
    this.song = null;
    this.bpm = 180;
    this.startTime = 0;
    this.wallStartMs = 0;
    this.nextStepTime = 0;
    this.currentStep = 0;
    this.schedulerId = null;
    this.previewStopTimer = null;

    // 外部本地媒体（MP3/MP4）支持
    this.mediaElement = null;
    this.mediaSource = null;
    this.streamAudioSource = null;
    this.usingLocalMedia = false;

    this.noiseBuffer = null;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 4;
      this.compressor.attack.value = 0.005;
      this.compressor.release.value = 0.14;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.freqData = new Uint8Array(this.analyser.frequencyBinCount);

      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      this._resetBuses();

      const bufferSize = this.ctx.sampleRate * 2;
      this.noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  // 重建 BGM / SE 独立子总线（保证切歌、跳过 SE 时立刻干净静音无残留叠加！）
  _resetBuses() {
    if (!this.ctx || !this.compressor) return;
    const prevBgm = this.bgmBus;
    const prevSe = this.seBus;
    if (prevBgm) {
      try {
        prevBgm.gain.setValueAtTime(0, this.ctx.currentTime);
        prevBgm.disconnect();
      } catch {
        // ignore
      }
    }
    if (prevSe) {
      try {
        prevSe.gain.setValueAtTime(0, this.ctx.currentTime);
        prevSe.disconnect();
      } catch {
        // ignore
      }
    }

    this.bgmBus = this.ctx.createGain();
    this.bgmBus.gain.value = 1.0;
    this.bgmBus.connect(this.compressor);

    this.seBus = this.ctx.createGain();
    this.seBus.gain.value = 1.0;
    this.seBus.connect(this.compressor);

    if (!this.sfxBus) {
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 0.92;
      this.sfxBus.connect(this.compressor);
    }
  }

  // 在任意用户点击/触屏/按键手势时彻底解锁 AudioContext（兼容移动端 Safari / Chrome 自动播放限制）
  unlock() {
    this.ensureContext();
    if (!this.ctx) return false;
    try {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().then(() => {
          // 若当前正在播合成曲，立即把时间轴重新对齐到当前 ctx.currentTime 避免卡在 0:00！
          if (this.isPlaying && !this.usingLocalMedia && this.song) {
            const elapsedWall = Math.max(0, (performance.now() - this.wallStartMs) / 1000);
            this.startTime = this.ctx.currentTime - elapsedWall;
            this.nextStepTime = this.ctx.currentTime + 0.02;
          }
        }).catch(() => {});
      }
      // iOS Safari 必需：播放 1 帧无声缓冲激活硬件输出
      const buf = this.ctx.createBuffer(1, 1, 22050);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.ctx.destination);
      src.start(0);
    } catch {
      // ignore
    }
    return this.ctx.state === 'running';
  }

  getAudioState() {
    if (!this.ctx) return 'uninitialized';
    return this.ctx.state; // 'running' | 'suspended' | 'closed'
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.03);
    }
    if (this.mediaElement) {
      this.mediaElement.muted = muted;
    }
  }

  setVolume(vol) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03);
    }
  }

  // 播放登场 SE（交响/电音/摇滚前奏 + 观众欢呼声浪）
  playEntranceSE(style = 'royal', durationSec = 8) {
    this.stopAll();
    if (style === 'none' || durationSec <= 0) return;
    this.unlock();
    const now = this.ctx.currentTime + 0.02;
    const bus = this.seBus || this.compressor;

    this.playCrowdCheer(now, durationSec, 0.24, bus);

    const notes = style === 'rock' ? [48, 55, 60, 63] : style === 'cyber' ? [50, 57, 62, 65] : [48, 55, 60, 64, 67];
    notes.forEach((n, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();
      osc.type = style === 'cyber' ? 'sawtooth' : 'triangle';
      osc.frequency.value = midiToFreq(n);
      osc.detune.value = (i - 2) * 7;
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(320, now);
      filter.frequency.exponentialRampToValueAtTime(3400, now + durationSec * 0.85);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.085, now + 1.2);
      gain.gain.setValueAtTime(0.09, now + Math.max(1.3, durationSec - 0.9));
      gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(bus);
      osc.start(now);
      osc.stop(now + durationSec + 0.05);
    });

    const totalBeats = Math.floor(durationSec * 2.2);
    for (let b = 0; b < totalBeats; b++) {
      const t = now + b * (durationSec / totalBeats);
      const intensity = 0.38 + (b / totalBeats) * 0.62;
      this.triggerKick(t, intensity * 0.58, bus);
      if (b > totalBeats * 0.55) {
        this.triggerKick(t + (durationSec / totalBeats) * 0.5, intensity * 0.48, bus);
      }
    }
  }

  // 在大厅快速试听内置曲目（12 秒副歌高燃片段）
  previewSong(song) {
    if (!song) return;
    this.startSynthSong(song, true);
    this.previewStopTimer = window.setTimeout(() => {
      if (this.isPreview) this.stopAll();
    }, 12000);
  }

  // 开始播放内置合成歌曲
  startSynthSong(song, isPreview = false) {
    this.stopAll();
    this.unlock();
    this.usingLocalMedia = false;
    this.isPreview = isPreview;
    this.song = song;
    this.bpm = song.bpm || 180;
    this.isPlaying = true;
    this.wallStartMs = performance.now();
    this.startTime = this.ctx.currentTime + 0.04;
    this.nextStepTime = this.startTime;
    this.currentStep = 0;

    // 立即先调度前几拍，避免等第一个 25ms 周期
    this._schedule();
    this.schedulerId = window.setInterval(() => this._schedule(), 25);
  }

  // 绑定并播放本地导入或代理直连的 <audio> / <video> 元素
  startLocalMedia(mediaEl, bpm = 160) {
    this.stopAll();
    this.unlock();
    this.usingLocalMedia = true;
    this.isPreview = false;
    this.bpm = bpm;
    this.isPlaying = true;
    this.wallStartMs = performance.now();
    this.mediaElement = mediaEl;

    try {
      if (!mediaEl.__starlightConnected) {
        this.mediaSource = this.ctx.createMediaElementSource(mediaEl);
        this.mediaSource.connect(this.compressor);
        mediaEl.__starlightConnected = true;
      }
    } catch {
      // 若浏览器已连接则直接复用
    }

    try {
      if (mediaEl.readyState >= 1) {
        mediaEl.currentTime = 0;
      }
    } catch {
      // 网络流尚未加载元数据时跳过重置
    }
    mediaEl.muted = this.muted;
    const playPromise = mediaEl.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {});
    }
  }

  // 绑定标签页/屏幕捕获的实时 MediaStream 音频流用于驱动 3D 灯光与节拍脉冲
  startStreamAnalyser(stream, bpm = 165) {
    this.stopAll();
    this.unlock();
    this.usingLocalMedia = false;
    this.isPreview = false;
    this.bpm = bpm;
    this.isPlaying = true;
    this.wallStartMs = performance.now();
    this.startTime = this.ctx.currentTime;

    if (stream && stream.getAudioTracks && stream.getAudioTracks().length > 0) {
      try {
        const src = this.ctx.createMediaStreamSource(stream);
        src.connect(this.analyser);
        this.streamAudioSource = src;
      } catch {
        // ignore
      }
    }
  }

  // 静音节拍时钟驱动（用于 B站官方MV / 网易云原唱外链 / 手机后台听歌：关闭合成旋律，保留全套 3D 灯光律动 + 节拍判定 + 打Call/马赛/CO2音效！）
  startSilentBeatClock(bpm = 180) {
    this.stopAll();
    this.unlock();
    this.usingLocalMedia = false;
    this.isPreview = false;
    this.bpm = bpm || 180;
    this.isPlaying = true;
    this.wallStartMs = performance.now();
    this.startTime = this.ctx ? this.ctx.currentTime : 0;
  }

  stopAll() {
    this.isPlaying = false;
    this.isPreview = false;
    if (this.schedulerId) {
      clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
    if (this.previewStopTimer) {
      clearTimeout(this.previewStopTimer);
      this.previewStopTimer = null;
    }
    if (this.streamAudioSource) {
      try {
        this.streamAudioSource.disconnect();
      } catch {
        // ignore
      }
      this.streamAudioSource = null;
    }
    if (this.mediaElement) {
      try {
        this.mediaElement.pause();
      } catch {
        // ignore
      }
    }
    this._resetBuses();
  }

  // 获取当前已播放秒数（音频上下文暂停时自动用 wall-clock 兜底，永不卡死在 0:00！）
  getElapsedSeconds() {
    if (!this.isPlaying) return 0;
    if (this.usingLocalMedia && this.mediaElement) {
      return this.mediaElement.currentTime || 0;
    }
    if (this.ctx && this.ctx.state === 'running') {
      return Math.max(0, this.ctx.currentTime - this.startTime);
    }
    return Math.max(0, (performance.now() - this.wallStartMs) / 1000);
  }

  // 获取当前音频能量 (0 ~ 1) 用于驱动 3D 舞台灯光和脉冲
  getEnergy() {
    if (!this.analyser || !this.freqData) return 0.28;
    this.analyser.getByteFrequencyData(this.freqData);
    let sum = 0;
    const bins = Math.min(24, this.freqData.length);
    for (let i = 0; i < bins; i++) sum += this.freqData[i];
    const measured = Math.min(1, sum / (bins * 190));
    if (measured > 0.04) return measured;
    // 若浏览器仍处于静音/挂起状态，提供节拍律动兜底避免灯光死黑
    const phase = this.getBeatInfo().phase;
    return 0.2 + (1 - phase) * 0.35;
  }

  // 计算当前拍子信息（用于节奏判定：PERFECT / GREAT / GOOD）
  getBeatInfo() {
    const elapsed = this.getElapsedSeconds();
    const beatDur = 60 / Math.max(60, this.bpm);
    const exactBeat = elapsed / beatDur;
    const beatInBar = Math.floor(exactBeat) % 4;
    const phase = exactBeat - Math.floor(exactBeat);
    const dist = Math.min(phase, 1 - phase);
    return { elapsed, exactBeat, beatInBar, phase, dist, beatDur };
  }

  judgeTiming() {
    const { dist } = this.getBeatInfo();
    if (dist <= 0.16) return { grade: 'PERFECT', mult: 1.5, color: '#facc15' };
    if (dist <= 0.29) return { grade: 'GREAT', mult: 1.15, color: '#38bdf8' };
    return { grade: 'GOOD', mult: 0.85, color: '#a855f7' };
  }

  // 触发互动音效
  playSfx(type) {
    this.ensureContext();
    const now = this.ctx.currentTime;
    const bus = this.sfxBus || this.compressor;

    if (type === 'call') {
      this.triggerClap(now, 0.24, bus);
      this._beep(now, 660, 880, 0.09, 'triangle', 0.12, bus);
    } else if (type === 'jump') {
      this._beep(now, 210, 520, 0.12, 'sine', 0.15, bus);
    } else if (type === 'rapid_hop') {
      // V 键高频小跳マサイ：轻脆短促的弹簧点跳音
      this._beep(now, 290, 470, 0.065, 'triangle', 0.095, bus);
    } else if (type === 'uo') {
      // 折大闪“咔嚓”爆发声
      this.triggerClap(now, 0.36, bus);
      this._beep(now, 920, 1840, 0.22, 'sawtooth', 0.12, bus);
    } else if (type === 'kobushi_slam') {
      // 落ちサビ拳付：沉重低频重锤砸手冲击！
      this.triggerKick(now, 0.72, bus);
      this._beep(now, 165, 52, 0.18, 'triangle', 0.24, bus);
      this.triggerSnare(now + 0.015, 0.18, bus);
    } else if (type === 'shove') {
      // 开肘推开：沉闷有力的双肘破风 + 人群挤开闷响！
      this.triggerKick(now, 0.45, bus);
      this.triggerSnare(now, 0.32, bus);
      this._beep(now, 280, 110, 0.13, 'sawtooth', 0.14, bus);
    } else if (type === 'res') {
      [72, 76, 79, 84].forEach((m, idx) => {
        this._beep(now + idx * 0.055, midiToFreq(m), midiToFreq(m), 0.35, 'triangle', 0.15, bus);
      });
      this.playCrowdCheer(now, 1.8, 0.18, bus);
    } else if (type === 'shutter') {
      this.triggerHiHat(now, 0.38, 0.04, bus);
      this.triggerHiHat(now + 0.06, 0.30, 0.05, bus);
    } else if (type === 'confetti') {
      this.triggerKick(now, 0.65, bus);
      this.playCrowdCheer(now + 0.04, 2.2, 0.25, bus);
    } else if (type === 'qte') {
      [76, 81, 88].forEach((m, idx) => {
        this._beep(now + idx * 0.04, midiToFreq(m), midiToFreq(m), 0.22, 'sine', 0.16, bus);
      });
    } else if (type === 'rattle') {
      [0, 0.05, 0.10].forEach((off) => {
        this._beep(now + off, 420, 260, 0.045, 'square', 0.09, bus);
        this.triggerHiHat(now + off, 0.18, 0.03, bus);
      });
    } else if (type === 'kick') {
      this.triggerKick(now, 0.45, bus);
      this._beep(now, 310, 140, 0.11, 'sawtooth', 0.12, bus);
    } else if (type === 'handstand') {
      // 精准触发杆上倒立平衡：帅气高燃和弦 + 观众惊呼！
      [64, 68, 71, 76, 83].forEach((m, idx) => {
        this._beep(now + idx * 0.045, midiToFreq(m), midiToFreq(m), 0.34, 'triangle', 0.16, bus);
      });
      this.playCrowdCheer(now + 0.06, 2.2, 0.25, bus);
    } else if (type === 'flip') {
      this._beep(now, 520, 120, 0.28, 'sawtooth', 0.16, bus);
      this.triggerKick(now + 0.18, 0.55, bus);
      this.playCrowdCheer(now + 0.15, 1.8, 0.22, bus);
    } else if (type === 'punch') {
      // 重拳爆发：极重低频肉体轰鸣 + 锐利空气鞭打 + 清脆打击裂声！
      this.triggerKick(now, 0.78, bus);
      this._beep(now, 195, 42, 0.14, 'sawtooth', 0.24, bus);
      this.triggerSnare(now + 0.015, 0.42, bus);
      this.triggerHiHat(now, 0.36, 0.08, bus);
    } else if (type === 'floor_slam') {
      // 砸地重拳：裂地亚低音轰震 + 地板巨响！
      this.triggerKick(now, 0.92, bus);
      this._beep(now, 140, 28, 0.24, 'sawtooth', 0.28, bus);
      this.triggerSnare(now + 0.01, 0.48, bus);
    } else if (type === 'kick_whoosh') {
      // 360° 旋风高鞭腿：高速破风尖啸 + 滞空抽击爆响！
      this.triggerHiHat(now, 0.56, 0.16, bus);
      this._beep(now, 680, 110, 0.16, 'sawtooth', 0.20, bus);
      this.triggerKick(now + 0.06, 0.72, bus);
      this.triggerSnare(now + 0.07, 0.36, bus);
    } else if (type === 'elbow_clash') {
      // 最前管理 / 壁子 / 猴子互相肘击肉搏碰撞声！
      this.triggerKick(now, 0.65, bus);
      this._beep(now, 260, 75, 0.12, 'square', 0.18, bus);
      this.triggerSnare(now + 0.02, 0.35, bus);
    } else if (type === 'whistle_eject') {
      // 黑衣安保刺耳警戒哨声（ピーッ！ピーッ！）+ 抓捕扣押音效！
      [0, 0.24].forEach((off) => {
        this._beep(now + off, 2680, 2840, 0.18, 'sine', 0.22, bus);
        this._beep(now + off, 2715, 2810, 0.18, 'triangle', 0.16, bus);
      });
      this.triggerKick(now + 0.08, 0.52, bus);
    } else if (type === 'co2') {
      // 舞台前沿高压 CO2 气柱喷射音效（白噪声带通下扫嘶吼！）
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.Q.value = 1.2;
        filter.frequency.setValueAtTime(3800, now);
        filter.frequency.exponentialRampToValueAtTime(950, now + 1.15);
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.01, now);
        gain.gain.linearRampToValueAtTime(0.46, now + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.25);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(bus);
        src.start(now);
        src.stop(now + 1.28);
      }
      this.triggerKick(now, 0.55, bus);
    } else if (type === 'wod_horn') {
      // 死墙 Wall of Death 开阵低沉铜管轰鸣 + 暴冲鼓点！
      this._beep(now, 92, 68, 0.85, 'sawtooth', 0.24, bus);
      this._beep(now, 138, 104, 0.85, 'sawtooth', 0.16, bus);
      this.triggerKick(now, 0.85, bus);
      this.playCrowdCheer(now + 0.08, 2.6, 0.34, bus);
    } else if (type === 'aiaiai') {
      // 中心アイアイアイ 齐声欢呼节拍律动！
      [0, 0.26, 0.52, 0.78].forEach((off, idx) => {
        this.triggerClap(now + off, 0.28, bus);
        this._beep(now + off, midiToFreq(idx % 2 === 0 ? 69 : 74), midiToFreq(idx % 2 === 0 ? 74 : 76), 0.14, 'triangle', 0.15, bus);
      });
      this.playCrowdCheer(now, 2.2, 0.30, bus);
    } else if (type === 'encore_chant') {
      // 名古屋式アイアイアイ第③段：全员围拢齐喊「アンコール！アンコール！」重拍欢呼！
      [0, 0.34, 0.68, 1.02].forEach((off) => {
        this.triggerKick(now + off, 0.52, bus);
        this.triggerClap(now + off, 0.36, bus);
        this._beep(now + off, 392, 523, 0.14, 'triangle', 0.14, bus);
      });
      this.playCrowdCheer(now, 2.5, 0.34, bus);
    } else if (type === 'whistle_soft') {
      // 黑衣安保抓捕违规 NPC 时的清脆短哨！
      this._beep(now, 2650, 2780, 0.12, 'sine', 0.13, bus);
    } else if (type === 'highfive') {
      // 清脆击掌双拍！
      this.triggerClap(now, 0.42, bus);
      this.triggerClap(now + 0.09, 0.36, bus);
    } else if (type === 'pit_roar') {
      this.triggerKick(now, 0.76, bus);
      this.triggerKick(now + 0.20, 0.68, bus);
      this.playCrowdCheer(now, 2.6, 0.34, bus);
    }
  }

  _schedule() {
    if (!this.isPlaying || !this.ctx || !this.song) return;
    if (this.ctx.state !== 'running') return;

    const secondsPer16th = 60 / this.bpm / 4;
    const lookahead = 0.14;

    // 防切标签页休眠后积压爆音：若 nextStepTime 落后超过 0.25s，直接对齐到当前时间！
    if (this.nextStepTime < this.ctx.currentTime - 0.25) {
      const missedSteps = Math.floor((this.ctx.currentTime - this.nextStepTime) / secondsPer16th);
      this.currentStep += Math.max(1, missedSteps);
      this.nextStepTime = this.ctx.currentTime + 0.02;
    }

    let safety = 0;
    while (this.nextStepTime < this.ctx.currentTime + lookahead && safety < 16) {
      this._playStep(this.currentStep, this.nextStepTime);
      this.nextStepTime += secondsPer16th;
      this.currentStep++;
      safety++;
    }
  }

  _playStep(step, time) {
    const song = this.song;
    const bus = this.bgmBus || this.compressor;
    const elapsed = Math.max(0, time - this.startTime);
    const ratio = this.isPreview ? 0.5 : elapsed / Math.max(1, song.duration);
    const isOchisabi = !this.isPreview && ratio >= 0.64 && ratio < 0.76;
    const isChorus = this.isPreview || (ratio >= 0.42 && ratio < 0.64) || (ratio >= 0.76 && ratio < 0.94);

    const stepInBar = step % 16;
    const barIndex = Math.floor(step / 16) % 4;
    const scale = song.scale === 'minor' ? MINOR_SCALE : MAJOR_SCALE;
    const chords = CHORD_PROGS[song.scale === 'minor' ? 'minor' : 'major'];
    const chord = chords[barIndex];
    const root = song.keyRoot || 60;

    // 1. 鼓组
    if (!isOchisabi) {
      if (stepInBar % 4 === 0) {
        this.triggerKick(time, isChorus ? 0.64 : 0.50, bus);
      }
      if (stepInBar === 4 || stepInBar === 12) {
        this.triggerSnare(time, isChorus ? 0.34 : 0.24, bus);
        if (isChorus) this.triggerClap(time, 0.16, bus);
      }
      if (stepInBar % 2 === 1) {
        this.triggerHiHat(time, isChorus ? 0.13 : 0.085, stepInBar % 4 === 3 ? 0.08 : 0.04, bus);
      }
      // 每 4 小节第 1 拍打一记亮丽吊镲 Crash！
      if (barIndex === 0 && stepInBar === 0 && isChorus) {
        this.triggerHiHat(time, 0.22, 0.38, bus);
      }
    } else {
      // 落ちサビ 降奏段：沉稳低频半拍心跳底鼓（完美契合低频慢速拳付マサイ！）
      if (stepInBar === 0 || stepInBar === 8) {
        this.triggerKick(time, 0.42, bus);
      }
    }

    // 2. 八分跃动贝斯 (Synth Bass)
    if (stepInBar % 2 === 0 && !isOchisabi) {
      const bassNote = root - 24 + chord[0] + (stepInBar % 4 === 2 ? 12 : 0);
      this._playBass(time, midiToFreq(bassNote), (60 / this.bpm) * 0.44, isChorus ? 0.24 : 0.17, bus);
    } else if (isOchisabi && (stepInBar === 0 || stepInBar === 8)) {
      const bassNote = root - 24 + chord[0];
      this._playBass(time, midiToFreq(bassNote), (60 / this.bpm) * 1.4, 0.15, bus);
    }

    // 3. 和弦钢琴/合成弦乐垫音 + 副歌闪耀琶音
    if (stepInBar === 0 || (isOchisabi && stepInBar === 8)) {
      chord.forEach((interval) => {
        const freq = midiToFreq(root - 12 + interval);
        this._playPadNote(time, freq, (60 / this.bpm) * (isOchisabi ? 2.2 : 3.4), isOchisabi ? 0.095 : 0.06, bus);
      });
    } else if (isChorus && stepInBar % 2 === 0) {
      const arpNote = chord[(stepInBar / 2) % chord.length];
      this._beep(time, midiToFreq(root + 12 + arpNote), midiToFreq(root + 12 + arpNote), 0.09, 'triangle', 0.065, bus);
    }

    // 4. 双层失谐偶像主旋律 Lead（更有 Livehouse 电子人声合成穿透感！）
    const pattern = MELODY_PATTERNS[song.style] || MELODY_PATTERNS['idol-pop'];
    const melDeg = pattern[step % pattern.length];
    if (melDeg >= 0) {
      const octaveShift = Math.floor(melDeg / 7) * 12;
      const semi = scale[melDeg % 7] + octaveShift;
      const melFreq = midiToFreq(root + 12 + semi);
      const dur = (60 / this.bpm) * (isOchisabi ? 0.62 : 0.36);
      this._playLead(time, melFreq, dur, isOchisabi ? 0.16 : isChorus ? 0.21 : 0.15, song.style, bus);
    }
  }

  triggerKick(time, gainVal = 0.55, dest = this.bgmBus) {
    if (!this.ctx || !dest) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.frequency.setValueAtTime(150, time);
    osc.frequency.exponentialRampToValueAtTime(38, time + 0.11);
    gain.gain.setValueAtTime(gainVal, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.16);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(time);
    osc.stop(time + 0.17);
  }

  triggerSnare(time, gainVal = 0.28, dest = this.bgmBus) {
    if (!this.ctx || !this.noiseBuffer || !dest) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1850;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainVal, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.13);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(time);
    src.stop(time + 0.14);
  }

  triggerClap(time, gainVal = 0.22, dest = this.sfxBus) {
    if (!this.ctx || !this.noiseBuffer || !dest) return;
    [0, 0.014, 0.028].forEach((offset) => {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1350;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(gainVal, time + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, time + offset + 0.07);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      src.start(time + offset);
      src.stop(time + offset + 0.08);
    });
  }

  triggerHiHat(time, gainVal = 0.09, dur = 0.04, dest = this.bgmBus) {
    if (!this.ctx || !this.noiseBuffer || !dest) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 6500;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainVal, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(time);
    src.stop(time + dur + 0.01);
  }

  playCrowdCheer(time, duration = 2.0, gainVal = 0.2, dest = this.seBus) {
    if (!this.ctx || !this.noiseBuffer || !dest) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(750, time);
    filter.frequency.linearRampToValueAtTime(1450, time + duration * 0.5);
    filter.frequency.linearRampToValueAtTime(900, time + duration);
    filter.Q.value = 1.4;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(gainVal, time + 0.35);
    gain.gain.setValueAtTime(gainVal * 0.85, time + duration * 0.75);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(time);
    src.stop(time + duration + 0.05);
  }

  _playBass(time, freq, dur, gainVal, dest = this.bgmBus) {
    if (!this.ctx || !dest) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(780, time);
    filter.frequency.exponentialRampToValueAtTime(190, time + dur);
    gain.gain.setValueAtTime(gainVal, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  _playPadNote(time, freq, dur, gainVal, dest = this.bgmBus) {
    if (!this.ctx || !dest) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(gainVal, time + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  _playLead(time, freq, dur, gainVal, style, dest = this.bgmBus) {
    if (!this.ctx || !dest) return;
    // 双振荡器微失谐（Supersaw/Super-square），音色厚实明亮不干瘪
    [-6, 6].forEach((det) => {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = style === 'rock-idol' || style === 'cyber-edm' ? 'sawtooth' : 'square';
      osc.frequency.setValueAtTime(freq, time);
      osc.detune.setValueAtTime(det, time);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(style === 'emotional' ? 2100 : 3200, time);
      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(gainVal * 0.62, time + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      osc.start(time);
      osc.stop(time + dur + 0.02);
    });
  }

  _beep(time, f1, f2, dur, type, gainVal, dest = this.sfxBus) {
    if (!this.ctx || !dest) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f1, time);
    if (f1 !== f2) osc.frequency.exponentialRampToValueAtTime(f2, time + dur);
    gain.gain.setValueAtTime(gainVal, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }
}

export const audioEngine = new AudioSynthEngine();
