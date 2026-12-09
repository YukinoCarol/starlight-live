import * as THREE from 'three';
import { HARDCORE_MOVES, evaluateHardcorePose } from './HardcoreMoshChoreographer';

function createNpcShirtTexture(bgHex, title, subtitle, textColor = '#ffffff', borderColor = null) {
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 192, 192);

  if (borderColor) {
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 6;
    ctx.strokeRect(16, 18, 160, 156);
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = textColor;
  ctx.font = '900 44px "Microsoft YaHei", sans-serif';
  ctx.fillText(title, 96, 102);

  if (subtitle) {
    ctx.font = 'bold 20px "Microsoft YaHei", sans-serif';
    ctx.fillText(subtitle, 96, 146);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCrowdFaceTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f2ccb7';
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#1e1b29';
  ctx.beginPath();
  ctx.arc(22, 30, 3.6, 0, Math.PI * 2);
  ctx.arc(42, 30, 3.6, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTagSprite(text, bg = 'rgba(180, 130, 20, 0.9)', fg = '#fef08a') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(12, 10, 232, 44, 14);
  ctx.fill();
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = fg;
  ctx.font = '900 24px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.15, 0.28, 1);
  return sprite;
}

function buildHeroFan({
  shirtTex,
  shirtColor,
  hairColor,
  penlightColor,
  hasBackpack = false,
  hasCap = false,
  hasTowel = false,
  role = 'fan',
  faceTex,
}) {
  const root = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: '#f2ccb7', roughness: 0.65 });
  const faceMat = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.6 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.55, flatShading: true });
  const pantsMat = new THREE.MeshStandardMaterial({ color: '#141622', roughness: 0.85 });
  const shirtPlain = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.7 });
  const shirtBack = shirtTex ? new THREE.MeshStandardMaterial({ map: shirtTex, roughness: 0.65 }) : shirtPlain;

  // 带髋/膝枢轴的关节双腿（供ハーコーピット回旋踢 / 2-Step / 骑马战骑乘动态！）
  const buildLeg = (side) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.1, 0.84, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.055, 0.42, 7), pantsMat);
    thigh.position.y = -0.21;
    const knee = new THREE.Group();
    knee.position.y = -0.42;
    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.048, 0.40, 7), pantsMat);
    calf.position.y = -0.20;
    const shoe = new THREE.Mesh(
      new THREE.BoxGeometry(0.10, 0.075, 0.17),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.55 })
    );
    shoe.position.set(0, -0.40, -0.03);
    knee.add(calf, shoe);
    hip.add(thigh, knee);
    root.add(hip);
    return { hip, knee };
  };
  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  const torsoPivot = new THREE.Group();
  torsoPivot.position.y = 0.84;
  root.add(torsoPivot);

  const torsoMats = [shirtPlain, shirtPlain, shirtPlain, shirtPlain, shirtBack, shirtPlain];
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.54, 0.23), torsoMats);
  torso.position.y = 0.27;
  torsoPivot.add(torso);

  if (hasBackpack) {
    const pack = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.36, 0.14),
      new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.85 })
    );
    pack.position.set(0, 0.28, 0.17);
    torsoPivot.add(pack);
  }

  if (hasTowel) {
    const towel = new THREE.Mesh(
      new THREE.TorusGeometry(0.13, 0.036, 6, 12),
      new THREE.MeshStandardMaterial({ color: penlightColor, roughness: 0.75 })
    );
    towel.rotation.x = Math.PI / 2;
    towel.position.y = 0.54;
    torsoPivot.add(towel);
  }

  const head = new THREE.Group();
  head.position.y = 0.67;
  torsoPivot.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 10), faceMat);
  skull.rotation.y = Math.PI / 2;
  head.add(skull);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6),
    hairMat
  );
  hair.position.y = 0.014;
  head.add(hair);

  if (hasCap) {
    const brim = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.025, 0.14),
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.7 })
    );
    brim.position.set(0, 0.06, -0.14);
    head.add(brim);
  }

  const buildArm = (side, withStick) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.25, 0.48, 0);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.037, 0.23, 7), skinMat);
    upper.position.y = -0.115;
    const elbow = new THREE.Group();
    elbow.position.y = -0.23;
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.032, 0.23, 7), skinMat);
    fore.position.y = -0.115;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.044, 7, 7), skinMat);
    hand.position.y = -0.23;
    elbow.add(fore, hand);
    shoulder.add(upper, elbow);

    let stick = null;
    let stickMat = null;
    if (withStick) {
      stick = new THREE.Group();
      const handle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.016, 0.014, 0.1, 6),
        new THREE.MeshBasicMaterial({ color: '#181825' })
      );
      stickMat = new THREE.MeshBasicMaterial({ color: penlightColor });
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.02, 0.3, 8), stickMat);
      tube.position.y = 0.18;
      stick.add(handle, tube);
      stick.position.set(0, -0.24, 0.04);
      stick.rotation.x = Math.PI * 0.45;
      elbow.add(stick);
    }
    torsoPivot.add(shoulder);
    return { shoulder, elbow, stick, stickMat };
  };

  const isStaff = role === 'staff';
  const isGripper = role === 'frontRail' || role === 'manager';
  const isBareHand = role === 'cavalry_rider' || role === 'hc_mosher';
  const leftArm = buildArm(-1, !isStaff && !isGripper && !isBareHand);
  const rightArm = buildArm(1, !isStaff && !isGripper && !isBareHand && Math.random() < 0.45);

  if (role === 'manager') {
    const badge = createTagSprite('★ 最前管理');
    badge.position.set(0, 1.88, 0);
    root.add(badge);
  } else if (role === 'staff') {
    const badge = createTagSprite('STAFF', 'rgba(30, 41, 59, 0.85)', '#cbd5e1');
    badge.scale.set(0.85, 0.22, 1);
    badge.position.set(0, 1.84, 0);
    root.add(badge);
  } else if (role === 'cavalry_rider') {
    const badge = createTagSprite('⚔ 騎馬戦', 'rgba(220, 38, 38, 0.88)', '#fef08a');
    badge.scale.set(0.95, 0.24, 1);
    badge.position.set(0, 1.92, 0);
    root.add(badge);
  } else if (role === 'hc_mosher') {
    const badge = createTagSprite('⚡ ハーコー', 'rgba(236, 72, 153, 0.88)', '#ffffff');
    badge.scale.set(0.92, 0.23, 1);
    badge.position.set(0, 1.90, 0);
    root.add(badge);
  }

  return {
    root,
    torsoPivot,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    role,
    baseColor: new THREE.Color(penlightColor),
    baseX: 0,
    baseY: 0,
    baseZ: 0,
    curX: 0,
    curZ: 0,
    pushX: 0,
    pushZ: 0,
    velX: 0,
    velZ: 0,
    stumbleTimer: 0,
    stumbleDir: 1,
    phase: Math.random() * Math.PI * 2,
    angle: 0,
    radius: 4.2,
    wildFactor: 0.5 + Math.random() * 1.1, // 个体疯癫度差异，杜绝机器人整齐划一！
    isMasaiFan: Math.random() < 0.45,
  };
}

export class CrowdSystem {
  constructor(parentGroup) {
    this.parentGroup = parentGroup;
    this.root = new THREE.Group();
    this.parentGroup.add(this.root);

    this.faceTex = createCrowdFaceTexture();

    // 6-Part InstancedMesh 观众海
    this.legsInst = null;
    this.torsoInst = null;
    this.headInst = null;
    this.hairInst = null;
    this.armInst = null;
    this.stickInst = null;
    this.instMeta = [];
    this.maxCount = 0;
    this.density = 1.0;

    // 精模特色观众、底座队友、冲浪者 NPC、多组空中骑马战队、以及ハーコーピット乱入打拳 NPC！
    this.heroFans = [];
    this.supporters = [];
    this.npcSurfers = [];
    this.cavalryTeams = []; // 6 组空中骑马战 NPC（每组 1 骑手 + 2 扛肩底座，在天上对撞混战！）
    this.hardcoreNpcs = []; // 最多 6 名动态乱入ハーコーピット打拳/回旋踢的 NPC！
    this.pitRingMesh = null;
    this.moshElapsed = 0;
    this.hardcoreJoinTimer = 0;

    // 生态与互动状态
    this.venue = null;
    this.unrestricted = true;
    this.autoNpcEnabled = true;
    this.autoLiftEnabled = true;
    this.crowdMode = 'normal'; // normal | circle_cw | circle_ccw | mosh | hardcore_pit | compress
    this.crowdModeTimer = 0;

    // 自主狂热事件（多组同时进行！）
    this.autoEvent = null;
    this.autoCooldown = 3.5;
    this.resLookTimer = 0;

    // 玩家行动涟漪传染波（你做动作，周围观众按距离依次沸腾跟进！）
    this.contagion = null; // { type, originX, originZ, age, duration }
    this.onCrowdEventLabel = null;
  }

  build(venue, group) {
    this.clear();
    this.venue = venue;

    const memberColors = group.members.map((m) => m.color);
    const floorArea = venue.areas[0];
    const [zMin, zMax] = floorArea.zRange;
    // 与 LiveStageEngine 中真实最前黑色金属栏杆坐标完全对齐（zMin - 0.42）！
    const frontBarrierZ = zMin - 0.42;
    this.frontBarrierZ = frontBarrierZ;

    const texManager = createNpcShirtTexture('#0f172a', 'FRONT', '最前管理', '#facc15', '#facc15');
    const texStaff = createNpcShirtTexture('#111827', 'STAFF', 'SECURITY', '#e2e8f0', '#64748b');
    const texUtageWhite = createNpcShirtTexture('#f8fafc', '宴', '無規制', '#0f172a', '#ef4444');
    const texUtageNavy = createNpcShirtTexture('#172554', '燃', 'FULL POWER', '#f8fafc', '#38bdf8');
    const oshiTextures = group.members.map((m) =>
      createNpcShirtTexture(m.color, m.name.slice(0, 3), group.name.slice(0, 5), m.color === '#f8fafc' ? '#0f172a' : '#ffffff', '#ffffff')
    );

    // 1. 最前栏杆邻居 + 金发最前管理（紧贴栏杆站立，双臂 2 骨 IK 精准撑握 1.12m 黑色顶栏！）
    const railStep = 0.88;
    const halfStage = Math.min(venue.stageWidth * 0.45, 7.2);
    let slotIdx = 0;
    for (let x = -halfStage; x <= halfStage; x += railStep) {
      if (Math.abs(x) < 0.62) continue;
      const isManager = slotIdx === 2 || slotIdx === 6;
      const mIdx = slotIdx % group.members.length;
      const fan = buildHeroFan({
        shirtTex: isManager ? texManager : oshiTextures[mIdx],
        shirtColor: isManager ? '#0f172a' : memberColors[mIdx],
        hairColor: isManager ? '#eab308' : slotIdx % 3 === 0 ? '#2b1d18' : '#16141f',
        penlightColor: memberColors[mIdx],
        hasBackpack: !isManager && slotIdx % 4 === 0,
        hasTowel: !isManager && slotIdx % 3 === 1,
        role: isManager ? 'manager' : 'frontRail',
        faceTex: this.faceTex,
      });
      fan.baseX = x;
      fan.baseY = 0;
      fan.baseZ = frontBarrierZ + 0.34; // 胸口紧贴金属栏杆后侧，双臂自然前伸稳稳握死顶栏！
      fan.curX = fan.baseX;
      fan.curZ = fan.baseZ;
      fan.root.position.set(fan.baseX, fan.baseY, fan.baseZ);
      this.root.add(fan.root);
      this.heroFans.push(fan);
      slotIdx++;
    }

    // 2. 内场 42 名活跃精模厄介（宴/燃/本命T恤，大规模参与开圈冲撞、モッシュ对撞、自主托举与人墙！）
    const pitCenterZ = Math.min(zMax - 2.6, zMin + 5.6);
    const totalInnerHero = 42;
    for (let i = 0; i < totalInnerHero; i++) {
      const mIdx = i % group.members.length;
      const isRunner = i < 28;
      const tex = isRunner ? (i % 2 === 0 ? texUtageWhite : texUtageNavy) : oshiTextures[mIdx];
      const shirtCol = isRunner ? (i % 2 === 0 ? '#f8fafc' : '#172554') : memberColors[mIdx];
      const fan = buildHeroFan({
        shirtTex: tex,
        shirtColor: shirtCol,
        hairColor: i % 5 === 0 ? '#4a3222' : '#181624',
        penlightColor: memberColors[mIdx],
        hasCap: i % 4 === 1,
        hasBackpack: i % 3 === 2,
        hasTowel: i % 2 === 0,
        role: isRunner ? 'runner' : 'fan',
        faceTex: this.faceTex,
      });
      const angle = (i / totalInnerHero) * Math.PI * 2;
      const rad = 2.0 + (i % 5) * 1.18;
      fan.angle = angle;
      fan.radius = rad;
      fan.sideTeam = i % 2 === 0 ? -1 : 1; // 莫什 Wall of Death 左右军团分队
      fan.baseX = Math.max(-venue.floorWidth * 0.44, Math.min(venue.floorWidth * 0.44, Math.cos(angle) * rad));
      fan.baseY = 0;
      fan.baseZ = Math.max(zMin + 1.3, Math.min(zMax - 1.1, pitCenterZ + Math.sin(angle) * rad));
      fan.root.position.set(fan.baseX, fan.baseY, fan.baseZ);
      this.root.add(fan.root);
      this.heroFans.push(fan);
    }

    // 3. 两侧墙边 STAFF 安保
    [-1, 1].forEach((side) => {
      for (let s = 0; s < 3; s++) {
        const staff = buildHeroFan({
          shirtTex: texStaff,
          shirtColor: '#111827',
          hairColor: '#11131a',
          penlightColor: '#ffffff',
          role: 'staff',
          faceTex: this.faceTex,
        });
        staff.baseX = side * (venue.floorWidth * 0.47);
        staff.baseY = 0;
        staff.baseZ = zMin + 1.0 + s * 4.2;
        staff.root.position.set(staff.baseX, staff.baseY, staff.baseZ);
        staff.root.rotation.y = side * Math.PI * 0.45;
        this.root.add(staff.root);
        this.heroFans.push(staff);
      }
    });

    // 4. 玩家托举 / 冲浪底座队友（4 名队友：托举时左右 2 人扛肩，冲浪时 4 人托举横躺身躯一路前送！）
    for (let k = 0; k < 4; k++) {
      const sup = buildHeroFan({
        shirtTex: k % 2 === 0 ? texUtageWhite : texUtageNavy,
        shirtColor: k % 2 === 0 ? '#f8fafc' : '#172554',
        hairColor: k % 2 === 0 ? '#1b1826' : '#33221a',
        penlightColor: '#facc15',
        role: 'supporter',
        faceTex: this.faceTex,
      });
      sup.root.visible = false;
      this.root.add(sup.root);
      this.supporters.push(sup);
    }

    // 5. 无规场自主人群冲浪 NPC（高燃副歌时平躺高举在人群头顶向最前滚去！）
    for (let s = 0; s < 2; s++) {
      const surfer = buildHeroFan({
        shirtTex: s === 0 ? texUtageWhite : oshiTextures[0],
        shirtColor: s === 0 ? '#f8fafc' : memberColors[0],
        hairColor: '#1e1b29',
        penlightColor: '#ff7b00',
        role: 'surfer',
        faceTex: this.faceTex,
      });
      surfer.root.visible = false;
      this.root.add(surfer.root);
      this.npcSurfers.push({
        fan: surfer,
        active: false,
        x: 0,
        z: zMax - 2,
        speed: 2.0 + s * 0.45,
        cooldown: 5 + s * 9,
      });
    }

    // 5.5 骑马战多组空中对抗 NPC 战团（6 组：左右各 3 组，每组 1 名空中骑手 + 2 名扛肩底座，在天上展开激烈骑马混战！）
    for (let c = 0; c < 6; c++) {
      const teamSide = c % 2 === 0 ? -1 : 1; // -1 左侧阵营冲向右，+1 右侧阵营冲向左
      const laneIdx = Math.floor(c / 2); // 0, 1, 2 三条纵深战线
      const mIdx = c % group.members.length;
      const rider = buildHeroFan({
        shirtTex: oshiTextures[mIdx],
        shirtColor: memberColors[mIdx],
        hairColor: c % 2 === 0 ? '#eab308' : '#1e1b29',
        penlightColor: memberColors[mIdx],
        hasTowel: true,
        role: 'cavalry_rider',
        faceTex: this.faceTex,
      });
      const baseL = buildHeroFan({
        shirtTex: teamSide < 0 ? texUtageWhite : texUtageNavy,
        shirtColor: teamSide < 0 ? '#f8fafc' : '#172554',
        hairColor: '#181624',
        penlightColor: memberColors[mIdx],
        role: 'supporter',
        faceTex: this.faceTex,
      });
      const baseR = buildHeroFan({
        shirtTex: teamSide < 0 ? texUtageNavy : texUtageWhite,
        shirtColor: teamSide < 0 ? '#172554' : '#f8fafc',
        hairColor: '#2d1e17',
        penlightColor: memberColors[mIdx],
        role: 'supporter',
        faceTex: this.faceTex,
      });
      rider.root.visible = false;
      baseL.root.visible = false;
      baseR.root.visible = false;
      this.root.add(rider.root, baseL.root, baseR.root);
      this.cavalryTeams.push({
        rider,
        baseL,
        baseR,
        teamSide,
        laneZ: Math.max(zMin + 2.2, Math.min(zMax - 1.6, pitCenterZ + (laneIdx - 1) * 2.15)),
        phase: c * 1.15,
      });
    }

    // 5.6 日式ハーコーピット (Hardcore Mosh Pit) 动态乱入打拳/回旋踢 NPC（最多 6 人陆续冲进圈内与你同台狂舞！）
    const hcMoveList = HARDCORE_MOVES.map((m) => m.id);
    for (let h = 0; h < 6; h++) {
      const mIdx = (h + 1) % group.members.length;
      const mosher = buildHeroFan({
        shirtTex: h % 2 === 0 ? texUtageWhite : oshiTextures[mIdx],
        shirtColor: h % 2 === 0 ? '#f8fafc' : memberColors[mIdx],
        hairColor: h % 3 === 0 ? '#eab308' : '#181624',
        penlightColor: '#f43f5e',
        hasCap: h % 2 === 1,
        hasTowel: true,
        role: 'hc_mosher',
        faceTex: this.faceTex,
      });
      mosher.root.visible = false;
      this.root.add(mosher.root);
      this.hardcoreNpcs.push({
        fan: mosher,
        active: false,
        orbitAngle: (h / 6) * Math.PI * 2,
        orbitRadius: 1.7 + (h % 3) * 0.65,
        moveId: hcMoveList[h % hcMoveList.length],
        moveTimer: 0,
        moveDur: 2.0,
        seed: h * 1.7,
      });
    }

    // 5.7 开圈 / ハーコーピット 地面发光警戒圈（在开圈与打拳时点亮，清晰界定内场战区！）
    const pitRing = new THREE.Mesh(
      new THREE.RingGeometry(3.85, 4.18, 48),
      new THREE.MeshBasicMaterial({
        color: '#f43f5e',
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    pitRing.rotation.x = -Math.PI / 2;
    pitRing.position.set(0, 0.04, pitCenterZ);
    pitRing.visible = false;
    this.root.add(pitRing);
    this.pitRingMesh = pitRing;

    // 6. 6-Part 高细节 InstancedMesh 观众海
    const count = venue.crowdCount || 420;
    this.maxCount = count;

    const legsGeo = new THREE.CylinderGeometry(0.14, 0.13, 0.78, 6);
    const torsoGeo = new THREE.BoxGeometry(0.38, 0.52, 0.22);
    const headGeo = new THREE.SphereGeometry(0.128, 7, 7);
    const hairGeo = new THREE.SphereGeometry(0.138, 7, 6, 0, Math.PI * 2, 0, Math.PI * 0.58);
    const armGeo = new THREE.CylinderGeometry(0.04, 0.034, 0.46, 6);
    const stickGeo = new THREE.CylinderGeometry(0.025, 0.022, 0.36, 6);

    this.legsInst = new THREE.InstancedMesh(legsGeo, new THREE.MeshStandardMaterial({ color: '#141522', roughness: 0.9 }), count);
    this.torsoInst = new THREE.InstancedMesh(torsoGeo, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.75 }), count);
    this.headInst = new THREE.InstancedMesh(headGeo, new THREE.MeshStandardMaterial({ color: '#f2ccb7', roughness: 0.65 }), count);
    this.hairInst = new THREE.InstancedMesh(hairGeo, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6, flatShading: true }), count);
    this.armInst = new THREE.InstancedMesh(armGeo, new THREE.MeshStandardMaterial({ color: '#f2ccb7', roughness: 0.65 }), count);
    this.stickInst = new THREE.InstancedMesh(stickGeo, new THREE.MeshBasicMaterial({ color: '#ffffff' }), count);

    const shirtPalette = ['#181926', '#1e293b', '#f1f5f9', '#312e81', ...memberColors];
    const hairPalette = ['#16141f', '#261a16', '#3b281c', '#1c1926'];
    const c = new THREE.Color();
    this.instMeta = [];

    for (let i = 0; i < count; i++) {
      const onStand = venue.areas.length > 1 && i > count * 0.74;
      let x, y, z;
      if (onStand) {
        const stand = venue.areas[1 + (i % (venue.areas.length - 1))];
        x = (Math.random() - 0.5) * (venue.floorWidth + 3);
        y = stand.elevation;
        z = stand.zRange[0] + Math.random() * (stand.zRange[1] - stand.zRange[0]);
      } else {
        x = (Math.random() - 0.5) * (venue.floorWidth * 0.9);
        y = 0;
        z = zMin + 1.1 + Math.random() * (zMax - zMin - 1.1);
      }

      const penHex = memberColors[i % memberColors.length];
      c.set(shirtPalette[i % shirtPalette.length]);
      this.torsoInst.setColorAt(i, c);

      c.set(hairPalette[i % hairPalette.length]);
      this.hairInst.setColorAt(i, c);

      const baseCol = new THREE.Color(penHex);
      this.stickInst.setColorAt(i, baseCol);

      this.instMeta.push({
        baseX: x,
        baseY: y,
        baseZ: z,
        curX: x,
        curZ: z,
        pushX: 0,
        pushZ: 0,
        velX: 0,
        velZ: 0,
        onStand,
        baseColor: baseCol,
        uoTimer: 0,
        phase: Math.random() * Math.PI * 2,
        angle: Math.atan2(z - pitCenterZ, x),
        radius: Math.max(2.6, Math.hypot(x, z - pitCenterZ)),
        masaiWild: Math.random() < 0.28, // 28% 地面厄介在无规副歌疯狂玛赛高跳！
        masaiOffset: Math.random() * 10,
      });
    }

    this.torsoInst.instanceColor.needsUpdate = true;
    this.hairInst.instanceColor.needsUpdate = true;
    this.stickInst.instanceColor.needsUpdate = true;

    this.root.add(this.legsInst, this.torsoInst, this.headInst, this.hairInst, this.armInst, this.stickInst);
  }

  setSettings({ autoNpcEnabled, autoLiftEnabled, density, unrestricted }) {
    if (autoNpcEnabled !== undefined) this.autoNpcEnabled = autoNpcEnabled;
    if (autoLiftEnabled !== undefined) this.autoLiftEnabled = autoLiftEnabled;
    if (density !== undefined) this.density = Math.max(0.25, Math.min(1.0, density));
    if (unrestricted !== undefined) this.unrestricted = unrestricted;
  }

  setMode(mode, duration = 9.0) {
    this.crowdMode = mode;
    this.crowdModeTimer = duration;
    this.moshElapsed = 0;
    if (mode === 'hardcore_pit') {
      // 开启ハーコーピット瞬间先有 2 名狂热厄介直接冲进圈内开打，其余随时间与玩家出招陆续乱入！
      this.hardcoreJoinTimer = 1.6;
      const moveIds = HARDCORE_MOVES.map((m) => m.id);
      this.hardcoreNpcs.forEach((npc, idx) => {
        npc.active = idx < 2;
        npc.fan.root.visible = npc.active;
        npc.moveId = moveIds[(idx + Math.floor(Math.random() * moveIds.length)) % moveIds.length];
        npc.moveTimer = 0;
      });
    } else {
      this.hardcoreNpcs.forEach((npc) => {
        npc.active = false;
        npc.fan.root.visible = false;
      });
    }
  }

  // 玩家在ハーコーピット出拳/踢腿时，有高概率召唤圈边围观厄介热血乱入一起打拳！
  inviteHardcoreNpcJoiner(preferredMoveId = null) {
    if (this.crowdMode !== 'hardcore_pit') return false;
    const inactive = this.hardcoreNpcs.filter((n) => !n.active);
    if (!inactive.length) return false;
    const prob = this.unrestricted ? 0.65 : 0.35;
    if (Math.random() > prob) return false;
    const pick = inactive[0];
    const moveIds = HARDCORE_MOVES.map((m) => m.id);
    pick.active = true;
    pick.fan.root.visible = true;
    pick.moveId = preferredMoveId && Math.random() < 0.55 ? preferredMoveId : moveIds[Math.floor(Math.random() * moveIds.length)];
    pick.moveTimer = 0;
    return true;
  }

  getActiveHardcoreNpcCount() {
    return this.hardcoreNpcs.filter((n) => n.active).length;
  }

  // 玩家动作向周围人群涟漪扩散（你折UO/ツーステ/ケチャ/推しジャン，周围观众一片跟着炸开！）
  propagatePlayerAction(actionId, playerPos) {
    if (!playerPos) return;
    this.contagion = {
      type: actionId,
      originX: playerPos.x,
      originZ: playerPos.z,
      age: 0,
      duration: actionId === 'uo' ? 5.5 : 4.2,
    };

    if (actionId === 'uo') {
      // 玩家折大闪，立刻引爆周围 25 名观众跟着折 UO 橙光！
      for (let i = 0; i < this.instMeta.length; i++) {
        const m = this.instMeta[i];
        if (!m.onStand && Math.hypot(m.baseX - playerPos.x, m.baseZ - playerPos.z) < 6.8 && Math.random() < 0.45) {
          m.uoTimer = 4.5 + Math.random() * 3.0;
        }
      }
    }
  }

  notifyPlayerRes() {
    this.resLookTimer = 4.8;
  }

  // 实体人群碰撞阻挡：正常走位时人群会真实挡路产生阻力；开肘冲刺期间可强行挤开人群！
  resolvePlayerCollision(playerPos, isElbowBurst = false, area = null) {
    if (!this.venue || !area || !area.isFloor) return { blocked: false, hitCount: 0 };
    if (this.crowdMode === 'hardcore_pit') return { blocked: false, hitCount: 0 };

    const minDist = isElbowBurst ? 0.44 : 0.66;
    const minDistSq = minDist * minDist;
    const halfW = this.venue.floorWidth * 0.45;
    const [zMin, zMax] = area.zRange;
    let hitCount = 0;

    const resolveAgainst = (ent, isFirm = false) => {
      const dx = playerPos.x - ent.curX;
      const dz = playerPos.z - ent.curZ;
      const dSq = dx * dx + dz * dz;
      if (dSq >= minDistSq) return;
      hitCount++;
      const dist = Math.sqrt(dSq);
      const nx = dist > 0.001 ? dx / dist : (Math.random() - 0.5);
      const nz = dist > 0.001 ? dz / dist : 1;
      const pen = minDist - dist;

      // 正常走位：玩家承担 74% 阻挡反推（最前栏杆管理更硬 82%），NPC 微微让开避免卡死；开肘期间玩家仅受 12% 阻力！
      const playerShare = isElbowBurst ? 0.12 : isFirm ? 0.82 : 0.74;
      const npcShare = 1 - playerShare;
      playerPos.x += nx * pen * playerShare;
      playerPos.z += nz * pen * playerShare;
      ent.pushX = Math.max(-2.6, Math.min(2.6, ent.pushX - nx * pen * npcShare));
      ent.pushZ = Math.max(-2.6, Math.min(2.6, ent.pushZ - nz * pen * npcShare));
    };

    for (let i = 0; i < this.heroFans.length; i++) {
      const fan = this.heroFans[i];
      if (fan.role === 'staff') continue;
      resolveAgainst(fan, fan.role === 'frontRail' || fan.role === 'manager');
    }

    const activeCount = Math.floor(this.maxCount * this.density);
    for (let i = 0; i < activeCount; i++) {
      const m = this.instMeta[i];
      if (!m || m.onStand) continue;
      resolveAgainst(m, false);
    }

    playerPos.x = Math.max(-halfW, Math.min(halfW, playerPos.x));
    playerPos.z = Math.max(zMin, Math.min(zMax, playerPos.z));
    return { blocked: hitCount > 0, hitCount };
  }

  // 开肘推开（肘押し / かき分け）：向玩家前方与两侧施加爆发性横推冲击，直接劈开人群通道！
  applyElbowShove(playerPos, forwardX, forwardZ) {
    if (!this.venue) return 0;
    const rightX = -forwardZ;
    const rightZ = forwardX;
    const radius = 2.35;
    const radiusSq = radius * radius;
    let shoved = 0;

    const shoveEntity = (ent, isHero) => {
      const dx = ent.curX - playerPos.x;
      const dz = ent.curZ - playerPos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq > radiusSq) return;
      const dist = Math.max(0.12, Math.sqrt(dSq));
      const fwdDot = (dx * forwardX + dz * forwardZ) / dist;
      if (fwdDot < -0.45) return; // 身后较远的不推，专注推开前方和两侧挡路者！

      const sideDot = dx * rightX + dz * rightZ;
      const sideSign = sideDot >= 0 ? 1 : -1;
      const falloff = 1 - dist / radius;
      const power = (4.8 + falloff * 3.6) * (isHero ? 1.08 : 1.0);

      // 75% 横向劈开 + 25% 向前外推，视觉上人群像摩西分海一样向左右闪开！
      const pushDirX = rightX * sideSign * 0.82 + (dx / dist) * 0.42;
      const pushDirZ = rightZ * sideSign * 0.82 + (dz / dist) * 0.42;
      const len = Math.max(0.01, Math.hypot(pushDirX, pushDirZ));
      ent.velX += (pushDirX / len) * power;
      ent.velZ += (pushDirZ / len) * power;
      if (isHero) {
        ent.stumbleTimer = 0.85;
        ent.stumbleDir = sideSign;
      }
      shoved++;
    };

    for (let i = 0; i < this.heroFans.length; i++) {
      const fan = this.heroFans[i];
      if (fan.role === 'staff') continue;
      shoveEntity(fan, true);
    }
    const activeCount = Math.floor(this.maxCount * this.density);
    for (let i = 0; i < activeCount; i++) {
      const m = this.instMeta[i];
      if (!m || m.onStand) continue;
      shoveEntity(m, false);
    }
    return shoved;
  }

  update({ dt, elapsed, beatPhase, energy, isOchisabi, sectionId, playerPos, playerSpecialPose, mode }) {
    if (!this.venue || !this.legsInst) return;

    const isChorus = sectionId === 'chorus1' || sectionId === 'final' || sectionId === 'outro';
    const isWildFloor = this.unrestricted && mode === 'live';

    if (this.crowdModeTimer > 0) {
      this.crowdModeTimer -= dt;
      this.moshElapsed += dt;
      if (this.crowdModeTimer <= 0) {
        this.crowdMode = 'normal';
        this.hardcoreNpcs.forEach((n) => {
          n.active = false;
          n.fan.root.visible = false;
        });
      }
    }
    if (this.resLookTimer > 0) this.resLookTimer -= dt;
    if (this.contagion) {
      this.contagion.age += dt;
      if (this.contagion.age >= this.contagion.duration) this.contagion = null;
    }

    // ==================== 1. 无规场高频自发热闹事件（多组同时沸腾！） ====================
    if (mode === 'live' && this.autoNpcEnabled && this.crowdMode === 'normal') {
      if (this.autoEvent) {
        this.autoEvent.timer -= dt;
        if (this.autoEvent.timer <= 0) {
          this.autoEvent = null;
          this.onCrowdEventLabel?.(null);
        }
      } else {
        this.autoCooldown -= dt;
        if (this.autoCooldown <= 0) {
          let pool;
          if (isOchisabi) {
            pool = [
              { type: 'kecha_wave', label: '周囲：落ちサビ全力ケチャ＆UO焚き！！' },
              { type: 'multi_lift', label: '周囲：落ちサビ多点リフト発生！！' },
            ];
          } else if (this.unrestricted) {
            pool = [
              { type: 'wild_masai', label: '周囲：無規制マサイ乱舞！！' },
              { type: 'twostep', label: '周囲：フロア一斉ツーステ！！' },
              { type: 'compress', label: '周囲：最前へ激しい圧縮発生！！' },
              { type: 'mini_circle', label: '周囲：中央で自発サークル発生 ↻' },
            ];
            if (this.autoLiftEnabled) {
              pool.push({ type: 'multi_lift', label: '周囲：複数リフト同時発生！！🙌' });
            }
          } else {
            pool = [
              { type: 'oshijump', label: '周囲：息ぴったり推しジャン' },
              { type: 'furicopy_wave', label: '周囲：全体振りコピ同調中' },
            ];
          }

          const pick = pool[Math.floor(Math.random() * pool.length)];
          // 随机挑 3 个中场精模观众同时触发托举！
          const liftSet = new Set([10 + Math.floor(Math.random() * 5), 16 + Math.floor(Math.random() * 5), 22 + Math.floor(Math.random() * 4)]);
          this.autoEvent = {
            ...pick,
            timer: this.unrestricted ? 6.2 : 5.0,
            liftSet,
          };
          // 无规场事件间隔极短（3~5.5秒），永远热火朝天不冷场！
          this.autoCooldown = this.unrestricted ? 3.2 + Math.random() * 2.5 : 8.0 + Math.random() * 4.0;
          this.onCrowdEventLabel?.(pick.label);

          // 同步引爆一小波随机 UO 橙光大闪！
          if (this.unrestricted || isOchisabi) {
            for (let k = 0; k < 18; k++) {
              const rIdx = Math.floor(Math.random() * this.instMeta.length);
              if (!this.instMeta[rIdx].onStand) this.instMeta[rIdx].uoTimer = 4.5 + Math.random() * 3.5;
            }
          }
        }
      }
    }

    const floorArea = this.venue.areas[0];
    const [zMin, zMax] = floorArea.zRange;
    const pitCenterZ = Math.min(zMax - 2.6, zMin + 5.6);
    const activeEventType = this.crowdMode !== 'normal' ? this.crowdMode : this.autoEvent?.type || 'normal';

    // ==================== 1.5 地面战区脉冲光环 + 多组空中骑马战 + ハーコーピット NPC 乱入！ ====================
    if (this.pitRingMesh) {
      const showRing = ['hardcore_pit', 'circle_cw', 'circle_ccw', 'mosh'].includes(this.crowdMode);
      this.pitRingMesh.visible = showRing;
      if (showRing) {
        this.pitRingMesh.position.z = pitCenterZ;
        const pulseS = 1 + Math.sin(elapsed * 7) * 0.045;
        this.pitRingMesh.scale.set(pulseS, pulseS, 1);
        this.pitRingMesh.material.color.set(
          this.crowdMode === 'hardcore_pit' ? '#f43f5e' : this.crowdMode === 'mosh' ? '#facc15' : '#38bdf8'
        );
      }
    }

    // 6 组空中骑马战 NPC（天上同时 6 名高举骑手左右高速对撞混战，不再只有玩家一个人在天上！）
    const showCavalry = this.crowdMode === 'mosh' || (playerSpecialPose?.type === 'cavalry_ride');
    this.cavalryTeams.forEach((team, idx) => {
      team.rider.root.visible = showCavalry;
      team.baseL.root.visible = showCavalry;
      team.baseR.root.visible = showCavalry;
      if (!showCavalry) return;

      // 0~1.8s 左右列阵拉开 Wall of Death -> 1.8s 后全速对撞 + 反复冲锋肉搏！
      const buildup = Math.min(1, this.moshElapsed / 1.8);
      const clashWave = this.moshElapsed < 1.8
        ? 2.8 + (1 - buildup) * 1.4
        : 0.95 + Math.abs(Math.sin(elapsed * 2.4 + team.phase)) * 2.3;
      const cx = team.teamSide * clashWave;
      const cz = team.laneZ + Math.sin(elapsed * 3.1 + team.phase) * 0.75;
      const bounce = Math.abs(Math.sin(elapsed * 11 + team.phase)) * 0.16;

      // 底座两名扛肩队友
      team.baseL.root.position.set(cx - 0.36, bounce * 0.5, cz + 0.12);
      team.baseR.root.position.set(cx + 0.36, bounce * 0.5, cz + 0.12);
      const faceYaw = team.teamSide < 0 ? -Math.PI * 0.45 : Math.PI * 0.45;
      team.baseL.root.rotation.set(0, faceYaw, 0);
      team.baseR.root.rotation.set(0, faceYaw, 0);
      team.baseL.leftArm.shoulder.rotation.set(2.85, 0, -0.15);
      team.baseL.rightArm.shoulder.rotation.set(2.85, 0, 0.15);
      team.baseR.leftArm.shoulder.rotation.set(2.85, 0, -0.15);
      team.baseR.rightArm.shoulder.rotation.set(2.85, 0, 0.15);

      // 天上骑手（离地 1.66m，面向敌对阵营剧烈推搡挥臂对撞！）
      team.rider.root.position.set(cx, 1.66 + bounce, cz);
      team.rider.root.rotation.set(0, faceYaw, Math.sin(elapsed * 8 + team.phase) * 0.12);
      team.rider.torsoPivot.rotation.set(-0.22, Math.sin(elapsed * 9 + idx) * 0.38, 0);
      const clashSwing = Math.sin(elapsed * 14 + team.phase);
      team.rider.leftArm.shoulder.rotation.set(1.95 + clashSwing * 0.65, 0, -0.35);
      team.rider.leftArm.elbow.rotation.set(0.45 + Math.max(0, -clashSwing) * 0.7, 0, 0);
      team.rider.rightArm.shoulder.rotation.set(1.95 - clashSwing * 0.65, 0, 0.35);
      team.rider.rightArm.elbow.rotation.set(0.45 + Math.max(0, clashSwing) * 0.7, 0, 0);
      team.rider.leftLeg.hip.rotation.set(0.75, 0, -0.22);
      team.rider.leftLeg.knee.rotation.set(-1.15, 0, 0);
      team.rider.rightLeg.hip.rotation.set(0.75, 0, 0.22);
      team.rider.rightLeg.knee.rotation.set(-1.15, 0, 0);
    });

    // 日式ハーコーピット动态 NPC 乱入与完整拳脚编排！
    if (this.crowdMode === 'hardcore_pit') {
      this.hardcoreJoinTimer -= dt;
      if (this.hardcoreJoinTimer <= 0) {
        this.hardcoreJoinTimer = this.unrestricted ? 2.1 + Math.random() * 1.4 : 4.2 + Math.random() * 2.0;
        const joined = this.inviteHardcoreNpcJoiner();
        if (joined) {
          const cnt = this.getActiveHardcoreNpcCount();
          this.onCrowdEventLabel?.(`⚡ ハーコーピット乱入 (${cnt}人混戦中！) ウィンドミル＆スピンキック！！`);
        }
      }

      const moveIds = HARDCORE_MOVES.map((m) => m.id);
      this.hardcoreNpcs.forEach((npc) => {
        if (!npc.active) return;
        npc.moveTimer += dt;
        if (npc.moveTimer >= npc.moveDur) {
          npc.moveTimer = 0;
          npc.moveId = moveIds[Math.floor(Math.random() * moveIds.length)];
          npc.moveDur = 1.6 + Math.random() * 1.2;
        }
        npc.orbitAngle += dt * 0.65;
        let nx = Math.cos(npc.orbitAngle) * npc.orbitRadius;
        let nz = pitCenterZ + Math.sin(npc.orbitAngle) * npc.orbitRadius;
        // 与玩家保持最小安全视觉距离避免穿模
        const dxP = nx - playerPos.x;
        const dzP = nz - playerPos.z;
        const dP = Math.hypot(dxP, dzP);
        if (dP < 1.25 && dP > 0.001) {
          nx = playerPos.x + (dxP / dP) * 1.25;
          nz = playerPos.z + (dzP / dP) * 1.25;
        }

        const p = evaluateHardcorePose(npc.moveId, npc.moveTimer, npc.moveDur, npc.seed);
        const f = npc.fan;
        f.root.position.set(nx + p.offsetX * 0.55, Math.max(0, p.hopY + p.dropY), nz + p.offsetZ * 0.55);
        const baseYaw = Math.atan2(playerPos.x - nx, playerPos.z - nz) + Math.PI;
        f.root.rotation.set(0, baseYaw + p.yawSpin, 0);
        f.torsoPivot.rotation.set(p.torsoX, p.torsoY, p.torsoZ);
        f.leftArm.shoulder.rotation.set(p.lShX, p.lShY, p.lShZ);
        f.leftArm.elbow.rotation.set(p.lElX, 0, 0);
        f.rightArm.shoulder.rotation.set(p.rShX, p.rShY, p.rShZ);
        f.rightArm.elbow.rotation.set(p.rElX, 0, 0);
        f.leftLeg.hip.rotation.set(p.lHipX, 0, p.lHipZ);
        f.leftLeg.knee.rotation.set(p.lKneeX, 0, 0);
        f.rightLeg.hip.rotation.set(p.rHipX, 0, p.rHipZ);
        f.rightLeg.knee.rotation.set(p.rKneeX, 0, 0);
      });
    }

    // ==================== 2. 无规场自主人群冲浪 NPC（相对舞台横躺滚过人群头顶！） ====================
    const qSurfSide = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI * 0.5);
    const qSurfRoll = new THREE.Quaternion();
    const axisY = new THREE.Vector3(0, 1, 0);
    this.npcSurfers.forEach((s, sIdx) => {
      if (!isWildFloor || !this.autoNpcEnabled || (!isChorus && this.crowdMode !== 'mosh')) {
        s.fan.root.visible = false;
        s.active = false;
        return;
      }
      if (!s.active) {
        s.cooldown -= dt;
        if (s.cooldown <= 0) {
          s.active = true;
          s.x = (Math.random() - 0.5) * (this.venue.floorWidth * 0.52);
          s.z = Math.min(zMax - 2.0, zMin + 12.0);
          s.fan.root.visible = true;
        }
      } else {
        s.z -= dt * s.speed;
        s.x += Math.sin(elapsed * 2.6 + sIdx * 2.1) * dt * 1.05;
        // 相对舞台横躺（头朝 -X、脚朝 +X，身体平行舞台），绕自身脊柱轴朝舞台 -Z 方向向前滚海！
        qSurfRoll.setFromAxisAngle(axisY, elapsed * 4.0 + sIdx * 1.7);
        s.fan.root.quaternion.copy(qSurfSide).multiply(qSurfRoll);
        s.fan.root.position.set(s.x + 0.82, 1.88 + Math.sin(elapsed * 10 + sIdx) * 0.13, s.z);
        s.fan.leftArm.shoulder.rotation.set(2.0, 0, -0.75 + Math.sin(elapsed * 11) * 0.3);
        s.fan.rightArm.shoulder.rotation.set(2.0, 0, 0.75 - Math.sin(elapsed * 11) * 0.3);
        if (s.z <= zMin + 0.6) {
          s.active = false;
          s.fan.root.visible = false;
          s.cooldown = 7 + Math.random() * 8;
        }
      }
    });

    // ==================== 3. 玩家托举 / 骑马战 / 横躺冲浪底座队友 ====================
    const isSurfing = playerSpecialPose && (playerSpecialPose.type === 'surf' || playerSpecialPose.type === 'dive');
    const isLifting = playerSpecialPose && (playerSpecialPose.type === 'lift' || playerSpecialPose.type === 'cavalry_ride');
    const surfOffsets = [
      [-0.78, -0.26],
      [-0.26, 0.28],
      [0.26, -0.26],
      [0.78, 0.28],
    ];
    this.supporters.forEach((sup, idx) => {
      const visible = isSurfing || (isLifting && idx < 2);
      sup.root.visible = Boolean(visible);
      if (visible) {
        const [ox, oz] = isSurfing ? surfOffsets[idx] : [idx === 0 ? -0.46 : 0.46, 0.12];
        const bob = isSurfing ? Math.abs(Math.sin(elapsed * 9 + idx * 1.4)) * 0.12 : 0;
        sup.root.position.set(playerPos.x + ox, bob, playerPos.z + oz);
        sup.root.rotation.y = 0;
        sup.leftArm.shoulder.rotation.set(2.85 + bob * 1.2, 0, -0.18);
        sup.rightArm.shoulder.rotation.set(2.85 + bob * 1.2, 0, 0.18);
      }
    });

    const wave = Math.sin(beatPhase * Math.PI * 2);
    const slowSway = Math.sin(elapsed * 2.4);
    const jumpBase = Math.max(0, Math.sin(beatPhase * Math.PI)) * (0.12 + energy * 0.28);
    const uoOrange = new THREE.Color('#ff7b00');

    // ==================== 4. 更新精模前排邻居 / 最前管理 / 中场活跃厄介 ====================
    this.heroFans.forEach((fan, idx) => {
      if (fan.role === 'staff') {
        fan.leftArm.shoulder.rotation.set(0.35, 0, 0.35);
        fan.rightArm.shoulder.rotation.set(0.35, 0, -0.35);
        return;
      }

      let x = fan.baseX;
      let z = fan.baseZ;
      let y = fan.baseY;
      let rotY = 0;
      let torsoPitch = 0;

      // 检查是否被玩家动作涟漪传染！
      let contagionType = null;
      if (this.contagion) {
        const dist = Math.hypot(fan.baseX - this.contagion.originX, fan.baseZ - this.contagion.originZ);
        if (dist < 7.5 && this.contagion.age * 10 > dist) {
          contagionType = this.contagion.type;
        }
      }

      if (fan.role === 'frontRail' || fan.role === 'manager') {
        // 最前栏杆邻居与最前管理：紧贴金属栏杆，2 骨平面 IK 让双手精准撑握在 1.12m 顶栏上，绝不悬空离杆！
        const barrierZ = this.frontBarrierZ ?? (zMin - 0.42);
        const railHop = isOchisabi
          ? 0.03
          : jumpBase * (isWildFloor && isChorus ? 1.85 * fan.wildFactor : 0.72);
        y += railHop;

        if (this.resLookTimer > 0 && Math.abs(fan.baseX - playerPos.x) < 5.0) {
          // 爆饭撒回头惊叹：左手依然牢牢握紧最前金属栏杆，右手挥臂致意！
          torsoPitch = -0.14;
          rotY = Math.atan2(playerPos.x - x, playerPos.z - z) + Math.PI * 0.85;
          fan.leftArm.shoulder.rotation.set(0.32, 0, -0.05);
          fan.leftArm.elbow.rotation.set(1.38, 0, 0);
          fan.rightArm.shoulder.rotation.set(2.35 - wave * 0.45, 0, 0.32);
          fan.rightArm.elbow.rotation.set(0.25, 0, 0);
        } else if (isOchisabi || contagionType === 'kecha') {
          torsoPitch = -0.26;
          const k = Math.sin(elapsed * 14 + fan.phase) * 0.42;
          fan.leftArm.shoulder.rotation.set(1.85 + k, 0, -0.1);
          fan.leftArm.elbow.rotation.set(0.2, 0, 0);
          fan.rightArm.shoulder.rotation.set(1.85 - k, 0, 0.1);
          fan.rightArm.elbow.rotation.set(0.2, 0, 0);
        } else if (railHop > 0.38) {
          // 副歌猛跳腾空瞬间松开栏杆举臂，落地立刻回握金属顶栏！
          torsoPitch = -0.12;
          fan.leftArm.shoulder.rotation.set(2.35, 0, -0.45);
          fan.leftArm.elbow.rotation.set(0.55, 0, 0);
          fan.rightArm.shoulder.rotation.set(2.35, 0, 0.45);
          fan.rightArm.elbow.rotation.set(0.55, 0, 0);
        } else {
          // 2 骨解析 IK 精准钉住 1.12m 顶栏（计入 torsoPitch 前倾旋转与肩关节前移！）
          torsoPitch = -0.18;
          const shoulderY = y + 0.84 + 0.48 * Math.cos(torsoPitch);
          const shoulderZ = z + 0.48 * Math.sin(torsoPitch);
          const forward = Math.max(0.08, shoulderZ - barrierZ);
          const down = shoulderY - 1.12;
          const L1 = 0.23;
          const L2 = 0.23;
          const dist = Math.min(L1 + L2 - 0.008, Math.max(0.10, Math.hypot(forward, down)));
          const targetWorld = Math.atan2(forward, down);
          const cosA = Math.max(-1, Math.min(1, (L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist)));
          const cosB = Math.max(-1, Math.min(1, (L1 * L1 + L2 * L2 - dist * dist) / (2 * L1 * L2)));
          const shX = targetWorld - Math.acos(cosA) - torsoPitch;
          const elX = Math.PI - Math.acos(cosB);
          fan.leftArm.shoulder.rotation.set(shX, 0, -0.04);
          fan.leftArm.elbow.rotation.set(elX, 0, 0);
          fan.rightArm.shoulder.rotation.set(shX, 0, 0.04);
          fan.rightArm.elbow.rotation.set(elX, 0, 0);
        }
      } else {
        const localEvent =
          this.crowdMode !== 'normal'
            ? this.crowdMode
            : contagionType === 'twostep'
            ? 'twostep'
            : contagionType === 'kecha'
            ? 'kecha_wave'
            : contagionType === 'compress'
            ? 'compress'
            : activeEventType;

        // 重置常规腿部与肘部（防止切回正常态残留）
        fan.leftArm.elbow.rotation.set(0, 0, 0);
        fan.rightArm.elbow.rotation.set(0, 0, 0);
        fan.leftLeg.hip.rotation.set(0, 0, 0);
        fan.leftLeg.knee.rotation.set(0, 0, 0);
        fan.rightLeg.hip.rotation.set(0, 0, 0);
        fan.rightLeg.knee.rotation.set(0, 0, 0);

        if (localEvent === 'hardcore_pit') {
          // 围在ハーコーピット外圈的人墙：全员面向圆心推搡助威！
          const wallR = 4.45 + (idx % 3) * 0.58;
          const ang = fan.angle + Math.sin(elapsed * 1.4 + fan.phase) * 0.08;
          x = Math.max(-this.venue.floorWidth * 0.45, Math.min(this.venue.floorWidth * 0.45, Math.cos(ang) * wallR));
          z = Math.max(zMin + 1.2, Math.min(zMax - 0.8, pitCenterZ + Math.sin(ang) * wallR));
          rotY = Math.atan2(-x, pitCenterZ - z) + Math.PI;
          y += Math.abs(Math.sin(elapsed * 11 + fan.phase)) * 0.24;
          torsoPitch = -0.22;
          fan.leftArm.shoulder.rotation.set(2.35 + wave * 0.55, 0, -0.35);
          fan.rightArm.shoulder.rotation.set(2.35 - wave * 0.55, 0, 0.35);
        } else if (localEvent === 'circle_cw' || localEvent === 'circle_ccw' || (localEvent === 'mini_circle' && fan.role === 'runner')) {
          const dir = localEvent === 'circle_ccw' ? -1 : 1;
          fan.angle += dt * (localEvent === 'mini_circle' ? 2.7 : 3.25) * dir;
          const r = Math.max(2.6, Math.min(this.venue.floorWidth * 0.42, fan.radius * 1.05));
          x = Math.cos(fan.angle) * r;
          z = Math.max(zMin + 1.1, Math.min(zMax - 0.8, pitCenterZ + Math.sin(fan.angle) * r));
          rotY = -fan.angle + (dir > 0 ? 0 : Math.PI);
          y += Math.abs(Math.sin(elapsed * 16 + fan.phase)) * 0.30;
          torsoPitch = -0.28;
          const stride = Math.sin(elapsed * 16 + fan.phase);
          fan.leftLeg.hip.rotation.x = stride * 0.65;
          fan.rightLeg.hip.rotation.x = -stride * 0.65;
          fan.leftArm.shoulder.rotation.set(2.45 + stride * 0.4, 0, -0.32);
          fan.rightArm.shoulder.rotation.set(2.45 - stride * 0.4, 0, 0.32);
        } else if (localEvent === 'mosh') {
          // 激烈 Wall of Death -> 全员高速中心对撞！
          const sideSign = fan.sideTeam || (fan.baseX >= 0 ? 1 : -1);
          const isBuildUp = this.moshElapsed < 1.8;
          const clash = isBuildUp
            ? 3.1 + Math.abs(fan.baseX) * 0.35
            : 0.22 + Math.abs(Math.sin(elapsed * 3.8 + fan.phase)) * 2.4;
          x = Math.max(-this.venue.floorWidth * 0.45, Math.min(this.venue.floorWidth * 0.45, sideSign * clash));
          z = Math.max(zMin + 1.3, Math.min(zMax - 0.9, fan.baseZ + Math.sin(elapsed * 12 + fan.phase) * 0.85));
          rotY = sideSign < 0 ? -Math.PI * 0.45 : Math.PI * 0.45;
          y += Math.abs(Math.sin(elapsed * 16 + fan.phase)) * 0.44;
          torsoPitch = isBuildUp ? -0.25 : -0.38;
          const ram = Math.sin(elapsed * 16 + fan.phase);
          fan.leftLeg.hip.rotation.x = ram * 0.6;
          fan.rightLeg.hip.rotation.x = -ram * 0.6;
          fan.leftArm.shoulder.rotation.set(2.6 + ram * 0.5, 0, -0.42);
          fan.rightArm.shoulder.rotation.set(2.6 - ram * 0.5, 0, 0.42);
        } else if (localEvent === 'compress') {
          x += (playerPos.x - x) * 0.32;
          z = Math.max(zMin + 0.9, z - 1.9);
          y += jumpBase * 1.6;
          fan.leftArm.shoulder.rotation.set(2.4 + wave * 0.5, 0, -0.15);
          fan.rightArm.shoulder.rotation.set(2.4 - wave * 0.5, 0, 0.15);
        } else if (localEvent === 'twostep') {
          x += Math.sin(beatPhase * Math.PI * 2) * 0.56;
          y += Math.abs(Math.cos(beatPhase * Math.PI * 2)) * 0.22;
          fan.leftArm.shoulder.rotation.set(1.95 + wave * 0.4, 0, -0.2);
          fan.rightArm.shoulder.rotation.set(1.95 - wave * 0.4, 0, 0.2);
        } else if ((localEvent === 'multi_lift' && this.autoEvent?.liftSet?.has(idx)) || (isWildFloor && isOchisabi && this.autoLiftEnabled && (idx === 14 || idx === 20))) {
          y += 1.48 + Math.sin(elapsed * 6 + fan.phase) * 0.06;
          fan.leftArm.shoulder.rotation.set(2.45 + Math.sin(elapsed * 12) * 0.25, 0, -0.35);
          fan.rightArm.shoulder.rotation.set(2.45 - Math.sin(elapsed * 12) * 0.25, 0, 0.35);
        } else if (isOchisabi || localEvent === 'kecha_wave') {
          torsoPitch = -0.24;
          const k = Math.sin(elapsed * 13 + fan.phase) * 0.45;
          fan.leftArm.shoulder.rotation.set(1.85 + k, 0, -0.15);
          fan.rightArm.shoulder.rotation.set(1.85 - k, 0, 0.15);
        } else if (isWildFloor && (isChorus || localEvent === 'wild_masai') && fan.isMasaiFan) {
          const masaiCycle = Math.max(0, Math.sin(elapsed * 6.5 + fan.phase * 2));
          y += Math.pow(masaiCycle, 1.4) * 0.82 * fan.wildFactor;
          fan.leftArm.shoulder.rotation.set(2.65 + wave * 0.4, 0, -0.38);
          fan.rightArm.shoulder.rotation.set(2.65 - wave * 0.4, 0, 0.38);
        } else {
          y += jumpBase * (localEvent === 'oshijump' || contagionType === 'oshijump' ? 2.4 : 1.05 * fan.wildFactor);
          fan.leftArm.shoulder.rotation.set(1.95 + wave * 0.65, 0, -0.18);
          fan.rightArm.shoulder.rotation.set(0.55 + wave * 0.55, 0, 0.15);
        }

        if (this.resLookTimer > 0 && Math.hypot(x - playerPos.x, z - playerPos.z) < 6.0) {
          rotY = Math.atan2(playerPos.x - x, playerPos.z - z) + Math.PI;
        }
      }

      // 积分人群被推开 / 开肘击退的位移与弹性回位！
      fan.pushX += fan.velX * dt;
      fan.pushZ += fan.velZ * dt;
      const velDecay = Math.exp(-6.8 * dt);
      fan.velX *= velDecay;
      fan.velZ *= velDecay;
      if (fan.stumbleTimer > 0) {
        fan.stumbleTimer = Math.max(0, fan.stumbleTimer - dt);
      } else {
        const recov = Math.exp(-0.75 * dt);
        fan.pushX *= recov;
        fan.pushZ *= recov;
      }
      fan.pushX = Math.max(-2.8, Math.min(2.8, fan.pushX));
      fan.pushZ = Math.max(-2.8, Math.min(2.8, fan.pushZ));

      const halfFloorW = this.venue.floorWidth * 0.46;
      const minFanZ = fan.role === 'frontRail' || fan.role === 'manager' ? (this.frontBarrierZ ?? (zMin - 0.42)) + 0.30 : zMin - 0.05;
      x = Math.max(-halfFloorW, Math.min(halfFloorW, x + fan.pushX));
      z = Math.max(minFanZ, Math.min(zMax - 0.4, z + (fan.role === 'frontRail' || fan.role === 'manager' ? Math.max(0, fan.pushZ * 0.35) : fan.pushZ)));
      fan.curX = x;
      fan.curZ = z;

      // 被开肘推开时产生明显踉跄后仰与张臂受击反馈！
      let stumbleRoll = 0;
      if (fan.stumbleTimer > 0) {
        const st = Math.sin(Math.min(1, fan.stumbleTimer / 0.85) * Math.PI);
        stumbleRoll = -fan.stumbleDir * 0.34 * st;
        torsoPitch += 0.24 * st;
        fan.leftArm.shoulder.rotation.set(1.65, 0, -0.85 * st);
        fan.rightArm.shoulder.rotation.set(1.65, 0, 0.85 * st);
      }

      // UO 大闪变色同步
      const useUO = contagionType === 'uo' || (isOchisabi && idx % 3 === 0);
      if (fan.leftArm.stickMat) fan.leftArm.stickMat.color.copy(useUO ? uoOrange : fan.baseColor);
      if (fan.rightArm.stickMat) fan.rightArm.stickMat.color.copy(useUO ? uoOrange : fan.baseColor);

      fan.torsoPivot.rotation.x = torsoPitch;
      fan.torsoPivot.rotation.z = stumbleRoll;
      fan.root.position.set(x, y, z);
      fan.root.rotation.y = rotY;
    });

    // ==================== 5. 更新 6-Part InstancedMesh 观众海 ====================
    const activeCount = Math.floor(this.maxCount * this.density);
    this.legsInst.count = activeCount;
    this.torsoInst.count = activeCount;
    this.headInst.count = activeCount;
    this.hairInst.count = activeCount;
    this.armInst.count = activeCount;
    this.stickInst.count = activeCount;

    const dummy = new THREE.Object3D();
    let colorsDirty = false;

    for (let i = 0; i < activeCount; i++) {
      const m = this.instMeta[i];
      let x = m.baseX;
      let z = m.baseZ;
      let y = m.baseY;
      let yaw = 0;
      let armPitch = -0.45 - wave * 0.55; // 负值使手臂与应援棒顶端朝 -Z（舞台）方向前倾挥舞！
      let armRoll = -0.14;

      // UO 橙光大闪衰减与恢复
      if (m.uoTimer > 0) {
        m.uoTimer -= dt;
        this.stickInst.setColorAt(i, m.uoTimer > 0 ? uoOrange : m.baseColor);
        colorsDirty = true;
      }

      if (!m.onStand) {
        // 检查玩家涟漪传染
        let localContagion = null;
        if (this.contagion) {
          const d = Math.hypot(m.baseX - this.contagion.originX, m.baseZ - this.contagion.originZ);
          if (d < 8.5 && this.contagion.age * 10 > d) localContagion = this.contagion.type;
        }

        if (activeEventType === 'hardcore_pit') {
          // 200+ 内场海全体外扩让出中央ハーコーピット，并朝圆心沸腾人墙挥拳！
          const dx = m.baseX;
          const dz = m.baseZ - pitCenterZ;
          const dist = Math.max(0.1, Math.hypot(dx, dz));
          const minPitR = 4.65 + (i % 4) * 0.55;
          if (dist < minPitR) {
            x = Math.max(-this.venue.floorWidth * 0.46, Math.min(this.venue.floorWidth * 0.46, (dx / dist) * minPitR));
            z = Math.max(zMin + 1.1, Math.min(zMax - 0.7, pitCenterZ + (dz / dist) * minPitR));
          }
          yaw = Math.atan2(-x, pitCenterZ - z) + Math.PI;
          y += Math.abs(Math.sin(elapsed * 11 + m.phase)) * 0.24;
          armPitch = -0.25 - Math.abs(wave) * 0.75;
        } else if (activeEventType === 'circle_cw' || activeEventType === 'circle_ccw') {
          // 85% 全内场高速多层旋涡大开圈！
          const dir = activeEventType === 'circle_cw' ? 1 : -1;
          m.angle += dt * (2.65 + (i % 3) * 0.28) * dir;
          const r = Math.max(3.2, Math.min(this.venue.floorWidth * 0.44, m.radius));
          x = Math.cos(m.angle) * r;
          z = Math.max(zMin + 1.0, Math.min(zMax - 0.7, pitCenterZ + Math.sin(m.angle) * r));
          yaw = -m.angle + (dir > 0 ? 0 : Math.PI);
          y += Math.abs(Math.sin(elapsed * 15 + m.phase)) * 0.30;
          armPitch = -0.35 - Math.abs(wave) * 0.65;
        } else if (activeEventType === 'mosh') {
          // 全场大规模 Wall of Death -> 狂暴高速对撞冲锋！
          const sideSign = m.baseX >= 0 ? 1 : -1;
          const isBuildUp = this.moshElapsed < 1.8;
          const laneX = isBuildUp
            ? Math.max(2.9, Math.abs(m.baseX))
            : Math.max(0.25, Math.abs(m.baseX) * (0.28 + Math.abs(Math.sin(elapsed * 3.8 + m.phase)) * 0.55));
          x = sideSign * laneX;
          z = Math.max(zMin + 1.1, Math.min(zMax - 0.7, m.baseZ + Math.cos(elapsed * 13 + m.phase) * 0.85));
          yaw = sideSign < 0 ? -Math.PI * 0.45 : Math.PI * 0.45;
          y += Math.abs(Math.sin(elapsed * 16 + m.phase)) * 0.42;
          armPitch = -0.25 - Math.abs(wave) * 0.85;
        } else if (activeEventType === 'compress' || localContagion === 'compress') {
          x += (playerPos.x - x) * 0.25;
          z = Math.max(zMin + 1.0, z - 1.75);
          y += jumpBase * 1.5;
        } else if (activeEventType === 'twostep' || localContagion === 'twostep') {
          x += Math.sin(beatPhase * Math.PI * 2) * 0.48;
          y += Math.abs(Math.cos(beatPhase * Math.PI * 2)) * 0.18;
        } else if (isOchisabi || localContagion === 'ochisabi') {
          armPitch = -0.22;
          armRoll = -slowSway * 0.68;
          y += 0.03;
        } else if (isWildFloor && (isChorus || activeEventType === 'wild_masai') && m.masaiWild) {
          const hop = Math.max(0, Math.sin(elapsed * 6.2 + m.masaiOffset));
          y += Math.pow(hop, 1.5) * 0.72;
          armPitch = -0.15 - hop * 0.85;
        } else {
          const boost = localContagion === 'oshijump' || localContagion === 'masai' ? 2.2 : 1.0;
          y += jumpBase * boost * (0.75 + 0.35 * Math.sin(m.phase));
        }
      } else {
        if (isOchisabi) {
          armRoll = -slowSway * 0.62;
          armPitch = -0.25;
        } else {
          y += jumpBase * 0.55;
        }
      }

      if (!m.onStand) {
        // 积分普通观众海被撞开 / 开肘劈开的物理位移与缓慢回位
        m.pushX += m.velX * dt;
        m.pushZ += m.velZ * dt;
        const vd = Math.exp(-6.8 * dt);
        m.velX *= vd;
        m.velZ *= vd;
        const rp = Math.exp(-0.72 * dt);
        m.pushX *= rp;
        m.pushZ *= rp;
        m.pushX = Math.max(-2.8, Math.min(2.8, m.pushX));
        m.pushZ = Math.max(-2.8, Math.min(2.8, m.pushZ));

        const halfWInst = this.venue.floorWidth * 0.46;
        x = Math.max(-halfWInst, Math.min(halfWInst, x + m.pushX));
        z = Math.max(zMin + 0.65, Math.min(zMax - 0.5, z + m.pushZ));
        m.curX = x;
        m.curZ = z;
      }

      dummy.position.set(x, y + 0.39, z);
      dummy.rotation.set(0, yaw, 0);
      dummy.updateMatrix();
      this.legsInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, y + 1.06, z);
      dummy.updateMatrix();
      this.torsoInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, y + 1.46, z);
      dummy.updateMatrix();
      this.headInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, y + 1.48, z);
      dummy.updateMatrix();
      this.hairInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x + 0.23, y + 1.42 + wave * 0.08, z - 0.14);
      dummy.rotation.set(armPitch, yaw, armRoll);
      dummy.updateMatrix();
      this.armInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x + 0.24 - armRoll * 0.14, y + 1.72 + wave * 0.14, z - 0.26);
      dummy.rotation.set(armPitch - 0.15, yaw, armRoll);
      dummy.updateMatrix();
      this.stickInst.setMatrixAt(i, dummy.matrix);
    }

    if (colorsDirty) this.stickInst.instanceColor.needsUpdate = true;
    this.legsInst.instanceMatrix.needsUpdate = true;
    this.torsoInst.instanceMatrix.needsUpdate = true;
    this.headInst.instanceMatrix.needsUpdate = true;
    this.hairInst.instanceMatrix.needsUpdate = true;
    this.armInst.instanceMatrix.needsUpdate = true;
    this.stickInst.instanceMatrix.needsUpdate = true;
  }

  clear() {
    while (this.root.children.length > 0) this.root.remove(this.root.children[0]);
    this.heroFans = [];
    this.supporters = [];
    this.npcSurfers = [];
    this.cavalryTeams = [];
    this.hardcoreNpcs = [];
    this.pitRingMesh = null;
    this.instMeta = [];
    this.legsInst = null;
  }
}
