import * as THREE from 'three';
import { createContactShadowMesh, updateContactShadow } from './CharacterMeshKit';

// 5 种差异化偶像发型，按成员自动分配
const HAIRSTYLES = ['twintails', 'long', 'ponytail', 'bob', 'halfup'];

// 绘制清晰干净的二次元风格化面部贴图
function createIdolFaceTexture(eyeColor, isWink = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  // 柔和肤色底
  ctx.fillStyle = '#ffe5d8';
  ctx.fillRect(0, 0, 256, 256);

  // 脸颊腮红
  const blushL = ctx.createRadialGradient(58, 150, 4, 58, 150, 26);
  blushL.addColorStop(0, 'rgba(255, 110, 150, 0.45)');
  blushL.addColorStop(1, 'rgba(255, 110, 150, 0)');
  ctx.fillStyle = blushL;
  ctx.fillRect(28, 122, 60, 56);

  const blushR = ctx.createRadialGradient(198, 150, 4, 198, 150, 26);
  blushR.addColorStop(0, 'rgba(255, 110, 150, 0.45)');
  blushR.addColorStop(1, 'rgba(255, 110, 150, 0)');
  ctx.fillStyle = blushR;
  ctx.fillRect(168, 122, 60, 56);

  const drawEye = (cx, cy) => {
    // 眼白
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 20, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    // 瞳孔深底
    ctx.fillStyle = '#23162a';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 2, 14, 17, 0, 0, Math.PI * 2);
    ctx.fill();
    // 成员色虹膜
    ctx.fillStyle = eyeColor || '#ec4899';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 7, 10, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    // 高光点
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx - 5, cy - 5, 5.5, 0, Math.PI * 2);
    ctx.arc(cx + 5, cy + 8, 2.8, 0, Math.PI * 2);
    ctx.fill();
    // 上睫毛
    ctx.strokeStyle = '#1f1224';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy + 2, 20, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
  };

  drawEye(84, 118);

  if (isWink) {
    ctx.strokeStyle = '#1f1224';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(150, 122);
    ctx.quadraticCurveTo(172, 104, 194, 124);
    ctx.stroke();
  } else {
    drawEye(172, 118);
  }

  // 甜美微笑小嘴
  ctx.fillStyle = '#f47292';
  ctx.beginPath();
  ctx.arc(128, 162, 13, 0.08 * Math.PI, 0.92 * Math.PI);
  ctx.fill();
  ctx.strokeStyle = '#c84b6b';
  ctx.lineWidth = 3.5;
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 构建头发几何（含刘海、后发、不同发型发束 + 蝴蝶结发饰）
function buildHairGroup(hairMat, ribbonMat, style) {
  const hair = new THREE.Group();

  // 基础头顶发冠（顺滑圆润光泽发质）
  const crown = new THREE.Mesh(
    new THREE.SphereGeometry(0.152, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.64),
    hairMat
  );
  crown.position.set(0, 0.015, -0.012);
  hair.add(crown);

  // 分缝齐刘海（5片圆润发片）
  for (let i = -2; i <= 2; i++) {
    const lock = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.125, 14), hairMat);
    lock.position.set(i * 0.042, 0.055 - Math.abs(i) * 0.008, 0.132 - Math.abs(i) * 0.012);
    lock.rotation.set(0.18, 0, i * -0.1 + Math.PI);
    hair.add(lock);
  }

  // 两侧鬓角发束（修饰脸型）
  [-1, 1].forEach((side) => {
    const sideLock = new THREE.Mesh(new THREE.CapsuleGeometry(0.021, 0.198, 4, 12), hairMat);
    sideLock.position.set(side * 0.135, -0.07, 0.045);
    sideLock.rotation.z = side * 0.1;
    hair.add(sideLock);
  });

  // 蝴蝶结工具函数
  const makeBow = (scale = 1) => {
    const bow = new THREE.Group();
    const wingGeo = new THREE.SphereGeometry(0.032 * scale, 12, 10);
    wingGeo.scale(1.25, 0.72, 0.55);
    const lWing = new THREE.Mesh(wingGeo, ribbonMat);
    lWing.rotation.z = Math.PI / 2;
    lWing.position.x = -0.032 * scale;
    const rWing = new THREE.Mesh(wingGeo, ribbonMat);
    rWing.rotation.z = -Math.PI / 2;
    rWing.position.x = 0.032 * scale;
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.018 * scale, 10, 10), ribbonMat);
    bow.add(lWing, rWing, knot);
    return bow;
  };

  if (style === 'twintails') {
    // 高双马尾 + 白色/成员色发结（如原站核心王道双马尾造型）
    [-1, 1].forEach((side) => {
      const tailPivot = new THREE.Group();
      tailPivot.position.set(side * 0.155, 0.08, -0.04);
      tailPivot.rotation.z = side * -0.28;
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.156, 4, 12), hairMat);
      upper.position.y = -0.11;
      const lower = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.24, 12), hairMat);
      lower.rotation.x = Math.PI;
      lower.position.y = -0.34;
      const bow = makeBow(1.0);
      bow.position.set(0, 0.01, 0.03);
      tailPivot.add(upper, lower, bow);
      hair.add(tailPivot);
    });
    const backShort = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.135, 0.18, 14), hairMat);
    backShort.position.set(0, -0.06, -0.05);
    hair.add(backShort);
  } else if (style === 'ponytail') {
    const pony = new THREE.Group();
    pony.position.set(0, 0.09, -0.14);
    pony.rotation.x = 0.42;
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.054, 0.132, 4, 12), hairMat);
    upper.position.y = -0.12;
    const lower = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.26, 12), hairMat);
    lower.rotation.x = Math.PI;
    lower.position.y = -0.36;
    const bow = makeBow(1.15);
    bow.position.set(0, 0.02, -0.02);
    pony.add(upper, lower, bow);
    hair.add(pony);
  } else if (style === 'long') {
    // 披肩大长发 + 侧边发饰
    const backMain = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.185, 0.46, 16), hairMat);
    backMain.position.set(0, -0.19, -0.075);
    backMain.rotation.x = 0.1;
    hair.add(backMain);
    const bow = makeBow(0.95);
    bow.position.set(0.12, 0.11, 0.05);
    bow.rotation.z = -0.35;
    hair.add(bow);
  } else if (style === 'bob') {
    // 俏皮内扣短发 + 顶饰发箍
    const bob = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.155, 0.22, 14), hairMat);
    bob.position.set(0, -0.075, -0.035);
    hair.add(bob);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.148, 0.014, 6, 20, Math.PI), ribbonMat);
    band.position.set(0, 0.035, 0.02);
    band.rotation.x = -0.25;
    hair.add(band);
  } else {
    // 公主半扎发 (halfup)
    const back = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.165, 0.36, 14), hairMat);
    back.position.set(0, -0.15, -0.065);
    const bow = makeBow(1.1);
    bow.position.set(0, 0.07, -0.145);
    hair.add(back, bow);
  }

  return hair;
}

// 构建 6.5 头身完整分层关节 3D 偶像模型
export function buildArticulatedIdol(member, index, total, stageWidth, stageHeight) {
  const root = new THREE.Group();
  const t = total > 1 ? index / (total - 1) - 0.5 : 0;
  const spread = Math.min(stageWidth * 0.78, Math.max(6.2, total * 1.42));
  const baseX = t * spread;
  const baseZ = Math.abs(t) * 1.5 - 0.35;
  const baseY = stageHeight;

  // 材质：干净的高亮平面/低面偶像涂装质感
  const outfitMat = new THREE.MeshStandardMaterial({
    color: member.color,
    roughness: 0.38,
    metalness: 0.08,
    emissive: member.color,
    emissiveIntensity: 0.12,
  });
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.42 });
  const darkBeltMat = new THREE.MeshStandardMaterial({ color: '#1b1628', roughness: 0.55 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#ffe5d8', roughness: 0.52 });
  const hairMat = new THREE.MeshStandardMaterial({
    color: member.hairColor || '#24182a',
    roughness: 0.42,
    metalness: 0.04,
  });
  const ribbonMat = new THREE.MeshStandardMaterial({
    color: member.color === '#f8fafc' ? '#ec4899' : '#ffffff',
    roughness: 0.35,
  });

  // 骨盆枢轴（控制全身跳跃/下蹲/摇摆）
  const pelvis = new THREE.Group();
  pelvis.position.y = 0.84;
  root.add(pelvis);

  // ==================== 下半身：分层百褶裙 + 髋/膝/靴双腿 ====================
  // 内衬白色荷叶蓬裙
  const petticoat = new THREE.Mesh(new THREE.ConeGeometry(0.285, 0.31, 20), whiteMat);
  petticoat.position.y = -0.12;
  pelvis.add(petticoat);

  // 外层成员色 A 字演出裙（带立体褶皱质感）
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.275, 0.30, 20), outfitMat);
  skirt.position.y = -0.105;
  pelvis.add(skirt);

  // 裙摆白边滚条
  const skirtTrim = new THREE.Mesh(new THREE.TorusGeometry(0.272, 0.014, 6, 20), whiteMat);
  skirtTrim.rotation.x = Math.PI / 2;
  skirtTrim.position.y = -0.245;
  pelvis.add(skirtTrim);

  // 第二道柔白荷叶边饰圈
  const skirtRuffle = new THREE.Mesh(new THREE.TorusGeometry(0.238, 0.012, 6, 20), whiteMat);
  skirtRuffle.rotation.x = Math.PI / 2;
  skirtRuffle.position.y = -0.18;
  pelvis.add(skirtRuffle);

  // 构建分层双腿（大腿 -> 膝盖球关节 -> 小腿/白袜 -> 厚底演出靴）
  const buildLeg = (side) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.088, -0.06, 0);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.24, 4, 10), skinMat);
    thigh.position.y = -0.17;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.35;
    hip.add(knee);

    const kneeJoint = new THREE.Mesh(new THREE.SphereGeometry(0.047, 10, 10), skinMat);
    knee.add(kneeJoint);

    // 裸露小腿上段
    const calfSkin = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.06, 4, 10), skinMat);
    calfSkin.position.y = -0.07;
    knee.add(calfSkin);

    // 白色中筒袜
    const sock = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.13, 4, 10), whiteMat);
    sock.position.y = -0.24;
    knee.add(sock);

    // 圆润偶像厚底演出靴
    const bootGeo = new THREE.CapsuleGeometry(0.048, 0.082, 4, 10);
    bootGeo.rotateX(Math.PI / 2);
    bootGeo.scale(0.95, 0.92, 1.0);
    const boot = new THREE.Mesh(bootGeo, whiteMat);
    boot.position.set(0, -0.40, 0.03);
    const bootShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.046, 0.045, 0.095, 10),
      whiteMat
    );
    bootShaft.position.set(0, -0.355, 0.01);
    const bootCuff = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.009, 6, 12), whiteMat);
    bootCuff.rotation.x = Math.PI / 2;
    bootCuff.position.set(0, -0.312, 0.01);
    const soleGeo = new THREE.CapsuleGeometry(0.052, 0.088, 4, 10);
    soleGeo.rotateX(Math.PI / 2);
    soleGeo.scale(0.98, 0.42, 1.0);
    const sole = new THREE.Mesh(soleGeo, darkBeltMat);
    sole.position.set(0, -0.433, 0.03);
    knee.add(boot, bootShaft, bootCuff, sole);

    return { hip, knee };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  pelvis.add(leftLeg.hip, rightLeg.hip);

  // ==================== 上半身：腰带 + 躯干 + 水手领 + 胸结 ====================
  const torso = new THREE.Group();
  torso.position.y = 0.04;
  pelvis.add(torso);

  // 深色收腰腰带
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.118, 0.055, 10), darkBeltMat);
  belt.position.y = 0.02;
  torso.add(belt);

  // 演出服上衣（收腰微扩胸廓）
  const bodice = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.104, 0.34, 10), outfitMat);
  bodice.position.y = 0.21;
  torso.add(bodice);

  // 白色V形演出领 + 白色胸前铭牌/蝴蝶结
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.138, 0.122, 0.08, 10), whiteMat);
  collar.position.y = 0.35;
  torso.add(collar);

  const scarfBase = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), whiteMat);
  scarfBase.scale.set(1.35, 0.82, 0.5);
  scarfBase.position.set(0, 0.262, 0.112);
  torso.add(scarfBase);

  const chestBow = new THREE.Group();
  chestBow.position.set(0, 0.264, 0.132);
  const chestWingGeo = new THREE.ConeGeometry(0.027, 0.064, 12);
  const chestWingL = new THREE.Mesh(chestWingGeo, outfitMat);
  chestWingL.rotation.z = Math.PI / 2;
  chestWingL.position.x = -0.034;
  const chestWingR = new THREE.Mesh(chestWingGeo, outfitMat);
  chestWingR.rotation.z = -Math.PI / 2;
  chestWingR.position.x = 0.034;
  const chestKnot = new THREE.Mesh(new THREE.SphereGeometry(0.017, 12, 10), outfitMat);
  chestKnot.position.z = 0.008;
  chestBow.add(chestWingL, chestWingR, chestKnot);
  torso.add(chestBow);

  // ==================== 头部与多边形发型 ====================
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.048, 0.09, 8), skinMat);
  neck.position.y = 0.41;
  torso.add(neck);

  const headPivot = new THREE.Group();
  headPivot.position.y = 0.56;
  torso.add(headPivot);

  const normalFaceTex = createIdolFaceTexture(member.color, false);
  const winkFaceTex = createIdolFaceTexture(member.color, true);
  const headMat = new THREE.MeshStandardMaterial({ map: normalFaceTex, roughness: 0.42 });

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.142, 14, 12), headMat);
  headMesh.scale.set(0.96, 1.04, 0.94);
  headMesh.rotation.y = -Math.PI / 2;
  headPivot.add(headMesh);

  // 精致小巧 3D 双耳与微挺小鼻尖
  const earGeo = new THREE.SphereGeometry(0.022, 8, 8);
  earGeo.scale(0.58, 1.0, 0.8);
  const leftEar = new THREE.Mesh(earGeo, skinMat);
  leftEar.position.set(-0.137, 0.0, -0.005);
  const rightEar = new THREE.Mesh(earGeo, skinMat);
  rightEar.position.set(0.137, 0.0, -0.005);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), skinMat);
  nose.scale.set(0.85, 0.85, 1.15);
  nose.position.set(0, -0.022, 0.134);
  headPivot.add(leftEar, rightEar, nose);

  const hairStyle = HAIRSTYLES[index % HAIRSTYLES.length];
  const hairGroup = buildHairGroup(hairMat, ribbonMat, hairStyle);
  headPivot.add(hairGroup);

  // ==================== 分段双臂（肩 -> 泡泡袖 -> 上臂 -> 肘球 -> 前臂 -> 手 + 麦克风） ====================
  const buildArm = (side, withMic) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.175, 0.34, 0);

    // 演出服蓬松泡泡袖
    const sleeve = new THREE.Mesh(new THREE.SphereGeometry(0.068, 9, 8), outfitMat);
    sleeve.scale.set(0.95, 1.15, 0.95);
    sleeve.position.y = -0.02;
    shoulder.add(sleeve);

    // 上臂
    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.16, 4, 10), skinMat);
    upperArm.position.y = -0.14;
    shoulder.add(upperArm);

    // 肘部关节组
    const elbow = new THREE.Group();
    elbow.position.y = -0.25;
    shoulder.add(elbow);

    const elbowCap = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), skinMat);
    elbow.add(elbowCap);

    // 前臂
    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.027, 0.16, 4, 10), skinMat);
    forearm.position.y = -0.11;
    elbow.add(forearm);

    // 成员色小丝带手环
    const wristRibbon = new THREE.Mesh(new THREE.TorusGeometry(0.031, 0.007, 6, 12), outfitMat);
    wristRibbon.rotation.x = Math.PI / 2;
    wristRibbon.position.y = -0.207;
    elbow.add(wristRibbon);

    // 手掌
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 10), skinMat);
    hand.position.y = -0.235;
    elbow.add(hand);

    // 左手持黑色专业演出无线麦（与原站一致）
    if (withMic) {
      const micGroup = new THREE.Group();
      micGroup.position.set(0, -0.24, 0.03);
      micGroup.rotation.x = Math.PI * 0.38;
      const micBody = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.014, 0.16, 8),
        new THREE.MeshStandardMaterial({ color: '#111827', metalness: 0.7, roughness: 0.25 })
      );
      const micHead = new THREE.Mesh(
        new THREE.SphereGeometry(0.028, 8, 8),
        new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.85, roughness: 0.2 })
      );
      micHead.position.y = 0.088;
      // 成员色麦尾标识环
      const micRing = new THREE.Mesh(
        new THREE.CylinderGeometry(0.019, 0.019, 0.024, 8),
        new THREE.MeshBasicMaterial({ color: member.color })
      );
      micRing.position.y = -0.055;
      micGroup.add(micBody, micHead, micRing);
      elbow.add(micGroup);
    }

    return { shoulder, elbow };
  };

  const leftArm = buildArm(-1, false);
  const rightArm = buildArm(1, true);
  torso.add(leftArm.shoulder, rightArm.shoulder);

  // 舞台地面成员定位微光圈
  const ringMat = new THREE.MeshBasicMaterial({
    color: member.color,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.18,
  });
  const floorRing = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.36, 20), ringMat);
  floorRing.rotation.x = -Math.PI / 2;
  floorRing.position.y = 0.018;
  root.add(floorRing);

  // 柔和舞台脚底接地接触阴影
  const contactShadow = createContactShadowMesh();
  contactShadow.scale.set(0.88, 1, 0.88);
  contactShadow.position.y = 0.012;
  root.add(contactShadow);

  root.position.set(baseX, baseY, baseZ);

  return {
    member,
    root,
    pelvis,
    torso,
    headPivot,
    headMat,
    normalFaceTex,
    winkFaceTex,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    floorRing,
    contactShadow,
    baseX,
    baseY,
    baseZ,
    index,
    total,
    phase: index * 0.55,
  };
}

// 同步编舞与饭撒动画驱动（每帧更新）
export function animateArticulatedIdol(idol, { dt, elapsed, exactBeat, beatPhase, isOchisabi, stageWidth, playerPos, activeRes }) {
  const isResTarget = activeRes && activeRes.memberId === idol.member.id;
  const beatSin = Math.sin(exactBeat * Math.PI);
  const beatCos = Math.cos(exactBeat * Math.PI);
  const halfBeatSin = Math.sin(exactBeat * Math.PI * 0.5);

  // 4 套周期性切换的舞台队形与编舞段落（每 16 拍切换一次走位！）
  const barBlock = Math.floor(exactBeat / 16) % 4;
  const count = idol.total;
  const norm = count > 1 ? idol.index / (count - 1) - 0.5 : 0;
  const spread = Math.min(stageWidth * 0.78, Math.max(6.2, count * 1.42));

  let targetX = norm * spread;
  let targetZ = Math.abs(norm) * 1.45 - 0.35;

  if (barBlock === 1) {
    // 队列交错前移（双排轮换）
    targetX = norm * spread * 0.92;
    targetZ = idol.index % 2 === 0 ? 0.55 : -1.15;
  } else if (barBlock === 2) {
    // 弧形中心聚拢
    targetX = norm * spread * 0.78;
    targetZ = -(norm * norm) * 3.4 + 0.65;
  } else if (barBlock === 3) {
    // 一字横排齐舞
    targetX = norm * spread * 1.02;
    targetZ = 0.25 + Math.sin(elapsed * 0.8 + idol.phase) * 0.18;
  }

  // 若触发饭撒：冲向舞台前沿面向玩家营业（最前排触发屈膝蹲下贴脸营业！）
  let crouch = 0;
  if (isResTarget) {
    const maxStageX = stageWidth * 0.43;
    targetX = Math.max(-maxStageX, Math.min(maxStageX, playerPos.x));
    targetZ = 1.98;
    if (activeRes.isFrontCrouch) crouch = 0.42;
  }

  idol.root.position.x += (targetX - idol.root.position.x) * Math.min(1, dt * 3.6);
  idol.root.position.z += (targetZ - idol.root.position.z) * Math.min(1, dt * 3.6);

  // 节拍弹跳（降调副歌时舒缓站姿，高燃段轻盈踩点）
  const hop = isResTarget ? 0 : Math.abs(Math.sin(beatPhase * Math.PI)) * (isOchisabi ? 0.035 : 0.14);
  idol.root.position.y = idol.baseY + hop;
  idol.pelvis.position.y = 0.84 - crouch;
  updateContactShadow(idol.contactShadow, hop, true);

  if (isResTarget) {
    // 面向玩家并甜美歪头
    const dx = playerPos.x - idol.root.position.x;
    const dz = playerPos.z - idol.root.position.z;
    idol.root.rotation.y = Math.atan2(dx, dz);
    idol.torso.rotation.x = activeRes.isFrontCrouch ? 0.38 : 0.16;
    idol.torso.rotation.z = Math.sin(elapsed * 5) * 0.08;
    idol.headPivot.rotation.z = Math.sin(elapsed * 4) * 0.16;

    // 左手举麦靠近嘴边，右手高举挥手/比心/指人
    idol.leftArm.shoulder.rotation.set(-1.15, 0, -0.32);
    idol.leftArm.elbow.rotation.set(-1.1, 0, 0);
    idol.rightArm.shoulder.rotation.set(-1.45, 0, 0.55 + Math.sin(elapsed * 11) * 0.28);
    idol.rightArm.elbow.rotation.set(-0.65, 0, Math.sin(elapsed * 11) * 0.35);

    // 蹲下屈膝
    const bend = activeRes.isFrontCrouch ? 1.15 : 0.18;
    idol.leftLeg.hip.rotation.x = -bend;
    idol.leftLeg.knee.rotation.x = bend * 1.65;
    idol.rightLeg.hip.rotation.x = -bend;
    idol.rightLeg.knee.rotation.x = bend * 1.65;
    return;
  }

  // ==================== 正常舞台编舞动作 ====================
  idol.root.rotation.y += (Math.sin(elapsed * 1.2 + idol.phase) * 0.16 - idol.root.rotation.y) * Math.min(1, dt * 6);
  idol.torso.rotation.z = halfBeatSin * (isOchisabi ? 0.06 : 0.13);
  idol.torso.rotation.x = 0.05 + Math.abs(beatSin) * 0.08;
  idol.headPivot.rotation.z = -idol.torso.rotation.z * 0.65;
  idol.headPivot.rotation.x = Math.sin(exactBeat * Math.PI) * 0.06;

  // 左手举麦歌唱姿态
  idol.leftArm.shoulder.rotation.set(-0.95 - Math.abs(beatSin) * 0.28, 0, -0.25);
  idol.leftArm.elbow.rotation.set(-1.15, 0, 0);

  // 右手根据编舞段落变化（举手挥舞 / 侧身划弧 / 偶像挥拳打拍）
  if (isOchisabi) {
    idol.rightArm.shoulder.rotation.set(-0.85, 0, 0.45 + halfBeatSin * 0.4);
    idol.rightArm.elbow.rotation.set(-0.55, 0, 0);
  } else if (barBlock === 0 || barBlock === 2) {
    idol.rightArm.shoulder.rotation.set(-1.65 + beatSin * 0.55, 0, 0.4 + Math.abs(beatCos) * 0.5);
    idol.rightArm.elbow.rotation.set(-0.55 - Math.abs(beatSin) * 0.45, 0, 0);
  } else {
    idol.rightArm.shoulder.rotation.set(-1.1 + beatCos * 0.7, 0, 0.95 + beatSin * 0.45);
    idol.rightArm.elbow.rotation.set(-0.95 + beatSin * 0.4, 0, 0);
  }

  // 双腿踩点屈膝与轻快交替抬脚
  const stepL = Math.max(0, beatSin) * (isOchisabi ? 0.08 : 0.42);
  const stepR = Math.max(0, -beatSin) * (isOchisabi ? 0.08 : 0.42);
  idol.leftLeg.hip.rotation.x = -stepL;
  idol.leftLeg.knee.rotation.x = stepL * 1.45;
  idol.rightLeg.hip.rotation.x = -stepR;
  idol.rightLeg.knee.rotation.x = stepR * 1.45;
}
