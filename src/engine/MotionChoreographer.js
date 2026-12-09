// 丝滑弹簧阻尼第一人称 + 第三人称全身动作编排引擎
// 为全部 19 项精选地偶动作（含新增 落ちサビ拳付 低频慢速马赛砸手 + 开肘推开肘押し）提供 1P + 3P 独立精细全身力学轨迹，彻底告别僵硬！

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

    // 第三人称全身关节平滑状态（彻底消除切动作瞬移与僵硬感！）
    this.av = {
      torsoX: 0, torsoY: 0, torsoZ: 0,
      lShX: 0.35, lShY: 0, lShZ: -0.1, lElX: 0.2,
      rShX: 0.35, rShY: 0, rShZ: 0.1, rElX: 0.2,
      lHipX: 0, lHipZ: 0, lKneeX: 0,
      rHipX: 0, rHipZ: 0, rKneeX: 0,
      bodyDrop: 0,
    };

    // 落ちサビ拳付 低频慢跳重锤砸手节拍状态
    this.kobushiCycleIdx = -1;
    this.onKobushiSlam = null;
  }

  update({ dt, elapsed, exactBeat, beatPhase, act, actTimer = 0, actDuration = 1, isRailGrip, dualPenlight, shakeScale, fpRig, avatar }) {
    const snap = sharpBeatPulse(beatPhase);
    const halfPhase = (exactBeat * 0.5) % 1;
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
    let dampSpeed = 15;
    let avDampSpeed = 16;

    if (isRailGrip && act !== 'ochi_kobushi' && act !== 'elbow_push') {
      // 最前栏杆紧握
      Object.assign(tl, { x: -0.25, y: -0.25, z: -0.50, rx: -0.24, ry: 0.05, rz: 0.08, wrx: 0.25, wrz: 0 });
      Object.assign(tr, { x: 0.25, y: -0.25, z: -0.50, rx: -0.24, ry: -0.05, rz: -0.08, wrx: 0.25, wrz: 0 });
      Object.assign(tcam, { x: 0, y: snap * 0.032, pitch: snap * 0.018, roll: 0 });
      Object.assign(tav, {
        torsoX: -0.14,
        lShX: 1.18, lShZ: -0.05, lElX: 0.18,
        rShX: 1.18, rShZ: 0.05, rElX: 0.18,
      });
    } else if (act === 'ochi_kobushi') {
      // ==================== 【落ちサビ・拳振り下ろし（片手柵・低频慢跳砸拳）】 ====================
      // 左手死死握住最前栏杆借力支撑，右手握拳按低频半拍律动「深蹲蓄拳 -> 沉重慢跳滞空 -> 重拳狠砸前下方（拳振り下ろし）」！
      controlsLegs = true;
      const cyclePos = exactBeat * 0.42;
      const p = ((cyclePos % 1) + 1) % 1;
      const cycleNum = Math.floor(cyclePos);

      // 左手全程紧握前方栏杆（随身体起伏微微反向压杆，还原真实单手撑杆感！）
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
        // 阶段 1 (0 ~ 0.26)：左手压杆深蹲沉重心，右手单拳高收至耳侧蓄势
        const t = Math.sin((p / 0.26) * Math.PI * 0.5);
        setLeftRailHold(0, t);
        Object.assign(tr, { x: 0.25, y: -0.06 + t * 0.28, z: -0.32, rx: 0.72 + t * 0.75, ry: -0.20, rz: -0.22, wrx: 0.18, wrz: 0 });
        Object.assign(tcam, { x: 0, y: -0.22 * t, pitch: 0.08 * t, roll: 0.035 * t });
        Object.assign(tav, {
          torsoX: -0.18 * t, torsoY: -0.24 * t, torsoZ: 0.06 * t,
          lShX: 1.24 + t * 0.22, lShZ: -0.06, lElX: 0.32 + t * 0.35, // 左手死握栏杆！
          rShX: 2.25 + t * 0.85, rShZ: 0.26, rElX: 1.02, // 右拳高蓄！
          lHipX: 0.86 * t, lKneeX: -1.46 * t,
          rHipX: 0.86 * t, rKneeX: -1.46 * t,
          bodyDrop: -0.22 * t,
        });
        dampSpeed = 15;
        avDampSpeed = 15;
      } else if (p < 0.58) {
        // 阶段 2 (0.26 ~ 0.58)：左手借栏杆发力慢跳滞空（溜めジャン），右拳直冲天空最高点！
        const t = (p - 0.26) / 0.32;
        const arc = Math.sin(t * Math.PI * 0.82);
        extraJumpY = arc * 0.72;
        setLeftRailHold(arc, 0);
        Object.assign(tr, { x: 0.19, y: 0.24 + arc * 0.14, z: -0.36, rx: 1.58, ry: -0.14, rz: -0.14, wrx: 0.22, wrz: 0 });
        Object.assign(tcam, { x: 0, y: 0.08 * arc, pitch: 0.11 * arc, roll: -0.025 });
        Object.assign(tav, {
          torsoX: 0.08 * arc, torsoY: -0.26 * arc, torsoZ: 0.06,
          lShX: 1.12 - arc * 0.42, lShZ: -0.08, lElX: 0.16, // 左手仍扣在栏杆上向下支撑！
          rShX: 3.08, rShZ: 0.18, rElX: 0.35, // 右拳笔直举向高空！
          lHipX: 0.42 * arc, lKneeX: -0.88 * arc,
          rHipX: 0.38 * arc, rKneeX: -0.82 * arc,
          bodyDrop: 0,
        });
        dampSpeed = 18;
        avDampSpeed = 18;
      } else if (p < 0.80) {
        // 阶段 3 (0.58 ~ 0.80)：右手单拳爆裂砸下（拳振り下ろし）！左手紧抓栏杆稳住前冲反作用力！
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
          lShX: 1.18, lShZ: -0.06, lElX: 0.28 + slam * 0.25, // 左手牢牢抓紧栏杆！
          rShX: 1.48 - slam * 0.72, rShZ: 0.12, rElX: 0.12, // 右拳重锤砸下！
          lHipX: 0.52 * slam, lKneeX: -0.92 * slam,
          rHipX: 0.52 * slam, rKneeX: -0.92 * slam,
          bodyDrop: -0.14 * slam,
        });
        dampSpeed = 30;
        avDampSpeed = 28;
      } else {
        // 阶段 4 (0.80 ~ 1.00)：砸拳定格余韵，左手继续握杆，右手回吸准备下一击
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
      // ==================== 【开肘推开 / 肘押し】：收肘蓄力 -> 双肘暴烈外展前顶开道！ ====================
      controlsLegs = true;
      const p = clamp(actTimer / Math.max(0.2, actDuration), 0, 1);
      if (p < 0.24) {
        // 收臂护胸蓄势
        const t = p / 0.24;
        Object.assign(tl, { x: -0.14, y: -0.22, z: -0.44, rx: 0.22, ry: 0.65 * t, rz: -1.15 * t, wrx: 0.2, wrz: 0 });
        Object.assign(tr, { x: 0.14, y: -0.22, z: -0.44, rx: 0.22, ry: -0.65 * t, rz: 1.15 * t, wrx: 0.2, wrz: 0 });
        Object.assign(tcam, { x: 0, y: -0.08 * t, pitch: -0.04 * t, roll: 0 });
        Object.assign(tav, {
          torsoX: -0.18 * t, torsoY: 0, torsoZ: 0,
          lShX: 1.15, lShZ: -0.55 * t, lElX: 1.45 * t,
          rShX: 1.15, rShZ: 0.55 * t, rElX: 1.45 * t,
          lHipX: 0.35 * t, lKneeX: -0.55 * t,
          rHipX: 0.35 * t, rKneeX: -0.55 * t,
          bodyDrop: -0.08 * t,
        });
        dampSpeed = 30;
        avDampSpeed = 28;
      } else {
        // 双肘猛烈向两侧横向架开 + 沉肩向前硬顶开道！
        const t = (p - 0.24) / 0.76;
        const flare = Math.sin(Math.min(1, t * 1.4) * Math.PI);
        Object.assign(tl, {
          x: -0.22 - flare * 0.38,
          y: -0.18 + flare * 0.05,
          z: -0.52 - flare * 0.14,
          rx: 0.18,
          ry: 0.35 - flare * 0.85,
          rz: -1.35 * flare,
          wrx: 0.1,
          wrz: 0,
        });
        Object.assign(tr, {
          x: 0.22 + flare * 0.38,
          y: -0.18 + flare * 0.05,
          z: -0.52 - flare * 0.14,
          rx: 0.18,
          ry: -0.35 + flare * 0.85,
          rz: 1.35 * flare,
          wrx: 0.1,
          wrz: 0,
        });
        Object.assign(tcam, { x: 0, y: -0.06 * flare, pitch: -0.07 * flare, roll: Math.sin(t * Math.PI * 2) * 0.07 });
        Object.assign(tav, {
          torsoX: -0.32 * flare, torsoY: Math.sin(t * Math.PI * 2) * 0.22, torsoZ: 0,
          lShX: 1.45 * flare + 0.3, lShY: -0.45 * flare, lShZ: -1.38 * flare, lElX: 1.55 * flare,
          rShX: 1.45 * flare + 0.3, rShY: 0.45 * flare, rShZ: 1.38 * flare, rElX: 1.55 * flare,
          lHipX: 0.45 * flare, lKneeX: -0.65 * flare,
          rHipX: -0.25 * flare, rKneeX: -0.35 * flare,
          bodyDrop: -0.10 * flare,
        });
        dampSpeed = 32;
        avDampSpeed = 30;
      }
    } else if (act === 'uo') {
      // ==================== 【UO 折大闪】：0~0.38s 胸前双手掰折咔嚓 -> 爆闪冲天狂挥！ ====================
      if (actTimer < 0.38) {
        const crack = Math.sin((actTimer / 0.38) * Math.PI);
        Object.assign(tl, { x: -0.09, y: -0.20, z: -0.46, rx: 0.25, ry: 0.55, rz: -0.95 - crack * 0.35, wrx: -0.3 * crack, wrz: 0 });
        Object.assign(tr, { x: 0.09, y: -0.20, z: -0.46, rx: 0.25, ry: -0.55, rz: 0.95 + crack * 0.35, wrx: -0.3 * crack, wrz: 0 });
        Object.assign(tcam, { x: 0, y: -0.06 * crack, pitch: -0.05 * crack, roll: 0 });
        Object.assign(tav, {
          torsoX: -0.20 * crack,
          lShX: 1.25, lShZ: 0.35, lElX: 1.25,
          rShX: 1.25, rShZ: -0.35, rElX: 1.25,
        });
        dampSpeed = 28;
      } else {
        const pump = sharpBeatPulse((exactBeat * 2) % 1);
        Object.assign(tl, { x: -0.24, y: -0.10 + pump * 0.28, z: -0.44 - pump * 0.16, rx: 0.35 + pump * 0.85, ry: 0.12, rz: 0.18, wrx: -0.25 - pump * 0.85, wrz: 0 });
        Object.assign(tr, { x: 0.24, y: -0.10 + pump * 0.28, z: -0.44 - pump * 0.16, rx: 0.35 + pump * 0.85, ry: -0.12, rz: -0.18, wrx: -0.25 - pump * 0.85, wrz: 0 });
        Object.assign(tcam, { x: 0, y: pump * 0.07, pitch: 0.05 + pump * 0.03, roll: 0 });
        Object.assign(tav, {
          torsoX: -0.05 - pump * 0.12,
          lShX: 2.35 + pump * 0.65, lShZ: -0.28, lElX: 0.22 + pump * 0.35,
          rShX: 2.35 + pump * 0.65, rShZ: 0.28, rElX: 0.22 + pump * 0.35,
        });
        trailActive = true;
        trailIntensity = 1.45;
        dampSpeed = 26;
      }
    } else if (act === 'penlight' || act === 'call') {
      const power = act === 'call' ? 1.15 : 1.0;
      Object.assign(tl, {
        x: -0.26 + snap * 0.05,
        y: -0.26 + snap * 0.24 * power,
        z: -0.40 - snap * 0.14 * power,
        rx: -0.12 + snap * 0.85 * power,
        ry: 0.12,
        rz: 0.14 - snap * 0.16,
        wrx: -0.15 - snap * 0.78 * power,
        wrz: 0,
      });
      if (dualPenlight) {
        Object.assign(tr, {
          x: 0.26 - snap * 0.05,
          y: -0.26 + snap * 0.24 * power,
          z: -0.40 - snap * 0.14 * power,
          rx: -0.12 + snap * 0.85 * power,
          ry: -0.12,
          rz: -0.14 + snap * 0.16,
          wrx: -0.15 - snap * 0.78 * power,
          wrz: 0,
        });
      }
      tcam.y = snap * 0.05 * power;
      tcam.pitch = snap * 0.026 * power;
      Object.assign(tav, {
        torsoX: -0.06 - snap * 0.08,
        lShX: 1.75 + snap * 0.85 * power, lShZ: -0.18, lElX: 0.25 + snap * 0.45,
        rShX: dualPenlight ? 1.75 + snap * 0.85 * power : 0.35 + snap * 0.35, rShZ: 0.18, rElX: 0.25 + snap * 0.35,
      });
      trailActive = true;
      trailIntensity = 0.88;
      dampSpeed = 22;
    } else if (act === 'ochisabi') {
      // 【落ちサビ慢挥】：高举过顶的温柔大彩虹钟摆横扫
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
      trailIntensity = 0.78;
      dampSpeed = 9;
      avDampSpeed = 9;
    } else if (act === 'kecha' || act === 'dogeza_kecha') {
      // 【ケチャ / 土下座ケチャ】：裸手张开掌心交替捧向本命（含跪地低机位）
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
      // 【♡ 比心】：双手于胸前/头顶拼出清晰爱心 + 甜蜜左右微晃
      useOpenPalm = true;
      const sway = Math.sin(elapsed * 4.5);
      Object.assign(tl, { x: -0.075, y: -0.08 + Math.abs(sway) * 0.03, z: -0.52, rx: 0.26, ry: 0.38, rz: -0.84, wrx: 0.36, wrz: -0.36 });
      Object.assign(tr, { x: 0.075, y: -0.08 + Math.abs(sway) * 0.03, z: -0.52, rx: 0.26, ry: -0.38, rz: 0.84, wrx: 0.36, wrz: 0.36 });
      tcam.roll = sway * 0.03;
      Object.assign(tav, {
        torsoX: -0.06, torsoZ: sway * 0.1,
        lShX: 2.35, lShZ: -0.78, lElX: 1.48,
        rShX: 2.35, rShZ: 0.78, rElX: 1.48,
      });
      dampSpeed = 16;
    } else if (act === 'furicopy') {
      // 【振りコピ】：四拍甜美偶像翻跳（左右摇摆 + 弹跳屈膝 + 交替高举/比脸手势！）
      useOpenPalm = true;
      controlsLegs = true;
      const step4 = Math.floor(exactBeat) % 4;
      const bPop = Math.abs(beatSin);
      Object.assign(tl, { x: -0.26, y: -0.18 + beatSin * 0.1, z: -0.44, rx: 0.30, ry: 0.12, rz: 0.28 + beatSin * 0.32, wrx: -0.2, wrz: beatSin * 0.35 });
      if (step4 === 0 || step4 === 2) {
        Object.assign(tr, { x: 0.18, y: -0.10, z: -0.48, rx: 0.52, ry: -0.35, rz: 0.55, wrx: 0.42, wrz: 0.32 });
      } else {
        Object.assign(tr, { x: 0.34, y: -0.04, z: -0.46, rx: 0.72, ry: 0.22, rz: -0.45, wrx: 0.38, wrz: -0.42 });
      }
      tcam.roll = beatSin * 0.045;
      tcam.y = bPop * 0.05;
      const isEven = step4 % 2 === 0;
      Object.assign(tav, {
        torsoX: -0.08, torsoY: beatSin * 0.22, torsoZ: beatSin * 0.14,
        lShX: isEven ? 2.15 : 1.35, lShZ: isEven ? -0.52 : -0.18, lElX: isEven ? 0.35 : 0.95,
        rShX: isEven ? 1.45 : 2.55, rShZ: isEven ? 0.25 : 0.62, rElX: isEven ? 1.15 : 0.28,
        lHipX: 0.28 * bPop, lKneeX: -0.48 * bPop,
        rHipX: 0.28 * (1 - bPop), rKneeX: -0.48 * (1 - bPop),
        bodyDrop: -0.05 * bPop,
      });
      trailActive = true;
      trailIntensity = 0.58;
      dampSpeed = 18;
    } else if (act === 'clap') {
      // 【PPPH クラップ】：真实 3+1 拍节奏（1-2-3 胸前清脆击掌 -> 第 4 拍双臂大张高举 "Hoo!"）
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
      // 【推しジャン】：单发爆发直跳 + 双臂高举伸向舞台本命！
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
      trailIntensity = 1.1;
      dampSpeed = 24;
    } else if (act === 'twostep') {
      // 【ツーステ / Two-Step】：1P 清脆左右滑步弹跳 + 3P 真实左右交替踢腿交叉步！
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
      trailIntensity = 0.75;
      dampSpeed = 20;
      avDampSpeed = 22;
    } else if (act === 'thundersnake') {
      // 【サンダースネイク】：低位交叉 -> 极速 Z 字折返光刃（1P + 3P 全身扭腰挥斩！）
      const t = elapsed * 11;
      const zig = Math.sin(t);
      const zag = Math.cos(t * 2);
      Object.assign(tl, { x: -0.16 + zig * 0.34, y: -0.14 + zag * 0.22, z: -0.48 - Math.abs(zig) * 0.12, rx: 0.35 + zag * 0.5, ry: zig * 0.4, rz: -zig * 1.15, wrx: -0.45, wrz: -zig * 0.6 });
      Object.assign(tr, { x: 0.16 - zig * 0.34, y: -0.14 - zag * 0.22, z: -0.48 - Math.abs(zig) * 0.12, rx: 0.35 - zag * 0.5, ry: -zig * 0.4, rz: zig * 1.15, wrx: -0.45, wrz: zig * 0.6 });
      tcam.roll = zig * 0.055;
      Object.assign(tav, {
        torsoX: -0.16, torsoY: zig * 0.38, torsoZ: zig * 0.15,
        lShX: 1.85 + zag * 0.85, lShZ: -0.55 + zig * 0.75, lElX: 0.35,
        rShX: 1.85 - zag * 0.85, rShZ: 0.55 + zig * 0.75, rElX: 0.35,
      });
      trailActive = true;
      trailIntensity = 1.3;
      dampSpeed = 24;
      avDampSpeed = 24;
    } else if (act === 'romance') {
      // 【ロマンス】：经典副歌左右交替斜上方大弧推棒！
      const side = Math.sin(exactBeat * Math.PI);
      const thrust = Math.abs(side);
      const dir = side >= 0 ? 1 : -1;
      Object.assign(tl, { x: -0.18 + dir * 0.22, y: -0.22 + thrust * 0.34, z: -0.44 - thrust * 0.18, rx: 0.2 + thrust * 0.65, ry: dir * 0.35, rz: -dir * 0.68, wrx: -thrust * 0.55, wrz: -dir * 0.3 });
      Object.assign(tr, { x: 0.18 + dir * 0.22, y: -0.22 + thrust * 0.34, z: -0.44 - thrust * 0.18, rx: 0.2 + thrust * 0.65, ry: dir * 0.35, rz: -dir * 0.68, wrx: -thrust * 0.55, wrz: -dir * 0.3 });
      tcam.roll = -dir * 0.055;
      tcam.y = thrust * 0.08;
      Object.assign(tav, {
        torsoX: -0.12, torsoY: -dir * 0.32 * thrust, torsoZ: -dir * 0.18 * thrust,
        lShX: 1.55 + thrust * 1.15, lShZ: -dir * 0.58 * thrust - 0.1, lElX: 0.22,
        rShX: 1.55 + thrust * 1.15, rShZ: -dir * 0.58 * thrust + 0.1, rElX: 0.22,
      });
      trailActive = true;
      trailIntensity = 1.2;
      dampSpeed = 22;
      avDampSpeed = 22;
    } else if (act === 'oad') {
      // 【OAD 海豚弧】：深蹲下捞 -> 海豚跃起向前上方划出巨弧（含全身下蹲起伏！）
      controlsLegs = true;
      const angle = halfPhase * Math.PI * 2;
      const scoopY = -Math.cos(angle) * 0.28 - 0.12;
      const scoopZ = -0.42 - Math.sin(angle) * 0.22;
      const squat = Math.max(0, Math.cos(angle));
      Object.assign(tl, { x: -0.26, y: scoopY, z: scoopZ, rx: Math.sin(angle) * 0.95, ry: 0, rz: 0.18, wrx: -0.4, wrz: 0 });
      Object.assign(tr, { x: 0.26, y: scoopY, z: scoopZ, rx: Math.sin(angle) * 0.95, ry: 0, rz: -0.18, wrx: -0.4, wrz: 0 });
      tcam.y = scoopY * 0.35;
      Object.assign(tav, {
        torsoX: -0.35 * squat + 0.15 * (1 - squat),
        lShX: 1.65 - Math.cos(angle) * 1.25, lShZ: -0.24, lElX: 0.25,
        rShX: 1.65 - Math.cos(angle) * 1.25, rShZ: 0.24, rElX: 0.25,
        lHipX: 0.72 * squat, lKneeX: -1.25 * squat,
        rHipX: 0.72 * squat, rKneeX: -1.25 * squat,
        bodyDrop: -0.18 * squat,
      });
      trailActive = true;
      trailIntensity = 1.15;
      dampSpeed = 20;
      avDampSpeed = 20;
    } else if (act === 'rosario') {
      // 【ロザリオ】：凌空竖劈 -> 横向十字大展开！
      const phase4 = (elapsed * 2.2) % 2;
      if (phase4 < 1) {
        const v = Math.cos(phase4 * Math.PI);
        Object.assign(tl, { x: -0.06, y: -0.05 + v * 0.28, z: -0.52, rx: 0.3, ry: 0, rz: 0.05, wrx: -0.3, wrz: 0 });
        Object.assign(tr, { x: 0.06, y: -0.05 + v * 0.28, z: -0.52, rx: 0.3, ry: 0, rz: -0.05, wrx: -0.3, wrz: 0 });
        Object.assign(tav, {
          torsoX: -0.16 * (1 - v),
          lShX: 1.95 + v * 1.05, lShZ: 0.12, lElX: 0.15,
          rShX: 1.95 + v * 1.05, rShZ: -0.12, rElX: 0.15,
        });
      } else {
        const h = phase4 - 1;
        Object.assign(tl, { x: -0.04 - h * 0.42, y: -0.08, z: -0.52, rx: 0.25, ry: 0.3, rz: 1.1, wrx: -0.2, wrz: 0.4 });
        Object.assign(tr, { x: 0.04 + h * 0.42, y: -0.08, z: -0.52, rx: 0.25, ry: -0.3, rz: -1.1, wrx: -0.2, wrz: -0.4 });
        Object.assign(tav, {
          torsoX: 0.08 * h,
          lShX: 1.65, lShZ: -0.15 - h * 1.25, lElX: 0.12,
          rShX: 1.65, rShZ: 0.15 + h * 1.25, rElX: 0.12,
        });
      }
      trailActive = true;
      trailIntensity = 1.32;
      dampSpeed = 24;
      avDampSpeed = 24;
    } else if (act === 'amaterasu') {
      // 【アマテラス】：头顶双棒反旋烈日大光轮！
      const a = elapsed * 10.5;
      Object.assign(tl, { x: -0.1 + Math.cos(a) * 0.34, y: -0.04 + Math.sin(a) * 0.28, z: -0.5, rx: 0.35, ry: 0, rz: a * 0.3, wrx: -0.4, wrz: 0 });
      Object.assign(tr, { x: 0.1 - Math.cos(a) * 0.34, y: -0.04 + Math.sin(a) * 0.28, z: -0.5, rx: 0.35, ry: 0, rz: -a * 0.3, wrx: -0.4, wrz: 0 });
      tcam.pitch = 0.07;
      Object.assign(tav, {
        torsoX: 0.10,
        lShX: 2.55 + Math.sin(a) * 0.55, lShZ: -0.55 - Math.cos(a) * 0.65, lElX: 0.28,
        rShX: 2.55 + Math.sin(a) * 0.55, rShZ: 0.55 + Math.cos(a) * 0.65, rElX: 0.28,
      });
      trailActive = true;
      trailIntensity = 1.38;
      dampSpeed = 26;
      avDampSpeed = 26;
    } else if (act === 'muramasa') {
      // 【ムラマサ】：极速交替 X 字双刃连斩！
      const s = Math.sin(elapsed * 16);
      Object.assign(tl, { x: -0.08 + s * 0.36, y: -0.14 + s * 0.26, z: -0.52, rx: 0.4, ry: -s * 0.5, rz: -s * 1.3, wrx: -0.6, wrz: -s * 0.5 });
      Object.assign(tr, { x: 0.08 + s * 0.36, y: -0.14 - s * 0.26, z: -0.52, rx: 0.4, ry: -s * 0.5, rz: s * 1.3, wrx: -0.6, wrz: s * 0.5 });
      tcam.roll = s * 0.065;
      Object.assign(tav, {
        torsoX: -0.18, torsoY: s * 0.42, torsoZ: s * 0.14,
        lShX: 1.95 + s * 0.95, lShZ: -0.25 - s * 0.85, lElX: 0.30,
        rShX: 1.95 - s * 0.95, rShZ: 0.25 - s * 0.85, rElX: 0.30,
      });
      trailActive = true;
      trailIntensity = 1.4;
      dampSpeed = 28;
      avDampSpeed = 28;
    } else if (act === 'compress') {
      // 【圧縮】：身体前倾双臂护胸前推，随人浪向前挤压！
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
    } else if (act === 'jizo') {
      // 【地蔵】：双手自然垂直紧贴裤缝，稳如磐石零晃动
      Object.assign(tl, { x: -0.36, y: -0.60, z: -0.30, rx: -0.45, ry: 0, rz: 0, wrx: 0, wrz: 0 });
      Object.assign(tr, { x: 0.36, y: -0.60, z: -0.30, rx: -0.45, ry: 0, rz: 0, wrx: 0, wrz: 0 });
      Object.assign(tcam, { x: 0, y: 0, pitch: 0, roll: 0 });
      Object.assign(tav, {
        torsoX: 0, torsoY: 0, torsoZ: 0,
        lShX: 0.02, lShZ: -0.04, lElX: 0.04,
        rShX: 0.02, rShZ: 0.04, rElX: 0.04,
      });
      dampSpeed = 10;
      avDampSpeed = 10;
    }

    // 指数平滑阻尼更新（1P + 摄像机 + 3P 全身关节！）
    for (const k of Object.keys(this.l)) {
      this.l[k] = damp(this.l[k], tl[k], dampSpeed, dt);
      this.r[k] = damp(this.r[k], tr[k], dampSpeed, dt);
    }
    this.cam.x = damp(this.cam.x, tcam.x * shakeScale, 13, dt);
    this.cam.y = damp(this.cam.y, tcam.y * shakeScale, 15, dt);
    this.cam.pitch = damp(this.cam.pitch, tcam.pitch * shakeScale, 15, dt);
    this.cam.roll = damp(this.cam.roll, tcam.roll * shakeScale, 13, dt);

    for (const k of Object.keys(this.av)) {
      this.av[k] = damp(this.av[k], tav[k], avDampSpeed, dt);
    }

    // 应用到第一人称双臂 + 独立手腕
    if (fpRig) {
      fpRig.left.group.position.set(this.l.x, this.l.y, this.l.z);
      fpRig.left.group.rotation.set(this.l.rx, this.l.ry, this.l.rz);
      fpRig.left.wrist.rotation.set(this.l.wrx, 0, this.l.wrz);

      fpRig.right.group.position.set(this.r.x, this.r.y, this.r.z);
      fpRig.right.group.rotation.set(this.r.rx, this.r.ry, this.r.rz);
      fpRig.right.wrist.rotation.set(this.r.wrx, 0, this.r.wrz);
    }

    // 应用到第三人称 3D 玩家化身（全关节平滑阻尼，零僵硬！）
    if (avatar) {
      avatar.torsoPivot.rotation.set(this.av.torsoX, this.av.torsoY, this.av.torsoZ);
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
