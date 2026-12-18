import * as THREE from 'three';
import { createExact12JointRig } from './WotageiPosePlayer';
import {
  SHARED_CHAR_GEO,
  createCleanFaceTexture,
  createContactShadowMesh,
  attachShirtPrintPatches,
  buildStylizedHead,
} from './CharacterMeshKit';

// 实时荧光棒光轨拖尾（Ribbon Trail）—— 让挥棒、落ちサビ、サンダースネイク、ロザリオ拥有震撼真光轨残影！
export class PenlightTrail {
  constructor(segments = 18) {
    this.segments = segments;
    this.points = Array.from({ length: segments }, () => ({
      top: new THREE.Vector3(),
      bot: new THREE.Vector3(),
    }));
    this.initialized = false;

    const vertCount = segments * 2;
    this.positions = new Float32Array(vertCount * 3);
    this.colors = new Float32Array(vertCount * 3);
    const indices = [];
    for (let i = 0; i < segments - 1; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    geo.setIndex(indices);

    this.mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
  }

  reset() {
    this.initialized = false;
    this.mesh.visible = false;
  }

  update(tipWorldTop, tipWorldBot, colorObj, active, intensity = 1.0) {
    if (!active) {
      this.reset();
      return;
    }
    this.mesh.visible = true;

    if (!this.initialized) {
      for (let i = 0; i < this.segments; i++) {
        this.points[i].top.copy(tipWorldTop);
        this.points[i].bot.copy(tipWorldBot);
      }
      this.initialized = true;
    } else {
      for (let i = this.segments - 1; i > 0; i--) {
        this.points[i].top.copy(this.points[i - 1].top);
        this.points[i].bot.copy(this.points[i - 1].bot);
      }
      this.points[0].top.copy(tipWorldTop);
      this.points[0].bot.copy(tipWorldBot);
    }

    const posAttr = this.mesh.geometry.attributes.position;
    const colAttr = this.mesh.geometry.attributes.color;
    for (let i = 0; i < this.segments; i++) {
      const fade = Math.pow(1 - i / (this.segments - 1), 1.6) * intensity;
      const p = this.points[i];
      const idx = i * 2;

      posAttr.setXYZ(idx, p.top.x, p.top.y, p.top.z);
      posAttr.setXYZ(idx + 1, p.bot.x, p.bot.y, p.bot.z);

      colAttr.setXYZ(idx, colorObj.r * fade, colorObj.g * fade, colorObj.b * fade);
      colAttr.setXYZ(idx + 1, colorObj.r * fade * 0.45, colorObj.g * fade * 0.45, colorObj.b * fade * 0.45);
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
  }
}

// 绘制玩家白色本命应援 T 恤背面印字贴图
function createPlayerShirtBackTexture(groupShort, oshiName, accentHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = accentHex || '#ec4899';
  ctx.lineWidth = 8;
  ctx.strokeRect(24, 28, 208, 198);

  ctx.fillStyle = '#0f172a';
  ctx.font = '900 26px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText((groupShort || 'STARLIGHT').slice(0, 10), 128, 76);

  ctx.fillStyle = accentHex || '#ec4899';
  ctx.font = '900 50px "Microsoft YaHei", sans-serif';
  ctx.fillText((oshiName || '本命推').slice(0, 4), 128, 152);

  ctx.fillStyle = '#475569';
  ctx.font = 'bold 18px "Microsoft YaHei", sans-serif';
  ctx.fillText('★ 最前戦神 · 無規制 ★', 128, 204);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 创建带尖端锚点（用于光轨拖尾采样）的发光应援棒
function createPenlightMesh(colorHex = '#ff5ca8') {
  const group = new THREE.Group();
  const handle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.017, 0.015, 0.13, 8),
    new THREE.MeshStandardMaterial({ color: '#181825', roughness: 0.4, metalness: 0.55 })
  );
  handle.position.y = -0.02;

  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.018, 0.025, 10),
    new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.85, roughness: 0.2 })
  );
  collar.position.y = 0.05;

  const tubeMat = new THREE.MeshBasicMaterial({ color: colorHex });
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.019, 0.30, 10), tubeMat);
  tube.position.y = 0.20;

  const glowMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.36,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.038, 0.32, 10), glowMat);
  glow.position.y = 0.20;

  // UO 大闪高能橙黄放射光晕（仅在 UO 爆闪 / T 键转圈时亮起，还原现场耀眼化棒质感！）
  const uoHaloMat = new THREE.MeshBasicMaterial({
    color: '#ff9e2c',
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const uoHalo = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 10), uoHaloMat);
  uoHalo.scale.set(0.75, 1.55, 0.75);
  uoHalo.position.y = 0.21;

  const tipTop = new THREE.Object3D();
  tipTop.position.set(0, 0.35, 0);
  const tipBot = new THREE.Object3D();
  tipBot.position.set(0, 0.07, 0);

  group.add(handle, collar, tube, glow, uoHalo, tipTop, tipBot);
  return { group, tubeMat, glowMat, uoHaloMat, tipTop, tipBot };
}

// ==================== 1. 第三人称/全景可见的完整 3D 玩家化身 ====================
export function buildPlayerAvatar(groupName, oshiName, accentHex) {
  const root = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: '#f6d2be', roughness: 0.58 });
  const faceTex = createCleanFaceTexture('#f6d2be');
  const faceMat = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.58 });
  const hairMat = new THREE.MeshStandardMaterial({ color: '#1e1b29', roughness: 0.55 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: '#171923', roughness: 0.85 });
  const shirtSideMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.65 });
  const wristbandMat = new THREE.MeshStandardMaterial({ color: accentHex || '#ff5ca8', roughness: 0.45, metalness: 0.05 });
  const backTex = createPlayerShirtBackTexture(groupName, oshiName, accentHex);

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const torsoPivot = new THREE.Group();
  torsoPivot.position.y = 0.9;
  bodyGroup.add(torsoPivot);

  const torso = new THREE.Mesh(SHARED_CHAR_GEO.torsoCapsule, shirtSideMat);
  torso.position.y = 0.28;
  torsoPivot.add(torso);

  const pelvis = new THREE.Mesh(SHARED_CHAR_GEO.pelvisCapsule, pantsMat);
  pelvis.position.y = 0.0;
  torsoPivot.add(pelvis);

  const neck = new THREE.Mesh(SHARED_CHAR_GEO.neckCyl, skinMat);
  neck.position.y = 0.59;
  torsoPivot.add(neck);

  attachShirtPrintPatches(torsoPivot, backTex, { front: false, back: true, y: 0.29 });

  const head = new THREE.Group();
  head.position.y = 0.68;
  torsoPivot.add(head);
  buildStylizedHead(head, { skinMat, faceMat, hairMat, hairStyle: 'short', faceDir: -1 });

  const sneakerMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.45 });
  const soleMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.55 });

  const buildLeg = (side) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.11, 0.9, 0);
    const thigh = new THREE.Mesh(SHARED_CHAR_GEO.thigh, pantsMat);
    thigh.position.y = -0.20;
    const knee = new THREE.Group();
    knee.position.y = -0.42;
    const kneeBall = new THREE.Mesh(SHARED_CHAR_GEO.kneeBall, pantsMat);
    const calf = new THREE.Mesh(SHARED_CHAR_GEO.calf, pantsMat);
    calf.position.y = -0.195;
    // 圆润双层白底球鞋（マサイ腾空屈膝时视觉辨识度拉满！）
    const shoe = new THREE.Mesh(SHARED_CHAR_GEO.sneakerUpper, sneakerMat);
    shoe.position.set(0, -0.408, -0.04);
    const sole = new THREE.Mesh(SHARED_CHAR_GEO.sneakerSole, soleMat);
    sole.position.set(0, -0.462, -0.04);
    knee.add(kneeBall, calf, shoe, sole);
    hip.add(thigh, knee);
    bodyGroup.add(hip);
    return { hip, knee };
  };
  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  const buildArm = (side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.26, 0.5, 0);

    const sleeve = new THREE.Mesh(SHARED_CHAR_GEO.sleeveCap, shirtSideMat);
    sleeve.position.y = -0.065;
    shoulder.add(sleeve);

    const upper = new THREE.Mesh(SHARED_CHAR_GEO.upperArm, skinMat);
    upper.position.y = -0.18;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.y = -0.29;
    shoulder.add(elbow);

    const elbowBall = new THREE.Mesh(SHARED_CHAR_GEO.elbowBall, skinMat);
    const fore = new THREE.Mesh(SHARED_CHAR_GEO.foreArm, skinMat);
    fore.position.y = -0.12;

    const wristband = new THREE.Mesh(SHARED_CHAR_GEO.wristband, wristbandMat);
    wristband.position.y = -0.22;

    const hand = new THREE.Mesh(SHARED_CHAR_GEO.handBall, skinMat);
    hand.position.y = -0.25;
    elbow.add(elbowBall, fore, wristband, hand);

    // 3D Avatar 指差し伸出的食指（侧面/三人称/全景清晰可见！）
    const pointFinger = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.014, 0.115, 7), skinMat);
    pointFinger.position.set(0, -0.32, 0);
    pointFinger.visible = false;
    elbow.add(pointFinger);

    const penlight = createPenlightMesh(accentHex);
    penlight.group.position.set(0, -0.26, 0.03);
    penlight.group.rotation.x = Math.PI * 0.45;
    elbow.add(penlight.group);

    torsoPivot.add(shoulder);
    return { shoulder, elbow, penlight, pointFinger };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.22, 0.28, 18),
    new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.03;
  root.add(halo);

  const shadowMesh = createContactShadowMesh();
  root.add(shadowMesh);

  // 1:1 MygoLivePractice 逐骨连接 12 关节地下艺 & 胸前底握大闪 UO 转圈专用躯体（切换时无缝隐藏常规 bodyGroup！）
  const exactRig = createExact12JointRig({
    shirtColor: '#f1f5f9',
    pantsColor: '#171923',
    skinColor: '#f6d2be',
    hairColor: '#1e1b29',
    shoeColor: '#ffffff',
    penColor: accentHex || '#ff5ca8',
    includeUo: true,
    shirtTex: backTex,
    faceTex,
    hairStyle: 'short',
  });
  root.add(exactRig.group);

  // UO 暖橙色实时动态点光源（开大闪/转圈时真实照亮人物躯干与周围栏杆人群！）
  const uoLight = new THREE.PointLight('#ff8811', 0, 5.8, 1.7);
  uoLight.position.set(0, 1.52, -0.32);
  root.add(uoLight);

  return {
    root,
    bodyGroup,
    exactRig,
    torsoPivot,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    uoLight,
    shadowMesh,
    setExactRigMode: (enabled) => {
      bodyGroup.visible = !enabled;
      exactRig.group.visible = Boolean(enabled);
    },
    setPenlightStyle: (on, dual, colorObj, uoBoost) => {
      leftArm.penlight.group.visible = on;
      rightArm.penlight.group.visible = on && dual;
      uoLight.intensity = on && uoBoost ? 4.8 : 0;
      exactRig.setPenColor(colorObj);
      [leftArm.penlight, rightArm.penlight].forEach((p) => {
        p.tubeMat.color.copy(colorObj);
        p.glowMat.color.copy(colorObj);
        p.glowMat.opacity = uoBoost ? 0.78 : 0.36;
        if (p.uoHaloMat) p.uoHaloMat.opacity = uoBoost ? 0.56 : 0;
      });
    },
  };
}

// ==================== 2. 主观第一人称多关节双臂（前臂 + 独立手腕 + 张开手掌/握拳 + 光轨荧光棒！） ====================
export function buildFirstPersonRig() {
  const rig = new THREE.Group();
  const sleeveMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.65 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#f6d2be', roughness: 0.55 });

  const buildFPArm = (side) => {
    const group = new THREE.Group();

    // 运动T恤袖口 + 前臂
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.062, 0.22, 10), sleeveMat);
    sleeve.rotation.x = Math.PI / 2;
    sleeve.position.set(0, 0, 0.22);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.047, 0.31, 10), skinMat);
    forearm.rotation.x = Math.PI / 2;
    forearm.position.set(0, 0, -0.02);

    // 独立手腕关节（实现真实挥棒甩腕、ケチャ摊掌、振りコピ翻腕！）
    const wrist = new THREE.Group();
    wrist.position.set(0, 0, -0.185);

    // 握拳/扶栏手掌
    const fistHand = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 10), skinMat);
    fistHand.scale.set(0.95, 0.9, 1.1);

    // 张开五指手掌（ケチャ / クラップ / ハート / 振りコピ专用，辨识度极高！）
    const openPalm = new THREE.Group();
    const palmBase = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.026, 0.085), skinMat);
    palmBase.position.z = -0.02;
    openPalm.add(palmBase);
    for (let f = -1.5; f <= 1.5; f += 1) {
      const finger = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.008, 0.065, 6), skinMat);
      finger.rotation.x = Math.PI / 2;
      finger.position.set(f * 0.021, 0.004, -0.085);
      openPalm.add(finger);
    }
    const thumb = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.009, 0.05, 6), skinMat);
    thumb.rotation.set(Math.PI / 2.2, 0, side * 0.65);
    thumb.position.set(-side * 0.052, 0, -0.025);
    openPalm.add(thumb);
    openPalm.visible = false;

    // 食指指差し手势（F / J 按住指向本命推时清晰伸出食指！）
    const pointHand = new THREE.Group();
    const pBase = new THREE.Mesh(new THREE.SphereGeometry(0.044, 8, 8), skinMat);
    const indexFinger = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.095, 7), skinMat);
    indexFinger.rotation.x = Math.PI / 2;
    indexFinger.position.set(0, 0.014, -0.075);
    pointHand.add(pBase, indexFinger);
    pointHand.visible = false;

    // 荧光棒挂在手腕上，随甩腕角度自然惯性摆动！
    const penlight = createPenlightMesh('#ff5ca8');
    penlight.group.position.set(0, 0.03, -0.02);
    penlight.group.rotation.set(0.14, 0, side < 0 ? 0.1 : -0.1);

    // 第一人称 UO 转圈专用橙光残影光环
    const fpUoRingMat = new THREE.MeshBasicMaterial({
      color: '#ff7b1c',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const fpUoRing = new THREE.Mesh(new THREE.RingGeometry(0.09, 0.17, 24), fpUoRingMat);
    fpUoRing.position.set(-side * 0.14, 0.0, -0.02);
    fpUoRing.rotation.y = Math.PI * 0.5;
    fpUoRing.visible = false;

    wrist.add(fistHand, openPalm, pointHand, penlight.group);
    group.add(sleeve, forearm, wrist, fpUoRing);
    group.position.set(side * 0.31, -0.34, -0.38);
    rig.add(group);
    return { group, wrist, fistHand, openPalm, pointHand, penlight, fpUoRing, fpUoRingMat };
  };

  const left = buildFPArm(-1);
  const right = buildFPArm(1);

  return {
    rig,
    left,
    right,
    syncStyle: (visible, penlightOn, dualMode, grippingRail, bareHands, openPalmMask, pointMask, colorObj, uoBoost) => {
      rig.visible = visible;
      const lOpen = typeof openPalmMask === 'boolean' ? openPalmMask : Boolean(openPalmMask?.left);
      const rOpen = typeof openPalmMask === 'boolean' ? openPalmMask : Boolean(openPalmMask?.right);
      const showLeftStick = penlightOn && !grippingRail && !bareHands && !pointMask.left && !lOpen;
      const showRightStick = penlightOn && dualMode && !grippingRail && !bareHands && !pointMask.right && !rOpen;
      left.penlight.group.visible = showLeftStick;
      right.penlight.group.visible = showRightStick;

      left.pointHand.visible = Boolean(pointMask.left) && !showLeftStick;
      left.openPalm.visible = !left.pointHand.visible && lOpen && !showLeftStick;
      left.fistHand.visible = !left.pointHand.visible && !left.openPalm.visible;

      right.pointHand.visible = Boolean(pointMask.right) && !showRightStick;
      right.openPalm.visible = !right.pointHand.visible && rOpen && !showRightStick;
      right.fistHand.visible = !right.pointHand.visible && !right.openPalm.visible;

      [left.penlight, right.penlight].forEach((p) => {
        p.tubeMat.color.copy(colorObj);
        p.glowMat.color.copy(colorObj);
        p.glowMat.opacity = uoBoost ? 0.88 : 0.38;
        if (p.uoHaloMat) p.uoHaloMat.opacity = uoBoost ? 0.65 : 0;
      });
    },
    setDirectStickAlignment: (direct, showUoWheel = false) => {
      if (direct) {
        left.penlight.group.position.set(0, 0, 0);
        left.penlight.group.rotation.set(0, 0, 0);
        right.penlight.group.position.set(0, 0, 0);
        right.penlight.group.rotation.set(0, 0, 0);
      } else {
        left.penlight.group.position.set(0, 0.03, -0.02);
        left.penlight.group.rotation.set(0.14, 0, 0.1);
        right.penlight.group.position.set(0, 0.03, -0.02);
        right.penlight.group.rotation.set(0.14, 0, -0.1);
      }
      left.fpUoRing.visible = showUoWheel;
      right.fpUoRing.visible = showUoWheel;
      left.fpUoRingMat.opacity = showUoWheel ? 0.28 : 0;
      right.fpUoRingMat.opacity = showUoWheel ? 0.28 : 0;
    },
  };
}
