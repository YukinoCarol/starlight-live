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

  update({ dt, elapsed, exactBeat, beatPhase, act, actTimer = 0, actDuration = 1, isRailGrip, dualPenlight, shakeScale, fpRig, avatar }) {
    const snap = sharpBeatPulse(beatPhase);
    const slowWave = Math.sin(exactBeat * Math.PI * 0.5);
    const beatSin = Math.sin(exactBeat * Math.PI);
    const beatCos = Math.cos(exactBeat * Math.PI);

    // 第一人称默认待机
    const tl = { x: -0.30, y: -0.30, z: -0.40, rx: 0.12 + snap * 0.32, ry: 0, rz: 0.08, wrx: -snap * 0.42, wrz: 0 };
    const tr = {
      x: 0.30,
      y: dualPenlight ? -0.30 : -0.52,
      z: -0.40,
      rx: dualPenlight ? 0.12 + snap * 0.32 : -0.2,
      ry: 0,
      rz: -0.08,
      wrx: dualPenlight ? -snap * 0.42 : 0,
      wrz: 0,
    };
    const tcam = { x: 0, y: snap * 0.024, pitch: snap * 0.012, roll: 0 };

    // 第三人称默认全身待机目标
    const tav = {
      torsoX: -0.04 - snap * 0.04,
      torsoY: 0,
      torsoZ: 0,
      headX: 0.08,
      headY: 0,
      headZ: 0,
      lShX: 1.55 + snap * 0.65,
      lShY: 0,
      lShZ: -0.14,
      lElX: 0.30 + snap * 0.35,
      rShX: dualPenlight ? 1.55 + snap * 0.65 : 0.35 + snap * 0.25,
      rShY: 0,
      rShZ: 0.14,
      rElX: dualPenlight ? 0.30 + snap * 0.35 : 0.25,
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
      // ==================== 【サンダースネイク / Thunder Snake · 4段式真实雷蛇：马步交叉起手 -> 极速Z字雷蛇折返 -> 头顶蛇行 -> 终结双斩！】 ====================
      controlsLegs = true;
      const p = clamp(actTimer / Math.max(0.5, actDuration), 0, 1);

      if (p < 0.16) {
        // 起手：宽马步下蹲 + 双棒腰前交叉聚电
        const t = p / 0.16;
        Object.assign(tl, { x: 0.04, y: -0.34, z: -0.46, rx: 0.15, ry: 0.65, rz: -1.15, wrx: -0.2, wrz: 0 });
        Object.assign(tr, { x: -0.04, y: -0.34, z: -0.46, rx: 0.15, ry: -0.65, rz: 1.15, wrx: -0.2, wrz: 0 });
        Object.assign(tcam, { x: 0, y: -0.18 * t, pitch: -0.05 * t, roll: 0 });
        Object.assign(tav, {
          torsoX: -0.28 * t,
          lShX: 1.15, lShZ: 0.42 * t, lElX: 1.15 * t,
          rShX: 1.15, rShZ: -0.42 * t, rElX: 1.15 * t,
          lHipX: 0.68 * t, lHipZ: -0.26 * t, lKneeX: -1.18 * t,
          rHipX: 0.68 * t, rHipZ: 0.26 * t, rKneeX: -1.18 * t,
          bodyDrop: -0.16 * t,
        });
      } else if (p < 0.62) {
        // 主段：极速 Z 字闪电折返连劈 + 剧烈拧腰！
        const t = (p - 0.16) / 0.46;
        const zig = Math.sin(t * Math.PI * 6); // 3 次极速左右折返
        const zag = Math.cos(t * Math.PI * 12);
        Object.assign(tl, { x: -0.12 + zig * 0.42, y: -0.10 + zag * 0.26, z: -0.52 - Math.abs(zig) * 0.14, rx: 0.42 + zag * 0.65, ry: zig * 0.55, rz: -zig * 1.38, wrx: -0.55, wrz: -zig * 0.65 });
        Object.assign(tr, { x: 0.12 - zig * 0.42, y: -0.10 - zag * 0.26, z: -0.52 - Math.abs(zig) * 0.14, rx: 0.42 - zag * 0.65, ry: -zig * 0.55, rz: zig * 1.38, wrx: -0.55, wrz: zig * 0.65 });
        Object.assign(tcam, { x: zig * 0.14, y: -0.12, pitch: 0.03, roll: zig * 0.09 });
        Object.assign(tav, {
          torsoX: -0.24, torsoY: zig * 0.56, torsoZ: zig * 0.22,
          lShX: 1.88 + zag * 0.95, lShZ: -0.45 + zig * 0.98, lElX: 0.28,
          rShX: 1.88 - zag * 0.95, rShZ: 0.45 + zig * 0.98, rElX: 0.28,
          lHipX: 0.55, lHipZ: -0.28, lKneeX: -0.95,
          rHipX: 0.55, rHipZ: 0.28, rKneeX: -0.95,
          bodyDrop: -0.12,
        });
      } else if (p < 0.84) {
        // 高潮：双棒直冲头顶高速反向蛇形疾走！
        const t = (p - 0.62) / 0.22;
        const s = Math.sin(t * Math.PI * 6);
        Object.assign(tl, { x: -0.18 + s * 0.32, y: 0.18 + Math.cos(t * Math.PI * 6) * 0.12, z: -0.48, rx: 1.05, ry: s * 0.35, rz: -s * 0.95, wrx: -0.4, wrz: s * 0.5 });
        Object.assign(tr, { x: 0.18 - s * 0.32, y: 0.18 - Math.cos(t * Math.PI * 6) * 0.12, z: -0.48, rx: 1.05, ry: -s * 0.35, rz: s * 0.95, wrx: -0.4, wrz: -s * 0.5 });
        Object.assign(tcam, { x: 0, y: 0.06, pitch: 0.10, roll: s * 0.06 });
        Object.assign(tav, {
          torsoX: 0.08, torsoY: s * 0.28, torsoZ: -s * 0.14,
          lShX: 2.85, lShZ: -0.35 + s * 0.72, lElX: 0.24,
          rShX: 2.85, rShZ: 0.35 + s * 0.72, rElX: 0.24,
          lHipX: 0.22, lHipZ: -0.22, lKneeX: -0.38,
          rHipX: 0.22, rHipZ: 0.22, rKneeX: -0.38,
          bodyDrop: 0,
        });
      } else {
        // 终结技：双刃朝斜下方爆裂 V 字劈落定格！
        const t = (p - 0.84) / 0.16;
        const fin = Math.sin(Math.min(1, t * 1.4) * Math.PI * 0.5);
        Object.assign(tl, { x: -0.44 * fin, y: -0.34 * fin, z: -0.52, rx: -0.45 * fin, ry: -0.35, rz: 1.15 * fin, wrx: -0.5, wrz: 0 });
        Object.assign(tr, { x: 0.44 * fin, y: -0.34 * fin, z: -0.52, rx: -0.45 * fin, ry: 0.35, rz: -1.15 * fin, wrx: -0.5, wrz: 0 });
        Object.assign(tcam, { x: 0, y: -0.22 * fin, pitch: -0.10 * fin, roll: 0 });
        Object.assign(tav, {
          torsoX: -0.42 * fin,
          lShX: 1.05, lShZ: -1.25 * fin, lElX: 0.10,
          rShX: 1.05, rShZ: 1.25 * fin, rElX: 0.10,
          lHipX: 0.82 * fin, lHipZ: -0.32 * fin, lKneeX: -1.42 * fin,
          rHipX: 0.82 * fin, rHipZ: 0.32 * fin, rKneeX: -1.42 * fin,
          bodyDrop: -0.20 * fin,
        });
      }
      trailActive = true;
      trailIntensity = 1.6;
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
      // ==================== 【ムラマサ / Muramasa · 真实村正双刀：左侧居合纳刀 -> 一闪拔刀 -> 极速狂乱 X 字连斩 -> 残心定格！】 ====================
      controlsLegs = true;
      const p = clamp(actTimer / Math.max(0.5, actDuration), 0, 1);

      if (p < 0.18) {
        // 1. 居合纳刀下蹲（身体左转，双刀收于左腰侧！）
        const t = p / 0.18;
        Object.assign(tl, { x: -0.36, y: -0.36, z: -0.38, rx: -0.25, ry: 0.65, rz: 0.55, wrx: 0.2, wrz: 0 });
        Object.assign(tr, { x: -0.16, y: -0.34, z: -0.44, rx: -0.18, ry: 0.78, rz: 0.72, wrx: 0.2, wrz: 0 });
        Object.assign(tcam, { x: -0.14 * t, y: -0.22 * t, pitch: -0.08 * t, roll: 0.06 * t });
        Object.assign(tav, {
          torsoX: -0.38 * t, torsoY: 0.72 * t, torsoZ: 0.12 * t,
          lShX: 0.65, lShZ: -0.35, lElX: 1.45,
          rShX: 0.95, rShZ: -0.68, rElX: 1.38,
          lHipX: 0.85 * t, lHipZ: -0.22 * t, lKneeX: -1.42 * t,
          rHipX: 0.55 * t, rHipZ: 0.22 * t, rKneeX: -0.95 * t,
          bodyDrop: -0.22 * t,
        });
      } else if (p < 0.34) {
        // 2. 一闪拔刀横斩！
        const t = (p - 0.18) / 0.16;
        const cut = Math.sin(t * Math.PI * 0.5);
        Object.assign(tl, { x: -0.32 + cut * 0.55, y: -0.30 + cut * 0.45, z: -0.54, rx: 0.55, ry: 0.55 - cut * 1.25, rz: -1.35 * cut, wrx: -0.65, wrz: 0 });
        Object.assign(tr, { x: -0.12 + cut * 0.62, y: -0.26 + cut * 0.48, z: -0.56, rx: 0.65, ry: 0.65 - cut * 1.45, rz: -1.45 * cut, wrx: -0.75, wrz: 0 });
        Object.assign(tcam, { x: -0.12 + cut * 0.32, y: -0.12 + cut * 0.18, pitch: 0.05, roll: -0.10 * cut });
        Object.assign(tav, {
          torsoX: -0.22, torsoY: 0.65 - cut * 1.38, torsoZ: -0.18 * cut,
          lShX: 1.95, lShZ: -0.55 - cut * 0.65, lElX: 0.15,
          rShX: 2.15, rShZ: 0.95 * cut, rElX: 0.10,
          lHipX: 0.55, lHipZ: -0.28, lKneeX: -0.95,
          rHipX: 0.35, rHipZ: 0.28, rKneeX: -0.55,
          bodyDrop: -0.10,
        });
      } else if (p < 0.84) {
        // 3. 狂风暴雨极速 X 字双刃连斩！
        const t = (p - 0.34) / 0.50;
        const s = Math.sin(t * Math.PI * 10); // 5 次极速正反双刀交叉连斩！
        const c = Math.cos(t * Math.PI * 10);
        Object.assign(tl, { x: -0.06 + s * 0.44, y: -0.10 + s * 0.32, z: -0.54, rx: 0.45 + c * 0.45, ry: -s * 0.62, rz: -s * 1.48, wrx: -0.72, wrz: -s * 0.55 });
        Object.assign(tr, { x: 0.06 + s * 0.44, y: -0.10 - s * 0.32, z: -0.54, rx: 0.45 - c * 0.45, ry: -s * 0.62, rz: s * 1.48, wrx: -0.72, wrz: s * 0.55 });
        Object.assign(tcam, { x: s * 0.12, y: -0.08, pitch: 0.02, roll: s * 0.085 });
        Object.assign(tav, {
          torsoX: -0.24, torsoY: s * 0.62, torsoZ: s * 0.18,
          lShX: 1.92 + s * 1.05, lShZ: -0.25 - s * 1.05, lElX: 0.22,
          rShX: 1.92 - s * 1.05, rShZ: 0.25 - s * 1.05, rElX: 0.22,
          lHipX: 0.58, lHipZ: -0.30, lKneeX: -0.98,
          rHipX: 0.58, rHipZ: 0.30, rKneeX: -0.98,
          bodyDrop: -0.12,
        });
      } else {
        // 4. 残心定格（弓步右刀直指前、左刀反持后拉！）
        const t = (p - 0.84) / 0.16;
        const k = Math.sin(t * Math.PI * 0.5);
        Object.assign(tl, { x: -0.45, y: -0.24, z: -0.34, rx: -0.15, ry: -0.45, rz: 0.85, wrx: 0, wrz: 0 });
        Object.assign(tr, { x: 0.16, y: -0.08, z: -0.66, rx: 0.42, ry: -0.18, rz: -0.28, wrx: -0.35, wrz: 0 });
        Object.assign(tcam, { x: 0.06 * k, y: -0.16 * k, pitch: -0.04 * k, roll: -0.04 * k });
        Object.assign(tav, {
          torsoX: -0.28 * k, torsoY: -0.52 * k, torsoZ: 0,
          lShX: 0.85, lShZ: -1.15 * k, lElX: 0.22,
          rShX: 1.88, rShZ: 0.12, rElX: 0.06,
          lHipX: 0.72 * k, lHipZ: -0.25 * k, lKneeX: -1.18 * k,
          rHipX: -0.25 * k, rHipZ: 0.25 * k, rKneeX: -0.25 * k,
          bodyDrop: -0.16 * k,
        });
      }
      trailActive = true;
      trailIntensity = 1.7;
      dampSpeed = 30;
      avDampSpeed = 30;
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
      // ==================== 【🫶 名古屋式アイアイアイ（中心挥臂大弧横挥 + 齐跳！）】 ====================
      useOpenPalm = true;
      const aiaiWave = Math.sin(elapsed * 7.5);
      const pulse = Math.max(0, Math.sin(elapsed * 6.8));
      extraJumpY = Math.pow(pulse, 1.3) * 0.44;
      Object.assign(tl, { x: -0.22 + aiaiWave * 0.14, y: 0.14 + pulse * 0.12, z: -0.44, rx: 0.95, ry: 0.1, rz: 0.28 + aiaiWave * 0.45, wrx: 0, wrz: aiaiWave * 0.3 });
      Object.assign(tr, { x: 0.22 + aiaiWave * 0.14, y: 0.14 + pulse * 0.12, z: -0.44, rx: 0.95, ry: -0.1, rz: -0.28 + aiaiWave * 0.45, wrx: 0, wrz: aiaiWave * 0.3 });
      tcam.y = pulse * 0.08;
      tcam.roll = -aiaiWave * 0.09;
      Object.assign(tav, {
        torsoX: -0.08 + pulse * 0.1,
        torsoZ: -aiaiWave * 0.14,
        lShX: 2.65, lShZ: -0.35 + aiaiWave * 0.56, lElX: 0.16,
        rShX: 2.65, rShZ: 0.35 + aiaiWave * 0.56, rElX: 0.16,
      });
      dampSpeed = 24;
      avDampSpeed = 24;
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
      extraJumpY,
      controlsLegs,
      bodyDrop: this.av.bodyDrop,
    };
  }
}
