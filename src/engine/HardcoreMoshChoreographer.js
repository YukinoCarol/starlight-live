// 日式硬核莫什 (Japanese Hardcore Mosh / ハーコー) 拳脚动力学编排器（力量感 & 速度感全面升级版）
// 核心升级：
// 1) 三段式格斗节奏曲线：蓄力蓄势 (Anticipation) → 爆发极速鞭打 (Whip Snap) → 急停定格震屏 (Impact Freeze)
// 2) 输出实时打击脉搏 (impactPulse / impactPosOffset / camShake) 与 3D 拳风/扫腿残影光带配置 (trailColor / trailMode)
// 3) 同时驱动 3P 玩家化身、1P 主观双拳、以及圈内乱入打拳 NPC！

export const HARDCORE_MOVES = [
  { id: 'hc_windmill', label: 'ウィンドミル', sub: '暴风大风车 [1]', icon: '🌪', color: '#f43f5e', duration: 2.2, points: 250 },
  { id: 'hc_picking', label: 'ピッキング', sub: '极速捡硬币 [2]', icon: '🪙', color: '#f59e0b', duration: 2.1, points: 240 },
  { id: 'hc_spinkick', label: 'スピンキック', sub: '360°凌空鞭腿 [3]', icon: '🦵', color: '#ec4899', duration: 1.45, points: 290 },
  { id: 'hc_floorpunch', label: 'フロアパンチ', sub: '裂地重拳砸地 [4]', icon: '💥', color: '#ef4444', duration: 1.85, points: 280 },
  { id: 'hc_sidecharge', label: 'サイド突進', sub: '暴走重拳连打 [5]', icon: '🥊', color: '#38bdf8', duration: 2.0, points: 260 },
  { id: 'hc_twostep', label: 'ハーコー2ステ', sub: '极速交叉滑步 [6]', icon: '👟', color: '#a855f7', duration: 2.1, points: 230 },
];

export const HARDCORE_MOVE_IDS = new Set(HARDCORE_MOVES.map((m) => m.id));

// 非线性鞭打锐化曲线：把软绵绵的正弦波变成“蓄力慢 → 爆发极快 → 急停定格”的真实格斗力量感！
function snapWave(rad, sharpness = 2.6) {
  return Math.tanh(Math.sin(rad) * sharpness) / Math.tanh(sharpness);
}

/**
 * 计算某一时刻日式ハーコー动作的全身关节目标角度 + 位移 + 镜头震动 + 拳风光轨与冲击波信号
 * 坐标系：面朝 -Z（舞台），shoulder.x > 0 向前上方抬臂，hip.x > 0 向前上方抬腿，knee.x < 0 向后屈膝，torso.x < 0 向前弯腰
 */
export function evaluateHardcorePose(moveId, t, dur = 2.0, seed = 0) {
  const p = Math.min(1, Math.max(0, t / Math.max(0.1, dur)));
  const w = t + seed;

  const pose = {
    // 躯干与重心
    offsetX: 0,
    offsetZ: 0,
    dropY: 0,
    hopY: 0,
    yawSpin: 0,
    torsoX: -0.22,
    torsoY: 0,
    torsoZ: 0,
    // 左右臂（肩 + 肘）
    lShX: 1.15,
    lShY: 0,
    lShZ: -0.25,
    lElX: 1.25,
    rShX: 1.15,
    rShY: 0,
    rShZ: 0.25,
    rElX: 1.25,
    // 左右腿（髋 + 膝）
    lHipX: 0.25,
    lHipZ: -0.12,
    lKneeX: -0.4,
    rHipX: 0.25,
    rHipZ: 0.12,
    rKneeX: -0.4,
    // 第一人称镜头与双拳爆发反馈
    fpPitch: 0,
    fpRoll: 0,
    fpPunchL: 0,
    fpPunchR: 0,
    // 力量感与速度感 VFX 遥测
    camShake: 0,
    impactPulse: false,
    impactY: 0.12,
    trailColor: '#f43f5e',
    trailMode: 'hands', // 'hands' | 'right_foot' | 'both'
    trailIntensity: 1.0,
  };

  if (moveId === 'hc_windmill') {
    // 🌪 ウィンドミル（暴风大风车）：非匀速鞭甩加速（每半圈劈砍区瞬间加速至 20 rad/s！）+ 猛烈弓步甩腰！
    const baseSpin = w * 14.8;
    const whipSpin = baseSpin + Math.sin(baseSpin * 2) * 0.42; // 下劈/前挥瞬间加速爆裂！
    pose.lShX = whipSpin;
    pose.lShZ = -0.48;
    pose.lElX = 0.14;
    pose.rShX = whipSpin + Math.PI;
    pose.rShZ = 0.48;
    pose.rElX = 0.14;
    pose.torsoX = -0.42 - Math.abs(Math.sin(whipSpin)) * 0.14;
    pose.torsoY = snapWave(whipSpin, 2.2) * 0.72;
    pose.torsoZ = Math.cos(whipSpin) * 0.24;
    const step = snapWave(baseSpin * 0.5, 2.4);
    pose.offsetX = Math.sin(w * 3.4) * 0.82;
    pose.hopY = Math.pow(Math.abs(Math.sin(baseSpin * 0.5)), 0.7) * 0.22;
    pose.lHipX = 0.45 + Math.max(0, step) * 0.78;
    pose.lKneeX = -0.58 - Math.max(0, step) * 0.65;
    pose.rHipX = 0.45 + Math.max(0, -step) * 0.78;
    pose.rKneeX = -0.58 - Math.max(0, -step) * 0.65;
    const strikePeak = Math.abs(Math.sin(baseSpin));
    pose.fpRoll = snapWave(whipSpin, 2.0) * 0.2;
    pose.fpPitch = Math.cos(whipSpin) * 0.13;
    pose.fpPunchL = Math.pow(Math.max(0, Math.sin(whipSpin)), 0.55);
    pose.fpPunchR = Math.pow(Math.max(0, Math.sin(whipSpin + Math.PI)), 0.55);
    pose.camShake = strikePeak > 0.92 ? 0.55 : 0.16;
    pose.impactPulse = strikePeak > 0.975;
    pose.impactY = 1.05;
    pose.trailColor = '#ff2a55';
    pose.trailMode = 'hands';
    pose.trailIntensity = 1.35;
  } else if (moveId === 'hc_picking') {
    // 🪙 ピッキング（极速捡硬币扫地）：压至极低重心弓步 → 单拳贴地鞭扫爆发甩到背后 → 左右疾风交替！
    const cyc = w * 9.8;
    const s = snapWave(cyc, 2.9);
    const scrape = Math.abs(Math.cos(cyc));
    pose.torsoX = -0.84 - Math.abs(s) * 0.18;
    pose.torsoY = s * 0.76;
    pose.torsoZ = -s * 0.22;
    pose.dropY = -0.32 - Math.abs(s) * 0.1;
    pose.lShX = 0.48 + s * 1.92;
    pose.lShZ = -0.44;
    pose.lElX = 0.12 + Math.max(0, -s) * 0.95;
    pose.rShX = 0.48 - s * 1.92;
    pose.rShZ = 0.44;
    pose.rElX = 0.12 + Math.max(0, s) * 0.95;
    pose.lHipX = 0.85 + Math.max(0, s) * 0.35;
    pose.lKneeX = -1.28;
    pose.rHipX = 0.85 + Math.max(0, -s) * 0.35;
    pose.rKneeX = -1.28;
    pose.offsetX = snapWave(w * 2.9, 2.0) * 0.78;
    pose.offsetZ = Math.sin(cyc * 0.5) * 0.28;
    pose.fpPitch = -0.34 - Math.abs(s) * 0.14;
    pose.fpRoll = s * 0.22;
    pose.fpPunchL = Math.max(0, s);
    pose.fpPunchR = Math.max(0, -s);
    pose.camShake = scrape > 0.92 ? 0.52 : 0.12;
    pose.impactPulse = scrape > 0.975;
    pose.impactY = 0.08;
    pose.trailColor = '#ffaa00';
    pose.trailMode = 'hands';
    pose.trailIntensity = 1.25;
  } else if (moveId === 'hc_spinkick') {
    // 🦵 スピンキック（360° 凌空旋风高鞭腿）：
    // Phase 1 (0~0.18): 深蹲拧腰蓄势 | Phase 2 (0.18~0.68): 极速爆发腾空360°鞭腿横扫 | Phase 3 (0.68~1.0): 震地砸脚定格！
    if (p < 0.18) {
      const k = p / 0.18;
      pose.dropY = -0.26 * k;
      pose.yawSpin = -0.58 * k; // 反向拧腰蓄力！
      pose.torsoX = -0.38 * k;
      pose.torsoY = -0.45 * k;
      pose.lHipX = 0.72 * k;
      pose.lKneeX = -1.15 * k;
      pose.rHipX = 0.65 * k;
      pose.rKneeX = -1.05 * k;
      pose.lShX = 1.35;
      pose.lElX = 1.75;
      pose.rShX = 1.25;
      pose.rElX = 1.75;
      pose.trailIntensity = 0.4;
    } else if (p < 0.70) {
      const kp = (p - 0.18) / 0.52;
      // S-curve 爆发高速旋转，中段角速度拉满！
      const easedSpin = kp < 0.5 ? 2 * kp * kp : 1 - Math.pow(-2 * kp + 2, 2) / 2;
      const kickEnv = Math.pow(Math.sin(kp * Math.PI), 0.55);
      pose.yawSpin = -0.58 + easedSpin * (Math.PI * 2 + 0.58);
      pose.hopY = kickEnv * 0.52;
      pose.torsoX = -0.1 + kickEnv * 0.54; // 踢腿瞬间上身强力侧倾后仰配重！
      pose.torsoZ = -kickEnv * 0.48;
      // 右腿如钢鞭笔直扫到头部高度！
      pose.rHipX = 0.25 + kickEnv * 1.88;
      pose.rHipZ = kickEnv * 0.46;
      pose.rKneeX = -0.06; // 踢出瞬间完全绷直！
      pose.lHipX = 0.32;
      pose.lKneeX = -0.62;
      // 双臂抱架急速收紧提供角动量
      pose.lShX = 1.55;
      pose.lShZ = -0.32;
      pose.lElX = 1.82;
      pose.rShX = 1.25;
      pose.rShZ = 0.62;
      pose.rElX = 1.72;
      pose.fpRoll = kickEnv * 0.36;
      pose.fpPitch = kickEnv * 0.2;
      pose.fpPunchR = kickEnv;
      pose.camShake = kp > 0.35 && kp < 0.65 ? 0.72 : 0.25;
      pose.impactPulse = Math.abs(kp - 0.5) < 0.055;
      pose.impactY = 1.25;
      pose.trailColor = '#ff2ea8';
      pose.trailMode = 'right_foot';
      pose.trailIntensity = 1.55;
    } else {
      // 猛砸落地定格！
      const lp = (p - 0.70) / 0.30;
      const stomp = Math.sin(Math.min(1, lp * 2.2) * Math.PI);
      pose.yawSpin = Math.PI * 2;
      pose.dropY = -0.24 * stomp;
      pose.torsoX = -0.35 * stomp - 0.15;
      pose.lHipX = 0.65 * stomp + 0.25;
      pose.lKneeX = -1.05 * stomp - 0.35;
      pose.rHipX = 0.75 * stomp + 0.25;
      pose.rKneeX = -1.15 * stomp - 0.35;
      pose.lShX = 1.25;
      pose.lElX = 1.6;
      pose.rShX = 1.25;
      pose.rElX = 1.6;
      pose.camShake = lp < 0.25 ? 0.85 : 0.08;
      pose.impactPulse = lp < 0.12;
      pose.impactY = 0.06;
      pose.trailColor = '#ff2ea8';
      pose.trailMode = 'right_foot';
      pose.trailIntensity = Math.max(0, 1 - lp * 2.5);
    }
  } else if (moveId === 'hc_floorpunch') {
    // 💥 フロアパンチ（裂地重拳）：蓄力跃起高举双拳 → 70ms 闪电下劈重砸地板 → 地面冲击波爆裂 + 震屏！
    const cyc = (w * 2.45) % 1;
    if (cyc < 0.38) {
      // 跃起蓄势高举双拳
      const u = cyc / 0.38;
      const easeU = Math.sin(u * Math.PI * 0.5);
      pose.hopY = easeU * 0.38;
      pose.torsoX = 0.28 * easeU;
      pose.lShX = 2.65 * easeU + 0.35;
      pose.lShZ = -0.52;
      pose.lElX = 0.75;
      pose.rShX = 2.65 * easeU + 0.35;
      pose.rShZ = 0.52;
      pose.rElX = 0.75;
      pose.lHipX = 0.35;
      pose.lKneeX = -0.65;
      pose.rHipX = 0.35;
      pose.rKneeX = -0.65;
      pose.fpPitch = 0.2 * easeU;
      pose.trailColor = '#ff3b30';
      pose.trailMode = 'hands';
      pose.trailIntensity = 0.8;
    } else if (cyc < 0.62) {
      // 极速下砸重击（爆发加速度！）
      const d = (cyc - 0.38) / 0.24;
      const slam = Math.pow(Math.min(1, d * 1.45), 0.38);
      pose.dropY = -slam * 0.54;
      pose.torsoX = -slam * 0.92;
      pose.lShX = 2.85 * (1 - slam) + 0.95 * slam;
      pose.lShZ = -0.22;
      pose.lElX = 0.14;
      pose.rShX = 2.85 * (1 - slam) + 0.95 * slam;
      pose.rShZ = 0.22;
      pose.rElX = 0.14;
      pose.lHipX = 0.25 + slam * 1.15;
      pose.lKneeX = -0.35 - slam * 1.55;
      pose.rHipX = 0.25 + slam * 1.15;
      pose.rKneeX = -0.35 - slam * 1.55;
      pose.fpPitch = -slam * 0.44;
      pose.fpPunchL = slam;
      pose.fpPunchR = slam;
      pose.camShake = d > 0.35 ? 1.0 : 0.3;
      pose.impactPulse = d > 0.42 && d < 0.58;
      pose.impactY = 0.05;
      pose.trailColor = '#ff2222';
      pose.trailMode = 'hands';
      pose.trailIntensity = 1.65;
    } else {
      // 砸地停顿余震 → 怒吼反弹！
      const r = (cyc - 0.62) / 0.38;
      const hold = Math.max(0, 1 - r * 1.7);
      pose.dropY = -hold * 0.50;
      pose.torsoX = -hold * 0.88 + (1 - hold) * 0.12;
      pose.lShX = 0.95 + (1 - hold) * 1.05;
      pose.lShZ = -0.25 - (1 - hold) * 0.25;
      pose.lElX = 0.2 + (1 - hold) * 0.9;
      pose.rShX = 0.95 + (1 - hold) * 1.05;
      pose.rShZ = 0.25 + (1 - hold) * 0.25;
      pose.rElX = 0.2 + (1 - hold) * 0.9;
      pose.lHipX = 0.25 + hold * 1.1;
      pose.lKneeX = -0.35 - hold * 1.48;
      pose.rHipX = 0.25 + hold * 1.1;
      pose.rKneeX = -0.35 - hold * 1.48;
      pose.fpPitch = -hold * 0.38;
      pose.camShake = hold * 0.5;
      pose.trailColor = '#ff3b30';
      pose.trailMode = 'hands';
      pose.trailIntensity = hold * 0.9;
    }
  } else if (moveId === 'hc_sidecharge') {
    // 🥊 サイド突進（暴走侧冲重拳连打）：高速锯齿侧冲 + 爆发直拳/摆拳 1-2-3 连击！
    const dash = snapWave(w * 4.4, 2.8);
    const punchPhase = w * 18.5;
    const punch = snapWave(punchPhase, 3.4);
    const hitPeak = Math.abs(punch);
    pose.offsetX = dash * 1.68;
    pose.offsetZ = Math.cos(w * 4.4) * 0.52;
    pose.hopY = Math.abs(Math.sin(w * 8.8)) * 0.24;
    pose.torsoX = -0.38;
    pose.torsoY = dash * 0.62 + punch * 0.58;
    pose.torsoZ = -dash * 0.28;
    // 左右重拳交替像子弹一样直直轰出（出拳臂肘部 0.04 绷直，收拳臂紧贴下巴护防！）
    pose.lShX = 1.58 + Math.max(0, punch) * 0.45;
    pose.lShZ = -0.18 - Math.max(0, punch) * 0.32;
    pose.lElX = punch > 0.15 ? 0.05 : 1.78;
    pose.rShX = 1.58 + Math.max(0, -punch) * 0.45;
    pose.rShZ = 0.18 + Math.max(0, -punch) * 0.32;
    pose.rElX = punch < -0.15 ? 0.05 : 1.78;
    const stride = snapWave(w * 13.5, 2.2);
    pose.lHipX = 0.32 + stride * 0.85;
    pose.lKneeX = -0.5 - Math.max(0, stride) * 0.78;
    pose.rHipX = 0.32 - stride * 0.85;
    pose.rKneeX = -0.5 - Math.max(0, -stride) * 0.78;
    pose.fpRoll = -dash * 0.2 + punch * 0.08;
    pose.fpPunchL = Math.max(0, punch);
    pose.fpPunchR = Math.max(0, -punch);
    pose.camShake = hitPeak > 0.9 ? 0.52 : 0.16;
    pose.impactPulse = Math.abs(Math.sin(punchPhase)) > 0.975;
    pose.impactY = 1.22;
    pose.trailColor = '#38bdf8';
    pose.trailMode = 'hands';
    pose.trailIntensity = 1.35;
  } else {
    // 👟 ハーコー2ステ（极速硬核交叉滑步）：刀锋般锐利的高频顿挫滑步 + 强力高踢 + 紧贴肋部暴烈摆肘！
    const step = w * 12.6;
    const s = snapWave(step, 3.2);
    const c = Math.cos(step);
    pose.offsetX = snapWave(step * 0.5, 2.2) * 0.88;
    pose.hopY = Math.pow(Math.abs(c), 0.6) * 0.28;
    pose.torsoX = -0.28;
    pose.torsoY = s * 0.42;
    pose.torsoZ = -s * 0.24;
    // 招牌 2-Step 强力夹肘高速抽动！
    pose.lShX = 0.92 + s * 0.92;
    pose.lShZ = -0.42;
    pose.lElX = 1.72;
    pose.rShX = 0.92 - s * 0.92;
    pose.rShZ = 0.42;
    pose.rElX = 1.72;
    // 高膝盖交替前踢 + 脆利交叉后点步
    pose.lHipX = Math.max(0, s) * 1.24 - Math.max(0, -s) * 0.32;
    pose.lHipZ = s > 0 ? 0.28 : -0.22;
    pose.lKneeX = s > 0 ? -0.14 : -1.18;
    pose.rHipX = Math.max(0, -s) * 1.24 - Math.max(0, s) * 0.32;
    pose.rHipZ = s < 0 ? -0.28 : 0.22;
    pose.rKneeX = s < 0 ? -0.14 : -1.18;
    pose.fpRoll = s * 0.16;
    pose.fpPunchL = Math.max(0, s) * 0.65;
    pose.fpPunchR = Math.max(0, -s) * 0.65;
    pose.camShake = Math.abs(c) < 0.18 ? 0.32 : 0.08;
    pose.impactPulse = Math.abs(c) < 0.09;
    pose.impactY = 0.08;
    pose.trailColor = '#c084fc';
    pose.trailMode = 'hands';
    pose.trailIntensity = 1.15;
  }

  return pose;
}

/**
 * 将ハーコー拳脚姿态写入完整 3D 玩家化身 (av)
 */
export function applyHardcoreToAvatar(av, pose, basePos, baseYaw) {
  av.root.position.set(
    basePos.x + pose.offsetX,
    basePos.y + pose.hopY + pose.dropY,
    basePos.z + pose.offsetZ
  );
  av.root.rotation.set(0, baseYaw + pose.yawSpin, 0);

  av.torsoPivot.rotation.set(pose.torsoX, pose.torsoY, pose.torsoZ);
  av.leftArm.shoulder.rotation.set(pose.lShX, pose.lShY, pose.lShZ);
  av.leftArm.elbow.rotation.set(pose.lElX, 0, 0);
  av.rightArm.shoulder.rotation.set(pose.rShX, pose.rShY, pose.rShZ);
  av.rightArm.elbow.rotation.set(pose.rElX, 0, 0);

  av.leftLeg.hip.rotation.set(pose.lHipX, 0, pose.lHipZ);
  av.leftLeg.knee.rotation.set(pose.lKneeX, 0, 0);
  av.rightLeg.hip.rotation.set(pose.rHipX, 0, pose.rHipZ);
  av.rightLeg.knee.rotation.set(pose.rKneeX, 0, 0);
}

/**
 * 将ハーコー拳脚反馈写入第一人称主観空手双拳 (fpRig)
 */
export function applyHardcoreToFirstPerson(fpRig, pose, dt) {
  if (!fpRig?.left?.group || !fpRig?.right?.group) return;
  const k = 1 - Math.exp(-32 * dt);
  const l = fpRig.left;
  const r = fpRig.right;

  const lTargetX = -0.25 - pose.fpPunchL * 0.03;
  const lTargetY = -0.35 + pose.fpPunchL * 0.30;
  const lTargetZ = -0.42 - pose.fpPunchL * 0.44;
  l.group.position.x += (lTargetX - l.group.position.x) * k;
  l.group.position.y += (lTargetY - l.group.position.y) * k;
  l.group.position.z += (lTargetZ - l.group.position.z) * k;
  l.group.rotation.x += ((0.35 + pose.fpPunchL * 1.05) - l.group.rotation.x) * k;
  l.group.rotation.z += ((-0.25 + pose.fpPunchL * 0.42) - l.group.rotation.z) * k;
  if (l.wrist) l.wrist.rotation.set(0.24, 0, 0);

  const rTargetX = 0.25 + pose.fpPunchR * 0.03;
  const rTargetY = -0.35 + pose.fpPunchR * 0.30;
  const rTargetZ = -0.42 - pose.fpPunchR * 0.44;
  r.group.position.x += (rTargetX - r.group.position.x) * k;
  r.group.position.y += (rTargetY - r.group.position.y) * k;
  r.group.position.z += (rTargetZ - r.group.position.z) * k;
  r.group.rotation.x += ((0.35 + pose.fpPunchR * 1.05) - r.group.rotation.x) * k;
  r.group.rotation.z += ((0.25 - pose.fpPunchR * 0.42) - r.group.rotation.z) * k;
  if (r.wrist) r.wrist.rotation.set(0.24, 0, 0);
}
