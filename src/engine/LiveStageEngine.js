import * as THREE from 'three';
import { buildArticulatedIdol, animateArticulatedIdol } from './IdolRigBuilder';
import { buildPlayerAvatar, buildFirstPersonRig, PenlightTrail } from './PlayerAvatarBuilder';
import { MotionChoreographer } from './MotionChoreographer';
import { MasaiPhysicsEngine } from './MasaiPhysicsEngine';
import { MasaiArmSolver } from './MasaiArmSolver';
import { CrowdSystem } from './CrowdSystem';
import { updateContactShadow } from './CharacterMeshKit';
import { loadStarryVenueIntoGroup } from './StarryStageLoader';
import {
  HARDCORE_MOVES,
  HARDCORE_MOVE_IDS,
  evaluateHardcorePose,
  applyHardcoreToAvatar,
  applyHardcoreToFirstPerson,
} from './HardcoreMoshChoreographer';
import {
  WOTAGEI_1TO1_IDS,
  getWotageiDurationSec,
  updateExact12JointWotageiRig,
  updateExactUoSpinRig,
  applyExactUoSpinToFirstPerson,
  applyWotageiPoseToFirstPerson,
} from './WotageiPosePlayer';

export const CAMERA_MODES = [
  { id: 'fp', label: '主観' },
  { id: 'tp', label: '三人称' },
  { id: 'circle_cam', label: '观圈视角' },
  { id: 'stage_side', label: '舞台侧拍' },
  { id: 'oshi_pov', label: '自推视角' },
  { id: 'front', label: '正面' },
  { id: 'top', label: '俯瞰' },
  { id: 'overview', label: '全景' },
  { id: 'performer', label: '舞台中央' },
];

const WASH_PALETTE = ['#ec4899', '#38bdf8', '#a855f7', '#facc15'].map((c) => new THREE.Color(c));
const OCHISABI_WARM = new THREE.Color('#ffd9a8');

// 创建室外夏日黄昏音乐节天空穹顶贴图（深暮蓝 → 晚霞紫粉 → 暖金橘霞光 + 星点）
function createOutdoorFestivalSkyTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#121c44');
  grad.addColorStop(0.38, '#2a2460');
  grad.addColorStop(0.62, '#4c2463');
  grad.addColorStop(0.82, '#f59e56');
  grad.addColorStop(1, '#fb7185');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 70; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 120;
    const r = Math.random() * 1.2 + 0.3;
    ctx.globalAlpha = 0.25 + Math.random() * 0.65 * (1 - y / 130);
    ctx.fillStyle = i % 5 === 0 ? '#fde68a' : '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 创建舞台前沿霓虹发光文字灯牌贴图（如 STARLIGHT LIVE）
function createStageEdgeBannerTexture(text = 'STARLIGHT LIVE') {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0e0c1b';
  ctx.fillRect(0, 0, 1024, 128);

  const grad = ctx.createLinearGradient(80, 0, 944, 0);
  grad.addColorStop(0, '#ff5ca8');
  grad.addColorStop(0.25, '#facc15');
  grad.addColorStop(0.5, '#38bdf8');
  grad.addColorStop(0.75, '#c084fc');
  grad.addColorStop(1, '#fb7185');

  ctx.font = '900 66px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = grad;
  ctx.shadowColor = '#ec4899';
  ctx.shadowBlur = 18;
  ctx.fillText(`★  ${text}  ★`, 512, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 创建动态主屏幕纹理画布
function createStageScreenCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { canvas, ctx, tex };
}

// 创建漂浮心形粒子贴图
function createHeartSpriteTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = '#ff5ca8';
  ctx.shadowColor = '#ff88c2';
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.moveTo(64, 104);
  ctx.bezierCurveTo(20, 74, 14, 34, 42, 24);
  ctx.bezierCurveTo(56, 19, 64, 34, 64, 40);
  ctx.bezierCurveTo(64, 34, 72, 19, 86, 24);
  ctx.bezierCurveTo(114, 34, 108, 74, 64, 104);
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class LiveStageEngine {
  constructor(container) {
    this.container = container;
    this.width = container.clientWidth || window.innerWidth;
    this.height = container.clientHeight || window.innerHeight;

    // 主 WebGL 渲染器（纯原生 WebGL 渲染 + VideoTexture 直贴 3D 舞台 LED 屏，彻底杜绝悬窗抖动与遮挡 3D 偶像！）
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(this.width, this.height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);
    this.currentBpm = 175;
    this.uoSpinStartMs = 0;
    this.uoPhase = 0;
    this.onMoshStrikeHit = null;
    this.onMoshBodyCheck = null;

    // 场景与主摄像机
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#070712');
    this.scene.fog = new THREE.FogExp2('#070712', 0.017);
    this.idolsVisible = true;

    this.baseFov = this._computeBaseFov(this.width, this.height);
    this.camera = new THREE.PerspectiveCamera(this.baseFov, this.width / this.height, 0.1, 160);

    // 实时多机位 IMAG 离屏渲染目标
    this.imagTarget = new THREE.WebGLRenderTarget(320, 480, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });
    this.imagCamera = new THREE.PerspectiveCamera(34, 320 / 480, 0.1, 80);

    // 场景分组容器
    this.venueGroup = new THREE.Group();
    this.idolGroup = new THREE.Group();
    this.crowdGroup = new THREE.Group();
    this.playerGroup = new THREE.Group();
    this.fxGroup = new THREE.Group();
    this.scene.add(this.venueGroup, this.idolGroup, this.crowdGroup, this.playerGroup, this.fxGroup);

    // 第一人称分段双臂 + 手腕 + 实时荧光棒 3D 光轨残影
    this.fpRig = buildFirstPersonRig();
    this.camera.add(this.fpRig.rig);
    this.scene.add(this.camera);

    this.choreographer = new MotionChoreographer();
    this.leftTrail = new PenlightTrail(28);
    this.rightTrail = new PenlightTrail(28);
    this.scene.add(this.leftTrail.mesh, this.rightTrail.mesh);
    this._tmpTop = new THREE.Vector3();
    this._tmpBot = new THREE.Vector3();
    this._qYaw = new THREE.Quaternion();
    this._qHoriz = new THREE.Quaternion();
    this._qRoll = new THREE.Quaternion();
    this._qDive = new THREE.Quaternion();
    this._qSideSurf = new THREE.Quaternion();
    this._qPrevPose = new THREE.Quaternion();
    this._qTargetPose = new THREE.Quaternion();
    this._axisX = new THREE.Vector3(1, 0, 0);
    this._axisY = new THREE.Vector3(0, 1, 0);
    this._axisZ = new THREE.Vector3(0, 0, 1);
    this.lastSpecialY = 0;
    this.poseTransition = 1; // 0 -> 1 平滑过渡进度（实现起飞/跳水/冲浪无缝衔接！）
    this.screenBounds = { w: 12, h: 6.24, pos: new THREE.Vector3(0, 5.2, -3.5) };
    this.useOpenPalm = false;

    // 灯光系统
    this.ambientLight = new THREE.AmbientLight('#5a548a', 0.92);
    this.houseLight = new THREE.DirectionalLight('#fff5e6', 0);
    this.houseLight.position.set(0, 20, 12);
    this.stageFrontLight = new THREE.SpotLight('#ffffff', 52, 55, Math.PI / 2.9, 0.6, 1.0);
    this.stageFrontLight.position.set(0, 11.5, 11);
    this.stageFrontLight.target.position.set(0, 2, -1);
    this.stageRimLight = new THREE.DirectionalLight('#c084fc', 0.75);
    this.stageRimLight.position.set(-8, 9, -8);
    this.hemiLight = new THREE.HemisphereLight('#9fb4ff', '#1e1b2e', 0.55);
    this.sunLight = new THREE.DirectionalLight('#ffdfb0', 0);
    this.sunLight.position.set(18, 22, 16);
    this.stageWashL = new THREE.PointLight('#ec4899', 0, 26, 1.4);
    this.stageWashR = new THREE.PointLight('#38bdf8', 0, 26, 1.4);
    this.venueLightingProfile = 'livehouse';
    this.scene.add(
      this.ambientLight,
      this.houseLight,
      this.stageFrontLight,
      this.stageFrontLight.target,
      this.stageRimLight,
      this.hemiLight,
      this.sunLight,
      this.stageWashL,
      this.stageWashR
    );

    // 动态元素列表
    this.spotBeams = [];
    this.idols = [];
    this.playerAvatar = null;
    this.confettiMesh = null;
    this.confettiData = [];
    this.heartParticles = [];
    this.shockwaves = [];
    this.co2Plumes = [];
    this.crowdStats = {
      airborneCount: 0,
      liftedCount: 0,
      wodPhase: null,
      compressPhase: null,
      massLiftPhase: null,
      nagoyaPhase: null,
      nagoyaBeat: 0,
      openCirclePhase: null,
      circleRadius: 2.8,
      crowdMode: 'normal',
      circleMemberCount: 8,
      secBusyCount: 0,
      secTotalCount: 0,
      npcEjectedCount: 0,
      massMasaiActive: false,
    };
    this.impactShakeTimer = 0;
    this.impactShakeAmp = 0;
    this.lastHcImpactMs = 0;
    this.isSecurityEscorting = false;
    this.isSecurityStruggling = false;
    this.securityQteState = null;
    this.railClimbQte = null;
    this.railClimbQteCooldown = 0;
    this._stageWalkSpeed = 0;
    this.playerVelX = 0;
    this.playerVelZ = 0;
    this.walkCycle = 0;
    this.walkBlend = 0;
    this.walkBobY = 0;
    this.avatarMoveYaw = 0;
    this.turnBank = 0;
    this.stageCamOrbitYaw = 0;
    this.stageCamOrbitPitch = 0;
    this.onHardcoreImpact = null;
    this.onSecurityEvent = null;
    this.onSecurityNpcEject = null;
    this.onFrontBrawl = null;
    this.onWodClash = null;
    this.onWodPhase = null;
    this.onCompressPhase = null;
    this.onMassLiftPhase = null;
    this.onNagoyaPhase = null;
    this.onOpenCirclePhase = null;
    this.onCircleSessionRestore = null;
    this.heartTex = createHeartSpriteTexture();
    this.stageScreen = createStageScreenCanvas();
    this.mainScreenMesh = null;
    this.sideScreenMeshes = [];
    this.videoTexture = null;

    // Phase 2 高精度多部位观众海 + 1:1 letsmasai 马赛物理与独立双臂 IK 解算器
    this.crowdSystem = new CrowdSystem(this.crowdGroup);
    this.crowdSystem.onCrowdClashPos = (pos, col) => {
      this.spawnShockwave(pos, col || '#f97316', 1.45);
    };
    this.crowdSystem.onWodClash = (pos) => {
      this.spawnShockwave(pos, '#ef4444', 4.6);
      this.triggerImpactShake(0.24, 0.45);
      this.triggerCo2Jets();
      this.onWodClash?.();
    };
    this.crowdSystem.onWodPhase = (phase, pos) => {
      if (phase === 'charge') {
        this.triggerImpactShake(0.10, 0.26);
        if (pos) this.spawnShockwave(pos, '#f97316', 2.8);
      }
      this.onWodPhase?.(phase);
    };
    this.crowdSystem.onCompressPhase = (phase, pos) => {
      if (phase === 'front_impact') {
        this.kobushiRailJolt = 0.24;
        if (pos) this.spawnShockwave(pos, '#f97316', 3.6);
        this.triggerImpactShake(0.18, 0.34);
      } else if (phase === 'squeezing') {
        this.triggerImpactShake(0.06, 0.16);
      }
      this.onCompressPhase?.(phase);
    };
    this.crowdSystem.onMassLiftPhase = (phase, pos) => {
      if (phase === 'climax') {
        if (pos) this.spawnShockwave(pos, '#facc15', 3.8);
        this.triggerImpactShake(0.13, 0.24);
      }
      this.onMassLiftPhase?.(phase);
    };
    this.crowdSystem.onNagoyaPhase = (phase, round, pos) => {
      if (phase === 'push_and_center_2' && pos) {
        this.spawnShockwave(pos, '#f472b6', 4.4);
        this.triggerImpactShake(0.16, 0.28);
      } else if ((phase === 'ring_rise_1' || phase === 'ring_rise_2') && pos) {
        this.spawnShockwave(pos, '#38bdf8', 3.4);
        this.triggerImpactShake(0.10, 0.18);
      } else if (phase === 'encore_rush' && pos) {
        this.spawnShockwave(pos, '#facc15', 2.8);
      }
      this.onNagoyaPhase?.(phase, round);
    };
    this.crowdSystem.onOpenCirclePhase = (phase, pos) => {
      if (phase === 'parting' && pos) {
        this.spawnShockwave(pos, '#facc15', 3.4);
      } else if (phase === 'ready' && pos) {
        this.spawnShockwave(pos, '#22d3ee', 4.2);
      }
      this.onOpenCirclePhase?.(phase);
    };
    this.crowdSystem.onCircleSessionRestore = () => {
      this.onCircleSessionRestore?.();
    };
    this.crowdSystem.onSecurityNpcEject = (info) => {
      this.onSecurityNpcEject?.(info);
    };
    this.crowdSystem.onSecurityEvent = (ev) => {
      if (ev.type === 'grab' || ev.type === 'struggle_start') {
        this.specialPose = { type: null, timer: 0 };
        this.masai.cancelJumpPress();
        this.sustainedMotion = null;
        this.triggerImpactShake(0.18, 0.35);
      } else if (ev.type === 'escaped') {
        this.spawnShockwave({ x: this.playerPos.x, y: this.area.elevation + 1.0, z: this.playerPos.z }, '#facc15', 3.4);
        this.triggerImpactShake(0.22, 0.35);
        this.startStageInvasionSequence();
      }
      this.onSecurityEvent?.(ev);
    };
    this.crowdSystem.onFrontBrawl = (ev) => {
      if (ev.pos) {
        this.spawnShockwave(ev.pos, ev.kind === 'manager_rail' ? '#facc15' : '#f97316', 1.75);
      }
      if (ev.kind === 'manager_rail' || ev.kind === 'kabeko_block' || ev.kind === 'lift_base_blocked' || ev.kind === 'lift_base_toppled') {
        this.triggerImpactShake(ev.kind === 'lift_base_toppled' ? 0.28 : 0.15, ev.kind === 'lift_base_toppled' ? 0.42 : 0.28);
        if (ev.pushX || ev.pushZ) {
          this.playerPos.x += ev.pushX || 0;
          this.playerPos.z += ev.pushZ || 0;
          if (this.venue && this.area) {
            const halfW = this.venue.floorWidth * 0.44;
            this.playerPos.x = Math.max(-halfW, Math.min(halfW, this.playerPos.x));
            this.playerPos.z = Math.max(this.area.zRange[0], Math.min(this.area.zRange[1], this.playerPos.z));
          }
        }
      }
      this.onFrontBrawl?.(ev);
    };
    this.crowdSystem.onMoshBodyCheck = (ev) => {
      this.triggerImpactShake(0.24, 0.32);
      if (ev.pos) this.spawnShockwave(ev.pos, '#ef4444', 2.4);
      if (ev.pushX || ev.pushZ) {
        this.playerPos.x += ev.pushX || 0;
        this.playerPos.z += ev.pushZ || 0;
        if (this.venue && this.area) {
          const halfW = this.venue.floorWidth * 0.44;
          this.playerPos.x = Math.max(-halfW, Math.min(halfW, this.playerPos.x));
          this.playerPos.z = Math.max(this.area.zRange[0], Math.min(this.area.zRange[1], this.playerPos.z));
        }
      }
      this.onMoshBodyCheck?.(ev);
    };
    this.masai = new MasaiPhysicsEngine();
    this.masaiArmSolver = new MasaiArmSolver();
    this.frontBarrierGroup = null;
    this.frontBarrierBaseZ = 0;
    this.frontBarrierGroupOriginZ = 0;
    this._venueLoadToken = 0;
    this.onVenueLoadingChange = null;
    this.isKeyboardShodoHeld = false;
    this.lastMasaiUi = null;
    this.activePointMask = { left: false, right: false };
    this.activeOpenPalmMask = { left: false, right: false };

    // 自动切换机位导演模式 (letsmasai 招牌功能: 2/4/8/16拍 + なめらか/パッと)
    this.autoCamBeats = 0; // 0=OFF, 2, 4, 8, 16
    this.autoCamSmooth = true;
    this.lastAutoCamBlock = -1;
    this.smoothCamPos = new THREE.Vector3();
    this.smoothCamTarget = new THREE.Vector3();
    this.onAutoCameraSwitch = null;

    // 演出与玩家状态
    this.venue = null;
    this.area = null;
    this.group = null;
    this.oshiId = null;
    this.mode = 'lobby'; // lobby | se | live | finale
    this.cameraMode = 'fp'; // fp | tp | side | front | top | overview | performer
    this.effectIntensity = 1.0;
    this.penlightOn = false; // 默认空手！不必手里一直举着荧光棒，随时一键切 单棒 / 双棒 / 按 T 大闪UO！
    this.dualPenlight = false;
    this.penlightColor = new THREE.Color('#ff5ca8');
    this.uoFlashTimer = 0;
    this.uoSpinActive = false;
    this.grippingRail = false;

    this.playerPos = new THREE.Vector3(0, 1.65, 8.5);
    this.playerBaseY = 1.65;
    this.enteredAtFrontRail = false;
    this.entryRailX = 0;
    this.playerYaw = 0;
    this.playerPitch = 0.08;
    this.reverseView = false;
    this.moveInput = { x: 0, y: 0 };

    // 动作动画与微调参数状态
    this.jumpVel = 0;
    this.jumpOffset = 0;
    this.actionState = { type: 'idle', timer: 0, duration: 0.5 };
    this.specialPose = { type: null, timer: 0 };
    this.continuousOchisabi = false;
    this.continuousKobushi = false;
    this.sustainedMotion = null; // 01 分类王道应援与落ちサビ保持态（点击保持，再点取消！）
    this.sustainedHeartTimer = 0;
    this.kobushiRailJolt = 0;
    this.elbowBurstTimer = 0;
    this.elbowForward = new THREE.Vector3(0, 0, -1);
    this.crowdBlocked = false;
    this.onKobushiSlam = null;
    this.onElbowShove = null;
    this.spinRemaining = 0;
    this.userHeightOffset = 0;
    this.lookSensitivity = 1.0;
    this.cameraShakeScale = 1.0;
    this.cameraCrouchOffset = 0;

    // 手机直拍相机参数
    this.cameraZoom = 1.0;
    this.trackingOshi = false;
    this.exposureBoost = 0;

    // 饭撒 / 注视检测
    this.gazeMemberId = null;
    this.gazeDuration = 0;
    this.activeRes = null;
    this.onGazeChange = null;

    this.screenInfo = {
      groupName: 'STARLIGHT LIVE',
      songTitle: '准备开演',
      sectionLabel: 'WAITING',
      callCue: '',
      accent: '#ec4899',
    };

    this.clock = new THREE.Clock();
    this.frameCount = 0;
    this.animFrameId = null;
    this.externalAudioProvider = null;

    this.choreographer.onKobushiSlam = () => {
      if (this.isAtFrontRail()) this.kobushiRailJolt = 0.18;
      this.onKobushiSlam?.();
      this.crowdSystem.propagatePlayerAction('masai', this.playerPos);
    };

    this._onResize = this._onResize.bind(this);
    window.addEventListener('resize', this._onResize);

    this._loop();
  }

  _computeBaseFov(w, h) {
    const aspect = w / Math.max(1, h);
    if (aspect < 0.72) return 78;
    if (aspect < 0.95) return 70;
    return 62;
  }

  _onResize() {
    if (!this.container) return;
    this.width = this.container.clientWidth || window.innerWidth;
    this.height = this.container.clientHeight || window.innerHeight;
    this.baseFov = this._computeBaseFov(this.width, this.height);
    this.camera.aspect = this.width / this.height;
    this.camera.fov = Math.max(4.5, Math.min(88, this.baseFov / Math.max(0.5, this.cameraZoom)));
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.width, this.height);
  }

  setAudioProvider(fn) {
    this.externalAudioProvider = fn;
  }

  setMode(mode) {
    this.mode = mode;
    if (mode === 'finale') this.activeRes = null;
  }

  setCameraMode(modeId) {
    this.cameraMode = modeId;
    this.reverseView = false;
  }

  setAutoCameraConfig({ beats, smooth }) {
    if (beats !== undefined) this.autoCamBeats = beats;
    if (smooth !== undefined) this.autoCamSmooth = smooth;
  }

  setMasaiJumpPower(mult) {
    this.masai.jumpPower = Math.max(0.65, Math.min(1.65, mult));
  }

  // 场内随时切换本命推（O 键）：立刻移动舞台脚底光环，指差し手臂顺滑扫向新本命！
  setOshiId(memberId) {
    this.oshiId = memberId;
    this.idols.forEach((idol) => {
      if (idol.floorRing?.material) {
        idol.floorRing.material.opacity = idol.member.id === memberId ? 0.82 : 0.16;
      }
    });
  }

  getMasaiUiState() {
    return { ...this.masai.getUiSnapshot(), crowdBlocked: this.crowdBlocked };
  }

  setEffectIntensity(val) {
    this.effectIntensity = val;
  }

  setPenlight(on, hexColor, dual) {
    this.penlightOn = on;
    if (hexColor) this.penlightColor.set(hexColor);
    if (dual !== undefined) this.dualPenlight = dual;
    this._syncPlayerVisuals();
  }

  setScreenInfo(info) {
    this.screenInfo = { ...this.screenInfo, ...info };
  }

  setCurrentBpm(bpm) {
    this.currentBpm = Math.max(100, Math.min(220, Number(bpm) || 175));
    this.crowdSystem.setCurrentBpm(this.currentBpm);
  }

  setLocalVideoElement(videoEl) {
    if (this.videoTexture) {
      this.videoTexture.dispose();
      this.videoTexture = null;
    }
    if (videoEl) {
      const vt = new THREE.VideoTexture(videoEl);
      vt.colorSpace = THREE.SRGBColorSpace;
      vt.minFilter = THREE.LinearFilter;
      vt.magFilter = THREE.LinearFilter;
      vt.generateMipmaps = false;
      this.videoTexture = vt;
      if (this.mainScreenMesh) {
        this.mainScreenMesh.material.map = vt;
        this.mainScreenMesh.material.toneMapped = false;
        this.mainScreenMesh.material.needsUpdate = true;
      }
    } else if (this.mainScreenMesh) {
      this.mainScreenMesh.material.map = this.stageScreen.tex;
      this.mainScreenMesh.material.toneMapped = true;
      this.mainScreenMesh.material.needsUpdate = true;
    }
  }

  // 可选：切换舞台 3D 偶像显示（默认开启且始终立体渲染在 3D 巨幕视频前方，绝不被视频遮挡）
  setIdolsVisible(visible) {
    this.idolsVisible = Boolean(visible);
    if (this.idolGroup) {
      this.idolGroup.visible = this.idolsVisible;
    }
  }

  // 配置场馆、区域、团体、本命推
  setupConcert({ venue, area, group, oshiId, customOshiName, customOshiColor }) {
    this.venue = venue;
    this.area = area || venue.areas[0];
    this.railClimbQte = null;
    this.railClimbQteCooldown = 0;
    this.isSecurityStruggling = false;
    this.isSecurityEscorting = false;
    this.securityQteState = null;
    this._stageWalkSpeed = 0;
    this.playerVelX = 0;
    this.playerVelZ = 0;
    this.walkCycle = 0;
    this.walkBlend = 0;
    this.walkBobY = 0;
    this.avatarMoveYaw = 0;
    this.turnBank = 0;
    this.stageCamOrbitYaw = 0;
    this.stageCamOrbitPitch = 0;
    this.group = group;
    this.oshiId = oshiId;
    this.venueLightingProfile = venue.outdoor ? 'outdoor' : venue.isArena ? 'arena' : 'livehouse';
    this._applyVenueLightingProfile(venue);

    this._clearGroup(this.venueGroup);
    this._clearGroup(this.idolGroup);
    this._clearGroup(this.playerGroup);
    this._clearGroup(this.fxGroup);
    this.spotBeams = [];
    this.idols = [];
    this.sideScreenMeshes = [];
    this.mainScreenMesh = null;
    this.frontBarrierGroup = null;
    this.confettiData = [];
    this.heartParticles = [];

    const loadToken = ++this._venueLoadToken;
    this.frontBarrierBaseZ = venue.areas[0].zRange[0] - 0.42;
    this.frontBarrierGroupOriginZ = this.frontBarrierBaseZ;
    this.stageFrontLight.position.set(0, Math.min((venue.ceilingHeight || 9) - 0.55, 11.5), 10.5);

    if (venue.starry?.file) {
      this._buildStarryVenueAsync(venue, loadToken);
    } else {
      this._buildVenue(venue);
      this.onVenueLoadingChange?.(false);
    }
    this._buildSpotlights(venue);
    this._buildIdols(venue, group, oshiId, customOshiName, customOshiColor);
    this.crowdSystem.build(venue, group);
    this._buildConfettiPool(venue);

    // 构建 3D 玩家化身（穿本命应援T恤）
    const rawOshi = group.members.find((m) => m.id === oshiId) || group.members[0];
    const displayOshiName = customOshiName || rawOshi.name;
    this.playerAvatar = buildPlayerAvatar(group.name.split(' ')[0], displayOshiName, rawOshi.color);
    this.playerGroup.add(this.playerAvatar.root);

    this.setGridPosition(1, 0);
  }

  setGridPosition(col, row, isInitialEntry = false) {
    if (!this.venue || !this.area) return;
    const halfW = Math.min(this.venue.floorWidth * 0.36, 9.5);
    const x = (col - 1) * halfW;
    const [zMin, zMax] = this.area.zRange;
    const z =
      row === 0 && this.area.isFloor
        ? zMin + 0.04
        : zMin + (zMax - zMin) * (row === 0 ? 0.04 : row === 1 ? 0.45 : 0.9);
    const y = this.area.elevation + 1.65;

    this.playerPos.set(x, y, z);
    this.playerBaseY = y;
    this.playerVelX = 0;
    this.playerVelZ = 0;
    this.walkCycle = 0;
    this.walkBlend = 0;
    this.walkBobY = 0;
    this.turnBank = 0;
    this.grippingRail = this.area.isFloor && row === 0;
    this.masai.railGrip = this.area.isFloor && row === 0;
    if (isInitialEntry) {
      this.enteredAtFrontRail = Boolean(this.area.isFloor && row === 0);
      this.entryRailX = x;
    }
    this.recenterCamera();
    this.avatarMoveYaw = this.playerYaw;
  }

  recenterCamera() {
    if (!this.venue) return;
    const stageTarget = new THREE.Vector3(0, this.venue.stageHeight + 1.15, -0.5);
    const dx = stageTarget.x - this.playerPos.x;
    const dz = stageTarget.z - this.playerPos.z;
    const dy = stageTarget.y - this.playerPos.y;
    const horizDist = Math.max(0.1, Math.hypot(dx, dz));
    this.playerYaw = Math.atan2(-dx, -dz);
    this.playerPitch = Math.atan2(dy, horizDist);
    this.reverseView = false;
  }

  toggleReverseView() {
    this.reverseView = !this.reverseView;
  }

  setMoveInput(x, y) {
    this.moveInput.x = x;
    this.moveInput.y = y;
  }

  setControlPreferences({ heightOffset, sensitivity, shake }) {
    if (heightOffset !== undefined) this.userHeightOffset = heightOffset;
    if (sensitivity !== undefined) this.lookSensitivity = sensitivity;
    if (shake !== undefined) this.cameraShakeScale = shake;
  }

  addLookDelta(dx, dy) {
    const sens = (0.0042 * this.lookSensitivity) / Math.max(1, this.cameraZoom * 0.6);
    if (this.specialPose?.type === 'stage_edge' && this.cameraMode !== 'fp') {
      this.stageCamOrbitYaw = Math.max(-1.18, Math.min(1.18, (this.stageCamOrbitYaw || 0) - dx * sens));
      this.stageCamOrbitPitch = Math.max(-0.25, Math.min(0.42, (this.stageCamOrbitPitch || 0) - dy * sens));
      return;
    }
    this.playerYaw -= dx * sens;
    this.playerPitch = Math.max(-0.75, Math.min(0.85, this.playerPitch - dy * sens));
  }

  setCameraPhotoParams({ zoom, tracking, exposure }) {
    if (zoom !== undefined) {
      this.cameraZoom = Math.max(0.5, Math.min(20, zoom));
      const targetFov = Math.max(4.5, Math.min(86, this.baseFov / this.cameraZoom));
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }
    if (tracking !== undefined) this.trackingOshi = tracking;
    if (exposure !== undefined) {
      this.exposureBoost = exposure;
      this.renderer.toneMappingExposure = 1.12 + exposure * 0.45;
    }
  }

  isAtFrontRail() {
    if (!this.area || !this.area.isFloor) return false;
    return this.playerPos.z <= this.area.zRange[0] + 0.85;
  }

  setCrowdSettings(opts) {
    this.crowdSystem.setSettings(opts);
  }

  triggerSecurityArrest(reason) {
    return this.crowdSystem.triggerSecurityArrest(reason, this.playerPos);
  }

  pushSecurityResist() {
    if (this.railClimbQte?.active) {
      this.railClimbQte.progress = Math.min(1.05, this.railClimbQte.progress + 0.21);
      if (this.railClimbQte.progress >= 1.0) this.railClimbQte.escapedReady = true;
      this.railClimbQte.jolt = 0.16;
      this.triggerImpactShake(0.07, 0.12);
      return true;
    }
    const ok = this.crowdSystem.pushSecurityResist();
    if (ok) this.triggerImpactShake(0.08, 0.14);
    return ok;
  }

  getSecurityQteState() {
    if (this.securityQteState?.active) {
      return { ...this.securityQteState, kind: 'security_grab' };
    }
    if (this.railClimbQte?.active) {
      return {
        active: true,
        kind: 'rail_climb',
        progress: Math.min(1, this.railClimbQte.progress),
        remaining: this.railClimbQte.remaining,
        duration: this.railClimbQte.duration,
        reason: '冲浪登台',
      };
    }
    return null;
  }

  getStageDivePhase() {
    return ['stage_climb', 'stage_edge', 'stage_dive', 'crowd_surf_back'].includes(this.specialPose?.type)
      ? this.specialPose.type
      : null;
  }

  startStageInvasionSequence() {
    this.stageCamOrbitYaw = 0;
    this.stageCamOrbitPitch = 0;
    const stageHalfW = Math.max(2.2, (this.venue?.stageWidth || 10) * 0.32);
    this.specialPose = {
      type: 'stage_climb',
      timer: 0.95,
      total: 0.95,
      startX: this.playerPos.x,
      startZ: this.playerPos.z,
      targetX: Math.max(-stageHalfW, Math.min(stageHalfW, this.playerPos.x)),
      targetZ: 1.55,
      startY: Math.max(0, this.lastSpecialY || 0),
    };
    this.sustainedMotion = null;
    this.masai.cancelJumpPress();
  }

  triggerStageDiveNow() {
    if (this.specialPose?.type !== 'stage_edge') return false;
    const floorArea = this.venue?.areas?.[0];
    const zMin = floorArea ? floorArea.zRange[0] : 3.2;
    const zMax = floorArea ? floorArea.zRange[1] : 15;
    this.specialPose = {
      type: 'stage_dive',
      timer: 0.95,
      total: 0.95,
      startX: this.playerPos.x,
      startZ: this.playerPos.z,
      targetZ: Math.min(zMax - 2.2, Math.max(zMin + 2.65, this.playerPos.z + 3.6)),
      startY: this.venue?.stageHeight || 1.15,
      stageDiveProgress: 0,
    };
    this.playerYaw = Math.PI;
    this.spawnShockwave({ x: this.playerPos.x, y: (this.venue?.stageHeight || 1.15) + 0.15, z: this.playerPos.z }, '#38bdf8', 2.8);
    this.triggerImpactShake(0.14, 0.24);
    this.onSecurityEvent?.({ type: 'stage_dive_launch' });
    return true;
  }

  _getSafeStageScreenFrontZ() {
    const screenZ = this.screenBounds?.pos?.z ?? (-(this.venue?.stageDepth || 5.0) + 2.35);
    return screenZ + 0.72;
  }

  exitStageToFloor() {
    if (this.specialPose?.type !== 'stage_edge') return false;
    const floorArea = this.venue?.areas?.[0];
    const zMin = floorArea ? floorArea.zRange[0] : 3.2;
    const halfFloorW = Math.max(2.2, (this.venue?.floorWidth || 12) * 0.40);
    this.specialPose = {
      type: 'stage_exit_jump',
      timer: 0.78,
      total: 0.78,
      startX: this.playerPos.x,
      startZ: this.playerPos.z,
      targetX: Math.max(-halfFloorW, Math.min(halfFloorW, this.playerPos.x)),
      targetZ: zMin + 0.68,
      startY: this.venue?.stageHeight || 1.15,
      touchdownFired: false,
    };
    this._stageWalkSpeed = 0;
    this.triggerImpactShake(0.06, 0.14);
    return true;
  }

  triggerMonkeyRaid() {
    return this.crowdSystem.triggerMonkeyRaid();
  }

  triggerMassSurf(dur = 12.0) {
    this.crowdSystem.triggerMassSurf(dur);
  }

  triggerMassLift(dur = 10.5) {
    this.crowdSystem.triggerMassLift(dur);
  }

  triggerMassMasai(dur = 16.0) {
    this.crowdSystem.triggerMassMasai(dur);
  }

  getCrowdStats() {
    return this.crowdStats;
  }

  // 舞台前沿高压 CO2 气柱喷射特效（6 门垂直气柱伴随雾化膨胀与淡出，吸收自 HEROINES LIVE！）
  triggerCo2Jets() {
    if (!this.venue || !this.fxGroup) return;
    const span = Math.min(12.5, (this.venue.stageWidth || 10) * 0.86);
    const stageY = this.venue.stageHeight || 1.0;
    const count = 6;
    for (let i = 0; i < count; i++) {
      const frac = count === 1 ? 0 : i / (count - 1) - 0.5;
      const x = frac * span;
      const geo = new THREE.ConeGeometry(0.46, 4.2, 12, 1, true);
      geo.translate(0, 2.1, 0);
      const mat = new THREE.MeshBasicMaterial({
        color: '#e0f2fe',
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, stageY, 2.12);
      mesh.rotation.x = 0.14; // 略微朝观众席斜喷气浪！
      mesh.scale.set(0.35, 0.08, 0.35);
      this.fxGroup.add(mesh);
      this.co2Plumes.push({ mesh, age: 0, dur: 1.35 + (i % 2) * 0.14, seed: i * 1.3 });
    }
  }

  triggerImpactShake(amp = 0.12, dur = 0.2) {
    this.impactShakeAmp = Math.max(this.impactShakeAmp, amp);
    this.impactShakeTimer = Math.max(this.impactShakeTimer, dur);
  }

  spawnShockwave(pos, colorHex = '#f43f5e', maxRadius = 2.2) {
    if (!pos || !this.fxGroup) return;
    const geo = new THREE.RingGeometry(0.18, 0.34, 28);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(geo, mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pos.x, Math.max(0.06, pos.y || 0.08), pos.z);
    this.fxGroup.add(ring);
    this.shockwaves.push({ mesh: ring, age: 0, dur: 0.36, maxScale: maxRadius / 0.34 });
  }

  setCrowdEventCallback(fn) {
    this.crowdSystem.onCrowdEventLabel = fn;
  }

  setCrowdFormation(mode, duration = 9.0) {
    this.crowdSystem.setMode(mode, duration);
  }

  addCirclePeople(delta = 2) {
    return this.crowdSystem.addCirclePeople(delta);
  }

  // 按住 T 键（或手机按钮）持续开大闪 UO 并在胸前握底交替滚转（1:1 MygoLivePractice UO グルグル）！同时引爆全场「宴 / 空」猴子跟随滚转！
  setUoSpin(active) {
    if (active) {
      const wasActive = this.uoSpinActive;
      this.uoSpinActive = true;
      this.uoFlashTimer = Math.max(this.uoFlashTimer, 6.0);
      this.sustainedMotion = null;
      this.actionState = { type: 'uo_spin', timer: 0, duration: 99999 };
      if (!wasActive) {
        this.uoSpinStartMs = performance.now();
        this.uoPhase = 0;
        this.spawnShockwave(
          { x: this.playerPos.x, y: (this.area?.elevation || 0) + 1.35, z: this.playerPos.z - 0.3 },
          '#ff8811',
          2.2
        );
        this.crowdSystem.propagatePlayerAction('uo', this.playerPos);
        this.crowdSystem.setCircleWotageiMove('uo_spin', 7.5);
        this.crowdSystem.triggerCrowdUoSpin(8.0);
      }
      this._syncPlayerVisuals();
    } else if (this.uoSpinActive) {
      this.uoSpinActive = false;
      if (this.actionState.type === 'uo_spin') {
        this.actionState = { type: 'idle', timer: 0, duration: 0.3 };
      }
      this._syncPlayerVisuals();
    }
  }

  // 计算 3D 舞台主大屏在浏览器视口中的精确 CSS 矩形（供官方 B站 MV 一键切换投到舞台大屏！）
  getStageScreenViewportRect() {
    if (!this.camera || !this.screenBounds) return null;
    const { w, h, pos } = this.screenBounds;
    const hw = w * 0.5;
    const hh = h * 0.5;
    const corners = [
      new THREE.Vector3(pos.x - hw, pos.y + hh, pos.z),
      new THREE.Vector3(pos.x + hw, pos.y + hh, pos.z),
      new THREE.Vector3(pos.x - hw, pos.y - hh, pos.z),
      new THREE.Vector3(pos.x + hw, pos.y - hh, pos.z),
    ];
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    let inFront = 0;
    for (const c of corners) {
      c.project(this.camera);
      if (c.z >= -1 && c.z <= 1) inFront++;
      const sx = (c.x * 0.5 + 0.5) * this.width;
      const sy = (-c.y * 0.5 + 0.5) * this.height;
      if (sx < minX) minX = sx;
      if (sx > maxX) maxX = sx;
      if (sy < minY) minY = sy;
      if (sy > maxY) maxY = sy;
    }
    const rectW = maxX - minX;
    const rectH = maxY - minY;
    if (inFront < 2 || rectW < 110 || rectH < 64 || maxX < 0 || minX > this.width || maxY < 0 || minY > this.height) {
      return { visible: false, left: 0, top: 0, width: 0, height: 0 };
    }
    return {
      visible: true,
      left: Math.round(Math.max(8, minX)),
      top: Math.round(Math.max(46, minY)),
      width: Math.round(Math.min(this.width - 16, rectW)),
      height: Math.round(Math.min(this.height * 0.54, rectH)),
    };
  }

  triggerChargedJump(power = 1.0) {
    // 长按蓄力松手触发超高玛赛/栏杆跳
    this.actionState = { type: 'masai', timer: 0, duration: 0.65 };
    if (this.jumpOffset <= 0.12) {
      this.jumpVel = 5.2 + power * 3.4;
    }
  }

  setSustainedMotion(actionId) {
    this.sustainedMotion = actionId || null;
    this.continuousOchisabi = actionId === 'ochisabi';
    this.continuousKobushi = actionId === 'ochi_kobushi';
    if (actionId) {
      this.specialPose = { type: null, timer: 0 };
      if (actionId === 'ochi_kobushi') {
        this.grippingRail = this.isAtFrontRail();
        this.masai.railGrip = this.isAtFrontRail();
      } else {
        this.grippingRail = false;
      }
      this.actionState = { type: actionId, timer: 0, duration: 99999 };
      if (actionId === 'send_heart') {
        this._spawnHearts(this.camera.position.clone().add(new THREE.Vector3(0, 0.1, -1.2)), 8);
        this.sustainedHeartTimer = 2.2;
      }
      this.crowdSystem.propagatePlayerAction(actionId, this.playerPos);
    } else {
      this.actionState = { type: 'idle', timer: 0, duration: 0.4 };
    }
  }

  toggleOchisabiContinuous(on) {
    this.setSustainedMotion(on ? 'ochisabi' : null);
  }

  toggleKobushiContinuous(on) {
    this.setSustainedMotion(on ? 'ochi_kobushi' : null);
  }

  triggerCameraMotion(camMotionId) {
    if (camMotionId === 'cam_masai') {
      this.jumpVel = 6.2;
    } else if (camMotionId === 'cam_crouch') {
      this.cameraCrouchOffset = this.cameraCrouchOffset < -0.2 ? 0 : -0.58;
    } else if (camMotionId === 'cam_hype') {
      this.jumpVel = 4.2;
      this.actionState = { type: 'call', timer: 0, duration: 0.8 };
    } else {
      this.actionState = { type: 'aiai', timer: 0, duration: 0.8 };
    }
  }

  releaseSpecialPose() {
    this.specialPose = { type: null, timer: 0 };
  }

  triggerAction(actionId) {
    const undergroundWotagei = ['thundersnake', 'dragoon_spear', 'muramasa', 'zensnake'];
    const longWotagei = [...undergroundWotagei, 'rosario', 'amaterasu', 'romance', 'oad'];
    const hcMove = HARDCORE_MOVES.find((m) => m.id === actionId);
    const dur = hcMove
      ? hcMove.duration
      : WOTAGEI_1TO1_IDS.has(actionId)
      ? getWotageiDurationSec(actionId, this.currentBpm)
      : actionId === 'elbow_push'
      ? 0.56
      : actionId === 'ochi_kobushi'
      ? 2.6
      : actionId === 'rosario' || actionId === 'amaterasu'
      ? 4.0
      : actionId === 'romance'
      ? 3.8
      : actionId === 'furicopy' || actionId === 'uo'
      ? 3.4
      : actionId === 'oad'
      ? 3.2
      : longWotagei.includes(actionId)
      ? 3.6
      : actionId === 'open_circle'
      ? 2.2
      : actionId === 'highfive'
      ? 1.25
      : actionId === 'center_aiaiai'
      ? (16 * 60) / Math.max(120, Math.min(220, this.currentBpm || 180))
      : actionId === 'dogeza_kecha'
      ? 2.8
      : actionId === 'jizo'
      ? 2.4
      : actionId === 'twostep'
      ? 2.4
      : actionId === 'kecha' || actionId === 'clap'
      ? 1.8
      : 0.85;

    if (undergroundWotagei.includes(actionId)) {
      this.crowdSystem.setCircleWotageiMove(actionId, dur);
    }

    this.actionState = { type: actionId, timer: 0, duration: dur };

    // 除地藏/跳跃外，动作时松开最前栏杆
    if (!['jizo', 'jump', 'masai'].includes(actionId)) {
      this.grippingRail = false;
    }

    if (actionId === 'elbow_push') {
      const fx = -Math.sin(this.playerYaw);
      const fz = -Math.cos(this.playerYaw);
      this.elbowBurstTimer = 0.48;
      this.elbowForward.set(fx, 0, fz);
      const shovedCount = this.crowdSystem.applyElbowShove(this.playerPos, fx, fz);
      this.onElbowShove?.(shovedCount);
    }

    const startSeamlessPose = (nextType, durationSec) => {
      // 保留当前姿态四元数与离地高度，让 リフト <-> ダイブ <-> サーフ 任意切换零落地、零瞬移无缝衔接！
      if (this.playerAvatar) {
        this._qPrevPose.copy(this.playerAvatar.root.quaternion);
      } else {
        this._qPrevPose.identity();
      }
      this.poseTransition = 0;
      const fromY = this.lastSpecialY > 0.25 ? this.lastSpecialY : 0;
      this.specialPose = {
        type: nextType,
        timer: durationSec,
        total: durationSec,
        startY: fromY,
        fromType: this.specialPose?.type || null,
      };
    };

    if (actionId === 'jump' || actionId === 'oshijump' || actionId === 'masai') {
      if (this.jumpOffset <= 0.1) {
        this.jumpVel = actionId === 'oshijump' ? 6.8 : actionId === 'masai' ? 7.6 : 5.4;
      }
    } else if (actionId === 'spin') {
      this.spinRemaining = Math.PI * 2;
    } else if (actionId === 'send_heart') {
      this._spawnHearts(this.camera.position.clone().add(new THREE.Vector3(0, 0.1, -1.2)), 8);
    } else if (actionId === 'uo') {
      this.uoFlashTimer = 4.8;
      this._syncPlayerVisuals();
    } else if (actionId === 'open_circle') {
      this.specialPose = { type: null, timer: 0 };
      this.crowdSystem.setMode('open_circle', 9999);
      if (this.area?.isFloor) {
        const [zMin, zMax] = this.area.zRange;
        this.playerPos.x = 0;
        this.playerPos.z = Math.min(zMax - 2.6, zMin + 5.6);
      }
    } else if (actionId === 'circle' || actionId === 'circle_cw') {
      this.crowdSystem.setMode('circle_cw', 18.0);
    } else if (actionId === 'circle_ccw') {
      this.crowdSystem.setMode('circle_ccw', 18.0);
    } else if (actionId === 'mosh') {
      this.crowdSystem.setMode('mosh', 12.0);
    } else if (actionId === 'wall_of_death') {
      this.specialPose = { type: null, timer: 0 };
      this.crowdSystem.setMode('wall_of_death', 12.5);
    } else if (actionId === 'center_aiaiai') {
      this.specialPose = { type: null, timer: 0 };
      const nagoyaDur = (16 * 60) / Math.max(120, Math.min(220, this.currentBpm || 180));
      this.crowdSystem.setMode('center_aiaiai', nagoyaDur);
      // 玩家顺势站到圆心位置作为领舞，精准覆盖两个 8 拍小节（16拍）！
      if (this.area?.isFloor) {
        const [zMin, zMax] = this.area.zRange;
        this.playerPos.x = 0;
        this.playerPos.z = Math.min(zMax - 2.6, zMin + 5.6);
      }
    } else if (actionId === 'mass_surf') {
      this.crowdSystem.triggerMassSurf(12.5);
      startSeamlessPose('surf', 7.0);
    } else if (actionId === 'mass_lift') {
      this.crowdSystem.triggerMassLift(12.0);
      startSeamlessPose('lift', 10.5);
    } else if (actionId === 'mass_masai') {
      this.crowdSystem.triggerMassMasai(16.0);
      this.specialPose = { type: null, timer: 0 };
      if (this.jumpOffset <= 0.1) {
        this.jumpVel = 7.2;
      }
    } else if (actionId === 'highfive') {
      this.spawnShockwave({ x: this.playerPos.x, y: (this.area?.elevation || 0) + 1.35, z: this.playerPos.z - 0.35 }, '#facc15', 1.35);
    } else if (actionId === 'hardcore_pit') {
      this.specialPose = { type: null, timer: 0 };
      this.crowdSystem.setMode('hardcore_pit', 24.0);
      if (this.area?.isFloor) {
        const [zMin, zMax] = this.area.zRange;
        this.playerPos.x = 0;
        this.playerPos.z = Math.min(zMax - 2.6, zMin + 5.6);
      }
      this.actionState = { type: 'hc_twostep', timer: 0, duration: 2.1 };
    } else if (HARDCORE_MOVE_IDS.has(actionId)) {
      this.specialPose = { type: null, timer: 0 };
      if (this.crowdSystem.crowdMode !== 'hardcore_pit') {
        this.crowdSystem.setMode('hardcore_pit', 24.0);
      } else {
        this.crowdSystem.crowdModeTimer = Math.max(this.crowdSystem.crowdModeTimer, 16.0);
      }
      this.crowdSystem.inviteHardcoreNpcJoiner(actionId);
    } else if (actionId === 'compress') {
      this.crowdSystem.setMode('compress', 9.0);
    } else if (actionId === 'lift') {
      startSeamlessPose('lift', 8.0);
    } else if (actionId === 'cavalry_ride') {
      this.crowdSystem.setMode('mosh', 11.0);
      startSeamlessPose('cavalry_ride', 9.0);
    } else if (actionId === 'surf') {
      startSeamlessPose('surf', 7.0);
    } else if (actionId === 'dive') {
      startSeamlessPose('dive', 6.5);
    }

    // 向周围观众扩散涟漪传染波，带动现场一起沸腾！
    this.crowdSystem.propagatePlayerAction(actionId, this.playerPos);
  }

  triggerResEvent(memberId, resType) {
    const isFront = this.isAtFrontRail();
    this.activeRes = {
      memberId,
      type: resType,
      timer: 5.5,
      isFrontCrouch: isFront && resType.id === 'crouch',
    };
    this.crowdSystem.notifyPlayerRes();

    const idol = this.idols.find((i) => i.member.id === memberId) || this.idols[0];
    if (idol) {
      idol.headMat.map = idol.winkFaceTex;
      idol.headMat.needsUpdate = true;
      this._spawnHearts(idol.root.position.clone().add(new THREE.Vector3(0, 1.5, 0)), 14);
    }
  }

  triggerConfetti() {
    if (!this.venue || !this.confettiData.length) return;
    const sw = this.venue.stageWidth * 0.5;
    const sh = this.venue.stageHeight + 0.5;
    for (let i = 0; i < this.confettiData.length; i++) {
      const p = this.confettiData[i];
      const side = i % 2 === 0 ? -1 : 1;
      p.pos.set(side * (sw * 0.72 + (Math.random() - 0.5) * 2), sh, 1.8);
      p.vel.set(
        -side * (2.5 + Math.random() * 5.5) + (Math.random() - 0.5) * 4,
        7.5 + Math.random() * 7.0,
        3.5 + Math.random() * 9.5
      );
      p.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      p.rotVel.set((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8);
      p.active = true;
      p.life = 7.5 + Math.random() * 4.5;
    }
  }

  capturePhoto(hideRig = true) {
    const prevVis = this.fpRig.rig.visible;
    if (hideRig) this.fpRig.rig.visible = false;
    this.renderer.render(this.scene, this.camera);
    const dataUrl = this.renderer.domElement.toDataURL('image/jpeg', 0.9);
    this.fpRig.rig.visible = prevVis;
    return dataUrl;
  }

  captureOshiCloseUp() {
    const idol = this.idols.find((i) => i.member.id === this.oshiId) || this.idols[0];
    if (!idol) return this.capturePhoto(true);
    const prevVis = this.fpRig.rig.visible;
    this.fpRig.rig.visible = false;

    const tempCam = new THREE.PerspectiveCamera(32, 3 / 4, 0.1, 50);
    const worldPos = new THREE.Vector3();
    idol.root.getWorldPosition(worldPos);
    tempCam.position.set(worldPos.x, worldPos.y + 1.26, worldPos.z + 2.15);
    tempCam.lookAt(worldPos.x, worldPos.y + 1.15, worldPos.z);

    const prevW = this.width;
    const prevH = this.height;
    this.renderer.setSize(480, 640, false);
    this.renderer.render(this.scene, tempCam);
    const dataUrl = this.renderer.domElement.toDataURL('image/jpeg', 0.92);
    this.renderer.setSize(prevW, prevH, false);
    this.fpRig.rig.visible = prevVis;
    return dataUrl;
  }

  // --- 私有构建方法 ---

  _clearGroup(grp) {
    while (grp.children.length > 0) grp.remove(grp.children[0]);
  }

  _syncPlayerVisuals() {
    const col = this.uoFlashTimer > 0 ? new THREE.Color('#ff7b00') : this.penlightColor;
    const showFP = this.mode !== 'lobby' && this.cameraMode === 'fp';
    const activeAct = this.sustainedMotion || this.actionState.type;
    const bareHands =
      this.masai.shodoCharging ||
      this.masai.handstandActive ||
      HARDCORE_MOVE_IDS.has(activeAct) ||
      [
        'ochi_kobushi',
        'elbow_push',
        'kecha',
        'dogeza_kecha',
        'clap',
        'send_heart',
        'compress',
      ].includes(activeAct);
    const isActRunning =
      Boolean(this.sustainedMotion) ||
      (this.actionState.type !== 'idle' && this.actionState.timer < this.actionState.duration);
    const isRailGrip = !isActRunning && this.grippingRail && this.isAtFrontRail() && !this.masai.isAirborne;
    const forceDualWotagei =
      this.uoSpinActive ||
      ['thundersnake', 'dragoon_spear', 'muramasa', 'zensnake', 'rosario', 'amaterasu', 'romance', 'oad', 'uo', 'uo_spin'].includes(
        activeAct
      );
    const uoGlowing = this.uoFlashTimer > 0 || this.uoSpinActive;

    this.fpRig.syncStyle(
      showFP,
      this.penlightOn || forceDualWotagei || uoGlowing,
      this.dualPenlight || forceDualWotagei || uoGlowing,
      isRailGrip,
      bareHands,
      this.activeOpenPalmMask,
      this.activePointMask,
      col,
      uoGlowing
    );

    if (this.playerAvatar) {
      this.playerAvatar.root.visible = this.mode !== 'lobby' && this.cameraMode !== 'fp';
      this.playerAvatar.setPenlightStyle(
        (this.penlightOn || forceDualWotagei || uoGlowing) && !isRailGrip && !bareHands,
        this.dualPenlight || forceDualWotagei || uoGlowing,
        col,
        uoGlowing
      );
    }
  }

  async _buildStarryVenueAsync(v, loadToken) {
    this._applyVenueLightingProfile(v);
    this.onVenueLoadingChange?.(true, v.shortName);

    try {
      const res = await loadStarryVenueIntoGroup(v, this.venueGroup, {
        initialMainScreenMap: this.videoTexture || this.stageScreen.tex,
        sideImagTexture: this.imagTarget.texture,
      });
      if (!res || loadToken !== this._venueLoadToken) return;

      if (res.mainScreenMesh) {
        this.mainScreenMesh = res.mainScreenMesh;
        this.mainScreenMesh.material.map = this.videoTexture || this.stageScreen.tex;
        this.mainScreenMesh.material.toneMapped = false;
        this.mainScreenMesh.material.needsUpdate = true;
      }
      if (res.mainScreenBounds) {
        this.screenBounds = res.mainScreenBounds;
      }
      if (res.sideScreenMeshes?.length) {
        this.sideScreenMeshes = res.sideScreenMeshes;
      }
      if (res.frontBarrierGroup) {
        this.frontBarrierGroup = res.frontBarrierGroup;
        this.frontBarrierGroupOriginZ = 0; // STARRY 前栏外层容器初始位于 World Z=0，内部子组已精确对齐至真实栏杆位置
      }
      this.onVenueLoadingChange?.(false);
    } catch (err) {
      if (loadToken !== this._venueLoadToken) return;
      console.error('Failed to load STARRY venue, falling back to procedural stage:', err);
      this._clearGroup(this.venueGroup);
      this._buildVenue(v);
      this.onVenueLoadingChange?.(false);
    }
  }

  _buildVenue(v) {
    // 1. 地面
    const floorGeo = new THREE.PlaneGeometry(v.floorWidth + 14, v.floorDepth + 24);
    const floorMat = new THREE.MeshStandardMaterial({
      color: v.outdoor ? '#1d3a27' : '#0f101d',
      roughness: v.outdoor ? 0.92 : 0.85,
      metalness: v.outdoor ? 0.04 : 0.15,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, v.floorDepth * 0.42);
    this.venueGroup.add(floor);

    // 2. 主舞台台体 + 彩虹发光文字前沿灯牌 (如原站 HEROINES FES 前沿灯牌)
    const stageGeo = new THREE.BoxGeometry(v.stageWidth, v.stageHeight, v.stageDepth);
    const stageMat = new THREE.MeshStandardMaterial({ color: '#181828', roughness: 0.35, metalness: 0.45 });
    const stage = new THREE.Mesh(stageGeo, stageMat);
    stage.position.set(0, v.stageHeight / 2, -v.stageDepth / 2 + 2.2);
    this.venueGroup.add(stage);

    const bannerTex = createStageEdgeBannerTexture('STARLIGHT LIVE');
    const bannerMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(v.stageWidth * 0.86, Math.min(0.88, v.stageHeight * 0.65)),
      new THREE.MeshBasicMaterial({ map: bannerTex })
    );
    bannerMesh.position.set(0, v.stageHeight * 0.52, 2.24);
    this.venueGroup.add(bannerMesh);

    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(v.stageWidth + 0.08, 0.1, 0.1),
      new THREE.MeshBasicMaterial({ color: v.accent })
    );
    trim.position.set(0, v.stageHeight - 0.05, 2.25);
    this.venueGroup.add(trim);

    // 双暗色舞台站台 (Stage Risers)
    [-2.4, 2.4].forEach((rx) => {
      const riser = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.42, 1.8), stageMat);
      riser.position.set(rx, v.stageHeight + 0.21, -v.stageDepth + 3.4);
      this.venueGroup.add(riser);
    });

    // 舞台两侧红白垂坠舞台幕布（还原剧场/Livehouse演出层次感）
    const redCurtainMat = new THREE.MeshStandardMaterial({ color: '#881337', roughness: 0.8 });
    const whiteCurtainMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.75 });
    [-1, 1].forEach((dir) => {
      const cRed = new THREE.Mesh(new THREE.BoxGeometry(1.1, 6.2, 0.45), redCurtainMat);
      cRed.position.set(dir * (v.stageWidth * 0.48), v.stageHeight + 3.1, -v.stageDepth + 2.65);
      const cWhite = new THREE.Mesh(new THREE.BoxGeometry(0.45, 6.0, 0.48), whiteCurtainMat);
      cWhite.position.set(dir * (v.stageWidth * 0.43), v.stageHeight + 3.0, -v.stageDepth + 2.75);
      this.venueGroup.add(cRed, cWhite);
    });

    // 3. 最前防冲 3 根式黑色金属栏杆 (最前柵 — 支持柵ガタ震动 & 柵蹴り晃动!) + 中场分隔栏杆
    const buildBarrierLine = (zPos, width, isFront = false) => {
      const grp = new THREE.Group();
      const railMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.85, roughness: 0.28 });
      const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, width, 12), railMat);
      topBar.rotation.z = Math.PI / 2;
      topBar.position.set(0, 1.12, 0);
      const midBar = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, width, 10), railMat);
      midBar.rotation.z = Math.PI / 2;
      midBar.position.set(0, 0.72, 0);
      const lowBar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, width, 10), railMat);
      lowBar.rotation.z = Math.PI / 2;
      lowBar.position.set(0, 0.34, 0);
      grp.add(topBar, midBar, lowBar);
      for (let x = -width / 2; x <= width / 2; x += 2.0) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 1.14, 8), railMat);
        post.position.set(x, 0.57, 0);
        grp.add(post);
      }
      if (isFront) {
        // 真实演唱会 Mojo 防冲铁马细节：防踩踢板 + 防滑底座 + 加粗圆润扶手 + 斜撑加固立柱
        const plateMat = new THREE.MeshStandardMaterial({
          color: '#2a3345',
          metalness: 0.68,
          roughness: 0.36,
        });
        const kickPlate = new THREE.Mesh(new THREE.BoxGeometry(width, 0.72, 0.045), plateMat);
        kickPlate.position.set(0, 0.44, -0.05);
        kickPlate.rotation.x = -0.12;
        grp.add(kickPlate);

        const basePlate = new THREE.Mesh(new THREE.BoxGeometry(width, 0.035, 0.42), plateMat);
        basePlate.position.set(0, 0.018, -0.06);
        grp.add(basePlate);

        const handleMat = new THREE.MeshStandardMaterial({
          color: '#334155',
          metalness: 0.88,
          roughness: 0.22,
        });
        const handRail = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, width, 12), handleMat);
        handRail.rotation.z = Math.PI / 2;
        handRail.position.set(0, 1.16, 0);
        grp.add(handRail);

        const footMat = new THREE.MeshStandardMaterial({ color: '#1b2230', metalness: 0.72, roughness: 0.34 });
        for (let x = -width / 2 + 0.5; x <= width / 2 - 0.5; x += 1.5) {
          const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 1.28, 6), footMat);
          brace.position.set(x, 0.62, -0.13);
          brace.rotation.x = -0.32;
          grp.add(brace);
        }
      }
      grp.position.set(0, 0, zPos);
      this.venueGroup.add(grp);
      if (isFront) {
        this.frontBarrierGroup = grp;
        this.frontBarrierBaseZ = zPos;
        this.frontBarrierGroupOriginZ = zPos;
      }
    };

    const frontRailZ = v.areas[0].zRange[0] - 0.42;
    buildBarrierLine(frontRailZ, v.stageWidth + 2, true);
    // 中后场分隔栅栏
    const midRailZ = (v.areas[0].zRange[0] + v.areas[0].zRange[1]) * 0.56;
    buildBarrierLine(midRailZ, v.floorWidth * 0.86, false);

    // 4. 舞台主 LED 大屏 (STAGE VISION — 标准 16:9 原生 WebGL VideoTexture，3D 偶像永远立体在屏幕前方，绝不遮挡!)
    const scrW = Math.min(v.stageWidth * 0.74, 13.6);
    const scrH = scrW * (9 / 16);
    const scrPos = new THREE.Vector3(0, v.stageHeight + scrH / 2 + 0.75, -v.stageDepth + 2.35);
    this.screenBounds = { w: scrW, h: scrH, pos: scrPos };

    const scrMat = new THREE.MeshBasicMaterial({
      map: this.videoTexture || this.stageScreen.tex,
      toneMapped: !this.videoTexture,
    });
    const mainScreen = new THREE.Mesh(new THREE.PlaneGeometry(scrW, scrH), scrMat);
    mainScreen.position.copy(scrPos);
    this.venueGroup.add(mainScreen);
    this.mainScreenMesh = mainScreen;

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(scrW + 0.34, scrH + 0.34, 0.18),
      new THREE.MeshBasicMaterial({ color: '#2e244d' })
    );
    frame.position.set(0, v.stageHeight + scrH / 2 + 0.75, -v.stageDepth + 2.22);
    this.venueGroup.add(frame);

    // 5. 两侧竖屏实时 IMAG 特写大屏
    if (v.hasSideImag) {
      const sideW = 3.2;
      const sideH = 4.8;
      [-1, 1].forEach((dir) => {
        const sMat = new THREE.MeshBasicMaterial({ map: this.imagTarget.texture });
        const sMesh = new THREE.Mesh(new THREE.PlaneGeometry(sideW, sideH), sMat);
        sMesh.position.set(dir * (scrW / 2 + sideW / 2 + 1.3), v.stageHeight + sideH / 2 + 0.9, -v.stageDepth + 2.8);
        sMesh.rotation.y = -dir * 0.22;
        this.venueGroup.add(sMesh);
        this.sideScreenMeshes.push(sMesh);
      });
    }

    // 6. 舞台音响柱 & 顶部灯光桁架
    const spkMat = new THREE.MeshStandardMaterial({ color: '#11121c', roughness: 0.7 });
    [-1, 1].forEach((dir) => {
      const spk = new THREE.Mesh(new THREE.BoxGeometry(1.5, 3.2, 1.5), spkMat);
      spk.position.set(dir * (v.stageWidth / 2 - 0.8), v.stageHeight + 1.6, 1.1);
      this.venueGroup.add(spk);
    });

    const trussMat = new THREE.MeshStandardMaterial({ color: '#3b3d54', metalness: 0.75, roughness: 0.3 });
    const topTruss = new THREE.Mesh(new THREE.BoxGeometry(v.stageWidth + 2, 0.35, 0.35), trussMat);
    topTruss.position.set(0, Math.min(v.ceilingHeight - 1.2, 10.5), 1.6);
    this.venueGroup.add(topTruss);

    // 7. 场馆外壳与看台
    if (v.outdoor) {
      const skyDome = new THREE.Mesh(
        new THREE.SphereGeometry(92, 24, 16),
        new THREE.MeshBasicMaterial({
          map: createOutdoorFestivalSkyTexture(),
          side: THREE.BackSide,
          fog: false,
          depthWrite: false,
        })
      );
      skyDome.position.set(0, 0, v.floorDepth * 0.35);
      this.venueGroup.add(skyDome);

      const starPos = [];
      for (let i = 0; i < 600; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.random() * Math.PI * 0.45;
        const r = 75;
        starPos.push(r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi) + 8, r * Math.sin(phi) * Math.sin(theta));
      }
      const starGeo = new THREE.BufferGeometry();
      starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
      this.venueGroup.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: '#e2e8f0', size: 0.45 })));

      // 室外音乐节巨型金属桁架 PA 塔架柱 + 高跨龙门架
      const towerMetalMat = new THREE.MeshStandardMaterial({ color: '#2b3048', metalness: 0.78, roughness: 0.3 });
      const paMat = new THREE.MeshStandardMaterial({ color: '#141726', roughness: 0.7, metalness: 0.25 });
      const towerX = v.stageWidth * 0.54;
      const towerZ = 2.95;
      [-1, 1].forEach((dir) => {
        const tower = new THREE.Mesh(new THREE.BoxGeometry(0.62, 12.5, 0.62), towerMetalMat);
        tower.position.set(dir * towerX, 6.25, towerZ);
        this.venueGroup.add(tower);
        for (let y = 1.2; y < 12.2; y += 1.6) {
          const ringSeg = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.95), towerMetalMat);
          ringSeg.position.set(dir * towerX, y, towerZ);
          this.venueGroup.add(ringSeg);
        }
        const paStack = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.6, 1.25), paMat);
        paStack.position.set(dir * towerX, 10.2, towerZ);
        this.venueGroup.add(paStack);
      });
      const gantry = new THREE.Mesh(new THREE.BoxGeometry(towerX * 2 + 0.8, 0.55, 0.55), towerMetalMat);
      gantry.position.set(0, 12.3, towerZ);
      this.venueGroup.add(gantry);
      const gantryLower = new THREE.Mesh(new THREE.BoxGeometry(towerX * 2 + 0.8, 0.35, 0.4), towerMetalMat);
      gantryLower.position.set(0, 11.55, towerZ);
      this.venueGroup.add(gantryLower);
    } else {
      const hall = new THREE.Mesh(
        new THREE.BoxGeometry(v.floorWidth + 10, v.ceilingHeight, v.floorDepth + 24),
        new THREE.MeshStandardMaterial({ color: '#0c0d1b', roughness: 0.9, side: THREE.BackSide })
      );
      hall.position.set(0, v.ceilingHeight / 2, v.floorDepth * 0.38);
      this.venueGroup.add(hall);

      if (v.areas.length > 1) {
        v.areas.slice(1).forEach((stand, idx) => {
          const deck = new THREE.Mesh(
            new THREE.BoxGeometry(v.floorWidth + 6, 0.8, 9),
            new THREE.MeshStandardMaterial({ color: '#141528', roughness: 0.7 })
          );
          deck.position.set(0, stand.elevation - 0.5, stand.zRange[0] + 3.2);
          this.venueGroup.add(deck);

          [-1, 1].forEach((dir) => {
            const wing = new THREE.Mesh(
              new THREE.BoxGeometry(4.5, 0.8, v.floorDepth * 0.78),
              new THREE.MeshStandardMaterial({ color: '#141528', roughness: 0.7 })
            );
            wing.position.set(dir * (v.floorWidth / 2 + 1.5), stand.elevation - 0.4, v.floorDepth * 0.42);
            this.venueGroup.add(wing);
          });

          if (v.isArena && idx === 0) {
            const ring = new THREE.Mesh(
              new THREE.TorusGeometry(9.5, 0.25, 10, 48),
              new THREE.MeshBasicMaterial({ color: '#7c3aed' })
            );
            ring.rotation.x = Math.PI / 2;
            ring.position.set(0, v.ceilingHeight - 2.2, 10);
            this.venueGroup.add(ring);

            // 外圈青蓝发光穹顶环 + 8 盏沿环悬吊发光灯头球
            const outerRing = new THREE.Mesh(
              new THREE.TorusGeometry(14.5, 0.22, 10, 64),
              new THREE.MeshBasicMaterial({ color: '#38bdf8' })
            );
            outerRing.rotation.x = Math.PI / 2;
            outerRing.position.set(0, v.ceilingHeight - 2.65, 10);
            this.venueGroup.add(outerRing);

            for (let i = 0; i < 8; i++) {
              const a = (i / 8) * Math.PI * 2;
              const lamp = new THREE.Mesh(
                new THREE.SphereGeometry(0.34, 12, 10),
                new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#38bdf8' : '#c084fc' })
              );
              lamp.position.set(Math.cos(a) * 14.5, v.ceilingHeight - 2.35, 10 + Math.sin(a) * 14.5);
              this.venueGroup.add(lamp);
            }
          }
        });
      }
    }
  }

  _applyVenueLightingProfile(v) {
    if (!v) return;
    const profile = v.outdoor ? 'outdoor' : v.isArena ? 'arena' : 'livehouse';
    this.venueLightingProfile = profile;

    if (profile === 'outdoor') {
      // 室外音乐节：明亮通透的夏日黄金时刻露天大场
      this.ambientLight.color.set('#ffd9b3');
      this.ambientLight.intensity = 1.12;
      this.hemiLight.color.set('#93c5fd');
      this.hemiLight.groundColor.set('#28462c');
      this.hemiLight.intensity = 0.88;
      this.sunLight.intensity = 1.25;
      this.stageFrontLight.intensity = 46;
      this.stageRimLight.color.set('#fdba74');
      this.stageRimLight.intensity = 1.15;
      this.stageWashL.position.set(-8.5, v.stageHeight + 4.2, 3.5);
      this.stageWashR.position.set(8.5, v.stageHeight + 4.2, 3.5);
      this.scene.background = new THREE.Color('#1d2042');
      this.scene.fog = new THREE.FogExp2('#2a2346', 0.0055);
      return;
    }

    if (profile === 'arena') {
      // 万人体育馆：宏伟蓝紫巨蛋穹顶气场
      this.ambientLight.color.set('#6474b8');
      this.ambientLight.intensity = 0.86;
      this.hemiLight.color.set('#60a5fa');
      this.hemiLight.groundColor.set('#141830');
      this.hemiLight.intensity = 0.62;
      this.sunLight.intensity = 0;
      this.stageFrontLight.intensity = 76;
      this.stageRimLight.color.set('#38bdf8');
      this.stageRimLight.intensity = 1.25;
      this.stageWashL.position.set(-9.5, v.stageHeight + 4.8, 4.2);
      this.stageWashR.position.set(9.5, v.stageHeight + 4.8, 4.2);
      this.scene.background = new THREE.Color('#060918');
      this.scene.fog = new THREE.FogExp2('#080d22', 0.0068);
      return;
    }

    // 室内地偶 Livehouse：通透有活力的炫彩舞台
    this.ambientLight.color.set('#736aa8');
    this.ambientLight.intensity = 0.88;
    this.hemiLight.color.set('#a78bfa');
    this.hemiLight.groundColor.set('#221836');
    this.hemiLight.intensity = 0.52;
    this.sunLight.intensity = 0;
    this.stageFrontLight.intensity = 62;
    this.stageRimLight.color.set('#f472b6');
    this.stageRimLight.intensity = 1.05;
    const washSpan = Math.min(6.5, v.stageWidth * 0.42);
    this.stageWashL.position.set(-washSpan, v.stageHeight + 2.6, 2.8);
    this.stageWashR.position.set(washSpan, v.stageHeight + 2.6, 2.8);
    this.scene.background = new THREE.Color('#090816');
    this.scene.fog = new THREE.FogExp2('#0c0a1d', 0.012);
  }

  _buildSpotlights(v) {
    const profile = this.venueLightingProfile || (v.outdoor ? 'outdoor' : v.isArena ? 'arena' : 'livehouse');
    const pushBeam = (opts) => {
      const {
        color,
        x,
        y,
        z,
        radius,
        height,
        role,
        phase = 0,
        opacity = 0.14,
        central = false,
        orbitAngle = 0,
        coneSegments = 14,
        initRotX = 0,
        initRotZ = 0,
      } = opts;
      const geo = new THREE.ConeGeometry(radius, height, coneSegments, 1, true);
      geo.translate(0, -height / 2, 0);
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.rotation.x = initRotX;
      mesh.rotation.z = initRotZ;
      this.fxGroup.add(mesh);
      this.spotBeams.push({
        mesh,
        mat,
        color,
        baseColor: new THREE.Color(color),
        baseX: x,
        baseY: y,
        baseZ: z,
        role,
        phase,
        beamH: height,
        central,
        orbitAngle,
      });
    };

    if (profile === 'outdoor') {
      // 室外音乐节：6 束舞台顶架彩光 + 6 束塔顶射向暮色夜空的超长远距探照光柱
      const topPalette = ['#fdba74', '#fb7185', '#38bdf8', '#c084fc', '#facc15', '#f472b6'];
      const topY = Math.min(v.ceilingHeight - 1.0, 11.2);
      for (let i = 0; i < 6; i++) {
        const x = (i / 5 - 0.5) * (v.stageWidth * 0.86);
        pushBeam({
          color: topPalette[i % topPalette.length],
          x,
          y: topY,
          z: 1.6,
          radius: 2.4,
          height: 22,
          role: 'top',
          phase: i * 1.05,
          central: i === 2 || i === 3,
          initRotX: 0.22,
        });
      }
      const skyPalette = ['#fff1d6', '#fde68a', '#bae6fd', '#fde68a', '#fff1d6', '#bae6fd'];
      const towerX = v.stageWidth * 0.54;
      for (let i = 0; i < 6; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const k = Math.floor(i / 2);
        pushBeam({
          color: skyPalette[i],
          x: side * towerX,
          y: 12.35,
          z: 2.85 + k * 0.45,
          radius: 1.5,
          height: 34,
          role: 'sky_search',
          phase: i * 0.9,
          initRotX: Math.PI + 0.18,
          initRotZ: side * 0.18,
        });
      }
      return;
    }

    if (profile === 'arena') {
      // 万人体育馆：8 束高空穹顶环俯照光柱 + 6 束舞台前沿锐利扇形激光
      const domePalette = ['#38bdf8', '#818cf8', '#c084fc', '#38bdf8', '#f472b6', '#60a5fa', '#a855f7', '#22d3ee'];
      const domeY = v.ceilingHeight - 2.2;
      for (let i = 0; i < 8; i++) {
        const orbitAngle = -Math.PI / 2 + (i - 3.5) * (Math.PI / 4);
        const x = Math.cos(orbitAngle) * 10;
        const z = 10 + Math.sin(orbitAngle) * 10;
        pushBeam({
          color: domePalette[i % domePalette.length],
          x,
          y: domeY,
          z,
          radius: 2.6,
          height: 18,
          role: 'dome',
          phase: i * 0.8,
          central: i === 3 || i === 4,
          orbitAngle,
          initRotX: Math.sin(orbitAngle) * 0.26,
          initRotZ: -Math.cos(orbitAngle) * 0.26,
        });
      }
      const laserPalette = ['#22d3ee', '#38bdf8', '#e0f2fe', '#818cf8', '#38bdf8', '#22d3ee'];
      for (let i = 0; i < 6; i++) {
        const x = (i / 5 - 0.5) * (v.stageWidth * 0.8);
        pushBeam({
          color: laserPalette[i],
          x,
          y: v.stageHeight + 0.25,
          z: 2.45,
          radius: 1.15,
          height: 22,
          role: 'laser_fan',
          phase: i * 0.75,
          coneSegments: 12,
          initRotX: Math.PI + 0.42,
        });
      }
      return;
    }

    // 室内地偶 Livehouse：6 束顶挂主光柱 + 4 束舞台后沿低位斜射逆光（生诞祭偏樱粉暖金）
    const isBirthday = v.id === 'lianlian-birthday';
    const topPalette = isBirthday
      ? ['#f472b6', '#f9a8d4', '#ffd166', '#fb7185', '#f472b6', '#fde68a']
      : ['#ec4899', '#a855f7', '#38bdf8', '#f43f5e', '#facc15', '#c084fc'];
    const topY = Math.min(v.ceilingHeight - 0.35, 10.5);
    for (let i = 0; i < 6; i++) {
      const x = (i / 5 - 0.5) * (v.stageWidth * 0.85);
      pushBeam({
        color: topPalette[i % topPalette.length],
        x,
        y: topY,
        z: 1.4,
        radius: 2.3,
        height: 16,
        role: 'top',
        phase: i * 1.15,
        central: i === 2 || i === 3,
        initRotX: 0.24,
      });
    }
    const upPalette = ['#ec4899', '#38bdf8', '#a855f7', '#facc15'];
    for (let i = 0; i < 4; i++) {
      const x = (i / 3 - 0.5) * (v.stageWidth * 0.72);
      pushBeam({
        color: upPalette[i],
        x,
        y: v.stageHeight + 0.35,
        z: -v.stageDepth + 3.0,
        radius: 1.4,
        height: 14,
        role: 'uplight',
        phase: i * 1.3,
        initRotX: Math.PI + 0.25,
        initRotZ: (i - 1.5) * 0.16,
      });
    }
  }

  _buildIdols(venue, group, oshiId, customOshiName, customOshiColor) {
    const members = group.members.map((m) => {
      if (m.id === oshiId && customOshiName) {
        return { ...m, name: customOshiName, color: customOshiColor || m.color };
      }
      return m;
    });

    members.forEach((member, idx) => {
      const idol = buildArticulatedIdol(member, idx, members.length, venue.stageWidth, venue.stageHeight);
      if (member.id === oshiId) {
        idol.floorRing.material.opacity = 0.72;
      }
      this.idolGroup.add(idol.root);
      this.idols.push(idol);
    });
  }

  _buildCrowd(venue, group) {
    const count = venue.crowdCount || 360;
    const bodyGeo = new THREE.CylinderGeometry(0.22, 0.25, 1.42, 7);
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#141524', roughness: 0.9 });
    const stickGeo = new THREE.CylinderGeometry(0.032, 0.028, 0.46, 6);
    const stickMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });

    this.crowdBodyInst = new THREE.InstancedMesh(bodyGeo, bodyMat, count);
    this.crowdStickInst = new THREE.InstancedMesh(stickGeo, stickMat, count);
    this.crowdMeta = [];

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const memberColors = group.members.map((m) => m.color);
    const floorArea = venue.areas[0];
    const [zMin, zMax] = floorArea.zRange;

    for (let i = 0; i < count; i++) {
      const onStand = venue.areas.length > 1 && i > count * 0.74;
      let x, y, z;
      if (onStand) {
        const stand = venue.areas[1 + (i % (venue.areas.length - 1))];
        x = (Math.random() - 0.5) * (venue.floorWidth + 3);
        y = stand.elevation;
        z = stand.zRange[0] + Math.random() * (stand.zRange[1] - stand.zRange[0]);
      } else {
        x = (Math.random() - 0.5) * (venue.floorWidth * 0.92);
        y = 0;
        z = zMin + 0.45 + Math.random() * (zMax - zMin);
      }

      const hex = memberColors[i % memberColors.length];
      color.set(hex);
      this.crowdStickInst.setColorAt(i, color);

      this.crowdMeta.push({
        baseX: x,
        baseY: y,
        baseZ: z,
        onStand,
        phase: Math.random() * Math.PI * 2,
        angle: Math.atan2(z - (zMin + 6), x),
        radius: Math.max(2.2, Math.hypot(x, z - (zMin + 6))),
      });

      dummy.position.set(x, y + 0.71, z);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      this.crowdBodyInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x + 0.22, y + 1.55, z - 0.15);
      dummy.updateMatrix();
      this.crowdStickInst.setMatrixAt(i, dummy.matrix);
    }

    this.crowdStickInst.instanceColor.needsUpdate = true;
    this.crowdGroup.add(this.crowdBodyInst, this.crowdStickInst);
  }

  _buildConfettiPool() {
    const count = 240;
    const geo = new THREE.PlaneGeometry(0.14, 0.58);
    const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide });
    this.confettiMesh = new THREE.InstancedMesh(geo, mat, count);
    const palette = ['#f472b6', '#c084fc', '#38bdf8', '#facc15', '#f8fafc', '#fb7185'];
    const c = new THREE.Color();
    const dummy = new THREE.Object3D();
    dummy.scale.set(0, 0, 0);
    dummy.updateMatrix();

    for (let i = 0; i < count; i++) {
      c.set(palette[i % palette.length]);
      this.confettiMesh.setColorAt(i, c);
      this.confettiMesh.setMatrixAt(i, dummy.matrix);
      this.confettiData.push({
        active: false,
        life: 0,
        pos: new THREE.Vector3(0, -10, 0),
        vel: new THREE.Vector3(),
        rot: new THREE.Euler(),
        rotVel: new THREE.Vector3(),
      });
    }
    this.confettiMesh.instanceColor.needsUpdate = true;
    this.fxGroup.add(this.confettiMesh);
  }

  _spawnHearts(origin, count = 12) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.heartTex,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.copy(origin).add(new THREE.Vector3((Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.5, 0.3));
      const scale = 0.25 + Math.random() * 0.28;
      sprite.scale.set(scale, scale, 1);
      this.fxGroup.add(sprite);
      this.heartParticles.push({
        sprite,
        vel: new THREE.Vector3((Math.random() - 0.5) * 1.1, 1.2 + Math.random() * 1.4, 0.6 + Math.random() * 1.1),
        life: 1.6 + Math.random() * 0.9,
      });
    }
  }

  _updateStageScreenCanvas(time, energy, beatPhase) {
    if (this.videoTexture) return;
    const { ctx, canvas, tex } = this.stageScreen;
    const w = canvas.width;
    const h = canvas.height;

    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#09071a');
    grad.addColorStop(0.5, '#1c103b');
    grad.addColorStop(1, '#120826');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const pulse = (1 - beatPhase) * 0.55 + energy * 0.45;
    ctx.strokeStyle = this.screenInfo.accent || '#ec4899';
    ctx.globalAlpha = 0.25 + pulse * 0.35;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 70 + pulse * 95, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    const bars = 32;
    const barW = w / bars;
    for (let i = 0; i < bars; i++) {
      const wave = Math.abs(Math.sin(time * 5 + i * 0.45)) * (0.35 + energy * 0.9);
      const bh = Math.min(h * 0.45, 16 + wave * 95);
      ctx.fillStyle = i % 2 === 0 ? '#ec4899' : '#38bdf8';
      ctx.globalAlpha = 0.55;
      ctx.fillRect(i * barW + 3, h - bh, barW - 6, bh);
    }
    ctx.globalAlpha = 1;

    ctx.textAlign = 'center';
    ctx.fillStyle = '#c084fc';
    ctx.font = 'bold 20px "Microsoft YaHei", sans-serif';
    ctx.fillText(this.screenInfo.groupName || 'STARLIGHT LIVE', w / 2, 66);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px "Microsoft YaHei", sans-serif';
    ctx.fillText(this.screenInfo.songTitle || '星光现场', w / 2, 134);

    ctx.fillStyle = 'rgba(236, 72, 153, 0.28)';
    ctx.fillRect(w / 2 - 150, 162, 300, 38);
    ctx.fillStyle = '#f9a8d4';
    ctx.font = 'bold 18px "Microsoft YaHei", sans-serif';
    ctx.fillText(this.screenInfo.sectionLabel || 'LIVE ON AIR', w / 2, 187);

    if (this.screenInfo.callCue) {
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 28px "Microsoft YaHei", sans-serif';
      ctx.fillText(`✦ ${this.screenInfo.callCue} ✦`, w / 2, 255);
    }

    tex.needsUpdate = true;
  }

  _loop() {
    this.animFrameId = requestAnimationFrame(() => this._loop());
    const dt = Math.min(0.05, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;
    this.frameCount++;

    const audioState = this.externalAudioProvider
      ? this.externalAudioProvider()
      : { energy: 0.25, beatPhase: (elapsed * 2) % 1, exactBeat: elapsed * 2, isOchisabi: false, sectionId: 'chorus1' };

    const { energy, beatPhase, exactBeat, isOchisabi, sectionId } = audioState;

    this._updatePlayerAndCamera(dt, elapsed, exactBeat, beatPhase);
    this._updateIdols(dt, elapsed, exactBeat, beatPhase, isOchisabi);
    this._updateCrowd(dt, elapsed, beatPhase, energy, isOchisabi, sectionId);
    this._updateEffects(dt, elapsed, energy, beatPhase, isOchisabi);

    if (this.mode === 'live') {
      this._updateGazeDetection(dt);
    }

    if (this.frameCount % 3 === 0) {
      this._updateStageScreenCanvas(elapsed, energy, beatPhase);
      this._renderSideImag(elapsed);
    }

    this.renderer.render(this.scene, this.camera);
  }

  _updatePlayerAndCamera(dt, elapsed, exactBeat, beatPhase) {
    if (!this.venue || !this.area) return;

    if (this.mode === 'lobby') {
      const r = Math.min(11.5, this.venue.floorDepth * 0.54);
      const swayX = Math.min(4.6, this.venue.floorWidth * 0.32);
      const camY = Math.min(this.venue.ceilingHeight - 0.65, this.venue.stageHeight + 2.35);
      this.camera.position.set(Math.sin(elapsed * 0.24) * swayX, camY, r);
      this.camera.lookAt(0, this.venue.stageHeight + 1.15, -0.8);
      this.fpRig.rig.visible = false;
      this.leftTrail.reset();
      this.rightTrail.reset();
      if (this.playerAvatar) this.playerAvatar.root.visible = false;
      return;
    }

    // 摇杆 / WASD 水平移动 + 开肘突进爆发 + 真实人群碰撞阻挡（被黑衣安保架离期间锁定移动！）
    if (this.impactShakeTimer > 0) {
      this.impactShakeTimer = Math.max(0, this.impactShakeTimer - dt);
      if (this.impactShakeTimer <= 0) this.impactShakeAmp = 0;
    }

    if (this.railClimbQteCooldown > 0) {
      this.railClimbQteCooldown = Math.max(0, this.railClimbQteCooldown - dt);
    }

    if (this.elbowBurstTimer > 0) {
      this.elbowBurstTimer = Math.max(0, this.elbowBurstTimer - dt);
      // 开肘瞬间顺着面朝方向向前强力挤进一小段
      this.playerPos.addScaledVector(this.elbowForward, 2.35 * (this.elbowBurstTimer / 0.48) * dt);
    }

    const speed = this.elbowBurstTimer > 0 ? 6.4 : 5.2;
    const isStageSequence = ['stage_climb', 'stage_edge', 'stage_dive', 'stage_exit_jump', 'crowd_surf_back'].includes(this.specialPose?.type);
    const canFloorWalk =
      !this.isSecurityStruggling &&
      !this.isSecurityEscorting &&
      !isStageSequence &&
      !['surf', 'dive', 'lift_fall', 'cavalry_ride'].includes(this.specialPose?.type);
    const hasFloorMoveInput =
      canFloorWalk &&
      (Math.abs(this.moveInput.x) > 0.01 || Math.abs(this.moveInput.y) > 0.01);
    const isMoving = hasFloorMoveInput;
    if (canFloorWalk) {
      let targetVx = 0;
      let targetVz = 0;
      if (hasFloorMoveInput) {
        const floorSpeed = this.specialPose?.type === 'lift' ? 2.4 : speed;
        const forwardX = -Math.sin(this.playerYaw);
        const forwardZ = -Math.cos(this.playerYaw);
        const rightX = Math.cos(this.playerYaw);
        const rightZ = -Math.sin(this.playerYaw);
        targetVx = (forwardX * this.moveInput.y + rightX * this.moveInput.x) * floorSpeed;
        targetVz = (forwardZ * this.moveInput.y + rightZ * this.moveInput.x) * floorSpeed;
      }
      const accelRate = hasFloorMoveInput ? 11.5 : 14.0;
      const vAlpha = 1 - Math.exp(-accelRate * dt);
      this.playerVelX += (targetVx - this.playerVelX) * vAlpha;
      this.playerVelZ += (targetVz - this.playerVelZ) * vAlpha;
      if (Math.hypot(this.playerVelX, this.playerVelZ) > 0.02) {
        this.playerPos.x += this.playerVelX * dt;
        this.playerPos.z += this.playerVelZ * dt;
        const halfW = this.venue.floorWidth * 0.44;
        this.playerPos.x = Math.max(-halfW, Math.min(halfW, this.playerPos.x));
        if (!isStageSequence) {
          this.playerPos.z = Math.max(this.area.zRange[0], Math.min(this.area.zRange[1], this.playerPos.z));
        }
        if (!this.isAtFrontRail()) this.grippingRail = false;
      }
    } else {
      this.playerVelX *= Math.exp(-14 * dt);
      this.playerVelZ *= Math.exp(-14 * dt);
    }

    // 地面行走 & 起飞(lift)底座均受壁子/前管实体碰撞拦截！被拦住时按 B 指挥底座开肘劈开，硬顶不肘则被壁子肘翻被迫高空坠落！
    const isPlayerLifting = this.specialPose?.type === 'lift';
    const skipFloorCol = ['cavalry_ride', 'surf', 'dive', 'lift_fall', 'stage_climb', 'stage_edge', 'stage_dive', 'stage_exit_jump', 'crowd_surf_back'].includes(
      this.specialPose?.type
    );
    if (this.mode === 'live' && this.area.isFloor && !skipFloorCol) {
      const colRes = this.crowdSystem.resolvePlayerCollision(
        this.playerPos,
        this.elbowBurstTimer > 0,
        this.area,
        this.enteredAtFrontRail,
        this.entryRailX,
        isPlayerLifting,
        dt
      );
      this.crowdBlocked = (colRes.blocked || colRes.liftBlockedByWall) && (isMoving || isPlayerLifting) && this.elbowBurstTimer <= 0;
      if (colRes.liftToppled && isPlayerLifting) {
        this.specialPose = {
          type: 'lift_fall',
          timer: 0.78,
          total: 0.78,
          startY: Math.max(1.45, this.lastSpecialY || 1.66),
        };
      }
    } else {
      this.crowdBlocked = false;
    }

    // 自动切机位导演模式（包含 舞台侧拍 & 自推视角！）
    if (this.mode === 'live' && this.autoCamBeats > 0 && !this.trackingOshi) {
      const block = Math.floor(exactBeat / this.autoCamBeats);
      if (block !== this.lastAutoCamBlock) {
        this.lastAutoCamBlock = block;
        const cycle = ['overview', 'tp', 'fp', 'stage_side', 'oshi_pov', 'front', 'performer'];
        const nextMode = cycle[block % cycle.length];
        if (nextMode !== this.cameraMode) {
          this.cameraMode = nextMode;
          this.onAutoCameraSwitch?.(nextMode);
        }
      }
    }

    // 更新 1:1 letsmasai 马赛物理与栏杆交互状态机
    const atFront = this.isAtFrontRail();
    const masaiState = this.masai.update({
      dt,
      elapsed,
      exactBeat,
      isAtFrontRail: atFront,
      isKeyboardShodoHeld: this.isKeyboardShodoHeld,
    });
    this.lastMasaiUi = masaiState.ui;

    // 物理震动最前防冲栏杆（柵ガタ K / 柵蹴り E / 拳振り下ろし砸拳反冲！）
    if (this.kobushiRailJolt > 0) this.kobushiRailJolt = Math.max(0, this.kobushiRailJolt - dt);
    if (this.frontBarrierGroup) {
      const slamJolt = this.kobushiRailJolt > 0 ? Math.sin((this.kobushiRailJolt / 0.18) * Math.PI) * 0.055 : 0;
      this.frontBarrierGroup.position.x = masaiState.rattleShake + (this.kobushiRailJolt > 0 ? Math.sin(elapsed * 55) * 0.018 : 0);
      this.frontBarrierGroup.position.z = this.frontBarrierGroupOriginZ - masaiState.kickPhase * 0.07 - slamJolt;
    }

    // 跳跃物理（兼顾旧动作如 dive + 新 letsmasai 核心起跳）
    if (this.jumpOffset > 0 || this.jumpVel > 0) {
      this.jumpOffset += this.jumpVel * dt;
      this.jumpVel -= 18.5 * dt;
      if (this.jumpOffset < 0) {
        this.jumpOffset = 0;
        this.jumpVel = 0;
      }
    }

    // 特殊托举 / 骑马战 / 相对舞台横躺滚海冲浪 (Surf) / 飞跃扑入人群接横向滚海 (Dive -> Surf) 无缝衔接物理！
    let specialY = 0;
    let roll = 0;
    let surfMode = null; // null | 'dive_fly' | 'surf_roll'
    let surfPitch = 0;
    let surfRollSpin = 0;
    let diveBlendToSide = 1; // 0 = 扑跃纵飞，1 = 对舞台完全横躺滚海
    if (this.spinRemaining > 0) {
      const stepSpin = Math.min(this.spinRemaining, dt * 8.5);
      this.playerYaw += stepSpin;
      this.spinRemaining -= stepSpin;
    }

    if (this.poseTransition < 1) {
      this.poseTransition = Math.min(1, this.poseTransition + dt * 3.8);
    }

    if (this.specialPose.type) {
      this.specialPose.timer -= dt;
      const elapsedPose = (this.specialPose.total || 6.0) - this.specialPose.timer;
      const startY = this.specialPose.startY || 0;

      if (this.specialPose.type === 'lift' || this.specialPose.type === 'cavalry_ride') {
        const targetLiftY = this.specialPose.type === 'cavalry_ride' ? 0.58 : 1.54;
        const exitK = Math.min(1, Math.max(0, this.specialPose.timer / 0.45));
        const bob = this.specialPose.type === 'cavalry_ride' ? Math.abs(Math.sin(elapsed * 10.5)) * 0.14 : Math.sin(elapsed * 5.2) * 0.04;
        if (this.specialPose.type === 'lift' && startY < 0.25) {
          const climbDur = 0.62;
          const climbP = Math.min(1, elapsedPose / climbDur);
          this.specialPose.liftClimbProgress = climbP;
          const enterK = climbP < 1 ? (1 - Math.pow(1 - climbP, 2.4)) : 1;
          specialY = (startY + (targetLiftY - startY) * enterK) * exitK + bob * exitK * (climbP >= 1 ? 1 : 0);
        } else {
          this.specialPose.liftClimbProgress = 1;
          const enterK = Math.min(1, elapsedPose / 0.28);
          specialY = (startY + (targetLiftY - startY) * enterK) * exitK + bob * exitK;
        }
        if (this.specialPose.type === 'cavalry_ride') {
          roll = Math.sin(elapsed * 7.5) * 0.1 * this.cameraShakeScale;
          const halfW = Math.max(2.2, this.venue.floorWidth * 0.36);
          this.playerPos.x = Math.max(-halfW, Math.min(halfW, this.playerPos.x + Math.sin(elapsed * 2.8) * dt * 1.45));
        }
      } else if (this.specialPose.type === 'lift_fall') {
        // 💥 起飞底座被壁子狠狠肘翻 → 起飞者高空被迫翻滚坠落落地！
        const p = Math.min(1, elapsedPose / Math.max(0.1, this.specialPose.total || 0.78));
        specialY = Math.max(0, startY * (1 - p * p));
        roll = Math.sin(p * Math.PI) * 0.58 * this.cameraShakeScale;
        this.playerPos.z = Math.min(this.area.zRange[1], this.playerPos.z + dt * 1.45);
        if (this.specialPose.timer <= dt * 1.2) {
          this.spawnShockwave({ x: this.playerPos.x, y: this.area.elevation + 0.1, z: this.playerPos.z }, '#ef4444', 2.4);
          this.triggerImpactShake(0.24, 0.30);
        }
      } else if (this.specialPose.type === 'surf') {
        // 相对舞台完全横躺（头朝下手 -X、脚朝上手 +X，身体平行舞台前沿）并在人群手海上顺势向前翻滚！
        // 若由 リフト/ダイブ 无缝转入，直接从高空高度平滑衔接，零落地顿挫！
        surfMode = 'surf_roll';
        diveBlendToSide = 1;
        const enterK = Math.min(1, elapsedPose / 0.24);
        const targetSurfY = 1.88 + Math.sin(elapsed * 8.5) * 0.13 * this.cameraShakeScale;
        specialY = startY > 0.25 ? startY + (targetSurfY - startY) * enterK : targetSurfY * Math.min(1, elapsedPose / 0.22);
        surfRollSpin = elapsedPose * 4.2;
        roll = Math.sin(elapsed * 4.2) * 0.36 * this.cameraShakeScale;
        const halfW = Math.max(2.5, this.venue.floorWidth * 0.4);
        this.playerPos.x = Math.max(-halfW, Math.min(halfW, this.playerPos.x + Math.sin(elapsedPose * 1.9) * dt * 1.15));
        this.playerPos.z = Math.max(this.area.zRange[0] + 0.65, this.playerPos.z - dt * 1.35);
        if (
          elapsedPose > 0.35 &&
          this.area.isFloor &&
          this.playerPos.z <= this.area.zRange[0] + 0.72 &&
          !this.isSecurityStruggling &&
          !this.isSecurityEscorting &&
          !this.railClimbQte &&
          this.railClimbQteCooldown <= 0
        ) {
          this.railClimbQte = { active: true, kind: 'rail_climb', progress: 0.14, remaining: 2.2, duration: 2.2, escapedReady: false, jolt: 0 };
          this.specialPose.timer = Math.max(this.specialPose.timer, 2.6);
          this.onSecurityEvent?.({ type: 'rail_climb_qte_start', duration: 2.2, progress: 0.14 });
        }
      } else if (this.specialPose.type === 'dive') {
        if (elapsedPose < 0.85) {
          // 阶段 1 (0 ~ 0.85s)：从地面或托举/冲浪高空直接起飞扑跃！从 リフト 起飞更高更飘逸！
          surfMode = 'dive_fly';
          const t = elapsedPose / 0.85;
          const launchBase = Math.max(1.38, startY);
          specialY = launchBase + Math.sin(t * Math.PI) * 1.38;
          surfPitch = -(0.3 + t * (Math.PI * 0.48 - 0.3));
          diveBlendToSide = Math.max(0, (t - 0.55) / 0.45);
          surfRollSpin = 0;
          roll = Math.sin(elapsed * 9) * 0.18 * this.cameraShakeScale;
          this.playerPos.z = Math.max(this.area.zRange[0] + 0.65, this.playerPos.z - dt * 2.25);
        } else {
          // 阶段 2 (0.85s 后)：稳稳落入 4 名队友横向托举的手海，无缝转入相对舞台横躺向前滚海！
          surfMode = 'surf_roll';
          const tSide = Math.min(1, (elapsedPose - 0.85) / 0.32);
          diveBlendToSide = tSide;
          specialY = 1.88 + Math.sin(elapsed * 8.5) * 0.13 * this.cameraShakeScale;
          surfRollSpin = (elapsedPose - 0.85) * 4.2;
          roll = Math.sin(elapsed * 4.2) * 0.36 * this.cameraShakeScale;
          const halfW = Math.max(2.5, this.venue.floorWidth * 0.4);
          this.playerPos.x = Math.max(-halfW, Math.min(halfW, this.playerPos.x + Math.sin((elapsedPose - 0.85) * 1.9) * dt * 1.15));
          this.playerPos.z = Math.max(this.area.zRange[0] + 0.65, this.playerPos.z - dt * 1.35);
        }
        if (
          elapsedPose > 1.05 &&
          this.area.isFloor &&
          this.playerPos.z <= this.area.zRange[0] + 0.72 &&
          !this.isSecurityStruggling &&
          !this.isSecurityEscorting &&
          !this.railClimbQte &&
          this.railClimbQteCooldown <= 0
        ) {
          this.railClimbQte = { active: true, kind: 'rail_climb', progress: 0.14, remaining: 2.2, duration: 2.2, escapedReady: false, jolt: 0 };
          this.specialPose.timer = Math.max(this.specialPose.timer, 2.6);
          this.onSecurityEvent?.({ type: 'rail_climb_qte_start', duration: 2.2, progress: 0.14 });
        }
      } else if (this.specialPose.type === 'stage_climb') {
        const sp = this.specialPose;
        const p = Math.min(1, elapsedPose / 0.95);
        const ease = p * p * (3 - 2 * p);
        this.playerPos.x = sp.startX + (sp.targetX - sp.startX) * ease;
        this.playerPos.z = sp.startZ + (sp.targetZ - sp.startZ) * ease;
        const stageH = this.venue?.stageHeight || 1.15;
        specialY = stageH * ease + Math.sin(p * Math.PI) * 1.15;
        if (p > 0.65) this.playerYaw = Math.PI * ((p - 0.65) / 0.35);
        if (sp.timer <= dt) {
          this.specialPose = {
            type: 'stage_edge',
            timer: 9999,
            total: 9999,
            startY: stageH,
          };
          this.playerYaw = Math.PI;
          this._stageWalkSpeed = 0;
          this.onSecurityEvent?.({ type: 'stage_edge', freeRoam: true });
        }
      } else if (this.specialPose.type === 'stage_edge') {
        const stageH = this.venue?.stageHeight || 1.15;
        const moveMag = Math.hypot(this.moveInput.x, this.moveInput.y);
        this.playerYaw = Math.PI;
        const basisYaw = Math.PI - (this.cameraMode === 'fp' ? 0 : this.stageCamOrbitYaw || 0);
        const fwdX = -Math.sin(basisYaw);
        const fwdZ = -Math.cos(basisYaw);
        const rgtX = Math.cos(basisYaw);
        const rgtZ = -Math.sin(basisYaw);
        const stageSpeed = 4.5;
        const hasStageInput = moveMag > 0.02;
        const targetVx = hasStageInput ? (fwdX * this.moveInput.y + rgtX * this.moveInput.x) * stageSpeed : 0;
        const targetVz = hasStageInput ? (fwdZ * this.moveInput.y + rgtZ * this.moveInput.x) * stageSpeed : 0;
        const accelRate = hasStageInput ? 11.5 : 14.0;
        const vAlpha = 1 - Math.exp(-accelRate * dt);
        this.playerVelX += (targetVx - this.playerVelX) * vAlpha;
        this.playerVelZ += (targetVz - this.playerVelZ) * vAlpha;
        if (Math.hypot(this.playerVelX, this.playerVelZ) > 0.02) {
          this.playerPos.x += this.playerVelX * dt;
          this.playerPos.z += this.playerVelZ * dt;
        }
        const stageHalfW = Math.max(2.4, (this.venue?.stageWidth || 10) * 0.44);
        const safeScreenFrontZ = this._getSafeStageScreenFrontZ();
        const stageMinZ = Math.min(1.2, Math.max(safeScreenFrontZ + 0.55, -(this.venue?.stageDepth || 5.0) + 2.65));
        const stageMaxZ = 1.85;
        this.playerPos.x = Math.max(-stageHalfW, Math.min(stageHalfW, this.playerPos.x));
        this.playerPos.z = Math.max(stageMinZ, Math.min(stageMaxZ, this.playerPos.z));
        const stageVelMag = Math.hypot(this.playerVelX, this.playerVelZ);
        if (hasStageInput || stageVelMag > 0.3) {
          specialY = stageH + Math.abs(Math.sin(elapsed * 11.5)) * 0.07;
        } else {
          specialY = stageH + Math.abs(Math.sin(elapsed * 7.5)) * 0.06;
        }
        this._stageWalkSpeed = Math.min(1, stageVelMag / stageSpeed);
      } else if (this.specialPose.type === 'stage_dive') {
        const sp = this.specialPose;
        const t = Math.min(1, elapsedPose / 0.95);
        sp.stageDiveProgress = t;
        surfMode = 'dive_fly';
        const stageH = sp.startY || this.venue?.stageHeight || 1.15;
        specialY = stageH * (1 - t) + 1.88 * t + Math.sin(t * Math.PI) * 1.48;
        this.playerPos.z = sp.startZ + (sp.targetZ - sp.startZ) * (1 - Math.pow(1 - t, 1.45));
        this.playerYaw = Math.PI;
        surfPitch = -(0.28 + t * (Math.PI * 0.48 - 0.28));
        diveBlendToSide = Math.max(0, (t - 0.58) / 0.42);
        roll = Math.sin(elapsed * 9) * 0.16 * this.cameraShakeScale;
        if (sp.timer <= dt) {
          this.specialPose = {
            type: 'crowd_surf_back',
            timer: 4.2,
            total: 4.2,
            startY: 1.88,
          };
          this.spawnShockwave({ x: this.playerPos.x, y: 1.6, z: this.playerPos.z }, '#f472b6', 3.2);
        }
      } else if (this.specialPose.type === 'crowd_surf_back') {
        const sp = this.specialPose;
        const floorArea = this.venue?.areas?.[0];
        const zMax = floorArea ? floorArea.zRange[1] : 15;
        const halfW = Math.max(2.5, (this.venue?.floorWidth || 12) * 0.40);
        if (sp.timer > 0.65) {
          surfMode = 'surf_roll';
          diveBlendToSide = 1;
          specialY = 1.88 + Math.sin(elapsed * 8.5) * 0.12 * this.cameraShakeScale;
          surfRollSpin = -elapsedPose * 3.8;
          roll = Math.sin(elapsed * 4.2) * 0.34 * this.cameraShakeScale;
          this.playerPos.z = Math.min(zMax - 1.1, this.playerPos.z + dt * 1.65);
          this.playerPos.x = Math.max(
            -halfW,
            Math.min(halfW, this.playerPos.x + (Math.sin(elapsedPose * 2.1) * 0.95 + this.moveInput.x * 1.8) * dt)
          );
        } else {
          const dp = 1 - Math.max(0, sp.timer) / 0.65;
          surfMode = null;
          specialY = 1.88 * (1 - dp * dp);
          this.playerYaw = Math.PI * (1 - dp);
          if (sp.timer <= dt) {
            this.specialPose = { type: null, timer: 0 };
            this.playerYaw = 0;
            this.onSecurityEvent?.({ type: 'stage_dive_complete', bonus: 1200 });
          }
        }
      } else if (this.specialPose.type === 'stage_exit_jump') {
        const sp = this.specialPose;
        const p = Math.min(1, elapsedPose / 0.78);
        const stageH = sp.startY || this.venue?.stageHeight || 1.15;
        if (p < 0.16) {
          const c = Math.sin((p / 0.16) * Math.PI);
          specialY = stageH - c * 0.16;
          this.playerYaw = Math.PI;
        } else if (p < 0.62) {
          const airT = (p - 0.16) / 0.46;
          const ease = airT * airT * (3 - 2 * airT);
          this.playerPos.x = sp.startX + (sp.targetX - sp.startX) * ease;
          this.playerPos.z = sp.startZ + (sp.targetZ - sp.startZ) * ease;
          specialY = Math.max(0, stageH * (1 - airT * airT) + Math.sin(airT * Math.PI) * 0.54);
          this.playerYaw = Math.PI * (1 - ease);
        } else {
          if (!sp.touchdownFired) {
            sp.touchdownFired = true;
            this.spawnShockwave({ x: sp.targetX, y: (this.area?.elevation || 0) + 0.08, z: sp.targetZ }, '#38bdf8', 1.65);
            this.triggerImpactShake(0.08, 0.16);
          }
          this.playerPos.x = sp.targetX;
          this.playerPos.z = sp.targetZ;
          specialY = 0;
          this.playerYaw = 0;
          if (sp.timer <= dt) {
            this.specialPose = { type: null, timer: 0 };
            this.playerYaw = 0;
            this.onSecurityEvent?.({ type: 'stage_exit' });
          }
        }
      }
      if (this.specialPose.type && this.specialPose.type !== 'stage_edge' && this.specialPose.type !== 'lift') {
        this.playerVelX *= Math.exp(-14 * dt);
        this.playerVelZ *= Math.exp(-14 * dt);
      }
      if (this.specialPose.timer <= 0) this.specialPose.type = null;
    }
    if (this.railClimbQte?.active) {
      const q = this.railClimbQte;
      if (this.isSecurityStruggling || this.isSecurityEscorting) {
        this.railClimbQte = null;
      } else {
        if (!q.escapedReady && q.progress < 1.0) {
          q.progress = Math.max(0.04, q.progress - dt * 0.08);
        }
        q.remaining = Math.max(0, q.remaining - dt);
        if (q.jolt > 0) q.jolt = Math.max(0, q.jolt - dt);
        if (q.escapedReady || q.progress >= 1.0) {
          this.railClimbQte = null;
          this.railClimbQteCooldown = 8.0;
          if (this.crowdSystem) {
            this.crowdSystem.securityImmunityTimer = Math.max(this.crowdSystem.securityImmunityTimer || 0, 12.0);
          }
          this.spawnShockwave({ x: this.playerPos.x, y: 1.5, z: this.playerPos.z }, '#38bdf8', 3.2);
          this.triggerImpactShake(0.18, 0.28);
          this.startStageInvasionSequence();
          this.onSecurityEvent?.({ type: 'rail_climb_success' });
        } else if (q.remaining <= 0) {
          this.railClimbQte = null;
          this.railClimbQteCooldown = 4.0;
          this.specialPose = { type: null, timer: 0 };
          this.playerPos.z = Math.max(this.area.zRange[0] + 0.85, this.playerPos.z);
          this.onSecurityEvent?.({ type: 'rail_climb_fail' });
        }
      }
    }
    this.lastSpecialY = specialY;

    if (this.actionState.timer < this.actionState.duration) {
      this.actionState.timer += dt;
    }
    if (this.sustainedMotion === 'send_heart') {
      this.sustainedHeartTimer -= dt;
      if (this.sustainedHeartTimer <= 0) {
        this.sustainedHeartTimer = 2.4;
        this._spawnHearts(this.camera.position.clone().add(new THREE.Vector3(0, 0.1, -1.2)), 6);
      }
    }
    const actActive = this.actionState.timer < this.actionState.duration;
    const act = this.sustainedMotion
      ? this.sustainedMotion
      : actActive
      ? this.actionState.type
      : 'idle';
    const isRailGrip = masaiState.isGrippingRail;
    this.grippingRail = masaiState.isGrippingRail;

    if (this.uoSpinActive) {
      this.uoFlashTimer = Math.max(this.uoFlashTimer, 2.5);
      if ((this.crowdSystem.crowdUoSpinTimer || 0) < 2.2) {
        this.crowdSystem.triggerCrowdUoSpin(5.0);
      }
    } else if (this.uoFlashTimer > 0) {
      this.uoFlashTimer -= dt;
    }

    // 1. 宅艺大招 + UO グルグル + 落ちサビ拳付 + 名古屋アイアイ 编排器（1P + 3P 全关节平滑阻尼！）
    const wotageiActive = act !== 'idle';
    const choreo = this.choreographer.update({
      dt,
      elapsed,
      exactBeat,
      beatPhase,
      act,
      actTimer: this.actionState.timer,
      actDuration: this.actionState.duration,
      isRailGrip: isRailGrip && !masaiState.isAirborne,
      penlightOn: this.penlightOn || this.uoFlashTimer > 0 || this.uoSpinActive,
      dualPenlight: this.dualPenlight || this.uoFlashTimer > 0 || this.uoSpinActive,
      nagoyaPhase: this.crowdStats.nagoyaPhase,
      shakeScale: this.cameraShakeScale,
      fpRig: this.fpRig,
      avatar: this.playerAvatar,
    });

    // 2.4 步态相位、双频弹跳、自然转向朝向与压弯侧倾
    const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    const horizSpeed = Math.hypot(this.playerVelX, this.playerVelZ);
    const isLocomotingState =
      !this.isSecurityStruggling &&
      !this.isSecurityEscorting &&
      (!this.specialPose?.type || this.specialPose.type === 'stage_edge') &&
      !masaiState.isAirborne &&
      this.jumpOffset <= 0.04;
    const targetWalkBlend = isLocomotingState ? Math.min(1, horizSpeed / 4.2) : 0;
    this.walkBlend += (targetWalkBlend - this.walkBlend) * (1 - Math.exp(-11 * dt));
    if (this.walkBlend > 0.01) this.walkCycle += dt * (4.8 + this.walkBlend * 8.4);
    this.walkBobY = isLocomotingState ? Math.abs(Math.sin(this.walkCycle)) * 0.088 * this.walkBlend : 0;
    let desiredAvatarYaw = this.playerYaw;
    if (this.specialPose?.type === 'stage_edge') {
      desiredAvatarYaw = horizSpeed > 0.25 ? Math.atan2(-this.playerVelX, -this.playerVelZ) : Math.PI;
    } else if (
      !this.specialPose?.type &&
      this.cameraMode !== 'fp' &&
      !isRailGrip &&
      !wotageiActive &&
      !masaiState.isAirborne &&
      !this.isSecurityStruggling &&
      this.jumpOffset <= 0.04
    ) {
      desiredAvatarYaw = horizSpeed > 0.25 ? Math.atan2(-this.playerVelX, -this.playerVelZ) : this.playerYaw;
    }
    const yawErr = wrapAngle(desiredAvatarYaw - this.avatarMoveYaw);
    const turnRate = horizSpeed > 0.25 ? 11.0 : 7.0;
    const stepYaw = yawErr * (1 - Math.exp(-turnRate * dt));
    this.avatarMoveYaw = wrapAngle(this.avatarMoveYaw + stepYaw);
    const targetBank = Math.max(-0.22, Math.min(0.22, -yawErr * 0.26 * this.walkBlend));
    this.turnBank += (targetBank - this.turnBank) * (1 - Math.exp(-10 * dt));

    // 2. 1:1 letsmasai 独立左右手运动学 + 2 骨栏杆 IK + 实时 3D 本命推指差し解算器！
    const totalJumpY = Math.max(this.jumpOffset, masaiState.y, choreo.extraJumpY || 0);
    const feetY = this.area.elevation + totalJumpY + Math.max(0, specialY);

    const oshiIdol = this.idols.find((i) => i.member.id === this.oshiId) || this.idols[0];
    const oshiWorldPos = oshiIdol
      ? new THREE.Vector3(oshiIdol.root.position.x, oshiIdol.root.position.y + 1.32, oshiIdol.root.position.z)
      : new THREE.Vector3(0, this.venue.stageHeight + 1.32, 0);

    const armRes = this.masaiArmSolver.update({
      dt,
      elapsed,
      exactBeat,
      masai: this.masai,
      masaiState,
      avatar: this.playerAvatar,
      fpRig: this.fpRig,
      cameraMode: this.cameraMode,
      playerPos: this.playerPos,
      playerYaw: this.playerYaw,
      oshiWorldPos,
      frontRailZ: this.frontBarrierBaseZ,
      feetY,
      wotageiActive,
    });

    if (armRes.tookControl) {
      this.activePointMask = armRes.pointMask;
      this.activeOpenPalmMask = armRes.openPalmMask;
    } else if (choreo.useBothPoint) {
      this.activePointMask = { left: true, right: true };
      this.activeOpenPalmMask = { left: false, right: false };
    } else {
      this.activePointMask = { left: false, right: false };
      this.activeOpenPalmMask = { left: choreo.useOpenPalm, right: choreo.useOpenPalm };
    }
    this._syncPlayerVisuals();

    // 2.5 日式ハーコーピット (Hardcore Mosh Pit) 完整拳脚姿态 + 打击震屏 + 冲击波脉冲！
    const isHardcoreMove = HARDCORE_MOVE_IDS.has(act);
    const hardcorePose = isHardcoreMove
      ? evaluateHardcorePose(act, this.actionState.timer, this.actionState.duration, 0)
      : null;

    if (hardcorePose) {
      applyHardcoreToFirstPerson(this.fpRig, hardcorePose, dt);
      if (hardcorePose.camShake > 0.25) {
        this.triggerImpactShake(hardcorePose.camShake * 0.14, 0.14);
      }
      if (hardcorePose.impactPulse && performance.now() - this.lastHcImpactMs > 175) {
        this.lastHcImpactMs = performance.now();
        this.spawnShockwave(
          {
            x: this.playerPos.x + hardcorePose.offsetX,
            y: this.area.elevation + (hardcorePose.impactY || 0.08),
            z: this.playerPos.z + hardcorePose.offsetZ,
          },
          hardcorePose.trailColor || '#f43f5e',
          act === 'hc_floorpunch' ? 2.85 : act === 'hc_spinkick' ? 2.5 : 1.95
        );
        this.onHardcoreImpact?.(act);
        const strikeRes = this.crowdSystem.applyMoshPitStrike(
          this.playerPos,
          act,
          act === 'hc_spinkick' ? 2.65 : act === 'hc_floorpunch' ? 2.5 : 2.2
        );
        if (strikeRes.hitCount > 0) {
          this.triggerImpactShake(0.22, 0.22);
          this.onMoshStrikeHit?.({ moveId: act, hitCount: strikeRes.hitCount, pos: strikeRes.hitPos });
        }
      }
    }

    // 2.6 1:1 复刻 MygoLivePractice：4 大地下艺（雷蛇 / 龙矛 / 村正 / 禅蛇）+ 胸前握底大闪 UO 交替滚转！
    const isWotagei1to1 = WOTAGEI_1TO1_IDS.has(act) && !surfMode && !hardcorePose && !this.uoSpinActive;
    const isUoSpin1to1 = this.uoSpinActive && !surfMode && !hardcorePose;
    let wotagei1to1Pose = null;
    let usingExactRig = false;
    let exactEyeDeltaY = 0;

    if (isUoSpin1to1 && this.playerAvatar) {
      const uoAge = Math.max(0, (performance.now() - this.uoSpinStartMs) / 1000);
      const uoSpeed = uoAge < 0.42 ? 0 : Math.min(34, 24 + (uoAge - 0.42) * 8);
      this.uoPhase += uoSpeed * dt;
      this.playerAvatar.setExactRigMode(true);
      updateExactUoSpinRig(this.playerAvatar.exactRig, uoAge, this.uoPhase, elapsed);
      this.fpRig.setDirectStickAlignment(true, uoAge >= 0.42);
      applyExactUoSpinToFirstPerson(this.fpRig, uoAge, this.uoPhase, dt);
      choreo.trailActive = uoAge >= 0.40;
      choreo.trailIntensity = 1.0;
      usingExactRig = true;
    } else if (isWotagei1to1 && this.playerAvatar) {
      const wProg = Math.min(0.9999, this.actionState.timer / Math.max(0.5, this.actionState.duration));
      this.playerAvatar.setExactRigMode(true);
      wotagei1to1Pose = updateExact12JointWotageiRig(this.playerAvatar.exactRig, act, wProg, this.penlightColor);
      if (wotagei1to1Pose) {
        this.fpRig.setDirectStickAlignment(true, false);
        applyWotageiPoseToFirstPerson(this.fpRig, wotagei1to1Pose, dt);
        exactEyeDeltaY = (wotagei1to1Pose.chest.y - 1.38) * 0.52;
        choreo.trailActive = true;
        choreo.trailIntensity = 1.0;
        usingExactRig = true;
      }
    } else {
      if (this.playerAvatar) this.playerAvatar.setExactRigMode(false);
      this.fpRig.setDirectStickAlignment(false, false);
    }

    // 3. 同步 3D 玩家化身位置与双腿动力学（含 1:1 逐骨地下艺 / UO 转圈 + 日式ハーコー拳脚 + 无缝起飞/横躺滚海/飞跃扑跳/被肘坠落！）
    if (this.playerAvatar) {
      const av = this.playerAvatar;

      if (hardcorePose && !surfMode) {
        applyHardcoreToAvatar(
          av,
          hardcorePose,
          { x: this.playerPos.x, y: feetY, z: this.playerPos.z },
          this.playerYaw
        );
      } else if (usingExactRig) {
        // 1:1 MygoLivePractice 逐骨躯体自带精确地面坐标 (heel >= 0.05)，直接落位防沉地！
        av.root.position.set(this.playerPos.x, this.area.elevation + Math.max(0, specialY), this.playerPos.z);
        this._qTargetPose.setFromEuler(new THREE.Euler(0, this.playerYaw, 0));
        av.root.quaternion.copy(this._qTargetPose);
      } else if (this.specialPose?.type === 'lift_fall') {
        const p = Math.min(1, ((this.specialPose.total || 0.78) - this.specialPose.timer) / Math.max(0.1, this.specialPose.total || 0.78));
        av.root.position.set(this.playerPos.x, this.area.elevation + specialY, this.playerPos.z);
        av.root.quaternion.setFromEuler(new THREE.Euler(0.95 * Math.sin(p * Math.PI), this.playerYaw, roll));
        av.torsoPivot.rotation.set(0.35, 0, 0);
        av.leftArm.shoulder.rotation.set(2.3, 0, -1.05);
        av.rightArm.shoulder.rotation.set(2.3, 0, 1.05);
        av.leftLeg.hip.rotation.set(-0.45, 0, -0.2);
        av.rightLeg.hip.rotation.set(0.35, 0, 0.2);
      } else if (surfMode) {
        // 相对舞台横躺滚海四元数（身体平行舞台前沿 X 轴，头朝 -X、脚朝 +X，绕自身脊柱轴向舞台 -Z 方向顺势翻滚！）
        this._qHoriz.setFromAxisAngle(this._axisZ, Math.PI * 0.5);
        this._qRoll.setFromAxisAngle(this._axisY, surfRollSpin);
        this._qSideSurf.copy(this._qHoriz).multiply(this._qRoll);

        if (surfMode === 'dive_fly') {
          this._qYaw.setFromAxisAngle(this._axisY, this.playerYaw);
          this._qDive.setFromAxisAngle(this._axisX, surfPitch);
          this._qDive.premultiply(this._qYaw);
          this._qTargetPose.copy(this._qDive).slerp(this._qSideSurf, diveBlendToSide);
        } else {
          this._qTargetPose.copy(this._qSideSurf);
        }

        // 若由 リフト/サーフ 刚刚无缝切入，在 0.26s 内四元数平滑过渡绝不瞬移！
        if (this.poseTransition < 1) {
          av.root.quaternion.copy(this._qPrevPose).slerp(this._qTargetPose, this.poseTransition);
        } else {
          av.root.quaternion.copy(this._qTargetPose);
        }

        // 补偿脚底原点到身体重心 (+0.85m 沿本地 +Y -> 横躺后沿 -X 偏移 0.85m)，让躯干居中落在 4 名横向托举队友的手掌正上方！
        const sideCenterCompX = 0.85 * diveBlendToSide * this.poseTransition;
        const diveCenterCompZ = 0.72 * (1 - diveBlendToSide);
        av.root.position.set(
          this.playerPos.x + sideCenterCompX,
          this.area.elevation + specialY,
          this.playerPos.z + diveCenterCompZ
        );

        av.torsoPivot.rotation.set(0, 0, 0);
        if (surfMode === 'dive_fly') {
          av.leftArm.shoulder.rotation.set(2.9, 0, -0.35);
          av.leftArm.elbow.rotation.set(0.1, 0, 0);
          av.rightArm.shoulder.rotation.set(2.9, 0, 0.35);
          av.rightArm.elbow.rotation.set(0.1, 0, 0);
          av.leftLeg.hip.rotation.set(-0.25, 0, 0);
          av.leftLeg.knee.rotation.x = -0.2;
          av.rightLeg.hip.rotation.set(-0.25, 0, 0);
          av.rightLeg.knee.rotation.x = -0.2;
        } else {
          const flail = Math.sin(elapsed * 11);
          av.leftArm.shoulder.rotation.set(1.95 + flail * 0.35, 0, -0.78 + flail * 0.25);
          av.leftArm.elbow.rotation.set(0.45, 0, 0);
          av.rightArm.shoulder.rotation.set(1.95 - flail * 0.35, 0, 0.78 - flail * 0.25);
          av.rightArm.elbow.rotation.set(0.45, 0, 0);
          av.leftLeg.hip.rotation.set(0.22 + flail * 0.38, 0, 0);
          av.leftLeg.knee.rotation.x = -0.48 - Math.abs(flail) * 0.32;
          av.rightLeg.hip.rotation.set(0.22 - flail * 0.38, 0, 0);
          av.rightLeg.knee.rotation.x = -0.48 - Math.abs(flail) * 0.32;
        }
      } else {
        const hsProg = masaiState.handstandProgress || 0;
        const kickBack = masaiState.shodoKickBack || 0;
        const railPivotBlend = Math.max(hsProg, kickBack);

        if (railPivotBlend > 0.02 && !this.masai.flippedOverFence) {
          // ==================== 【初動撑杆后踢腿 & 精准杆上倒立保持 3D 物理枢轴！】 ====================
          const theta =
            hsProg > 0.02
              ? hsProg * (Math.PI * 0.96) + (masaiState.handstandSway || 0)
              : kickBack * (Math.PI * 0.72);
          const handLen = 1.84;
          const railY = this.area.elevation + 1.12;
          const railZ = this.frontBarrierBaseZ;
          const pivotY = railY - handLen * Math.cos(theta);
          const pivotZ = railZ + handLen * Math.sin(theta);

          const baseX = this.playerPos.x + masaiState.rattleShake * 0.6;
          const baseY = feetY + masaiState.squatDrop * 0.55;
          const baseZ = this.playerPos.z + masaiState.offRailStepZ;
          const b = Math.min(1, railPivotBlend * 1.35);

          av.root.position.set(
            baseX,
            baseY + (pivotY - baseY) * b,
            baseZ + (pivotZ - baseZ) * b
          );
          this._qTargetPose.setFromEuler(new THREE.Euler(-theta, this.playerYaw, (masaiState.handstandSway || 0) * 0.8));
          av.root.quaternion.copy(this._qTargetPose);

          const scissor = Math.sin(elapsed * 4.8) * 0.16 * hsProg;
          av.leftLeg.hip.rotation.set(-0.22 * kickBack + scissor, 0, -0.14 * hsProg);
          av.leftLeg.knee.rotation.x = -0.35 * (1 - hsProg) - 0.12 * hsProg;
          av.rightLeg.hip.rotation.set(-0.28 * kickBack - scissor, 0, 0.14 * hsProg);
          av.rightLeg.knee.rotation.x = -0.25 * (1 - hsProg) - 0.18 * hsProg;
        } else {
          const choreoDrop = choreo.controlsLegs ? (choreo.bodyDrop || 0) : 0;
          const walkBobOffset = !this.specialPose?.type || this.specialPose.type === 'stage_edge' ? this.walkBobY : 0;
          av.root.position.set(
            this.playerPos.x + choreo.camOffset.x + masaiState.rattleShake * 0.6,
            feetY + (this.masai.sulking ? -0.45 : masaiState.squatDrop * 0.55) + choreoDrop + walkBobOffset,
            this.playerPos.z + masaiState.offRailStepZ + masaiState.flipZOffset
          );
          this._qTargetPose.setFromEuler(new THREE.Euler(masaiState.flipPitch, this.avatarMoveYaw, 0));
          if (this.poseTransition < 1) {
            av.root.quaternion.copy(this._qPrevPose).slerp(this._qTargetPose, this.poseTransition);
          } else {
            av.root.quaternion.copy(this._qTargetPose);
          }

          const isPlayerLifting = this.specialPose?.type === 'lift' || this.specialPose?.type === 'cavalry_ride';
          if (!choreo.controlsLegs) {
            if (isPlayerLifting) {
              const climbP = this.specialPose.liftClimbProgress ?? 1;
              if (this.specialPose.type === 'lift') {
                if (climbP < 1) {
                  const stepUp = Math.sin(climbP * Math.PI);
                  av.torsoPivot.rotation.x = -0.38 * (1 - climbP * 0.75);
                  if (!armRes.tookControl && !wotageiActive) {
                    av.leftArm.shoulder.rotation.set(1.15 + climbP * 1.15, 0, -0.26);
                    av.leftArm.elbow.rotation.set(0.88 - climbP * 0.42, 0, 0);
                    av.rightArm.shoulder.rotation.set(1.15 + climbP * 1.15, 0, 0.26);
                    av.rightArm.elbow.rotation.set(0.88 - climbP * 0.42, 0, 0);
                  }
                  av.leftLeg.hip.rotation.set(1.15 * stepUp + 0.03 * climbP, 0, -0.18 * climbP);
                  av.leftLeg.knee.rotation.set(-1.55 * stepUp - 0.05 * climbP, 0, 0);
                  av.rightLeg.hip.rotation.set(0.45 * (1 - climbP) + 0.03 * climbP, 0, 0.18 * climbP);
                  av.rightLeg.knee.rotation.set(-0.75 * (1 - climbP) - 0.05 * climbP, 0, 0);
                } else {
                  av.leftLeg.hip.rotation.set(0.03, 0, -0.11);
                  av.leftLeg.knee.rotation.set(-0.05, 0, 0);
                  av.rightLeg.hip.rotation.set(0.03, 0, 0.11);
                  av.rightLeg.knee.rotation.set(-0.05, 0, 0);
                }
              } else {
                av.leftLeg.hip.rotation.set(0.88, 0, -0.22);
                av.leftLeg.knee.rotation.set(-1.32, 0, 0);
                av.rightLeg.hip.rotation.set(0.88, 0, 0.22);
                av.rightLeg.knee.rotation.set(-1.32, 0, 0);
              }
            } else {
              const squatBend = Math.min(1.08, masaiState.squatAmount * 0.92 + masaiState.tateKnee + masaiState.landingSquash * 0.52);
              const tuckBend = masaiState.apexTuck * 0.92;
              const baseKnee = this.masai.sulking ? 1.45 : Math.max(squatBend, tuckBend);
              const useWalkGait =
                !this.isSecurityStruggling &&
                this.specialPose?.type !== 'stage_exit_jump' &&
                baseKnee < 0.08 &&
                masaiState.kickPhase <= 0.05;

              if (useWalkGait) {
                const wb = this.walkBlend;
                const sL = Math.sin(this.walkCycle);
                const sR = -sL;
                const liftL = Math.max(0, Math.sin(this.walkCycle + 0.58));
                const liftR = Math.max(0, Math.sin(this.walkCycle + Math.PI + 0.58));
                const idleBeatBounce = (1 - wb) * Math.max(0, Math.sin(beatPhase * Math.PI)) * 0.13;
                av.leftLeg.hip.rotation.set(sL * 0.72 * wb + idleBeatBounce, 0, -0.05 * wb);
                av.leftLeg.knee.rotation.set((-0.10 - liftL * 1.12) * wb - idleBeatBounce * 1.65, 0, 0);
                av.rightLeg.hip.rotation.set(sR * 0.72 * wb + idleBeatBounce, 0, 0.05 * wb);
                av.rightLeg.knee.rotation.set((-0.10 - liftR * 1.12) * wb - idleBeatBounce * 1.65, 0, 0);
              } else {
                av.leftLeg.hip.rotation.set(baseKnee * 0.88, 0, 0);
                av.leftLeg.knee.rotation.set(-baseKnee * 1.52, 0, 0);

                if (masaiState.kickPhase > 0.05) {
                  av.rightLeg.hip.rotation.set(masaiState.kickPhase * 1.25, 0, 0);
                  av.rightLeg.knee.rotation.set(-masaiState.kickPhase * 0.25, 0, 0);
                } else {
                  av.rightLeg.hip.rotation.set(baseKnee * 0.88, 0, 0);
                  av.rightLeg.knee.rotation.set(-baseKnee * 1.52, 0, 0);
                }
              }
            }
          }

          if (
            !armRes.tookControl &&
            !wotageiActive &&
            !this.isSecurityStruggling &&
            !isPlayerLifting &&
            this.specialPose?.type !== 'stage_exit_jump' &&
            this.walkBlend > 0.02
          ) {
            av.torsoPivot.rotation.x = -0.18 * this.walkBlend;
            av.torsoPivot.rotation.y = -Math.sin(this.walkCycle) * 0.17 * this.walkBlend;
            av.torsoPivot.rotation.z = this.turnBank + Math.sin(this.walkCycle) * 0.055 * this.walkBlend;
          }
        }

        if (this.isSecurityStruggling) {
          const strug = Math.sin(elapsed * 19);
          av.leftArm.shoulder.rotation.set(1.45 + strug * 0.85, 0, -0.72 - strug * 0.35);
          av.leftArm.elbow.rotation.set(0.55, 0, 0);
          av.rightArm.shoulder.rotation.set(1.45 - strug * 0.85, 0, 0.72 - strug * 0.35);
          av.rightArm.elbow.rotation.set(0.55, 0, 0);
          av.leftLeg.hip.rotation.set(0.32 + Math.abs(Math.sin(elapsed * 13)) * 0.55, 0, -0.18);
          av.leftLeg.knee.rotation.x = -0.55 - Math.abs(Math.sin(elapsed * 13)) * 0.35;
          av.rightLeg.hip.rotation.set(0.32 + Math.abs(Math.cos(elapsed * 13)) * 0.55, 0, 0.18);
          av.rightLeg.knee.rotation.x = -0.55 - Math.abs(Math.cos(elapsed * 13)) * 0.35;
        } else if (this.specialPose?.type === 'stage_exit_jump') {
          const sp = this.specialPose;
          const p = Math.min(1, ((sp.total || 0.78) - sp.timer) / 0.78);
          if (p < 0.16) {
            av.torsoPivot.rotation.x = -0.24;
            av.leftArm.shoulder.rotation.set(-0.62, 0, -0.18);
            av.leftArm.elbow.rotation.set(0.24, 0, 0);
            av.rightArm.shoulder.rotation.set(-0.62, 0, 0.18);
            av.rightArm.elbow.rotation.set(0.24, 0, 0);
            av.leftLeg.hip.rotation.set(0.58, 0, 0);
            av.leftLeg.knee.rotation.set(-1.02, 0, 0);
            av.rightLeg.hip.rotation.set(0.58, 0, 0);
            av.rightLeg.knee.rotation.set(-1.02, 0, 0);
          } else if (p < 0.62) {
            const tuck = Math.sin(((p - 0.16) / 0.46) * Math.PI);
            av.torsoPivot.rotation.x = 0;
            av.leftArm.shoulder.rotation.set(1.55, 0, -0.68);
            av.leftArm.elbow.rotation.set(0.45, 0, 0);
            av.rightArm.shoulder.rotation.set(1.55, 0, 0.68);
            av.rightArm.elbow.rotation.set(0.45, 0, 0);
            av.leftLeg.hip.rotation.set(0.72 * tuck, 0, 0);
            av.leftLeg.knee.rotation.set(-1.18 * tuck, 0, 0);
            av.rightLeg.hip.rotation.set(0.72 * tuck, 0, 0);
            av.rightLeg.knee.rotation.set(-1.18 * tuck, 0, 0);
          } else {
            const absorb = Math.sin((1 - (p - 0.62) / 0.16) * Math.PI * 0.5);
            av.torsoPivot.rotation.x = -0.22 * absorb;
            av.leftArm.shoulder.rotation.set(0.25 * absorb, 0, -0.12);
            av.leftArm.elbow.rotation.set(0.35 * absorb, 0, 0);
            av.rightArm.shoulder.rotation.set(0.25 * absorb, 0, 0.12);
            av.rightArm.elbow.rotation.set(0.35 * absorb, 0, 0);
            av.leftLeg.hip.rotation.set(0.72 * absorb, 0, 0);
            av.leftLeg.knee.rotation.set(-1.24 * absorb, 0, 0);
            av.rightLeg.hip.rotation.set(0.72 * absorb, 0, 0);
            av.rightLeg.knee.rotation.set(-1.24 * absorb, 0, 0);
          }
        } else if (this.specialPose?.type === 'stage_edge') {
          if (!armRes.tookControl && !wotageiActive) {
            const wave = Math.sin(elapsed * 11) * 0.28;
            const runW = this.walkBlend > 0.18 ? Math.min(1, (this.walkBlend - 0.18) / 0.3) : 0;
            const sL = Math.sin(this.walkCycle);
            av.leftArm.shoulder.rotation.x = (2.65 + wave) * (1 - runW) + (0.3 - sL * 0.72) * runW;
            av.leftArm.shoulder.rotation.z = -0.34 * (1 - runW) + (-0.18 - this.walkBlend * 0.06) * runW;
            av.leftArm.elbow.rotation.x = 0.38 * (1 - runW) + (0.56 + Math.max(0, -sL) * 0.52) * runW;
            av.rightArm.shoulder.rotation.set(2.65 - wave, 0, 0.34);
            av.rightArm.elbow.rotation.set(0.38, 0, 0);
          }
        }

        if (
          !this.specialPose?.type &&
          this.walkBlend > 0.08 &&
          !armRes.tookControl &&
          !wotageiActive &&
          !isRailGrip &&
          !this.isSecurityStruggling
        ) {
          const sL = Math.sin(this.walkCycle);
          const sR = -sL;
          const armBlend = Math.min(1, this.walkBlend * 1.25);
          av.leftArm.shoulder.rotation.x += (0.28 + sR * 0.72 - av.leftArm.shoulder.rotation.x) * armBlend;
          av.leftArm.shoulder.rotation.z = -0.18 - this.walkBlend * 0.06;
          av.leftArm.elbow.rotation.x = 0.56 + Math.max(0, sR) * 0.52;
          av.rightArm.shoulder.rotation.x += (0.28 + sL * 0.72 - av.rightArm.shoulder.rotation.x) * armBlend;
          av.rightArm.shoulder.rotation.z = 0.18 + this.walkBlend * 0.06;
          av.rightArm.elbow.rotation.x = 0.56 + Math.max(0, sL) * 0.52;
        }
      }

      if (this.playerAvatar?.shadowMesh) {
        const showPlayerShadow =
          this.playerAvatar.root.visible &&
          !['surf', 'dive', 'lift_fall'].includes(this.specialPose?.type) &&
          (masaiState.handstandProgress || 0) < 0.05 &&
          !this.masai.flippedOverFence &&
          !((this.specialPose?.type === 'lift' || this.specialPose?.type === 'cavalry_ride') && specialY > 0.35);
        const shadowFloorY =
          this.specialPose?.type === 'stage_edge'
            ? (this.venue?.stageHeight || 1.15)
            : (this.area?.elevation || 0);
        const liftAboveFloor = Math.max(0, (this.playerAvatar.root.position.y || 0) - shadowFloorY);
        updateContactShadow(this.playerAvatar.shadowMesh, liftAboveFloor, showPlayerShadow);
      }
    }

    // ==================== 7 视角摄像机位置与朝向（含ハーコー拳脚冲击晃动 + 柵離し半步后退！） ====================
    const hcEyeX = hardcorePose ? hardcorePose.offsetX * 0.55 : 0;
    const hcEyeY = hardcorePose ? hardcorePose.hopY + hardcorePose.dropY * 0.65 : 0;
    const hcEyeZ = hardcorePose ? hardcorePose.offsetZ * 0.55 : 0;
    const hcPitch = hardcorePose ? hardcorePose.fpPitch : 0;
    const hcRoll = hardcorePose ? hardcorePose.fpRoll : 0;
    const shakeMag = this.impactShakeTimer > 0 ? this.impactShakeAmp * this.cameraShakeScale : 0;
    const shakeX = shakeMag > 0 ? Math.sin(elapsed * 68) * shakeMag : 0;
    const shakeY = shakeMag > 0 ? Math.cos(elapsed * 54) * shakeMag * 0.85 : 0;
    const escortStruggleRoll = this.isSecurityEscorting
      ? Math.sin(elapsed * 16) * 0.14
      : this.isSecurityStruggling
      ? Math.sin(elapsed * 21) * 0.24
      : 0;

    const eyePos = new THREE.Vector3(
      this.playerPos.x + choreo.camOffset.x + masaiState.rattleShake * 1.15 + hcEyeX + shakeX,
      this.playerBaseY + this.userHeightOffset + this.cameraCrouchOffset + totalJumpY + masaiState.squatDrop + specialY + choreo.camOffset.y + exactEyeDeltaY + hcEyeY + shakeY + this.walkBobY * 0.52,
      this.playerPos.z + masaiState.offRailStepZ + masaiState.flipZOffset + hcEyeZ
    );

    const desiredPos = new THREE.Vector3();
    const desiredLook = new THREE.Vector3();
    let useLookAt = true;

    // 自推视角时隐藏本命推自身模型防镜头穿模，其余视角全部恢复可见！
    this.idols.forEach((idol) => {
      idol.root.visible = !(this.cameraMode === 'oshi_pov' && idol.member.id === this.oshiId);
    });

    if (this.isSecurityStruggling && this.cameraMode === 'fp') {
      const tightFov = Math.max(18, (this.baseFov / Math.max(0.5, this.cameraZoom)) * 0.84);
      if (Math.abs(this.camera.fov - tightFov) > 0.01) {
        this.camera.fov = tightFov;
        this.camera.updateProjectionMatrix();
      }
      this._struggleFovApplied = true;
    } else if (this._struggleFovApplied) {
      this.camera.fov = Math.max(4.5, Math.min(88, this.baseFov / Math.max(0.5, this.cameraZoom)));
      this.camera.updateProjectionMatrix();
      this._struggleFovApplied = false;
    }

    const isStruggleCam = this.isSecurityStruggling && this.cameraMode !== 'fp' && !this.trackingOshi;
    const stageDiveHeroType =
      this.specialPose?.type === 'stage_edge' ||
      this.specialPose?.type === 'stage_dive' ||
      this.specialPose?.type === 'stage_exit_jump';
    const isStageHeroCam = stageDiveHeroType && this.cameraMode !== 'fp' && !this.trackingOshi;
    if (isStruggleCam) {
      const sideSway = Math.sin(elapsed * 2.4) * 0.28;
      desiredPos.set(this.playerPos.x + 1.25 + sideSway, this.area.elevation + 2.55, this.playerPos.z + 2.15);
      desiredLook.set(this.playerPos.x, this.area.elevation + 1.18 + Math.max(0, specialY), this.playerPos.z);
      useLookAt = true;
    } else if (isStageHeroCam) {
      const stageH = this.venue?.stageHeight || 1.15;
      const safeScreenFrontZ = this._getSafeStageScreenFrontZ();
      const minSafeCamZ = safeScreenFrontZ + 0.35;
      const orbYaw = this.stageCamOrbitYaw || 0;
      const orbPitch = this.stageCamOrbitPitch || 0;
      const baseDist = 3.05;
      let camX = this.playerPos.x + Math.sin(orbYaw) * baseDist + 0.65 * Math.cos(orbYaw);
      let camZ = this.playerPos.z - Math.cos(orbYaw) * baseDist;
      let camY = stageH + 2.32 + orbPitch * 1.35;
      if (camZ < minSafeCamZ) {
        const deficit = minSafeCamZ - camZ;
        camZ = minSafeCamZ;
        const sideSign = camX >= this.playerPos.x ? 1 : -1;
        camX += sideSign * deficit * 0.92;
        camY += deficit * 0.32;
      }
      const maxCamX = (this.venue?.floorWidth || 12) * 0.45;
      camX = Math.max(-maxCamX, Math.min(maxCamX, camX));
      camY = Math.min((this.venue?.ceilingHeight || 9) - 0.55, Math.max(stageH + 1.55, camY));
      desiredPos.set(camX, camY, camZ);
      desiredLook.set(
        this.playerPos.x - Math.sin(orbYaw) * 0.6,
        stageH + 0.85 - orbPitch * 1.4,
        this.playerPos.z + 2.45
      );
      useLookAt = true;
    } else if (this.trackingOshi) {
      desiredPos.copy(eyePos);
      desiredLook.copy(oshiWorldPos);
    } else if (this.cameraMode === 'fp') {
      useLookAt = false;
      this.camera.position.copy(eyePos);
      const yaw = this.reverseView ? this.playerYaw + Math.PI : this.playerYaw;
      const hsProg = masaiState.handstandProgress || 0;
      const shodoPitch = -masaiState.shodoBow * 0.42 + masaiState.flipPitch * 0.6;
      const apexPitch = masaiState.isAirborne ? -Math.min(0.18, masaiState.y * 0.12) : 0;
      const kickPitch = masaiState.kickPhase * 0.06;
      const shoulderRoll = armRes.fpShoulderRoll || 0;
      const hsRoll = hsProg * Math.PI * 0.92 + (masaiState.handstandSway || 0) * 1.5;
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.set(
        this.playerPitch + choreo.camOffset.pitch + shodoPitch + apexPitch + kickPitch + hcPitch,
        yaw,
        roll + choreo.camOffset.roll + masaiState.rattleShake * 0.6 + shoulderRoll + hcRoll + hsRoll + escortStruggleRoll + Math.sin(this.walkCycle) * 0.016 * this.walkBlend * this.cameraShakeScale
      );
    } else if (this.cameraMode === 'tp') {
      desiredPos.set(this.playerPos.x + Math.sin(this.playerYaw) * 2.5, this.area.elevation + 2.25 + totalJumpY * 0.35, this.playerPos.z + Math.cos(this.playerYaw) * 2.5);
      desiredLook.set(this.playerPos.x * 0.5, this.venue.stageHeight + 0.95, 0);
    } else if (this.cameraMode === 'circle_cam') {
      // 【⭕ 观圈全景视角】：悬停在二楼看台前沿之前的无遮挡空中俯拍机位，100% 完整框住整个开圈圆环 + 圈内整活 + 远处舞台！
      const floorArea = this.venue.areas[0];
      const balconyArea = this.venue.areas.find((a) => !a.isFloor && a.zRange);
      const [zMin, zMax] = floorArea.zRange;
      const pitCenterZ = Math.min(zMax - 2.6, zMin + 5.6);
      const r = this.crowdStats.circleRadius || 2.8;
      const balconyClearZ = balconyArea ? balconyArea.zRange[0] - 0.95 : (this.venue.floorDepth || 16.0) - 0.8;
      const camZ = Math.max(pitCenterZ + r * 0.75, Math.min(balconyClearZ, pitCenterZ + r + 2.4));
      const camY = Math.min((this.venue.ceilingHeight || 9.0) - 0.52, 4.55 + r * 0.52);
      desiredPos.set(0, camY, camZ);
      desiredLook.set(0, 0.68, Math.max(1.0, pitCenterZ - 0.55));
    } else if (this.cameraMode === 'stage_side') {
      // 【舞台侧拍视角】：架设在舞台上手侧翼沿栏杆纵线，清晰同框观测 舞台偶像 + 黑色最前栏杆 + 你的全身マサイ起跳高度与宅艺轮廓！
      const wingX = Math.min(this.venue.floorWidth * 0.45, Math.max(this.playerPos.x + 3.4, this.venue.stageWidth * 0.36));
      const sideCamY = Math.min(this.venue.ceilingHeight - 0.6, this.area.elevation + 1.62);
      const sideCamZ = Math.max(this.frontBarrierBaseZ - 0.25, this.playerPos.z + 0.45);
      desiredPos.set(wingX, sideCamY, sideCamZ);
      desiredLook.set(
        this.playerPos.x - 0.55,
        this.area.elevation + 1.28 + totalJumpY * 0.45 + Math.max(0, specialY) * 0.45,
        Math.max(0.2, this.playerPos.z - 0.85)
      );
    } else if (this.cameraMode === 'oshi_pov') {
      // 【自推看你的视角（推し目線）】：直接站在你本命推的舞台双眼位置，居高临下穿过星海与栏杆直直看着人群中的你！
      const oshiX = oshiIdol ? oshiIdol.root.position.x : 0;
      const oshiY = (oshiIdol ? oshiIdol.root.position.y : this.venue.stageHeight) + 1.46;
      const oshiZ = (oshiIdol ? oshiIdol.root.position.z : 0.4) + 0.28;
      const headSwayX = Math.sin(elapsed * 2.4) * 0.04;
      const headSwayY = Math.abs(Math.sin(elapsed * 4.8)) * 0.03;
      desiredPos.set(oshiX + headSwayX, Math.min(this.venue.ceilingHeight - 0.45, oshiY + headSwayY), oshiZ);
      desiredLook.set(
        this.playerPos.x,
        this.area.elevation + 1.32 + totalJumpY * 0.55 + Math.max(0, specialY) * 0.55,
        this.playerPos.z
      );
    } else if (this.cameraMode === 'front') {
      desiredPos.set(this.playerPos.x * 0.85, Math.min(this.venue.ceilingHeight - 0.55, this.area.elevation + 1.9), Math.max(2.6, this.playerPos.z - 2.6));
      desiredLook.set(this.playerPos.x, this.area.elevation + 1.3 + totalJumpY * 0.3, this.playerPos.z + 1.4);
    } else if (this.cameraMode === 'top') {
      desiredPos.set(
        this.playerPos.x * 0.55,
        Math.min(this.venue.ceilingHeight - 0.55, this.area.elevation + 7.5),
        Math.min(this.venue.floorDepth - 0.8, this.playerPos.z + 4.4)
      );
      desiredLook.set(this.playerPos.x * 0.5, this.venue.stageHeight, this.playerPos.z * 0.4);
    } else if (this.cameraMode === 'overview') {
      desiredPos.set(0, Math.min(this.venue.ceilingHeight - 0.75, 9.8), Math.min(this.venue.floorDepth * 0.78, this.venue.areas[0].zRange[1] - 0.6));
      desiredLook.set(0, this.venue.stageHeight + 1.1, 2.2);
    } else if (this.cameraMode === 'performer') {
      desiredPos.set(0, this.venue.stageHeight + 1.55, 1.5);
      desiredLook.set(0, 1.3, this.venue.floorDepth * 0.5);
    }

    if (useLookAt) {
      if (
        (this.autoCamSmooth && this.autoCamBeats > 0) ||
        this.cameraMode === 'circle_cam' ||
        isStageHeroCam ||
        this.specialPose?.type === 'stage_exit_jump' ||
        this.specialPose?.type === 'stage_climb'
      ) {
        const isStageSmooth =
          isStageHeroCam ||
          this.specialPose?.type === 'stage_exit_jump' ||
          this.specialPose?.type === 'stage_climb';
        const lerpF = 1 - Math.exp(-(this.cameraMode === 'circle_cam' ? 4.8 : isStageSmooth ? 8.5 : 6.5) * dt);
        this.camera.position.lerp(desiredPos, lerpF);
        this.smoothCamTarget.lerp(desiredLook, lerpF);
        this.camera.lookAt(this.smoothCamTarget);
      } else {
        this.camera.position.copy(desiredPos);
        this.smoothCamTarget.copy(desiredLook);
        this.camera.lookAt(desiredLook);
      }
      if (isStruggleCam) {
        this.camera.rotation.z += Math.sin(elapsed * 17) * 0.06;
      }
    }

    // 更新世界矩阵并采样实时 3D 光轨残影（含宅艺荧光棒光轨 + 日式ハーコー炽红/熔金拳风与回旋踢腿风速度光带！）
    this.camera.updateMatrixWorld(true);
    if (this.playerAvatar) this.playerAvatar.root.updateMatrixWorld(true);
    const trailCol = hardcorePose
      ? new THREE.Color(hardcorePose.trailColor || '#f43f5e')
      : this.uoFlashTimer > 0
      ? new THREE.Color('#ff7b00')
      : this.penlightColor;
    const isFpCam = this.cameraMode === 'fp';
    const srcLeft = isFpCam
      ? this.fpRig.left.penlight
      : usingExactRig
      ? this.playerAvatar?.exactRig?.left
      : this.playerAvatar?.leftArm?.penlight;
    const srcRight = isFpCam
      ? this.fpRig.right.penlight
      : usingExactRig
      ? this.playerAvatar?.exactRig?.right
      : this.playerAvatar?.rightArm?.penlight;

    if (hardcorePose && (hardcorePose.trailIntensity || 0) > 0.15) {
      const av = this.playerAvatar;
      if (hardcorePose.trailMode === 'right_foot' && av && !isFpCam) {
        // 360° 旋风高鞭腿：沿右脚球鞋绘制超大弧形撕裂踢风残影！
        this.leftTrail.reset();
        this._tmpTop.set(0, -0.45, -0.05).applyMatrix4(av.rightLeg.knee.matrixWorld);
        this._tmpBot.set(0, -0.14, 0.02).applyMatrix4(av.rightLeg.knee.matrixWorld);
        this.rightTrail.update(this._tmpTop, this._tmpBot, trailCol, true, hardcorePose.trailIntensity);
      } else if (!isFpCam && av) {
        // 第三人称/舞台侧拍/自推视角：双拳自带炽热拳风速度带！
        this._tmpTop.set(0, -0.29, 0).applyMatrix4(av.leftArm.elbow.matrixWorld);
        this._tmpBot.set(0, -0.05, 0).applyMatrix4(av.leftArm.elbow.matrixWorld);
        this.leftTrail.update(this._tmpTop, this._tmpBot, trailCol, true, hardcorePose.trailIntensity);

        this._tmpTop.set(0, -0.29, 0).applyMatrix4(av.rightArm.elbow.matrixWorld);
        this._tmpBot.set(0, -0.05, 0).applyMatrix4(av.rightArm.elbow.matrixWorld);
        this.rightTrail.update(this._tmpTop, this._tmpBot, trailCol, true, hardcorePose.trailIntensity);
      } else {
        // 第一人称：跟随双拳打出高速拳风掠影！
        this._tmpTop.set(0, 0.08, -0.06).applyMatrix4(this.fpRig.left.group.matrixWorld);
        this._tmpBot.set(0, -0.08, 0.06).applyMatrix4(this.fpRig.left.group.matrixWorld);
        this.leftTrail.update(this._tmpTop, this._tmpBot, trailCol, true, hardcorePose.trailIntensity * 0.85);

        this._tmpTop.set(0, 0.08, -0.06).applyMatrix4(this.fpRig.right.group.matrixWorld);
        this._tmpBot.set(0, -0.08, 0.06).applyMatrix4(this.fpRig.right.group.matrixWorld);
        this.rightTrail.update(this._tmpTop, this._tmpBot, trailCol, true, hardcorePose.trailIntensity * 0.85);
      }
    } else {
      const showLTrail = Boolean(choreo.trailActive && (usingExactRig ? !isFpCam || this.fpRig.left.penlight.group.visible : srcLeft?.group?.visible));
      const showRTrail = Boolean(choreo.trailActive && (usingExactRig ? !isFpCam || this.fpRig.right.penlight.group.visible : srcRight?.group?.visible));

      if (showLTrail && srcLeft?.tipTop) {
        srcLeft.tipTop.getWorldPosition(this._tmpTop);
        srcLeft.tipBot.getWorldPosition(this._tmpBot);
        this.leftTrail.update(this._tmpTop, this._tmpBot, trailCol, true, choreo.trailIntensity);
      } else {
        this.leftTrail.reset();
      }

      if (showRTrail && srcRight?.tipTop) {
        srcRight.tipTop.getWorldPosition(this._tmpTop);
        srcRight.tipBot.getWorldPosition(this._tmpBot);
        this.rightTrail.update(this._tmpTop, this._tmpBot, trailCol, true, choreo.trailIntensity);
      } else {
        this.rightTrail.reset();
      }
    }
  }

  _updateIdols(dt, elapsed, exactBeat, beatPhase, isOchisabi) {
    if (!this.idols.length) return;

    if (this.activeRes) {
      this.activeRes.timer -= dt;
      if (this.activeRes.timer <= 0) {
        const ended = this.idols.find((i) => i.member.id === this.activeRes.memberId);
        if (ended) {
          ended.headMat.map = ended.normalFaceTex;
          ended.headMat.needsUpdate = true;
        }
        this.activeRes = null;
      }
    }

    for (const idol of this.idols) {
      animateArticulatedIdol(idol, {
        dt,
        elapsed,
        exactBeat,
        beatPhase,
        isOchisabi,
        stageWidth: this.venue.stageWidth,
        playerPos: this.playerPos,
        activeRes: this.activeRes,
      });
    }
  }

  _updateCrowd(dt, elapsed, beatPhase, energy, isOchisabi, sectionId) {
    const res = this.crowdSystem.update({
      dt,
      elapsed,
      beatPhase,
      energy,
      isOchisabi,
      sectionId,
      playerPos: this.playerPos,
      playerSpecialPose: this.specialPose,
      mode: this.mode,
      playerGrippingRail: this.grippingRail && this.isAtFrontRail(),
      playerEnteredAtFrontRail: this.enteredAtFrontRail,
      playerEntryRailX: this.entryRailX,
    });
    this.isSecurityStruggling = Boolean(res?.isStruggling);
    this.securityQteState = res?.qte || null;
    if (res && (res.isEscorting || res.isStruggling) && res.escortPos) {
      this.isSecurityEscorting = Boolean(res.isEscorting);
      this.playerPos.x = res.escortPos.x;
      this.playerPos.z = res.escortPos.z;
    } else {
      this.isSecurityEscorting = false;
    }
    if (res) {
      this.crowdStats.airborneCount = res.airborneCount || 0;
      this.crowdStats.liftedCount = res.liftedCount || 0;
      this.crowdStats.wodPhase = res.wodPhase || null;
      this.crowdStats.compressPhase = res.compressPhase || null;
      this.crowdStats.massLiftPhase = res.massLiftPhase || null;
      this.crowdStats.nagoyaPhase = res.nagoyaPhase || null;
      this.crowdStats.nagoyaBeat = res.nagoyaBeat || 0;
      this.crowdStats.openCirclePhase = res.openCirclePhase || null;
      this.crowdStats.circleRadius = res.circleRadius || 2.8;
      this.crowdStats.crowdMode = res.crowdMode || 'normal';
      this.crowdStats.circleMemberCount = res.circleMemberCount || 8;
      this.crowdStats.secBusyCount = res.secBusyCount || 0;
      this.crowdStats.secTotalCount = res.secTotalCount || 0;
      this.crowdStats.npcEjectedCount = res.npcEjectedCount || 0;
      this.crowdStats.massMasaiActive = Boolean(res.massMasaiActive);
    }
  }

  _updateEffects(dt, elapsed, energy, beatPhase, isOchisabi) {
    const profile = this.venueLightingProfile || 'livehouse';
    const baseAmbient = profile === 'outdoor' ? 1.12 : profile === 'arena' ? 0.86 : 0.88;
    const baseHouse = profile === 'outdoor' ? 0.22 : 0;
    const isFinale = this.mode === 'finale';
    const targetHouse = isFinale ? 2.4 : baseHouse;
    this.houseLight.intensity += (targetHouse - this.houseLight.intensity) * Math.min(1, dt * 2.5);
    const targetAmbient = isFinale ? baseAmbient + 0.85 : baseAmbient;
    this.ambientLight.intensity += (targetAmbient - this.ambientLight.intensity) * Math.min(1, dt * 2.2);

    const eff = this.effectIntensity;

    // 双舞台侧彩色洗墙/洗人海动感点光
    const washL = this.stageWashL;
    const washR = this.stageWashR;
    if (washL && washR) {
      if (isFinale) {
        const soft = 5 * eff;
        washL.intensity += (soft - washL.intensity) * Math.min(1, dt * 2.5);
        washR.intensity += (soft - washR.intensity) * Math.min(1, dt * 2.5);
      } else if (isOchisabi) {
        washL.color.copy(WASH_PALETTE[2]);
        washR.color.copy(WASH_PALETTE[1]);
        const softTarget = 3.2 * eff;
        washL.intensity += (softTarget - washL.intensity) * Math.min(1, dt * 4);
        washR.intensity += (softTarget - washR.intensity) * Math.min(1, dt * 4);
      } else if (energy > 0.55) {
        const step = Math.floor(elapsed * (2.2 + energy * 2.4)) % WASH_PALETTE.length;
        washL.color.copy(WASH_PALETTE[step]);
        washR.color.copy(WASH_PALETTE[(step + 1) % WASH_PALETTE.length]);
        const range = profile === 'arena' ? [24, 42] : profile === 'outdoor' ? [12, 24] : [18, 34];
        const beatFlash = beatPhase < 0.12 ? 1 + (1 - beatPhase / 0.12) * 0.9 : 1;
        const target = (range[0] + (range[1] - range[0]) * Math.min(1, (energy - 0.55) / 0.45)) * beatFlash * eff;
        washL.intensity += (target - washL.intensity) * Math.min(1, dt * 9);
        washR.intensity += (target - washR.intensity) * Math.min(1, dt * 9);
      } else {
        washL.color.copy(WASH_PALETTE[0]);
        washR.color.copy(WASH_PALETTE[1]);
        const lowTarget = (profile === 'outdoor' ? 7 : 8) * eff;
        washL.intensity += (lowTarget - washL.intensity) * Math.min(1, dt * 3.5);
        washR.intensity += (lowTarget - washR.intensity) * Math.min(1, dt * 3.5);
      }
    }

    this.spotBeams.forEach((b) => {
      if (isFinale) {
        b.mat.opacity = 0.02;
        return;
      }
      const role = b.role || 'top';
      const phase = b.phase || 0;

      if (isOchisabi) {
        if (!b.central) {
          b.mat.color.copy(b.baseColor);
          b.mat.opacity = 0.02 * eff;
          return;
        }
        b.mat.color.copy(OCHISABI_WARM);
        if (role === 'dome') {
          b.mesh.rotation.x = Math.sin(b.orbitAngle) * 0.34;
          b.mesh.rotation.z = -Math.cos(b.orbitAngle) * 0.34;
        } else {
          b.mesh.rotation.z = Math.sin(elapsed * 0.5 + phase) * 0.05;
          b.mesh.rotation.x = 0.14;
        }
        b.mat.opacity = 0.34 * eff;
        return;
      }

      b.mat.color.copy(b.baseColor);
      const beatBoost = beatPhase < 0.12 ? (1 - beatPhase / 0.12) * 0.07 : 0;

      if (role === 'uplight') {
        const speed = 2.25;
        b.mesh.rotation.x = Math.PI + 0.24 + Math.sin(elapsed * speed * 0.9 + phase) * 0.2;
        b.mesh.rotation.z = Math.sin(elapsed * speed + phase) * 0.56;
        b.mat.opacity = (0.16 + energy * 0.18 + (1 - beatPhase) * 0.08 + beatBoost) * eff;
        return;
      }
      if (role === 'sky_search') {
        b.mesh.rotation.x = Math.PI + 0.18 + Math.sin(elapsed * 0.55 + phase) * 0.32;
        b.mesh.rotation.z = Math.sin(elapsed * 0.42 + phase * 1.3) * 0.48;
        b.mat.opacity = (0.12 + energy * 0.12 + (1 - beatPhase) * 0.05 + beatBoost) * eff;
        return;
      }
      if (role === 'dome') {
        const tilt = 0.24 + Math.sin(elapsed * 1.05 + phase) * 0.12;
        b.mesh.rotation.x = Math.sin(b.orbitAngle) * tilt;
        b.mesh.rotation.z = -Math.cos(b.orbitAngle) * tilt;
        b.mesh.rotation.y = Math.sin(elapsed * 0.4 + phase) * 0.1;
        b.mat.opacity = (0.09 + energy * 0.11 + (1 - beatPhase) * 0.05 + beatBoost) * eff;
        return;
      }
      if (role === 'laser_fan') {
        const speed = 2.9;
        b.mesh.rotation.x = Math.PI + 0.42 + Math.sin(elapsed * 2.4 + phase) * 0.2;
        b.mesh.rotation.z = Math.sin(elapsed * speed + phase * 0.7) * 0.52;
        b.mat.opacity = (0.2 + energy * 0.22 + (1 - beatPhase) * 0.08 + beatBoost) * eff;
        return;
      }

      // top 主光柱：按场馆类型差异化摆幅与速度（Livehouse 高燃敏捷）
      const topSpeed = profile === 'livehouse' ? 2.25 : profile === 'arena' ? 1.5 : 1.15;
      const swingZ = profile === 'livehouse' ? 0.52 : profile === 'arena' ? 0.4 : 0.36;
      const swingX = profile === 'livehouse' ? 0.22 : profile === 'arena' ? 0.18 : 0.14;
      b.mesh.rotation.z = Math.sin(elapsed * topSpeed + phase) * swingZ;
      b.mesh.rotation.x = 0.23 + Math.cos(elapsed * topSpeed * 0.8 + phase) * swingX;
      const pulse = 0.1 + energy * 0.16 + (1 - beatPhase) * 0.08 + beatBoost;
      b.mat.opacity = pulse * eff;
    });

    if (this.confettiMesh && this.confettiData.length) {
      const dummy = new THREE.Object3D();
      let anyActive = false;
      for (let i = 0; i < this.confettiData.length; i++) {
        const p = this.confettiData[i];
        if (!p.active) continue;
        anyActive = true;
        p.life -= dt;
        p.vel.y -= 2.4 * dt;
        p.vel.multiplyScalar(0.985);
        p.pos.addScaledVector(p.vel, dt);
        p.pos.x += Math.sin(elapsed * 3 + i) * dt * 0.6;
        p.rot.x += p.rotVel.x * dt;
        p.rot.y += p.rotVel.y * dt;
        p.rot.z += p.rotVel.z * dt;

        if (p.life <= 0 || p.pos.y < 0.05) {
          p.active = false;
          dummy.scale.set(0, 0, 0);
        } else {
          dummy.position.copy(p.pos);
          dummy.rotation.copy(p.rot);
          dummy.scale.set(1, 1, 1);
        }
        dummy.updateMatrix();
        this.confettiMesh.setMatrixAt(i, dummy.matrix);
      }
      if (anyActive) this.confettiMesh.instanceMatrix.needsUpdate = true;
    }

    for (let i = this.heartParticles.length - 1; i >= 0; i--) {
      const h = this.heartParticles[i];
      h.life -= dt;
      h.sprite.position.addScaledVector(h.vel, dt);
      h.sprite.material.opacity = Math.max(0, h.life / 1.8);
      if (h.life <= 0) {
        this.fxGroup.remove(h.sprite);
        h.sprite.material.dispose();
        this.heartParticles.splice(i, 1);
      }
    }

    // 舞台前沿高压 CO2 气柱喷射动画
    for (let i = this.co2Plumes.length - 1; i >= 0; i--) {
      const p = this.co2Plumes[i];
      p.age += dt;
      const t = Math.min(1, p.age / p.dur);
      const rise = Math.min(1, t / 0.16);
      const fade = t < 0.6 ? 1 : Math.max(0, 1 - (t - 0.6) / 0.4);
      const wobble = 1 + Math.sin(elapsed * 28 + p.seed) * 0.08;
      p.mesh.scale.set((0.45 + t * 0.85) * wobble, Math.max(0.06, rise * 1.15), (0.45 + t * 0.85) * wobble);
      p.mesh.material.opacity = fade * 0.68;
      if (p.age >= p.dur) {
        this.fxGroup.remove(p.mesh);
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
        this.co2Plumes.splice(i, 1);
      }
    }

    // 3D 冲击波扩散环（ハーコー重拳砸地 / 回旋踢 / 前管＆猴子互相肘击碰撞火花！）
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.age += dt;
      const p = Math.min(1, sw.age / sw.dur);
      const s = 1 + (sw.maxScale - 1) * (1 - Math.pow(1 - p, 2.5));
      sw.mesh.scale.set(s, s, 1);
      sw.mesh.material.opacity = Math.max(0, (1 - p) * 0.88);
      if (sw.age >= sw.dur) {
        this.fxGroup.remove(sw.mesh);
        sw.mesh.geometry.dispose();
        sw.mesh.material.dispose();
        this.shockwaves.splice(i, 1);
      }
    }
  }

  _updateGazeDetection(dt) {
    if (!this.idols.length) return;
    const camDir = new THREE.Vector3();
    this.camera.getWorldDirection(camDir);
    const camPos = this.camera.position;

    let bestIdol = null;
    let bestDot = 0.945;

    for (const idol of this.idols) {
      const target = idol.root.position.clone().add(new THREE.Vector3(0, 1.25, 0));
      const toIdol = target.sub(camPos).normalize();
      const dot = camDir.dot(toIdol);
      if (dot > bestDot) {
        bestDot = dot;
        bestIdol = idol;
      }
    }

    const focusedId = bestIdol ? bestIdol.member.id : null;
    if (focusedId && focusedId === this.gazeMemberId) {
      this.gazeDuration += dt;
    } else {
      this.gazeMemberId = focusedId;
      this.gazeDuration = 0;
    }

    if (this.onGazeChange && this.frameCount % 4 === 0) {
      this.onGazeChange({
        member: bestIdol ? bestIdol.member : null,
        progress: Math.min(1, this.gazeDuration / 2.2),
        isOshi: focusedId === this.oshiId,
        isAtFrontRail: this.isAtFrontRail(),
        grippingRail: this.grippingRail && this.isAtFrontRail(),
      });
    }
  }

  _renderSideImag(elapsed) {
    if (!this.sideScreenMeshes.length || !this.idols.length) return;
    const targetIdol =
      this.idols.find((i) => i.member.id === this.oshiId) ||
      this.idols[Math.floor(elapsed / 5) % this.idols.length];
    if (!targetIdol) return;

    const p = targetIdol.root.position;
    this.imagCamera.position.set(p.x + Math.sin(elapsed * 0.7) * 0.55, p.y + 1.28, p.z + 2.35);
    this.imagCamera.lookAt(p.x, p.y + 1.18, p.z);

    const prevFP = this.fpRig.rig.visible;
    this.fpRig.rig.visible = false;
    this.renderer.setRenderTarget(this.imagTarget);
    this.renderer.render(this.scene, this.imagCamera);
    this.renderer.setRenderTarget(null);
    this.fpRig.rig.visible = prevFP;
  }

  dispose() {
    if (this.animFrameId) cancelAnimationFrame(this.animFrameId);
    window.removeEventListener('resize', this._onResize);
    if (this.videoTexture) this.videoTexture.dispose();
    this.imagTarget.dispose();
    this.renderer.dispose();
  }
}
