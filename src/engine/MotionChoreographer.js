// 丝滑弹簧阻尼第一人称 + 第三人称全身动作编排引擎
// 修复最前握栏阻挡动作的根因，并为 振りコピ 与全部 6 大真实宅艺大招（ロマンス / OAD / サンダースネイク / ロザリオ / アマテラス / ムラマサ）
// 以及 UO 折大闪、落ちサビ・拳振り下ろし（片手握栏砸拳）、开肘推开，设计截然不同、分阶段、全身联动的真实编舞！

function damp(current, target, lambda, dt) {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

// 急推缓回的真实打拍曲线（有清脆的“顿点爆发感”）
function sharpBeatPulse(beatPhase) {
  if (beatPhase < 0.22) {
    const t = beatPhase / 0.22;
    return Math.sin(t * Math.PI * 0.5);
  }
  const t = (beatPhase - 0.22) / 0.78;
  return Math.cos(t * Math.PI * 0.5) * 0.92;
}

export class MotionChoreographer {
  constructor() {
    // 第一人称双臂平滑状态
    this.l = { x: -0.30, y: -0.34, z: -0.40, rx: 0.1, ry: 0, rz: 0.08, wrx: 0, wrz: 0 };
    this.r = { x: 0.30, y: -0.34, z: -0.40, rx: 0.1, ry: 0, rz: -0.08, wrx: 0, wrz: 0 };
    this.cam = { x: 0, y: 0, pitch: 0, roll: 0 };

    // 第三人称全身关节平滑状态（含头部微倾，让振りコピ与宅艺充满生命力！）
    this.av = {
      torsoX: 0, torsoY: 0, torsoZ: 0,
      headX: 0, headY: 0, headZ: 0,
      lShX: 0.35, lShY: 0, lShZ: -0.1, lElX: 0.2,
      rShX: 0.35, rShY: 0, rShZ: 0.1, rElX: 0.2,
      lHipX: 0, lHipZ: 0, lKneeX: 0,
      rHipX: 0, rHipZ: 0, rKneeX: 0,
      bodyDrop: 0,
    };

    this.kobushiCycleIdx = -1;
    this.onKobushiSlam = null;
  }

  update({ dt, elapsed, exactBeat, beatPhase, act, actTimer = 0, actDuration = 1, isRailGrip, penlightOn = true, dualPenlight, nagoyaPhase = null, shakeScale, fpRig, avatar }) {
    const snap = sharpBeatPulse(beatPhase);
    const slowWave = Math.sin(exactBeat * Math.PI * 0.5);
    const beatSin = Math.sin(exactBeat * Math.PI);
    const beatCos = Math.cos(exactBeat * Math.PI);

    // 第一人称默认待机（空手模式自然放低双臂不挡视野；持棒模式自然跟拍轻挥！）
    const tl = penlightOn
      ? { x: -0.30, y: -0.30, z: -0.40, rx: 0.12 + snap * 0.32, ry: 0, rz: 0.08, wrx: -snap * 0.42, wrz: 0 }
      : { x: -0.34, y: -0.50, z: -0.34, rx: -0.22 + snap * 0.10, ry: 0.05, rz: 0.08, wrx: 0.08, wrz: 0 };
    const tr = penlightOn
      ? {
          x: 0.30,
          y: dualPenlight ? -0.30 : -0.52,
          z: -0.40,
          rx: dualPenlight ? 0.12 + snap * 0.32 : -0.2,
          ry: 0,
          rz: -0.08,
          wrx: dualPenlight ? -snap * 0.42 : 0,
          wrz: 0,
        }
      : { x: 0.34, y: -0.50, z: -0.34, rx: -0.22 + snap * 0.10, ry: -0.05, rz: -0.08, wrx: 0.08, wrz: 0 };
    const tcam = { x: 0, y: snap * 0.024, pitch: snap * 0.012, roll: 0 };

    // 第三人称默认全身待机目标（支持完全空手自然放松垂臂，不必一直举着荧光棒！）
    const tav = {
      torsoX: -0.04 - snap * 0.04,
      torsoY: 0,
      torsoZ: 0,
      headX: 0.08,
      headY: 0,
      headZ: 0,
      lShX: penlightOn ? 1.55 + snap * 0.65 : 0.24 + snap * 0.18,
      lShY: 0,
      lShZ: -0.10,
      lElX: penlightOn ? 0.30 + snap * 0.35 : 0.34 + snap * 0.18,
      rShX: penlightOn && dualPenlight ? 1.55 + snap * 0.65 : 0.24 + snap * 0.18,
      rShY: 0,
      rShZ: 0.10,
      rElX: penlightOn && dualPenlight ? 0.30 + snap * 0.35 : 0.34 + snap * 0.18,
      lHipX: 0,
      lHipZ: 0,
      lKneeX: 0,
      rHipX: 0,
      rHipZ: 0,
      rKneeX: 0,
      bodyDrop: 0,
    };

    let trailActive = false;
    let trailIntensity = 0.65;
    let useOpenPalm = false;
    let useBothPoint = false;
    let extraJumpY = 0;
    let controlsLegs = false;
    let dampSpeed = 16;
    let avDampSpeed = 18;

    // 关键修复：仅在待机 (act === 'idle') 时应用最前握栏姿！触发任何振りコピ/ヲタ芸/应援动作时绝不被栏杆覆盖！
    if (act === 'idle' && isRailGrip) {
      Object.assign(tl, { x: -0.25, y: -0.25, z: -0.50, rx: -0.24, ry: 0.05, rz: 0.08, wrx: 0.25, wrz: 0 });
      Object.assign(tr, { x: 0.25, y: -0.25, z: -0.50, rx: -0.24, ry: -0.05, rz: -0.08, wrx: 0.25, wrz: 0 });
      Object.assign(tcam, { x: 0, y: snap * 0.032, pitch: snap * 0.018, roll: 0 });
      Object.assign(tav, {
        torsoX: -0.14,
        lShX: 1.18, lShZ: -0.05, lElX: 0.18,
        rShX: 1.18, rShZ: 0.05, rElX: 0.18,
      });
    } else if (act === 'ochi_kobushi') {
      // ==================== 【落ちサビ・拳振り下ろし（左手握栏 + 右手低频慢跳砸拳）】 ====================
      controlsLegs = true;
      const cyclePos = exactBeat * 0.42;
      const p = ((cyclePos % 1) + 1) % 1;
      const cycleNum = Math.floor(cyclePos);

      const setLeftRailHold = (jumpLift, squatDepth) => {
        Object.assign(tl, {
          x: -0.27,
          y: -0.34 - jumpLift * 0.22 + squatDepth * 0.14,
          z: -0.52,
          rx: -0.26 - jumpLift * 0.25,
          ry: 0.08,
          rz: 0.08,
          wrx: 0.26,
          wrz: 0,
        });
      };

      if (p < 0.26) {
        const t = Math.sin((p / 0.26) * Math.PI * 0.5);
        setLeftRailHold(0, t);
        Object.assign(tr, { x: 0.25, y: -0.06 + t * 0.28, z: -0.32, rx: 0.72 + t * 0.75, ry: -0.20, rz: -0.22, wrx: 0.18, wrz: 0 });
        Object.assign(tcam, { x: 0, y: -0.22 * t, pitch: 0.08 * t, roll: 0.035 * t });
        Object.assign(tav, {
          torsoX: -0.18 * t, torsoY: -0.24 * t, torsoZ: 0.06 * t,
          lShX: 1.24 + t * 0.22, lShZ: -0.06, lElX: 0.32 + t * 0.35,
          rShX: 2.25 + t * 0.85, rShZ: 0.26, rElX: 1.02,
          lHipX: 0.86 * t, lKneeX: -1.46 * t,
          rHipX: 0.86 * t, rKneeX: -1.46 * t,
          bodyDrop: -0.22 * t,
        });
        dampSpeed = 15;
        avDampSpeed = 15;
      } else if (p < 0.58) {
        const t = (p - 0.26) / 0.32;
        const arc = Math.sin(t * Math.PI * 0.82);
        extraJumpY = arc * 0.72;
        setLeftRailHold(arc, 0);
        Object.assign(tr, { x: 0.19, y: 0.24 + arc * 0.14, z: -0.36, rx: 1.58, ry: -0.14, rz: -0.14, wrx: 0.22, wrz: 0 });
        Object.assign(tcam, { x: 0, y: 0.08 * arc, pitch: 0.11 * arc, roll: -0.025 });
        Object.assign(tav, {
          torsoX: 0.08 * arc, torsoY: -0.26 * arc, torsoZ: 0.06,
          lShX: 1.12 - arc * 0.42, lShZ: -0.08, lElX: 0.16,
          rShX: 3.08, rShZ: 0.18, rElX: 0.35,
          lHipX: 0.42 * arc, lKneeX: -0.88 * arc,
          rHipX: 0.38 * arc, rKneeX: -0.82 * arc,
          bodyDrop: 0,
        });
        dampSpeed = 18;
        avDampSpeed = 18;
      } else if (p < 0.80) {
        const t = (p - 0.58) / 0.22;
        const slam = Math.sin(Math.min(1, t * 1.48) * Math.PI * 0.5);
        extraJumpY = Math.max(0, (1 - t * 1.38) * 0.40);
        if (cycleNum !== this.kobushiCycleIdx) {
          this.kobushiCycleIdx = cycleNum;
          this.onKobushiSlam?.();
        }
        setLeftRailHold(extraJumpY * 0.5, slam * 0.6);
        Object.assign(tr, { x: 0.10, y: -0.22 - slam * 0.20, z: -0.68 - slam * 0.16, rx: -0.46 - slam * 0.62, ry: -0.28, rz: 0.32, wrx: -0.72 * slam, wrz: 0 });
        Object.assign(tcam, { x: 0, y: -0.15 * slam, pitch: -0.12 * slam, roll: 0.055 * slam });
        Object.assign(tav, {
          torsoX: -0.44 * slam, torsoY: 0.34 * slam, torsoZ: -0.09 * slam,
          lShX: 1.18, lShZ: -0.06, lElX: 0.28 + slam * 0.25,
          rShX: 1.48 - slam * 0.72, rShZ: 0.12, rElX: 0.12,
          lHipX: 0.52 * slam, lKneeX: -0.92 * slam,
          rHipX: 0.52 * slam, rKneeX: -0.92 * slam,
          bodyDrop: -0.14 * slam,
        });
        dampSpeed = 30;
        avDampSpeed = 28;
      } else {
        const t = (p - 0.80) / 0.20;
        const hold = 1 - t;
        setLeftRailHold(0, hold * 0.45);
        Object.assign(tr, { x: 0.16, y: -0.32, z: -0.58, rx: -0.58 * hold, ry: -0.16, rz: 0.16, wrx: -0.36 * hold, wrz: 0 });
        Object.assign(tcam, { x: 0, y: -0.11 * hold, pitch: -0.05 * hold, roll: 0 });
        Object.assign(tav, {
          torsoX: -0.30 * hold, torsoY: 0.16 * hold, torsoZ: 0,
          lShX: 1.18, lShZ: -0.06, lElX: 0.26,
          rShX: 0.92 + t * 0.65, rShZ: 0.18, rElX: 0.42,
          lHipX: 0.42 * hold, lKneeX: -0.76 * hold,
          rHipX: 0.42 * hold, rKneeX: -0.76 * hold,
          bodyDrop: -0.10 * hold,
        });
        dampSpeed = 16;
        avDampSpeed = 16;
      }
    } else if (act === 'elbow_push') {
      // ==================== 【开肘推开 / 肘押し】 ====================
      controlsLegs = true;
      const p = clamp(actTimer / Math.max(0.2, actDuration), 0, 1);
      if (p < 0.24) {
        const t = p / 0.24;
        Object.assign(tl, { x: -0.14, y: -0.22, z: -0.44, rx: 0.22, ry: 0.65 * t, rz: -1.15 * t, wrx: 0.2, wrz: 0 });
        Object.assign(tr, { x: 0.14, y: -0.22, z: -0.44, rx: 0.22, ry: -0.65 * t, rz: 1.15 * t, wrx: 0.2, wrz: 0 });
        Object.assign(tcam, { x: 0, y: -0.08 * t, pitch: -0.04 * t, roll: 0 });
        Object.assign(tav, {
          torsoX: -0.18 * t,
          lShX: 1.15, lShZ: -0.55 * t, lElX: 1.45 * t,
          rShX: 1.15, rShZ: 0.55 * t, rElX: 1.45 * t,
          lHipX: 0.35 * t, lKneeX: -0.55 * t,
          rHipX: 0.35 * t, rKneeX: -0.55 * t,
          bodyDrop: -0.08 * t,
        });
        dampSpeed = 30;
        avDampSpeed = 28;
      } else {
        const t = (p - 0.24) / 0.76;
        const flare = Math.sin(Math.min(1, t * 1.4) * Math.PI);
        Object.assign(tl, { x: -0.22 - flare * 0.38, y: -0.18 + flare * 0.05, z: -0.52 - flare * 0.14, rx: 0.18, ry: 0.35 - flare * 0.85, rz: -1.35 * flare, wrx: 0.1, wrz: 0 });
        Object.assign(tr, { x: 0.22 + flare * 0.38, y: -0.18 + flare * 0.05, z: -0.52 - flare * 0.14, rx: 0.18, ry: -0.35 + flare * 0.85, rz: 1.35 * flare, wrx: 0.1, wrz: 0 });
        Object.assign(tcam, { x: 0, y: -0.06 * flare, pitch: -0.07 * flare, roll: Math.sin(t * Math.PI * 2) * 0.07 });
        Object.assign(tav, {
          torsoX: -0.32 * flare, torsoY: Math.sin(t * Math.PI * 2) * 0.22,
          lShX: 1.45 * flare + 0.3, lShY: -0.45 * flare, lShZ: -1.38 * flare, lElX: 1.55 * flare,
          rShX: 1.45 * flare + 0.3, rShY: 0.45 * flare, rShZ: 1.38 * flare, rElX: 1.55 * flare,
          lHipX: 0.45 * flare, lKneeX: -0.65 * flare,
          rHipX: -0.25 * flare, rKneeX: -0.35 * flare,
          bodyDrop: -0.10 * flare,
        });
        dampSpeed = 32;
        avDampSpeed = 30;
      }
    } else if (act === 'open_circle') {
      // ==================== 【🌀 开圈推人清场动作（双手胸前合拢 → 大幅度向两侧外推清出大圈！）】 ====================
      useOpenPalm = true;
      controlsLegs = true;
      const p = Math.min(1, actTimer / 2.2);
      const wave = (p * 2) % 1; // 连续两次大开大合向外推开人群！
      const pushOut = wave < 0.35 ? wave / 0.35 : 1 - Math.max(0, (wave - 0.65) / 0.35);
      const easeOut = 1 - Math.pow(1 - Math.max(0, Math.min(1, pushOut)), 2.2);
      const stepBounce = Math.sin(wave * Math.PI);
      Object.assign(tl, {
        x: -0.14 - easeOut * 0.42,
        y: -0.10 + easeOut * 0.14,
        z: -0.48 - easeOut * 0.16,
        rx: 0.25 + easeOut * 0.22,
        ry: 0.45 - easeOut * 1.15,
        rz: 0.25 + easeOut * 0.95,
        wrx: 0.22,
        wrz: 0,
      });
      Object.assign(tr, {
        x: 0.14 + easeOut * 0.42,
        y: -0.10 + easeOut * 0.14,
        z: -0.48 - easeOut * 0.16,
        rx: 0.25 + easeOut * 0.22,
        ry: -0.45 + easeOut * 1.15,
        rz: -0.25 - easeOut * 0.95,
        wrx: 0.22,
        wrz: 0,
      });
      Object.assign(tcam, { x: 0, y: stepBounce * 0.05, pitch: -0.04, roll: 0 });
      Object.assign(tav, {
        torsoX: -0.16 * easeOut,
        torsoY: Math.sin(p * Math.PI * 2) * 0.35,
        torsoZ: 0,
        headX: 0.06,
        headY: Math.sin(p * Math.PI * 2) * 0.25,
        lShX: 1.55 + easeOut * 0.35,
        lShY: 0.45 - easeOut * 0.95,
        lShZ: -0.25 - easeOut * 1.15,
        lElX: 1.15 * (1 - easeOut) + 0.12,
        rShX: 1.55 + easeOut * 0.35,
        rShY: -0.45 + easeOut * 0.95,
        rShZ: 0.25 + easeOut * 1.15,
        rElX: 1.15 * (1 - easeOut) + 0.12,
        lHipX: 0.32 * stepBounce,
        lHipZ: -0.16 * easeOut,
        lKneeX: -0.52 * stepBounce,
        rHipX: 0.32 * stepBounce,
        rHipZ: 0.16 * easeOut,
        rKneeX: -0.52 * stepBounce,
        bodyDrop: -0.07 * stepBounce,
      });
      dampSpeed = 24;
      avDampSpeed = 22;
    } else if (act === 'furicopy') {
      // ==================== 【振りコピ · 真实 4 段 8 拍王道偶像编舞翻跳！】 ====================
      // Phase 1 (0~0.25): 右臂大波浪挥舞 + 左手扶腰 + 右摆胯歪头
      // Phase 2 (0.25~0.50): 镜像左臂高挥 + 右手按胸口 + 左摆胯歪头
      // Phase 3 (0.50~0.75): 胸前双臂画大爱心旋涡 -> 向两侧华丽绽放张开
      // Phase 4 (0.75~1.00): 招牌甜美定格（左手托颊 + 右手斜指星光 + 元气小跳！）
      useOpenPalm = true;
      controlsLegs = true;
      const p = ((actTimer / 3.2) % 1 + 1) % 1;
      const bounce = Math.abs(Math.sin(p * Math.PI * 8));

      if (p < 0.25) {
        const t = p / 0.25;
        const w = Math.sin(t * Math.PI * 2);
        Object.assign(tl, { x: -0.26, y: -0.30, z: -0.42, rx: 0.18, ry: 0.45, rz: -0.55, wrx: 0.25, wrz: 0 });
        Object.assign(tr, { x: 0.22 + w * 0.16, y: 0.02 + Math.abs(w) * 0.12, z: -0.50, rx: 0.78, ry: -0.22 + w * 0.25, rz: -0.35 + w * 0.52, wrx: 0.32, wrz: w * 0.48 });
        Object.assign(tcam, { x: 0.14 * Math.sin(t * Math.PI), y: bounce * 0.06, pitch: 0.04, roll: -0.065 });
        Object.assign(tav, {
          torsoX: -0.08, torsoY: -0.28, torsoZ: -0.16,
          headX: 0.08, headY: 0.18, headZ: -0.22,
          lShX: 0.95, lShZ: -0.52, lElX: 1.42, // 左手甜美叉腰/扶胸
          rShX: 2.45 + w * 0.35, rShZ: 0.55 + w * 0.42, rElX: 0.28 + Math.max(0, -w) * 0.35, // 右臂高举波浪挥舞
          lHipX: 0.38 * bounce, lHipZ: -0.14, lKneeX: -0.68 * bounce,
          rHipX: 0.12, rHipZ: 0.18, rKneeX: -0.28,
          bodyDrop: -0.06 * bounce,
        });
      } else if (p < 0.50) {
        const t = (p - 0.25) / 0.25;
        const w = Math.sin(t * Math.PI * 2);
        Object.assign(tl, { x: -0.22 - w * 0.16, y: 0.02 + Math.abs(w) * 0.12, z: -0.50, rx: 0.78, ry: 0.22 - w * 0.25, rz: 0.35 - w * 0.52, wrx: 0.32, wrz: -w * 0.48 });
        Object.assign(tr, { x: 0.16, y: -0.22, z: -0.44, rx: 0.28, ry: -0.55, rz: 0.75, wrx: 0.35, wrz: 0 });
        Object.assign(tcam, { x: -0.14 * Math.sin(t * Math.PI), y: bounce * 0.06, pitch: 0.04, roll: 0.065 });
        Object.assign(tav, {
          torsoX: -0.08, torsoY: 0.28, torsoZ: 0.16,
          headX: 0.08, headY: -0.18, headZ: 0.22,
          lShX: 2.45 + w * 0.35, lShZ: -0.55 - w * 0.42, lElX: 0.28 + Math.max(0, -w) * 0.35,
          rShX: 1.25, rShZ: -0.35, rElX: 1.55, // 右手按胸口心脏
          lHipX: 0.12, lHipZ: -0.18, lKneeX: -0.28,
          rHipX: 0.38 * bounce, rHipZ: 0.14, rKneeX: -0.68 * bounce,
          bodyDrop: -0.06 * bounce,
        });
      } else if (p < 0.75) {
        const t = (p - 0.50) / 0.25;
        if (t < 0.55) {
          // 胸前双手画圆旋涡聚拢
          const a = (t / 0.55) * Math.PI * 2;
          Object.assign(tl, { x: -0.12 + Math.cos(a) * 0.14, y: -0.14 + Math.sin(a) * 0.14, z: -0.52, rx: 0.36, ry: 0.35, rz: -0.55, wrx: 0.35, wrz: 0 });
          Object.assign(tr, { x: 0.12 - Math.cos(a) * 0.14, y: -0.14 + Math.sin(a) * 0.14, z: -0.52, rx: 0.36, ry: -0.35, rz: 0.55, wrx: 0.35, wrz: 0 });
          Object.assign(tav, {
            torsoX: -0.16, torsoY: Math.sin(a) * 0.18, torsoZ: 0,
            headX: 0.05, headY: 0, headZ: Math.sin(a) * 0.12,
            lShX: 1.55 + Math.sin(a) * 0.45, lShZ: 0.15 - Math.cos(a) * 0.35, lElX: 1.25,
            rShX: 1.55 + Math.sin(a) * 0.45, rShZ: -0.15 + Math.cos(a) * 0.35, rElX: 1.25,
            lHipX: 0.42, lKneeX: -0.75,
            rHipX: 0.42, rKneeX: -0.75,
            bodyDrop: -0.10,
          });
        } else {
          // 华丽大绽放展开双臂！
          const k = Math.sin(((t - 0.55) / 0.45) * Math.PI * 0.5);
          Object.assign(tl, { x: -0.38 * k - 0.12, y: 0.04 * k - 0.10, z: -0.46, rx: 0.55, ry: -0.25 * k, rz: 0.85 * k, wrx: 0.25, wrz: 0 });
          Object.assign(tr, { x: 0.38 * k + 0.12, y: 0.04 * k - 0.10, z: -0.46, rx: 0.55, ry: 0.25 * k, rz: -0.85 * k, wrx: 0.25, wrz: 0 });
          Object.assign(tcam, { x: 0, y: 0.10 * k, pitch: 0.08 * k, roll: 0 });
          Object.assign(tav, {
            torsoX: 0.12 * k, torsoY: 0, torsoZ: 0,
            headX: 0.14 * k, headY: 0, headZ: 0,
            lShX: 2.15, lShZ: -1.18 * k, lElX: 0.12,
            rShX: 2.15, rShZ: 1.18 * k, rElX: 0.12,
            lHipX: 0.15 * (1 - k), lHipZ: -0.22 * k, lKneeX: -0.2 * (1 - k),
            rHipX: 0.15 * (1 - k), rHipZ: 0.22 * k, rKneeX: -0.2 * (1 - k),
            bodyDrop: 0,
          });
        }
      } else {
        // Phase 4：招牌甜美定格（左手托颊 + 右手斜上高指 + 轻盈欢快小跳！）
        const t = (p - 0.75) / 0.25;
        const hop = Math.sin(t * Math.PI);
        extraJumpY = hop * 0.24;
        Object.assign(tl, { x: -0.14, y: -0.06, z: -0.42, rx: 0.35, ry: 0.62, rz: -0.95, wrx: 0.45, wrz: -0.25 });
        Object.assign(tr, { x: 0.26, y: 0.16 + hop * 0.08, z: -0.54, rx: 0.98, ry: -0.15, rz: -0.28, wrx: 0.2, wrz: 0 });
        Object.assign(tcam, { x: 0.06, y: hop * 0.08, pitch: 0.07, roll: -0.05 });
        Object.assign(tav, {
          torsoX: 0.04, torsoY: -0.24, torsoZ: -0.12,
          headX: 0.06, headY: 0.15, headZ: -0.26,
          lShX: 2.05, lShZ: -0.35, lElX: 1.85, // 左手托脸甜美 Pose！
          rShX: 2.95, rShZ: 0.45, rElX: 0.08, // 右臂笔直斜指星光！
          lHipX: 0.35 * hop, lHipZ: -0.12, lKneeX: -0.95 * hop,
          rHipX: 0.15 * hop, rHipZ: 0.18, rKneeX: -0.45 * hop,
          bodyDrop: 0,
        });
      }
      trailActive = true;
      trailIntensity = 0.72;
      dampSpeed = 20;
      avDampSpeed = 20;
    } else if (act === 'romance') {
      // ==================== 【ロマンス / Romance · 经典四段式大弧斜推（低蓄 -> 左斜上猛推 -> 收胸 -> 右斜上猛推！）】 ====================
      controlsLegs = true;
      const p = ((actTimer / 1.9) % 1 + 1) % 1;
      const side = p < 0.5 ? -1 : 1; // 前半推向左斜上，后半推向右斜上
      const sub = (p % 0.5) / 0.5; // 0~1 单侧完整蓄推周期

      if (sub < 0.32) {
        // 沉胯深蹲收臂蓄力
        const t = Math.sin((sub / 0.32) * Math.PI * 0.5);
        Object.assign(tl, { x: -0.16 - side * 0.08, y: -0.36, z: -0.38, rx: -0.22, ry: side * 0.25, rz: side * 0.35, wrx: 0.15, wrz: 0 });
        Object.assign(tr, { x: 0.16 - side * 0.08, y: -0.36, z: -0.38, rx: -0.22, ry: side * 0.25, rz: side * 0.35, wrx: 0.15, wrz: 0 });
        Object.assign(tcam, { x: -side * 0.08 * t, y: -0.14 * t, pitch: -0.06 * t, roll: side * 0.04 * t });
        Object.assign(tav, {
          torsoX: -0.32 * t, torsoY: -side * 0.38 * t, torsoZ: side * 0.14 * t,
          lShX: 0.72, lShZ: side * 0.25, lElX: 1.35,
          rShX: 0.72, rShZ: side * 0.25, rElX: 1.35,
          lHipX: 0.75 * t, lKneeX: -1.32 * t,
          rHipX: 0.75 * t, rKneeX: -1.32 * t,
          bodyDrop: -0.18 * t,
        });
      } else {
        // 猛然蹬地向斜上方 45° 直线推出双棒大光弧！
        const t = (sub - 0.32) / 0.68;
        const thrust = Math.sin(Math.min(1, t * 1.45) * Math.PI * 0.5) * (1 - Math.max(0, t - 0.72) * 1.2);
        extraJumpY = Math.sin(Math.min(1, t * 1.4) * Math.PI) * 0.16;
        Object.assign(tl, { x: -0.14 + side * 0.34 * thrust, y: -0.16 + 0.38 * thrust, z: -0.44 - 0.24 * thrust, rx: 0.15 + 0.92 * thrust, ry: side * 0.42 * thrust, rz: -side * 0.78 * thrust, wrx: -0.62 * thrust, wrz: -side * 0.35 * thrust });
        Object.assign(tr, { x: 0.14 + side * 0.34 * thrust, y: -0.16 + 0.38 * thrust, z: -0.44 - 0.24 * thrust, rx: 0.15 + 0.92 * thrust, ry: side * 0.42 * thrust, rz: -side * 0.78 * thrust, wrx: -0.62 * thrust, wrz: -side * 0.35 * thrust });
        Object.assign(tcam, { x: side * 0.16 * thrust, y: 0.10 * thrust, pitch: 0.08 * thrust, roll: -side * 0.08 * thrust });
        Object.assign(tav, {
          torsoX: 0.08 * thrust, torsoY: -side * 0.48 * thrust, torsoZ: -side * 0.24 * thrust,
          headY: -side * 0.22 * thrust,
          lShX: 1.25 + 1.55 * thrust, lShZ: -side * 0.85 * thrust - 0.08, lElX: 0.14,
          rShX: 1.25 + 1.55 * thrust, rShZ: -side * 0.85 * thrust + 0.08, rElX: 0.14,
          lHipX: side < 0 ? 0.48 * thrust : -0.15 * thrust, lHipZ: -0.22 * thrust, lKneeX: side < 0 ? -0.58 * thrust : -0.15 * thrust,
          rHipX: side > 0 ? 0.48 * thrust : -0.15 * thrust, rHipZ: 0.22 * thrust, rKneeX: side > 0 ? -0.58 * thrust : -0.15 * thrust,
          bodyDrop: 0,
        });
      }
      trailActive = true;
      trailIntensity = 1.45;
      dampSpeed = 24;
      avDampSpeed = 24;
    } else if (act === 'oad') {
      // ==================== 【OAD (Over Action Dolphin) · 深蹲下潜捞水 -> 海豚跃起抛弧 -> 头顶击掌展开！】 ====================
      controlsLegs = true;
      const p = ((actTimer / 1.55) % 1 + 1) % 1;

      if (p < 0.34) {
        // 深蹲伏身下潜，双棒抄到膝盖之间最低点！
        const t = Math.sin((p / 0.34) * Math.PI * 0.5);
        Object.assign(tl, { x: -0.18, y: -0.46 * t - 0.12, z: -0.36 - 0.12 * t, rx: -0.68 * t, ry: 0.12, rz: 0.22, wrx: 0.2, wrz: 0 });
        Object.assign(tr, { x: 0.18, y: -0.46 * t - 0.12, z: -0.36 - 0.12 * t, rx: -0.68 * t, ry: -0.12, rz: -0.22, wrx: 0.2, wrz: 0 });
        Object.assign(tcam, { x: 0, y: -0.32 * t, pitch: -0.16 * t, roll: 0 });
        Object.assign(tav, {
          torsoX: -0.62 * t,
          lShX: 0.55 - 0.25 * t, lShZ: 0.12, lElX: 0.25,
          rShX: 0.55 - 0.25 * t, rShZ: -0.12, rElX: 0.25,
          lHipX: 1.05 * t, lHipZ: -0.18 * t, lKneeX: -1.72 * t,
          rHipX: 1.05 * t, rHipZ: 0.18 * t, rKneeX: -1.72 * t,
          bodyDrop: -0.28 * t,
        });
      } else if (p < 0.72) {
        // 海豚跃起！！身体猛然拔高弹跳，双臂向前上方划出 180° 巨型抛物光弧！
        const t = (p - 0.34) / 0.38;
        const arc = Math.sin(t * Math.PI);
        const angle = t * Math.PI; // 0 -> PI 完整前上方半圆
        extraJumpY = arc * 0.34;
        Object.assign(tl, { x: -0.22 - arc * 0.10, y: -0.42 + t * 0.68, z: -0.42 - Math.sin(angle) * 0.28, rx: -0.55 + t * 1.95, ry: 0, rz: 0.18, wrx: -0.45, wrz: 0 });
        Object.assign(tr, { x: 0.22 + arc * 0.10, y: -0.42 + t * 0.68, z: -0.42 - Math.sin(angle) * 0.28, rx: -0.55 + t * 1.95, ry: 0, rz: -0.18, wrx: -0.45, wrz: 0 });
        Object.assign(tcam, { x: 0, y: 0.14 * arc, pitch: 0.15 * t, roll: 0 });
        Object.assign(tav, {
          torsoX: -0.35 + t * 0.58,
          lShX: 0.45 + t * 2.65, lShZ: -0.22 - arc * 0.28, lElX: 0.12,
          rShX: 0.45 + t * 2.65, rShZ: 0.22 + arc * 0.28, rElX: 0.12,
          lHipX: 0.42 * arc, lKneeX: -0.78 * arc,
          rHipX: 0.42 * arc, rKneeX: -0.78 * arc,
          bodyDrop: 0,
        });
      } else {
        // 头顶聚拢收弧 -> 双翼从两侧帅气扫落！
        const t = (p - 0.72) / 0.28;
        const wing = Math.sin(t * Math.PI);
        Object.assign(tl, { x: -0.10 - wing * 0.42, y: 0.22 - t * 0.55, z: -0.46, rx: 1.25 - t * 1.45, ry: 0.25 * wing, rz: 1.15 * wing, wrx: -0.2, wrz: 0 });
        Object.assign(tr, { x: 0.10 + wing * 0.42, y: 0.22 - t * 0.55, z: -0.46, rx: 1.25 - t * 1.45, ry: -0.25 * wing, rz: -1.15 * wing, wrx: -0.2, wrz: 0 });
        Object.assign(tcam, { x: 0, y: -0.06 * t, pitch: 0.08 * (1 - t), roll: 0 });
        Object.assign(tav, {
          torsoX: 0.14 * (1 - t),
          lShX: 2.95 - t * 2.25, lShZ: -0.18 - wing * 1.15, lElX: 0.16,
          rShX: 2.95 - t * 2.25, rShZ: 0.18 + wing * 1.15, rElX: 0.16,
          lHipX: 0.22 * t, lKneeX: -0.4 * t,
          rHipX: 0.22 * t, rKneeX: -0.4 * t,
          bodyDrop: -0.05 * t,
        });
      }
      trailActive = true;
      trailIntensity = 1.45;
      dampSpeed = 24;
      avDampSpeed = 24;
    } else if (act === 'thundersnake') {
      // ==================== 【⚡ 雷蛇 / Thunder Snake · 吸收 MygoLivePractice 32拍精细编舞：宽马步胸前交叉 → 高扫头顶双斩 → 低腰下压 → 非对称右高扫 → 深侧倾斜劈收招！】 ====================
      controlsLegs = true;
      const p = clamp(actTimer / Math.max(0.5, actDuration), 0, 1);

      if (p < 0.14) {
        // 1. 宽马步稳扎 + 胸前交叉聚能
        const t = Math.sin((p / 0.14) * Math.PI * 0.5);
        Object.assign(tl, { x: 0.06 * t - 0.08, y: -0.24, z: -0.46, rx: 0.24, ry: 0.62 * t, rz: -1.08 * t, wrx: -0.18, wrz: 0 });
        Object.assign(tr, { x: -0.06 * t + 0.08, y: -0.24, z: -0.46, rx: 0.24, ry: -0.62 * t, rz: 1.08 * t, wrx: -0.18, wrz: 0 });
        Object.assign(tcam, { x: 0, y: -0.14 * t, pitch: -0.04 * t, roll: 0 });
        Object.assign(tav, {
          torsoX: -0.22 * t,
          lShX: 1.32, lShZ: 0.44 * t, lElX: 1.18 * t,
          rShX: 1.32, rShZ: -0.44 * t, rElX: 1.18 * t,
          lHipX: 0.58 * t, lHipZ: -0.34 * t, lKneeX: -1.02 * t,
          rHipX: 0.58 * t, rHipZ: 0.34 * t, rKneeX: -1.02 * t,
          bodyDrop: -0.14 * t,
        });
      } else if (p < 0.44) {
        // 2. 交替胸前交叉 → 冲天双刃高斩 → 急沉低腰顿点！
        const t = (p - 0.14) / 0.30;
        const strike = Math.sin(t * Math.PI * 3); // 高斩 -> 低腰 -> 高斩
        const isHigh = strike >= 0;
        const a = Math.abs(strike);
        Object.assign(tl, {
          x: isHigh ? -0.16 - a * 0.18 : -0.28 * a,
          y: isHigh ? -0.04 + a * 0.32 : -0.38 * a,
          z: -0.52,
          rx: isHigh ? 0.55 + a * 0.82 : -0.48 * a,
          ry: isHigh ? 0.18 : 0.42,
          rz: isHigh ? 0.38 * a : -0.95 * a,
          wrx: -0.52 * a,
          wrz: 0,
        });
        Object.assign(tr, {
          x: isHigh ? 0.16 + a * 0.18 : 0.28 * a,
          y: isHigh ? -0.04 + a * 0.32 : -0.38 * a,
          z: -0.52,
          rx: isHigh ? 0.55 + a * 0.82 : -0.48 * a,
          ry: isHigh ? -0.18 : -0.42,
          rz: isHigh ? -0.38 * a : 0.95 * a,
          wrx: -0.52 * a,
          wrz: 0,
        });
        Object.assign(tcam, { x: 0, y: isHigh ? 0.08 * a : -0.20 * a, pitch: isHigh ? 0.10 * a : -0.08 * a, roll: 0 });
        Object.assign(tav, {
          torsoX: isHigh ? 0.14 * a : -0.44 * a,
          lShX: isHigh ? 2.15 + a * 0.92 : 0.72,
          lShZ: isHigh ? -0.28 - a * 0.35 : -0.62,
          lElX: isHigh ? 0.12 : 0.55,
          rShX: isHigh ? 2.15 + a * 0.92 : 0.72,
          rShZ: isHigh ? 0.28 + a * 0.35 : 0.62,
          rElX: isHigh ? 0.12 : 0.55,
          lHipX: isHigh ? 0.30 : 0.84 * a, lHipZ: -0.36, lKneeX: isHigh ? -0.52 : -1.42 * a,
          rHipX: isHigh ? 0.30 : 0.84 * a, rHipZ: 0.36, rKneeX: isHigh ? -0.52 : -1.42 * a,
          bodyDrop: isHigh ? 0 : -0.22 * a,
        });
      } else if (p < 0.78) {
        // 3. 标志性非对称右臂极限高扫 + 左臂低位制衡 → 宽幅低掠回扫！
        const t = (p - 0.44) / 0.34;
        const zig = Math.sin(t * Math.PI * 4);
        const hiR = Math.max(0, Math.sin(t * Math.PI * 2));
        Object.assign(tl, { x: -0.24 - zig * 0.22, y: -0.24 - hiR * 0.12, z: -0.48, rx: 0.15 - hiR * 0.32, ry: 0.35, rz: 0.65 - zig * 0.75, wrx: -0.35, wrz: -zig * 0.4 });
        Object.assign(tr, { x: 0.16 + zig * 0.28, y: 0.08 + hiR * 0.26, z: -0.54, rx: 0.72 + hiR * 0.68, ry: -0.25, rz: -0.42 - zig * 0.78, wrx: -0.55, wrz: zig * 0.45 });
        Object.assign(tcam, { x: zig * 0.14, y: hiR * 0.06 - 0.06, pitch: 0.06 * hiR, roll: -0.09 * hiR + zig * 0.05 });
        Object.assign(tav, {
          torsoX: -0.18, torsoY: zig * 0.52, torsoZ: -0.22 * hiR + zig * 0.14,
          lShX: 1.15 - hiR * 0.35, lShZ: -0.82 - zig * 0.42, lElX: 0.24,
          rShX: 2.35 + hiR * 0.78, rShZ: 0.35 + zig * 0.68, rElX: 0.10,
          lHipX: 0.55, lHipZ: -0.38, lKneeX: -0.95,
          rHipX: 0.55, rHipZ: 0.38, rKneeX: -0.95,
          bodyDrop: -0.12,
        });
      } else {
        // 4. 深侧倾对角斜劈定格（左高右低极限光刃 → 居中防卫收招！）
        const t = (p - 0.78) / 0.22;
        const slash = Math.sin(Math.min(1, t * 1.45) * Math.PI * 0.85);
        Object.assign(tl, { x: -0.38 * slash - 0.08, y: 0.22 * slash - 0.08, z: -0.52, rx: 0.92 * slash + 0.12, ry: 0.22, rz: 0.88 * slash, wrx: -0.4, wrz: 0 });
        Object.assign(tr, { x: 0.34 * slash + 0.08, y: -0.38 * slash - 0.12, z: -0.48, rx: -0.45 * slash, ry: -0.22, rz: -0.92 * slash, wrx: -0.4, wrz: 0 });
        Object.assign(tcam, { x: 0.10 * slash, y: -0.14 * slash, pitch: -0.04 * slash, roll: 0.12 * slash });
        Object.assign(tav, {
          torsoX: -0.26 * slash, torsoY: -0.42 * slash, torsoZ: 0.34 * slash,
          lShX: 2.88 * slash + 0.8 * (1 - slash), lShZ: -0.78 * slash, lElX: 0.08,
          rShX: 0.62 * slash + 1.2 * (1 - slash), rShZ: 1.05 * slash, rElX: 0.14,
          lHipX: 0.68 * slash, lHipZ: -0.36, lKneeX: -1.16 * slash,
          rHipX: 0.42 * slash, rHipZ: 0.36, rKneeX: -0.74 * slash,
          bodyDrop: -0.16 * slash,
        });
      }
      trailActive = true;
      trailIntensity = 1.65;
      dampSpeed = 28;
      avDampSpeed = 28;
    } else if (act === 'dragoon_spear') {
      // ==================== 【🐉 龙矛 / Dragoon Spear · 吸收 MygoLivePractice 龙茅＆诸刃之龙枪：宽步大幅侧弓步 + 交替高空直刺 + 水平展翼双枪突刺！】 ====================
      controlsLegs = true;
      const p = clamp(actTimer / Math.max(0.5, actDuration), 0, 1);

      if (p < 0.38) {
        // 1. 连续两次右高龙枪直刺（大幅左倾弓步 + 左臂宽幅低位拉衡，右棒笔直冲天刺出！）
        const t = p / 0.38;
        const thrust = Math.pow(Math.max(0, Math.sin(t * Math.PI * 2)), 0.72);
        Object.assign(tl, { x: -0.46 * thrust - 0.12, y: -0.32, z: -0.42, rx: -0.22, ry: 0.38, rz: 1.12 * thrust, wrx: -0.15, wrz: 0 });
        Object.assign(tr, { x: 0.14 + 0.18 * thrust, y: 0.24 * thrust - 0.04, z: -0.58 - 0.16 * thrust, rx: 0.65 + 0.78 * thrust, ry: -0.15, rz: -0.18 * thrust, wrx: -0.55 * thrust, wrz: 0 });
        Object.assign(tcam, { x: -0.14 * thrust, y: 0.04 * thrust - 0.08, pitch: 0.10 * thrust, roll: -0.12 * thrust });
        Object.assign(tav, {
          torsoX: -0.16, torsoY: 0.34 * thrust, torsoZ: -0.30 * thrust,
          headY: -0.18 * thrust,
          lShX: 0.92, lShZ: -1.32 * thrust - 0.25, lElX: 0.10,
          rShX: 1.45 + 1.62 * thrust, rShZ: 0.22 * thrust, rElX: 0.06,
          lHipX: 0.74 * thrust + 0.2, lHipZ: -0.42, lKneeX: -1.25 * thrust - 0.25,
          rHipX: 0.22, rHipZ: 0.42, rKneeX: -0.35,
          bodyDrop: -0.16 * thrust,
        });
      } else if (p < 0.62) {
        // 2. 诸刃之龙枪中段：肩高极限水平双枪横展 + 左右换步切入！
        const t = (p - 0.38) / 0.24;
        const open = Math.sin(Math.min(1, t * 1.4) * Math.PI * 0.5);
        const sway = Math.sin(t * Math.PI * 2);
        Object.assign(tl, { x: -0.52 * open, y: -0.04, z: -0.48, rx: 0.24, ry: 0.38, rz: 1.38 * open, wrx: -0.2, wrz: 0.35 });
        Object.assign(tr, { x: 0.52 * open, y: -0.04, z: -0.48, rx: 0.24, ry: -0.38, rz: -1.38 * open, wrx: -0.2, wrz: -0.35 });
        Object.assign(tcam, { x: sway * 0.16, y: 0.02, pitch: 0.05, roll: sway * 0.07 });
        Object.assign(tav, {
          torsoX: 0.08, torsoY: sway * 0.45, torsoZ: sway * 0.14,
          lShX: 1.62, lShZ: -1.48 * open, lElX: 0.06,
          rShX: 1.62, rShZ: 1.48 * open, rElX: 0.06,
          lHipX: 0.42, lHipZ: -0.40, lKneeX: -0.68,
          rHipX: 0.42, rHipZ: 0.40, rKneeX: -0.68,
          bodyDrop: -0.08,
        });
      } else if (p < 0.86) {
        // 3. 反向左高龙枪冲天直刺 + 双枪齐刺高潮（右倾深弓步！）
        const t = (p - 0.62) / 0.24;
        const thrust = Math.sin(Math.min(1, t * 1.35) * Math.PI * 0.75);
        extraJumpY = t > 0.55 ? Math.sin(((t - 0.55) / 0.45) * Math.PI) * 0.26 : 0;
        Object.assign(tl, { x: -0.14 - 0.16 * thrust, y: 0.28 * thrust, z: -0.60 - 0.14 * thrust, rx: 0.75 + 0.72 * thrust, ry: 0.15, rz: 0.18 * thrust, wrx: -0.58 * thrust, wrz: 0 });
        Object.assign(tr, { x: 0.46 * thrust + 0.10, y: -0.30, z: -0.42, rx: -0.20, ry: -0.35, rz: -1.12 * thrust, wrx: -0.15, wrz: 0 });
        Object.assign(tcam, { x: 0.15 * thrust, y: 0.08 * thrust, pitch: 0.12 * thrust, roll: 0.13 * thrust });
        Object.assign(tav, {
          torsoX: -0.12, torsoY: -0.38 * thrust, torsoZ: 0.30 * thrust,
          lShX: 1.55 + 1.58 * thrust, lShZ: -0.22 * thrust, lElX: 0.05,
          rShX: 0.92, rShZ: 1.32 * thrust + 0.25, rElX: 0.10,
          lHipX: 0.22, lHipZ: -0.42, lKneeX: -0.35,
          rHipX: 0.74 * thrust + 0.2, rHipZ: 0.42, rKneeX: -1.25 * thrust - 0.25,
          bodyDrop: -0.14 * thrust,
        });
      } else {
        // 4. 双龙枪中高位十字合防定格
        const t = (p - 0.86) / 0.14;
        const k = Math.sin(t * Math.PI * 0.5);
        Object.assign(tl, { x: -0.18, y: 0.02, z: -0.54, rx: 0.48, ry: 0.28 * k, rz: -0.42 * k, wrx: -0.25, wrz: 0 });
        Object.assign(tr, { x: 0.18, y: 0.02, z: -0.54, rx: 0.48, ry: -0.28 * k, rz: 0.42 * k, wrx: -0.25, wrz: 0 });
        Object.assign(tav, {
          torsoX: -0.14,
          lShX: 2.08, lShZ: -0.25, lElX: 0.55,
          rShX: 2.08, rShZ: 0.25, rElX: 0.55,
          lHipX: 0.35, lHipZ: -0.28, lKneeX: -0.62,
          rHipX: 0.35, rHipZ: 0.28, rKneeX: -0.62,
          bodyDrop: -0.06,
        });
      }
      trailActive = true;
      trailIntensity = 1.7;
      dampSpeed = 30;
      avDampSpeed = 30;
    } else if (act === 'zensnake') {
      // ==================== 【🐍 禅蛇 / Zen Snake · 吸收 MygoLivePractice 5段式大招：聚气窄立 → 冲天展翼 → 贴地深伏扫刃 → 交替连扫 → 凌空跃起大展收招！】 ====================
      controlsLegs = true;
      const p = clamp(actTimer / Math.max(0.5, actDuration), 0, 1);

      if (p < 0.16) {
        // Phase 1: 聚气窄立（双脚并拢微蹲，双前臂垂直立于胸前凝神蓄势！）
        const t = Math.sin((p / 0.16) * Math.PI * 0.5);
        Object.assign(tl, { x: -0.13, y: -0.16, z: -0.50, rx: 0.32, ry: 0.18, rz: -0.08, wrx: -0.15, wrz: 0 });
        Object.assign(tr, { x: 0.13, y: -0.16, z: -0.50, rx: 0.32, ry: -0.18, rz: 0.08, wrx: -0.15, wrz: 0 });
        Object.assign(tcam, { x: 0, y: -0.10 * t, pitch: 0.04, roll: 0 });
        Object.assign(tav, {
          torsoX: -0.12 * t,
          lShX: 1.25, lShZ: 0.18, lElX: 1.48,
          rShX: 1.25, rShZ: -0.18, rElX: 1.48,
          lHipX: 0.38 * t, lHipZ: 0.04, lKneeX: -0.68 * t,
          rHipX: 0.38 * t, rHipZ: -0.04, rKneeX: -0.68 * t,
          bodyDrop: -0.09 * t,
        });
      } else if (p < 0.34) {
        // Phase 2: 迈开大步 → 双棒直指苍穹 → 180° 水平全展翼！
        const t = (p - 0.16) / 0.18;
        const spread = t < 0.5 ? 0 : Math.sin(((t - 0.5) / 0.5) * Math.PI * 0.5);
        const reach = t < 0.5 ? Math.sin((t / 0.5) * Math.PI * 0.5) : 1 - spread * 0.45;
        Object.assign(tl, { x: -0.12 - spread * 0.44, y: 0.24 * reach - 0.04, z: -0.48, rx: 1.15 * reach + 0.18, ry: 0.25 * spread, rz: 1.38 * spread, wrx: -0.25, wrz: 0 });
        Object.assign(tr, { x: 0.12 + spread * 0.44, y: 0.24 * reach - 0.04, z: -0.48, rx: 1.15 * reach + 0.18, ry: -0.25 * spread, rz: -1.38 * spread, wrx: -0.25, wrz: 0 });
        Object.assign(tcam, { x: 0, y: 0.10 * reach, pitch: 0.14 * reach, roll: 0 });
        Object.assign(tav, {
          torsoX: 0.16 * reach,
          headX: 0.18 * reach,
          lShX: 2.98 * reach + 1.58 * spread * 0.45, lShZ: -0.18 - spread * 1.34, lElX: 0.06,
          rShX: 2.98 * reach + 1.58 * spread * 0.45, rShZ: 0.18 + spread * 1.34, rElX: 0.06,
          lHipX: 0.22, lHipZ: -0.34, lKneeX: -0.38,
          rHipX: 0.22, rHipZ: 0.34, rKneeX: -0.38,
          bodyDrop: 0,
        });
      } else if (p < 0.52) {
        // Phase 3: 招牌极低贴地深伏扫刃（双脚收拢深蹲贴地，双棒掠地划弧！）
        const t = (p - 0.34) / 0.18;
        const drop = Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.85);
        const sweep = Math.sin(t * Math.PI * 2);
        Object.assign(tl, { x: -0.22 + sweep * 0.24, y: -0.46, z: -0.52, rx: -0.68, ry: 0.4, rz: 0.85 * sweep, wrx: -0.3, wrz: 0 });
        Object.assign(tr, { x: 0.22 - sweep * 0.24, y: -0.46, z: -0.52, rx: -0.68, ry: -0.4, rz: -0.85 * sweep, wrx: -0.3, wrz: 0 });
        Object.assign(tcam, { x: sweep * 0.08, y: -0.56 * drop, pitch: -0.18 * drop, roll: sweep * 0.06 });
        Object.assign(tav, {
          torsoX: -0.78 * drop,
          lShX: 0.65, lShZ: -0.52 + sweep * 0.65, lElX: 0.18,
          rShX: 0.65, rShZ: 0.52 - sweep * 0.65, rElX: 0.18,
          lHipX: 1.32 * drop, lHipZ: -0.08, lKneeX: -2.18 * drop,
          rHipX: 1.32 * drop, rHipZ: 0.08, rKneeX: -2.18 * drop,
          bodyDrop: -0.48 * drop,
        });
      } else if (p < 0.80) {
        // Phase 4: 宽步起身交替连扫（右手高速高扫 + 左手切胸腰际反制！）
        const t = (p - 0.52) / 0.28;
        const s = Math.sin(t * Math.PI * 5);
        const c = Math.cos(t * Math.PI * 5);
        Object.assign(tl, { x: -0.10 + c * 0.24, y: -0.22 - s * 0.14, z: -0.48, rx: 0.22 - s * 0.35, ry: 0.45, rz: -0.85 + c * 0.55, wrx: -0.3, wrz: 0 });
        Object.assign(tr, { x: 0.18 + s * 0.30, y: 0.06 + Math.abs(s) * 0.22, z: -0.54, rx: 0.72 + s * 0.55, ry: -0.25, rz: -0.55 - s * 0.72, wrx: -0.55, wrz: s * 0.45 });
        Object.assign(tcam, { x: s * 0.12, y: -0.06, pitch: 0.04, roll: s * 0.08 });
        Object.assign(tav, {
          torsoX: -0.16, torsoY: s * 0.48, torsoZ: -s * 0.16,
          lShX: 1.28 - s * 0.35, lShZ: 0.25 - c * 0.65, lElX: 1.05,
          rShX: 2.38 + s * 0.62, rShZ: 0.45 + c * 0.62, rElX: 0.12,
          lHipX: 0.48, lHipZ: -0.36, lKneeX: -0.82,
          rHipX: 0.48, rHipZ: 0.36, rKneeX: -0.82,
          bodyDrop: -0.10,
        });
      } else {
        // Phase 5: 禅蛇高潮终结 —— 收脚蓄力 → 凌空垂直跃起伸展 → 宽展双翼完美落地！
        const t = (p - 0.80) / 0.20;
        const jumpArc = t < 0.65 ? Math.sin((t / 0.65) * Math.PI) : 0;
        const land = t >= 0.65 ? Math.sin(((t - 0.65) / 0.35) * Math.PI * 0.5) : 0;
        extraJumpY = jumpArc * 0.62;
        Object.assign(tl, { x: -0.26 - land * 0.26, y: 0.26 * jumpArc - 0.06 * land, z: -0.48, rx: 1.18 * jumpArc + 0.22 * land, ry: 0.2, rz: 0.45 + 0.88 * land, wrx: -0.25, wrz: 0 });
        Object.assign(tr, { x: 0.26 + land * 0.26, y: 0.26 * jumpArc - 0.06 * land, z: -0.48, rx: 1.18 * jumpArc + 0.22 * land, ry: -0.2, rz: -0.45 - 0.88 * land, wrx: -0.25, wrz: 0 });
        Object.assign(tcam, { x: 0, y: 0.16 * jumpArc - 0.08 * land, pitch: 0.14 * jumpArc, roll: 0 });
        Object.assign(tav, {
          torsoX: 0.18 * jumpArc - 0.14 * land,
          headX: 0.16 * jumpArc,
          lShX: 3.05 * jumpArc + 1.65 * land, lShZ: -0.35 * jumpArc - 1.38 * land, lElX: 0.05,
          rShX: 3.05 * jumpArc + 1.65 * land, rShZ: 0.35 * jumpArc + 1.38 * land, rElX: 0.05,
          lHipX: 0.15 * jumpArc + 0.52 * land, lHipZ: -0.08 * jumpArc - 0.38 * land, lKneeX: -0.28 * jumpArc - 0.88 * land,
          rHipX: 0.15 * jumpArc + 0.52 * land, rHipZ: 0.08 * jumpArc + 0.38 * land, rKneeX: -0.28 * jumpArc - 0.88 * land,
          bodyDrop: -0.10 * land,
        });
      }
      trailActive = true;
      trailIntensity = 1.75;
      dampSpeed = 28;
      avDampSpeed = 28;
    } else if (act === 'rosario') {
      // ==================== 【ロザリオ / Rosario · 真实圣光十字：合十祈祷 -> 冲天竖劈 -> 水平横斩大十字 -> 双翼定格！】 ====================
      controlsLegs = true;
      const p = clamp(actTimer / Math.max(0.5, actDuration), 0, 1);

      if (p < 0.20) {
        // 1. 胸前双棒竖直合十蓄力
        const t = p / 0.20;
        Object.assign(tl, { x: -0.04, y: -0.14, z: -0.54, rx: 0.25, ry: 0.15, rz: 0.04, wrx: -0.15, wrz: 0 });
        Object.assign(tr, { x: 0.04, y: -0.14, z: -0.54, rx: 0.25, ry: -0.15, rz: -0.04, wrx: -0.15, wrz: 0 });
        Object.assign(tcam, { x: 0, y: -0.12 * t, pitch: 0.04, roll: 0 });
        Object.assign(tav, {
          torsoX: -0.18 * t,
          lShX: 1.48, lShZ: 0.24, lElX: 1.15,
          rShX: 1.48, rShZ: -0.24, rElX: 1.15,
          lHipX: 0.45 * t, lKneeX: -0.82 * t,
          rHipX: 0.45 * t, rKneeX: -0.82 * t,
          bodyDrop: -0.10 * t,
        });
      } else if (p < 0.48) {
        // 2. 凌空直冲天顶 -> 一刀笔直竖劈画下大十字竖轴！
        const t = (p - 0.20) / 0.28;
        const v = t < 0.45 ? -0.15 + (t / 0.45) * 0.45 : 0.30 - ((t - 0.45) / 0.55) * 0.72;
        extraJumpY = t < 0.45 ? Math.sin((t / 0.45) * Math.PI) * 0.22 : 0;
        Object.assign(tl, { x: -0.05, y: v, z: -0.54, rx: 0.25 + v * 1.4, ry: 0, rz: 0.03, wrx: -0.35, wrz: 0 });
        Object.assign(tr, { x: 0.05, y: v, z: -0.54, rx: 0.25 + v * 1.4, ry: 0, rz: -0.03, wrx: -0.35, wrz: 0 });
        Object.assign(tcam, { x: 0, y: v * 0.28, pitch: v * 0.22, roll: 0 });
        Object.assign(tav, {
          torsoX: t < 0.45 ? 0.14 : -0.32 * ((t - 0.45) / 0.55),
          lShX: 1.85 + v * 2.8, lShZ: 0.12, lElX: 0.12,
          rShX: 1.85 + v * 2.8, rShZ: -0.12, rElX: 0.12,
          lHipX: t < 0.45 ? 0.2 : 0.62, lKneeX: t < 0.45 ? -0.35 : -1.08,
          rHipX: t < 0.45 ? 0.2 : 0.62, rKneeX: t < 0.45 ? -0.35 : -1.08,
          bodyDrop: t < 0.45 ? 0 : -0.14,
        });
      } else if (p < 0.78) {
        // 3. 回到胸口高度 -> 双臂水平 180° 极致横向斩开大十字横轴！
        const t = (p - 0.48) / 0.30;
        const h = Math.sin(Math.min(1, t * 1.35) * Math.PI * 0.5);
        Object.assign(tl, { x: -0.05 - h * 0.52, y: -0.04, z: -0.50, rx: 0.22, ry: 0.42 * h, rz: 1.38 * h, wrx: -0.2, wrz: 0.45 * h });
        Object.assign(tr, { x: 0.05 + h * 0.52, y: -0.04, z: -0.50, rx: 0.22, ry: -0.42 * h, rz: -1.38 * h, wrx: -0.2, wrz: -0.45 * h });
        Object.assign(tcam, { x: 0, y: 0.08 * h, pitch: 0.09 * h, roll: 0 });
        Object.assign(tav, {
          torsoX: 0.18 * h,
          headX: 0.18 * h,
          lShX: 1.58, lShZ: -1.48 * h, lElX: 0.05,
          rShX: 1.58, rShZ: 1.48 * h, rElX: 0.05,
          lHipX: 0.12, lHipZ: -0.22 * h, lKneeX: -0.18,
          rHipX: 0.12, rHipZ: 0.22 * h, rKneeX: -0.18,
          bodyDrop: 0,
        });
      } else {
        // 4. 圣光双翼高举收弧
        const t = (p - 0.78) / 0.22;
        Object.assign(tl, { x: -0.48 + t * 0.28, y: -0.04 + t * 0.30, z: -0.48, rx: 0.22 + t * 0.95, ry: 0.15, rz: 1.15 - t * 0.85, wrx: -0.2, wrz: 0 });
        Object.assign(tr, { x: 0.48 - t * 0.28, y: -0.04 + t * 0.30, z: -0.48, rx: 0.22 + t * 0.95, ry: -0.15, rz: -1.15 + t * 0.85, wrx: -0.2, wrz: 0 });
        Object.assign(tav, {
          torsoX: 0.12,
          lShX: 1.58 + t * 1.38, lShZ: -1.42 + t * 0.88, lElX: 0.12,
          rShX: 1.58 + t * 1.38, rShZ: 1.42 - t * 0.88, rElX: 0.12,
          lHipZ: -0.18, rHipZ: 0.18,
        });
      }
      trailActive = true;
      trailIntensity = 1.65;
      dampSpeed = 26;
      avDampSpeed = 26;
    } else if (act === 'amaterasu') {
      // ==================== 【アマテラス / Amaterasu · 真实天照大光轮：俯身聚能 -> 巨幅双臂反旋烈日满圆 -> 跃起星爆！】 ====================
      controlsLegs = true;
      const p = clamp(actTimer / Math.max(0.5, actDuration), 0, 1);

      if (p < 0.16) {
        const t = p / 0.16;
        Object.assign(tl, { x: -0.08, y: -0.42, z: -0.44, rx: -0.45, ry: 0.3, rz: -0.45, wrx: 0, wrz: 0 });
        Object.assign(tr, { x: 0.08, y: -0.42, z: -0.44, rx: -0.45, ry: -0.3, rz: 0.45, wrx: 0, wrz: 0 });
        Object.assign(tcam, { x: 0, y: -0.24 * t, pitch: -0.12 * t, roll: 0 });
        Object.assign(tav, {
          torsoX: -0.48 * t,
          lShX: 0.65, lShZ: 0.25, lElX: 0.85,
          rShX: 0.65, rShZ: -0.25, rElX: 0.85,
          lHipX: 0.88 * t, lKneeX: -1.52 * t,
          rHipX: 0.88 * t, rKneeX: -1.52 * t,
          bodyDrop: -0.22 * t,
        });
      } else if (p < 0.78) {
        // 主段：超大半径双臂反方向满圆风车画日轮（3 整圈狂暴光轮！）
        const t = (p - 0.16) / 0.62;
        const a = t * Math.PI * 6; // 3 整圈 360° 大光轮！
        Object.assign(tl, { x: -0.10 + Math.cos(a) * 0.44, y: 0.02 + Math.sin(a) * 0.34, z: -0.52, rx: 0.45 + Math.sin(a) * 0.35, ry: 0, rz: a * 0.4, wrx: -0.45, wrz: 0 });
        Object.assign(tr, { x: 0.10 - Math.cos(a) * 0.44, y: 0.02 + Math.sin(a) * 0.34, z: -0.52, rx: 0.45 + Math.sin(a) * 0.35, ry: 0, rz: -a * 0.4, wrx: -0.45, wrz: 0 });
        Object.assign(tcam, { x: 0, y: 0.06 + Math.sin(a) * 0.04, pitch: 0.11, roll: Math.cos(a) * 0.045 });
        Object.assign(tav, {
          torsoX: 0.16, torsoY: Math.cos(a) * 0.16, torsoZ: 0,
          headX: 0.16,
          lShX: 1.75 + Math.sin(a) * 1.28, lShZ: -0.68 - Math.cos(a) * 0.92, lElX: 0.10,
          rShX: 1.75 + Math.sin(a) * 1.28, rShZ: 0.68 + Math.cos(a) * 0.92, rElX: 0.10,
          lHipX: 0.18, lHipZ: -0.24, lKneeX: -0.28,
          rHipX: 0.18, rHipZ: 0.24, rKneeX: -0.28,
          bodyDrop: 0,
        });
      } else {
        // 终结：跃起烈日绽放！
        const t = (p - 0.78) / 0.22;
        const burst = Math.sin(t * Math.PI);
        extraJumpY = burst * 0.42;
        Object.assign(tl, { x: -0.48, y: 0.22 + burst * 0.12, z: -0.46, rx: 0.95, ry: -0.2, rz: 0.95, wrx: -0.2, wrz: 0 });
        Object.assign(tr, { x: 0.48, y: 0.22 + burst * 0.12, z: -0.46, rx: 0.95, ry: 0.2, rz: -0.95, wrx: -0.2, wrz: 0 });
        Object.assign(tcam, { x: 0, y: 0.12 * burst, pitch: 0.16 * burst, roll: 0 });
        Object.assign(tav, {
          torsoX: 0.22 * burst,
          lShX: 2.75, lShZ: -1.15, lElX: 0.05,
          rShX: 2.75, rShZ: 1.15, rElX: 0.05,
          lHipX: 0.45 * burst, lHipZ: -0.35 * burst, lKneeX: -0.85 * burst,
          rHipX: 0.45 * burst, rHipZ: 0.35 * burst, rKneeX: -0.85 * burst,
          bodyDrop: 0,
        });
      }
      trailActive = true;
      trailIntensity = 1.7;
      dampSpeed = 28;
      avDampSpeed = 28;
    } else if (act === 'muramasa') {
      // ==================== 【⚔ 村正 / Muramasa · 吸收 MygoLivePractice 招牌动作：侧倾居合拔刀 → 转身头顶双斩 → 极限深蹲贴地斩 → 爆发反手对角斩！】 ====================
      controlsLegs = true;
      const p = clamp(actTimer / Math.max(0.5, actDuration), 0, 1);

      if (p < 0.18) {
        // 1. 居合纳刀侧倾下蹲
        const t = p / 0.18;
        Object.assign(tl, { x: -0.36, y: -0.36, z: -0.38, rx: -0.25, ry: 0.65, rz: 0.55, wrx: 0.2, wrz: 0 });
        Object.assign(tr, { x: -0.16, y: -0.34, z: -0.44, rx: -0.18, ry: 0.78, rz: 0.72, wrx: 0.2, wrz: 0 });
        Object.assign(tcam, { x: -0.14 * t, y: -0.22 * t, pitch: -0.08 * t, roll: 0.06 * t });
        Object.assign(tav, {
          torsoX: -0.38 * t, torsoY: 0.72 * t, torsoZ: 0.16 * t,
          lShX: 0.65, lShZ: -0.35, lElX: 1.45,
          rShX: 0.95, rShZ: -0.68, rElX: 1.38,
          lHipX: 0.85 * t, lHipZ: -0.22 * t, lKneeX: -1.42 * t,
          rHipX: 0.55 * t, rHipZ: 0.22 * t, rKneeX: -0.95 * t,
          bodyDrop: -0.22 * t,
        });
      } else if (p < 0.52) {
        // 2. 拔刀头顶双斩 + 宽幅水平交叉斩（交叉步急转！）
        const t = (p - 0.18) / 0.34;
        const s = Math.sin(t * Math.PI * 4);
        const hi = Math.max(0, Math.cos(t * Math.PI * 2));
        Object.assign(tl, { x: -0.14 + s * 0.42, y: 0.18 * hi - 0.08, z: -0.54, rx: 0.55 + hi * 0.65, ry: -s * 0.58, rz: -s * 1.42, wrx: -0.68, wrz: -s * 0.45 });
        Object.assign(tr, { x: 0.14 + s * 0.42, y: 0.18 * hi - 0.08, z: -0.54, rx: 0.55 + hi * 0.65, ry: -s * 0.58, rz: s * 1.42, wrx: -0.68, wrz: s * 0.45 });
        Object.assign(tcam, { x: s * 0.16, y: 0.04 * hi - 0.06, pitch: 0.05 * hi, roll: s * 0.10 });
        Object.assign(tav, {
          torsoX: -0.16, torsoY: s * 0.72, torsoZ: s * 0.24,
          lShX: 1.85 + hi * 1.05, lShZ: -0.35 - s * 1.10, lElX: 0.14,
          rShX: 1.85 + hi * 1.05, rShZ: 0.35 - s * 1.10, rElX: 0.14,
          lHipX: 0.55, lHipZ: -0.32, lKneeX: -0.92,
          rHipX: 0.55, rHipZ: 0.32, rKneeX: -0.92,
          bodyDrop: -0.12,
        });
      } else if (p < 0.76) {
        // 3. 村正最经典：极深贴地斩（上半身大幅下折，双刃直掠膝踝地面！）
        const t = (p - 0.52) / 0.24;
        const deep = Math.sin(Math.min(1, t * 1.35) * Math.PI * 0.85);
        Object.assign(tl, { x: -0.24 * deep, y: -0.50 * deep - 0.08, z: -0.56, rx: -0.78 * deep, ry: 0.35, rz: 0.62 * deep, wrx: -0.55, wrz: 0 });
        Object.assign(tr, { x: 0.24 * deep, y: -0.50 * deep - 0.08, z: -0.56, rx: -0.78 * deep, ry: -0.35, rz: -0.62 * deep, wrx: -0.55, wrz: 0 });
        Object.assign(tcam, { x: 0, y: -0.52 * deep, pitch: -0.24 * deep, roll: -0.06 * deep });
        Object.assign(tav, {
          torsoX: -0.84 * deep, torsoY: -0.25 * deep, torsoZ: 0,
          lShX: 0.42, lShZ: -0.35 * deep, lElX: 0.10,
          rShX: 0.42, rShZ: 0.35 * deep, rElX: 0.10,
          lHipX: 1.18 * deep, lHipZ: -0.34, lKneeX: -1.96 * deep,
          rHipX: 1.18 * deep, rHipZ: 0.34, rKneeX: -1.96 * deep,
          bodyDrop: -0.42 * deep,
        });
      } else {
        // 4. 贴地斩后爆发反弹：左高右低极限对角斜斩定格！
        const t = (p - 0.76) / 0.24;
        const k = Math.sin(Math.min(1, t * 1.3) * Math.PI * 0.5);
        extraJumpY = t < 0.45 ? Math.sin((t / 0.45) * Math.PI) * 0.20 : 0;
        Object.assign(tl, { x: -0.34 * k - 0.08, y: 0.26 * k, z: -0.52, rx: 1.02 * k, ry: 0.25, rz: 0.85 * k, wrx: -0.35, wrz: 0 });
        Object.assign(tr, { x: 0.42 * k, y: -0.30 * k, z: -0.44, rx: -0.35 * k, ry: -0.38, rz: -1.12 * k, wrx: -0.35, wrz: 0 });
        Object.assign(tcam, { x: 0.08 * k, y: 0.04 * k - 0.08, pitch: 0.06 * k, roll: 0.10 * k });
        Object.assign(tav, {
          torsoX: -0.20 * k, torsoY: -0.52 * k, torsoZ: 0.24 * k,
          lShX: 2.86 * k + 0.5, lShZ: -0.68 * k, lElX: 0.08,
          rShX: 0.72, rShZ: 1.25 * k, rElX: 0.10,
          lHipX: 0.68 * k, lHipZ: -0.30, lKneeX: -1.12 * k,
          rHipX: -0.22 * k, rHipZ: 0.30, rKneeX: -0.22 * k,
          bodyDrop: -0.14 * k,
        });
      }
      trailActive = true;
      trailIntensity = 1.75;
      dampSpeed = 30;
      avDampSpeed = 30;
    } else if (act === 'uo_spin') {
      // ==================== 【🌀 UO 大闪面前交替滚转 / UO グルグル (按住 T 持续在胸脸正前方交替高速滚转!)】 ====================
      // 真实地下偶像大闪转圈：双手收拢在胸前/脸前中线位置（不在身体两侧！），左右手相差 180° 在前后垂直平面做高速交替滚转，化棒交织成灼热橙光涡轮！
      controlsLegs = true;
      const phaseL = elapsed * 16.2;
      const phaseR = phaseL + Math.PI; // 精确 180° 交替滚转！
      const bounce = Math.abs(Math.sin(exactBeat * Math.PI));

      Object.assign(tl, {
        x: -0.095 + Math.cos(phaseL) * 0.025,
        y: -0.04 + Math.sin(phaseL) * 0.145,
        z: -0.47 + Math.cos(phaseL) * 0.125,
        rx: 0.38 + Math.sin(phaseL) * 0.62,
        ry: 0.24,
        rz: -0.68 + Math.cos(phaseL) * 0.24,
        wrx: -0.32 + Math.cos(phaseL) * 0.88,
        wrz: -0.22,
      });
      Object.assign(tr, {
        x: 0.095 - Math.cos(phaseR) * 0.025,
        y: -0.04 + Math.sin(phaseR) * 0.145,
        z: -0.47 + Math.cos(phaseR) * 0.125,
        rx: 0.38 + Math.sin(phaseR) * 0.62,
        ry: -0.24,
        rz: 0.68 - Math.cos(phaseR) * 0.24,
        wrx: -0.32 + Math.cos(phaseR) * 0.88,
        wrz: 0.22,
      });
      Object.assign(tcam, { x: 0, y: bounce * 0.045, pitch: 0.04, roll: Math.sin(phaseL) * 0.018 });
      // 第三人称化身：双上臂前伸并向胸前中线内收（lShZ > 0, rShZ < 0），前臂在胸脸正前方 180° 交替高速翻滚转圈！
      Object.assign(tav, {
        torsoX: -0.14 + bounce * 0.06,
        torsoY: Math.sin(phaseL) * 0.08,
        lShX: 1.58 + Math.sin(phaseL) * 0.50,
        lShY: 0.18,
        lShZ: 0.28,
        lElX: 1.08 + Math.cos(phaseL) * 0.58,
        rShX: 1.58 + Math.sin(phaseR) * 0.50,
        rShY: -0.18,
        rShZ: -0.28,
        rElX: 1.08 + Math.cos(phaseR) * 0.58,
        lHipX: 0.26 * bounce, lHipZ: -0.16, lKneeX: -0.46 * bounce,
        rHipX: 0.26 * bounce, rHipZ: 0.16, rKneeX: -0.46 * bounce,
        bodyDrop: -0.05 * bounce,
      });
      trailActive = true;
      trailIntensity = 1.95;
      dampSpeed = 40;
      avDampSpeed = 38;
    } else if (act === 'uo') {
      // ==================== 【UO 折大闪】：0~0.42s 胸前掰折咔嚓 -> 爆闪冲天双臂狂挥！ ====================
      controlsLegs = true;
      if (actTimer < 0.42) {
        const crack = Math.sin((actTimer / 0.42) * Math.PI);
        Object.assign(tl, { x: -0.09, y: -0.20, z: -0.46, rx: 0.25, ry: 0.55, rz: -0.95 - crack * 0.35, wrx: -0.3 * crack, wrz: 0 });
        Object.assign(tr, { x: 0.09, y: -0.20, z: -0.46, rx: 0.25, ry: -0.55, rz: 0.95 + crack * 0.35, wrx: -0.3 * crack, wrz: 0 });
        Object.assign(tcam, { x: 0, y: -0.10 * crack, pitch: -0.06 * crack, roll: 0 });
        Object.assign(tav, {
          torsoX: -0.24 * crack,
          lShX: 1.25, lShZ: 0.38, lElX: 1.32,
          rShX: 1.25, rShZ: -0.38, rElX: 1.32,
          lHipX: 0.42 * crack, lKneeX: -0.75 * crack,
          rHipX: 0.42 * crack, rKneeX: -0.75 * crack,
          bodyDrop: -0.08 * crack,
        });
        dampSpeed = 28;
      } else {
        const pump = sharpBeatPulse((exactBeat * 2) % 1);
        extraJumpY = pump * 0.16;
        Object.assign(tl, { x: -0.24, y: -0.06 + pump * 0.28, z: -0.44 - pump * 0.18, rx: 0.42 + pump * 0.88, ry: 0.12, rz: 0.18, wrx: -0.25 - pump * 0.88, wrz: 0 });
        Object.assign(tr, { x: 0.24, y: -0.06 + pump * 0.28, z: -0.44 - pump * 0.18, rx: 0.42 + pump * 0.88, ry: -0.12, rz: -0.18, wrx: -0.25 - pump * 0.88, wrz: 0 });
        Object.assign(tcam, { x: 0, y: pump * 0.08, pitch: 0.06 + pump * 0.03, roll: 0 });
        Object.assign(tav, {
          torsoX: -0.04 - pump * 0.14,
          lShX: 2.38 + pump * 0.68, lShZ: -0.28, lElX: 0.20 + pump * 0.35,
          rShX: 2.38 + pump * 0.68, rShZ: 0.28, rElX: 0.20 + pump * 0.35,
          lHipX: 0.25 * (1 - pump), lKneeX: -0.42 * (1 - pump),
          rHipX: 0.25 * (1 - pump), rKneeX: -0.42 * (1 - pump),
          bodyDrop: 0,
        });
        trailActive = true;
        trailIntensity = 1.6;
        dampSpeed = 26;
      }
    } else if (act === 'penlight' || act === 'call') {
      const power = act === 'call' ? 1.15 : 1.0;
      Object.assign(tl, { x: -0.26 + snap * 0.05, y: -0.26 + snap * 0.24 * power, z: -0.40 - snap * 0.14 * power, rx: -0.12 + snap * 0.85 * power, ry: 0.12, rz: 0.14 - snap * 0.16, wrx: -0.15 - snap * 0.78 * power, wrz: 0 });
      if (dualPenlight) {
        Object.assign(tr, { x: 0.26 - snap * 0.05, y: -0.26 + snap * 0.24 * power, z: -0.40 - snap * 0.14 * power, rx: -0.12 + snap * 0.85 * power, ry: -0.12, rz: -0.14 + snap * 0.16, wrx: -0.15 - snap * 0.78 * power, wrz: 0 });
      }
      tcam.y = snap * 0.05 * power;
      tcam.pitch = snap * 0.026 * power;
      Object.assign(tav, {
        torsoX: -0.06 - snap * 0.08,
        lShX: 1.75 + snap * 0.85 * power, lShZ: -0.18, lElX: 0.25 + snap * 0.45,
        rShX: dualPenlight ? 1.75 + snap * 0.85 * power : 0.35 + snap * 0.35, rShZ: 0.18, rElX: 0.25 + snap * 0.35,
      });
      trailActive = true;
      trailIntensity = 0.92;
      dampSpeed = 22;
    } else if (act === 'ochisabi') {
      const arcX = slowWave * 0.36;
      const arcY = Math.cos(slowWave * 1.1) * 0.16;
      Object.assign(tl, { x: -0.14 + arcX, y: -0.02 + arcY, z: -0.46, rx: 0.28, ry: -slowWave * 0.25, rz: -slowWave * 0.72, wrx: -0.1, wrz: -slowWave * 0.45 });
      if (dualPenlight) {
        Object.assign(tr, { x: 0.14 + arcX, y: -0.02 + arcY, z: -0.46, rx: 0.28, ry: -slowWave * 0.25, rz: -slowWave * 0.72, wrx: -0.1, wrz: -slowWave * 0.45 });
      } else {
        Object.assign(tr, { x: 0.34, y: -0.58, z: -0.35, rx: -0.3, ry: 0, rz: -0.1, wrx: 0, wrz: 0 });
      }
      tcam.roll = -slowWave * 0.032;
      tcam.x = slowWave * 0.06;
      Object.assign(tav, {
        torsoZ: -slowWave * 0.16,
        lShX: 2.68, lShZ: -slowWave * 0.72, lElX: 0.15,
        rShX: dualPenlight ? 2.68 : 0.22, rShZ: dualPenlight ? -slowWave * 0.72 : 0.12, rElX: 0.15,
      });
      trailActive = true;
      trailIntensity = 0.85;
      dampSpeed = 9;
      avDampSpeed = 9;
    } else if (act === 'kecha' || act === 'dogeza_kecha') {
      useOpenPalm = true;
      controlsLegs = act === 'dogeza_kecha';
      const altL = Math.sin(elapsed * 13.5);
      const altR = -altL;
      Object.assign(tl, { x: -0.18, y: -0.18 + altL * 0.12, z: -0.58 - Math.max(0, altL) * 0.12, rx: 0.34 + altL * 0.28, ry: 0.18, rz: -0.22, wrx: 0.48 + altL * 0.22, wrz: -0.25 });
      Object.assign(tr, { x: 0.18, y: -0.18 + altR * 0.12, z: -0.58 - Math.max(0, altR) * 0.12, rx: 0.34 + altR * 0.28, ry: -0.18, rz: 0.22, wrx: 0.48 + altR * 0.22, wrz: 0.25 });
      tcam.pitch = act === 'dogeza_kecha' ? 0.34 : 0.08 + Math.abs(altL) * 0.025;
      tcam.y = act === 'dogeza_kecha' ? -0.92 : -0.09;
      const isDogeza = act === 'dogeza_kecha';
      Object.assign(tav, {
        torsoX: isDogeza ? -0.58 : -0.28,
        lShX: 1.92 + altL * 0.42, lShZ: -0.14, lElX: 0.22 + Math.max(0, -altL) * 0.35,
        rShX: 1.92 + altR * 0.42, rShZ: 0.14, rElX: 0.22 + Math.max(0, -altR) * 0.35,
        lHipX: isDogeza ? 1.38 : 0, lKneeX: isDogeza ? -2.25 : 0,
        rHipX: isDogeza ? 1.38 : 0, rKneeX: isDogeza ? -2.25 : 0,
        bodyDrop: isDogeza ? -0.68 : 0,
      });
      dampSpeed = 22;
      avDampSpeed = 20;
    } else if (act === 'send_heart') {
      useOpenPalm = true;
      const sway = Math.sin(elapsed * 4.5);
      Object.assign(tl, { x: -0.075, y: -0.08 + Math.abs(sway) * 0.03, z: -0.52, rx: 0.26, ry: 0.38, rz: -0.84, wrx: 0.36, wrz: -0.36 });
      Object.assign(tr, { x: 0.075, y: -0.08 + Math.abs(sway) * 0.03, z: -0.52, rx: 0.26, ry: -0.38, rz: 0.84, wrx: 0.36, wrz: 0.36 });
      tcam.roll = sway * 0.03;
      Object.assign(tav, {
        torsoX: -0.06, torsoZ: sway * 0.1,
        headZ: sway * 0.14,
        lShX: 2.35, lShZ: -0.78, lElX: 1.48,
        rShX: 2.35, rShZ: 0.78, rElX: 1.48,
      });
      dampSpeed = 16;
    } else if (act === 'clap') {
      useOpenPalm = true;
      const step4 = Math.floor(exactBeat) % 4;
      const isHoo = step4 === 3;
      if (isHoo) {
        Object.assign(tl, { x: -0.34, y: 0.04, z: -0.46, rx: 0.85, ry: 0.1, rz: 0.45, wrx: 0.15, wrz: 0 });
        Object.assign(tr, { x: 0.34, y: 0.04, z: -0.46, rx: 0.85, ry: -0.1, rz: -0.45, wrx: 0.15, wrz: 0 });
        tcam.y = 0.08;
        Object.assign(tav, {
          torsoX: 0.05,
          lShX: 2.85, lShZ: -0.48, lElX: 0.18,
          rShX: 2.85, rShZ: 0.48, rElX: 0.18,
        });
      } else {
        const open = Math.abs(Math.sin(beatPhase * Math.PI));
        Object.assign(tl, { x: -0.04 - open * 0.18, y: -0.16, z: -0.48, rx: 0.22, ry: 0.42, rz: -1.35, wrx: 0.2, wrz: 0 });
        Object.assign(tr, { x: 0.04 + open * 0.18, y: -0.16, z: -0.48, rx: 0.22, ry: -0.42, rz: 1.35, wrx: 0.2, wrz: 0 });
        Object.assign(tav, {
          torsoX: -0.10,
          lShX: 1.42, lShZ: 0.22 - open * 0.42, lElX: 1.05,
          rShX: 1.42, rShZ: -0.22 + open * 0.42, rElX: 1.05,
        });
      }
      dampSpeed = 28;
      avDampSpeed = 26;
    } else if (act === 'oshijump') {
      controlsLegs = true;
      const p = clamp(actTimer / Math.max(0.35, actDuration), 0, 1);
      const reach = Math.sin(p * Math.PI);
      Object.assign(tl, { x: -0.20, y: 0.05 + reach * 0.18, z: -0.48, rx: 1.15 * reach + 0.2, ry: 0.08, rz: 0.15, wrx: -0.2, wrz: 0 });
      Object.assign(tr, { x: 0.20, y: 0.05 + reach * 0.18, z: -0.48, rx: 1.15 * reach + 0.2, ry: -0.08, rz: -0.15, wrx: -0.2, wrz: 0 });
      tcam.pitch = 0.09 * reach;
      Object.assign(tav, {
        torsoX: 0.08 * reach,
        lShX: 2.95, lShZ: -0.22, lElX: 0.12,
        rShX: 2.95, rShZ: 0.22, rElX: 0.12,
        lHipX: 0.55 * reach, lKneeX: -1.15 * reach,
        rHipX: 0.55 * reach, rKneeX: -1.15 * reach,
      });
      trailActive = true;
      trailIntensity = 1.15;
      dampSpeed = 24;
    } else if (act === 'twostep') {
      controlsLegs = true;
      const stepX = Math.sign(beatSin) * Math.pow(Math.abs(beatSin), 0.55) * 0.44;
      const bounceY = Math.abs(beatCos) * 0.16;
      const side = beatSin >= 0 ? 1 : -1;
      Object.assign(tl, { x: -0.28 + stepX * 0.22, y: -0.22 + bounceY, z: -0.42, rx: 0.28 + bounceY * 1.4, ry: 0, rz: 0.30, wrx: -0.25, wrz: 0 });
      Object.assign(tr, { x: 0.28 + stepX * 0.22, y: -0.22 + bounceY, z: -0.42, rx: 0.28 + bounceY * 1.4, ry: 0, rz: -0.30, wrx: -0.25, wrz: 0 });
      tcam.x = stepX;
      tcam.y = bounceY;
      tcam.roll = -stepX * 0.14;
      Object.assign(tav, {
        torsoX: -0.14, torsoY: side * 0.24, torsoZ: -side * 0.14,
        lShX: 0.85 + side * 0.45, lShZ: -0.35, lElX: 1.25,
        rShX: 0.85 - side * 0.45, rShZ: 0.35, rElX: 1.25,
        lHipX: side > 0 ? 0.72 : -0.18, lHipZ: side > 0 ? -0.32 : 0.12, lKneeX: side > 0 ? -0.45 : -0.62,
        rHipX: side < 0 ? 0.72 : -0.18, rHipZ: side < 0 ? 0.32 : -0.12, rKneeX: side < 0 ? -0.45 : -0.62,
        bodyDrop: bounceY * 0.55,
      });
      trailActive = true;
      trailIntensity = 0.8;
      dampSpeed = 20;
      avDampSpeed = 22;
    } else if (act === 'compress') {
      const surge = Math.abs(Math.sin(elapsed * 7.5));
      Object.assign(tl, { x: -0.24, y: -0.22, z: -0.52 - surge * 0.10, rx: 0.18, ry: 0.25, rz: -0.45, wrx: 0.2, wrz: 0 });
      Object.assign(tr, { x: 0.24, y: -0.22, z: -0.52 - surge * 0.10, rx: 0.18, ry: -0.25, rz: 0.45, wrx: 0.2, wrz: 0 });
      tcam.pitch = -0.05 * surge;
      tcam.y = surge * 0.04;
      Object.assign(tav, {
        torsoX: -0.28 - surge * 0.12,
        lShX: 1.35 + surge * 0.35, lShZ: -0.22, lElX: 0.72,
        rShX: 1.35 + surge * 0.35, rShZ: 0.22, rElX: 0.72,
      });
      dampSpeed = 20;
    } else if (act === 'katakumi') {
      // ==================== 【🤝 肩組み（勾肩搭背横摇）】 ====================
      const sway = Math.sin(exactBeat * Math.PI * 0.5);
      const bounce = Math.abs(Math.cos(exactBeat * Math.PI * 0.5));
      useOpenPalm = true;
      Object.assign(tl, { x: -0.46 + sway * 0.12, y: -0.14 + bounce * 0.04, z: -0.34, rx: 0.12, ry: 0.45, rz: 0.95, wrx: 0, wrz: 0 });
      Object.assign(tr, { x: 0.46 + sway * 0.12, y: -0.14 + bounce * 0.04, z: -0.34, rx: 0.12, ry: -0.45, rz: -0.95, wrx: 0, wrz: 0 });
      tcam.x = sway * 0.26;
      tcam.y = bounce * 0.05;
      tcam.roll = -sway * 0.11;
      Object.assign(tav, {
        torsoX: -0.06,
        torsoZ: -sway * 0.18,
        lShX: 1.38, lShZ: -1.18, lElX: 0.42,
        rShX: 1.38, rShZ: 1.18, rElX: 0.42,
      });
      dampSpeed = 14;
      avDampSpeed = 14;
    } else if (act === 'highfive') {
      // ==================== 【✋ ハイタッチ（热情击掌沸腾）】 ====================
      useOpenPalm = true;
      const p = Math.min(1, actTimer / Math.max(0.2, actDuration));
      const slap = Math.sin(Math.min(1, p * 2.4) * Math.PI);
      const slap2 = p > 0.42 ? Math.sin(Math.min(1, (p - 0.42) * 2.4) * Math.PI) : 0;
      Object.assign(tr, { x: 0.18, y: 0.06 + slap * 0.18, z: -0.46 - slap * 0.26, rx: 0.75 + slap * 0.35, ry: -0.22, rz: -0.12, wrx: 0.3, wrz: 0 });
      Object.assign(tl, { x: -0.18, y: 0.06 + slap2 * 0.18, z: -0.46 - slap2 * 0.26, rx: 0.75 + slap2 * 0.35, ry: 0.22, rz: 0.12, wrx: 0.3, wrz: 0 });
      tcam.y = (slap + slap2) * 0.06;
      tcam.roll = (slap - slap2) * 0.08;
      Object.assign(tav, {
        torsoY: slap * 0.35 - slap2 * 0.35,
        rShX: 1.85 + slap * 0.85, rShZ: 0.38, rElX: 0.22,
        lShX: 1.85 + slap2 * 0.85, lShZ: -0.38, lElX: 0.22,
      });
      dampSpeed = 28;
      avDampSpeed = 26;
    } else if (act === 'center_aiaiai') {
      // ==================== 【🫶 名古屋式アイアイアイ（真实 6 阶段完整互动动作！）】 ====================
      const np = nagoyaPhase || 'center_point_1';
      if (np === 'open_crouch') {
        // ① 开圈推大 + 双手下压示意周围全员蹲下！
        useOpenPalm = true;
        const press = Math.sin(elapsed * 7.5);
        Object.assign(tl, { x: -0.34, y: -0.18 + press * 0.10, z: -0.52, rx: -0.15 + press * 0.22, ry: 0.25, rz: 0.45, wrx: 0.55, wrz: 0 });
        Object.assign(tr, { x: 0.34, y: -0.18 + press * 0.10, z: -0.52, rx: -0.15 + press * 0.22, ry: -0.25, rz: -0.45, wrx: 0.55, wrz: 0 });
        Object.assign(tcam, { x: 0, y: -0.05 + press * 0.03, pitch: -0.05, roll: 0 });
        Object.assign(tav, {
          torsoX: -0.18,
          lShX: 1.25 + press * 0.32, lShZ: -0.78, lElX: 0.35,
          rShX: 1.25 + press * 0.32, rShZ: 0.78, rElX: 0.35,
        });
      } else if (np === 'center_point_1' || np === 'push_and_center_2') {
        // ② & ⑤ 圈中心双手笔直向上指天（両手人差し指上げ）节拍高喊「アイ！アイ！アイ！アイ！」
        useBothPoint = true;
        const pump = Math.pow(Math.max(0, Math.sin(elapsed * 8.2)), 0.75);
        extraJumpY = pump * 0.26;
        Object.assign(tl, { x: -0.18, y: 0.18 + pump * 0.12, z: -0.46, rx: 1.22 + pump * 0.18, ry: 0.04, rz: 0.06, wrx: 0.12, wrz: 0 });
        Object.assign(tr, { x: 0.18, y: 0.18 + pump * 0.12, z: -0.46, rx: 1.22 + pump * 0.18, ry: -0.04, rz: -0.06, wrx: 0.12, wrz: 0 });
        Object.assign(tcam, { x: 0, y: pump * 0.08, pitch: 0.14 + pump * 0.04, roll: 0 });
        Object.assign(tav, {
          torsoX: 0.06,
          lShX: 3.04 + pump * 0.08, lShZ: -0.12, lElX: 0.04,
          rShX: 3.04 + pump * 0.08, rShZ: 0.12, rElX: 0.04,
        });
      } else if (np === 'encore_rush') {
        // ④ 全员冲向圆心齐喊「アンコール！アンコール！」举拳连打！
        const pump = Math.pow(Math.max(0, Math.sin(elapsed * 9.0)), 0.8);
        extraJumpY = pump * 0.34;
        Object.assign(tl, { x: -0.22, y: 0.10 + pump * 0.16, z: -0.44, rx: 0.85 + pump * 0.38, ry: 0.08, rz: 0.14, wrx: 0, wrz: 0 });
        Object.assign(tr, { x: 0.22, y: 0.10 + pump * 0.16, z: -0.44, rx: 0.85 + pump * 0.38, ry: -0.08, rz: -0.14, wrx: 0, wrz: 0 });
        Object.assign(tcam, { x: 0, y: pump * 0.09, pitch: 0.08, roll: Math.sin(elapsed * 9) * 0.04 });
        Object.assign(tav, {
          torsoX: -0.06 + pump * 0.12,
          lShX: 2.55 + pump * 0.45, lShZ: -0.22, lElX: 0.25,
          rShX: 2.55 + pump * 0.45, rShZ: 0.22, rElX: 0.25,
        });
      } else {
        // ③ & ⑥ 外圈全员起身指天跟喊「アイ！アイ！アイ！アイ！」中心顺势高举共振！
        useBothPoint = true;
        const pump = Math.pow(Math.max(0, Math.sin(elapsed * 8.2)), 0.8);
        extraJumpY = pump * 0.22;
        Object.assign(tl, { x: -0.20, y: 0.16 + pump * 0.10, z: -0.46, rx: 1.16 + pump * 0.18, ry: 0.06, rz: 0.10, wrx: 0.1, wrz: 0 });
        Object.assign(tr, { x: 0.20, y: 0.16 + pump * 0.10, z: -0.46, rx: 1.16 + pump * 0.18, ry: -0.06, rz: -0.10, wrx: 0.1, wrz: 0 });
        Object.assign(tcam, { x: 0, y: pump * 0.06, pitch: 0.10, roll: 0 });
        Object.assign(tav, {
          torsoX: 0.04,
          lShX: 2.98, lShZ: -0.16, lElX: 0.05,
          rShX: 2.98, rShZ: 0.16, rElX: 0.05,
        });
      }
      dampSpeed = 26;
      avDampSpeed = 26;
    } else if (act === 'jizo') {
      // ==================== 【🗿 地蔵（抱臂冷静站桩 · 看周围狂沸）】 ====================
      Object.assign(tl, { x: -0.38, y: -0.62, z: -0.28, rx: -0.45, ry: 0, rz: 0, wrx: 0, wrz: 0 });
      Object.assign(tr, { x: 0.38, y: -0.62, z: -0.28, rx: -0.45, ry: 0, rz: 0, wrx: 0, wrz: 0 });
      Object.assign(tcam, { x: 0, y: 0, pitch: 0, roll: 0 });
      Object.assign(tav, {
        torsoX: 0, torsoY: 0, torsoZ: 0,
        lShX: 0.65, lShZ: 0.42, lElX: 1.55,
        rShX: 0.65, rShZ: -0.42, rElX: 1.55,
      });
      dampSpeed = 10;
      avDampSpeed = 10;
    }

    // 指数平滑阻尼更新
    for (const k of Object.keys(this.l)) {
      this.l[k] = damp(this.l[k], tl[k], dampSpeed, dt);
      this.r[k] = damp(this.r[k], tr[k], dampSpeed, dt);
    }
    this.cam.x = damp(this.cam.x, tcam.x * shakeScale, 14, dt);
    this.cam.y = damp(this.cam.y, tcam.y * shakeScale, 16, dt);
    this.cam.pitch = damp(this.cam.pitch, tcam.pitch * shakeScale, 16, dt);
    this.cam.roll = damp(this.cam.roll, tcam.roll * shakeScale, 14, dt);

    for (const k of Object.keys(this.av)) {
      this.av[k] = damp(this.av[k], tav[k], avDampSpeed, dt);
    }

    // 第一人称双臂
    if (fpRig) {
      fpRig.left.group.position.set(this.l.x, this.l.y, this.l.z);
      fpRig.left.group.rotation.set(this.l.rx, this.l.ry, this.l.rz);
      fpRig.left.wrist.rotation.set(this.l.wrx, 0, this.l.wrz);

      fpRig.right.group.position.set(this.r.x, this.r.y, this.r.z);
      fpRig.right.group.rotation.set(this.r.rx, this.r.ry, this.r.rz);
      fpRig.right.wrist.rotation.set(this.r.wrx, 0, this.r.wrz);
    }

    // 第三人称 3D 玩家化身全关节（含头部偏头！）
    if (avatar) {
      avatar.torsoPivot.rotation.set(this.av.torsoX, this.av.torsoY, this.av.torsoZ);
      if (avatar.head) avatar.head.rotation.set(this.av.headX, this.av.headY, this.av.headZ);
      avatar.leftArm.shoulder.rotation.set(this.av.lShX, this.av.lShY, this.av.lShZ);
      avatar.leftArm.elbow.rotation.set(this.av.lElX, 0, 0);
      avatar.rightArm.shoulder.rotation.set(this.av.rShX, this.av.rShY, this.av.rShZ);
      avatar.rightArm.elbow.rotation.set(this.av.rElX, 0, 0);

      if (controlsLegs) {
        avatar.leftLeg.hip.rotation.set(this.av.lHipX, 0, this.av.lHipZ);
        avatar.leftLeg.knee.rotation.x = this.av.lKneeX;
        avatar.rightLeg.hip.rotation.set(this.av.rHipX, 0, this.av.rHipZ);
        avatar.rightLeg.knee.rotation.x = this.av.rKneeX;
      }
    }

    return {
      camOffset: this.cam,
      trailActive,
      trailIntensity,
      useOpenPalm,
      useBothPoint,
      extraJumpY,
      controlsLegs,
      bodyDrop: this.av.bodyDrop,
    };
  }
}
