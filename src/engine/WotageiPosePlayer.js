import * as THREE from 'three';
import WOTAGEI_POSES from '../data/wotageiPosesData.json';

// 1:1 复刻 MygoLivePractice 地下艺 12 关节真实骨骼运动学参数
const BODY_SCALE = 0.59;
const DEPTH = [0, 0, -0.08, -0.115, -0.16, -0.215, 0.025, 0.025, -0.075, -0.075, 0, 0];

export const WOTAGEI_1TO1_IDS = new Set(['thundersnake', 'dragoon_spear', 'muramasa', 'zensnake']);

const DOWN = new THREE.Vector3(0, -1, 0);
const UP = new THREE.Vector3(0, 1, 0);

// 复用临时数学对象，避免 60fps 产生 GC 抖动
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vX = new THREE.Vector3();
const _vY = new THREE.Vector3();
const _vZ = new THREE.Vector3();
const _mat = new THREE.Matrix4();
const _qTorso = new THREE.Quaternion();
const _qInvTorso = new THREE.Quaternion();
const _qSh = new THREE.Quaternion();
const _qInvSh = new THREE.Quaternion();
const _qHip = new THREE.Quaternion();
const _qInvHip = new THREE.Quaternion();
const _pts = Array.from({ length: 12 }, () => new THREE.Vector3());

export function getWotageiDurationSec(moveId, bpm = 175) {
  const data = WOTAGEI_POSES[moveId];
  if (!data) return 4.0;
  const safeBpm = Math.max(120, Math.min(220, bpm || 175));
  return (data.beats * 60) / safeBpm;
}

/**
 * 按当前拍数插值采样 1:1 12 关节 3D 局部坐标（与 MygoLivePractice projectPose 数学完全一致）
 * 关节编号:
 * 0:左肩 1:右肩 2:左肘 3:右肘 4:左腕 5:右腕 6:左髋 7:右髋 8:左膝 9:右膝 10:左脚 11:右脚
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
  return _pts;
}

/**
 * 将精确 12 关节 3D 骨骼矢量 1:1 解算到 3D 玩家化身 / 圈内同步观众模型（四元数无万向节锁，精准还原每一帧角度！）
 */
export function applyWotageiPoseToAvatar(avatar, moveId, progress01, baseHipY = 0.90) {
  if (!avatar) return null;
  const pts = sampleWotageiPoints(moveId, progress01);
  if (!pts) return null;

  const hipMidX = (pts[6].x + pts[7].x) * 0.5;
  const hipMidY = (pts[6].y + pts[7].y) * 0.5;
  const hipMidZ = (pts[6].z + pts[7].z) * 0.5;

  const chestMidX = (pts[0].x + pts[1].x) * 0.5;
  const chestMidY = (pts[0].y + pts[1].y) * 0.5;
  const chestMidZ = (pts[0].z + pts[1].z) * 0.5;

  // 1. 躯干精准朝向（由骨盆中点->胸口中点定义脊柱轴 Y，左肩->右肩定义横轴 X）
  _vY.set(chestMidX - hipMidX, chestMidY - hipMidY, chestMidZ - hipMidZ);
  if (_vY.lengthSq() < 1e-5) _vY.copy(UP);
  else _vY.normalize();

  _vX.set(pts[1].x - pts[0].x, pts[1].y - pts[0].y, pts[1].z - pts[0].z);
  if (_vX.lengthSq() < 1e-5) _vX.set(1, 0, 0);
  else _vX.normalize();

  // 确保正面朝 -Z（右手系：X 向右，Y 向上，Z 向后背）
  _vZ.crossVectors(_vX, _vY);
  if (_vZ.lengthSq() < 1e-5) _vZ.set(0, 0, 1);
  else _vZ.normalize();
  if (_vZ.z < 0) _vZ.negate();
  _vX.crossVectors(_vY, _vZ).normalize();

  _mat.makeBasis(_vX, _vY, _vZ);
  _qTorso.setFromRotationMatrix(_mat);
  avatar.torsoPivot.quaternion.copy(_qTorso);
  _qInvTorso.copy(_qTorso).invert();

  if (avatar.head) {
    avatar.head.rotation.set(0.05, 0, 0);
  }

  // 2. 精确解算双臂（上臂 shoulder -> elbow，前臂+荧光棒 elbow -> wrist）
  const solveArm = (arm, shIdx, elIdx, wrIdx) => {
    _vA.subVectors(pts[elIdx], pts[shIdx]);
    if (_vA.lengthSq() > 1e-5) {
      _vA.normalize().applyQuaternion(_qInvTorso);
      _qSh.setFromUnitVectors(DOWN, _vA);
      arm.shoulder.quaternion.copy(_qSh);
      _qInvSh.copy(_qSh).invert();

      _vB.subVectors(pts[wrIdx], pts[elIdx]);
      if (_vB.lengthSq() > 1e-5) {
        _vB.normalize().applyQuaternion(_qInvTorso).applyQuaternion(_qInvSh);
        arm.elbow.quaternion.setFromUnitVectors(DOWN, _vB);
      } else {
        arm.elbow.quaternion.identity();
      }
    }
  };
  solveArm(avatar.leftArm, 0, 2, 4);
  solveArm(avatar.rightArm, 1, 3, 5);

  // 3. 精确解算双腿（大腿 hip -> knee，小腿 knee -> foot，1:1 还原宽马步、深蹲贴地斩、交叉步与禅蛇跃起！）
  const solveLeg = (leg, hipIdx, kneeIdx, footIdx) => {
    _vA.subVectors(pts[kneeIdx], pts[hipIdx]);
    if (_vA.lengthSq() > 1e-5) {
      _vA.normalize();
      _qHip.setFromUnitVectors(DOWN, _vA);
      leg.hip.quaternion.copy(_qHip);
      _qInvHip.copy(_qHip).invert();

      _vB.subVectors(pts[footIdx], pts[kneeIdx]);
      if (_vB.lengthSq() > 1e-5) {
        _vB.normalize().applyQuaternion(_qInvHip);
        leg.knee.quaternion.setFromUnitVectors(DOWN, _vB);
      } else {
        leg.knee.quaternion.identity();
      }
    }
  };
  solveLeg(avatar.leftLeg, 6, 8, 10);
  solveLeg(avatar.rightLeg, 7, 9, 11);

  const minFootY = Math.min(pts[10].y, pts[11].y);
  const bodyDrop = Math.max(-0.55, Math.min(0.45, hipMidY - baseHipY));
  const jumpLift = Math.max(0, minFootY - 0.14);

  return {
    offsetX: Math.max(-0.75, Math.min(0.75, hipMidX)),
    bodyDrop,
    jumpLift,
    lWrist: pts[4].clone(),
    rWrist: pts[5].clone(),
    lElbow: pts[2].clone(),
    rElbow: pts[3].clone(),
    chestY: chestMidY,
  };
}

/**
 * 将 1:1 地下艺手腕与前臂矢量同步映射到第一人称双臂（fpRig），让主视角同样清晰看见真实光刃轨迹！
 */
export function applyWotageiPoseToFirstPerson(fpRig, poseInfo, dt = 0.016) {
  if (!fpRig || !poseInfo) return;
  const eyeY = poseInfo.chestY + 0.16;
  const alpha = 1 - Math.exp(-26 * dt);

  const mapHand = (fpArm, wrist, elbow, side) => {
    const tx = Math.max(-0.62, Math.min(0.62, (wrist.x - poseInfo.offsetX) * 0.72));
    const ty = Math.max(-0.54, Math.min(0.42, (wrist.y - eyeY) * 0.68));
    const tz = Math.max(-0.68, Math.min(-0.34, -0.46 + wrist.z * 0.65));
    fpArm.group.position.x += (tx - fpArm.group.position.x) * alpha;
    fpArm.group.position.y += (ty - fpArm.group.position.y) * alpha;
    fpArm.group.position.z += (tz - fpArm.group.position.z) * alpha;

    const dx = wrist.x - elbow.x;
    const dy = wrist.y - elbow.y;
    const rx = Math.max(-1.1, Math.min(1.4, dy * 2.2));
    const rz = Math.max(-1.5, Math.min(1.5, -dx * 2.5 + side * 0.12));
    fpArm.group.rotation.x += (rx - fpArm.group.rotation.x) * alpha;
    fpArm.group.rotation.y += (0 - fpArm.group.rotation.y) * alpha;
    fpArm.group.rotation.z += (rz - fpArm.group.rotation.z) * alpha;
    fpArm.wrist.rotation.x += (-0.35 - fpArm.wrist.rotation.x) * alpha;
    fpArm.wrist.rotation.z += (-dx * 0.85 - fpArm.wrist.rotation.z) * alpha;
  };

  mapHand(fpRig.left, poseInfo.lWrist, poseInfo.lElbow, -1);
  mapHand(fpRig.right, poseInfo.rWrist, poseInfo.rElbow, 1);
}
