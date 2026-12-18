import * as THREE from 'three';
import WOTAGEI_POSES from '../data/wotageiPosesData.json';
import {
  SHARED_CHAR_GEO,
  createCleanFaceTexture,
  buildStylizedHead,
  attachShirtPrintPatches,
} from './CharacterMeshKit';

// ==================== 1:1 复刻 MygoLivePractice 地下艺 & UO 转圈核心数学 ====================
const BODY_SCALE = 0.59;
const DEPTH = [0, 0, -0.08, -0.115, -0.16, -0.215, 0.025, 0.025, -0.075, -0.075, 0, 0];

export const WOTAGEI_1TO1_IDS = new Set(['thundersnake', 'dragoon_spear', 'muramasa', 'zensnake']);

const UP = new THREE.Vector3(0, 1, 0);
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _vS = new THREE.Vector3();
const _vE = new THREE.Vector3();
const _vW = new THREE.Vector3();
const _vN = new THREE.Vector3();
const _vP0 = new THREE.Vector3();
const _vP1 = new THREE.Vector3();
const _vPole = new THREE.Vector3();
const _pts = Array.from({ length: 12 }, () => new THREE.Vector3());
const _hip = new THREE.Vector3();
const _chest = new THREE.Vector3();

// 1:1 复刻 MygoLivePractice 共享几何体（圆润胶囊统一阶段 A 质感，单位长度 = 1.0）
const cyl = (r) => new THREE.CylinderGeometry(r, r, 1, 10);
const capUnit = (r, seg = 10) => new THREE.CapsuleGeometry(r, Math.max(0.02, 1 - 2 * r), 4, seg);
const SHARED_GEO = {
  torso: capUnit(0.155, 12),
  pelvis: SHARED_CHAR_GEO.pelvisCapsule,
  neck: SHARED_CHAR_GEO.neckCyl,
  thigh: capUnit(0.068, 10),
  shin: capUnit(0.056, 10),
  upper: capUnit(0.045, 10),
  fore: capUnit(0.038, 10),
  sleeve: capUnit(0.058, 10),
  jointBallArm: SHARED_CHAR_GEO.elbowBall,
  jointBallLeg: SHARED_CHAR_GEO.kneeBall,
  wristband: SHARED_CHAR_GEO.wristband,
  hand: SHARED_CHAR_GEO.handBall,
  pen: cyl(0.022),
  penGlow: cyl(0.048),
  // 1:1 MygoLivePractice UO 化学棒（底部黑握柄 + 炽白灯芯 + 橙红发光管 + 锥形转圈残影光轮！）
  uoGrip: new THREE.CylinderGeometry(0.018, 0.016, 0.085, 8),
  uoCore: new THREE.CylinderGeometry(0.015, 0.015, 0.23, 8),
  uoTube: new THREE.CylinderGeometry(0.024, 0.022, 0.25, 10),
  uoGlow: new THREE.CylinderGeometry(0.052, 0.044, 0.27, 10),
  uoRing: new THREE.CylinderGeometry(0.105, 0.233, 0.315, 24, 1, true),
};

let _uoRingTex = null;
let _uoSparkTex = null;
let _defaultFaceTex = null;

function getDefaultFaceTex() {
  if (!_defaultFaceTex) _defaultFaceTex = createCleanFaceTexture('#f6d2be');
  return _defaultFaceTex;
}

function getUoRingTexture() {
  if (_uoRingTex) return _uoRingTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0.0, 'rgba(255, 236, 170, 0.0)');
  grad.addColorStop(0.28, 'rgba(255, 148, 36, 0.65)');
  grad.addColorStop(0.65, 'rgba(255, 96, 14, 0.92)');
  grad.addColorStop(1.0, 'rgba(255, 68, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  _uoRingTex = new THREE.CanvasTexture(c);
  _uoRingTex.colorSpace = THREE.SRGBColorSpace;
  return _uoRingTex;
}

function getUoSparkTexture() {
  if (_uoSparkTex) return _uoSparkTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, 'rgba(255, 255, 235, 1.0)');
  g.addColorStop(0.3, 'rgba(255, 180, 56, 0.92)');
  g.addColorStop(0.68, 'rgba(255, 92, 10, 0.35)');
  g.addColorStop(1, 'rgba(255, 60, 0, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  _uoSparkTex = new THREE.CanvasTexture(c);
  _uoSparkTex.colorSpace = THREE.SRGBColorSpace;
  return _uoSparkTex;
}

// 1:1 MygoLivePractice vt(mesh, pA, pB)：将单位长度柱体精确拉伸、居中并定向连接两点 pA -> pB！
export function placeLimbBetween(mesh, a, b) {
  _v1.subVectors(b, a);
  const len = _v1.length() || 1e-4;
  mesh.position.addVectors(a, b).multiplyScalar(0.5);
  mesh.scale.set(mesh.userData.sx || 1, len, mesh.userData.sz || 1);
  mesh.quaternion.setFromUnitVectors(UP, _v1.multiplyScalar(1 / len));
}

// 1:1 MygoLivePractice Kn(start, target, len1, len2, poleDir, outMid, outEnd)：解析 2 骨 IK！
export function solveTwoBoneIK(start, target, L1, L2, pole, outElbow, outWrist) {
  _v1.subVectors(target, start);
  const rawD = _v1.length() || 1e-4;
  const clampedD = Math.min(Math.max(rawD, 0.06), L1 + L2 - 0.003);
  _v1.multiplyScalar(1 / rawD);
  const d = (L1 * L1 - L2 * L2 + clampedD * clampedD) / (2 * clampedD);
  const h = Math.sqrt(Math.max(0, L1 * L1 - d * d));
  _v2.copy(pole).addScaledVector(_v1, -pole.dot(_v1));
  if (_v2.lengthSq() < 1e-6) _v2.set(0, 0, 1);
  _v2.normalize();
  outElbow.copy(start).addScaledVector(_v1, d).addScaledVector(_v2, h);
  outWrist.copy(start).addScaledVector(_v1, clampedD);
}

export function getWotageiDurationSec(moveId, bpm = 175) {
  const data = WOTAGEI_POSES[moveId];
  if (!data) return 4.0;
  const safeBpm = Math.max(120, Math.min(220, bpm || 175));
  return (data.beats * 60) / safeBpm;
}

/**
 * 1:1 复刻 MygoLivePractice projectPose + techniquePose：
 * 精确采样 12 关节 3D 坐标（0:左肩 1:右肩 2:左肘 3:右肘 4:左腕 5:右腕 6:左髋 7:右髋 8:左膝 9:右膝 10:左脚 11:右脚）
 */
export function sampleWotageiPoints(moveId, progress01) {
  const data = WOTAGEI_POSES[moveId];
  if (!data || !data.frames?.length) return null;

  const frames = data.frames;
  const p = Math.max(0, Math.min(0.9999, progress01));
  const f = p * (frames.length - 1);
  const i0 = Math.floor(f);
  const i1 = Math.min(frames.length - 1, i0 + 1);
  const w = f - i0;
  const f0 = frames[i0];
  const f1 = frames[i1];

  const heel0 = Math.max(f0[10][1], f0[11][1]);
  const heel1 = Math.max(f1[10][1], f1[11][1]);
  const heel = heel0 + (heel1 - heel0) * w;

  let rootX = 0;
  if (data.root === 'feet') {
    const r0 = (f0[10][0] + f0[11][0]) * 0.5;
    const r1 = (f1[10][0] + f1[11][0]) * 0.5;
    rootX = r0 + (r1 - r0) * w;
  }

  for (let j = 0; j < 12; j++) {
    const px = f0[j][0] + (f1[j][0] - f0[j][0]) * w;
    const py = f0[j][1] + (f1[j][1] - f0[j][1]) * w;
    _pts[j].set(-(px - rootX) * BODY_SCALE, 0.05 + (heel - py) * BODY_SCALE, DEPTH[j]);
  }
  _hip.addVectors(_pts[6], _pts[7]).multiplyScalar(0.5);
  _chest.addVectors(_pts[0], _pts[1]).multiplyScalar(0.5);
  return { points: _pts, hip: _hip, chest: _chest };
}

/**
 * 构建 1:1 MygoLivePractice 风格 12 关节逐骨连接躯体（挂载于玩家或圈内 NPC root 下，开打地下艺/UO转圈时直接切换显隐！）
 */
export function createExact12JointRig({
  shirtColor = '#f1f5f9',
  pantsColor = '#171923',
  skinColor = '#f6d2be',
  hairColor = '#1e1b29',
  shoeColor = '#ffffff',
  penColor = '#ff5ca8',
  includeUo = true,
  shirtTex = null,
  faceTex = null,
  hairStyle = 'short',
  wristColor = null,
} = {}) {
  const group = new THREE.Group();
  group.visible = false;

  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.65 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.85 });
  const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.58 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.55 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: shoeColor, roughness: 0.45 });
  const soleMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.55 });
  const faceMat = new THREE.MeshStandardMaterial({ map: faceTex || getDefaultFaceTex(), roughness: 0.6 });
  const wristMat = new THREE.MeshStandardMaterial({ color: wristColor || penColor, roughness: 0.45, metalness: 0.05 });

  const torsoPivot = new THREE.Group();
  group.add(torsoPivot);
  const torso = new THREE.Mesh(SHARED_GEO.torso, shirtMat);
  torso.userData.sx = 1.26;
  torso.userData.sz = 0.78;
  const pelvis = new THREE.Mesh(SHARED_GEO.pelvis, pantsMat);
  const neck = new THREE.Mesh(SHARED_GEO.neck, skinMat);
  torsoPivot.add(torso, pelvis, neck);

  const printHolder = new THREE.Group();
  group.add(printHolder);
  if (shirtTex) {
    attachShirtPrintPatches(printHolder, shirtTex, { front: true, back: true, y: 0.0 });
  }

  const headGroup = new THREE.Group();
  group.add(headGroup);
  buildStylizedHead(headGroup, { skinMat, faceMat, hairMat, hairStyle, faceDir: -1 });
  const head = headGroup;
  const hair = headGroup;

  const penMat = new THREE.MeshBasicMaterial({ color: penColor });
  const penGlowMat = new THREE.MeshBasicMaterial({
    color: penColor,
    transparent: true,
    opacity: 0.44,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const makeSide = (sideSign) => {
    const thigh = new THREE.Mesh(SHARED_GEO.thigh, pantsMat);
    const kneeBall = new THREE.Mesh(SHARED_GEO.jointBallLeg, pantsMat);
    const shin = new THREE.Mesh(SHARED_GEO.shin, pantsMat);
    const foot = new THREE.Group();
    const sneakerUpper = new THREE.Mesh(SHARED_CHAR_GEO.sneakerUpper, shoeMat);
    sneakerUpper.position.y = 0.005;
    const sneakerSole = new THREE.Mesh(SHARED_CHAR_GEO.sneakerSole, soleMat);
    sneakerSole.position.y = -0.0175;
    foot.add(sneakerUpper, sneakerSole);
    const sleeve = new THREE.Mesh(SHARED_GEO.sleeve, shirtMat);
    const upper = new THREE.Mesh(SHARED_GEO.upper, skinMat);
    const elbowBall = new THREE.Mesh(SHARED_GEO.jointBallArm, skinMat);
    const fore = new THREE.Mesh(SHARED_GEO.fore, skinMat);
    const wristband = new THREE.Mesh(SHARED_GEO.wristband, wristMat);
    const hand = new THREE.Mesh(SHARED_GEO.hand, skinMat);
    const pen = new THREE.Mesh(SHARED_GEO.pen, penMat);
    const penGlow = new THREE.Mesh(SHARED_GEO.penGlow, penGlowMat);
    const tipTop = new THREE.Object3D();
    const tipBot = new THREE.Object3D();
    group.add(
      thigh, kneeBall, shin, foot, sleeve, upper, elbowBall, fore, wristband, hand,
      pen, penGlow, tipTop, tipBot
    );

    let uoStick = null;
    let uoRing = null;
    if (includeUo) {
      uoStick = createExactUoStickMesh();
      uoStick.group.visible = false;
      uoRing = new THREE.Mesh(
        SHARED_GEO.uoRing,
        new THREE.MeshBasicMaterial({
          map: getUoRingTexture(),
          color: '#ff7b1c',
          transparent: true,
          opacity: 0.44,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      uoRing.visible = false;
      group.add(uoStick.group, uoRing);
    }

    return {
      sideSign,
      thigh, kneeBall, shin, foot, sneakerUpper, sneakerSole,
      sleeve, upper, elbowBall, fore, wristband, hand,
      pen, penGlow, tipTop, tipBot, uoStick, uoRing,
    };
  };

  const left = makeSide(-1);
  const right = makeSide(1);

  let uoSpark = null;
  if (includeUo) {
    const spMat = new THREE.SpriteMaterial({
      map: getUoSparkTexture(),
      color: '#ffdf88',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    uoSpark = new THREE.Sprite(spMat);
    uoSpark.visible = false;
    group.add(uoSpark);
  }

  return {
    group,
    torsoPivot,
    torso,
    pelvis,
    neck,
    printHolder,
    headGroup,
    head,
    hair,
    left,
    right,
    penMat,
    penGlowMat,
    uoSpark,
    setPenColor(col) {
      penMat.color.copy(col);
      penGlowMat.color.copy(col);
    },
  };
}

/**
 * 构建 1:1 MygoLivePractice 大闪 UO 实体棒（原点 y=0 精准位于底部手心握持处，y=+0.02~+0.28 为炽白芯+橙红发光体！）
 */
export function createExactUoStickMesh() {
  const group = new THREE.Group();
  const grip = new THREE.Mesh(
    SHARED_GEO.uoGrip,
    new THREE.MeshStandardMaterial({ color: '#1e1612', roughness: 0.65, metalness: 0.25 })
  );
  grip.position.y = -0.028;

  const coreMat = new THREE.MeshBasicMaterial({ color: '#fff8d6' });
  const core = new THREE.Mesh(SHARED_GEO.uoCore, coreMat);
  core.position.y = 0.148;

  const tubeMat = new THREE.MeshBasicMaterial({
    color: '#ff7308',
    transparent: true,
    opacity: 0.88,
  });
  const tube = new THREE.Mesh(SHARED_GEO.uoTube, tubeMat);
  tube.position.y = 0.15;

  const glowMat = new THREE.MeshBasicMaterial({
    color: '#ff8a1e',
    transparent: true,
    opacity: 0.52,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const glow = new THREE.Mesh(SHARED_GEO.uoGlow, glowMat);
  glow.position.y = 0.155;

  const tipTop = new THREE.Object3D();
  tipTop.position.set(0, 0.285, 0);
  const tipBot = new THREE.Object3D();
  tipBot.position.set(0, 0.04, 0);

  group.add(grip, core, tube, glow, tipTop, tipBot);
  return { group, coreMat, tubeMat, glowMat, tipTop, tipBot };
}

function syncExactRigTorso(rig, hip, chest, upDir) {
  if (rig.pelvis) {
    rig.pelvis.position.copy(hip);
    rig.pelvis.quaternion.setFromUnitVectors(UP, upDir);
  }
  if (rig.neck) {
    rig.neck.position.copy(chest).addScaledVector(upDir, 0.02);
    rig.neck.quaternion.setFromUnitVectors(UP, upDir);
  }
  if (rig.printHolder) {
    rig.printHolder.position.copy(rig.torso.position);
    rig.printHolder.quaternion.copy(rig.torso.quaternion);
  }
  if (rig.headGroup) {
    rig.headGroup.position.copy(chest).addScaledVector(upDir, 0.23);
    rig.headGroup.quaternion.setFromUnitVectors(UP, upDir);
  }
}

/**
 * 用 1:1 MygoLivePractice 的逐骨连接数学驱动 12 关节地下艺躯体（雷蛇 / 龙矛 / 村正 / 禅蛇）！
 */
export function updateExact12JointWotageiRig(rig, moveId, progress01, penColorObj) {
  if (!rig) return null;
  const sample = sampleWotageiPoints(moveId, progress01);
  if (!sample) return null;
  const { points, hip, chest } = sample;

  rig.group.visible = true;
  if (penColorObj) rig.setPenColor(penColorObj);
  if (rig.uoSpark) rig.uoSpark.visible = false;

  // 1. 躯干 + 头部（与 MygoLivePractice ea() 完全一致）
  placeLimbBetween(rig.torso, hip, chest);
  _vN.subVectors(chest, hip);
  if (_vN.lengthSq() < 1e-5) _vN.copy(UP);
  else _vN.normalize();
  syncExactRigTorso(rig, hip, chest, _vN);

  // 2. 双腿 & 双臂 & 顺手腕方向延伸的发光棒（0:LSh 1:RSh 2:LEl 3:REl 4:LWr 5:RWr 6:LHip 7:RHip 8:LKnee 9:RKnee 10:LFoot 11:RFoot）
  const applySide = (side, shI, elI, wrI, hipI, knI, ftI) => {
    if (side.uoStick) side.uoStick.group.visible = false;
    if (side.uoRing) side.uoRing.visible = false;
    side.pen.visible = true;
    side.penGlow.visible = true;

    placeLimbBetween(side.thigh, points[hipI], points[knI]);
    side.kneeBall.position.copy(points[knI]);
    placeLimbBetween(side.shin, points[knI], points[ftI]);
    side.foot.position.set(points[ftI].x, points[ftI].y - 0.015, points[ftI].z - 0.055);
    side.foot.rotation.set(0, 0, 0);

    _vP0.copy(points[shI]).lerp(points[elI], 0.46);
    placeLimbBetween(side.sleeve, points[shI], _vP0);
    placeLimbBetween(side.upper, points[shI], points[elI]);
    side.elbowBall.position.copy(points[elI]);
    placeLimbBetween(side.fore, points[elI], points[wrI]);
    _vW.subVectors(points[wrI], points[elI]);
    if (_vW.lengthSq() < 1e-5) _vW.copy(UP);
    else _vW.normalize();
    side.wristband.position.copy(points[wrI]).addScaledVector(_vW, -0.035);
    side.wristband.quaternion.setFromUnitVectors(UP, _vW);
    side.hand.position.copy(points[wrI]);

    // 顺前臂 (elbow -> wrist) 自然延伸 36cm 荧光棒（保留 18% 向上融合，挥斩划弧与 MygoLivePractice 质感完全同步！）
    _vN.subVectors(points[wrI], points[elI]);
    if (_vN.lengthSq() < 1e-5) _vN.copy(UP);
    else _vN.normalize();
    _vN.multiplyScalar(0.84).addScaledVector(UP, 0.16).normalize();

    _vP0.copy(points[wrI]).addScaledVector(_vN, -0.03);
    _vP1.copy(points[wrI]).addScaledVector(_vN, 0.36);
    placeLimbBetween(side.pen, _vP0, _vP1);
    placeLimbBetween(side.penGlow, points[wrI], _vP1);
    side.tipBot.position.copy(points[wrI]).addScaledVector(_vN, 0.05);
    side.tipTop.position.copy(_vP1);
  };

  applySide(rig.left, 0, 2, 4, 6, 8, 10);
  applySide(rig.right, 1, 3, 5, 7, 9, 11);

  return {
    hip: hip.clone(),
    chest: chest.clone(),
    lElbow: points[2].clone(),
    rElbow: points[3].clone(),
    lWrist: points[4].clone(),
    rWrist: points[5].clone(),
  };
}

/**
 * 1:1 复刻 MygoLivePractice UO グルグル（大闪转圈）到 3D 躯体（玩家 3P 与 全场「宴/空」猴子共用！）：
 * - 0 ~ 0.40s：双手胸前合拢掰折大闪 + 耀眼金白爆闪火花！
 * - 0.40s 起：左右手在胸前两侧 (±0.18m, 眼/胸高, 前方 0.30m) 紧握大闪底部，两根炽橙发光管朝中线对倾 (22°锥角)，严格 180° 反相在胸前交替高速滚动 + 橙红残影光轮！
 */
export function updateExactUoSpinRig(rig, uoAgeSec, uoPhase, elapsed) {
  if (!rig) return;
  rig.group.visible = true;

  // 稳定微蹲站姿 + 轻快弹跳节奏
  const hop = Math.abs(Math.sin(elapsed * 8.4)) * 0.07;
  _hip.set(0, 0.92 + hop, 0.02);
  _chest.set(0, 1.46 + hop, -0.03);
  placeLimbBetween(rig.torso, _hip, _chest);
  _vN.subVectors(_chest, _hip);
  if (_vN.lengthSq() < 1e-5) _vN.copy(UP);
  else _vN.normalize();
  syncExactRigTorso(rig, _hip, _chest, _vN);

  const isCracking = uoAgeSec < 0.42;
  const crackP = Math.min(1, uoAgeSec / 0.42);
  const cAng = 0.384; // MygoLivePractice 原版 22° 圆锥半角！
  const cS = Math.sin(cAng);
  const cC = Math.cos(cAng);

  const updateSide = (side) => {
    const w = side.sideSign; // -1 左手, +1 右手
    side.pen.visible = false;
    side.penGlow.visible = false;

    // 微微张开稳定下盘
    _vP0.set(w * 0.12, 0.92 + hop, 0.02);
    _vP1.set(w * 0.18, 0.48 + hop * 0.45, -0.06);
    _v3.set(w * 0.20, 0.05, 0.0);
    placeLimbBetween(side.thigh, _vP0, _vP1);
    side.kneeBall.position.copy(_vP1);
    placeLimbBetween(side.shin, _vP1, _v3);
    side.foot.position.set(_v3.x, 0.035, -0.05);
    side.foot.rotation.set(0, 0, 0);

    _vS.set(w * 0.22, _chest.y - 0.04, _chest.z);
    if (isCracking) {
      // 1:1 掰折大闪：双手从 ±0.23m 猛然向中心 0.055m 折压再弹出！
      const sep = crackP < 0.48 ? 0.23 - 0.175 * (crackP / 0.48) : 0.055 + 0.165 * ((crackP - 0.48) / 0.52);
      const cy = crackP < 0.48 ? 0.04 + 0.06 * (crackP / 0.48) : 0.10 + 0.20 * ((crackP - 0.48) / 0.52);
      _vW.set(w * sep, _vS.y + cy, _vS.z - 0.36);
      _vN.set(-w * 0.62, 0.72, -0.30).normalize();
    } else {
      // 1:1 MygoLivePractice 胸前交替滚动：左手相位 uoPhase，右手相位 uoPhase + π，手腕画半径 10.5cm 紧圆，发光管指向中线交错滚转！
      const uA = uoPhase + (w > 0 ? Math.PI : 0);
      const uR = 0.105;
      _vW.set(w * 0.18, _vS.y + 0.36 + Math.cos(uA) * uR, _vS.z - 0.30 - Math.sin(uA) * uR);
      _vN.set(-w * cC, Math.cos(uA) * cS, -Math.sin(uA) * cS).normalize();
    }

    _vPole.set(w * 0.7, -1.0, 0.25);
    solveTwoBoneIK(_vS, _vW, 0.34, 0.33, _vPole, _vE, _v3);
    _vP0.copy(_vS).lerp(_vE, 0.46);
    placeLimbBetween(side.sleeve, _vS, _vP0);
    placeLimbBetween(side.upper, _vS, _vE);
    side.elbowBall.position.copy(_vE);
    placeLimbBetween(side.fore, _vE, _v3);
    _vP1.subVectors(_v3, _vE);
    if (_vP1.lengthSq() < 1e-5) _vP1.copy(UP);
    else _vP1.normalize();
    side.wristband.position.copy(_v3).addScaledVector(_vP1, -0.03);
    side.wristband.quaternion.setFromUnitVectors(UP, _vP1);
    side.hand.position.copy(_v3);

    if (side.uoStick) {
      side.uoStick.group.visible = true;
      side.uoStick.group.position.copy(_v3);
      side.uoStick.group.quaternion.setFromUnitVectors(UP, _vN);
      const fl = 0.88 + 0.12 * Math.sin(elapsed * 42 + w);
      side.uoStick.glowMat.opacity = (isCracking ? 0.32 + crackP * 0.4 : 0.58) * fl;

      side.tipBot.position.copy(_v3).addScaledVector(_vN, 0.04);
      side.tipTop.position.copy(_v3).addScaledVector(_vN, 0.285);
    }

    if (side.uoRing) {
      side.uoRing.visible = !isCracking;
      if (!isCracking) {
        side.uoRing.position.copy(_v3).addScaledVector(_vN, 0.14);
        side.uoRing.rotation.set(0, 0, -w * Math.PI * 0.5);
        side.uoRing.material.opacity = 0.36 + 0.12 * Math.sin(elapsed * 26 + w);
      }
    }
  };

  updateSide(rig.left);
  updateSide(rig.right);

  if (rig.uoSpark) {
    const showSp = isCracking && crackP >= 0.42 && crackP <= 0.88;
    rig.uoSpark.visible = showSp;
    if (showSp) {
      const sf = 1 - (crackP - 0.42) / 0.46;
      const sc = 0.36 + (1 - sf) * 0.52;
      rig.uoSpark.position.set(0, _chest.y + 0.16, _chest.z - 0.42);
      rig.uoSpark.scale.set(sc, sc, 1);
      rig.uoSpark.material.opacity = Math.min(1, sf * 1.15);
    }
  }
}

/**
 * 第一人称视角（主観）1:1 MygoLivePractice 胸前交替滚动 UO 转圈！
 * 左右手分别在画面两侧紧握大闪底部，两根炽白-橙红发光管朝中央横指、在眼前 180° 反相交替滚转 + 橙光残影轮！
 */
export function applyExactUoSpinToFirstPerson(fpRig, uoAgeSec, uoPhase, dt = 0.016) {
  if (!fpRig) return;
  const isCracking = uoAgeSec < 0.40;
  const crackP = Math.min(1, uoAgeSec / 0.40);
  const cAng = 0.384;
  const cS = Math.sin(cAng);
  const cC = Math.cos(cAng);
  const alpha = 1 - Math.exp(-32 * dt);

  const applyFpHand = (fpArm, w) => {
    let tx, ty, tz;
    if (isCracking) {
      const sep = crackP < 0.48 ? 0.24 - 0.17 * (crackP / 0.48) : 0.07 + 0.15 * ((crackP - 0.48) / 0.52);
      tx = w * sep;
      ty = -0.18 + crackP * 0.12;
      tz = -0.44;
      _vN.set(-w * 0.62, 0.72, -0.30).normalize();
    } else {
      const uA = uoPhase + (w > 0 ? Math.PI : 0);
      const uR = 0.088;
      tx = w * 0.21;
      ty = -0.08 + Math.cos(uA) * uR;
      tz = -0.43 - Math.sin(uA) * uR;
      _vN.set(-w * cC, Math.cos(uA) * cS, -Math.sin(uA) * cS).normalize();
    }

    fpArm.group.position.x += (tx - fpArm.group.position.x) * alpha;
    fpArm.group.position.y += (ty - fpArm.group.position.y) * alpha;
    fpArm.group.position.z += (tz - fpArm.group.position.z) * alpha;

    // 手臂根部归零旋转，直接用精确四元数将握在底部的大闪指向 N（发光管向画面中央横指交错滚动！）
    fpArm.group.rotation.set(0, 0, 0);
    fpArm.wrist.quaternion.setFromUnitVectors(UP, _vN);
  };

  applyFpHand(fpRig.left, -1);
  applyFpHand(fpRig.right, 1);
}

/**
 * 第一人称视角（主観）同步 1:1 地下艺双臂与荧光棒精确光刃方向！
 */
export function applyWotageiPoseToFirstPerson(fpRig, poseInfo, dt = 0.016) {
  if (!fpRig || !poseInfo) return;
  const eyeY = poseInfo.chest.y + 0.18;
  const alpha = 1 - Math.exp(-28 * dt);

  const mapHand = (fpArm, wrist, elbow) => {
    const tx = Math.max(-0.58, Math.min(0.58, (wrist.x - poseInfo.chest.x) * 0.78));
    const ty = Math.max(-0.48, Math.min(0.42, (wrist.y - eyeY) * 0.74));
    const tz = Math.max(-0.62, Math.min(-0.34, -0.44 + (wrist.z - poseInfo.chest.z) * 0.75));
    fpArm.group.position.x += (tx - fpArm.group.position.x) * alpha;
    fpArm.group.position.y += (ty - fpArm.group.position.y) * alpha;
    fpArm.group.position.z += (tz - fpArm.group.position.z) * alpha;

    fpArm.group.rotation.set(0, 0, 0);
    _vN.subVectors(wrist, elbow);
    if (_vN.lengthSq() < 1e-5) _vN.copy(UP);
    else _vN.normalize();
    _vN.multiplyScalar(0.84).addScaledVector(UP, 0.16).normalize();
    fpArm.wrist.quaternion.setFromUnitVectors(UP, _vN);
  };

  mapHand(fpRig.left, poseInfo.lWrist, poseInfo.lElbow);
  mapHand(fpRig.right, poseInfo.rWrist, poseInfo.rElbow);
}
