// 1:1 像素级复刻 letsmasai.omanchos.com 的完整マサイ物理 & 独立左右手状态机
// 核心机制：
// 1) 短按小跳 / 长按起跳后持续上升助推（長押し＝高く、短押し＝小さく），约100ms极速离地、~360ms达最高点！
// 2) 空中先行入力(.pre) + 連続マサイ LOCK(Q) 落地压缩瞬间无缝衔接下一跳！
// 3) 柵持ち(X ON) 站立/下蹲/落地双手 IK 锁定在最前栏杆，起跳离地瞬间释放成 ~90° 滞空姿势；
//    柵離し(X OFF) 人物向后退半步，双臂常驻 ~90° 胸前预备姿势，禁用初動/柵ガタ/柵蹴り！
// 4) 左右手 100% 独立无冲突：左手(F 指差し/手振り/ガッツ, R 振り上げ) 与 右手(J 指差し/手振り/ガッツ, U 振り上げ) 完全解耦！
// 5) 腕上げ(Y) 遵循原版联动：柵持ち时站立仍扶栏、起跳腾空瞬间双臂爆开成 V 字门柱高举，落地回栏；柵離し时站立即高举！

export class MasaiPhysicsEngine {
  constructor() {
    // 核心起跳物理（精确复刻 letsmasai: 0~100ms 极速下蹲 -> 立即离地 -> 空中长按助推控制高度！）
    this.y = 0;
    this.vy = 0;
    this.baseGravity = 26.5; // 松手时标准重力（短按小跳干脆利落）
    this.holdGravity = 13.8; // 长按时低重力上升助推（长按飙升至高过最前栏杆！）
    this.jumpPower = 1.0;

    // 阶段状态: 'idle' | 'squat' | 'air' | 'land'
    this.jumpPhase = 'idle';
    this.squatTimer = 0;
    this.squatDuration = 0.095; // ~95ms 极速下蹲蓄力即爆发起跳！
    this.landSquashTimer = 0;
    this.holdTimeInAir = 0;
    this.maxHoldBoostTime = 0.24; // 空中最多持续助推 240ms（~360ms 达最高点）

    // 高度与连跳遥测（超越本体附加数据）
    this.maxJumpHeight = 0;
    this.lastHeightCm = 0;
    this.airTime = 0;
    this.masaiChain = 0;
    this.chainDecayTimer = 0;

    // 输入与 #jg 槽状态
    this.holdingJump = false;
    this.jumpPressMs = 0;
    this.charge = 0; // #jg 底部条 0 ~ 1
    this.preBuffered = false; // 空中先行入力 (.pre 粉色条)
    this.squatAmount = 0; // 0 ~ 1 视觉下蹲深度
    this.landingSquash = 0;

    // 两大连续模式
    this.continuousLock = false; // Q / 下滑 JUMP：满高度大跳连续マサイ (~1.2m, ~1.2Hz)
    this.tateyure = false; // V / 右滑 JUMP：高频小跳マサイ (~31cm, ~3.3Hz 极速连跳！)
    this.isRapidHopAir = false; // 当前腾空是否属于高频小跳マサイ

    // 初動 & 撑杆后踢腿 & 精准杆上倒立平衡 (68%~80%) & 越栏翻车 (>80%)
    this.shodoCharging = false;
    this.shodoGauge = 0;
    this.shodoHoldStartMs = 0;
    this.shodoBowTimer = 0;
    this.shodoBowPower = 0;
    this.handstandActive = false;
    this.handstandTimer = 0;
    this.handstandDuration = 3.2;

    this.flippedOverFence = false;
    this.flipStartMs = 0;
    this.flipTimer = 0;
    this.flipDuration = 2.2;
    this.lastAtFrontRail = true;

    // 栏杆与状态开关
    this.railGrip = true; // X: ⇄ 柵持ち / 柵離し
    this.offRailStepZ = 0; // 柵離し时向后平滑退半步 (+0.42m)
    this.railRattle = false; // K (hold)
    this.railKick = false; // E (hold)
    this.armsUp = false; // Y (toggle): 腕上げ
    this.handMode = 'point'; // G (toggle): 'point' 指差し | 'wave' 手振り
    this.sulking = false; // Z (toggle): 拗ねる

    // 左右手 100% 独立状态（互不冲突！支持手机端「轻点干脆指差し + 上滑单次流畅振り上げ不锁定」！）
    this.leftHandHold = false; // F (hold): 指差し / 手振り
    this.rightHandHold = false; // J (hold): 指差し / 手振り
    this.leftPointPulse = 0; // 手机轻点短按最小指差し保持时间（确保完整戳出绝不半途缩回）
    this.rightPointPulse = 0;
    this.leftRaiseHold = false; // R (hold): 左手振り上げ
    this.rightRaiseHold = false; // U (hold): 右手振り上げ
    this.leftRaiseToggle = false;
    this.rightRaiseToggle = false;
    this.leftRaisePulse = 0; // 手机上滑一键单次举臂振り上げ（不锁定！自然回落可无缝连招）
    this.rightRaisePulse = 0;

    // 回调
    this.onJumpLaunch = null;
    this.onFenceFlip = null;
    this.onHandstandSuccess = null;
    this.onBarrierHit = null;
  }

  get isAirborne() {
    // 严禁使用 y > 0.02 死区阈值（否则每 4~5 跳会有 ~18% 概率落在 (0, 0.02] 导致重力跳过、连跳卡顿！）
    return this.jumpPhase === 'air' || this.y > 0.0001 || this.vy > 0.05;
  }

  get isLeftRaised() {
    return this.leftRaiseHold || this.leftRaiseToggle || this.leftRaisePulse > 0;
  }

  get isRightRaised() {
    return this.rightRaiseHold || this.rightRaiseToggle || this.rightRaisePulse > 0;
  }

  get isLeftPointing() {
    return this.leftHandHold || this.leftPointPulse > 0;
  }

  get isRightPointing() {
    return this.rightHandHold || this.rightPointPulse > 0;
  }

  // 手机/触屏轻点一次：干净利落完整戳出指差し（无需死按，连点无缝刷新！）
  tapLeftHand(dur = 0.34) {
    if (this.flippedOverFence || this.sulking) return;
    this.leftRaiseToggle = false;
    this.leftRaisePulse = 0;
    this.leftPointPulse = dur;
  }

  tapRightHand(dur = 0.34) {
    if (this.flippedOverFence || this.sulking) return;
    this.rightRaiseToggle = false;
    this.rightRaisePulse = 0;
    this.rightPointPulse = dur;
  }

  // 手机/触屏往上滑一下：立刻流畅触发单次高举振り上げ（不锁定，自然回落，随时可连指出或再上滑！）
  triggerLeftRaise(dur = 0.52) {
    if (this.flippedOverFence || this.sulking) return;
    this.leftHandHold = false;
    this.leftPointPulse = 0;
    this.leftRaiseToggle = false;
    this.leftRaisePulse = dur;
  }

  triggerRightRaise(dur = 0.52) {
    if (this.flippedOverFence || this.sulking) return;
    this.rightHandHold = false;
    this.rightPointPulse = 0;
    this.rightRaiseToggle = false;
    this.rightRaisePulse = dur;
  }

  getUiSnapshot() {
    return {
      charge: this.charge,
      preBuffered: this.preBuffered,
      isAirborne: this.isAirborne,
      continuousLock: this.continuousLock,
      tateyure: this.tateyure,
      shodoCharging: this.shodoCharging,
      shodoGauge: this.shodoGauge,
      handstandActive: this.handstandActive,
      handstandRemain: this.handstandTimer,
      flippedOverFence: this.flippedOverFence,
      railGrip: this.railGrip,
      railRattle: this.railRattle,
      railKick: this.railKick,
      armsUp: this.armsUp,
      handMode: this.handMode,
      sulking: this.sulking,
      leftHandHold: this.isLeftPointing,
      rightHandHold: this.isRightPointing,
      leftArmRaised: this.isLeftRaised,
      rightArmRaised: this.isRightRaised,
      lastHeightCm: this.lastHeightCm,
      masaiChain: this.masaiChain,
    };
  }

  // ==================== JUMP 输入（零卡顿极速起跳 + 长按助推 + 全程先行入力 + 倒立提前下杆爆跳） ====================
  pressJump() {
    if (this.flippedOverFence) return;
    if (this.sulking) this.sulking = false;

    if (this.handstandActive) {
      // 撑杆倒立中按 Space -> 潇洒提前下杆爆跳！
      this.handstandActive = false;
      this.handstandTimer = 0;
      this._takeoff(1.22, true);
      return;
    }

    if (this.isAirborne) {
      // 空中按 JUMP -> 点亮粉色先行入力 (.pre)，落地瞬间零停顿无缝衔接下一跳！
      this.preBuffered = true;
      this.holdingJump = true;
      return;
    }

    this.holdingJump = true;
    this.jumpPressMs = performance.now();
    if (this.jumpPhase !== 'squat') {
      const wasLand = this.jumpPhase === 'land';
      this.jumpPhase = 'squat';
      // 若正在落地缓冲瞬间按下，极速衔接起跳避免顿挫
      this.squatTimer = wasLand ? 0.045 : 0;
    } else {
      // 已在下蹲蓄力中再次按键 -> 提前缓存下一次起跳防止连点被吞
      this.preBuffered = true;
    }
  }

  releaseJump() {
    const wasSquatting = this.jumpPhase === 'squat' && !this.isAirborne;
    this.holdingJump = false;

    // 短按（<95ms 下蹲未满就松手）：立刻以干脆小跳初速起跳！
    if (wasSquatting && !this.flippedOverFence) {
      const ratio = Math.max(0.28, Math.min(0.75, this.squatTimer / this.squatDuration));
      this._takeoff(ratio, false);
      this.charge = 1.0;
    }
  }

  cancelJumpPress() {
    this.holdingJump = false;
    if (this.jumpPhase === 'squat') {
      this.jumpPhase = 'idle';
      this.squatTimer = 0;
    }
    this.charge = 0;
  }

  // ==================== 初動（Shift 或上滑 JUMP：仅最前杆位且柵持ち ON 可用！） ====================
  startShodo(initialRatio = 0.05) {
    if (this.flippedOverFence || this.isAirborne || this.handstandActive || !this.railGrip || !this.lastAtFrontRail) return false;
    if (this.sulking) this.sulking = false;
    this.cancelJumpPress();
    this.shodoCharging = true;
    this.shodoGauge = Math.max(0, Math.min(1, initialRatio));
    this.shodoHoldStartMs = performance.now();
    return true;
  }

  setShodoGauge(ratio) {
    if (!this.shodoCharging) return;
    this.shodoGauge = Math.max(0, Math.min(1, ratio));
  }

  releaseShodo() {
    if (!this.shodoCharging) return;
    const val = this.shodoGauge;
    this.shodoCharging = false;
    this.shodoGauge = 0;

    if (val >= 0.80) {
      // 蓄力越过 80% 警戒线 -> 冲力过猛直接翻过最前栏杆！
      this.flippedOverFence = true;
      this.flipStartMs = performance.now();
      this.flipTimer = 0;
      this.continuousLock = false;
      this.tateyure = false;
      this.preBuffered = false;
      this.holdingJump = false;
      this.leftHandHold = false;
      this.rightHandHold = false;
      this.leftPointPulse = 0;
      this.rightPointPulse = 0;
      this.leftRaiseHold = false;
      this.rightRaiseHold = false;
      this.leftRaiseToggle = false;
      this.rightRaiseToggle = false;
      this.leftRaisePulse = 0;
      this.rightRaisePulse = 0;
      this.onFenceFlip?.();
    } else if (val >= 0.64) {
      // 高难度精准区间 (64% ~ 80%，约 155ms 判定窗口) -> 触发「撑杆倒立保持 3.2 秒」！
      this.handstandActive = true;
      this.handstandTimer = this.handstandDuration;
      this.continuousLock = false;
      this.tateyure = false;
      this.preBuffered = false;
      this.holdingJump = false;
      this.onHandstandSuccess?.({ gauge: val });
    } else if (val >= 0.08) {
      // 普通撑杆后踢腿蓄力 -> 蹬腿回甩爆发起跳！
      this.shodoBowTimer = 0.22;
      this.shodoBowPower = val / 0.64;
    }
  }

  toggleContinuousLock() {
    if (this.flippedOverFence) return false;
    this.continuousLock = !this.continuousLock;
    if (this.continuousLock) {
      this.tateyure = false;
      this.sulking = false;
    }
    return this.continuousLock;
  }

  toggleTateyure() {
    if (this.flippedOverFence) return false;
    this.tateyure = !this.tateyure;
    if (this.tateyure) {
      this.continuousLock = false;
      this.sulking = false;
    }
    return this.tateyure;
  }

  toggleRailGrip() {
    if (this.flippedOverFence) return this.railGrip;
    this.railGrip = !this.railGrip;
    if (!this.railGrip) {
      this.railRattle = false;
      this.railKick = false;
      this.shodoCharging = false;
    }
    return this.railGrip;
  }

  setRailRattle(on) {
    if (this.flippedOverFence || !this.railGrip || !this.lastAtFrontRail) {
      this.railRattle = false;
      return;
    }
    if (on && !this.railRattle) this.onBarrierHit?.('rattle');
    this.railRattle = on;
  }

  setRailKick(on) {
    if (this.flippedOverFence || !this.railGrip || !this.lastAtFrontRail) {
      this.railKick = false;
      return;
    }
    if (on && !this.railKick) this.onBarrierHit?.('kick');
    this.railKick = on;
  }

  toggleArmsUp() {
    if (this.sulking || this.flippedOverFence) return false;
    this.armsUp = !this.armsUp;
    return this.armsUp;
  }

  toggleHandMode() {
    this.handMode = this.handMode === 'point' ? 'wave' : 'point';
    return this.handMode;
  }

  toggleSulking() {
    if (this.flippedOverFence) return false;
    this.sulking = !this.sulking;
    if (this.sulking) {
      this.continuousLock = false;
      this.tateyure = false;
      this.armsUp = false;
      this.railRattle = false;
      this.railKick = false;
      this.leftHandHold = false;
      this.rightHandHold = false;
      this.leftPointPulse = 0;
      this.rightPointPulse = 0;
      this.leftRaiseHold = false;
      this.rightRaiseHold = false;
      this.leftRaiseToggle = false;
      this.rightRaiseToggle = false;
      this.leftRaisePulse = 0;
      this.rightRaisePulse = 0;
    }
    return this.sulking;
  }

  _takeoff(powerRatio = 1.0, fullBoost = true) {
    // 精确调校的起跳初速度：短按小跳 ~0.42m，满按/连续マサイ ~1.22m (双脚稳稳越过1.12m顶栏!)
    const baseV = (5.0 + powerRatio * 2.15) * this.jumpPower;
    this.vy = baseV;
    this.y = Math.max(this.y, 0.03);
    this.jumpPhase = 'air';
    this.isRapidHopAir = false;
    this.squatTimer = 0;
    this.holdTimeInAir = fullBoost ? 0 : this.maxHoldBoostTime;
    this.maxJumpHeight = 0;
    this.airTime = 0;
    this.squatAmount = 0;
    this.masaiChain = this.chainDecayTimer > 0 ? this.masaiChain + 1 : 1;
    this.chainDecayTimer = 2.4;
    this.onJumpLaunch?.({ chargeRatio: powerRatio, chain: this.masaiChain, power: baseV, isRapidHop: false });
  }

  _takeoffRapidHop() {
    // V 键专属高频小跳マサイ：~31cm 轻盈小跳 + ~3.3次/秒 极速连弹（与长按 Space 122cm 大跳形成鲜明对比！）
    const baseV = 4.55 * Math.min(1.25, Math.max(0.85, this.jumpPower));
    this.vy = baseV;
    this.y = Math.max(this.y, 0.025);
    this.jumpPhase = 'air';
    this.isRapidHopAir = true;
    this.squatTimer = 0;
    this.holdTimeInAir = this.maxHoldBoostTime;
    this.maxJumpHeight = 0;
    this.airTime = 0;
    this.squatAmount = 0;
    this.masaiChain = this.chainDecayTimer > 0 ? this.masaiChain + 1 : 1;
    this.chainDecayTimer = 2.0;
    this.onJumpLaunch?.({ chargeRatio: 0.32, chain: this.masaiChain, power: baseV, isRapidHop: true });
  }

  update({ dt, elapsed, exactBeat, isAtFrontRail, isKeyboardShodoHeld }) {
    this.lastAtFrontRail = Boolean(isAtFrontRail);
    if (!isAtFrontRail) {
      this.railRattle = false;
      this.railKick = false;
      if (this.shodoCharging) {
        this.shodoCharging = false;
        this.shodoGauge = 0;
      }
      if (this.handstandActive) {
        this.handstandActive = false;
        this.handstandTimer = 0;
      }
    }
    if (this.chainDecayTimer > 0) {
      this.chainDecayTimer -= dt;
      if (this.chainDecayTimer <= 0) this.masaiChain = 0;
    }
    if (this.leftPointPulse > 0) this.leftPointPulse = Math.max(0, this.leftPointPulse - dt);
    if (this.rightPointPulse > 0) this.rightPointPulse = Math.max(0, this.rightPointPulse - dt);
    if (this.leftRaisePulse > 0) this.leftRaisePulse = Math.max(0, this.leftRaisePulse - dt);
    if (this.rightRaisePulse > 0) this.rightRaisePulse = Math.max(0, this.rightRaisePulse - dt);

    // 柵離し时平滑后退半步 (+0.42m)，柵持ち时贴紧栏杆 (0m)
    const targetStepBack = isAtFrontRail && !this.railGrip && !this.flippedOverFence ? 0.42 : 0;
    this.offRailStepZ += (targetStepBack - this.offRailStepZ) * (1 - Math.exp(-12 * dt));

    // 1. 翻越栏杆摔倒与精准 2.2s 恢复
    let flipZOffset = 0;
    let flipYOffset = 0;
    let flipPitch = 0;
    if (this.flippedOverFence) {
      this.flipTimer = (performance.now() - this.flipStartMs) / 1000;
      const p = Math.min(1, this.flipTimer / this.flipDuration);
      if (p < 0.28) {
        const t = p / 0.28;
        flipYOffset = Math.sin(t * Math.PI) * 0.95 - t * 0.65;
        flipZOffset = -t * 1.15;
        flipPitch = -t * Math.PI * 0.92;
      } else if (p < 0.78) {
        flipYOffset = -0.68;
        flipZOffset = -1.15;
        flipPitch = -Math.PI * 0.85;
      } else {
        const t = (p - 0.78) / 0.22;
        flipYOffset = -0.68 * (1 - t);
        flipZOffset = -1.15 * (1 - t);
        flipPitch = -Math.PI * 0.85 * (1 - t);
      }
      if (this.flipTimer >= this.flipDuration) {
        this.flippedOverFence = false;
        this.flipTimer = 0;
      }
    }

    // 2. 倒三角初動槽（1.05/s 节奏，64%~80% 约 155ms 黄金倒立精准区间，既具挑战性又可在键鼠/手机精准打出！）
    if (isKeyboardShodoHeld && this.shodoCharging) {
      const heldSec = Math.max(0, (performance.now() - this.shodoHoldStartMs) / 1000);
      this.shodoGauge = Math.min(1, 0.05 + heldSec * 1.05);
    }

    let shodoBow = 0;
    let shodoKickBack = 0;
    let handstandProgress = 0;
    let handstandSway = 0;

    if (this.handstandActive) {
      this.handstandTimer -= dt;
      const elapsedHs = this.handstandDuration - this.handstandTimer;
      const enterK = Math.min(1, elapsedHs / 0.22);
      const exitK = Math.min(1, Math.max(0, this.handstandTimer / 0.28));
      handstandProgress = Math.min(enterK, exitK);
      handstandSway = Math.sin(elapsed * 5.2) * 0.075 * handstandProgress;
      shodoKickBack = handstandProgress;
      if (this.handstandTimer <= 0) {
        this.handstandActive = false;
        this.handstandTimer = 0;
        this._takeoff(1.22, true);
      }
    } else if (this.shodoBowTimer > 0) {
      this.shodoBowTimer -= dt;
      const p = Math.sin((this.shodoBowTimer / 0.22) * Math.PI);
      shodoBow = p * (0.48 + this.shodoBowPower * 0.55);
      shodoKickBack = p * this.shodoBowPower * 0.85;
      if (this.shodoBowTimer <= 0) {
        this._takeoff(Math.min(1.3, 0.9 + this.shodoBowPower * 0.4), true);
      }
    } else if (this.shodoCharging) {
      shodoBow = this.shodoGauge * 0.95;
      // 撑杆往后踢腿：蓄力超过 15% 即开始撑杆离地、双腿向后上方越踢越高！
      shodoKickBack = Math.max(0, Math.min(1, (this.shodoGauge - 0.12) / 0.68));
    }

    // 3. letsmasai 核心起跳状态机（支持满力大跳 Space/Q 与 V 键高频小跳マサイ！）
    if (this.jumpPhase === 'squat' && !this.flippedOverFence) {
      this.squatTimer += dt;
      const isRapidSquat = this.tateyure && !this.holdingJump && !this.continuousLock;
      const squatProgress = Math.min(1, this.squatTimer / this.squatDuration);
      this.squatAmount = isRapidSquat ? squatProgress * 0.42 : squatProgress;
      this.charge = isRapidSquat ? 0.32 : Math.min(0.92, squatProgress * 0.22);
      if (this.squatTimer >= this.squatDuration) {
        if (isRapidSquat) {
          this._takeoffRapidHop();
        } else {
          this._takeoff(1.0, this.holdingJump || this.continuousLock);
        }
      }
    } else if (this.isAirborne) {
      this.airTime += dt;
      const boosting =
        !this.isRapidHopAir &&
        (this.holdingJump || this.continuousLock) &&
        this.vy > 0 &&
        this.holdTimeInAir < this.maxHoldBoostTime;
      if (boosting) {
        this.holdTimeInAir += dt;
        this.charge = Math.min(0.92, 0.22 + (this.holdTimeInAir / this.maxHoldBoostTime) * 0.70);
      } else if (!this.preBuffered) {
        this.charge = Math.max(0, this.charge - dt * 2.8);
      }

      const g = this.isRapidHopAir ? 33.5 : boosting ? this.holdGravity : this.baseGravity;
      this.y += this.vy * dt;
      this.vy -= g * dt;

      if (this.y > this.maxJumpHeight) {
        this.maxJumpHeight = this.y;
        this.lastHeightCm = Math.round(this.maxJumpHeight * 100);
      }

      if (this.y <= 0) {
        this.y = 0;
        this.vy = 0;
        const wasRapid = this.isRapidHopAir;
        this.isRapidHopAir = false;
        this.landingSquash = wasRapid ? 0.22 : 0.48;

        if ((this.preBuffered || this.continuousLock || this.holdingJump) && !this.flippedOverFence) {
          this.preBuffered = false;
          this.jumpPhase = 'squat';
          this.squatTimer = 0.048; // 满力大跳连跳无缝衔接
          this.landSquashTimer = 0;
        } else if (this.tateyure && !this.flippedOverFence) {
          // V 键高频小跳マサイ：仅 ~24ms 极速轻点缓冲即刻弹起（~3.3次/秒！）
          this.jumpPhase = 'squat';
          this.squatTimer = this.squatDuration - 0.024;
          this.landSquashTimer = 0;
        } else {
          this.jumpPhase = 'land';
          this.landSquashTimer = 0.055;
          this.charge = 0;
        }
      }
    } else {
      // 地面恢复（防御性兜底）
      if (this.jumpPhase === 'air') {
        this.jumpPhase = 'idle';
        this.y = 0;
        this.vy = 0;
        this.isRapidHopAir = false;
      }
      this.landingSquash = Math.max(0, this.landingSquash - dt * 7.5);
      this.squatAmount += (0 - this.squatAmount) * (1 - Math.exp(-22 * dt));
      if (!this.holdingJump) this.charge = Math.max(0, this.charge - dt * 5.0);

      if (this.landSquashTimer > 0) {
        this.landSquashTimer -= dt;
      } else if (this.jumpPhase === 'land') {
        this.jumpPhase = 'idle';
      }

      if ((this.continuousLock || this.preBuffered) && !this.flippedOverFence && !this.shodoCharging) {
        this.preBuffered = false;
        this.jumpPhase = 'squat';
        this.squatTimer = 0.048;
      } else if (this.tateyure && !this.flippedOverFence && !this.shodoCharging) {
        this.jumpPhase = 'squat';
        this.squatTimer = this.squatDuration - 0.024;
      }
    }

    // 4. 高频小跳不再使用假的正弦波，已由真实高速离地物理驱动！
    const tateBounceY = 0;
    const tateKnee = this.isRapidHopAir ? 0.22 : 0;

    // 5. 空中屈膝收腿曲线：起跳瞬间蹬直 -> 接近最高点自然微屈膝收起白球鞋 -> 落地伸展！
    let apexTuck = 0;
    let anklePoint = 0;
    if (this.isAirborne) {
      const normalizedH = Math.min(1, this.y / 1.05);
      // 刚离地时伸直，接近最高点(vy接近0)收膝感最明显！
      const nearApex = Math.max(0, 1 - Math.abs(this.vy) / 5.5);
      apexTuck = normalizedH * (0.45 + nearApex * 0.55);
      anklePoint = Math.min(1, this.y * 1.4);
    }

    const rattleShake = this.railRattle && isAtFrontRail ? Math.sin(elapsed * 46) * 0.055 : 0;
    const kickPhase = this.railKick && isAtFrontRail ? Math.abs(Math.sin(elapsed * 16)) : 0;
    const sulkDrop = this.sulking ? -0.78 : 0;

    return {
      y: this.y + tateBounceY + flipYOffset,
      vy: this.vy,
      squatDrop: -(this.squatAmount * 0.28 + this.landingSquash * 0.14) + sulkDrop,
      squatAmount: this.squatAmount,
      landingSquash: this.landingSquash,
      apexTuck,
      anklePoint,
      shodoBow,
      shodoKickBack,
      handstandProgress,
      handstandSway,
      tateKnee,
      rattleShake,
      kickPhase,
      offRailStepZ: this.offRailStepZ,
      flipZOffset,
      flipPitch,
      isGrippingRail: this.railGrip && isAtFrontRail && !this.flippedOverFence && !this.sulking,
      isAirborne: this.isAirborne,
      ui: this.getUiSnapshot(),
    };
  }
}
