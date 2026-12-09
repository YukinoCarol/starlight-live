// 日式硬核莫什 (Japanese Hardcore Mosh / ハーコー) 拳脚动力学编排器
// 支持 6 种地道日式ハーコー动作，同时驱动：
// 1) 第三人称完整 3D 玩家化身（头/躯干/双臂/双肘/双腿/双膝 + 360° 回旋踢）
// 2) 第一人称主観空手拳击与踢击镜头反馈
// 3) 乱入ピット的 NPC 厄介（完整拳脚动作同步）

export const HARDCORE_MOVES = [
  { id: 'hc_windmill', label: 'ウィンドミル', sub: '大风车挥拳 [1]', icon: '🌪', color: '#f43f5e', duration: 2.2, points: 240 },
  { id: 'hc_picking', label: 'ピッキング', sub: '捡硬币扫地 [2]', icon: '🪙', color: '#f59e0b', duration: 2.1, points: 230 },
  { id: 'hc_spinkick', label: 'スピンキック', sub: '360°回旋踢 [3]', icon: '🦵', color: '#ec4899', duration: 1.45, points: 280 },
  { id: 'hc_floorpunch', label: 'フロアパンチ', sub: '砸地重拳 [4]', icon: '💥', color: '#ef4444', duration: 1.9, points: 260 },
  { id: 'hc_sidecharge', label: 'サイド突進', sub: '左右重拳突进 [5]', icon: '🥊', color: '#38bdf8', duration: 2.0, points: 250 },
  { id: 'hc_twostep', label: 'ハーコー2ステ', sub: '硬核交叉滑步 [6]', icon: '👟', color: '#a855f7', duration: 2.1, points: 220 },
];

export const HARDCORE_MOVE_IDS = new Set(HARDCORE_MOVES.map((m) => m.id));

/**
 * 计算某一时刻日式ハーコー动作的全身关节目标角度 + 位移 + 镜头反馈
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
    torsoX: -0.18,
    torsoY: 0,
    torsoZ: 0,
    // 左右臂（肩 + 肘）
    lShX: 1.1,
    lShY: 0,
    lShZ: -0.25,
    lElX: 1.2,
    rShX: 1.1,
    rShY: 0,
    rShZ: 0.25,
    rElX: 1.2,
    // 左右腿（髋 + 膝）
    lHipX: 0.2,
    lHipZ: -0.1,
    lKneeX: -0.35,
    rHipX: 0.2,
    rHipZ: 0.1,
    rKneeX: -0.35,
    // 第一人称镜头震动/倾斜反馈
    fpPitch: 0,
    fpRoll: 0,
    fpPunchL: 0,
    fpPunchR: 0,
  };

  if (moveId === 'hc_windmill') {
    // ウィンドミル（大风车）：双臂 180° 反相 360° 高速大圆环挥拳 + 俯身拧腰 + 左右大跨步！
    const spin = w * 11.5;
    pose.lShX = spin;
    pose.lShZ = -0.44;
    pose.lElX = 0.22;
    pose.rShX = spin + Math.PI;
    pose.rShZ = 0.44;
    pose.rElX = 0.22;
    pose.torsoX = -0.32;
    pose.torsoY = Math.sin(spin) * 0.48;
    pose.torsoZ = Math.cos(spin) * 0.16;
    const step = Math.sin(spin * 0.5);
    pose.offsetX = Math.sin(w * 2.8) * 0.65;
    pose.hopY = Math.abs(Math.sin(spin * 0.5)) * 0.14;
    pose.lHipX = 0.35 + Math.max(0, step) * 0.65;
    pose.lKneeX = -0.45 - Math.max(0, step) * 0.55;
    pose.rHipX = 0.35 + Math.max(0, -step) * 0.65;
    pose.rKneeX = -0.45 - Math.max(0, -step) * 0.55;
    pose.fpRoll = Math.sin(spin) * 0.14;
    pose.fpPitch = Math.cos(spin) * 0.08;
    pose.fpPunchL = Math.max(0, Math.sin(spin));
    pose.fpPunchR = Math.max(0, Math.sin(spin + Math.PI));
  } else if (moveId === 'hc_picking') {
    // ピッキング（Pick Up The Change / 捡硬币）：深弯腰、单手贴地前扫 -> 爆发后甩高扬，左右交替！
    const cyc = w * 7.2;
    const s = Math.sin(cyc);
    pose.torsoX = -0.68 - Math.abs(s) * 0.22;
    pose.torsoY = s * 0.52;
    pose.torsoZ = -s * 0.15;
    pose.dropY = -0.22 - Math.abs(s) * 0.1;
    pose.lShX = 0.55 + s * 1.65;
    pose.lShZ = -0.36;
    pose.lElX = 0.28 + Math.max(0, -s) * 0.7;
    pose.rShX = 0.55 - s * 1.65;
    pose.rShZ = 0.36;
    pose.rElX = 0.28 + Math.max(0, s) * 0.7;
    pose.lHipX = 0.65 + Math.max(0, s) * 0.28;
    pose.lKneeX = -1.05;
    pose.rHipX = 0.65 + Math.max(0, -s) * 0.28;
    pose.rKneeX = -1.05;
    pose.offsetX = Math.sin(w * 2.4) * 0.52;
    pose.fpPitch = -0.26 - Math.abs(s) * 0.12;
    pose.fpRoll = s * 0.14;
    pose.fpPunchL = Math.max(0, s);
    pose.fpPunchR = Math.max(0, -s);
  } else if (moveId === 'hc_spinkick') {
    // スピンキック（360° 回旋踢 / 后旋踢）：蓄力拧身 -> 凌空 360° 旋转高鞭腿横扫！
    const spinP = Math.min(1, p * 1.25);
    const kickEnv = Math.sin(Math.min(1, Math.max(0, (p - 0.12) / 0.68)) * Math.PI);
    pose.yawSpin = spinP * Math.PI * 2;
    pose.hopY = kickEnv * 0.34;
    pose.torsoX = -0.18 + kickEnv * 0.42; // 高踢时上身自然微后仰平衡
    pose.torsoZ = -kickEnv * 0.32;
    // 右腿高鞭腿直线踢出（胸口高度！），左腿支撑微曲
    pose.rHipX = 0.2 + kickEnv * 1.72;
    pose.rHipZ = kickEnv * 0.38;
    pose.rKneeX = -0.25 * (1 - kickEnv);
    pose.lHipX = 0.22;
    pose.lKneeX = -0.38;
    // 双臂紧收格斗护架
    pose.lShX = 1.35;
    pose.lShZ = -0.38;
    pose.lElX = 1.65;
    pose.rShX = 1.15;
    pose.rShZ = 0.55;
    pose.rElX = 1.55;
    pose.fpRoll = kickEnv * 0.28;
    pose.fpPitch = kickEnv * 0.16;
    pose.fpPunchR = kickEnv;
  } else if (moveId === 'hc_floorpunch') {
    // フロアパンチ（砸地重拳）：深蹲双拳/交替重拳猛砸地面 -> 弹起挺胸怒吼！
    const cyc = (w * 2.8) % 1;
    const slam = cyc < 0.55 ? Math.sin((cyc / 0.55) * Math.PI) : 0;
    const pop = cyc >= 0.55 ? Math.sin(((cyc - 0.55) / 0.45) * Math.PI) : 0;
    pose.dropY = -slam * 0.46;
    pose.hopY = pop * 0.26;
    pose.torsoX = -slam * 0.72 + pop * 0.22;
    pose.lShX = slam * 1.05 + pop * 2.15;
    pose.lShZ = -0.28 - pop * 0.45;
    pose.lElX = 0.25 + (1 - slam) * 0.85;
    pose.rShX = slam * 1.15 + pop * 2.15;
    pose.rShZ = 0.28 + pop * 0.45;
    pose.rElX = 0.25 + (1 - slam) * 0.85;
    pose.lHipX = 0.25 + slam * 0.95;
    pose.lKneeX = -0.35 - slam * 1.35;
    pose.rHipX = 0.25 + slam * 0.95;
    pose.rKneeX = -0.35 - slam * 1.35;
    pose.fpPitch = -slam * 0.34 + pop * 0.14;
    pose.fpPunchL = slam;
    pose.fpPunchR = slam;
  } else if (moveId === 'hc_sidecharge') {
    // サイド突進（Side-to-Side / 左右重拳突进）：在圈内左右大幅度狂奔冲锋 + 连续直拳/鞭拳连打！
    const dash = Math.sin(w * 3.8);
    const punch = Math.sin(w * 14.5);
    pose.offsetX = dash * 1.35;
    pose.offsetZ = Math.cos(w * 3.8) * 0.42;
    pose.hopY = Math.abs(Math.sin(w * 7.6)) * 0.18;
    pose.torsoX = -0.3;
    pose.torsoY = dash * 0.55 + punch * 0.32;
    pose.torsoZ = -dash * 0.22;
    // 左右直拳交替爆发刺出
    pose.lShX = 1.48 + Math.max(0, punch) * 0.42;
    pose.lShZ = -0.22 - Math.max(0, punch) * 0.25;
    pose.lElX = punch > 0 ? 0.12 : 1.55;
    pose.rShX = 1.48 + Math.max(0, -punch) * 0.42;
    pose.rShZ = 0.22 + Math.max(0, -punch) * 0.25;
    pose.rElX = punch < 0 ? 0.12 : 1.55;
    const stride = Math.sin(w * 11.5);
    pose.lHipX = 0.25 + stride * 0.72;
    pose.lKneeX = -0.45 - Math.max(0, stride) * 0.65;
    pose.rHipX = 0.25 - stride * 0.72;
    pose.rKneeX = -0.45 - Math.max(0, -stride) * 0.65;
    pose.fpRoll = -dash * 0.15;
    pose.fpPunchL = Math.max(0, punch);
    pose.fpPunchR = Math.max(0, -punch);
  } else {
    // ハーコー2ステ（Hardcore 2-Step）：高频交叉踢腿滑步 + 紧贴肋部高速摆肘！
    const step = w * 9.5;
    const s = Math.sin(step);
    const c = Math.cos(step);
    pose.offsetX = Math.sin(step * 0.5) * 0.62;
    pose.hopY = Math.abs(c) * 0.2;
    pose.torsoX = -0.22;
    pose.torsoY = s * 0.28;
    pose.torsoZ = -s * 0.16;
    // 标志性 2-Step 肘部紧贴肋侧高频摆臂
    pose.lShX = 0.85 + s * 0.65;
    pose.lShZ = -0.35;
    pose.lElX = 1.55;
    pose.rShX = 0.85 - s * 0.65;
    pose.rShZ = 0.35;
    pose.rElX = 1.55;
    // 标志性 2-Step 交替前踢 + 交叉后点步
    pose.lHipX = Math.max(0, s) * 0.95 - Math.max(0, -s) * 0.25;
    pose.lHipZ = s > 0 ? 0.22 : -0.18;
    pose.lKneeX = s > 0 ? -0.18 : -0.95;
    pose.rHipX = Math.max(0, -s) * 0.95 - Math.max(0, s) * 0.25;
    pose.rHipZ = s < 0 ? -0.22 : 0.18;
    pose.rKneeX = s < 0 ? -0.18 : -0.95;
    pose.fpRoll = s * 0.1;
    pose.fpPunchL = Math.max(0, s) * 0.5;
    pose.fpPunchR = Math.max(0, -s) * 0.5;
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
  const k = 1 - Math.exp(-20 * dt);
  const l = fpRig.left;
  const r = fpRig.right;

  const lTargetX = -0.26 - pose.fpPunchL * 0.04;
  const lTargetY = -0.34 + pose.fpPunchL * 0.26;
  const lTargetZ = -0.44 - pose.fpPunchL * 0.34;
  l.group.position.x += (lTargetX - l.group.position.x) * k;
  l.group.position.y += (lTargetY - l.group.position.y) * k;
  l.group.position.z += (lTargetZ - l.group.position.z) * k;
  l.group.rotation.x += ((0.35 + pose.fpPunchL * 0.85) - l.group.rotation.x) * k;
  l.group.rotation.z += ((-0.25 + pose.fpPunchL * 0.35) - l.group.rotation.z) * k;
  if (l.wrist) l.wrist.rotation.set(0.2, 0, 0);

  const rTargetX = 0.26 + pose.fpPunchR * 0.04;
  const rTargetY = -0.34 + pose.fpPunchR * 0.26;
  const rTargetZ = -0.44 - pose.fpPunchR * 0.34;
  r.group.position.x += (rTargetX - r.group.position.x) * k;
  r.group.position.y += (rTargetY - r.group.position.y) * k;
  r.group.position.z += (rTargetZ - r.group.position.z) * k;
  r.group.rotation.x += ((0.35 + pose.fpPunchR * 0.85) - r.group.rotation.x) * k;
  r.group.rotation.z += ((0.25 - pose.fpPunchR * 0.35) - r.group.rotation.z) * k;
  if (r.wrist) r.wrist.rotation.set(0.2, 0, 0);
}
