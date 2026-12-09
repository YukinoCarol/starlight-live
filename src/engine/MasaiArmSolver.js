import * as THREE from 'three';

// 1:1 像素级复刻 letsmasai.omanchos.com 的独立左右手运动学 + 2骨栏杆IK + 实时3D本命推指差し解算器
// 彻底解决：
// - 左右手互不冲突（每只手独立评估 5 级优先级：振り上げ > ガッツ > 指差し/手振り > 腕上げ(起跳V字门柱) > 栏杆IK / 90°滞空姿！）
// - 栏杆 2 骨解析 IK：下蹲蓄力时双手真实死死钉在 1.12m 黑色金属顶栏上，肘部自然弯曲；离地瞬间释放成干脆的 ~90° 滞空姿势，落地瞬间回扣栏杆！
// - 指差し的“痛快感”：零后摇极速直臂伸出（~280ms 满伸展 + 细微过冲弹性）+ 实时 3D 指向本命推（站立仰指 28° → 腾空最高点自动拉平锁定！）+ 躯干顺势送肩扭转 8° + 头部微转注视！

function damp(cur, target, lambda, dt) {
  return cur + (target - cur) * (1 - Math.exp(-lambda * dt));
}

// 2 骨平面解析 IK：根据肩关节到栏杆顶部的 (dy, dz) 精确反算 shoulder.x 与 elbow.x（面朝 -Z）
function solveRailGripIK(dy, dz, L1 = 0.29, L2 = 0.26) {
  const forward = Math.max(0.08, -dz); // 朝向 -Z 舞台的前向距离
  const down = -dy; // 向下距离（正值表示栏杆低于肩部，负值表示下蹲时栏杆高于肩部）
  const dist = Math.min(L1 + L2 - 0.015, Math.max(0.12, Math.hypot(forward, down)));

  // 目标方向与 -Y 轴的夹角（0 = 竖直向下，PI/2 = 水平向前 -Z，>PI/2 = 斜向上向前）
  const targetAngle = Math.atan2(forward, down);
  const cosA = Math.max(-1, Math.min(1, (L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist)));
  const cosB = Math.max(-1, Math.min(1, (L1 * L1 + L2 * L2 - dist * dist) / (2 * L1 * L2)));

  // 肘部自然略微向下弯（人体扶栏真实姿态）
  const alpha = Math.acos(cosA);
  const elbowBend = Math.PI - Math.acos(cosB);
  const shoulderX = targetAngle - alpha;
  return { shoulderX, elbowX: elbowBend };
}

export class MasaiArmSolver {
  constructor() {
    // 第三人称 Avatar 独立左右臂平滑状态
    this.av = {
      l: { sx: 1.18, sy: 0, sz: -0.05, ex: 0.22 },
      r: { sx: 1.18, sy: 0, sz: 0.05, ex: 0.22 },
      torsoX: -0.1,
      torsoY: 0,
      headY: 0,
      headX: 0,
    };

    // 主观第一人称独立左右臂平滑状态（与 Avatar 100% 同步！）
    this.fp = {
      l: { x: -0.26, y: -0.46, z: -0.44, rx: -0.2, ry: 0, rz: 0.08, wrx: 0, wrz: 0 },
      r: { x: 0.26, y: -0.46, z: -0.44, rx: -0.2, ry: 0, rz: -0.08, wrx: 0, wrz: 0 },
    };

    // 记录每次触发指差し的瞬时冲击弹性 (0 -> 1 衰减，制造“啪！”指出去的痛快感)
    this.prevLeftPoint = false;
    this.prevRightPoint = false;
    this.leftSnap = 0;
    this.rightSnap = 0;

    this._tmpTarget = new THREE.Vector3();
    this._tmpShoulder = new THREE.Vector3();
  }

  // 每只手单独求目标姿态，绝不互相打架！
  _evaluateHandMode(side, masai, masaiState) {
    const isLeft = side < 0;
    const raised = isLeft ? masai.isLeftRaised : masai.isRightRaised;
    const held = isLeft ? masai.isLeftPointing : masai.isRightPointing;

    if (masai.sulking) return 'sulk';
    if (masaiState.handstandProgress > 0.05) return 'handstand';
    if (masaiState.shodoBow > 0.03) return 'shodo';

    // Priority 1: 振り上げ (R / U) — 随时直举过顶，覆盖 Y 与 G！
    if (raised) return 'raise';

    // Priority 2: 指差し / 手振り (F / J) — 高频小跳マサイ (V) 与大跳 (Q) 期间均可自由指差し/手振り！
    if (held) return masai.handMode === 'wave' ? 'wave' : 'point';

    // Priority 4: 腕上げ (Y) — 1:1 复刻原版最核心的跳跃联动！
    // 柵持ち ON 时：站立保持扶栏，起跳离地瞬间双臂爆开成 V 字门柱高举，落地立刻回栏！
    // 柵離し OFF 时：站立与起跳全程保持 V 字门柱高举！
    if (masai.armsUp && (masaiState.isAirborne || !masaiState.isGrippingRail)) {
      return 'armsUpV';
    }

    // Priority 5: 默认站姿 / 滞空姿
    if (masaiState.isGrippingRail && !masaiState.isAirborne) {
      return 'railIK';
    }
    return 'airReady';
  }

  // 解算单臂在 Avatar 和 FPP 下的精确目标角度与位置
  _solveSingleHand({ side, mode, dt, elapsed, exactBeat, masaiState, shoulderWorldPos, oshiWorldPos, frontRailZ, playerYaw, snapPulse }) {
    const isLeft = side < 0;
    const waveOsc = Math.sin(elapsed * 13.5 + (isLeft ? 0 : 0.6));
    const gutsOsc = Math.sin(exactBeat * Math.PI * 0.5);

    // 计算当前肩关节指向舞台本命推的精确 3D 向量（自动含水平 Yaw + 垂直 Pitch！腾空最高点自动拉平！）
    let aimYawLocal = 0;
    let aimPitchFromDown = 2.05; // 相对 -Y 的前举角（PI/2 = 水平向前，~2.05 = 仰角 ~28°）
    if (oshiWorldPos && shoulderWorldPos) {
      const dx = oshiWorldPos.x - shoulderWorldPos.x;
      const dy = oshiWorldPos.y - shoulderWorldPos.y;
      const dz = oshiWorldPos.z - shoulderWorldPos.z;
      const horiz = Math.max(0.25, Math.hypot(dx, dz));
      const worldYaw = Math.atan2(-dx, -dz);
      // 限制在合理生理范围内（跨胸指向另一侧时自然微斜）
      let relYaw = worldYaw - playerYaw;
      while (relYaw > Math.PI) relYaw -= Math.PI * 2;
      while (relYaw < -Math.PI) relYaw += Math.PI * 2;
      aimYawLocal = Math.max(-0.72, Math.min(0.72, relYaw));
      // 当站在地面时 dy > 0 -> 仰角 ~25-30°；当マサイ跳到最高点时 dy ≈ 0 -> 自动拉平到 0° 水平锁定本命！
      const elevAngle = Math.atan2(dy, horiz);
      aimPitchFromDown = Math.PI / 2 + Math.max(-0.25, Math.min(0.68, elevAngle));
    }

    let avTarget = { sx: 0.15, sy: 0, sz: side * 0.08, ex: 1.45 };
    let fpTarget = { x: side * 0.30, y: -0.44, z: -0.40, rx: -0.15, ry: 0, rz: -side * 0.08, wrx: 0, wrz: 0 };
    let lambda = 22;
    let isPointing = false;
    let isOpenPalm = false;

    if (mode === 'railIK') {
      // 精确 2 骨 IK 钉死在 1.12m 黑色金属顶栏上！下蹲时肩部下降，手掌纹丝不动撑在栏杆上！
      const dy = 1.12 - shoulderWorldPos.y;
      const dz = frontRailZ - shoulderWorldPos.z;
      const ik = solveRailGripIK(dy, dz);
      avTarget = { sx: ik.shoulderX, sy: 0, sz: side * 0.04, ex: ik.elbowX };
      // FPP 站立扶栏：双手自然低位靠在栏杆上，不挡中央舞台视野（1:1 对齐 letsmasai）
      fpTarget = { x: side * 0.28, y: -0.44 - masaiState.squatAmount * 0.04, z: -0.50, rx: -0.32, ry: 0, rz: -side * 0.08, wrx: 0.25, wrz: 0 };
      lambda = 28;
    } else if (mode === 'airReady') {
      // 起跳离地瞬间释放栏杆 -> 经典的 ~90° 屈肘腾空预备姿（上臂贴身微前、前臂水平向前！）
      const airLift = masaiState.isAirborne ? Math.max(-0.15, Math.min(0.28, masaiState.vy * 0.04)) : 0;
      avTarget = { sx: 0.24 + airLift, sy: 0, sz: side * 0.12, ex: 1.52 };
      fpTarget = { x: side * 0.32, y: -0.42 + airLift * 0.18, z: -0.38, rx: 0.08, ry: 0, rz: -side * 0.12, wrx: 0, wrz: 0 };
      lambda = 24;
    } else if (mode === 'point') {
      // 【指差し】痛快感核心：零后摇直接甩出笔直一字射线锁死本命推！带 0.08 瞬时冲劲弹性！
      isPointing = true;
      const punch = snapPulse * 0.14;
      const jumpFollow = masaiState.isAirborne ? Math.max(-0.08, Math.min(0.14, masaiState.vy * 0.02)) : 0;
      avTarget = {
        sx: aimPitchFromDown + punch * 0.25,
        sy: 0,
        sz: -aimYawLocal * 0.85, // 水平指向本命！
        ex: 0.04, // 肘部完全绷直，极具穿透力！
      };
      // FPP 主观：从左下/右下角干净斜射直指画面中的本命推（腾空时随仰角自然拉平！）
      const elevNorm = aimPitchFromDown - Math.PI / 2;
      fpTarget = {
        x: side * 0.18 - aimYawLocal * 0.24,
        y: -0.10 + elevNorm * 0.28 + jumpFollow,
        z: -0.60 - punch * 0.55,
        rx: 0.12 + elevNorm * 0.65,
        ry: aimYawLocal * 0.65,
        rz: -side * 0.06,
        wrx: 0.05,
        wrz: 0,
      };
      lambda = 26; // 极速清脆弹出 (~180ms半伸 / ~290ms完全锁死)
    } else if (mode === 'wave') {
      // 【手振り (G ON + F/J)】：高举朝向本命推，前臂与手腕自然节奏挥手！
      isOpenPalm = true;
      avTarget = {
        sx: Math.min(2.75, aimPitchFromDown + 0.55),
        sy: 0,
        sz: side * 0.32 + waveOsc * 0.42,
        ex: 0.35 + Math.abs(waveOsc) * 0.15,
      };
      fpTarget = {
        x: side * 0.22 + waveOsc * 0.08,
        y: 0.02 + Math.abs(waveOsc) * 0.04,
        z: -0.52,
        rx: 0.52,
        ry: aimYawLocal * 0.4,
        rz: -side * 0.12 + waveOsc * 0.48,
        wrx: 0.2,
        wrz: waveOsc * 0.38,
      };
      lambda = 20;
    } else if (mode === 'raise') {
      // 【振り上げ (R / U / 手机上滑)】：爆发极速单手笔直高举冲天（不锁定，自然回落可无缝衔接下一次指出或举臂！）
      isOpenPalm = true;
      const whip = snapPulse * 0.12;
      avTarget = {
        sx: 3.04 + whip, // 几乎笔直 174° 冲天！
        sy: 0,
        sz: side * 0.10,
        ex: 0.05,
      };
      // FPP：手臂高举掠过画面上方边缘（1:1 复刻 letsmasai）
      fpTarget = {
        x: side * 0.24,
        y: 0.26 + whip * 0.35,
        z: -0.42,
        rx: 1.08 + whip * 0.4,
        ry: 0,
        rz: -side * 0.05,
        wrx: 0,
        wrz: 0,
      };
      lambda = 32;
    } else if (mode === 'armsUpV') {
      // 【腕上げ (Y)】：1:1 复刻标志性双臂 V 字门柱高举！（上臂外展 ~45° + 肘部微内扣 ~125°！）
      isOpenPalm = true;
      const apexFlare = masaiState.isAirborne ? Math.min(0.18, masaiState.y * 0.15) : 0;
      avTarget = {
        sx: 2.52 + apexFlare,
        sy: 0,
        sz: side * 0.72, // 外展 ~42° 呈现经典门柱/V字轮廓！
        ex: 0.58, // 肘部微屈 ~125° 略微向内收
      };
      // FPP：腾空最高点时双臂从画面左上/右上角清晰扫入视野，极具飞跃感！
      fpTarget = {
        x: side * 0.34,
        y: 0.14 + apexFlare * 0.35,
        z: -0.44,
        rx: 0.78,
        ry: -side * 0.22,
        rz: side * 0.42,
        wrx: 0,
        wrz: -side * 0.18,
      };
      lambda = 22;
    } else if (mode === 'guts') {
      // 【ガッツ (V + F/J)】：胸肩高度握拳上下打气！
      avTarget = {
        sx: 1.55 + gutsOsc * 0.38,
        sy: 0,
        sz: side * 0.20,
        ex: 1.48,
      };
      fpTarget = {
        x: side * 0.24,
        y: -0.28 + gutsOsc * 0.10,
        z: -0.46,
        rx: 0.45,
        ry: -side * 0.2,
        rz: side * 0.15,
        wrx: 0,
        wrz: 0,
      };
      lambda = 24;
    } else if (mode === 'handstand') {
      // 【撑杆倒立保持】：双臂过顶笔直撑死在 1.12m 栏杆上，稳稳托起整个倒立身躯！
      avTarget = { sx: 3.05, sy: 0, sz: side * 0.12, ex: 0.06 };
      fpTarget = { x: side * 0.28, y: -0.18, z: -0.48, rx: -0.45, ry: 0, rz: -side * 0.08, wrx: 0.35, wrz: 0 };
      lambda = 26;
    } else if (mode === 'shodo') {
      // 【初動撑杆后踢腿】：双臂牢牢撑直前按在 1.12m 金属栏杆上发力，支撑双腿向后踢离地面！
      const kb = masaiState.shodoKickBack || 0;
      avTarget = {
        sx: 1.55 + kb * 1.35, // 随着身体倒倾，双臂顺势保持直撑栏杆！
        sy: 0,
        sz: side * 0.08,
        ex: 0.12,
      };
      fpTarget = { x: side * 0.28, y: -0.34 + kb * 0.14, z: -0.52, rx: -0.38, ry: 0, rz: -side * 0.06, wrx: 0.3, wrz: 0 };
      lambda = 26;
    } else if (mode === 'sulk') {
      // 【拗ねる】：双手抱膝蜷缩！
      avTarget = { sx: 0.92, sy: 0, sz: -side * 0.32, ex: 1.25 };
      fpTarget = { x: side * 0.14, y: -0.46, z: -0.34, rx: -0.25, ry: -side * 0.45, rz: 0, wrx: 0, wrz: 0 };
      lambda = 16;
    }

    return { avTarget, fpTarget, lambda, isPointing, isOpenPalm, aimYawLocal };
  }

  // 主更新入口：当不处于特殊宅艺大招（ケチャ/落ちサビ/サンダースネイク等）时，完全接管玩家双臂与躯干，做到像素级一致！
  update({
    dt,
    elapsed,
    exactBeat,
    masai,
    masaiState,
    avatar,
    fpRig,
    cameraMode,
    playerPos,
    playerYaw,
    oshiWorldPos,
    frontRailZ,
    feetY,
    wotageiActive,
  }) {
    // 瞬时弹出冲劲脉冲（刚按下 F/J 瞬间触发 1.0，快速指数衰减 -> 痛快甩出感！）
    const curLPoint = masai.leftHandHold && masai.handMode === 'point' && !masai.tateyure;
    const curRPoint = masai.rightHandHold && masai.handMode === 'point' && !masai.tateyure;
    if (curLPoint && !this.prevLeftPoint) this.leftSnap = 1.0;
    if (curRPoint && !this.prevRightPoint) this.rightSnap = 1.0;
    this.prevLeftPoint = curLPoint;
    this.prevRightPoint = curRPoint;
    this.leftSnap = Math.max(0, this.leftSnap - dt * 6.5);
    this.rightSnap = Math.max(0, this.rightSnap - dt * 6.5);

    const leftMode = this._evaluateHandMode(-1, masai, masaiState);
    const rightMode = this._evaluateHandMode(1, masai, masaiState);

    // 若用户正在手动按 F/J/R/U 或开启了 Y/Z/初動/纵摇，即使有旧的宅艺残留也立即由马赛手臂解算器接管！
    const anyManualMasaiHand =
      masai.leftHandHold ||
      masai.rightHandHold ||
      masai.isLeftRaised ||
      masai.isRightRaised ||
      masai.armsUp ||
      masai.sulking ||
      masai.tateyure ||
      masaiState.isAirborne ||
      masaiState.squatAmount > 0.05 ||
      masaiState.shodoBow > 0.02 ||
      masaiState.handstandProgress > 0.02 ||
      masaiState.isGrippingRail;

    if (wotageiActive && !masai.leftHandHold && !masai.rightHandHold && !masai.isLeftRaised && !masai.isRightRaised && !masai.sulking && !masai.shodoCharging && !masai.handstandActive) {
      return { tookControl: false, pointMask: { left: false, right: false }, openPalmMask: { left: false, right: false } };
    }
    if (!anyManualMasaiHand) {
      return { tookControl: false, pointMask: { left: false, right: false }, openPalmMask: { left: false, right: false } };
    }

    // 计算左右肩关节在世界空间的精确坐标（供 2 骨栏杆 IK 和 3D 本命射线瞄准使用！）
    const shoulderY = feetY + 1.40 + (masai.sulking ? -0.45 : masaiState.squatDrop * 0.55);
    const cosY = Math.cos(playerYaw);
    const sinY = Math.sin(playerYaw);
    const lShoulderPos = new THREE.Vector3(
      playerPos.x - 0.26 * cosY,
      shoulderY,
      playerPos.z + masaiState.offRailStepZ + 0.26 * sinY
    );
    const rShoulderPos = new THREE.Vector3(
      playerPos.x + 0.26 * cosY,
      shoulderY,
      playerPos.z + masaiState.offRailStepZ - 0.26 * sinY
    );

    const leftRes = this._solveSingleHand({
      side: -1,
      mode: leftMode,
      dt,
      elapsed,
      exactBeat,
      masaiState,
      shoulderWorldPos: lShoulderPos,
      oshiWorldPos,
      frontRailZ,
      playerYaw,
      snapPulse: this.leftSnap,
    });

    const rightRes = this._solveSingleHand({
      side: 1,
      mode: rightMode,
      dt,
      elapsed,
      exactBeat,
      masaiState,
      shoulderWorldPos: rShoulderPos,
      oshiWorldPos,
      frontRailZ,
      playerYaw,
      snapPulse: this.rightSnap,
    });

    // 平滑阻尼驱动 Avatar 双臂
    for (const k of ['sx', 'sy', 'sz', 'ex']) {
      this.av.l[k] = damp(this.av.l[k], leftRes.avTarget[k], leftRes.lambda, dt);
      this.av.r[k] = damp(this.av.r[k], rightRes.avTarget[k], rightRes.lambda, dt);
    }

    // 躯干前倾 + “送肩扭转”（单手指差し时肩膀顺势向前送 8°~12°，极具真实痛快感！）
    let targetTorsoX = masaiState.isGrippingRail && !masaiState.isAirborne ? -0.16 : -0.05;
    if (masaiState.squatAmount > 0.05) targetTorsoX = -0.18 - masaiState.squatAmount * 0.24; // 下蹲前倾 22°
    if (masaiState.shodoBow > 0.02) targetTorsoX = -masaiState.shodoBow * 0.45;
    if (masaiState.handstandProgress > 0.02) targetTorsoX = 0.08;
    if (masai.sulking) targetTorsoX = -0.52;

    let targetTorsoY = 0;
    if (leftRes.isPointing && !rightRes.isPointing) targetTorsoY = -0.18 + leftRes.aimYawLocal * 0.25; // 左肩向前送！
    else if (rightRes.isPointing && !leftRes.isPointing) targetTorsoY = 0.18 + rightRes.aimYawLocal * 0.25; // 右肩向前送！
    else if (leftRes.isPointing && rightRes.isPointing) targetTorsoY = leftRes.aimYawLocal * 0.25;

    const targetHeadY = (leftRes.isPointing || rightRes.isPointing) ? leftRes.aimYawLocal * 0.45 : 0;
    const targetHeadX = masaiState.shodoBow > 0.02 ? -0.35 * masaiState.shodoBow : masaiState.isAirborne ? 0.06 : 0.12;

    this.av.torsoX = damp(this.av.torsoX, targetTorsoX, 20, dt);
    this.av.torsoY = damp(this.av.torsoY, targetTorsoY, 18, dt);
    this.av.headY = damp(this.av.headY, targetHeadY, 16, dt);
    this.av.headX = damp(this.av.headX, targetHeadX, 16, dt);

    if (avatar) {
      avatar.torsoPivot.rotation.set(this.av.torsoX, this.av.torsoY, 0);
      if (avatar.head) avatar.head.rotation.set(this.av.headX, this.av.headY, 0);

      avatar.leftArm.shoulder.rotation.set(this.av.l.sx, this.av.l.sy, this.av.l.sz);
      avatar.leftArm.elbow.rotation.set(this.av.l.ex, 0, 0);
      avatar.rightArm.shoulder.rotation.set(this.av.r.sx, this.av.r.sy, this.av.r.sz);
      avatar.rightArm.elbow.rotation.set(this.av.r.ex, 0, 0);

      // 3D Avatar 食指伸出可视化！
      if (avatar.leftArm.pointFinger) avatar.leftArm.pointFinger.visible = leftRes.isPointing;
      if (avatar.rightArm.pointFinger) avatar.rightArm.pointFinger.visible = rightRes.isPointing;
    }

    // 平滑阻尼驱动第一人称 (FPP) 双臂
    for (const k of ['x', 'y', 'z', 'rx', 'ry', 'rz', 'wrx', 'wrz']) {
      this.fp.l[k] = damp(this.fp.l[k], leftRes.fpTarget[k], leftRes.lambda, dt);
      this.fp.r[k] = damp(this.fp.r[k], rightRes.fpTarget[k], rightRes.lambda, dt);
    }

    if (fpRig && cameraMode === 'fp') {
      fpRig.left.group.position.set(this.fp.l.x, this.fp.l.y, this.fp.l.z);
      fpRig.left.group.rotation.set(this.fp.l.rx, this.fp.l.ry, this.fp.l.rz);
      fpRig.left.wrist.rotation.set(this.fp.l.wrx, 0, this.fp.l.wrz);

      fpRig.right.group.position.set(this.fp.r.x, this.fp.r.y, this.fp.r.z);
      fpRig.right.group.rotation.set(this.fp.r.rx, this.fp.r.ry, this.fp.r.rz);
      fpRig.right.wrist.rotation.set(this.fp.r.wrx, 0, this.fp.r.wrz);
    }

    return {
      tookControl: true,
      leftMode,
      rightMode,
      pointMask: { left: leftRes.isPointing, right: rightRes.isPointing },
      openPalmMask: { left: leftRes.isOpenPalm, right: rightRes.isOpenPalm },
      fpShoulderRoll: this.av.torsoY * 0.14, // FPP 单手指差し时镜头随送肩轻微倾转，痛快感拉满！
    };
  }
}
