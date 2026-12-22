import * as THREE from 'three';
import { HARDCORE_MOVES, evaluateHardcorePose } from './HardcoreMoshChoreographer';
import {
  SHARED_CHAR_GEO,
  createCleanFaceTexture,
  createContactShadowMesh,
  updateContactShadow,
  attachShirtPrintPatches,
  buildStylizedHead,
} from './CharacterMeshKit';
import {
  WOTAGEI_1TO1_IDS,
  createExact12JointRig,
  updateExact12JointWotageiRig,
  updateExactUoSpinRig,
} from './WotageiPosePlayer';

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
  ctx.font = title.length <= 2 ? '900 58px "Microsoft YaHei", sans-serif' : '900 44px "Microsoft YaHei", sans-serif';
  ctx.fillText(title, 96, 106);

  if (subtitle) {
    ctx.font = 'bold 22px "Microsoft YaHei", sans-serif';
    ctx.fillText(subtitle, 96, 152);
  }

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

function applyPresetMasaiArmPose(fan, hopIdx, airT, opts = {}) {
  const evenHop = (((hopIdx % 2) + 2) % 2) === 0;
  let torsoPitch = 0;
  let torsoYaw = 0;

  if (evenHop) {
    // 第 1 下：先用力往上甩抛（振り上げ raise）
    if (airT <= 0.24) {
      const t = Math.max(0, Math.min(1, airT / 0.24));
      const easeOut = 1 - Math.pow(1 - t, 3);
      const whip = Math.sin(t * Math.PI) * 0.16;
      fan.rightArm.shoulder.rotation.set(0.24 + (3.04 - 0.24) * easeOut + whip, 0, 0.12 - 0.02 * easeOut);
      fan.rightArm.elbow.rotation.set(1.52 - (1.52 - 0.05) * easeOut, 0, 0);
      torsoPitch = 0.05 * easeOut;
      torsoYaw = -0.08 * easeOut;
    } else if (airT <= 0.74) {
      const p = (airT - 0.24) / 0.50;
      fan.rightArm.shoulder.rotation.set(3.04 + Math.sin(p * Math.PI) * 0.10, 0, 0.10);
      fan.rightArm.elbow.rotation.set(0.05, 0, 0);
      torsoPitch = 0.05;
      torsoYaw = -0.08;
    } else {
      const t = Math.max(0, Math.min(1, (airT - 0.74) / 0.26));
      const e = t * t * (3 - 2 * t);
      fan.rightArm.shoulder.rotation.set(3.04 + (0.35 - 3.04) * e, 0, 0.10 + 0.02 * e);
      fan.rightArm.elbow.rotation.set(0.05 + (1.42 - 0.05) * e, 0, 0);
      torsoPitch = 0.05 * (1 - e);
      torsoYaw = -0.08 * (1 - e);
    }
  } else {
    // 第 2 下：再用力向前指出（指差し point）
    if (airT <= 0.18) {
      const t = Math.max(0, Math.min(1, airT / 0.18));
      const snap = 1 - Math.pow(1 - t, 3);
      const targetShX = 2.06 + (1 - t) * 0.12;
      fan.rightArm.shoulder.rotation.set(0.24 + (targetShX - 0.24) * snap, 0, 0.12 - 0.08 * snap);
      fan.rightArm.elbow.rotation.set(1.52 - 1.48 * snap, 0, 0);
      torsoPitch = -0.08 * snap;
      torsoYaw = -0.22 * snap;
    } else if (airT <= 0.80) {
      fan.rightArm.shoulder.rotation.set(2.02, 0, 0.04);
      fan.rightArm.elbow.rotation.set(0.04, 0, 0);
      torsoPitch = -0.08;
      torsoYaw = -0.22;
    } else {
      const t = Math.max(0, Math.min(1, (airT - 0.80) / 0.20));
      const e = t * t * (3 - 2 * t);
      fan.rightArm.shoulder.rotation.set(2.02 + (0.30 - 2.02) * e, 0, 0.04 + 0.08 * e);
      fan.rightArm.elbow.rotation.set(0.04 + (1.45 - 0.04) * e, 0, 0);
      torsoPitch = -0.08 * (1 - e);
      torsoYaw = -0.22 * (1 - e);
    }
  }

  if (opts.keepLeftRailGrip && typeof opts.solveLeftRail === 'function') {
    const isHighJump = opts.isHighJump !== undefined ? opts.isHighJump : airT > 0.12 && airT < 0.88;
    if (isHighJump) {
      fan.leftArm.shoulder.rotation.set(0.24, 0, -0.12);
      fan.leftArm.elbow.rotation.set(1.52, 0, 0);
    } else {
      opts.solveLeftRail(fan);
    }
  } else {
    fan.leftArm.shoulder.rotation.set(0.24, 0, -0.12);
    fan.leftArm.elbow.rotation.set(1.52, 0, 0);
  }

  return { torsoPitch, torsoYaw };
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
  hairStyle,
}) {
  const root = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: '#f2ccb7', roughness: 0.65 });
  const faceMat = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.6 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.55 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: '#141622', roughness: 0.85 });
  const shirtPlain = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.7 });

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // 带髋/膝枢轴的圆润关节双腿（供ハーコーピット回旋踢 / 2-Step / 骑马战骑乘动态！）
  const sneakerUpperMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.6 });
  const sneakerSoleMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.55 });
  const buildLeg = (side) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.1, 0.84, 0);
    const thigh = new THREE.Mesh(SHARED_CHAR_GEO.thigh, pantsMat);
    thigh.position.y = -0.20;
    const knee = new THREE.Group();
    knee.position.y = -0.42;
    const kneeBall = new THREE.Mesh(SHARED_CHAR_GEO.kneeBall, pantsMat);
    const calf = new THREE.Mesh(SHARED_CHAR_GEO.calf, pantsMat);
    calf.position.y = -0.19;
    const sneakerUpper = new THREE.Mesh(SHARED_CHAR_GEO.sneakerUpper, sneakerUpperMat);
    sneakerUpper.position.set(0, -0.39, -0.03);
    const sneakerSole = new THREE.Mesh(SHARED_CHAR_GEO.sneakerSole, sneakerSoleMat);
    sneakerSole.position.set(0, -0.425, -0.03);
    knee.add(kneeBall, calf, sneakerUpper, sneakerSole);
    hip.add(thigh, knee);
    bodyGroup.add(hip);
    return { hip, knee };
  };
  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  const torsoPivot = new THREE.Group();
  torsoPivot.position.y = 0.84;
  bodyGroup.add(torsoPivot);

  // 角色身份完全通过衣服前胸+后背大字印花与制服帽清晰区分（圆润胶囊躯干 + 盆骨 + 脖子）
  const torso = new THREE.Mesh(SHARED_CHAR_GEO.torsoCapsule, shirtPlain);
  torso.position.y = 0.27;
  const pelvis = new THREE.Mesh(SHARED_CHAR_GEO.pelvisCapsule, pantsMat);
  pelvis.position.y = 0.0;
  const neck = new THREE.Mesh(SHARED_CHAR_GEO.neckCyl, skinMat);
  neck.position.y = 0.58;
  torsoPivot.add(torso, pelvis, neck);
  if (shirtTex) {
    attachShirtPrintPatches(torsoPivot, shirtTex, { front: true, back: true, y: 0.29 });
  }

  if (hasBackpack) {
    const pack = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.115, 0.16, 4, 10),
      new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.82 })
    );
    pack.scale.set(1.18, 1.0, 0.62);
    pack.position.set(0, 0.28, 0.165);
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

  let resolvedHairStyle = hairStyle;
  if (!resolvedHairStyle) {
    if (hasCap || role === 'security' || role === 'manager') {
      resolvedHairStyle = 'short';
    } else if (role === 'staff') {
      resolvedHairStyle = 'short';
    } else {
      const styles = ['short', 'ponytail', 'bun', 'bob'];
      const key = String(role) + '|' + String(shirtColor) + '|' + String(hairColor) + '|' + String(penlightColor);
      let h = 0;
      for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
      resolvedHairStyle = styles[h % styles.length];
    }
  }
  buildStylizedHead(head, { skinMat, faceMat, hairMat, hairStyle: resolvedHairStyle, faceDir: -1 });

  if (hasCap || role === 'security') {
    if (role === 'security') {
      // 黑色制服安保大檐帽（帽顶 + 亮黑帽檐 + 银色帽徽，全场一眼认出！）
      const capCrown = new THREE.Mesh(
        new THREE.CylinderGeometry(0.145, 0.135, 0.095, 12),
        new THREE.MeshStandardMaterial({ color: '#090b12', roughness: 0.45, metalness: 0.18 })
      );
      capCrown.position.set(0, 0.115, 0);
      const capBand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.139, 0.139, 0.022, 12),
        new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.3, metalness: 0.65 })
      );
      capBand.position.set(0, 0.072, 0);
      const capVisor = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.022, 0.15),
        new THREE.MeshStandardMaterial({ color: '#05060a', roughness: 0.2, metalness: 0.4 })
      );
      capVisor.position.set(0, 0.068, -0.145);
      capVisor.rotation.x = 0.16;
      const capBadge = new THREE.Mesh(
        new THREE.SphereGeometry(0.022, 8, 8),
        new THREE.MeshStandardMaterial({ color: '#e2e8f0', emissive: '#64748b', emissiveIntensity: 0.4, metalness: 0.8 })
      );
      capBadge.position.set(0, 0.11, -0.138);
      head.add(capCrown, capBand, capVisor, capBadge);
    } else {
      const brim = new THREE.Mesh(
        new THREE.BoxGeometry(0.2, 0.025, 0.14),
        new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.7 })
      );
      brim.position.set(0, 0.06, -0.14);
      head.add(brim);
    }
  }

  const buildArm = (side, withStick) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.25, 0.48, 0);
    const sleeve = new THREE.Mesh(SHARED_CHAR_GEO.sleeveCap, shirtPlain);
    sleeve.position.y = -0.065;
    const upper = new THREE.Mesh(SHARED_CHAR_GEO.upperArm, skinMat);
    upper.position.y = -0.115;
    const elbow = new THREE.Group();
    elbow.position.y = -0.23;
    const elbowBall = new THREE.Mesh(SHARED_CHAR_GEO.elbowBall, skinMat);
    const fore = new THREE.Mesh(SHARED_CHAR_GEO.foreArm, skinMat);
    fore.position.y = -0.115;
    const wristbandMat = new THREE.MeshStandardMaterial({
      color: role === 'security' ? '#facc15' : penlightColor,
      roughness: 0.55,
    });
    const wristband = new THREE.Mesh(SHARED_CHAR_GEO.wristband, wristbandMat);
    wristband.position.y = -0.215;
    const hand = new THREE.Mesh(SHARED_CHAR_GEO.handBall, skinMat);
    hand.position.y = -0.24;
    elbow.add(elbowBall, fore, wristband, hand);
    shoulder.add(sleeve, upper, elbow);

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

  const isStaff = role === 'staff' || role === 'security';
  const isGripper = role === 'frontRail' || role === 'manager';
  const isBareHand = role === 'cavalry_rider' || role === 'hc_mosher' || role === 'kabeko';
  const isDualStickRole = role === 'monkey' || role === 'runner';
  const leftArm = buildArm(-1, !isStaff && !isGripper && !isBareHand);
  const rightArm = buildArm(1, !isStaff && !isGripper && !isBareHand && (isDualStickRole || Math.random() < 0.45));

  // 为「宴/空」猴子与跑圈厄介装配 1:1 MygoLivePractice 逐骨 12 关节躯体 + 胸前底握双大闪 UO 光轮！
  let exactRig = null;
  if (isDualStickRole) {
    exactRig = createExact12JointRig({
      shirtColor,
      pantsColor: '#141622',
      skinColor: '#f2ccb7',
      hairColor,
      shoeColor: '#e2e8f0',
      penColor: penlightColor,
      includeUo: true,
      shirtTex,
      faceTex,
      hairStyle: resolvedHairStyle,
    });
    root.add(exactRig.group);
  }

  // 不在人物头顶悬浮文字牌，全部通过衣服前胸/后背大字印花（前管 / 壁子 / 宴 / 空 / 安保 SECURITY）与黑衣大檐帽直观区分！
  const tagSprite = null;

  const shadowMesh = createContactShadowMesh();
  root.add(shadowMesh);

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
    tagSprite,
    shadowMesh,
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
    hitStunTimer: 0,
    hitRecoilDirX: 0,
    hitRecoilDirZ: 1,
    fallTimer: 0,
    fallStartY: 0,
    brawlTimer: 0,
    brawlTargetX: 0,
    brawlTargetZ: 0,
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

    this.faceTex = createCleanFaceTexture('#f2ccb7');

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
    this.npcLiftBasePairs = [];
    this.cavalryTeams = []; // 6 组空中骑马战 NPC（每组 1 骑手 + 2 扛肩底座，在天上对撞混战！）
    this.hardcoreNpcs = []; // 最多 6 名动态乱入ハーコーピット打拳/回旋踢的 NPC！
    this.pitRingMesh = null;
    this.moshElapsed = 0;
    this.modeStartMs = 0;
    this.modeDurationSec = 0;
    this.hardcoreJoinTimer = 0;

    // 生态与客制化疯狂力度状态（安保规制力度 / 最前管理与壁子态度 / 后区猴子疯狂度！）
    this.venue = null;
    this.unrestricted = true;
    this.autoNpcEnabled = true;
    this.autoLiftEnabled = true;
    this.securityLevel = 2; // 0: 放任 | 1: 温和 | 2: 严管 | 3: 铁腕抓捕
    this.managerAttitude = 2; // 0: 佛系 | 1: 常规 | 2: 凶狠护杆 | 3: 死守开肘
    this.monkeyCraziness = 2; // 0: 佛系 | 1: 活跃 | 2: 暴走 | 3: 地狱厄介
    this.crowdMode = 'normal'; // normal | circle_cw | circle_ccw | mosh | hardcore_pit | compress
    this.crowdModeTimer = 0;
    this.circleMemberCount = 8; // 开圈手动加人数量（4~36 人动态扩圈，同步跟打地下艺！）
    this.currentBpm = 180;
    this.circleOpenedSession = false; // 是否处于「已开圈」持久状态（跑圈/死墙/名古屋2小节结束后自动回到静圈待机！）
    this.lastOpenCirclePhase = '';
    this.onOpenCirclePhase = null; // (phase, pos) 开圈3阶段动画回调：parting -> forming -> ready
    this.onCircleSessionRestore = null; // 子活动（如名古屋2小节/死墙）结束后自动回到已开圈待机态！
    this.circleWotageiMove = null; // 'thundersnake' | 'dragoon_spear' | 'muramasa' | 'zensnake' | 'uo_spin'
    this.circleWotageiTimer = 0;
    this.circleWotageiDur = 4.0;
    this.circleWotageiStartMs = 0;
    this.crowdUoSpinTimer = 0; // 玩家开大闪转圈后，后区「宴/空」厄介(猴子)跟随全员开双大闪在胸前交替滚转！
    this.crowdUoSpinStartMs = 0;
    this.liftWallBumpCount = 0; // 玩家起飞底座撞壁子计数（第1次拦截警告，不按 B 再硬顶第2次直接被壁子肘翻坠落！）
    this.liftWallBumpCd = 0;
    this.liftWallBumpResetTimer = 0;
    this.supporterElbowTimer = 0; // 玩家起飞时按 B 指挥底座开肘冲锋动画计时
    this.wodPlayerClashCd = 0;
    this.wodSparkTimer = 0;
    this.npcLiftFallCd = 0;
    this.onMoshBodyCheck = null; // ({ pushX, pushZ, pos, kind }) 死墙/莫什中心人撞人真实冲击反馈！

    // 专属动态角色池：黑衣大檐帽安保 / 壁子人墙 / 后区猴子军团
    this.securityGuards = [];
    this.kabekoList = [];
    this.monkeyList = [];
    this.frontManagers = [];

    // 1) 黑衣安保规制抓捕出场状态机
    this.securityArrest = null; // { phase: 'chase'|'struggle'|'escort', timer, reason, guards: [], escortStartX, escortStartZ }
    this.securityImmunityTimer = 0;
    // 2) 玩家摸最前杆触发前管/壁子打架开肘冷却
    this.playerRailBrawlCooldown = 0;
    this.playerKabekoBlockCooldown = 0;
    // 3) 后区猴子成群冲击最前管理 & 互相肘击事件状态机（不无脑高频乱冲，仅在压缩/冲浪/起飞往前冲排或手动触发时引爆！）
    this.monkeyRaid = null; // { phase: 'charge'|'clash'|'retreat', timer, raiders: [], targetX, clashSparkTimer }
    this.monkeyRaidCooldown = 26.0;

    // 自主狂热事件（多组同时进行！）
    this.autoEvent = null;
    this.autoCooldown = 3.5;
    this.resLookTimer = 0;

    // 玩家行动涟漪传染波（你做动作，周围观众按距离依次沸腾跟进！）
    this.contagion = null; // { type, originX, originZ, age, duration }
    this.onCrowdEventLabel = null;
    this.onSecurityEvent = null; // ({ type: 'chase'|'grab'|'ejected'|'overwhelmed', reason })
    this.onSecurityNpcEject = null; // ({ count, label }) 安保架走违规 NPC 厄介！
    this.onFrontBrawl = null; // ({ kind: 'manager_rail'|'kabeko_block'|'monkey_clash', pos, pushX, pushZ })
    this.onCrowdClashPos = null; // (pos, colorHex) 用于触发 3D 火花冲击波！
    this.onWodClash = null; // () 死墙左右分海完毕 -> 爆发对撞瞬间触发 CO2/震屏/冲击波！
    this.onWodPhase = null; // (phase, pos) 死墙 4 阶段（parting -> taunt -> charge -> clash）
    this.onCompressPhase = null; // (phase, pos) 压缩 3 阶段（wave_back -> squeezing -> front_impact）
    this.onMassLiftPhase = null; // (phase, pos) 全体起飞 3 阶段（gather -> wave_launch -> climax）
    this.onNagoyaPhase = null; // (phase, round, pos) 名古屋式アイアイアイ 4 阶段切换回调！
    this.wodClashFired = false;
    this.lastWodPhase = '';
    this.lastCompressPhase = '';
    this.lastMassLiftPhase = '';
    this.massSurfTimer = 0;
    this.massMasaiTimer = 0;
    this.massLiftTimer = 0;
    this.massLiftElapsed = 0;
    this.massLiftDuration = 12.0;
    this.massLiftSet = new Set();
    this.massLiftRank = new Map();
    this.npcEjectedCount = 0;
    this.lastNagoyaKey = '';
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

    const texManager = createNpcShirtTexture('#0f172a', '前管', '最前管理', '#facc15', '#facc15');
    const texKabeko = createNpcShirtTexture('#2b0d14', '壁子', '护杆人墙', '#fecaca', '#ef4444');
    const texSecurity = createNpcShirtTexture('#090b12', '安保', 'SECURITY', '#f8fafc', '#94a3b8');
    // 参考 UtaGe!「宴」与 空色轨迹「空」经典大字 T 恤（彻底去掉「猴」字！）
    const texUtageBlack = createNpcShirtTexture('#111827', '宴', 'UtaGe!', '#f8fafc', '#ef4444');
    const texUtageWhite = createNpcShirtTexture('#f8fafc', '宴', 'UtaGe!', '#0f172a', '#ef4444');
    const texSorairoSky = createNpcShirtTexture('#0284c7', '空', '空色轨迹', '#ffffff', '#bae6fd');
    const texSorairoNavy = createNpcShirtTexture('#1e3a8a', '空', '空色轨迹', '#e0f2fe', '#38bdf8');
    const oshiTextures = group.members.map((m) =>
      createNpcShirtTexture(m.color, m.name.slice(0, 3), group.name.slice(0, 5), m.color === '#f8fafc' ? '#0f172a' : '#ffffff', '#ffffff')
    );

    // 1. 最前栏杆邻居 + 金发「前管」最前管理（紧贴栏杆，衣服背印「前管 / 最前管理」，随态度调整凶狠度与人数！）
    const railStep = 0.86;
    const halfStage = Math.min(venue.stageWidth * 0.45, 7.2);
    const managerSlots = new Set([1, 2, 4, 5, 7, 8]); // 最多 6 位前管按态度激活！
    let slotIdx = 0;
    let mgrOrder = 0;
    for (let x = -halfStage; x <= halfStage; x += railStep) {
      if (Math.abs(x) < 0.56) continue;
      const isManager = managerSlots.has(slotIdx);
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
      fan.baseZ = frontBarrierZ + 0.34;
      fan.curX = fan.baseX;
      fan.curZ = fan.baseZ;
      fan.curLiftH = 0;
      fan.managerRank = isManager ? mgrOrder++ : -1;
      fan.root.position.set(fan.baseX, fan.baseY, fan.baseZ);
      this.root.add(fan.root);
      this.heroFans.push(fan);
      if (isManager) this.frontManagers.push(fan);
      slotIdx++;
    }

    // 1.5 「壁子」护杆人墙小弟（站在最前排后面 2~3 排，衣服背印大字「壁子 / 护杆人墙」，死守后方阻拦冲排！）
    const kabekoCoords = [
      [-2.2, 1.08], [-1.1, 1.02], [0.0, 1.05], [1.1, 1.02], [2.2, 1.08],
      [-2.8, 1.82], [-1.5, 1.76], [0.0, 1.80], [1.5, 1.76], [2.8, 1.82],
    ];
    kabekoCoords.forEach(([kx, kzOff], kIdx) => {
      const clampedX = Math.max(-halfStage * 0.92, Math.min(halfStage * 0.92, kx));
      const kabeko = buildHeroFan({
        shirtTex: texKabeko,
        shirtColor: '#2b0d14',
        hairColor: kIdx % 2 === 0 ? '#18181b' : '#451a03',
        penlightColor: '#ef4444',
        hasCap: kIdx % 3 === 0,
        role: 'kabeko',
        faceTex: this.faceTex,
      });
      kabeko.baseX = clampedX;
      kabeko.baseY = 0;
      kabeko.baseZ = frontBarrierZ + kzOff;
      kabeko.curX = kabeko.baseX;
      kabeko.curZ = kabeko.baseZ;
      kabeko.rank = kIdx;
      kabeko.root.position.set(kabeko.baseX, kabeko.baseY, kabeko.baseZ);
      this.root.add(kabeko.root);
      this.heroFans.push(kabeko);
      this.kabekoList.push(kabeko);
    });

    // 2. 内场 42 名活跃精模厄介（后区暴走主力全员身穿「宴 / UtaGe!」或「空 / 空色轨迹」经典大字 T 恤！）
    const pitCenterZ = Math.min(zMax - 2.6, zMin + 5.6);
    const totalInnerHero = 42;
    for (let i = 0; i < totalInnerHero; i++) {
      const mIdx = i % group.members.length;
      const isMonkey = i < 12;
      const isRunner = i >= 12 && i < 30;
      const isUtage = i % 2 === 0;
      const tex = isMonkey
        ? isUtage ? texUtageBlack : texSorairoSky
        : isRunner
        ? isUtage ? texUtageWhite : texSorairoNavy
        : oshiTextures[mIdx];
      const shirtCol = isMonkey
        ? isUtage ? '#111827' : '#0284c7'
        : isRunner
        ? isUtage ? '#f8fafc' : '#1e3a8a'
        : memberColors[mIdx];
      const fan = buildHeroFan({
        shirtTex: tex,
        shirtColor: shirtCol,
        hairColor: isMonkey ? (i % 3 === 0 ? '#eab308' : '#181624') : i % 5 === 0 ? '#4a3222' : '#181624',
        penlightColor: isMonkey ? (isUtage ? '#ef4444' : '#38bdf8') : memberColors[mIdx],
        hasCap: isMonkey ? i % 2 === 0 : i % 4 === 1,
        hasBackpack: !isMonkey && i % 3 === 2,
        hasTowel: isMonkey || i % 2 === 0,
        role: isMonkey ? 'monkey' : isRunner ? 'runner' : 'fan',
        faceTex: this.faceTex,
      });
      const angle = (i / totalInnerHero) * Math.PI * 2;
      const rad = isMonkey ? 3.1 + (i % 3) * 1.15 : 2.2 + (i % 5) * 1.15;
      fan.angle = angle;
      fan.radius = rad;
      fan.sideTeam = i % 2 === 0 ? -1 : 1;
      fan.shirtBrand = isUtage ? '宴' : '空';
      fan.caughtByGuard = null;
      fan.ejectRespawnTimer = 0;
      fan.baseX = isMonkey
        ? ((i - 5.5) / 5.5) * Math.min(4.8, venue.floorWidth * 0.37)
        : Math.max(-venue.floorWidth * 0.44, Math.min(venue.floorWidth * 0.44, Math.cos(angle) * rad));
      fan.baseY = 0;
      fan.baseZ = isMonkey
        ? Math.min(zMax - 1.2, zMin + 4.2 + (i % 3) * 1.55)
        : Math.max(zMin + 2.35, Math.min(zMax - 1.1, pitCenterZ + Math.sin(angle) * rad));
      fan.curX = fan.baseX;
      fan.curZ = fan.baseZ;
      fan.curLiftH = 0;
      fan.root.position.set(fan.baseX, fan.baseY, fan.baseZ);
      this.root.add(fan.root);
      this.heroFans.push(fan);
      if (isMonkey) this.monkeyList.push(fan);
    }

    // 3. 黑色制服大檐帽 SECURITY 安保小队（有限 6 人：2 名驻守舞台与最前栏杆之间缓冲走道 + 4 名驻守左右两侧走道！）
    const pitBufferZ = Math.max(2.35, frontBarrierZ - 0.52);
    const aisleX = venue.floorWidth * 0.455;
    const secPositions = [
      { x: -Math.min(2.6, halfStage * 0.48), z: pitBufferZ, yaw: Math.PI, post: 'front_pit' },
      { x: Math.min(2.6, halfStage * 0.48), z: pitBufferZ, yaw: Math.PI, post: 'front_pit' },
      { x: -aisleX, z: zMin + 1.8, yaw: -Math.PI * 0.48, post: 'aisle_l' },
      { x: aisleX, z: zMin + 1.8, yaw: Math.PI * 0.48, post: 'aisle_r' },
      { x: -aisleX, z: Math.min(zMax - 1.2, zMin + 5.8), yaw: -Math.PI * 0.48, post: 'aisle_l' },
      { x: aisleX, z: Math.min(zMax - 1.2, zMin + 5.8), yaw: Math.PI * 0.48, post: 'aisle_r' },
    ];
    secPositions.forEach((sp, sIdx) => {
      const sec = buildHeroFan({
        shirtTex: texSecurity,
        shirtColor: '#090b12',
        hairColor: '#090b12',
        penlightColor: '#ef4444',
        hasCap: true,
        role: 'security',
        faceTex: this.faceTex,
      });
      sec.baseX = sp.x;
      sec.baseY = 0;
      sec.baseZ = sp.z;
      sec.baseYaw = sp.yaw;
      sec.curX = sec.baseX;
      sec.curZ = sec.baseZ;
      sec.post = sp.post;
      sec.secRank = sIdx;
      sec.npcArrest = null; // 独立抓捕违规 NPC 状态机（人数有限，抓了 A 就管不了 B！）
      sec.root.position.set(sec.baseX, sec.baseY, sec.baseZ);
      sec.root.rotation.y = sp.yaw;
      this.root.add(sec.root);
      this.heroFans.push(sec);
      this.securityGuards.push(sec);
    });

    // 4. 玩家托举 / 冲浪底座队友（4 名队友：托举时左右 2 人扛肩，冲浪时 4 人托举横躺身躯一路前送！）
    for (let k = 0; k < 4; k++) {
      const sup = buildHeroFan({
        shirtTex: k % 2 === 0 ? texUtageWhite : texSorairoNavy,
        shirtColor: k % 2 === 0 ? '#f8fafc' : '#1e3a8a',
        hairColor: k % 2 === 0 ? '#1b1826' : '#33221a',
        penlightColor: '#facc15',
        role: 'supporter',
        faceTex: this.faceTex,
      });
      sup.root.visible = false;
      this.root.add(sup.root);
      this.supporters.push(sup);
    }

    // 5. 自主横躺冲浪 NPC 池（扩充至 6 人！全员身穿「宴 / 空」大字 T，规制场会被黑衣安保追捕，全体冲浪时源源不断管不过来！）
    for (let s = 0; s < 6; s++) {
      const isUtage = s % 2 === 0;
      const surfer = buildHeroFan({
        shirtTex: isUtage ? (s % 4 === 0 ? texUtageBlack : texUtageWhite) : (s % 4 === 1 ? texSorairoSky : texSorairoNavy),
        shirtColor: isUtage ? (s % 4 === 0 ? '#111827' : '#f8fafc') : (s % 4 === 1 ? '#0284c7' : '#1e3a8a'),
        hairColor: s % 3 === 0 ? '#eab308' : '#1e1b29',
        penlightColor: isUtage ? '#ef4444' : '#38bdf8',
        role: 'surfer',
        faceTex: this.faceTex,
      });
      surfer.shadowMesh.visible = false;
      surfer.root.visible = false;
      this.root.add(surfer.root);
      const bases = [];
      for (let bi = 0; bi < 4; bi++) {
        const baseTex =
          bi === 0
            ? texUtageWhite
            : bi === 1
            ? texSorairoNavy
            : bi === 2
            ? texUtageWhite
            : oshiTextures[(s + bi) % group.members.length];
        const baseCol = bi === 0 || bi === 2 ? '#f8fafc' : bi === 1 ? '#1e3a8a' : memberColors[(s + bi) % group.members.length];
        const base = buildHeroFan({
          shirtTex: baseTex,
          shirtColor: baseCol,
          hairColor: bi % 2 === 0 ? '#1b1826' : '#33221a',
          penlightColor: isUtage ? '#ef4444' : '#38bdf8',
          role: 'surfer_base',
          faceTex: this.faceTex,
        });
        base.root.visible = false;
        this.root.add(base.root);
        bases.push(base);
      }
      this.npcSurfers.push({
        fan: surfer,
        bases,
        brand: isUtage ? '宴' : '空',
        active: false,
        state: 'idle',
        stateTimer: 0,
        vx: 0,
        vz: 0,
        rollPhase: s * 1.7,
        walkSide: s % 2 === 0 ? -1 : 1,
        caughtByGuard: null,
        diveTimer: 0,
        x: 0,
        z: zMax - 2,
        speed: 1.9 + (s % 3) * 0.42,
        cooldown: 2.5 + s * 2.8,
      });
    }

    // 5.1 自主多点起飞 / 全体起飞 NPC 的 2 人扛肩底座池（10 组预建，按需绑定给起飞的 heroFans）
    this.npcLiftBasePairs = [];
    for (let p = 0; p < 10; p++) {
      const baseL = buildHeroFan({
        shirtTex: p % 2 === 0 ? texUtageWhite : texSorairoNavy,
        shirtColor: p % 2 === 0 ? '#f8fafc' : '#1e3a8a',
        hairColor: '#181624',
        penlightColor: memberColors[p % group.members.length],
        role: 'lift_base',
        faceTex: this.faceTex,
      });
      const baseR = buildHeroFan({
        shirtTex: p % 2 === 0 ? texSorairoNavy : texUtageWhite,
        shirtColor: p % 2 === 0 ? '#1e3a8a' : '#f8fafc',
        hairColor: '#2d1e17',
        penlightColor: memberColors[(p + 1) % group.members.length],
        role: 'lift_base',
        faceTex: this.faceTex,
      });
      baseL.root.visible = false;
      baseR.root.visible = false;
      this.root.add(baseL.root, baseR.root);
      this.npcLiftBasePairs.push({
        baseL,
        baseR,
        ownerFan: null,
        curX: 0,
        curZ: 0,
        prevX: 0,
        prevZ: 0,
        walkPhase: p * 1.1,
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
        shirtTex: teamSide < 0 ? texUtageWhite : texSorairoNavy,
        shirtColor: teamSide < 0 ? '#f8fafc' : '#1e3a8a',
        hairColor: '#181624',
        penlightColor: memberColors[mIdx],
        role: 'supporter',
        faceTex: this.faceTex,
      });
      const baseR = buildHeroFan({
        shirtTex: teamSide < 0 ? texSorairoNavy : texUtageWhite,
        shirtColor: teamSide < 0 ? '#1e3a8a' : '#f8fafc',
        hairColor: '#2d1e17',
        penlightColor: memberColors[mIdx],
        role: 'supporter',
        faceTex: this.faceTex,
      });
      rider.shadowMesh.visible = false;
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
        curX: 0,
        curZ: pitCenterZ,
        knockX: 0,
        knockZ: 0,
        velX: 0,
        velZ: 0,
        hitStun: 0,
        hitDirX: 0,
        hitDirZ: 1,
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

    const legsGeo = new THREE.CylinderGeometry(0.145, 0.125, 0.78, 8);
    const torsoGeo = new THREE.CapsuleGeometry(0.175, 0.22, 4, 8).scale(1.16, 1.0, 0.72);
    const headGeo = new THREE.SphereGeometry(0.128, 10, 8).scale(0.96, 1.06, 0.98);
    const hairGeo = new THREE.SphereGeometry(0.138, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.60);
    const stickGeo = new THREE.CylinderGeometry(0.025, 0.022, 0.36, 6);
    const armMat = new THREE.MeshStandardMaterial({ color: '#f2ccb7', roughness: 0.65 });

    this.legsInst = new THREE.InstancedMesh(legsGeo, new THREE.MeshStandardMaterial({ color: '#141522', roughness: 0.9 }), count);
    this.torsoInst = new THREE.InstancedMesh(torsoGeo, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.75 }), count);
    this.headInst = new THREE.InstancedMesh(headGeo, new THREE.MeshStandardMaterial({ color: '#f2ccb7', roughness: 0.65 }), count);
    this.hairInst = new THREE.InstancedMesh(hairGeo, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6 }), count);
    this.rightArmInst = new THREE.InstancedMesh(SHARED_CHAR_GEO.instBentArm, armMat, count);
    this.leftArmInst = new THREE.InstancedMesh(SHARED_CHAR_GEO.instBentArm, armMat, count);
    this.armInst = this.rightArmInst;
    this.stickInst = new THREE.InstancedMesh(stickGeo, new THREE.MeshBasicMaterial({ color: '#ffffff' }), count);

    const shirtPalette = ['#1b1d2b', '#1e293b', '#2c3539', '#3b1d2e', '#26293d', '#e2e8f0', ...memberColors];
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

    this.root.add(this.legsInst, this.torsoInst, this.headInst, this.hairInst, this.leftArmInst, this.rightArmInst, this.stickInst);
    this._syncEcoVisibility();
  }

  setSettings({ autoNpcEnabled, autoLiftEnabled, density, unrestricted, securityLevel, managerAttitude, monkeyCraziness }) {
    if (autoNpcEnabled !== undefined) this.autoNpcEnabled = autoNpcEnabled;
    if (autoLiftEnabled !== undefined) this.autoLiftEnabled = autoLiftEnabled;
    if (density !== undefined) this.density = Math.max(0.25, Math.min(1.0, density));
    if (unrestricted !== undefined) this.unrestricted = unrestricted;
    if (securityLevel !== undefined) this.securityLevel = Math.max(0, Math.min(3, Number(securityLevel)));
    if (managerAttitude !== undefined) this.managerAttitude = Math.max(0, Math.min(3, Number(managerAttitude)));
    if (monkeyCraziness !== undefined) this.monkeyCraziness = Math.max(0, Math.min(3, Number(monkeyCraziness)));
    this._syncEcoVisibility();
  }

  _syncEcoVisibility() {
    // 0佛系=0壁子 / 1常规=0壁子 / 2凶狠=5名壁子开始护杆 / 3死守=10名壁子紧贴后排死守最前管理！
    const activeKabeko = [0, 0, 5, 10][this.managerAttitude] ?? 5;
    this.kabekoList.forEach((k, idx) => {
      k.root.visible = idx < activeKabeko;
    });
    // 每场安保人数有限（0放任=0人 / 1温和=2人 / 2严管=4人 / 3铁腕=6人），发动全体起飞/冲浪就会管不过来！
    const activeSec = [0, 2, 4, 6][this.securityLevel] ?? 4;
    this.securityGuards.forEach((s, idx) => {
      s.root.visible = idx < activeSec;
      if (!s.root.visible) s.npcArrest = null;
    });
  }

  // 触发全体冲浪潮（6 名「宴 / 空」T 恤厄介源源不断横躺滚海，直接让有限安保管不过来！）
  triggerMassSurf(duration = 12.0) {
    this.massSurfTimer = Math.max(this.massSurfTimer, duration);
    this.npcSurfers.forEach((s, idx) => {
      if (s.state === 'idle' && !s.caughtByGuard) {
        s.cooldown = idx * 0.55;
      }
    });
    this.onCrowdEventLabel?.('🌊 全场「宴 / 空」大字T 集体冲浪潮爆发！！安保彻底管不过来了！！');
  }

  // 触发全场 BPM 错落起伏马赛指出（全场精模 + 200+ 内场观众海原地高跳指差し！）
  triggerMassMasai(duration = 16.0) {
    if (this.crowdMode !== 'normal') this.setMode('normal', 0);
    this.massMasaiTimer = duration;
    this.onCrowdEventLabel?.('⚡ 全场集体マサイ爆发！！所有人按 BPM 错落起伏高跳指差し！！');
  }

  // 触发全体大起飞（分阶段：底座集结蹲身 → 波浪式错峰陆续升空 1→3→6→10人 → 天际满员大爆发 → 平滑下肩！）
  triggerMassLift(duration = 12.0) {
    this.massLiftDuration = duration;
    this.massLiftTimer = duration;
    this.massLiftElapsed = 0;
    this.lastMassLiftPhase = '';
    this.massLiftSet = new Set();
    this.massLiftRank = new Map();
    // 挑选 10 名「宴/空」精模观众并按从后向前排序，形成震撼的波浪式接连升空！
    const candidates = [];
    for (let i = 0; i < this.heroFans.length; i++) {
      const f = this.heroFans[i];
      if (f.role === 'monkey' || f.role === 'runner') {
        candidates.push({ idx: i, z: f.baseZ });
      }
    }
    candidates.sort((a, b) => b.z - a.z);
    candidates.slice(0, 10).forEach((c, rank) => {
      this.massLiftSet.add(c.idx);
      this.massLiftRank.set(c.idx, rank);
    });
    this.onCrowdEventLabel?.('🙌 全体大起飞蓄力：底座集结蹲身准备踩背升空！！');
  }

  // 触发黑衣制服安保规制抓捕玩家（仅抽调当前空闲安保！若全部安保都被违规冲浪/起飞 NPC 拖住，则管不过来让玩家趁乱逃脱！）
  triggerSecurityArrest(reason, playerPos) {
    if (this.securityImmunityTimer > 0) return false;
    if (!this.venue || this.securityLevel <= 0) return false;
    if (this.securityArrest) return true;
    const activeSec = [0, 2, 4, 6][this.securityLevel] ?? 4;
    const freeGuards = this.securityGuards.slice(0, activeSec).filter((g) => !g.npcArrest);
    if (!freeGuards.length) {
      this.onSecurityEvent?.({ type: 'overwhelmed', reason });
      return false;
    }
    const sorted = [...freeGuards].sort(
      (a, b) => Math.hypot(a.curX - playerPos.x, a.curZ - playerPos.z) - Math.hypot(b.curX - playerPos.x, b.curZ - playerPos.z)
    );
    const guards = sorted.slice(0, Math.min(2, sorted.length));
    this.securityArrest = {
      phase: 'chase',
      timer: 0,
      reason,
      guards,
      escortStartX: playerPos.x,
      escortStartZ: playerPos.z,
      escortX: playerPos.x,
      escortZ: playerPos.z,
    };
    this.onSecurityEvent?.({ type: 'chase', reason });
    return true;
  }

  // 玩家连按挣脱键发力：推进 2.2 秒挣扎 QTE 并震开安保
  pushSecurityResist() {
    if (!this.securityArrest || this.securityArrest.phase !== 'struggle') return false;
    this.securityArrest.qteProgress = Math.min(1.05, (this.securityArrest.qteProgress || 0) + 0.21);
    if (this.securityArrest.qteProgress >= 1.0) {
      this.securityArrest.escapedReady = true;
    }
    this.securityArrest.resistJolt = 0.16;
    return true;
  }

  // 主动触发一次后区「宴 / 空」厄介冲前排与前管/壁子互相肘击！
  triggerMonkeyRaid() {
    if (!this.venue || !this.monkeyList.length || this.monkeyRaid) return false;
    const count = this.monkeyCraziness >= 3 ? 8 : this.monkeyCraziness >= 2 ? 5 : 3;
    const raiders = this.monkeyList.filter((m) => !m.caughtByGuard && m.ejectRespawnTimer <= 0).slice(0, count);
    if (!raiders.length) return false;
    const targetMgr = this.frontManagers[Math.floor(Math.random() * Math.max(1, this.frontManagers.length))];
    const targetX = targetMgr ? targetMgr.baseX : (Math.random() - 0.5) * 3.5;
    this.monkeyRaid = {
      phase: 'charge',
      timer: 0,
      raiders,
      targetX,
      clashSparkTimer: 0,
    };
    this.onCrowdEventLabel?.('🔥 后区「宴 / 空」厄介成群暴走冲向前排！！前管＆壁子紧急拦截互肘！！');
    this.onFrontBrawl?.({
      kind: 'monkey_charge',
      pos: { x: targetX, y: 1.15, z: (this.frontBarrierZ ?? 2) + 1.2 },
    });
    return true;
  }

  setCurrentBpm(bpm) {
    this.currentBpm = Math.max(100, Math.min(220, Number(bpm) || 180));
  }

  // 开圈手动加人/减人（4~36 人动态扩圈，同步拉长开圈计时！）
  addCirclePeople(delta = 2) {
    this.circleMemberCount = Math.max(4, Math.min(36, this.circleMemberCount + delta));
    if (this.crowdMode === 'open_circle' || this.crowdMode === 'circle_cw' || this.crowdMode === 'circle_ccw' || this.crowdMode === 'center_aiaiai') {
      const elapsedNow = Math.max(0, (performance.now() - this.modeStartMs) / 1000);
      this.modeDurationSec = Math.max(this.modeDurationSec, elapsedNow + 24.0);
      this.crowdModeTimer = Math.max(this.crowdModeTimer, 24.0);
    }
    return this.circleMemberCount;
  }

  // 开圈地下艺同步（在开圈期间触发雷蛇/龙矛/村正/禅蛇/UO转圈，圈内成员自动朝向圆心 1:1 跟打！）
  setCircleWotageiMove(moveId, duration = 4.2) {
    this.circleWotageiMove = moveId || null;
    this.circleWotageiTimer = moveId ? duration : 0;
    this.circleWotageiDur = Math.max(0.5, duration);
    this.circleWotageiStartMs = performance.now();
  }

  // 玩家按住 T 开大闪转圈时，引爆全场「宴 / 空」厄介（猴子）与周围观众集体掰亮双大闪，1:1 在胸前握底交替滚转！
  triggerCrowdUoSpin(duration = 7.5) {
    if (this.crowdUoSpinTimer <= 0.05) {
      this.crowdUoSpinStartMs = performance.now();
    }
    this.crowdUoSpinTimer = Math.max(this.crowdUoSpinTimer, duration);
    const activeCount = Math.floor(this.maxCount * this.density);
    for (let k = 0; k < Math.min(150, activeCount); k++) {
      const rIdx = Math.floor(Math.random() * activeCount);
      if (this.instMeta[rIdx] && !this.instMeta[rIdx].onStand) {
        this.instMeta[rIdx].uoTimer = Math.max(this.instMeta[rIdx].uoTimer, duration);
      }
    }
    this.onCrowdEventLabel?.('🔥 全场「宴 / 空」厄介跟随掰亮双大闪 UO！胸前炽橙光轮高速交替滚转中！！');
  }

  // 玩家在ハーコーピット/莫什出拳/回旋踢/重拳砸地时，执行真实人与人碰撞打击判定！
  applyMoshPitStrike(playerPos, moveId, range = 2.25) {
    if (!this.venue || !playerPos) return { hitCount: 0, hitPos: null };
    let hitCount = 0;
    let firstHitPos = null;
    const isHeavy = moveId === 'hc_floorpunch' || moveId === 'hc_spinkick';
    const power = isHeavy ? 7.2 : 5.2;

    // 1. 判定命中场内打拳 NPC（hardcoreNpcs）
    for (const npc of this.hardcoreNpcs) {
      if (!npc.active) continue;
      const dx = npc.curX - playerPos.x;
      const dz = npc.curZ - playerPos.z;
      const d = Math.hypot(dx, dz);
      if (d <= range && d > 0.01) {
        const nx = dx / d;
        const nz = dz / d;
        npc.velX += nx * power;
        npc.velZ += nz * power;
        npc.hitStun = isHeavy ? 0.85 : 0.58;
        npc.hitDirX = nx;
        npc.hitDirZ = nz;
        hitCount++;
        const cPos = { x: (playerPos.x + npc.curX) * 0.5, y: 1.18, z: (playerPos.z + npc.curZ) * 0.5 };
        if (!firstHitPos) firstHitPos = cPos;
        this.onCrowdClashPos?.(cPos, isHeavy ? '#facc15' : '#f43f5e');
      }
    }

    // 2. 判定命中圈边围观/莫什中的 heroFans
    for (const fan of this.heroFans) {
      if (!fan.root.visible || fan.role === 'staff' || fan.role === 'security') continue;
      const dx = fan.curX - playerPos.x;
      const dz = fan.curZ - playerPos.z;
      const d = Math.hypot(dx, dz);
      if (d <= range && d > 0.01) {
        const nx = dx / d;
        const nz = dz / d;
        fan.velX += nx * (power * 0.88);
        fan.velZ += nz * (power * 0.88);
        fan.hitStunTimer = isHeavy ? 0.82 : 0.55;
        fan.hitRecoilDirX = nx;
        fan.hitRecoilDirZ = nz;
        fan.stumbleTimer = Math.max(fan.stumbleTimer, 0.72);
        fan.stumbleDir = nx >= 0 ? 1 : -1;
        hitCount++;
        const cPos = { x: (playerPos.x + fan.curX) * 0.5, y: 1.15, z: (playerPos.z + fan.curZ) * 0.5 };
        if (!firstHitPos) firstHitPos = cPos;
        this.onCrowdClashPos?.(cPos, isHeavy ? '#facc15' : '#fb923c');
      }
    }

    return { hitCount, hitPos: firstHitPos };
  }

  setMode(mode, duration = 9.0) {
    this.crowdMode = mode;
    this.crowdModeTimer = duration;
    this.modeDurationSec = duration;
    this.modeStartMs = performance.now();
    this.moshElapsed = 0;
    this.wodClashFired = false;
    this.lastWodPhase = '';
    this.lastCompressPhase = '';
    this.lastNagoyaKey = '';
    if (mode === 'open_circle') {
      this.circleOpenedSession = true;
      this.lastOpenCirclePhase = '';
    } else if (mode === 'normal') {
      this.circleOpenedSession = false;
      this.circleWotageiMove = null;
      this.circleWotageiTimer = 0;
      this.lastOpenCirclePhase = '';
      this.massMasaiTimer = 0;
    } else if (!['circle_cw', 'circle_ccw', 'wall_of_death', 'center_aiaiai'].includes(mode)) {
      this.circleOpenedSession = false;
      this.lastOpenCirclePhase = '';
    }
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

  // 实体人群碰撞阻挡：正常走位 & 起飞(lift)底座都会被壁子/前管实体拦截！开肘(B)期间由底座/玩家强行劈开！
  resolvePlayerCollision(
    playerPos,
    isElbowBurst = false,
    area = null,
    playerEnteredAtFrontRail = false,
    playerEntryRailX = 0,
    isPlayerLifting = false,
    dt = 0.016
  ) {
    if (!this.venue || !area || !area.isFloor) return { blocked: false, hitCount: 0, liftToppled: false };
    if (this.crowdMode === 'hardcore_pit') return { blocked: false, hitCount: 0, liftToppled: false };

    const onOwnEntryRailSpot = !isPlayerLifting && playerEnteredAtFrontRail && Math.abs(playerPos.x - playerEntryRailX) <= 1.45;
    // 起飞底座有 2 人并排扛肩，碰撞体积略宽，绝不能随意穿透壁子！
    const minDist = isElbowBurst ? 0.44 : isPlayerLifting ? 0.88 : 0.66;
    const minDistSq = minDist * minDist;
    const halfW = this.venue.floorWidth * 0.45;
    const [zMin, zMax] = area.zRange;
    let hitCount = 0;
    let liftBlockedByWall = false;
    let liftToppled = false;

    if (isElbowBurst && isPlayerLifting) {
      this.liftWallBumpCount = 0;
      this.liftWallBumpCd = 0;
      this.liftWallBumpResetTimer = 0;
      this.supporterElbowTimer = Math.max(this.supporterElbowTimer, 0.56);
    }
    if (this.liftWallBumpCd > 0) this.liftWallBumpCd = Math.max(0, this.liftWallBumpCd - dt);
    if (this.liftWallBumpResetTimer > 0) {
      this.liftWallBumpResetTimer = Math.max(0, this.liftWallBumpResetTimer - dt);
      if (this.liftWallBumpResetTimer <= 0) this.liftWallBumpCount = 0;
    }

    const resolveAgainst = (ent, firmShare = 0.74) => {
      const dx = playerPos.x - ent.curX;
      const dz = playerPos.z - ent.curZ;
      const dSq = dx * dx + dz * dz;
      if (dSq >= minDistSq) return false;
      hitCount++;
      const dist = Math.sqrt(dSq);
      const nx = dist > 0.001 ? dx / dist : (Math.random() - 0.5);
      const nz = dist > 0.001 ? dz / dist : 1;
      const pen = minDist - dist;

      // 正常走位：玩家/底座承担阻挡反推（壁子/凶前管极硬 94%！），开肘期间强行劈开！
      const playerShare = isElbowBurst ? 0.12 : firmShare;
      const npcShare = 1 - playerShare;
      playerPos.x += nx * pen * playerShare;
      playerPos.z += nz * pen * playerShare;
      ent.pushX = Math.max(-2.6, Math.min(2.6, ent.pushX - nx * pen * npcShare));
      ent.pushZ = Math.max(-2.6, Math.min(2.6, ent.pushZ - nz * pen * npcShare));
      return true;
    };

    for (let i = 0; i < this.heroFans.length; i++) {
      const fan = this.heroFans[i];
      if (!fan.root.visible || fan.role === 'staff' || fan.role === 'security') continue;
      const isWall = fan.role === 'kabeko';
      const isMgr = fan.role === 'manager' || fan.role === 'frontRail';
      // 起飞期间仅受壁子/前管强力拦截（后排普通人会自动给起飞底座让道，避免卡死在原地）
      if (isPlayerLifting && !isWall && !isMgr) continue;
      const firm = isWall ? (this.managerAttitude >= 3 ? 0.96 : 0.90) : isMgr ? 0.90 : 0.74;
      const collided = resolveAgainst(fan, firm);

      if (collided && (isWall || (isPlayerLifting && isMgr && this.managerAttitude >= 1)) && !isElbowBurst && !onOwnEntryRailSpot) {
        playerPos.z += this.managerAttitude >= 3 ? 0.22 : 0.14;
        fan.brawlTimer = Math.max(fan.brawlTimer, 1.15);
        fan.brawlTargetX = playerPos.x;
        fan.brawlTargetZ = playerPos.z;

        if (isPlayerLifting) {
          liftBlockedByWall = true;
          if (this.liftWallBumpCd <= 0) {
            this.liftWallBumpCount++;
            this.liftWallBumpCd = 0.42;
            this.liftWallBumpResetTimer = 2.6;
            if (this.liftWallBumpCount >= 2) {
              // 不按 B 开肘继续硬顶壁子 → 底座被壁子/前管狠狠肘翻 → 起飞者被迫高空坠落！
              this.liftWallBumpCount = 0;
              this.liftWallBumpResetTimer = 0;
              liftToppled = true;
              this.onCrowdClashPos?.({ x: fan.curX, y: 1.08, z: fan.curZ }, '#ef4444');
              this.onFrontBrawl?.({
                kind: 'lift_base_toppled',
                attitude: this.managerAttitude,
                pos: { x: fan.curX, y: 1.15, z: fan.curZ },
                pushZ: 0.72,
              });
            } else {
              this.onCrowdClashPos?.({ x: fan.curX, y: 1.12, z: fan.curZ }, '#f97316');
              this.onFrontBrawl?.({
                kind: 'lift_base_blocked',
                attitude: this.managerAttitude,
                pos: { x: fan.curX, y: 1.12, z: fan.curZ },
              });
            }
          }
        } else if (isWall && this.managerAttitude >= 2) {
          if (this.playerKabekoBlockCooldown <= 0) {
            this.playerKabekoBlockCooldown = 4.2;
            this.onFrontBrawl?.({
              kind: 'kabeko_block',
              attitude: this.managerAttitude,
              pos: { x: fan.curX, y: 1.15, z: fan.curZ },
            });
          }
        }
      }
    }

    if (!isPlayerLifting) {
      this.liftWallBumpCount = 0;
      const activeCount = Math.floor(this.maxCount * this.density);
      for (let i = 0; i < activeCount; i++) {
        const m = this.instMeta[i];
        if (!m || m.onStand) continue;
        resolveAgainst(m, 0.72);
      }
    }

    playerPos.x = Math.max(-halfW, Math.min(halfW, playerPos.x));
    playerPos.z = Math.max(zMin, Math.min(zMax, playerPos.z));
    return { blocked: hitCount > 0, liftBlockedByWall, liftToppled, hitCount };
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
      if (!fan.root.visible || fan.role === 'staff' || fan.role === 'security') continue;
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

  update({
    dt,
    elapsed,
    beatPhase,
    energy,
    isOchisabi,
    sectionId,
    playerPos,
    playerSpecialPose,
    mode,
    playerGrippingRail = false,
    playerEnteredAtFrontRail = false,
    playerEntryRailX = 0,
  }) {
    if (!this.venue || !this.legsInst) return { isEscorting: false };

    this.massMasaiTimer = Math.max(0, this.massMasaiTimer - dt);
    const isChorus = sectionId === 'chorus1' || sectionId === 'final' || sectionId === 'outro';
    const isWildFloor = (this.unrestricted || this.monkeyCraziness >= 2) && mode === 'live';
    const bpmNow = Math.max(120, Math.min(220, this.currentBpm || 180));
    const masaiHz = (bpmNow / 60) * 0.5;
    const isMassMasai = this.massMasaiTimer > 0 && mode === 'live';
    const floorArea = this.venue.areas[0];
    const [zMin, zMax] = floorArea.zRange;
    const pitCenterZ = Math.min(zMax - 2.6, zMin + 5.6);
    const barrierZ = this.frontBarrierZ ?? (zMin - 0.42);

    if (this.playerRailBrawlCooldown > 0) this.playerRailBrawlCooldown = Math.max(0, this.playerRailBrawlCooldown - dt);
    if (this.playerKabekoBlockCooldown > 0) this.playerKabekoBlockCooldown = Math.max(0, this.playerKabekoBlockCooldown - dt);
    if (this.massSurfTimer > 0) this.massSurfTimer = Math.max(0, this.massSurfTimer - dt);
    if (this.crowdUoSpinTimer > 0) this.crowdUoSpinTimer = Math.max(0, this.crowdUoSpinTimer - dt);
    if (this.supporterElbowTimer > 0) this.supporterElbowTimer = Math.max(0, this.supporterElbowTimer - dt);
    if (this.wodPlayerClashCd > 0) this.wodPlayerClashCd = Math.max(0, this.wodPlayerClashCd - dt);
    if (this.npcLiftFallCd > 0) this.npcLiftFallCd = Math.max(0, this.npcLiftFallCd - dt);
    if (this.securityImmunityTimer > 0) this.securityImmunityTimer = Math.max(0, this.securityImmunityTimer - dt);
    if (this.massLiftTimer > 0) {
      this.massLiftTimer = Math.max(0, this.massLiftTimer - dt);
      this.massLiftElapsed += dt;
    } else {
      this.massLiftElapsed = 0;
      this.lastMassLiftPhase = '';
    }

    if (this.crowdMode !== 'normal' && this.modeDurationSec > 0) {
      // 使用真实墙钟时间驱动分阶段节奏（开圈3段 / 名古屋16拍 / 死墙4段 / 压缩3段），即使低帧率手机也 100% 精准踩拍不卡顿！
      this.moshElapsed = Math.max(0, (performance.now() - this.modeStartMs) / 1000);
      this.crowdModeTimer = Math.max(0, this.modeDurationSec - this.moshElapsed);
      if (this.crowdModeTimer <= 0) {
        if (this.circleOpenedSession && this.crowdMode !== 'open_circle' && ['circle_cw', 'circle_ccw', 'center_aiaiai', 'wall_of_death'].includes(this.crowdMode)) {
          // 圈内整活（如名古屋2小节 / 死墙 / 跑圈）圆满结束 -> 自动丝滑退回「已开圈」静圈待机，方便继续自由切换下一个整活！
          this.crowdMode = 'open_circle';
          this.modeDurationSec = 9999;
          this.crowdModeTimer = 9999;
          this.modeStartMs = performance.now() - 2800;
          this.moshElapsed = 2.8;
          this.lastOpenCirclePhase = 'ready';
          this.lastNagoyaKey = '';
          this.lastWodPhase = '';
          this.onCircleSessionRestore?.();
        } else {
          this.crowdMode = 'normal';
          this.circleOpenedSession = false;
          this.modeDurationSec = 0;
          this.hardcoreNpcs.forEach((n) => {
            n.active = false;
            n.fan.root.visible = false;
          });
        }
      }
    }
    if (this.resLookTimer > 0) this.resLookTimer -= dt;
    if (this.contagion) {
      this.contagion.age += dt;
      if (this.contagion.age >= this.contagion.duration) this.contagion = null;
    }

    // ==================== 0.1 黑衣制服大檐帽 SECURITY 抓捕与规制出场逻辑！ ====================
    let securityOut = {
      isEscorting: false,
      isStruggling: false,
      escortPos: null,
      qte: null,
    };
    if (this.securityArrest) {
      const arr = this.securityArrest;
      arr.timer += dt;
      const chaseSpeed = [5.2, 6.2, 7.8, 9.8][this.securityLevel] ?? 7.5;
      if (arr.phase === 'chase') {
        let minDist = 999;
        arr.guards.forEach((g, gi) => {
          const tx = playerPos.x + (gi === 0 ? -0.58 : 0.58);
          const tz = playerPos.z + 0.15;
          const dx = tx - g.curX;
          const dz = tz - g.curZ;
          const d = Math.hypot(dx, dz);
          minDist = Math.min(minDist, d);
          if (d > 0.08) {
            const step = Math.min(d, chaseSpeed * dt);
            g.curX += (dx / d) * step;
            g.curZ += (dz / d) * step;
          }
          g.root.position.set(g.curX, Math.abs(Math.sin(elapsed * 18 + gi)) * 0.14, g.curZ);
          g.root.rotation.y = Math.atan2(playerPos.x - g.curX, playerPos.z - g.curZ) + Math.PI;
          const runS = Math.sin(elapsed * 18 + gi);
          g.torsoPivot.rotation.set(-0.28, 0, 0);
          g.leftArm.shoulder.rotation.set(1.65 + runS * 0.65, 0, -0.2);
          g.leftArm.elbow.rotation.set(0.85, 0, 0);
          g.rightArm.shoulder.rotation.set(1.65 - runS * 0.65, 0, 0.2);
          g.rightArm.elbow.rotation.set(0.85, 0, 0);
          g.leftLeg.hip.rotation.set(runS * 0.72, 0, 0);
          g.leftLeg.knee.rotation.set(-Math.max(0, runS) * 0.9, 0, 0);
          g.rightLeg.hip.rotation.set(-runS * 0.72, 0, 0);
          g.rightLeg.knee.rotation.set(-Math.max(0, -runS) * 0.9, 0, 0);
        });
        if (minDist < 0.78 || arr.timer >= 1.15) {
          arr.phase = 'struggle';
          arr.timer = 0;
          arr.qteDuration = 2.2;
          arr.qteProgress = 0.14;
          arr.resistJolt = 0;
          arr.grabX = playerPos.x;
          arr.grabZ = playerPos.z;
          this.onSecurityEvent?.({
            type: 'struggle_start',
            reason: arr.reason,
            duration: arr.qteDuration,
            progress: arr.qteProgress,
          });
        }
      } else if (arr.phase === 'struggle') {
        if (!arr.escapedReady && arr.qteProgress < 1.0) {
          arr.qteProgress = Math.max(0.04, arr.qteProgress - dt * 0.08);
        }
        if (arr.resistJolt > 0) arr.resistJolt = Math.max(0, arr.resistJolt - dt);
        const remaining = Math.max(0, arr.qteDuration - arr.timer);
        const jolt = arr.resistJolt > 0 ? Math.sin((arr.resistJolt / 0.16) * Math.PI) * 0.18 : 0;
        const shakeX = Math.sin(elapsed * 26) * (0.04 + arr.qteProgress * 0.07);
        securityOut = {
          isEscorting: false,
          isStruggling: true,
          escortPos: { x: arr.grabX + shakeX, z: arr.grabZ },
          qte: {
            active: true,
            progress: arr.qteProgress,
            remaining,
            duration: arr.qteDuration,
            reason: arr.reason,
          },
        };

        // 两名黑衣安保一左一右死死锁住玩家双臂，连按挣脱时被顶得明显晃动
        arr.guards.forEach((g, gi) => {
          const sideSign = gi === 0 ? -1 : 1;
          g.curX = arr.grabX + sideSign * (0.48 + jolt);
          g.curZ = arr.grabZ + 0.08;
          const strain = Math.sin(elapsed * 26 + gi) * (0.04 + arr.qteProgress * 0.05);
          g.root.position.set(g.curX, Math.abs(strain) * 0.5, g.curZ);
          g.root.rotation.y = sideSign > 0 ? Math.PI * 0.42 : -Math.PI * 0.42;
          g.torsoPivot.rotation.set(-0.16, sideSign * 0.28, sideSign * -0.06);
          g.leftArm.shoulder.rotation.set(1.35 + jolt * 0.8, 0, -0.28);
          g.leftArm.elbow.rotation.set(1.55, 0, 0);
          g.rightArm.shoulder.rotation.set(1.35 + jolt * 0.8, 0, 0.28);
          g.rightArm.elbow.rotation.set(1.55, 0, 0);
          g.leftLeg.hip.rotation.set(0.42, 0, -0.18);
          g.leftLeg.knee.rotation.set(-0.72, 0, 0);
          g.rightLeg.hip.rotation.set(0.42, 0, 0.18);
          g.rightLeg.knee.rotation.set(-0.72, 0, 0);
        });

        if (arr.escapedReady || arr.qteProgress >= 1.0) {
          // 分支 B：挣脱成功！两名安保被猛力推翻踉跄，玩家获得 11.5 秒免疫冲刺舞台大跳水
          arr.guards.forEach((g, gi) => {
            const s = gi === 0 ? -1 : 1;
            g.stumbleTimer = 1.45;
            g.hitStunTimer = 0.78;
            g.stumbleDir = s;
            g.velX = s * 5.2;
            g.velZ = 2.6;
          });
          this.securityImmunityTimer = 11.5;
          const escapeReason = arr.reason;
          const escPos = { x: arr.grabX, z: arr.grabZ };
          this.securityArrest = null;
          securityOut = { isEscorting: false, isStruggling: false, escortPos: null, qte: null };
          this.onSecurityEvent?.({ type: 'escaped', reason: escapeReason, pos: escPos });
        } else if (arr.timer >= arr.qteDuration) {
          // 分支 A：挣脱超时失败，切入走道押送
          arr.phase = 'escort';
          arr.timer = 0;
          arr.escortStartX = arr.grabX;
          arr.escortStartZ = arr.grabZ;
          const aisleSign = arr.grabX >= 0 ? 1 : -1;
          arr.escortAisleX = aisleSign * (this.venue.floorWidth * 0.425);
          arr.escortLastX = arr.escortStartX;
          arr.escortLastZ = arr.escortStartZ;
          arr.escortYaw = Math.PI;
          this.onSecurityEvent?.({ type: 'grab', reason: arr.reason });
        }
      } else if (arr.phase === 'escort') {
        const escortDur = 2.75;
        const p = Math.min(1, arr.timer / escortDur);
        const targetExitZ = zMax - 0.65;
        const aisleZ = Math.max(zMin + 0.35, arr.escortStartZ - 0.8);
        let curPX;
        let curPZ;
        if (p < 0.35) {
          // 前 35%：先横拖入最近一侧走道并略退 0.8m
          const t1 = p / 0.35;
          const e1 = t1 * t1 * (3 - 2 * t1);
          curPX = arr.escortStartX + (arr.escortAisleX - arr.escortStartX) * e1;
          curPZ = arr.escortStartZ + (aisleZ - arr.escortStartZ) * e1;
        } else {
          // 后 65%：沿走道大步架向后区出口
          const t2 = (p - 0.35) / 0.65;
          curPX = arr.escortAisleX;
          curPZ = aisleZ + (targetExitZ - aisleZ) * t2;
        }
        const moveX = curPX - (arr.escortLastX ?? curPX);
        const moveZ = curPZ - (arr.escortLastZ ?? curPZ);
        if (Math.abs(moveX) + Math.abs(moveZ) > 0.0005) {
          arr.escortYaw = Math.atan2(moveX, moveZ) + Math.PI;
        }
        const escortYaw = arr.escortYaw ?? Math.PI;
        arr.escortLastX = curPX;
        arr.escortLastZ = curPZ;
        securityOut = {
          isEscorting: true,
          isStruggling: false,
          escortPos: { x: curPX, z: curPZ },
          qte: null,
        };

        arr.guards.forEach((g, gi) => {
          const sideSign = gi === 0 ? -1 : 1;
          g.curX = curPX + sideSign * 0.56;
          g.curZ = curPZ + 0.08;
          const march = Math.sin(elapsed * 14 + gi * Math.PI);
          g.root.position.set(g.curX, Math.abs(march) * 0.08, g.curZ);
          g.root.rotation.y = escortYaw;
          g.torsoPivot.rotation.set(-0.14, 0, 0);
          // 内侧手臂死死扣住玩家胳膊！
          g.leftArm.shoulder.rotation.set(sideSign > 0 ? 1.25 : 0.7, 0, sideSign > 0 ? -0.45 : -0.1);
          g.leftArm.elbow.rotation.set(0.7, 0, 0);
          g.rightArm.shoulder.rotation.set(sideSign < 0 ? 1.25 : 0.7, 0, sideSign < 0 ? 0.45 : 0.1);
          g.rightArm.elbow.rotation.set(0.7, 0, 0);
          g.leftLeg.hip.rotation.set(march * 0.55, 0, 0);
          g.leftLeg.knee.rotation.set(-Math.max(0, march) * 0.6, 0, 0);
          g.rightLeg.hip.rotation.set(-march * 0.55, 0, 0);
          g.rightLeg.knee.rotation.set(-Math.max(0, -march) * 0.6, 0, 0);
        });

        if (p >= 1) {
          const finishedReason = arr.reason;
          this.securityArrest = null;
          this.onSecurityEvent?.({ type: 'ejected', reason: finishedReason });
        }
      }
    }

    // ==================== 0.2 前管护杆逻辑（4档清晰区分 + 入场就在杆位上免受肘击！） ====================
    // - 0 佛系：无壁子，前管绝不肘你、无任何敌对反应
    // - 1 常规：无壁子；如果你跑到其他前管的杆上，前管会肘击你并骂「别碰我的杆！」
    // - 2 凶狠：开始有 5 名壁子护杆；挤到其他前管杆上会触发前管＆旁边壁子开肘！
    // - 3 死守：10 名壁子牢牢在后面紧贴一排守护所有最前管理，严防任何越界抢杆！
    // - 若玩家入场就在杆位上且待在自己入场杆位范围内 (|x - entryRailX| <= 1.45)，前管和壁子不会来肘你！
    const onOwnEntryRailSpot = playerEnteredAtFrontRail && Math.abs(playerPos.x - playerEntryRailX) <= 1.45;
    const playerTouchingFront = mode === 'live' && playerPos.z <= zMin + 0.92 && (!playerSpecialPose?.type);
    if (
      playerTouchingFront &&
      !onOwnEntryRailSpot &&
      this.managerAttitude >= 1 &&
      this.playerRailBrawlCooldown <= 0 &&
      !this.securityArrest
    ) {
      let nearestMgr = null;
      let nearestDist = 999;
      this.frontManagers.forEach((mgr) => {
        const d = Math.hypot(mgr.curX - playerPos.x, mgr.curZ - playerPos.z);
        if (d < nearestDist) {
          nearestDist = d;
          nearestMgr = mgr;
        }
      });
      const triggerRadius = this.managerAttitude >= 3 ? 2.35 : this.managerAttitude === 2 ? 1.75 : 1.38;
      if (nearestMgr && nearestDist < triggerRadius) {
        this.playerRailBrawlCooldown = this.managerAttitude >= 3 ? 4.8 : this.managerAttitude === 2 ? 6.5 : 7.5;
        nearestMgr.brawlTimer = 2.0;
        nearestMgr.brawlTargetX = playerPos.x;
        nearestMgr.brawlTargetZ = playerPos.z;
        // 仅 凶狠(2) / 死守(3) 才有壁子联动围上来开肘！常规(1)没有壁子！
        const activeKabeko = [0, 0, 5, 10][this.managerAttitude] ?? 5;
        if (activeKabeko > 0) {
          this.kabekoList.slice(0, activeKabeko).forEach((kb) => {
            if (Math.hypot(kb.curX - playerPos.x, kb.curZ - playerPos.z) < 2.6) {
              kb.brawlTimer = 1.9;
              kb.brawlTargetX = playerPos.x;
              kb.brawlTargetZ = playerPos.z;
            }
          });
        }
        const pushDirX = playerPos.x >= nearestMgr.curX ? 1 : -1;
        this.onFrontBrawl?.({
          kind: 'manager_rail',
          attitude: this.managerAttitude,
          pos: { x: (playerPos.x + nearestMgr.curX) * 0.5, y: 1.18, z: playerPos.z },
          pushX: pushDirX * (this.managerAttitude >= 3 ? 0.55 : this.managerAttitude === 2 ? 0.4 : 0.32),
          pushZ: this.managerAttitude >= 3 ? 0.62 : this.managerAttitude === 2 ? 0.42 : 0.32,
        });
      }
    }

    // ==================== 0.3 后区猴子冲前排互肘状态机（克制触发：不无脑频繁乱冲，只在压缩/冲浪/起飞往前冲时自然触发前排互肘！） ====================
    if (mode === 'live' && this.autoNpcEnabled) {
      if (this.monkeyRaid) {
        const raid = this.monkeyRaid;
        raid.timer += dt;
        if (raid.phase === 'charge' && raid.timer >= 1.35) {
          raid.phase = 'clash';
          raid.timer = 0;
          this.onCrowdEventLabel?.('💥 前管＆壁子 vs 后区「宴 / 空」厄介 在最前爆发肘击冲突！！');
          this.onFrontBrawl?.({
            kind: 'monkey_clash',
            pos: { x: raid.targetX, y: 1.15, z: barrierZ + 0.9 },
          });
        } else if (raid.phase === 'clash') {
          raid.clashSparkTimer -= dt;
          if (raid.clashSparkTimer <= 0) {
            raid.clashSparkTimer = 0.48;
            this.onCrowdClashPos?.(
              { x: raid.targetX + (Math.random() - 0.5) * 2.0, y: 1.12, z: barrierZ + 0.95 + Math.random() * 0.5 },
              '#f97316'
            );
          }
          if (raid.timer >= 3.2) {
            raid.phase = 'retreat';
            raid.timer = 0;
          }
        } else if (raid.phase === 'retreat' && raid.timer >= 1.3) {
          this.monkeyRaid = null;
          // 哪怕地狱厄介也不频繁盲冲，冷却保持 22~32 秒，主要靠压缩/冲浪/起飞自然触发前排冲突！
          this.monkeyRaidCooldown = this.monkeyCraziness >= 3 ? 22.0 + Math.random() * 10.0 : 32.0 + Math.random() * 12.0;
        }
      } else if ((this.crowdMode === 'normal' || this.crowdMode === 'compress') && this.monkeyCraziness >= 2 && this.managerAttitude >= 2) {
        // 当玩家主动触发压缩推到前排、或冲浪/起飞潮冲到最前时自然触发一次前排互肘冲突！
        const compressHittingFront = this.crowdMode === 'compress' && this.moshElapsed > 2.6;
        const surfHittingFront = this.npcSurfers.some((s) => s.active && !s.caughtByGuard && s.z < zMin + 2.2);
        this.monkeyRaidCooldown -= dt;
        if ((compressHittingFront || surfHittingFront) && this.monkeyRaidCooldown <= 12.0) {
          this.triggerMonkeyRaid();
        }
      }
    }

    // ==================== 1. 客制化后区猴子疯狂度驱动的高频自发热闹事件！ ====================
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
          const craziness = this.monkeyCraziness;
          if (isOchisabi) {
            pool = [
              { type: 'kecha_wave', label: '周囲：落ちサビ全力ケチャ＆UO焚き！！' },
              { type: 'multi_lift', label: '周囲：落ちサビ多点リフト発生！！' },
            ];
          } else if (craziness >= 2 || (this.unrestricted && craziness >= 1)) {
            pool = [
              { type: 'wild_masai', label: '周囲：后区猴子暴走マサイ乱舞！！' },
              { type: 'wild_masai', label: '周囲：全场齐跳マサイ指差し！！' },
              { type: 'twostep', label: '周囲：フロア一斉ツーステ！！' },
              { type: 'oshijump', label: '周囲：息ぴったり推しジャン' },
              { type: 'furicopy_wave', label: '周囲：全体振りコピ同調中' },
              { type: 'kecha_wave', label: '周囲：フロア一斉ケチャ！！' },
            ];
            if (this.autoLiftEnabled) {
              pool.push({ type: 'multi_lift', label: '周囲：后区多点同时起飞リフト！！🙌' });
            }
            if (craziness >= 2) {
              pool.push({ type: 'wild_masai', label: '周囲：高疯狂度暴走マサイ乱舞！！' });
            }
            if (craziness >= 3) {
              pool.push({ type: 'wild_masai', label: '周囲：地狱厄介疯狂マサイ连跳！！' });
              if (this.autoLiftEnabled) {
                pool.push({ type: 'multi_lift', label: '周囲：多点リフト连发！！🙌' });
              }
            }
          } else if (craziness === 1) {
            pool = [
              { type: 'oshijump', label: '周囲：息ぴったり推しジャン' },
              { type: 'twostep', label: '周囲：轻快ツーステ应援中' },
              { type: 'furicopy_wave', label: '周囲：全体振りコピ同調中' },
            ];
          } else {
            pool = [
              { type: 'furicopy_wave', label: '周囲：乖巧平和地偶打Call中' },
            ];
          }

          const pick = pool[Math.floor(Math.random() * pool.length)];
          const liftCount = [1, 2, 4, 6][craziness] ?? 3;
          const liftSet = new Set();
          for (let li = 0; li < liftCount; li++) {
            liftSet.add(12 + ((li * 5 + Math.floor(Math.random() * 4)) % 28));
          }
          this.autoEvent = {
            ...pick,
            timer: craziness >= 3 ? 7.6 : craziness >= 2 ? 6.8 : 5.2,
            total: craziness >= 3 ? 7.6 : craziness >= 2 ? 6.8 : 5.2,
            elapsed: 0,
            liftSet,
          };
          // 猴子疯狂度越高，事件冷却越短（3级地狱厄介仅 1.6~3.0s 几乎不停歇！）
          const cdBase = [14.0, 7.5, 3.2, 1.6][craziness] ?? 4.0;
          this.autoCooldown = cdBase + Math.random() * (craziness >= 3 ? 1.4 : 2.6);
          this.onCrowdEventLabel?.(pick.label);

          if (craziness >= 2 || isOchisabi) {
            const uoCnt = craziness >= 3 ? 32 : 18;
            for (let k = 0; k < uoCnt; k++) {
              const rIdx = Math.floor(Math.random() * this.instMeta.length);
              if (!this.instMeta[rIdx].onStand) this.instMeta[rIdx].uoTimer = 4.5 + Math.random() * 3.5;
            }
          }
        }
      }
    }

    if (this.autoEvent) {
      this.autoEvent.elapsed = (this.autoEvent.elapsed || 0) + dt;
    }
    const activeEventType = this.crowdMode !== 'normal' ? this.crowdMode : this.autoEvent?.type || 'normal';

    // ==================== 1.5 分阶段渐进蓄力 → 激烈爆发状态机（死墙 / 压缩 / 全体起飞 / 名古屋式アイアイアイ） ====================
    // A) 死墙 Wall of Death 4 阶段：
    // ① parting (0~2.4s): 人海从中央缓缓向左右两侧散开清场（零瞬移！）
    // ② taunt (2.4~4.5s): 左右列阵对峙煽动，跳跃张力不断拉满！
    // ③ charge -> clash (4.5~8.2s): 4.5s 吹号全速冲锋 → 5.15s 中心暴烈对撞爆发（CO2+冲击波+震屏！）
    // ④ aftermath (8.2~12.5s): 全场狂跳指差し余波并自然回流！
    let wodPhase = null;
    if (this.crowdMode === 'wall_of_death') {
      if (this.moshElapsed < 2.4) wodPhase = 'parting';
      else if (this.moshElapsed < 4.5) wodPhase = 'taunt';
      else if (this.moshElapsed < 5.15) wodPhase = 'charge';
      else if (this.moshElapsed < 8.4) wodPhase = 'clash';
      else wodPhase = 'jump';

      if (wodPhase !== this.lastWodPhase) {
        this.lastWodPhase = wodPhase;
        this.onWodPhase?.(wodPhase, { x: 0, y: 0.14, z: pitCenterZ });
      }
      if (wodPhase === 'clash' && !this.wodClashFired) {
        this.wodClashFired = true;
        this.onWodClash?.({ x: 0, y: 0.14, z: pitCenterZ });
      }
      // 死墙中心对撞持续期间：沿中线持续迸发多点人与人碰撞火花 + 若玩家站在战区中心触发真实肉搏顶撞反弹！
      if (wodPhase === 'clash') {
        this.wodSparkTimer -= dt;
        if (this.wodSparkTimer <= 0) {
          this.wodSparkTimer = 0.26;
          this.onCrowdClashPos?.(
            { x: (Math.random() - 0.5) * 1.4, y: 1.05 + Math.random() * 0.35, z: pitCenterZ + (Math.random() - 0.5) * 3.8 },
            Math.random() < 0.5 ? '#ef4444' : '#facc15'
          );
        }
        if (this.wodPlayerClashCd <= 0 && Math.abs(playerPos.x) < 2.25 && Math.abs(playerPos.z - pitCenterZ) < 4.2) {
          this.wodPlayerClashCd = 1.65;
          const pushDirX = playerPos.x >= 0 ? 1 : -1;
          this.onMoshBodyCheck?.({
            kind: 'wod_clash',
            pushX: pushDirX * (0.45 + Math.random() * 0.35),
            pushZ: (Math.random() - 0.5) * 0.45,
            pos: { x: playerPos.x, y: 1.15, z: playerPos.z },
          });
        }
      }
    } else {
      this.lastWodPhase = '';
    }

    // B) 压缩 Compress 3 阶段（从后排向前排波浪式滚动挤压 → 最后猛撞冲击最前大爆发！）：
    let compressPhase = null;
    let compressElapsed = 0;
    const isCompressActive = activeEventType === 'compress';
    if (isCompressActive) {
      compressElapsed = this.crowdMode === 'compress' ? this.moshElapsed : (this.autoEvent?.elapsed || 0);
      if (compressElapsed < 2.3) compressPhase = 'wave_back';
      else if (compressElapsed < 4.1) compressPhase = 'squeezing';
      else compressPhase = 'front_impact';

      if (this.crowdMode === 'compress' && compressPhase !== this.lastCompressPhase) {
        this.lastCompressPhase = compressPhase;
        this.onCompressPhase?.(compressPhase, { x: 0, y: 0.25, z: barrierZ + 0.65 });
      }
    } else {
      this.lastCompressPhase = '';
    }

    // C) 全体起飞 Mass Lift 3 阶段（底座集结蹲身 → 错峰波浪式接连升空 → 天际满员大爆发 → 平滑降落！）：
    let massLiftPhase = null;
    if (this.massLiftTimer > 0) {
      const t = this.massLiftElapsed;
      if (t < 1.35) massLiftPhase = 'gather';
      else if (t < 4.2) massLiftPhase = 'wave_launch';
      else if (t < this.massLiftDuration - 1.8) massLiftPhase = 'climax';
      else massLiftPhase = 'descend';

      if (massLiftPhase !== this.lastMassLiftPhase) {
        this.lastMassLiftPhase = massLiftPhase;
        this.onMassLiftPhase?.(massLiftPhase, { x: 0, y: 1.55, z: pitCenterZ });
        if (massLiftPhase === 'climax') {
          // 天际满员大爆发瞬间：引爆大片 UO 大闪橙光！
          for (let k = 0; k < 42; k++) {
            const rIdx = Math.floor(Math.random() * this.instMeta.length);
            if (!this.instMeta[rIdx].onStand) this.instMeta[rIdx].uoTimer = 4.8 + Math.random() * 2.5;
          }
        }
      }
    }

    // 0) 🌀 开圈清场 3 阶段过程动画（把人拉开，场内逐渐形成大圆圈，与跑圈彻底解耦！）：
    // ① parting (0.0~1.4s): 中心人群波浪式向外退散，圈内地板逐渐清空！
    // ② forming (1.4~2.6s): 同担顺着圆周落位，全员面朝圆心鼓掌集结！
    // ③ ready (2.6s+): 大圈成型！自由在圈内切换 地下艺 / 顺逆跑圈 / 死墙 / 名古屋2小节！
    const circleRadius = Math.max(2.35, Math.min(this.venue.floorWidth * 0.42, 2.05 + this.circleMemberCount * 0.088));
    let openCirclePhase = null;
    if (this.crowdMode === 'open_circle') {
      if (this.moshElapsed < 1.4) openCirclePhase = 'parting';
      else if (this.moshElapsed < 2.6) openCirclePhase = 'forming';
      else openCirclePhase = 'ready';

      if (openCirclePhase !== this.lastOpenCirclePhase) {
        this.lastOpenCirclePhase = openCirclePhase;
        this.onOpenCirclePhase?.(openCirclePhase, { x: 0, y: 0.14, z: pitCenterZ });
      }
    } else {
      this.lastOpenCirclePhase = '';
    }

    // 名古屋式アイアイアイ（严格按当前曲目 BPM 精准覆盖 2 个小节 = 2 × 8 拍 = 16 拍完整蹲起互动！）：
    // 【第 1 小节 · 1~8 拍】
    // ① open_crouch (拍 0~2): 压手示意周围全员迅速深蹲（しゃがみ）！
    // ② center_point_1 (拍 2~5): 圆心站立，双手笔直指天领喊「アイ！アイ！アイ！」
    // ③ ring_rise_1 (拍 5~8): 外圈全体猛然弹射起身，双手指天跟喊「アイ！アイ！アイ！」
    // 【第 2 小节 · 9~16 拍】
    // ④ encore_rush (拍 8~11): 外圈全员冲向圆心团团围住，举拳齐喊「アンコール！アンコール！」
    // ⑤ push_and_center_2 (拍 11~13.5): 圆心猛推散开重开大圈（外圈再蹲），中心二次双手指天「アイ！アイ！」
    // ⑥ ring_rise_2 (拍 13.5~16): 外圈二次弹射起身指天大合喊「アイ！アイ！アイ！」圆满收尾两个小节！
    let nagoyaPhase = null;
    let nagoyaRound = 0;
    let nagoyaBeat = 0;
    let nagoyaCx = 0;
    let nagoyaCz = pitCenterZ;
    let nagoyaLeaderIdx = -1;
    let nagoyaStageT = 0;
    if (this.crowdMode === 'center_aiaiai') {
      const bpm = Math.max(120, Math.min(220, this.currentBpm || 180));
      const beatDur = 60 / bpm;
      const cycDur = 16 * beatDur; // 严格等于 2 个 8 拍小节（16 拍）！
      const cycT = Math.min(cycDur - 0.001, this.moshElapsed % cycDur);
      const beatPos = cycT / beatDur; // 0.0 ~ 15.999
      nagoyaBeat = Math.min(16, Math.floor(beatPos) + 1);
      nagoyaRound = Math.floor(this.moshElapsed / cycDur);
      nagoyaCx = 0;
      nagoyaCz = pitCenterZ;
      if (beatPos < 2.0) {
        nagoyaPhase = 'open_crouch';
        nagoyaStageT = beatPos / 2.0;
      } else if (beatPos < 5.0) {
        nagoyaPhase = 'center_point_1';
        nagoyaStageT = (beatPos - 2.0) / 3.0;
      } else if (beatPos < 8.0) {
        nagoyaPhase = 'ring_rise_1';
        nagoyaStageT = (beatPos - 5.0) / 3.0;
      } else if (beatPos < 11.0) {
        nagoyaPhase = 'encore_rush';
        nagoyaStageT = (beatPos - 8.0) / 3.0;
      } else if (beatPos < 13.5) {
        nagoyaPhase = 'push_and_center_2';
        nagoyaStageT = (beatPos - 11.0) / 2.5;
      } else {
        nagoyaPhase = 'ring_rise_2';
        nagoyaStageT = (beatPos - 13.5) / 2.5;
      }

      // 每轮挑一名「宴/空」精模领舞站在圆心（如果玩家本人就在圆心附近，则让领舞退到外圈由玩家 C 位领舞！）
      const playerAtCenter = Math.hypot(playerPos.x - nagoyaCx, playerPos.z - nagoyaCz) < 1.85;
      if (!playerAtCenter) {
        const leaderPool = this.heroFans.findIndex((f, idx) => (f.role === 'monkey' || f.role === 'runner') && idx >= (nagoyaRound * 3) % 16);
        nagoyaLeaderIdx = leaderPool >= 0 ? leaderPool : 14;
      }

      const key = `${nagoyaRound}:${nagoyaPhase}`;
      if (key !== this.lastNagoyaKey) {
        this.lastNagoyaKey = key;
        this.onNagoyaPhase?.(nagoyaPhase, nagoyaRound, { x: nagoyaCx, y: 0.14, z: nagoyaCz });
      }
    } else {
      this.lastNagoyaKey = '';
    }
    if (this.circleWotageiTimer > 0) {
      this.circleWotageiTimer = Math.max(0, this.circleWotageiTimer - dt);
      if (this.circleWotageiTimer <= 0) this.circleWotageiMove = null;
    }

    if (this.pitRingMesh) {
      const showRing = ['open_circle', 'hardcore_pit', 'circle_cw', 'circle_ccw', 'mosh', 'wall_of_death', 'center_aiaiai'].includes(this.crowdMode);
      this.pitRingMesh.visible = showRing;
      if (showRing) {
        this.pitRingMesh.position.x = this.crowdMode === 'center_aiaiai' ? nagoyaCx : 0;
        this.pitRingMesh.position.z = this.crowdMode === 'center_aiaiai' ? nagoyaCz : pitCenterZ;
        const circleScale = 0.72 + (this.circleMemberCount / 36) * 0.65;
        const openGrow =
          this.crowdMode === 'open_circle'
            ? 0.22 + 0.78 * (1 - Math.pow(1 - Math.min(1, this.moshElapsed / 2.2), 2.4))
            : 1;
        const aiaiScale =
          this.crowdMode === 'open_circle'
            ? circleScale * openGrow + Math.sin(elapsed * 5) * 0.03
            : this.crowdMode === 'center_aiaiai'
            ? nagoyaPhase === 'encore_rush'
              ? 0.42 + Math.sin(elapsed * 12) * 0.05
              : nagoyaPhase === 'push_and_center_2' && nagoyaStageT < 0.35
              ? 1.26
              : Math.max(1.0, circleScale) + Math.sin(elapsed * 6) * 0.04
            : this.crowdMode === 'circle_cw' || this.crowdMode === 'circle_ccw'
            ? circleScale + Math.sin(elapsed * 7) * 0.04
            : 1 + Math.sin(elapsed * 7) * 0.045;
        this.pitRingMesh.scale.set(aiaiScale, aiaiScale, 1);
        this.pitRingMesh.material.color.set(
          this.crowdMode === 'hardcore_pit' || this.crowdMode === 'wall_of_death'
            ? '#ef4444'
            : this.crowdMode === 'open_circle'
            ? openCirclePhase === 'ready'
              ? '#22d3ee'
              : '#facc15'
            : this.crowdMode === 'center_aiaiai'
            ? nagoyaPhase === 'encore_rush'
              ? '#facc15'
              : nagoyaPhase === 'open_crouch' || nagoyaPhase === 'center_point_1' || nagoyaPhase === 'push_and_center_2'
              ? '#38bdf8'
              : '#f472b6'
            : this.crowdMode === 'mosh'
            ? '#facc15'
            : '#38bdf8'
        );
      }
    }

    // 6 组空中骑马战 NPC（天上同时 6 名高举骑手左右高速对撞混战，不再只有玩家一个人在天上！）
    const showCavalry = this.crowdMode === 'mosh' || (playerSpecialPose?.type === 'cavalry_ride');
    this.cavalryTeams.forEach((team, idx) => {
      team.rider.root.visible = showCavalry;
      team.baseL.root.visible = showCavalry;
      team.baseR.root.visible = false;
      if (!showCavalry) return;

      // 0~1.8s 左右列阵拉开 Wall of Death -> 1.8s 后全速对撞 + 反复冲锋肉搏！
      const buildup = Math.min(1, this.moshElapsed / 1.8);
      const clashWave = this.moshElapsed < 1.8
        ? 2.8 + (1 - buildup) * 1.4
        : 0.95 + Math.abs(Math.sin(elapsed * 2.4 + team.phase)) * 2.3;
      const cx = team.teamSide * clashWave;
      const cz = team.laneZ + Math.sin(elapsed * 3.1 + team.phase) * 0.75;
      const bounce = Math.abs(Math.sin(elapsed * 11 + team.phase)) * 0.16;

      // 单人骑肩底座（只留 1 名正中底座在骑手正下方！）
      const faceYaw = team.teamSide < 0 ? -Math.PI * 0.45 : Math.PI * 0.45;
      team.baseL.root.position.set(cx, bounce * 0.5, cz + 0.04);
      team.baseL.root.rotation.set(0, faceYaw, 0);
      team.baseL.torsoPivot.rotation.set(0, 0, 0);
      team.baseL.leftArm.shoulder.rotation.set(1.95, 0, -0.22);
      team.baseL.leftArm.elbow.rotation.set(0.88, 0, 0);
      team.baseL.rightArm.shoulder.rotation.set(1.95, 0, 0.22);
      team.baseL.rightArm.elbow.rotation.set(0.88, 0, 0);
      const baseRun = Math.sin(elapsed * 9.5 + team.phase) * 0.36;
      team.baseL.leftLeg.hip.rotation.set(baseRun, 0, 0);
      team.baseL.leftLeg.knee.rotation.set(-Math.max(0, baseRun) * 0.5, 0, 0);
      team.baseL.rightLeg.hip.rotation.set(-baseRun, 0, 0);
      team.baseL.rightLeg.knee.rotation.set(-Math.max(0, -baseRun) * 0.5, 0, 0);
      updateContactShadow(team.baseL.shadowMesh, bounce * 0.5, true);

      // 天上骑手（骨盆稳坐底座双肩，面向敌对阵营剧烈推搡挥臂对撞！）
      team.rider.root.position.set(cx, 0.58 + bounce, cz);
      team.rider.root.rotation.set(0, faceYaw, Math.sin(elapsed * 8 + team.phase) * 0.12);
      team.rider.torsoPivot.rotation.set(-0.22, Math.sin(elapsed * 9 + idx) * 0.38, 0);
      const clashSwing = Math.sin(elapsed * 14 + team.phase);
      team.rider.leftArm.shoulder.rotation.set(1.95 + clashSwing * 0.65, 0, -0.35);
      team.rider.leftArm.elbow.rotation.set(0.45 + Math.max(0, -clashSwing) * 0.7, 0, 0);
      team.rider.rightArm.shoulder.rotation.set(1.95 - clashSwing * 0.65, 0, 0.35);
      team.rider.rightArm.elbow.rotation.set(0.45 + Math.max(0, clashSwing) * 0.7, 0, 0);
      team.rider.leftLeg.hip.rotation.set(0.88, 0, -0.22);
      team.rider.leftLeg.knee.rotation.set(-1.32, 0, 0);
      team.rider.rightLeg.hip.rotation.set(0.88, 0, 0.22);
      team.rider.rightLeg.knee.rotation.set(-1.32, 0, 0);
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
        npc.orbitAngle += dt * (npc.hitStun > 0 ? 0.15 : 0.65);
        let nx = Math.cos(npc.orbitAngle) * npc.orbitRadius;
        let nz = pitCenterZ + Math.sin(npc.orbitAngle) * npc.orbitRadius;

        // 积分受击击退位移与回弹阻尼！
        npc.knockX = (npc.knockX || 0) + (npc.velX || 0) * dt;
        npc.knockZ = (npc.knockZ || 0) + (npc.velZ || 0) * dt;
        const kDecay = Math.exp(-6.5 * dt);
        npc.velX = (npc.velX || 0) * kDecay;
        npc.velZ = (npc.velZ || 0) * kDecay;
        if (npc.hitStun > 0) {
          npc.hitStun = Math.max(0, npc.hitStun - dt);
        } else {
          const rec = Math.exp(-1.8 * dt);
          npc.knockX *= rec;
          npc.knockZ *= rec;
        }
        npc.knockX = Math.max(-2.6, Math.min(2.6, npc.knockX));
        npc.knockZ = Math.max(-2.6, Math.min(2.6, npc.knockZ));
        nx += npc.knockX;
        nz += npc.knockZ;

        // 与玩家保持最小安全距离；若太近则双方碰撞火花！
        const dxP = nx - playerPos.x;
        const dzP = nz - playerPos.z;
        const dP = Math.hypot(dxP, dzP);
        if (dP < 1.15 && dP > 0.001) {
          nx = playerPos.x + (dxP / dP) * 1.15;
          nz = playerPos.z + (dzP / dP) * 1.15;
        }
        npc.curX = nx;
        npc.curZ = nz;

        const f = npc.fan;
        if (npc.hitStun > 0) {
          // 真实受击后仰踉跄硬直动画（躯干猛然向后弹仰、双臂张开失衡！）
          const st = Math.sin(Math.min(1, npc.hitStun / 0.7) * Math.PI);
          f.root.position.set(nx, Math.max(0, st * 0.24), nz);
          const hitYaw = Math.atan2(npc.hitDirX || 0, npc.hitDirZ || 1);
          f.root.rotation.set(0, hitYaw, -st * 0.28);
          f.torsoPivot.rotation.set(0.55 * st, 0, st * 0.22);
          f.leftArm.shoulder.rotation.set(1.85, 0, -1.05 * st);
          f.leftArm.elbow.rotation.set(0.35, 0, 0);
          f.rightArm.shoulder.rotation.set(1.85, 0, 1.05 * st);
          f.rightArm.elbow.rotation.set(0.35, 0, 0);
          f.leftLeg.hip.rotation.set(-0.32 * st, 0, -0.15);
          f.leftLeg.knee.rotation.set(-0.45 * st, 0, 0);
          f.rightLeg.hip.rotation.set(0.28 * st, 0, 0.15);
          f.rightLeg.knee.rotation.set(-0.35 * st, 0, 0);
        } else {
          const p = evaluateHardcorePose(npc.moveId, npc.moveTimer, npc.moveDur, npc.seed);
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
        }
      });

      // Pit 内 NPC 彼此撞击火花与弹开
      for (let a = 0; a < this.hardcoreNpcs.length; a++) {
        const na = this.hardcoreNpcs[a];
        if (!na.active || na.hitStun > 0) continue;
        for (let b = a + 1; b < this.hardcoreNpcs.length; b++) {
          const nb = this.hardcoreNpcs[b];
          if (!nb.active || nb.hitStun > 0) continue;
          const dx = nb.curX - na.curX;
          const dz = nb.curZ - na.curZ;
          const d = Math.hypot(dx, dz);
          if (d < 0.92 && d > 0.01) {
            const nx = dx / d;
            const nz = dz / d;
            na.velX -= nx * 3.8;
            na.velZ -= nz * 3.8;
            nb.velX += nx * 3.8;
            nb.velZ += nz * 3.8;
            na.hitStun = 0.42;
            nb.hitStun = 0.42;
            na.hitDirX = -nx;
            na.hitDirZ = -nz;
            nb.hitDirX = nx;
            nb.hitDirZ = nz;
            this.onCrowdClashPos?.({ x: (na.curX + nb.curX) * 0.5, y: 1.12, z: (na.curZ + nb.curZ) * 0.5 }, '#fb923c');
          }
        }
      }
    }

    // ==================== 2. 自主人群冲浪 NPC（全体冲浪潮最多 6 人源源不断横躺滚海！规制场可被安保中途截胡带走！） ====================
    const qSurfSide = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI * 0.5);
    const qDiveStart = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI * 0.48, 0, 0));
    const qSurfRoll = new THREE.Quaternion();
    const axisY = new THREE.Vector3(0, 1, 0);
    const surfBaseOffsets = [
      [-0.72, -0.26],
      [-0.24, 0.26],
      [0.24, -0.26],
      [0.72, 0.26],
    ];
    const isMassSurf = this.massSurfTimer > 0;
    const maxSurfers = isMassSurf
      ? 6
      : this.monkeyCraziness >= 3
      ? 4
      : this.monkeyCraziness >= 2
      ? 2
      : this.monkeyCraziness === 1 && this.unrestricted
      ? 1
      : 0;
    const halfFloorSurf = this.venue.floorWidth * 0.41;
    const frontDismountZ = Math.max(zMin + 0.95, (this.frontBarrierZ ?? (zMin - 0.42)) + 1.05);
    const qUprightDismount = new THREE.Quaternion();
    this.npcSurfers.forEach((s, sIdx) => {
      if (s.caughtByGuard) {
        if (s.bases) s.bases.forEach((b) => { b.root.visible = false; });
        return; // 已被黑衣安保抓住架走中，由安保状态机接管！
      }
      const canSurf =
        sIdx < maxSurfers &&
        mode === 'live' &&
        this.autoNpcEnabled &&
        (isMassSurf || this.monkeyCraziness >= 2 || isChorus || this.crowdMode === 'mosh');

      // ==================== 状态 1：idle 待机蓄势 ====================
      if (s.state === 'idle') {
        if (!canSurf) {
          s.fan.root.visible = false;
          s.active = false;
          s.stateTimer = 0;
          if (s.bases) s.bases.forEach((b) => { b.root.visible = false; });
          return;
        }
        s.cooldown -= dt * (isMassSurf ? 3.4 : this.monkeyCraziness >= 3 ? 2.4 : 1.15);
        if (s.cooldown > 0) {
          s.fan.root.visible = false;
          s.active = false;
          if (s.bases) s.bases.forEach((b) => { b.root.visible = false; });
          return;
        }
        s.state = 'climb_dive';
        s.stateTimer = 0;
        s.active = true;
        s.x = (Math.random() - 0.5) * (this.venue.floorWidth * 0.54);
        s.z = Math.min(zMax - 1.8, zMin + 10.8);
        s.vx = 0;
        s.vz = -s.speed;
        s.fan.root.visible = true;
      }

      // ==================== 状态 2：climb_dive 0.65s 起扑跃入横躺 ====================
      if (s.state === 'climb_dive') {
        s.active = true;
        s.fan.root.visible = true;
        s.stateTimer += dt;
        const p = Math.min(1, s.stateTimer / 0.65);
        const ease = p * p * (3 - 2 * p);
        const y = 0.72 + (1.88 - 0.72) * ease + Math.sin(p * Math.PI) * 0.62;
        const diveZ = s.z + (1 - ease) * 1.45;
        s.fan.root.quaternion.copy(qDiveStart).slerp(qSurfSide, ease);
        s.fan.root.position.set(s.x + 0.82 * ease, y, diveZ);
        s.fan.torsoPivot.rotation.set(0, 0, 0);
        s.fan.leftArm.shoulder.rotation.set(2.9, 0, -0.22);
        s.fan.leftArm.elbow.rotation.set(0.35, 0, 0);
        s.fan.rightArm.shoulder.rotation.set(2.75, 0, 0.22);
        s.fan.rightArm.elbow.rotation.set(0.35, 0, 0);
        s.fan.leftLeg.hip.rotation.set(-0.3, 0, 0);
        s.fan.leftLeg.knee.rotation.set(-0.5, 0, 0);
        s.fan.rightLeg.hip.rotation.set(-0.25, 0, 0);
        s.fan.rightLeg.knee.rotation.set(-0.5, 0, 0);
        updateContactShadow(s.fan.shadowMesh, y, false);

        if (s.bases) {
          const armX = 1.5 + (2.85 - 1.5) * ease;
          const squat = 1 - ease;
          s.bases.forEach((b, bi) => {
            const [ox, oz] = surfBaseOffsets[bi];
            const bob = Math.abs(Math.sin(elapsed * 9.5 + sIdx + bi * 1.4)) * 0.11;
            b.root.visible = true;
            b.root.position.set(s.x + ox, bob, s.z + oz);
            b.root.rotation.set(0, 0, 0);
            b.torsoPivot.rotation.set(0, 0, 0);
            b.leftArm.shoulder.rotation.set(armX, 0, -0.18);
            b.leftArm.elbow.rotation.set(0, 0, 0);
            b.rightArm.shoulder.rotation.set(armX, 0, 0.18);
            b.rightArm.elbow.rotation.set(0, 0, 0);
            b.leftLeg.hip.rotation.set(0.55 * squat, 0, 0);
            b.leftLeg.knee.rotation.set(-1.05 * squat, 0, 0);
            b.rightLeg.hip.rotation.set(0.55 * squat, 0, 0);
            b.rightLeg.knee.rotation.set(-1.05 * squat, 0, 0);
            updateContactShadow(b.shadowMesh, bob, true);
          });
        }

        if (s.stateTimer >= 0.65) {
          s.state = 'surf';
          s.stateTimer = 0;
        }
      } else if (s.state === 'surf') {
        // ==================== 状态 3：surf 横躺滚海 + 真实物理碰撞排斥 ====================
        s.stateTimer += dt;
        s.active = true;
        const targetVz = -s.speed;
        const targetVx = Math.sin(elapsed * 2.1 + s.rollPhase) * 0.85;
        s.vx += (targetVx - s.vx) * Math.min(1, dt * 3.5);
        s.vz += (targetVz - s.vz) * Math.min(1, dt * 3.5);

        // 冲浪者间碰撞体积排斥
        for (const o of this.npcSurfers) {
          if (o === s || o.state !== 'surf' || o.caughtByGuard) continue;
          const dx = s.x - o.x;
          const dz = s.z - o.z;
          const d = Math.hypot(dx, dz);
          if (d < 1.45 && d > 0.01) {
            const push = (1.45 - d) * 6.2 * dt;
            s.vx += (dx / d) * push;
            s.vz += (dz / d) * push;
          }
        }
        // 与冲浪/跳水玩家防穿模偏转
        if (playerSpecialPose && (playerSpecialPose.type === 'surf' || playerSpecialPose.type === 'dive')) {
          const dx = s.x - playerPos.x;
          const dz = s.z - playerPos.z;
          const dP = Math.hypot(dx, dz);
          if (dP < 1.35 && dP > 0.01) {
            const push = (1.35 - dP) * 6.2 * dt;
            s.vx += (dx / dP) * push;
            s.vz += (dz / dP) * push;
          }
        }
        s.x += s.vx * dt;
        s.z += s.vz * dt;
        if (s.x > halfFloorSurf) {
          s.x = halfFloorSurf;
          s.vx *= -0.5;
        } else if (s.x < -halfFloorSurf) {
          s.x = -halfFloorSurf;
          s.vx *= -0.5;
        }

        const surfY = 1.88 + Math.sin(elapsed * 8.2 + s.rollPhase) * 0.11;
        const rollAngle = Math.sin(elapsed * 2.8 + s.rollPhase) * 0.85 + s.stateTimer * 1.15 + s.vx * 0.14;
        qSurfRoll.setFromAxisAngle(axisY, rollAngle);
        s.fan.root.quaternion.copy(qSurfSide).multiply(qSurfRoll);
        s.fan.root.position.set(s.x + 0.82, surfY, s.z);
        s.fan.torsoPivot.rotation.set(0, 0, 0);
        const flail = Math.sin(elapsed * 10 + s.rollPhase);
        s.fan.leftArm.shoulder.rotation.set(2.0 + flail * 0.18, 0, -0.75 + flail * 0.22);
        s.fan.leftArm.elbow.rotation.set(0.55, 0, 0);
        s.fan.rightArm.shoulder.rotation.set(2.0 - flail * 0.18, 0, 0.75 - flail * 0.22);
        s.fan.rightArm.elbow.rotation.set(0.55, 0, 0);
        s.fan.leftLeg.hip.rotation.set(0.28 + flail * 0.3, 0, 0);
        s.fan.leftLeg.knee.rotation.set(-0.55 - Math.abs(flail) * 0.25, 0, 0);
        s.fan.rightLeg.hip.rotation.set(0.28 - flail * 0.3, 0, 0);
        s.fan.rightLeg.knee.rotation.set(-0.55 - Math.abs(flail) * 0.25, 0, 0);
        updateContactShadow(s.fan.shadowMesh, surfY, false);

        if (s.bases) {
          s.bases.forEach((b, bi) => {
            const [ox, oz] = surfBaseOffsets[bi];
            const bob = Math.abs(Math.sin(elapsed * 9.5 + sIdx + bi * 1.4)) * 0.11;
            const step = Math.sin(elapsed * 12.5 + sIdx * 1.1 + bi * 0.6);
            b.root.visible = true;
            b.root.position.set(s.x + ox, bob, s.z + oz);
            b.root.rotation.set(0, 0, 0);
            b.torsoPivot.rotation.set(0, 0, 0);
            b.leftArm.shoulder.rotation.set(2.85 + bob * 1.1, 0, -0.18);
            b.leftArm.elbow.rotation.set(0, 0, 0);
            b.rightArm.shoulder.rotation.set(2.85 + bob * 1.1, 0, 0.18);
            b.rightArm.elbow.rotation.set(0, 0, 0);
            b.leftLeg.hip.rotation.set(step * 0.42, 0, 0);
            b.leftLeg.knee.rotation.set(-Math.max(0, step) * 0.35, 0, 0);
            b.rightLeg.hip.rotation.set(-step * 0.42, 0, 0);
            b.rightLeg.knee.rotation.set(-Math.max(0, -step) * 0.35, 0, 0);
            updateContactShadow(b.shadowMesh, bob, true);
          });
        }

        if (s.z <= frontDismountZ) {
          s.state = 'dismount';
          s.stateTimer = 0;
          s.active = false;
          s.dismountStartY = surfY;
          s.dismountStartQ = s.fan.root.quaternion.clone();
        }
      } else if (s.state === 'dismount') {
        // ==================== 状态 4：dismount 0.85s 平稳落地卸下 ====================
        s.stateTimer += dt;
        s.active = false;
        const p = Math.min(1, s.stateTimer / 0.85);
        const ease = p * p * (3 - 2 * p);
        const y = (s.dismountStartY || 1.88) * (1 - ease);
        qUprightDismount.setFromAxisAngle(axisY, s.walkSide * 0.35);
        if (s.dismountStartQ) {
          s.fan.root.quaternion.copy(s.dismountStartQ).slerp(qUprightDismount, ease);
        } else {
          s.fan.root.quaternion.copy(qUprightDismount);
        }
        s.fan.root.position.set(s.x + 0.82 * (1 - ease), y, s.z);
        s.fan.root.visible = true;
        s.fan.torsoPivot.rotation.set(0, 0, 0);
        const landBend = Math.sin(p * Math.PI);
        s.fan.leftLeg.hip.rotation.set(landBend * 0.55, 0, 0);
        s.fan.leftLeg.knee.rotation.set(-landBend * 0.95, 0, 0);
        s.fan.rightLeg.hip.rotation.set(landBend * 0.55, 0, 0);
        s.fan.rightLeg.knee.rotation.set(-landBend * 0.95, 0, 0);
        const armDown = 1.35 * (1 - ease) + 0.35 * ease;
        s.fan.leftArm.shoulder.rotation.set(armDown, 0, -0.35);
        s.fan.leftArm.elbow.rotation.set(0.55, 0, 0);
        s.fan.rightArm.shoulder.rotation.set(armDown, 0, 0.35);
        s.fan.rightArm.elbow.rotation.set(0.55, 0, 0);
        updateContactShadow(s.fan.shadowMesh, y, true);

        if (s.bases) {
          const baseArmX = 2.85 + (1.35 - 2.85) * ease;
          const baseSquat = 0.35 + landBend * 0.7;
          s.bases.forEach((b, bi) => {
            if (p > 0.85) {
              b.root.visible = false;
              return;
            }
            const [ox, oz] = surfBaseOffsets[bi];
            const bob = Math.abs(Math.sin(elapsed * 9.5 + sIdx + bi * 1.4)) * 0.11;
            b.root.visible = true;
            b.root.position.set(s.x + ox, bob, s.z + oz);
            b.root.rotation.set(0, 0, 0);
            b.torsoPivot.rotation.set(0, 0, 0);
            b.leftArm.shoulder.rotation.set(baseArmX, 0, -0.18);
            b.leftArm.elbow.rotation.set(0, 0, 0);
            b.rightArm.shoulder.rotation.set(baseArmX, 0, 0.18);
            b.rightArm.elbow.rotation.set(0, 0, 0);
            b.leftLeg.hip.rotation.set(baseSquat, 0, 0);
            b.leftLeg.knee.rotation.set(-baseSquat * 1.8, 0, 0);
            b.rightLeg.hip.rotation.set(baseSquat, 0, 0);
            b.rightLeg.knee.rotation.set(-baseSquat * 1.8, 0, 0);
            updateContactShadow(b.shadowMesh, bob, true);
          });
        }

        if (s.stateTimer >= 0.85) {
          s.state = 'walk_back';
          s.stateTimer = 0;
          s.fan.root.quaternion.identity();
        }
      } else if (s.state === 'walk_back') {
        // ==================== 状态 5：walk_back 1.45s 小跑回撤至中后场 ====================
        s.active = false;
        s.stateTimer += dt;
        if (s.bases) s.bases.forEach((b) => { b.root.visible = false; });
        s.z = Math.min(zMax - 0.9, s.z + dt * 2.25);
        s.x = Math.max(-halfFloorSurf, Math.min(halfFloorSurf, s.x + s.walkSide * dt * 0.75));
        const stride = Math.sin(elapsed * 13 + sIdx);
        const y = Math.abs(stride) * 0.08;
        const rotY = Math.atan2(s.walkSide * 0.75, 2.25) + Math.PI;
        s.fan.root.visible = true;
        s.fan.root.position.set(s.x, y, s.z);
        s.fan.root.rotation.set(0, rotY, 0);
        s.fan.torsoPivot.rotation.set(-0.12, 0, 0);
        s.fan.leftArm.shoulder.rotation.set(1.45 + stride * 0.55, 0, -0.2);
        s.fan.rightArm.shoulder.rotation.set(1.45 - stride * 0.55, 0, 0.2);
        s.fan.leftArm.elbow.rotation.set(0.9, 0, 0);
        s.fan.rightArm.elbow.rotation.set(0.9, 0, 0);
        s.fan.leftLeg.hip.rotation.set(stride * 0.72, 0, 0);
        s.fan.leftLeg.knee.rotation.set(-Math.max(0, stride) * 0.9, 0, 0);
        s.fan.rightLeg.hip.rotation.set(-stride * 0.72, 0, 0);
        s.fan.rightLeg.knee.rotation.set(-Math.max(0, -stride) * 0.9, 0, 0);
        updateContactShadow(s.fan.shadowMesh, y, true);

        if (s.stateTimer >= 1.45) {
          s.state = 'idle';
          s.stateTimer = 0;
          s.active = false;
          s.fan.root.visible = false;
          updateContactShadow(s.fan.shadowMesh, 0, false);
          s.cooldown = isMassSurf ? 0.9 + Math.random() * 1.2 : this.monkeyCraziness >= 3 ? 1.8 + Math.random() * 2.0 : 5 + Math.random() * 5;
        }
      }
    });

    // 收集本帧活跃冲浪者（玩家冲浪/跳水 + NPC 起扑/冲浪）供周围观众动态抬头伸手接托
    const activeSurfers = [];
    if (
      playerSpecialPose &&
      ['surf', 'dive', 'stage_dive', 'crowd_surf_back'].includes(playerSpecialPose.type)
    ) {
      activeSurfers.push({ x: playerPos.x, z: playerPos.z });
    }
    for (const s of this.npcSurfers) {
      if ((s.state === 'climb_dive' || s.state === 'surf') && !s.caughtByGuard) {
        activeSurfers.push({ x: s.x, z: s.z });
      }
    }

    // ==================== 3. 玩家托举 / 骑马战 / 横躺冲浪底座队友 ====================
    const isSurfing = playerSpecialPose && (
      playerSpecialPose.type === 'surf' ||
      playerSpecialPose.type === 'dive' ||
      playerSpecialPose.type === 'crowd_surf_back' ||
      (playerSpecialPose.type === 'stage_dive' && (playerSpecialPose.stageDiveProgress || 0) > 0.52)
    );
    const isLifting = playerSpecialPose && (playerSpecialPose.type === 'lift' || playerSpecialPose.type === 'cavalry_ride');
    const isPlayerCavalry = playerSpecialPose && playerSpecialPose.type === 'cavalry_ride';
    const isPlayerStandLift = playerSpecialPose && playerSpecialPose.type === 'lift';
    const surfOffsets = [
      [-0.78, -0.26],
      [-0.26, 0.28],
      [0.26, -0.26],
      [0.78, 0.28],
    ];
    const climbP = isLifting && !isSurfing
      ? Math.max(0, Math.min(1, playerSpecialPose.liftClimbProgress ?? 1))
      : 1;
    const prevPlayerX = this._prevPlayerX ?? playerPos.x;
    const prevPlayerZ = this._prevPlayerZ ?? playerPos.z;
    const pSpeed = Math.hypot(playerPos.x - prevPlayerX, playerPos.z - prevPlayerZ) / Math.max(0.008, dt);
    this.supporters.forEach((sup, idx) => {
      const visible = isSurfing || (isPlayerStandLift && idx < 2) || (isPlayerCavalry && idx === 0);
      sup.root.visible = Boolean(visible);
      if (visible) {
        const liftOffsets = isPlayerCavalry
          ? [0, 0.04]
          : [idx === 0 ? -0.34 : 0.34, 0.04];
        const [ox, oz] = isSurfing ? surfOffsets[idx] : liftOffsets;
        const bob = isSurfing ? Math.abs(Math.sin(elapsed * 9 + idx * 1.4)) * 0.12 : 0;
        const elbowDrive = !isSurfing && this.supporterElbowTimer > 0 ? Math.sin((this.supporterElbowTimer / 0.56) * Math.PI) : 0;
        sup.root.position.set(playerPos.x + ox, bob, playerPos.z + oz - elbowDrive * 0.18);
        sup.root.rotation.y = 0;
        if (isLifting && !isSurfing) {
          if (elbowDrive > 0.05) {
            // 底座收到玩家按 B 指令：外侧臂狠狠横肘劈开挡路壁子，内侧臂死扛玩家双腿！
            sup.torsoPivot.rotation.set(-0.24 * elbowDrive, idx === 0 ? 0.35 * elbowDrive : -0.35 * elbowDrive, 0);
            sup.leftArm.shoulder.rotation.set(idx === 0 ? 1.35 : 2.85, 0, idx === 0 ? -1.05 * elbowDrive : -0.18);
            sup.leftArm.elbow.rotation.set(idx === 0 ? 1.65 : 0, 0, 0);
            sup.rightArm.shoulder.rotation.set(idx === 1 ? 1.35 : 2.85, 0, idx === 1 ? 1.05 * elbowDrive : 0.18);
            sup.rightArm.elbow.rotation.set(idx === 1 ? 1.65 : 0, 0, 0);
          } else if (isPlayerStandLift && climbP < 1) {
            // 玩家正在爬蹬双人底座：底座先半蹲承接再爆发站起，双臂从扶肩/扶腿顺滑举高托住玩家
            const squat = Math.sin((1 - climbP) * Math.PI * 0.5);
            sup.torsoPivot.rotation.set(-0.22 * squat, 0, 0);
            sup.leftLeg.hip.rotation.set(0.68 * squat, 0, 0);
            sup.leftLeg.knee.rotation.set(-1.22 * squat, 0, 0);
            sup.rightLeg.hip.rotation.set(0.68 * squat, 0, 0);
            sup.rightLeg.knee.rotation.set(-1.22 * squat, 0, 0);
            const armLift = 1.65 + (2.74 - 1.65) * (1 - squat);
            sup.leftArm.shoulder.rotation.set(armLift, 0, -0.18);
            sup.leftArm.elbow.rotation.set(0.36, 0, 0);
            sup.rightArm.shoulder.rotation.set(armLift, 0, 0.18);
            sup.rightArm.elbow.rotation.set(0.36, 0, 0);
          } else if (isPlayerCavalry) {
            // 单人骑肩：底座双臂前举握紧玩家垂在胸前的小腿
            sup.torsoPivot.rotation.set(0, 0, 0);
            sup.leftArm.shoulder.rotation.set(1.95, 0, -0.22);
            sup.leftArm.elbow.rotation.set(0.88, 0, 0);
            sup.rightArm.shoulder.rotation.set(1.95, 0, 0.22);
            sup.rightArm.elbow.rotation.set(0.88, 0, 0);
            if (pSpeed > 0.15) {
              const step = Math.sin(elapsed * 8.5 + idx * 1.2) * Math.min(1, pSpeed / 1.5);
              sup.leftLeg.hip.rotation.set(step * 0.42, 0, 0);
              sup.leftLeg.knee.rotation.set(-Math.max(0, step) * 0.55, 0, 0);
              sup.rightLeg.hip.rotation.set(-step * 0.42, 0, 0);
              sup.rightLeg.knee.rotation.set(-Math.max(0, -step) * 0.55, 0, 0);
            } else {
              sup.leftLeg.hip.rotation.set(0.14, 0, 0);
              sup.leftLeg.knee.rotation.set(-0.24, 0, 0);
              sup.rightLeg.hip.rotation.set(0.14, 0, 0);
              sup.rightLeg.knee.rotation.set(-0.24, 0, 0);
            }
          } else {
            // 双人托脚站立：左右底座紧贴玩家双脚高举双臂微内收，移动时真实负重迈步
            sup.torsoPivot.rotation.set(0, 0, 0);
            sup.leftArm.shoulder.rotation.set(2.74, 0, -0.12);
            sup.leftArm.elbow.rotation.set(0.36, 0, 0);
            sup.rightArm.shoulder.rotation.set(2.74, 0, 0.12);
            sup.rightArm.elbow.rotation.set(0.36, 0, 0);
            if (pSpeed > 0.15) {
              const step = Math.sin(elapsed * 8.5 + idx * 1.2) * Math.min(1, pSpeed / 1.5);
              sup.leftLeg.hip.rotation.set(step * 0.42, 0, 0);
              sup.leftLeg.knee.rotation.set(-Math.max(0, step) * 0.55, 0, 0);
              sup.rightLeg.hip.rotation.set(-step * 0.42, 0, 0);
              sup.rightLeg.knee.rotation.set(-Math.max(0, -step) * 0.55, 0, 0);
            } else {
              sup.leftLeg.hip.rotation.set(0.14, 0, 0);
              sup.leftLeg.knee.rotation.set(-0.24, 0, 0);
              sup.rightLeg.hip.rotation.set(0.14, 0, 0);
              sup.rightLeg.knee.rotation.set(-0.24, 0, 0);
            }
          }
          updateContactShadow(sup.shadowMesh, bob, true);
        } else if (elbowDrive > 0.05) {
          sup.torsoPivot.rotation.set(-0.24 * elbowDrive, idx === 0 ? 0.35 * elbowDrive : -0.35 * elbowDrive, 0);
          sup.leftArm.shoulder.rotation.set(idx === 0 ? 1.35 : 2.85, 0, idx === 0 ? -1.05 * elbowDrive : -0.18);
          sup.leftArm.elbow.rotation.set(idx === 0 ? 1.65 : 0, 0, 0);
          sup.rightArm.shoulder.rotation.set(idx === 1 ? 1.35 : 2.85, 0, idx === 1 ? 1.05 * elbowDrive : 0.18);
          sup.rightArm.elbow.rotation.set(idx === 1 ? 1.65 : 0, 0, 0);
        } else {
          sup.torsoPivot.rotation.set(0, 0, 0);
          sup.leftArm.shoulder.rotation.set(2.85 + bob * 1.2, 0, -0.18);
          sup.leftArm.elbow.rotation.set(0, 0, 0);
          sup.rightArm.shoulder.rotation.set(2.85 + bob * 1.2, 0, 0.18);
          sup.rightArm.elbow.rotation.set(0, 0, 0);
        }
      }
    });
    this._prevPlayerX = playerPos.x;
    this._prevPlayerZ = playerPos.z;

    const wave = Math.sin(beatPhase * Math.PI * 2);
    const slowSway = Math.sin(elapsed * 2.4);
    const jumpBase = Math.max(0, Math.sin(beatPhase * Math.PI)) * (0.12 + energy * 0.28);
    const uoOrange = new THREE.Color('#ff7b00');

    // ==================== 4. 更新精模前管 / 壁子 / 黑衣安保 / 后区猴子 / 中场活跃厄介 ====================
    const arrestGuardsSet = new Set(this.securityArrest?.guards || []);
    const raidRaidersSet = new Set(this.monkeyRaid?.raiders || []);
    const activeMgrCount = [1, 2, 4, 6][this.managerAttitude] ?? 4;

    let airborneCount = 0;
    let liftedCount = this.npcSurfers.filter((s) => s.active).length + (showCavalry ? 6 : 0);
    const activeSecCount = [0, 2, 4, 6][this.securityLevel] ?? 4;
    let secBusyCount = this.securityArrest ? this.securityArrest.guards.length : 0;

    // 规制场：空闲黑衣大檐帽安保主动扫描并追捕违规冲浪/起飞/冲排的「宴 / 空」厄介！
    const findViolatingNpcTarget = (guard) => {
      let best = null;
      let bestDist = 999;
      // 优先抓正在横躺滚海冲浪的 NPC（尤其快滚到舞台前走道的！）
      for (const s of this.npcSurfers) {
        if (!s.active || s.caughtByGuard) continue;
        const d = Math.hypot(s.x - guard.curX, s.z - guard.curZ);
        if (d < bestDist) {
          bestDist = d;
          best = { kind: 'surfer', ref: s, label: `冲浪的「${s.brand}」T 厄介` };
        }
      }
      if (best) return best;
      // 其次抓正在场内违规起飞（massLift / autoEvent lift）或冲前排打架的「宴/空」厄介！
      for (let i = 0; i < this.heroFans.length; i++) {
        const f = this.heroFans[i];
        if (!f.root.visible || f.caughtByGuard || f.ejectRespawnTimer > 0) continue;
        const isLiftedNpc =
          (this.massLiftTimer > 0 && this.massLiftSet.has(i)) ||
          (activeEventType === 'multi_lift' && this.autoEvent?.liftSet?.has(i));
        const isRaidingNpc = f.role === 'monkey' && raidRaidersSet.has(f) && this.monkeyRaid?.phase === 'clash';
        if (!isLiftedNpc && !isRaidingNpc) continue;
        const d = Math.hypot(f.curX - guard.curX, f.curZ - guard.curZ);
        if (d < bestDist) {
          bestDist = d;
          best = {
            kind: 'fan',
            ref: f,
            label: isLiftedNpc ? `起飞的「${f.shirtBrand || '宴'}」T 厄介` : `冲排互肘的「${f.shirtBrand || '空'}」T 厄介`,
          };
        }
      }
      return best;
    };

    this.heroFans.forEach((fan, idx) => {
      if (!fan.root.visible) return;
      if (fan.brawlTimer > 0) fan.brawlTimer = Math.max(0, fan.brawlTimer - dt);
      if (fan.ejectRespawnTimer > 0) {
        fan.ejectRespawnTimer = Math.max(0, fan.ejectRespawnTimer - dt);
        fan.root.position.set(fan.baseX, 0, zMax - 0.55);
        return;
      }
      if (fan.caughtByGuard) return; // 正在被黑衣安保架出场，由安保状态机控制位置！

      if (fan.role === 'security') {
        if (arrestGuardsSet.has(fan)) return; // 正在抓捕押送玩家，由 0.1 接管！
        // 规制场且安保力度 > 0 时，空闲安保自动出击抓捕违规 NPC 厄介（每场人数有限，全体冲浪/起飞就会管不过来！）
        if (mode === 'live' && !this.unrestricted && this.securityLevel > 0) {
          if (!fan.npcArrest && Math.random() < dt * (0.9 + this.securityLevel * 0.7)) {
            const target = findViolatingNpcTarget(fan);
            if (target) {
              target.ref.caughtByGuard = fan;
              if (target.kind === 'surfer' && target.ref.bases) {
                target.ref.bases.forEach((b) => { b.root.visible = false; });
              }
              fan.npcArrest = {
                phase: 'chase',
                timer: 0,
                kind: target.kind,
                ref: target.ref,
                label: target.label,
                startX: target.kind === 'surfer' ? target.ref.x : target.ref.curX,
                startZ: target.kind === 'surfer' ? target.ref.z : target.ref.curZ,
              };
            }
          }
        } else if (fan.npcArrest) {
          // 切回无规制场时立刻释放被抓 NPC
          const relRef = fan.npcArrest.ref;
          relRef.caughtByGuard = null;
          if (fan.npcArrest.kind === 'surfer') {
            relRef.state = 'idle';
            relRef.stateTimer = 0;
            relRef.active = false;
            relRef.fan.root.visible = false;
            if (relRef.bases) relRef.bases.forEach((b) => { b.root.visible = false; });
          }
          fan.npcArrest = null;
        }

        if (fan.npcArrest) {
          secBusyCount++;
          const na = fan.npcArrest;
          na.timer += dt;
          const speed = [5.0, 6.2, 7.6, 9.2][this.securityLevel] ?? 7.4;
          const tRef = na.ref;
          const tFan = na.kind === 'surfer' ? tRef.fan : tRef;

          if (na.phase === 'chase') {
            const tx = na.kind === 'surfer' ? tRef.x : tRef.curX;
            const tz = na.kind === 'surfer' ? tRef.z : tRef.curZ;
            const dx = tx - fan.curX;
            const dz = tz - fan.curZ;
            const d = Math.hypot(dx, dz);
            if (d > 0.1) {
              const step = Math.min(d, speed * dt);
              fan.curX += (dx / d) * step;
              fan.curZ += (dz / d) * step;
            }
            const runS = Math.sin(elapsed * 18 + fan.secRank);
            fan.root.position.set(fan.curX, Math.abs(runS) * 0.14, fan.curZ);
            fan.root.rotation.y = Math.atan2(tx - fan.curX, tz - fan.curZ) + Math.PI;
            fan.torsoPivot.rotation.set(-0.26, 0, 0);
            fan.leftArm.shoulder.rotation.set(1.65 + runS * 0.65, 0, -0.2);
            fan.rightArm.shoulder.rotation.set(1.65 - runS * 0.65, 0, 0.2);
            fan.leftLeg.hip.rotation.set(runS * 0.72, 0, 0);
            fan.rightLeg.hip.rotation.set(-runS * 0.72, 0, 0);

            if (d < 0.85 || na.timer > 1.35) {
              na.phase = 'escort';
              na.timer = 0;
              na.startX = tx;
              na.startZ = tz;
              if (na.kind === 'surfer') {
                tFan.root.quaternion.identity();
                tFan.root.visible = true;
              }
            }
          } else {
            // 架着违规「宴 / 空」厄介一路拖向后区出口！
            const escortDur = 2.6;
            const p = Math.min(1, na.timer / escortDur);
            const exitX = Math.max(-this.venue.floorWidth * 0.42, Math.min(this.venue.floorWidth * 0.42, fan.baseX * 0.7));
            const exitZ = zMax - 0.65;
            const curX = na.startX + (exitX - na.startX) * p;
            const curZ = na.startZ + (exitZ - na.startZ) * p;
            fan.curX = curX + 0.44;
            fan.curZ = curZ;
            const march = Math.sin(elapsed * 14 + fan.secRank);
            fan.root.position.set(fan.curX, Math.abs(march) * 0.08, fan.curZ);
            fan.root.rotation.y = Math.PI;
            fan.torsoPivot.rotation.set(-0.14, 0, 0);
            fan.leftArm.shoulder.rotation.set(1.25, 0, -0.45);
            fan.rightArm.shoulder.rotation.set(0.85, 0, 0.18);
            fan.leftLeg.hip.rotation.set(march * 0.55, 0, 0);
            fan.rightLeg.hip.rotation.set(-march * 0.55, 0, 0);

            // 被架走的违规厄介在安保身侧挣扎扭动
            tFan.root.position.set(curX - 0.12, Math.abs(march) * 0.06, curZ + 0.06);
            tFan.root.rotation.set(0, Math.PI + Math.sin(elapsed * 16) * 0.2, 0);
            tFan.torsoPivot.rotation.set(0.18, 0, Math.sin(elapsed * 15) * 0.16);
            tFan.leftArm.shoulder.rotation.set(1.85, 0, -0.55);
            tFan.rightArm.shoulder.rotation.set(1.85, 0, 0.55);
            tFan.curX = curX - 0.12;
            tFan.curZ = curZ + 0.06;

            if (p >= 1) {
              this.npcEjectedCount++;
              const ejectedLabel = na.label;
              if (na.kind === 'surfer') {
                tRef.active = false;
                tRef.state = 'idle';
                tRef.stateTimer = 0;
                tRef.caughtByGuard = null;
                tRef.diveTimer = 0;
                if (tRef.bases) tRef.bases.forEach((b) => { b.root.visible = false; });
                tFan.root.visible = false;
                updateContactShadow(tFan.shadowMesh, 0, false);
                tRef.cooldown = this.massSurfTimer > 0 ? 1.1 + Math.random() * 1.2 : 3.2 + Math.random() * 3.0;
              } else {
                tRef.caughtByGuard = null;
                tRef.ejectRespawnTimer = 3.5; // 罚站几秒后新的厄介又涌回来！
              }
              fan.npcArrest = null;
              this.onSecurityNpcEject?.({ count: this.npcEjectedCount, label: ejectedLabel });
            }
          }
          return;
        }

        // 正常驻守巡逻：舞台与最前栏杆之间走道 + 左右两侧走道！
        const patrolX = fan.post === 'front_pit' ? fan.baseX + Math.sin(elapsed * 0.9 + fan.secRank * 2.1) * 1.15 : fan.baseX;
        const patrolZ = fan.post === 'front_pit' ? fan.baseZ : fan.baseZ + (this.securityLevel >= 2 ? Math.sin(elapsed * 0.85 + fan.secRank * 1.7) * 1.0 : 0);
        fan.curX += (patrolX - fan.curX) * (1 - Math.exp(-3.8 * dt));
        fan.curZ += (patrolZ - fan.curZ) * (1 - Math.exp(-3.8 * dt));
        fan.root.position.set(fan.curX, 0, fan.curZ);
        fan.root.rotation.y = (fan.baseYaw ?? 0) + Math.sin(elapsed * 0.75 + fan.secRank) * 0.18;
        fan.torsoPivot.rotation.set(0, 0, 0);
        fan.leftArm.shoulder.rotation.set(0.45, 0, 0.38);
        fan.leftArm.elbow.rotation.set(1.1, 0, 0);
        fan.rightArm.shoulder.rotation.set(0.45, 0, -0.38);
        fan.rightArm.elbow.rotation.set(1.1, 0, 0);
        fan.leftLeg.hip.rotation.set(0, 0, 0);
        fan.rightLeg.hip.rotation.set(0, 0, 0);
        return;
      }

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
      let torsoYaw = 0;
      let poseSolvedByIK = false;
      let usingExactRig = false;

      // ==================== ⚡ 全体马赛 (mass_masai)：全场精模原地按 BPM 错落高跳并干脆指差し！ ====================
      const isMassMasaiLifted =
        (this.massLiftTimer > 0 && this.massLiftSet.has(idx)) ||
        (this.autoEvent?.type === 'multi_lift' && this.autoEvent?.liftSet?.has(idx));
      const isRaidClashing =
        fan.role === 'monkey' && raidRaidersSet.has(fan) && this.monkeyRaid && this.monkeyRaid.phase !== 'retreat';
      const mgrRaidClashing =
        fan.role === 'manager' &&
        fan.managerRank < activeMgrCount &&
        this.monkeyRaid?.phase === 'clash' &&
        Math.abs(fan.baseX - this.monkeyRaid.targetX) < 2.6;
      if (
        isMassMasai &&
        fan.role !== 'security' &&
        fan.role !== 'staff' &&
        fan.brawlTimer <= 0 &&
        fan.fallTimer <= 0 &&
        !isMassMasaiLifted &&
        !isRaidClashing &&
        !mgrRaidClashing
      ) {
        const stagger = (((idx * 0.19) % 1) + 1) % 1;
        const raw = elapsed * masaiHz + stagger;
        const hopIdx = Math.floor(raw);
        const u = raw - hopIdx;
        let masaiY = fan.baseY;
        let kneeBend = 0;
        let airT = -1;
        let torsoPitchM = 0;
        let torsoYawM = 0;

        if (u < 0.15) {
          masaiY -= Math.sin((u / 0.15) * Math.PI) * 0.10;
          kneeBend = 0.42;
        } else if (u <= 0.88) {
          airT = (u - 0.15) / 0.73;
          const hopH = 4 * airT * (1 - airT) * (0.76 + (idx % 4) * 0.13);
          masaiY += hopH;
          kneeBend = 0.06 + Math.max(0, 0.5 - Math.abs(airT - 0.5)) * 0.14;
        } else {
          masaiY -= Math.sin(((u - 0.88) / 0.12) * Math.PI) * 0.09;
          kneeBend = 0.38;
        }

        fan.leftLeg.hip.rotation.set(kneeBend * 0.55, 0, 0);
        fan.leftLeg.knee.rotation.set(-kneeBend * 1.1, 0, 0);
        fan.rightLeg.hip.rotation.set(kneeBend * 0.55, 0, 0);
        fan.rightLeg.knee.rotation.set(-kneeBend * 1.1, 0, 0);

        if (airT >= 0) {
          fan.leftLeg.hip.rotation.set(0.08, 0, 0);
          fan.leftLeg.knee.rotation.set(-0.14, 0, 0);
          fan.rightLeg.hip.rotation.set(0.08, 0, 0);
          fan.rightLeg.knee.rotation.set(-0.14, 0, 0);
          const pose = applyPresetMasaiArmPose(fan, hopIdx, airT);
          torsoPitchM = pose.torsoPitch;
          torsoYawM = pose.torsoYaw;
        } else {
          const pose = applyPresetMasaiArmPose(fan, hopIdx, 0);
          torsoPitchM = pose.torsoPitch;
          torsoYawM = pose.torsoYaw;
        }

        const mAlpha = 1 - Math.exp(-6.5 * dt);
        fan.curX += (fan.baseX - fan.curX) * mAlpha;
        fan.curZ += (fan.baseZ - fan.curZ) * mAlpha;
        if (fan.curLiftH > 0.005) fan.curLiftH *= Math.exp(-7.0 * dt);
        fan.torsoPivot.rotation.set(torsoPitchM, torsoYawM, 0);
        if (fan.exactRig) {
          fan.bodyGroup.visible = true;
          fan.exactRig.group.visible = false;
        }
        fan.root.position.set(fan.curX, masaiY, fan.curZ);
        fan.root.rotation.y = 0;
        updateContactShadow(fan.shadowMesh, Math.max(0, masaiY - fan.baseY), fan.root.visible);
        if (masaiY > 0.32) airborneCount++;
        return;
      }

      // 检查是否被玩家动作涟漪传染！
      let contagionType = null;
      if (this.contagion) {
        const dist = Math.hypot(fan.baseX - this.contagion.originX, fan.baseZ - this.contagion.originZ);
        if (dist < 7.5 && this.contagion.age * 10 > dist) {
          contagionType = this.contagion.type;
        }
      }

      if (fan.role === 'frontRail' || fan.role === 'manager') {
        // 最前管理「前管」：态度越凶，マサイ跳跃频次和高度越恐怖！被猴子冲排或玩家摸杆时立刻转身开肘打架！
        const isActiveMgr = fan.role === 'manager' && fan.managerRank < activeMgrCount;
        const raidClashHere =
          this.monkeyRaid?.phase === 'clash' && Math.abs(fan.baseX - this.monkeyRaid.targetX) < 2.6;
        const isBrawling = fan.brawlTimer > 0 || (isActiveMgr && raidClashHere);

        if (isBrawling) {
          const tx = fan.brawlTimer > 0 ? fan.brawlTargetX : this.monkeyRaid.targetX;
          const tz = fan.brawlTimer > 0 ? fan.brawlTargetZ : barrierZ + 1.05;
          const elbowSwing = Math.sin(elapsed * 22 + fan.phase);
          rotY = Math.atan2(tx - x, tz - z) + Math.PI;
          z += 0.14 + Math.abs(elbowSwing) * 0.12;
          y += Math.abs(Math.sin(elapsed * 14 + fan.phase)) * 0.14;
          torsoPitch = -0.28;
          // 凶狠双肘横劈推击姿势！
          fan.leftArm.shoulder.rotation.set(1.25 + elbowSwing * 0.55, 0, -0.82 - Math.max(0, elbowSwing) * 0.35);
          fan.leftArm.elbow.rotation.set(1.65, 0, 0);
          fan.rightArm.shoulder.rotation.set(1.25 - elbowSwing * 0.55, 0, 0.82 + Math.max(0, -elbowSwing) * 0.35);
          fan.rightArm.elbow.rotation.set(1.65, 0, 0);
        } else {
          // ==================== 【最前管理：平日轮流交替马赛 + 丰富手部动作；进入副歌 / 落ちサビ时集体齐跳马赛 / 慢速砸拳！】 ====================
          // 平日（非副歌/非落ちサビ）：按每 3.6 秒轮换的 3 组接力轮班跳马赛，避免永远只有固定那几个人不停跳！
          // 副歌 (isChorus)：全员最前管理同步进入震撼【集体马赛】！
          // 落ちサビ (isOchisabi)：全员最前管理同步进入【集体低频慢速马赛砸拳 / 全力ケチャ】！
          const rotGroup = Math.floor(elapsed / 3.6) % 3;
          const myRotTurn = fan.role === 'manager' && (fan.managerRank % 3 === rotGroup || (this.managerAttitude >= 3 && (fan.managerRank + 1) % 3 === rotGroup));
          const collectiveChorusMasai = isChorus && fan.role === 'manager' && isActiveMgr;
          const collectiveOchiMasai = isOchisabi && isActiveMgr && this.managerAttitude >= 1;
          const isDoingMasai =
            mode === 'live' &&
            (collectiveChorusMasai || collectiveOchiMasai || (!isOchisabi && isActiveMgr && this.managerAttitude >= 1 && myRotTurn));

          let railHop = 0;
          let masaiSquat = 0;
          let masaiAirT = 0;
          let masaiJumpIdx = 0;
          let masaiPhaseKind = 'rail'; // 'rail' | 'straight_hop' | 'pump' | 'point' | 'wave_open' | 'ochi_slam'

          if (isDoingMasai) {
            const jumpFreq = collectiveOchiMasai
              ? 0.68 // 落ちサビ集体低频慢速马赛砸拳！
              : collectiveChorusMasai
              ? [0.95, 1.48, 1.76, 2.02][this.managerAttitude] ?? 1.68
              : [0.8, 1.32, 1.58, 1.82][this.managerAttitude] ?? 1.48;
            const maxJumpH = collectiveOchiMasai
              ? 0.56
              : isActiveMgr
              ? [0.22, 0.62, 0.96, 1.22][this.managerAttitude] ?? 0.86
              : 0.68 * fan.wildFactor;

            // 副歌/落ちサビ集体马赛使用高度齐整的小相位差，气势惊人；平日轮换各具律动！
            const phaseSeed = collectiveChorusMasai || collectiveOchiMasai ? fan.managerRank * 0.08 : fan.phase * 1.3;
            const rawCycle = elapsed * jumpFreq + phaseSeed;
            const jumpIdx = Math.floor(rawCycle);
            masaiJumpIdx = jumpIdx;
            const u = rawCycle - jumpIdx;

            if (u < 0.14) {
              masaiSquat = Math.sin((u / 0.14) * Math.PI) * 0.095;
              masaiPhaseKind = 'rail';
            } else if (u <= 0.91) {
              masaiAirT = (u - 0.14) / 0.77;
              railHop = 4 * masaiAirT * (1 - masaiAirT) * maxJumpH;
              masaiPhaseKind = collectiveOchiMasai ? 'ochi_slam' : 'preset';
            } else {
              masaiSquat = Math.sin(((u - 0.91) / 0.09) * Math.PI) * 0.075;
              masaiPhaseKind = 'rail';
            }
          } else {
            railHop = isOchisabi ? 0.02 : jumpBase * 0.38;
          }

          y += railHop - masaiSquat;

          const kneeBend = masaiSquat > 0.005 ? masaiSquat * 4.8 : railHop > 0.08 ? 0.05 : 0.02;
          fan.leftLeg.hip.rotation.set(kneeBend * 0.55, 0, 0);
          fan.leftLeg.knee.rotation.set(-kneeBend * 1.1, 0, 0);
          fan.rightLeg.hip.rotation.set(kneeBend * 0.55, 0, 0);
          fan.rightLeg.knee.rotation.set(-kneeBend * 1.1, 0, 0);

          const solveRailGripArm = (arm, sideSign, pitch) => {
            const shoulderY = y + 0.84 + 0.48 * Math.cos(pitch);
            const shoulderZ = z + 0.48 * Math.sin(pitch);
            const forward = Math.max(0.08, shoulderZ - barrierZ);
            const down = shoulderY - 1.12;
            const L1 = 0.23;
            const L2 = 0.23;
            const dist = Math.min(L1 + L2 - 0.008, Math.max(0.10, Math.hypot(forward, down)));
            const targetWorld = Math.atan2(forward, down);
            const cosA = Math.max(-1, Math.min(1, (L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist)));
            const cosB = Math.max(-1, Math.min(1, (L1 * L1 + L2 * L2 - dist * dist) / (2 * L1 * L2)));
            arm.shoulder.rotation.set(targetWorld - Math.acos(cosA) - pitch, 0, sideSign * 0.04);
            arm.elbow.rotation.set(Math.PI - Math.acos(cosB), 0, 0);
          };

          if (this.resLookTimer > 0 && Math.abs(fan.baseX - playerPos.x) < 5.0) {
            torsoPitch = -0.14;
            rotY = Math.atan2(playerPos.x - x, playerPos.z - z) + Math.PI * 0.85;
            fan.leftArm.shoulder.rotation.set(0.32, 0, -0.05);
            fan.leftArm.elbow.rotation.set(1.38, 0, 0);
            fan.rightArm.shoulder.rotation.set(2.35 - wave * 0.45, 0, 0.32);
            fan.rightArm.elbow.rotation.set(0.25, 0, 0);
          } else if (isDoingMasai && masaiPhaseKind === 'ochi_slam' && railHop > 0.04) {
            // 落ちサビ集体低频慢跳拳振り下ろし：左手紧握栏杆，右手高举狠狠慢速砸拳！
            torsoPitch = -0.16;
            solveRailGripArm(fan.leftArm, -1, torsoPitch);
            const slam = masaiAirT < 0.48 ? masaiAirT / 0.48 : 1 - ((masaiAirT - 0.48) / 0.52);
            torsoYaw = -0.16 * slam;
            fan.rightArm.shoulder.rotation.set(0.75 + slam * 2.15, 0, 0.14);
            fan.rightArm.elbow.rotation.set(1.1 - slam * 0.72, 0, 0);
          } else if ((isOchisabi && !isDoingMasai) || contagionType === 'kecha') {
            torsoPitch = -0.26;
            const k = Math.sin(elapsed * 14 + fan.phase) * 0.42;
            fan.leftArm.shoulder.rotation.set(1.85 + k, 0, -0.1);
            fan.leftArm.elbow.rotation.set(0.2, 0, 0);
            fan.rightArm.shoulder.rotation.set(1.85 - k, 0, 0.1);
            fan.rightArm.elbow.rotation.set(0.2, 0, 0);
          } else if (isDoingMasai && railHop > 0.06) {
            const masaiTorso = applyPresetMasaiArmPose(fan, masaiJumpIdx, masaiAirT, { keepLeftRailGrip: false });
            torsoPitch = masaiTorso.torsoPitch;
            torsoYaw = masaiTorso.torsoYaw;
          } else if (fan.role === 'frontRail') {
            // 纯良最前粉：绝不发疯跳大马赛！左手乖巧扶栏，右手甜美整齐跟打观演！
            if (isOchisabi || contagionType === 'kecha') {
              // 落ちサビ：前倾柔和全力ケチャ！
              torsoPitch = -0.20;
              solveRailGripArm(fan.leftArm, -1, torsoPitch);
              const k = Math.sin(elapsed * 9.5) * 0.36;
              fan.rightArm.shoulder.rotation.set(1.72 + k, 0, 0.12);
              fan.rightArm.elbow.rotation.set(0.22, 0, 0);
            } else if (isChorus) {
              // 副歌：左手扶栏 + 右手大幅甜美振りコピ摆臂
              torsoPitch = -0.10;
              solveRailGripArm(fan.leftArm, -1, torsoPitch);
              const swayF = Math.sin(beatPhase * Math.PI * 2);
              torsoYaw = swayF * 0.08;
              fan.rightArm.shoulder.rotation.set(2.15 + swayF * 0.42, 0, 0.18 + swayF * 0.38);
              fan.rightArm.elbow.rotation.set(0.28, 0, 0);
            } else {
              // 主歌：左手扶栏 + 右手整齐挥棒打Call 或 胸前拍手
              torsoPitch = -0.12;
              solveRailGripArm(fan.leftArm, -1, torsoPitch);
              if (Math.floor(elapsed / 4 + idx * 0.37) % 2 === 0) {
                const rBeat = Math.max(0, Math.sin(beatPhase * Math.PI * 2));
                fan.rightArm.shoulder.rotation.set(1.35 + rBeat * 1.15, 0, 0.12);
                fan.rightArm.elbow.rotation.set(0.55 - rBeat * 0.35, 0, 0);
              } else {
                const cl = Math.abs(Math.sin(beatPhase * Math.PI * 2));
                fan.rightArm.shoulder.rotation.set(1.28, -0.22, -0.10 + cl * 0.18);
                fan.rightArm.elbow.rotation.set(1.22, 0, 0);
              }
            }
          } else {
            // 轮休前管：左手稳握 1.12m 顶栏，右手随节拍干脆打点 / 指差し / 招手レス乞い。
            const idleGesture = Math.floor(elapsed * 0.45 + idx) % 3;
            torsoPitch = -0.14 + Math.sin(elapsed * 4.2 + fan.phase) * 0.05;
            solveRailGripArm(fan.leftArm, -1, torsoPitch);
            if (idleGesture === 0) {
              // 单手节奏打点
              const rBeat = Math.max(0, Math.sin(beatPhase * Math.PI * 2 + fan.phase * 0.3));
              fan.rightArm.shoulder.rotation.set(1.25 + rBeat * 1.05, 0, 0.12);
              fan.rightArm.elbow.rotation.set(0.75 - rBeat * 0.45, 0, 0);
            } else if (idleGesture === 1) {
              // 舞台方向干脆平指（指差し）
              torsoYaw = -0.14;
              fan.rightArm.shoulder.rotation.set(1.75 + Math.sin(elapsed * 5 + fan.phase) * 0.12, 0, 0.05);
              fan.rightArm.elbow.rotation.set(0.12, 0, 0);
            } else {
              // 高举右手左右招手（レス乞い）
              const wv = Math.sin(elapsed * 14 + fan.phase);
              torsoYaw = -0.10;
              fan.rightArm.shoulder.rotation.set(2.5, 0, 0.22 + wv * 0.34);
              fan.rightArm.elbow.rotation.set(0.3 + Math.abs(wv) * 0.16, 0, 0);
            }
          }
        }
      } else if (fan.role === 'kabeko') {
        // ==================== 【壁子（かべこ）】凶狠(5人) / 死守(10人紧贴前管背后一排死死护杆！) ====================
        // 死守档位：壁子整体再往前紧贴前管背后 (barrierZ + 0.92 / 1.46) 组成铜墙铁壁！
        if (this.managerAttitude >= 3) {
          z = barrierZ + (fan.rank < 5 ? 0.94 : 1.48);
        }
        const raidNear = this.monkeyRaid && (this.monkeyRaid.phase === 'charge' || this.monkeyRaid.phase === 'clash');
        const playerNearWall = !onOwnEntryRailSpot && playerPos.z < z + 1.8 && Math.abs(playerPos.x - fan.baseX) < 1.9;
        let kabekoHorseStance = false;
        if (raidNear) {
          x += (this.monkeyRaid.targetX - x) * 0.42;
          z = barrierZ + 1.02 + (fan.rank % 2) * 0.46;
          rotY = Math.PI + Math.sin(elapsed * 18 + fan.phase) * 0.25;
          const clash = Math.sin(elapsed * 21 + fan.phase);
          y += Math.abs(clash) * 0.14;
          torsoPitch = -0.32;
          fan.leftArm.shoulder.rotation.set(1.22 + clash * 0.55, 0, -0.88);
          fan.leftArm.elbow.rotation.set(1.7, 0, 0);
          fan.rightArm.shoulder.rotation.set(1.22 - clash * 0.55, 0, 0.88);
          fan.rightArm.elbow.rotation.set(1.7, 0, 0);
        } else if (fan.brawlTimer > 0) {
          rotY = Math.atan2(fan.brawlTargetX - x, fan.brawlTargetZ - z) + Math.PI;
          const jab = Math.sin(elapsed * 20 + fan.phase);
          torsoPitch = -0.26;
          fan.leftArm.shoulder.rotation.set(1.25 + jab * 0.5, 0, -0.85);
          fan.leftArm.elbow.rotation.set(1.68, 0, 0);
          fan.rightArm.shoulder.rotation.set(1.25 - jab * 0.5, 0, 0.85);
          fan.rightArm.elbow.rotation.set(1.68, 0, 0);
        } else {
          // 平日护卫防守：不再蹦跳！低重心宽步马步 + 双臂屈肘铜墙铁壁 + 冷静扭腰巡视警戒后排！
          if (playerNearWall && this.managerAttitude >= 2) {
            x += (playerPos.x - x) * (this.managerAttitude >= 3 ? 0.36 : 0.22);
          }
          kabekoHorseStance = true;
          y += Math.abs(Math.sin(beatPhase * Math.PI)) * 0.03;
          torsoPitch = -0.14;
          torsoYaw = Math.sin(elapsed * 1.15 + fan.phase) * 0.24;
          fan.leftLeg.hip.rotation.set(0.24, 0, -0.16);
          fan.leftLeg.knee.rotation.set(-0.42, 0, 0);
          fan.rightLeg.hip.rotation.set(0.24, 0, 0.16);
          fan.rightLeg.knee.rotation.set(-0.42, 0, 0);
          fan.leftArm.shoulder.rotation.set(0.88, 0, -0.64);
          fan.leftArm.elbow.rotation.set(1.48, 0, 0);
          fan.rightArm.shoulder.rotation.set(0.88, 0, 0.64);
          fan.rightArm.elbow.rotation.set(1.48, 0, 0);
        }
        if (!kabekoHorseStance) {
          fan.leftLeg.hip.rotation.set(0, 0, -0.14);
          fan.rightLeg.hip.rotation.set(0, 0, 0.14);
          fan.leftLeg.knee.rotation.set(-0.22, 0, 0);
          fan.rightLeg.knee.rotation.set(-0.22, 0, 0);
        }
      } else if (fan.role === 'monkey' && raidRaidersSet.has(fan) && this.monkeyRaid) {
        // ==================== 【后区猴子暴走冲击最前管理 & 互相肘击！】 ====================
        const raid = this.monkeyRaid;
        const rIdx = raid.raiders.indexOf(fan);
        const spreadX = (rIdx - (raid.raiders.length - 1) * 0.5) * 0.62;
        const goalX = Math.max(-this.venue.floorWidth * 0.42, Math.min(this.venue.floorWidth * 0.42, raid.targetX + spreadX));
        const goalZ = barrierZ + 1.25 + (rIdx % 2) * 0.35;

        if (raid.phase === 'charge') {
          const p = Math.min(1, raid.timer / 1.35);
          x = fan.baseX + (goalX - fan.baseX) * p;
          z = fan.baseZ + (goalZ - fan.baseZ) * p;
          const runS = Math.sin(elapsed * 20 + fan.phase);
          y += Math.abs(runS) * 0.24;
          torsoPitch = -0.38;
          fan.leftLeg.hip.rotation.set(runS * 0.8, 0, 0);
          fan.leftLeg.knee.rotation.set(-Math.max(0, runS) * 1.0, 0, 0);
          fan.rightLeg.hip.rotation.set(-runS * 0.8, 0, 0);
          fan.rightLeg.knee.rotation.set(-Math.max(0, -runS) * 1.0, 0, 0);
          fan.leftArm.shoulder.rotation.set(1.65 + runS * 0.6, 0, -0.45);
          fan.leftArm.elbow.rotation.set(1.25, 0, 0);
          fan.rightArm.shoulder.rotation.set(1.65 - runS * 0.6, 0, 0.45);
          fan.rightArm.elbow.rotation.set(1.25, 0, 0);
        } else if (raid.phase === 'clash') {
          // 贴脸撞击前管＆壁子！双方互相暴力肘击推搡弹开再撞！
          const ram = Math.sin(elapsed * 22 + fan.phase);
          x = goalX + Math.sin(elapsed * 9 + rIdx) * 0.28;
          z = goalZ + Math.sin(elapsed * 14 + rIdx) * 0.22;
          y += Math.abs(ram) * 0.22;
          torsoPitch = -0.35;
          fan.leftArm.shoulder.rotation.set(1.32 + ram * 0.65, 0, -0.88);
          fan.leftArm.elbow.rotation.set(1.68, 0, 0);
          fan.rightArm.shoulder.rotation.set(1.32 - ram * 0.65, 0, 0.88);
          fan.rightArm.elbow.rotation.set(1.68, 0, 0);
          fan.leftLeg.hip.rotation.set(0.35 + ram * 0.35, 0, -0.12);
          fan.rightLeg.hip.rotation.set(0.35 - ram * 0.35, 0, 0.12);
        } else {
          // 被壁子/前管顶飞后退回后区伺机再冲！
          const p = Math.min(1, raid.timer / 1.3);
          x = goalX + (fan.baseX - goalX) * p;
          z = goalZ + (fan.baseZ - goalZ) * p;
          rotY = Math.PI;
          const runS = Math.sin(elapsed * 18 + fan.phase);
          y += Math.abs(runS) * 0.16;
          fan.leftLeg.hip.rotation.set(runS * 0.65, 0, 0);
          fan.rightLeg.hip.rotation.set(-runS * 0.65, 0, 0);
          fan.leftArm.shoulder.rotation.set(1.5, 0, -0.4);
          fan.rightArm.shoulder.rotation.set(1.5, 0, 0.4);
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
        fan.leftArm.elbow.rotation.set(0.55, 0, 0);
        fan.rightArm.elbow.rotation.set(0.55, 0, 0);
        fan.leftLeg.hip.rotation.set(0, 0, 0);
        fan.leftLeg.knee.rotation.set(0, 0, 0);
        fan.rightLeg.hip.rotation.set(0, 0, 0);
        fan.rightLeg.knee.rotation.set(0, 0, 0);

        if (localEvent === 'open_circle') {
          // ==================== 【🌀 开圈清场 3 阶段动画（把人拉开逐渐成圈 → 圈内自由打艺 / 观演！）】 ====================
          const isCircleSeat = (idx % 42) < this.circleMemberCount;
          const seatIdx = idx % Math.max(1, this.circleMemberCount);
          const seatAng = (seatIdx / Math.max(1, this.circleMemberCount)) * Math.PI * 2;
          const targetRingR = isCircleSeat
            ? circleRadius
            : Math.min(this.venue.floorWidth * 0.45, circleRadius + 1.18 + (idx % 3) * 0.44);
          const targetRingAng = isCircleSeat ? seatAng : fan.angle;
          const goalX = Math.max(-this.venue.floorWidth * 0.45, Math.min(this.venue.floorWidth * 0.45, Math.cos(targetRingAng) * targetRingR));
          const goalZ = Math.max(zMin + 1.15, Math.min(zMax - 0.8, pitCenterZ + Math.sin(targetRingAng) * targetRingR));

          if (openCirclePhase === 'parting') {
            // 阶段 ① (0~1.4s): 越靠圆心的人越先被拉开向外小跑退散，呈现波浪式清场！
            const baseDist = Math.hypot(fan.baseX, fan.baseZ - pitCenterZ);
            const waveDelay = Math.min(0.45, (baseDist / 6.5) * 0.45);
            const partP = Math.max(0, Math.min(1, (this.moshElapsed - waveDelay) / 1.05));
            const easeP = 1 - Math.pow(1 - partP, 2.1);
            x = fan.baseX + (goalX - fan.baseX) * easeP;
            z = fan.baseZ + (goalZ - fan.baseZ) * easeP;
            rotY = Math.atan2(goalX - fan.baseX, goalZ - fan.baseZ) + Math.PI;
            const jog = Math.sin(elapsed * 15 + fan.phase);
            y += Math.abs(jog) * 0.22 * (1 - Math.abs(partP - 0.5) * 1.4);
            torsoPitch = -0.18 * (1 - partP * 0.5);
            fan.leftLeg.hip.rotation.x = jog * 0.58;
            fan.rightLeg.hip.rotation.x = -jog * 0.58;
            fan.leftArm.shoulder.rotation.set(1.85 + jog * 0.35, 0, -0.58);
            fan.rightArm.shoulder.rotation.set(1.85 - jog * 0.35, 0, 0.58);
          } else if (openCirclePhase === 'forming') {
            // 阶段 ② (1.4~2.6s): 沿着圆周精准落位，陆续转身面朝圆心举手拍手造势！
            x = goalX;
            z = goalZ;
            rotY = Math.atan2(-x, pitCenterZ - z) + Math.PI;
            const clap = Math.abs(Math.sin(elapsed * 11 + fan.phase));
            y += clap * 0.16;
            torsoPitch = -0.06;
            fan.leftArm.shoulder.rotation.set(2.05 + clap * 0.45, 0.22, -0.22);
            fan.leftArm.elbow.rotation.set(0.65, 0, 0);
            fan.rightArm.shoulder.rotation.set(2.05 + clap * 0.45, -0.22, 0.22);
            fan.rightArm.elbow.rotation.set(0.65, 0, 0);
          } else {
            // 阶段 ③ (2.6s+): 大圈成型！若点选了地下艺/UO转，圈成员全员 1:1 面向圆心同步跟打；否则面向圆心律动欢呼待命！
            x = goalX;
            z = goalZ;
            rotY = Math.atan2(-x, pitCenterZ - z) + Math.PI;
            if (this.circleWotageiMove && isCircleSeat && fan.exactRig) {
              if (WOTAGEI_1TO1_IDS.has(this.circleWotageiMove)) {
                const elapsedW = Math.max(0, (performance.now() - this.circleWotageiStartMs) / 1000);
                const prog = ((elapsedW / Math.max(0.5, this.circleWotageiDur)) + (seatIdx % 4) * 0.012) % 1;
                updateExact12JointWotageiRig(fan.exactRig, this.circleWotageiMove, prog, fan.baseColor);
                usingExactRig = true;
                poseSolvedByIK = true;
              } else {
                const uoAge = Math.max(0, (performance.now() - this.crowdUoSpinStartMs) / 1000);
                updateExactUoSpinRig(fan.exactRig, Math.max(0.5, uoAge), elapsed * 24 + seatIdx * 0.55, elapsed);
                usingExactRig = true;
                poseSolvedByIK = true;
              }
            } else {
              y += Math.abs(Math.sin(beatPhase * Math.PI * 2 + fan.phase * 0.4)) * (isCircleSeat ? 0.20 : 0.14);
              torsoPitch = -0.08;
              fan.leftArm.shoulder.rotation.set(2.15 + wave * 0.55, 0, -0.26);
              fan.rightArm.shoulder.rotation.set(2.15 - wave * 0.55, 0, 0.26);
            }
          }
        } else if (localEvent === 'hardcore_pit') {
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
          const isCircleSeat = (idx % 42) < this.circleMemberCount;
          const dynamicR = Math.max(2.15, Math.min(this.venue.floorWidth * 0.43, 1.95 + this.circleMemberCount * 0.088));
          if (this.circleWotageiMove && isCircleSeat && localEvent !== 'mini_circle') {
            // 1:1 复刻 MygoLivePractice：手动加进圈的成员面向圆心，逐骨精确跟打雷蛇/龙矛/村正/禅蛇 或 胸前握底 UO 滚转！
            const seatIdx = idx % Math.max(1, this.circleMemberCount);
            const seatAng = (seatIdx / Math.max(1, this.circleMemberCount)) * Math.PI * 2;
            x = Math.cos(seatAng) * dynamicR;
            z = Math.max(zMin + 1.1, Math.min(zMax - 0.8, pitCenterZ + Math.sin(seatAng) * dynamicR));
            rotY = Math.atan2(-x, pitCenterZ - z) + Math.PI;
            if (WOTAGEI_1TO1_IDS.has(this.circleWotageiMove) && fan.exactRig) {
              const elapsedW = Math.max(0, (performance.now() - this.circleWotageiStartMs) / 1000);
              const prog = ((elapsedW / Math.max(0.5, this.circleWotageiDur)) + (seatIdx % 4) * 0.012) % 1;
              updateExact12JointWotageiRig(fan.exactRig, this.circleWotageiMove, prog, fan.baseColor);
              usingExactRig = true;
              poseSolvedByIK = true;
            } else if (fan.exactRig) {
              const uoAge = Math.max(0, (performance.now() - this.crowdUoSpinStartMs) / 1000);
              updateExactUoSpinRig(fan.exactRig, Math.max(0.5, uoAge), elapsed * 24 + seatIdx * 0.55, elapsed);
              usingExactRig = true;
              poseSolvedByIK = true;
            }
          } else if (isCircleSeat || localEvent === 'mini_circle') {
            fan.angle += dt * (localEvent === 'mini_circle' ? 2.7 : 3.25) * dir;
            const r = Math.max(2.15, Math.min(this.venue.floorWidth * 0.43, dynamicR + (idx % 2) * 0.35));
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
          } else {
            // 未加进内圈的观众沿外环自动礼让扩开围观助威！
            const outerR = Math.min(this.venue.floorWidth * 0.45, dynamicR + 1.25 + (idx % 3) * 0.45);
            x = Math.cos(fan.angle) * outerR;
            z = Math.max(zMin + 1.1, Math.min(zMax - 0.8, pitCenterZ + Math.sin(fan.angle) * outerR));
            rotY = Math.atan2(-x, pitCenterZ - z) + Math.PI;
            y += Math.abs(Math.sin(elapsed * 10 + fan.phase)) * 0.16;
            fan.leftArm.shoulder.rotation.set(2.15 + wave * 0.4, 0, -0.25);
            fan.rightArm.shoulder.rotation.set(2.15 - wave * 0.4, 0, 0.25);
          }
        } else if (localEvent === 'wall_of_death') {
          // 🧱 开死墙 (Wall of Death) 4 阶段自然渐进：
          // ① parting (0~2.4s): 人海从中央缓缓向左右两侧跑开清场（零瞬移！）
          // ② taunt (2.4~4.5s): 左右列阵对峙煽动，跳跃张力不断升级！
          // ③ charge -> clash (4.5~8.4s): 全速冲锋跨越空地 → 中心暴烈对撞肉搏大爆发！
          // ④ jump (8.4~12.5s): 全场中心狂跳指差し沸腾并自然回流！
          const sideSign = fan.sideTeam || (fan.baseX >= 0 ? 1 : -1);
          const maxWallX = Math.min(this.venue.floorWidth * 0.44, 5.8);
          const wallTargetX = Math.max(-maxWallX, Math.min(maxWallX, sideSign * (3.75 + (idx % 3) * 0.58)));
          if (wodPhase === 'parting') {
            // 中央人群先开始跑向两侧，越往外的人随后跟上，自然如摩西分海！
            const centerDelay = (Math.abs(fan.baseX) / Math.max(2, maxWallX)) * 0.55;
            const partP = Math.max(0, Math.min(1, (this.moshElapsed - centerDelay) / 1.75));
            const easeP = 1 - Math.pow(1 - partP, 2.2);
            x = fan.baseX + (wallTargetX - fan.baseX) * easeP;
            z = Math.max(zMin + 1.4, Math.min(zMax - 0.9, fan.baseZ));
            rotY = partP < 0.85 ? (sideSign > 0 ? -Math.PI * 0.5 : Math.PI * 0.5) : (sideSign < 0 ? -Math.PI * 0.5 : Math.PI * 0.5);
            const runS = Math.sin(elapsed * 15 + fan.phase);
            y += Math.abs(runS) * 0.18 * (partP > 0.02 ? 1 : 0);
            torsoPitch = -0.22;
            fan.leftLeg.hip.rotation.x = runS * 0.55 * (1 - partP * 0.6);
            fan.rightLeg.hip.rotation.x = -runS * 0.55 * (1 - partP * 0.6);
            fan.leftArm.shoulder.rotation.set(1.65 + runS * 0.4, 0, -0.45);
            fan.rightArm.shoulder.rotation.set(1.65 - runS * 0.4, 0, 0.45);
          } else if (wodPhase === 'taunt') {
            // 两侧列阵极限对峙煽动蓄力（频率和高度随倒计时不断升高！）
            const tension = Math.min(1, (this.moshElapsed - 2.4) / 2.1);
            x = wallTargetX;
            z = Math.max(zMin + 1.4, Math.min(zMax - 0.9, fan.baseZ));
            rotY = sideSign < 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
            const freq = 9 + tension * 8;
            y += Math.abs(Math.sin(elapsed * freq + fan.phase)) * (0.14 + tension * 0.24);
            torsoPitch = -0.22 - tension * 0.14;
            const taunt = Math.sin(elapsed * freq + fan.phase);
            fan.leftArm.shoulder.rotation.set(2.05 + taunt * 0.52, 0, -0.28);
            fan.rightArm.shoulder.rotation.set(2.05 - taunt * 0.52, 0, 0.28);
          } else if (wodPhase === 'charge') {
            // 阶段 3A：吹号后全速跨越中央空地猛冲！
            const chP = Math.min(1, (this.moshElapsed - 4.5) / 0.65);
            const easeCh = chP * chP; // 加速冲刺感！
            x = wallTargetX * (1 - easeCh) + sideSign * 0.32 * easeCh;
            z = Math.max(zMin + 1.3, Math.min(zMax - 0.9, fan.baseZ));
            rotY = sideSign < 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
            const sprint = Math.sin(elapsed * 22 + fan.phase);
            y += Math.abs(sprint) * 0.34;
            torsoPitch = -0.48;
            fan.leftLeg.hip.rotation.x = sprint * 0.85;
            fan.rightLeg.hip.rotation.x = -sprint * 0.85;
            fan.leftArm.shoulder.rotation.set(2.15 + sprint * 0.65, 0, -0.5);
            fan.rightArm.shoulder.rotation.set(2.15 - sprint * 0.65, 0, 0.5);
          } else if (wodPhase === 'clash') {
            // 阶段 3B：中心暴烈对撞肉搏大爆发！
            const bounce = Math.abs(Math.sin(elapsed * 5.2 + fan.phase)) * 1.55;
            x = sideSign * (0.26 + bounce);
            z = Math.max(zMin + 1.3, Math.min(zMax - 0.9, fan.baseZ + Math.sin(elapsed * 16 + fan.phase) * 0.72));
            rotY = sideSign < 0 ? -Math.PI * 0.48 : Math.PI * 0.48;
            y += Math.abs(Math.sin(elapsed * 19 + fan.phase)) * 0.56;
            torsoPitch = -0.44;
            const ram = Math.sin(elapsed * 19 + fan.phase);
            fan.leftLeg.hip.rotation.x = ram * 0.74;
            fan.rightLeg.hip.rotation.x = -ram * 0.74;
            fan.leftArm.shoulder.rotation.set(2.6 + ram * 0.58, 0, -0.62);
            fan.rightArm.shoulder.rotation.set(2.6 - ram * 0.58, 0, 0.62);
          } else {
            // 阶段 4：全场中心狂跳指差し余波！
            x = Math.max(-maxWallX, Math.min(maxWallX, fan.baseX * 0.72));
            z = Math.max(zMin + 1.3, Math.min(zMax - 0.9, pitCenterZ + Math.sin(fan.angle) * 2.5));
            rotY = 0;
            y += Math.pow(Math.max(0, Math.sin(elapsed * 7.2 + fan.phase)), 1.3) * 0.85;
            fan.leftArm.shoulder.rotation.set(2.65, 0, -0.3);
            fan.rightArm.shoulder.rotation.set(2.65, 0, 0.3);
          }
        } else if (localEvent === 'center_aiaiai') {
          // 🫶 正宗名古屋式アイアイアイ（真实 2 个八拍 · 6 阶段完整蹲起互动！）：
          // ① open_crouch: 中心开圈推大并压手示意 → 外圈全员蹲下 (しゃがみ)！
          // ② center_point_1: 中心站立双手笔直指天喊「アイアイアイアイ！」（外圈保持蹲姿）
          // ③ ring_rise_1: 外圈齐刷刷起身，双手笔直指天跟喊「アイアイアイアイ！」
          // ④ encore_rush: 全员冲进圆心挤爆，举拳高呼「アンコール！アンコール！」
          // ⑤ push_and_center_2: 圆心推开人群重开大圈（外圈再蹲），中心二次双手指天喊「アイアイアイアイ！」
          // ⑥ ring_rise_2: 外圈二次起身指天齐喊「アイアイアイアイ！」结束两个八拍！
          const isLeader = idx === nagoyaLeaderIdx;
          const dynamicBaseR = Math.max(3.2, Math.min(this.venue.floorWidth * 0.42, 2.55 + this.circleMemberCount * 0.075));
          const baseR = Math.max(dynamicBaseR, Math.min(this.venue.floorWidth * 0.42, fan.radius * 1.05));
          const pointPump = Math.pow(Math.max(0, Math.sin(elapsed * 8.2)), 0.78);
          if (isLeader) {
            // 中心领舞者站在圆心正中央！
            x = nagoyaCx;
            z = nagoyaCz;
            rotY = Math.sin(elapsed * 2.0) * 0.55;
            if (nagoyaPhase === 'open_crouch') {
              // ① 开圈推大 + 双手下压示意周围全员蹲下！
              const press = Math.sin(elapsed * 7.5);
              torsoPitch = -0.18;
              fan.leftArm.shoulder.rotation.set(1.25 + press * 0.35, 0, -0.82);
              fan.leftArm.elbow.rotation.set(0.72, 0, 0);
              fan.rightArm.shoulder.rotation.set(1.25 + press * 0.35, 0, 0.82);
              fan.rightArm.elbow.rotation.set(0.72, 0, 0);
            } else if (nagoyaPhase === 'push_and_center_2' && nagoyaStageT < 0.32) {
              // ⑤ 前半：狠狠双手外推人群重开大圈！
              torsoPitch = -0.26;
              y += 0.14;
              fan.leftArm.shoulder.rotation.set(1.58, 0, -1.25);
              fan.rightArm.shoulder.rotation.set(1.58, 0, 1.25);
            } else if (nagoyaPhase === 'center_point_1' || nagoyaPhase === 'push_and_center_2') {
              // ② & ⑤ 中心站立双手笔直向上指天高喊「アイ！アイ！アイ！アイ！」
              y += pointPump * 0.44;
              torsoPitch = 0.06;
              fan.leftArm.shoulder.rotation.set(3.04 + pointPump * 0.08, 0, -0.10);
              fan.leftArm.elbow.rotation.set(0.04, 0, 0);
              fan.rightArm.shoulder.rotation.set(3.04 + pointPump * 0.08, 0, 0.10);
              fan.rightArm.elbow.rotation.set(0.04, 0, 0);
            } else if (nagoyaPhase === 'encore_rush') {
              // ④ 被人群围住时高举拳头共振喊「アンコール！」
              const pump = Math.pow(Math.max(0, Math.sin(elapsed * 9.0)), 0.85);
              y += pump * 0.38;
              fan.leftArm.shoulder.rotation.set(2.75 + pump * 0.3, 0, -0.22);
              fan.rightArm.shoulder.rotation.set(2.75 + pump * 0.3, 0, 0.22);
            } else {
              // ③ & ⑥ 外圈全员起身指天时，中心微微压低身姿再一起指天！
              y += pointPump * 0.26;
              fan.leftArm.shoulder.rotation.set(2.98, 0, -0.14);
              fan.rightArm.shoulder.rotation.set(2.98, 0, 0.14);
            }
          } else {
            let curR = baseR;
            if (nagoyaPhase === 'encore_rush') {
              curR = 1.05 + (idx % 4) * 0.34; // ④ 全员冲向圆心团团围住！
            } else if (nagoyaPhase === 'push_and_center_2' && nagoyaStageT < 0.35) {
              curR = baseR * 1.18; // ⑤ 被推开散出大圈！
            }
            x = Math.max(-this.venue.floorWidth * 0.45, Math.min(this.venue.floorWidth * 0.45, nagoyaCx + Math.cos(fan.angle) * curR));
            z = Math.max(zMin + 1.2, Math.min(zMax - 0.8, nagoyaCz + Math.sin(fan.angle) * curR));
            rotY = Math.atan2(nagoyaCx - x, nagoyaCz - z) + Math.PI; // 全员面朝圆心！

            if (nagoyaPhase === 'open_crouch' || nagoyaPhase === 'center_point_1' || nagoyaPhase === 'push_and_center_2') {
              // ① ② ⑤：外圈全员齐刷刷深蹲（しゃがむ），低姿聚精会神盯着圆心蓄力！
              const crouchRatio = nagoyaPhase === 'open_crouch'
                ? Math.min(1, nagoyaStageT * 1.45)
                : nagoyaPhase === 'push_and_center_2'
                ? Math.min(1, Math.max(0, (nagoyaStageT - 0.22) * 1.8))
                : 1;
              y += -0.34 * crouchRatio + Math.abs(Math.sin(elapsed * 7 + fan.phase)) * 0.04;
              torsoPitch = -0.36 * crouchRatio;
              fan.leftLeg.hip.rotation.set(1.26 * crouchRatio, 0, -0.12 * crouchRatio);
              fan.leftLeg.knee.rotation.set(-2.14 * crouchRatio, 0, 0);
              fan.rightLeg.hip.rotation.set(1.26 * crouchRatio, 0, 0.12 * crouchRatio);
              fan.rightLeg.knee.rotation.set(-2.14 * crouchRatio, 0, 0);
              fan.leftArm.shoulder.rotation.set(0.95, 0, -0.18);
              fan.leftArm.elbow.rotation.set(0.88, 0, 0);
              fan.rightArm.shoulder.rotation.set(0.95, 0, 0.18);
              fan.rightArm.elbow.rotation.set(0.88, 0, 0);
            } else if (nagoyaPhase === 'ring_rise_1' || nagoyaPhase === 'ring_rise_2') {
              // ③ & ⑥：外圈全体猛然弹射起身，双手笔直向上指天齐喊「アイ！アイ！アイ！アイ！」
              const hop = Math.pow(Math.max(0, Math.sin(elapsed * 8.2 + (idx % 3) * 0.1)), 0.82);
              y += hop * 0.56;
              torsoPitch = 0.05;
              fan.leftArm.shoulder.rotation.set(3.04 + hop * 0.08, 0, -0.10);
              fan.leftArm.elbow.rotation.set(0.04, 0, 0);
              fan.rightArm.shoulder.rotation.set(3.04 + hop * 0.08, 0, 0.10);
              fan.rightArm.elbow.rotation.set(0.04, 0, 0);
            } else {
              // ④ encore_rush：冲向圆心挤成一团，高举双拳齐喊「アンコール！アンコール！」
              const pump = Math.pow(Math.max(0, Math.sin(elapsed * 9.0)), 0.85);
              y += pump * 0.44;
              torsoPitch = -0.18;
              fan.leftArm.shoulder.rotation.set(2.45 + pump * 0.6, 0, -0.18);
              fan.rightArm.shoulder.rotation.set(2.45 + pump * 0.6, 0, 0.18);
            }
          }
        } else if (localEvent === 'katakumi' || contagionType === 'katakumi') {
          // 🤝 肩組み：周围厄介勾肩搭背、双臂横搭左右肩头整齐左右摇摆！
          const sway = Math.sin(beatPhase * Math.PI);
          x += sway * 0.26;
          y += Math.abs(Math.cos(beatPhase * Math.PI)) * 0.1;
          torsoPitch = -0.06;
          fan.leftArm.shoulder.rotation.set(1.38, 0, -1.16);
          fan.leftArm.elbow.rotation.set(0.45, 0, 0);
          fan.rightArm.shoulder.rotation.set(1.38, 0, 1.16);
          fan.rightArm.elbow.rotation.set(0.45, 0, 0);
        } else if (contagionType === 'highfive') {
          // ✋ ハイタッチ：周围同担转身朝你高举手掌击掌欢呼！
          rotY = Math.atan2(playerPos.x - x, playerPos.z - z) + Math.PI;
          const slap = Math.abs(Math.sin(elapsed * 12 + fan.phase));
          y += slap * 0.18;
          fan.rightArm.shoulder.rotation.set(2.35 + slap * 0.45, 0, 0.32);
          fan.leftArm.shoulder.rotation.set(1.65, 0, -0.2);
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
          // 💥 压缩（从后向前波浪式推进 → 持续挤压升温 → 最后猛撞冲击最前大爆发！）
          const spanZ = Math.max(2.0, zMax - zMin);
          // 越靠后排的人 backFrac 越小（0 = 最后排最先开始往前顶，1 = 前排最后被波及挤爆！）
          const backFrac = Math.max(0, Math.min(1, (zMax - fan.baseZ) / spanZ));
          const myWave = Math.max(0, Math.min(1, (compressElapsed - backFrac * 2.15) / 2.05));
          const easeWave = 1 - Math.pow(1 - myWave, 1.8);
          const surgePush = easeWave * (compressPhase === 'front_impact' ? 4.3 : 3.4);
          x = fan.baseX + (playerPos.x * 0.45 - fan.baseX) * (easeWave * 0.34);
          z = Math.max(zMin + 0.88 + (idx % 4) * 0.22, fan.baseZ - surgePush);
          const isImpact = compressPhase === 'front_impact';
          const stride = Math.sin(elapsed * (isImpact ? 16 : 12) + fan.phase);
          y += isImpact
            ? Math.pow(Math.max(0, Math.sin(elapsed * 9.5 + fan.phase)), 1.3) * 0.56
            : myWave > 0.05
            ? Math.abs(stride) * 0.22 * myWave
            : jumpBase * 0.8;
          torsoPitch = -0.14 - easeWave * (isImpact ? 0.34 : 0.24);
          if (myWave > 0.05 && !isImpact) {
            fan.leftLeg.hip.rotation.x = stride * 0.55;
            fan.rightLeg.hip.rotation.x = -stride * 0.55;
          }
          fan.leftArm.shoulder.rotation.set(1.65 + easeWave * 0.95 + wave * 0.4, 0, -0.22);
          fan.rightArm.shoulder.rotation.set(1.65 + easeWave * 0.95 - wave * 0.4, 0, 0.22);
        } else if (localEvent === 'twostep') {
          x += Math.sin(beatPhase * Math.PI * 2) * 0.56;
          y += Math.abs(Math.cos(beatPhase * Math.PI * 2)) * 0.22;
          fan.leftArm.shoulder.rotation.set(1.95 + wave * 0.4, 0, -0.2);
          fan.rightArm.shoulder.rotation.set(1.95 - wave * 0.4, 0, 0.2);
        } else if (fan.fallTimer > 0) {
          // 💥 起飞底座被壁子肘翻 → 起飞者高空被迫翻滚坠落落地！
          fan.liftPhase = null;
          fan.liftClimbElapsed = 0;
          fan.liftProgress = 0;
          fan.fallTimer = Math.max(0, fan.fallTimer - dt);
          const fp = 1 - fan.fallTimer / 0.85;
          const fallY = Math.max(0, (fan.fallStartY || 1.56) * (1 - fp * fp));
          fan.curLiftH = fallY;
          y += fallY;
          z += fp * 1.15;
          torsoPitch = 0.72 * Math.sin(fp * Math.PI);
          fan.leftArm.shoulder.rotation.set(2.3, 0, -1.05);
          fan.rightArm.shoulder.rotation.set(2.3, 0, 1.05);
          fan.leftLeg.hip.rotation.set(-0.45, 0, -0.22);
          fan.rightLeg.hip.rotation.set(0.35, 0, 0.22);
          if (fan.fallTimer <= 0.02) {
            this.onCrowdClashPos?.({ x: fan.curX, y: 0.12, z: fan.curZ }, '#ef4444');
          }
        } else if (
          (this.massLiftTimer > 0 && this.massLiftSet.has(idx)) ||
          (localEvent === 'multi_lift' && this.autoEvent?.liftSet?.has(idx)) ||
          (isWildFloor && isOchisabi && this.autoLiftEnabled && (idx === 14 || idx === 20))
        ) {
          // 🙌 全体起飞 / 多点起飞 / 落ちサビ起飞：偶数=双人托脚笔直站立，奇数=单人骑肩屈膝（两种真实风格同框不混用！）
          fan.liftStyle = (idx % 2 === 0) ? 'two_base_stand' : 'one_base_ride';
          const fullLiftH = fan.liftStyle === 'two_base_stand' ? 1.52 : 0.58;
          let targetLift = fullLiftH;
          let liftPhase = 'riding';
          let liftProgress = 1;
          let liftSpeedZ = 0;
          let isGathering = false;
          let launchStart = 0;
          const isMassLiftFan = this.massLiftTimer > 0 && this.massLiftSet.has(idx);
          const isMultiLiftFan = localEvent === 'multi_lift' && this.autoEvent?.liftSet?.has(idx);
          if (isMassLiftFan) {
            const rank = this.massLiftRank.get(idx) ?? 0;
            launchStart = 1.05 + rank * 0.30;
            const launchEnd = this.massLiftDuration - 1.7 + (rank % 3) * 0.22;
            const t = this.massLiftElapsed;
            if (t < launchStart) {
              isGathering = true;
              liftPhase = 'gather';
              liftProgress = Math.min(1, t / Math.max(0.3, launchStart));
              targetLift = 0;
              y -= Math.sin(fan.liftProgress * Math.PI) * 0.20;
            } else if (t < launchStart + 0.65) {
              const up = (t - launchStart) / 0.65;
              liftPhase = 'climb';
              liftProgress = up;
              targetLift = fullLiftH * (1 - Math.pow(1 - up, 2.5));
            } else if (t < launchEnd) {
              liftPhase = 'riding';
              liftProgress = 1;
              targetLift = fullLiftH + Math.sin(elapsed * 6.5 + fan.phase) * 0.05;
              // 前排 3 名起飞厄介试探性向前推进（较慢的真实负重步速 0.42m/s），若开启壁子(态度>=2)则会被壁子肘翻底座强制坠落！
              if (rank >= 7) {
                z = Math.max(barrierZ + 1.32, fan.baseZ - (t - (launchStart + 0.65)) * 0.42);
              }
            } else {
              const dn = Math.min(1, (t - launchEnd) / 0.72);
              liftPhase = 'descend';
              liftProgress = 1 - dn;
              targetLift = fullLiftH * (1 - dn * dn);
            }
          } else {
            // 多点起飞 / 落ちサビ起飞：用 liftClimbElapsed 从 0 累加到 0.65 完成爬背攀登
            fan.liftClimbElapsed = (fan.liftClimbElapsed || 0) + dt;
            const climbT = fan.liftClimbElapsed;
            if (climbT < 0.65) {
              const up = Math.min(1, climbT / 0.65);
              liftPhase = 'climb';
              liftProgress = up;
              targetLift = fullLiftH * (1 - Math.pow(1 - up, 2.5));
            } else {
              liftPhase = 'riding';
              liftProgress = 1;
              targetLift = fullLiftH + Math.sin(elapsed * 6.5 + fan.phase) * 0.05;
            }
          }
          fan.liftPhase = liftPhase;
          fan.liftProgress = liftProgress;
          fan.liftSpeedZ = liftSpeedZ;
          fan.curLiftH = (fan.curLiftH || 0) + (targetLift - (fan.curLiftH || 0)) * (1 - Math.exp(-8.5 * dt));

          // 检查起飞底座是否冲撞到壁子防线 → 被壁子肘击底座触发起飞者被迫坠落！
          if (!isGathering && fan.curLiftH > 0.42 && this.managerAttitude >= 2 && this.npcLiftFallCd <= 0 && fan.curZ < barrierZ + 2.25) {
            const blocker = this.kabekoList.find((kb) => kb.root.visible && Math.hypot(kb.curX - fan.curX, kb.curZ - fan.curZ) < 1.85);
            if (blocker) {
              blocker.brawlTimer = 1.35;
              blocker.brawlTargetX = fan.curX;
              blocker.brawlTargetZ = fan.curZ;
              fan.fallTimer = 0.85;
              fan.fallStartY = fan.curLiftH;
              fan.velZ += 3.8;
              this.npcLiftFallCd = 4.2;
              this.onCrowdClashPos?.({ x: fan.curX, y: 1.05, z: fan.curZ }, '#f97316');
              this.onFrontBrawl?.({
                kind: 'npc_lift_fall',
                brand: fan.shirtBrand || '宴',
                pos: { x: fan.curX, y: 1.25, z: fan.curZ },
              });
            }
          }

          y += fan.curLiftH;
          if (liftPhase === 'gather') {
            torsoPitch = -0.28;
            fan.leftLeg.hip.rotation.set(0.58, 0, 0);
            fan.leftLeg.knee.rotation.set(-1.05, 0, 0);
            fan.rightLeg.hip.rotation.set(0.58, 0, 0);
            fan.rightLeg.knee.rotation.set(-1.05, 0, 0);
            fan.leftArm.shoulder.rotation.set(1.35, 0, -0.65);
            fan.leftArm.elbow.rotation.set(0.65, 0, 0);
            fan.rightArm.shoulder.rotation.set(1.35, 0, 0.65);
            fan.rightArm.elbow.rotation.set(0.65, 0, 0);
          } else if (liftPhase === 'climb') {
            // 真实爬背姿态：躯干前倾、双臂向下按撑底座肩头、双腿交替高抬膝踩蹬上肩
            const up = Math.max(0, Math.min(1, liftProgress));
            torsoPitch = -0.38 * (1 - up * 0.72);
            fan.leftArm.shoulder.rotation.set(1.15 + up * 1.42, 0, -0.28);
            fan.leftArm.elbow.rotation.set(0.92 - up * 0.42, 0, 0);
            fan.rightArm.shoulder.rotation.set(1.15 + up * 1.42, 0, 0.28);
            fan.rightArm.elbow.rotation.set(0.92 - up * 0.42, 0, 0);
            const stepUp = Math.sin(up * Math.PI);
            if (fan.liftStyle === 'two_base_stand') {
              fan.leftLeg.hip.rotation.set(1.15 * stepUp + 0.03 * up, 0, -0.11 * up);
              fan.leftLeg.knee.rotation.set(-1.55 * stepUp - 0.05 * up, 0, 0);
              fan.rightLeg.hip.rotation.set(0.45 * (1 - up) + 0.03 * up, 0, 0.11 * up);
              fan.rightLeg.knee.rotation.set(-0.75 * (1 - up) - 0.05 * up, 0, 0);
            } else {
              fan.leftLeg.hip.rotation.set(1.25 * stepUp + 0.88 * up, 0, 0);
              fan.leftLeg.knee.rotation.set(-1.65 * stepUp - 1.32 * up, 0, 0);
              fan.rightLeg.hip.rotation.set(0.72 * up + 0.35 * (1 - up), 0, 0);
              fan.rightLeg.knee.rotation.set(-1.18 * up - 0.55 * (1 - up), 0, 0);
            }
          } else if (liftPhase === 'riding') {
            torsoPitch = fan.liftStyle === 'two_base_stand' ? 0 : -0.06;
            if (fan.liftStyle === 'two_base_stand') {
              // 双人托脚 = 笔直站立（严禁屈膝悬空坐着！）
              fan.leftLeg.hip.rotation.set(0.03, 0, -0.11);
              fan.leftLeg.knee.rotation.set(-0.05, 0, 0);
              fan.rightLeg.hip.rotation.set(0.03, 0, 0.11);
              fan.rightLeg.knee.rotation.set(-0.05, 0, 0);
            } else {
              // 单人骑肩 = 屈膝骑跨底座双肩！
              fan.leftLeg.hip.rotation.set(0.88, 0, -0.22);
              fan.leftLeg.knee.rotation.set(-1.32, 0, 0);
              fan.rightLeg.hip.rotation.set(0.88, 0, 0.22);
              fan.rightLeg.knee.rotation.set(-1.32, 0, 0);
            }
            const callWave = Math.sin(elapsed * 11 + fan.phase) * 0.28;
            fan.leftArm.shoulder.rotation.set(2.55 + callWave, 0, -0.42);
            fan.leftArm.elbow.rotation.set(0.48, 0, 0);
            fan.rightArm.shoulder.rotation.set(2.55 - callWave, 0, 0.42);
            fan.rightArm.elbow.rotation.set(0.48, 0, 0);
          } else {
            // descend：双腿随 liftProgress 平滑从当前风格姿态伸直落地，双臂放下微屈
            const remain = Math.max(0, Math.min(1, liftProgress));
            const standStyle = fan.liftStyle === 'two_base_stand';
            torsoPitch = 0.06 * (1 - remain) - 0.06 * remain;
            const hipT = standStyle ? 0.03 : 0.88;
            const kneeT = standStyle ? -0.05 : -1.32;
            const rollT = standStyle ? 0.11 : 0.22;
            const legHip = hipT * remain + 0.06 * (1 - remain);
            const legKnee = kneeT * remain - 0.06 * (1 - remain);
            fan.leftLeg.hip.rotation.set(legHip, 0, -rollT * remain);
            fan.leftLeg.knee.rotation.set(legKnee, 0, 0);
            fan.rightLeg.hip.rotation.set(legHip, 0, rollT * remain);
            fan.rightLeg.knee.rotation.set(legKnee, 0, 0);
            const armSh = 2.55 * remain + 0.85 * (1 - remain);
            const armEl = 0.48 * remain + 0.35 * (1 - remain);
            fan.leftArm.shoulder.rotation.set(armSh, 0, -0.42 * remain - 0.2 * (1 - remain));
            fan.leftArm.elbow.rotation.set(armEl, 0, 0);
            fan.rightArm.shoulder.rotation.set(armSh, 0, 0.42 * remain + 0.2 * (1 - remain));
            fan.rightArm.elbow.rotation.set(armEl, 0, 0);
          }
        } else if (this.crowdUoSpinTimer > 0 && (fan.role === 'monkey' || fan.role === 'runner') && fan.exactRig) {
          // 🔥 玩家按 T 开大闪转圈后：30 名「宴 / 空」厄介(猴子)与跑圈团同步 1:1 握大闪底部在胸前高速交替滚转 + 橙红光轮！
          // 前 8 名顺势往前中区靠拢（即使在舞台侧拍 / 三人称 / 正面也能一眼看见满场猴子挥转橙红大闪光轮！）
          if (fan.role === 'monkey' && idx % 2 === 0) {
            z = Math.max(zMin + 1.55, Math.min(fan.baseZ, zMin + 2.35 + (idx % 4) * 0.65));
          }
          const uoAge = Math.max(0, (performance.now() - this.crowdUoSpinStartMs) / 1000);
          updateExactUoSpinRig(fan.exactRig, uoAge, elapsed * 25.5 + fan.phase * 2.0, elapsed);
          usingExactRig = true;
          poseSolvedByIK = true;
        } else if (isOchisabi || localEvent === 'kecha_wave') {
          // 落ちサビ：精细区分狂热猴子/厄介与纯良 Ota！
          if (fan.role === 'monkey' || fan.role === 'runner') {
            torsoPitch = -0.32;
            const k = Math.sin(elapsed * 15 + fan.phase) * 0.55;
            fan.leftArm.shoulder.rotation.set(2.05 + k, 0, -0.14);
            fan.leftArm.elbow.rotation.set(0.58, 0, 0);
            fan.rightArm.shoulder.rotation.set(2.05 - k, 0, 0.14);
            fan.rightArm.elbow.rotation.set(0.58, 0, 0);
          } else {
            torsoPitch = -0.18;
            const k = Math.sin(elapsed * 9.5) * 0.36;
            fan.leftArm.shoulder.rotation.set(1.72 + k, 0, -0.15);
            fan.leftArm.elbow.rotation.set(0.62, 0, 0);
            fan.rightArm.shoulder.rotation.set(1.72 - k, 0, 0.15);
            fan.rightArm.elbow.rotation.set(0.62, 0, 0);
          }
        } else if (fan.role === 'monkey' || fan.role === 'runner') {
          if (isChorus || localEvent === 'wild_masai') {
            // 副歌/野马赛：严格按当前 BPM 错落起跳，滞空调用两拍标准马赛（先上甩再前指）！
            const stagger = (((idx * 0.23) % 1) + 1) % 1;
            const raw = elapsed * masaiHz + stagger;
            const hopIdx = Math.floor(raw);
            const u = raw - hopIdx;
            if (u < 0.15) {
              y -= Math.sin((u / 0.15) * Math.PI) * 0.10;
            } else if (u <= 0.88) {
              const airT = (u - 0.15) / 0.73;
              y += 4 * airT * (1 - airT) * (0.72 + (idx % 4) * 0.12);
              const pose = applyPresetMasaiArmPose(fan, hopIdx, airT);
              torsoPitch = pose.torsoPitch;
              torsoYaw = pose.torsoYaw;
            } else {
              y -= Math.sin(((u - 0.88) / 0.12) * Math.PI) * 0.09;
            }
          } else {
            // 平日（主歌）：高能量大幅蹦跳 + 双臂高举甩毛巾/挥拳打Call
            y += jumpBase * 1.38;
            fan.leftArm.shoulder.rotation.set(2.28 + wave * 0.68, 0, -0.32);
            fan.rightArm.shoulder.rotation.set(2.28 - wave * 0.68, 0, 0.32);
          }
        } else if (fan.role === 'fan') {
          if (isChorus || localEvent === 'furicopy_wave') {
            // 副歌：整齐划一王道振りコピ左右对称摆臂挥舞 + 元气小跳
            const sway = Math.sin(beatPhase * Math.PI * 2);
            fan.leftArm.shoulder.rotation.set(2.1 + sway * 0.38, 0, -0.35 + sway * 0.32);
            fan.rightArm.shoulder.rotation.set(2.1 - sway * 0.38, 0, 0.35 + sway * 0.32);
            if (localEvent === 'oshijump' || contagionType === 'oshijump') {
              y += jumpBase * 2.3;
            } else {
              y += jumpBase * 0.55;
            }
          } else if (Math.floor(elapsed / 4) % 2 === 0) {
            // 主歌常规：胸前整齐 PPPH 拍手
            const cl = Math.abs(Math.sin(beatPhase * Math.PI * 2));
            fan.leftArm.shoulder.rotation.set(1.28, 0.26, 0.28 - cl * 0.22);
            fan.leftArm.elbow.rotation.set(1.22, 0, 0);
            fan.rightArm.shoulder.rotation.set(1.28, -0.26, -0.28 + cl * 0.22);
            fan.rightArm.elbow.rotation.set(1.22, 0, 0);
          } else {
            // 主歌常规：右手标准挥棒打Call + 轻快小垫步
            y += jumpBase * 0.65;
            const rBeat = Math.max(0, Math.sin(beatPhase * Math.PI * 2));
            fan.leftArm.shoulder.rotation.set(0.55, 0, -0.22);
            fan.rightArm.shoulder.rotation.set(1.35 + rBeat * 1.15, 0, 0.14);
            fan.rightArm.elbow.rotation.set(0.82 - rBeat * 0.32, 0, 0);
          }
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
      const targetX = Math.max(-halfFloorW, Math.min(halfFloorW, x + fan.pushX));
      const targetZ = Math.max(minFanZ, Math.min(zMax - 0.4, z + (fan.role === 'frontRail' || fan.role === 'manager' ? Math.max(0, fan.pushZ * 0.35) : fan.pushZ)));

      // 全局防瞬移平滑插值：让所有人海走位、分海、压缩、开圈、回位都自然跑动过渡，绝不突兀瞬移！
      const isFrontAnchor = fan.role === 'frontRail' || fan.role === 'manager';
      if (isFrontAnchor) {
        fan.curX = targetX;
        fan.curZ = targetZ;
      } else {
        const followRate =
          this.crowdMode === 'center_aiaiai'
            ? 11.5
            : wodPhase === 'charge' || wodPhase === 'clash'
            ? 8.5
            : openCirclePhase === 'parting'
            ? 3.4
            : openCirclePhase === 'forming'
            ? 5.2
            : wodPhase === 'parting' || isCompressActive
            ? 3.6
            : 5.4;
        const alpha = 1 - Math.exp(-followRate * dt);
        fan.curX += (targetX - fan.curX) * alpha;
        fan.curZ += (targetZ - fan.curZ) * alpha;
      }
      // 不再处于起飞态或正在坠落时：重置爬背/骑肩状态机
      const isLiftActiveNow =
        (this.massLiftTimer > 0 && this.massLiftSet.has(idx)) ||
        (activeEventType === 'multi_lift' && this.autoEvent?.liftSet?.has(idx)) ||
        (isWildFloor && isOchisabi && this.autoLiftEnabled && (idx === 14 || idx === 20));
      if (!isLiftActiveNow || fan.fallTimer > 0) {
        fan.liftClimbElapsed = 0;
        fan.liftPhase = null;
        fan.liftProgress = 0;
        fan.liftSpeedZ = 0;
        fan.liftRideDist = 0;
      }
      // 未处于起飞态的观众平滑回落高度（杜绝起飞结束瞬间瞬移落地！）
      if (fan.curLiftH > 0.005 && !(this.massLiftTimer > 0 && this.massLiftSet.has(idx)) && !(activeEventType === 'multi_lift' && this.autoEvent?.liftSet?.has(idx))) {
        fan.curLiftH *= Math.exp(-7.0 * dt);
        y += fan.curLiftH;
        if (fan.curLiftH <= 0.08 && !isLiftActiveNow) {
          fan.liftPhase = null;
          fan.liftClimbElapsed = 0;
          fan.liftProgress = 0;
        }
      }
      x = fan.curX;
      z = fan.curZ;

      // 被开肘推开 / 莫什挨拳击中时产生明显踉跄后仰与张臂受击反馈！
      let stumbleRoll = 0;
      if (fan.hitStunTimer > 0) {
        fan.hitStunTimer = Math.max(0, fan.hitStunTimer - dt);
        const hs = Math.sin(Math.min(1, fan.hitStunTimer / 0.65) * Math.PI);
        stumbleRoll = -(fan.stumbleDir || 1) * 0.42 * hs;
        torsoPitch += 0.52 * hs;
        usingExactRig = false;
        fan.leftArm.shoulder.rotation.set(1.95, 0, -1.05 * hs);
        fan.rightArm.shoulder.rotation.set(1.95, 0, 1.05 * hs);
      } else if (fan.stumbleTimer > 0) {
        const st = Math.sin(Math.min(1, fan.stumbleTimer / 0.85) * Math.PI);
        stumbleRoll = -fan.stumbleDir * 0.34 * st;
        torsoPitch += 0.24 * st;
        fan.leftArm.shoulder.rotation.set(1.65, 0, -0.85 * st);
        fan.rightArm.shoulder.rotation.set(1.65, 0, 0.85 * st);
      }

      // 周围观众动态“抬头伸手接托 & 传接”任何冲浪者（玩家 OR 任意 NPC 冲浪者）
      if (
        activeSurfers.length > 0 &&
        fan.role !== 'security' &&
        !fan.caughtByGuard &&
        !usingExactRig &&
        !(fan.brawlTimer > 0) &&
        (fan.curLiftH || 0) <= 0.25 &&
        (fan.fallTimer || 0) <= 0
      ) {
        let nearestSurfer = null;
        let bestDSurf = 1e9;
        for (let ai = 0; ai < activeSurfers.length; ai++) {
          const as = activeSurfers[ai];
          const dS = Math.hypot(as.x - x, as.z - z);
          if (dS < bestDSurf) {
            bestDSurf = dS;
            nearestSurfer = as;
          }
        }
        if (nearestSurfer && bestDSurf < 1.95) {
          const dSurf = bestDSurf;
          const w = Math.max(0, Math.min(1, 1 - (dSurf - 0.75) / 1.2));
          rotY = Math.atan2(nearestSurfer.x - x, nearestSurfer.z - z) + Math.PI;
          torsoPitch = 0.14 * w;
          if (dSurf < 0.95) {
            y = Math.max(0, y - 0.11 * w);
            fan.leftLeg.hip.rotation.x = 0.34 * w;
            fan.leftLeg.knee.rotation.x = -0.64 * w;
            fan.rightLeg.hip.rotation.x = 0.34 * w;
            fan.rightLeg.knee.rotation.x = -0.64 * w;
          }
          const pushL = Math.sin(elapsed * 13.5 + fan.phase);
          const pushR = Math.sin(elapsed * 13.5 + fan.phase + 2.2);
          fan.leftArm.shoulder.rotation.set(2.68 + pushL * 0.26, 0, -0.22);
          fan.leftArm.elbow.rotation.set(0.32 - pushL * 0.14, 0, 0);
          fan.rightArm.shoulder.rotation.set(2.68 + pushR * 0.26, 0, 0.22);
          fan.rightArm.elbow.rotation.set(0.32 - pushR * 0.14, 0, 0);
        }
      }

      // 玩家站上舞台边缘准备跳水时，前中排观众兴奋抬头高举双臂迎候
      if (
        playerSpecialPose &&
        (playerSpecialPose.type === 'stage_climb' || playerSpecialPose.type === 'stage_edge') &&
        z < zMin + 5.6 &&
        Math.abs(x - playerPos.x) < 4.8 &&
        !['security', 'kabeko', 'staff', 'manager', 'frontRail'].includes(fan.role) &&
        !fan.caughtByGuard &&
        !(fan.brawlTimer > 0) &&
        (fan.curLiftH || 0) <= 0.25 &&
        !fan.liftPhase &&
        (fan.fallTimer || 0) <= 0
      ) {
        usingExactRig = false;
        poseSolvedByIK = false;
        rotY = Math.atan2(playerPos.x - x, playerPos.z - z) + Math.PI;
        torsoPitch = -0.12;
        const cheerWave = Math.sin(elapsed * 12 + fan.phase);
        y += Math.abs(Math.sin(elapsed * 9 + fan.phase)) * 0.06;
        fan.leftArm.shoulder.rotation.set(2.65 + cheerWave * 0.22, 0, -0.24);
        fan.leftArm.elbow.rotation.set(0.35, 0, 0);
        fan.rightArm.shoulder.rotation.set(2.65 - cheerWave * 0.22, 0, 0.24);
        fan.rightArm.elbow.rotation.set(0.35, 0, 0);
      }

      if (fan.exactRig) {
        fan.bodyGroup.visible = !usingExactRig;
        fan.exactRig.group.visible = usingExactRig;
      }

      // UO 大闪变色同步（玩家按 T 转圈时，「宴 / 空」厄介全体双大闪爆亮！）
      const isMonkeyUoSpin = this.crowdUoSpinTimer > 0 && (fan.role === 'monkey' || fan.role === 'runner');
      const useUO = isMonkeyUoSpin || contagionType === 'uo' || (isOchisabi && idx % 3 === 0);
      if (fan.leftArm.stickMat) fan.leftArm.stickMat.color.copy(useUO ? uoOrange : fan.baseColor);
      if (fan.rightArm.stickMat) fan.rightArm.stickMat.color.copy(useUO ? uoOrange : fan.baseColor);

      if (!poseSolvedByIK) {
        fan.torsoPivot.rotation.set(torsoPitch, torsoYaw, stumbleRoll);
      }
      fan.root.position.set(x, y, z);
      fan.root.rotation.y = rotY;
      updateContactShadow(
        fan.shadowMesh,
        Math.max(0, y - fan.baseY),
        fan.root.visible && !fan.caughtByGuard && (fan.curLiftH || 0) <= 0.32
      );
      if (y > 0.32) airborneCount++;
      if (y > 0.50 && fan.liftPhase) liftedCount++;
      else if (y > 1.1) liftedCount++;
    });

    // ==================== 4.5 自主多点起飞 / 全体起飞 NPC 的 2 人扛肩底座持久一对一绑定 ====================
    // 1) 清理已失效的绑定
    for (const pair of this.npcLiftBasePairs) {
      const owner = pair.ownerFan;
      if (
        owner &&
        (!owner.root.visible || owner.fallTimer > 0 || owner.caughtByGuard || (!owner.liftPhase && (owner.curLiftH || 0) <= 0.08))
      ) {
        owner.liftPairIdx = -1;
        pair.ownerFan = null;
      }
    }
    // 2) 给尚未分配底座的新起飞者绑定一个空闲 pair
    for (let i = 0; i < this.heroFans.length; i++) {
      const f = this.heroFans[i];
      if (f.liftPairIdx >= 0) continue;
      if (!f.root.visible || f.fallTimer > 0 || f.caughtByGuard) continue;
      if (!(f.liftPhase || (f.curLiftH || 0) > 0.12)) continue;
      const pIdx = this.npcLiftBasePairs.findIndex((p) => p.ownerFan === null);
      if (pIdx < 0) break;
      const pair = this.npcLiftBasePairs[pIdx];
      pair.ownerFan = f;
      f.liftPairIdx = pIdx;
      pair.curX = f.curX;
      pair.curZ = f.curZ;
      pair.prevX = f.curX;
      pair.prevZ = f.curZ;
    }
    // 3) 逐组更新每个持久绑定底座
    this.npcLiftBasePairs.forEach((pair) => {
      const fan = pair.ownerFan;
      if (!fan) {
        pair.baseL.root.visible = false;
        pair.baseR.root.visible = false;
        return;
      }
      const moveDist = Math.hypot(fan.curX - pair.prevX, fan.curZ - pair.prevZ);
      const groundSpeed = moveDist / Math.max(0.008, dt);
      pair.prevX = fan.curX;
      pair.prevZ = fan.curZ;

      const isRide = fan.liftStyle === 'one_base_ride';
      const phase = fan.liftPhase || 'riding';
      let torsoPitch = 0;
      let shoulderX = isRide ? 1.95 : 2.74;
      let elbowX = isRide ? 0.88 : 0.36;
      let leftHip = 0;
      let leftKnee = 0;
      let rightHip = 0;
      let rightKnee = 0;
      let bob = 0;
      if (phase === 'gather') {
        // 深蹲蓄力等待起飞者爬背
        torsoPitch = -0.26;
        shoulderX = 1.45;
        elbowX = 0.72;
        leftHip = 0.72;
        rightHip = 0.72;
        leftKnee = -1.25;
        rightKnee = -1.25;
      } else if (phase === 'climb') {
        // 随爬背进度从深蹲发力挺直，双臂由 1.55 发力上托至 2.72
        const squat = 1 - Math.max(0, Math.min(1, fan.liftProgress || 0));
        torsoPitch = -0.24 * squat;
        const targetShoulder = isRide ? 1.95 : 2.74;
        shoulderX = 1.55 + (targetShoulder - 1.55) * (1 - squat);
        elbowX = isRide ? 0.88 : 0.36;
        leftHip = 0.72 * squat;
        rightHip = 0.72 * squat;
        leftKnee = -1.25 * squat;
        rightKnee = -1.25 * squat;
      } else {
        // riding / descend：单人骑肩握紧小腿 / 双人站立高举托住双脚
        torsoPitch = 0;
        shoulderX = isRide ? 1.95 : 2.74;
        elbowX = isRide ? 0.88 : 0.36;
        if (groundSpeed > 0.08) {
          pair.walkPhase = (pair.walkPhase || 0) + dt * Math.min(9.5, 4.5 + groundSpeed * 5.0);
          const stride = Math.sin(pair.walkPhase) * Math.min(0.42, groundSpeed * 0.45);
          leftHip = stride;
          leftKnee = -Math.max(0, stride) * 0.55;
          rightHip = -stride;
          rightKnee = -Math.max(0, -stride) * 0.55;
          bob = Math.abs(stride) * 0.05;
        } else {
          // 静止时双腿扎稳马步不动
          leftHip = 0.14;
          rightHip = 0.14;
          leftKnee = -0.24;
          rightKnee = -0.24;
          bob = 0;
        }
      }

      const yaw = fan.root.rotation.y;
      const placeBase = (base, side, armRoll = 0.18) => {
        base.root.visible = true;
        base.root.position.set(fan.curX + side, bob, fan.curZ + 0.04);
        base.root.rotation.set(0, yaw, 0);
        base.torsoPivot.rotation.set(torsoPitch, 0, 0);
        base.leftArm.shoulder.rotation.set(shoulderX, 0, -armRoll);
        base.leftArm.elbow.rotation.set(elbowX, 0, 0);
        base.rightArm.shoulder.rotation.set(shoulderX, 0, armRoll);
        base.rightArm.elbow.rotation.set(elbowX, 0, 0);
        base.leftLeg.hip.rotation.set(leftHip, 0, 0);
        base.leftLeg.knee.rotation.set(leftKnee, 0, 0);
        base.rightLeg.hip.rotation.set(rightHip, 0, 0);
        base.rightLeg.knee.rotation.set(rightKnee, 0, 0);
        updateContactShadow(base.shadowMesh, bob, true);
      };
      if (isRide) {
        pair.baseR.root.visible = false;
        placeBase(pair.baseL, 0, 0.22);
      } else {
        placeBase(pair.baseL, -0.34, 0.18);
        placeBase(pair.baseR, 0.34, 0.18);
      }

      // 起飞者高度随底座负重步态微起伏耦合
      fan.root.position.y += bob;
      // 高空时隐藏起飞者自身接地影，由底座阴影主导
      if ((fan.curLiftH || 0) > 0.55) fan.shadowMesh.visible = false;
    });

    // ==================== 5. 更新 6-Part InstancedMesh 观众海 ====================
    const activeCount = Math.floor(this.maxCount * this.density);
    this.legsInst.count = activeCount;
    this.torsoInst.count = activeCount;
    this.headInst.count = activeCount;
    this.hairInst.count = activeCount;
    this.leftArmInst.count = activeCount;
    this.rightArmInst.count = activeCount;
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
      let isCatchingSurfer = false;
      let leftPitchOverride = null;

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

        if (isMassMasai) {
          // ⚡ 全体马赛：200+ 内场观众海严格原地按 BPM 错落起伏高跳并朝舞台笔直指差し！
          x = m.baseX;
          z = m.baseZ;
          y = m.baseY;
          const stagger = (((i * 0.13) % 1) + 1) % 1;
          const raw = elapsed * masaiHz + stagger;
          const hopIdx = Math.floor(raw);
          const u = raw - hopIdx;
          if (u < 0.15) {
            y -= Math.sin((u / 0.15) * Math.PI) * 0.10;
          } else if (u <= 0.88) {
            const airT = (u - 0.15) / 0.73;
            const hopH = 4 * airT * (1 - airT) * (0.66 + (i % 4) * 0.106);
            y += hopH;
            const evenHop = (((hopIdx % 2) + 2) % 2) === 0;
            if (evenHop) {
              // 偶数跳 (第 1 下)：先往上甩抛
              armPitch = airT > 0.12 && airT < 0.86 ? -0.04 : -0.45;
              armRoll = -0.06;
            } else {
              // 奇数跳 (第 2 下)：再用力向前指出
              armPitch = airT > 0.12 && airT < 0.86 ? -1.36 : -0.55;
              armRoll = 0.02;
            }
          } else {
            y -= Math.sin(((u - 0.88) / 0.12) * Math.PI) * 0.08;
          }
          yaw = 0;
          m.pushX = 0;
          m.pushZ = 0;
          m.velX = 0;
          m.velZ = 0;
        } else if (activeEventType === 'open_circle') {
          // 200+ 内场海随开圈过程波浪式向外退散，形成壮观的大圆外圈观众墙面向圆心助威！
          const dx = m.baseX;
          const dz = m.baseZ - pitCenterZ;
          const baseDist = Math.max(0.1, Math.hypot(dx, dz));
          const minOuterR = Math.min(this.venue.floorWidth * 0.45, circleRadius + 1.05 + (i % 4) * 0.48);
          if (baseDist < minOuterR) {
            const waveDelay = Math.min(0.45, (baseDist / 6.5) * 0.45);
            const partP = Math.max(0, Math.min(1, (this.moshElapsed - waveDelay) / 1.15));
            const easeP = 1 - Math.pow(1 - partP, 2.0);
            const curR = baseDist + (minOuterR - baseDist) * easeP;
            x = Math.max(-this.venue.floorWidth * 0.46, Math.min(this.venue.floorWidth * 0.46, (dx / baseDist) * curR));
            z = Math.max(zMin + 1.05, Math.min(zMax - 0.65, pitCenterZ + (dz / baseDist) * curR));
          }
          yaw = Math.atan2(-x, pitCenterZ - z) + Math.PI;
          y += Math.abs(Math.sin(elapsed * 10 + m.phase)) * 0.18;
          armPitch = -0.28 - Math.abs(wave) * 0.65;
        } else if (activeEventType === 'hardcore_pit') {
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
        } else if (activeEventType === 'wall_of_death') {
          // 200+ 内场海同步执行 4 阶段自然渐进死墙：缓慢分海 → 对峙煽动 → 全速冲锋 → 中心暴烈对撞！
          const sideSign = m.baseX >= 0 ? 1 : -1;
          const maxInstX = this.venue.floorWidth * 0.45;
          const wallTargetX = sideSign * Math.max(3.85, Math.min(maxInstX, Math.abs(m.baseX) * 1.15 + 1.4));
          if (wodPhase === 'parting') {
            const centerDelay = (Math.abs(m.baseX) / Math.max(2, maxInstX)) * 0.55;
            const partP = Math.max(0, Math.min(1, (this.moshElapsed - centerDelay) / 1.75));
            const easeP = 1 - Math.pow(1 - partP, 2.2);
            x = m.baseX + (wallTargetX - m.baseX) * easeP;
            yaw = sideSign < 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
            y += Math.abs(Math.sin(elapsed * 12 + m.phase)) * 0.16 * partP;
            armPitch = -0.35 - Math.abs(wave) * 0.55;
          } else if (wodPhase === 'taunt') {
            const tension = Math.min(1, (this.moshElapsed - 2.4) / 2.1);
            x = wallTargetX;
            yaw = sideSign < 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
            y += Math.abs(Math.sin(elapsed * (9 + tension * 8) + m.phase)) * (0.14 + tension * 0.24);
            armPitch = -0.25 - Math.abs(wave) * (0.55 + tension * 0.3);
          } else if (wodPhase === 'charge') {
            const chP = Math.min(1, (this.moshElapsed - 4.5) / 0.65);
            const easeCh = chP * chP;
            x = wallTargetX * (1 - easeCh) + sideSign * 0.35 * easeCh;
            yaw = sideSign < 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
            y += Math.abs(Math.sin(elapsed * 20 + m.phase)) * 0.34;
            armPitch = -0.18 - Math.abs(wave) * 0.9;
          } else if (wodPhase === 'clash') {
            const laneX = 0.28 + Math.abs(Math.sin(elapsed * 4.8 + m.phase)) * 1.85;
            x = sideSign * laneX;
            yaw = sideSign < 0 ? -Math.PI * 0.48 : Math.PI * 0.48;
            y += Math.abs(Math.sin(elapsed * 19 + m.phase)) * 0.52;
            armPitch = -0.15 - Math.abs(wave) * 0.92;
          } else {
            y += Math.pow(Math.max(0, Math.sin(elapsed * 7 + m.phase)), 1.3) * 0.72;
            armPitch = -0.15 - Math.abs(wave) * 0.85;
          }
        } else if (activeEventType === 'center_aiaiai') {
          // 200+ 内场海同步执行名古屋式アイアイアイ 6 阶段蹲起互动：
          // ①②⑤ 全体蹲下蓄力 (y - 0.34) → ③⑥ 齐刷刷起身指天高喊アイアイアイ → ④ 冲进圆心喊アンコール！
          const baseR = Math.max(3.5, Math.min(this.venue.floorWidth * 0.44, m.radius));
          const curR =
            nagoyaPhase === 'encore_rush'
              ? 1.45 + (i % 5) * 0.34
              : nagoyaPhase === 'push_and_center_2' && nagoyaStageT < 0.35
              ? baseR * 1.15
              : baseR;
          x = Math.max(-this.venue.floorWidth * 0.46, Math.min(this.venue.floorWidth * 0.46, nagoyaCx + Math.cos(m.angle) * curR));
          z = Math.max(zMin + 1.0, Math.min(zMax - 0.7, nagoyaCz + Math.sin(m.angle) * curR));
          yaw = Math.atan2(nagoyaCx - x, nagoyaCz - z) + Math.PI;
          if (nagoyaPhase === 'open_crouch' || nagoyaPhase === 'center_point_1' || nagoyaPhase === 'push_and_center_2') {
            const cR = nagoyaPhase === 'open_crouch' ? Math.min(1, nagoyaStageT * 1.4) : nagoyaPhase === 'push_and_center_2' ? Math.min(1, Math.max(0, (nagoyaStageT - 0.22) * 1.8)) : 1;
            y += -0.34 * cR;
            armPitch = -0.65;
          } else if (nagoyaPhase === 'ring_rise_1' || nagoyaPhase === 'ring_rise_2') {
            const hop = Math.pow(Math.max(0, Math.sin(elapsed * 8.2 + (i % 3) * 0.1)), 0.85);
            y += hop * 0.56;
            armPitch = -0.05 - hop * 0.95;
            armRoll = 0;
          } else {
            const pump = Math.pow(Math.max(0, Math.sin(elapsed * 9.0)), 0.9);
            y += pump * 0.42;
            armPitch = -0.10 - pump * 0.92;
          }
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
          // 200+ 内场海同步执行从后向前波浪前压 → 持续压紧 → 猛冲最前大爆发！
          const spanZ = Math.max(2.0, zMax - zMin);
          const backFrac = Math.max(0, Math.min(1, (zMax - m.baseZ) / spanZ));
          const myWave = Math.max(0, Math.min(1, (compressElapsed - backFrac * 2.15) / 2.05));
          const easeWave = 1 - Math.pow(1 - myWave, 1.8);
          const surgePush = easeWave * (compressPhase === 'front_impact' ? 4.4 : 3.5);
          x = m.baseX + (playerPos.x * 0.45 - m.baseX) * (easeWave * 0.30);
          z = Math.max(zMin + 0.95 + (i % 5) * 0.22, m.baseZ - surgePush);
          y += compressPhase === 'front_impact'
            ? Math.pow(Math.max(0, Math.sin(elapsed * 9.5 + m.phase)), 1.3) * 0.54
            : jumpBase * (0.8 + easeWave * 1.2);
          armPitch = -0.25 - easeWave * 0.65;
        } else if (activeEventType === 'twostep' || localContagion === 'twostep') {
          x += Math.sin(beatPhase * Math.PI * 2) * 0.48;
          y += Math.abs(Math.cos(beatPhase * Math.PI * 2)) * 0.18;
        } else if (isOchisabi || localContagion === 'ochisabi') {
          // 落ちサビ：整齐柔和ケチャ前倾
          const k = Math.sin(elapsed * 9.5) * 0.36;
          armPitch = -0.42 + k * 0.55;
          armRoll = -slowSway * 0.36;
          y += 0.03;
        } else if (isWildFloor && (isChorus || activeEventType === 'wild_masai') && m.masaiWild) {
          // 后中区厄介按 masaiHz 错落起跳，两拍交替「偶数跳上甩 -0.04 / 奇数跳前指 -1.36」
          const stagger = (((i * 0.23) % 1) + 1) % 1;
          const raw = elapsed * masaiHz + stagger;
          const hopIdx = Math.floor(raw);
          const u = raw - hopIdx;
          if (u < 0.15) {
            y -= Math.sin((u / 0.15) * Math.PI) * 0.10;
          } else if (u <= 0.88) {
            const airT = (u - 0.15) / 0.73;
            y += 4 * airT * (1 - airT) * (0.68 + (i % 4) * 0.11);
            const evenHop = (((hopIdx % 2) + 2) % 2) === 0;
            if (evenHop) {
              armPitch = airT > 0.12 && airT < 0.86 ? -0.04 : -0.45;
              armRoll = -0.06;
            } else {
              armPitch = airT > 0.12 && airT < 0.86 ? -1.36 : -0.55;
              armRoll = 0.02;
            }
          } else {
            y -= Math.sin(((u - 0.88) / 0.12) * Math.PI) * 0.09;
          }
        } else if (isChorus || activeEventType === 'furicopy_wave') {
          // 其余纯良站席观众海：副歌整齐同步振りコピ左右摆臂 + 元气轻跳
          armRoll = -0.14 + Math.sin(beatPhase * Math.PI * 2) * 0.42;
          armPitch = -0.78 - Math.abs(Math.sin(beatPhase * Math.PI * 2)) * 0.22;
          const boost = localContagion === 'oshijump' || localContagion === 'masai' ? 2.2 : 1.0;
          y += jumpBase * boost * (0.75 + 0.35 * Math.sin(m.phase));
        } else {
          // 主歌：整齐打Call挥棒
          armPitch = -0.45 - Math.abs(wave) * 0.55;
          armRoll = -0.14;
          const boost = localContagion === 'oshijump' ? 2.2 : 1.0;
          y += jumpBase * boost * 0.72;
        }
      } else {
        if (isOchisabi) {
          // 二楼看台：落ちサビ缓缓同步左右慢挥
          armRoll = -slowSway * 0.62;
          armPitch = -0.28;
        } else if (isChorus) {
          // 二楼看台：乖巧轻摇挥棒
          y += jumpBase * 0.55;
          armRoll = -0.14 + Math.sin(beatPhase * Math.PI * 2) * 0.26;
          armPitch = -0.45 - Math.abs(wave) * 0.35;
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
        const targetInstX = Math.max(-halfWInst, Math.min(halfWInst, x + m.pushX));
        const targetInstZ = Math.max(zMin + 0.65, Math.min(zMax - 0.5, z + m.pushZ));
        // 200+ 内场海同样启用平滑位移跟随，彻底消除切动作瞬间的人群闪现/瞬移！
        const instRate =
          this.crowdMode === 'center_aiaiai'
            ? 9.5
            : wodPhase === 'charge' || wodPhase === 'clash'
            ? 8.5
            : openCirclePhase === 'parting'
            ? 3.2
            : wodPhase === 'parting' || isCompressActive
            ? 3.6
            : 5.2;
        const instAlpha = 1 - Math.exp(-instRate * dt);
        m.curX += (targetInstX - m.curX) * instAlpha;
        m.curZ += (targetInstZ - m.curZ) * instAlpha;
        x = m.curX;
        z = m.curZ;
      }

      // 观众海在冲浪者滑过处翻涌起举手托举浪花
      if (!m.onStand && activeSurfers.length > 0) {
        let nearestSurfer = null;
        let bestDSurf = 1e9;
        for (let ai = 0; ai < activeSurfers.length; ai++) {
          const as = activeSurfers[ai];
          const dS = Math.hypot(as.x - x, as.z - z);
          if (dS < bestDSurf) {
            bestDSurf = dS;
            nearestSurfer = as;
          }
        }
        if (nearestSurfer && bestDSurf < 1.95) {
          yaw = Math.atan2(nearestSurfer.x - x, nearestSurfer.z - z) + Math.PI;
          if (bestDSurf < 0.95) y = Math.max(m.baseY, y - 0.10);
          isCatchingSurfer = true;
          armPitch = -0.05 + Math.sin(elapsed * 14 + m.phase) * 0.22;
          leftPitchOverride = -0.05 + Math.sin(elapsed * 14 + m.phase + 2.1) * 0.22;
          armRoll = -0.08;
        }
      }

      if (!m.onStand && y > 0.34) airborneCount++;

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

      const sinY = Math.sin(yaw);
      const cosY = Math.cos(yaw);
      const rightShoulderX = x + 0.22 * cosY;
      const rightShoulderZ = z - 0.22 * sinY;
      const leftShoulderX = x - 0.22 * cosY;
      const leftShoulderZ = z + 0.22 * sinY;

      if (!m.onStand && this.crowdUoSpinTimer > 0 && m.uoTimer > 0) {
        const spA = elapsed * 24 + m.phase * 2.5;
        dummy.position.set(rightShoulderX, y + 1.29 + Math.cos(spA) * 0.06, rightShoulderZ);
        dummy.rotation.set(-0.45 + Math.cos(spA) * 0.35, yaw, 0.55 + Math.sin(spA) * 0.25);
        dummy.updateMatrix();
        this.rightArmInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(leftShoulderX, y + 1.29 - Math.cos(spA) * 0.06, leftShoulderZ);
        dummy.rotation.set(-0.45 - Math.cos(spA) * 0.35, yaw, -0.55 - Math.sin(spA) * 0.25);
        dummy.updateMatrix();
        this.leftArmInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(x + Math.sin(spA) * 0.04, y + 1.56 + Math.cos(spA) * 0.11, z - 0.34 - Math.sin(spA) * 0.11);
        dummy.rotation.set(Math.sin(spA) * 0.4, yaw, Math.PI * 0.46);
        dummy.updateMatrix();
        this.stickInst.setMatrixAt(i, dummy.matrix);
      } else {
        dummy.position.set(rightShoulderX, y + 1.29, rightShoulderZ);
        dummy.rotation.set(armPitch, yaw, armRoll);
        dummy.updateMatrix();
        this.rightArmInst.setMatrixAt(i, dummy.matrix);

        const bothArmsHigh = activeEventType === 'center_aiaiai' || activeEventType === 'wall_of_death' || activeEventType === 'compress' || isCatchingSurfer;
        const leftPitch = leftPitchOverride !== null ? leftPitchOverride : bothArmsHigh ? armPitch : Math.max(-0.9, armPitch * 0.68 + 0.15);
        const leftRoll = isCatchingSurfer ? 0.08 : bothArmsHigh ? -armRoll : -armRoll * 0.85;
        dummy.position.set(leftShoulderX, y + 1.29, leftShoulderZ);
        dummy.rotation.set(leftPitch, yaw, leftRoll);
        dummy.updateMatrix();
        this.leftArmInst.setMatrixAt(i, dummy.matrix);

        const sP = Math.sin(armPitch);
        const cP = Math.cos(armPitch);
        const stickReach = 0.56;
        dummy.position.set(
          rightShoulderX + stickReach * sP * sinY,
          y + 1.29 + stickReach * cP,
          rightShoulderZ + stickReach * sP * cosY
        );
        dummy.rotation.set(armPitch - 0.02, yaw, armRoll);
        dummy.updateMatrix();
        this.stickInst.setMatrixAt(i, dummy.matrix);
      }
    }

    if (colorsDirty) this.stickInst.instanceColor.needsUpdate = true;
    this.legsInst.instanceMatrix.needsUpdate = true;
    this.torsoInst.instanceMatrix.needsUpdate = true;
    this.headInst.instanceMatrix.needsUpdate = true;
    this.hairInst.instanceMatrix.needsUpdate = true;
    this.leftArmInst.instanceMatrix.needsUpdate = true;
    this.rightArmInst.instanceMatrix.needsUpdate = true;
    this.stickInst.instanceMatrix.needsUpdate = true;
    return {
      ...securityOut,
      airborneCount,
      liftedCount,
      wodPhase,
      compressPhase,
      massLiftPhase,
      nagoyaPhase,
      nagoyaBeat,
      openCirclePhase,
      circleRadius,
      crowdMode: this.crowdMode,
      circleMemberCount: this.circleMemberCount,
      secBusyCount,
      secTotalCount: activeSecCount,
      npcEjectedCount: this.npcEjectedCount,
      massMasaiActive: this.massMasaiTimer > 0,
    };
  }

  clear() {
    while (this.root.children.length > 0) this.root.remove(this.root.children[0]);
    this.heroFans = [];
    this.supporters = [];
    this.npcSurfers = [];
    this.npcLiftBasePairs = [];
    this.cavalryTeams = [];
    this.hardcoreNpcs = [];
    this.securityGuards = [];
    this.kabekoList = [];
    this.monkeyList = [];
    this.frontManagers = [];
    this.securityArrest = null;
    this.securityImmunityTimer = 0;
    this.monkeyRaid = null;
    this.pitRingMesh = null;
    this.instMeta = [];
    this.legsInst = null;
    this.leftArmInst = null;
    this.rightArmInst = null;
    this.armInst = null;
    this.massMasaiTimer = 0;
  }
}
