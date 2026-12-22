import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Crosshair,
  RotateCcw,
  Eye,
  EyeOff,
  Menu,
  X,
  Volume2,
  VolumeX,
  Sparkles,
  ChevronUp,
  ChevronDown,
  Lock,
  SkipForward,
  Flag,
  Heart,
  Focus,
  Sun,
  Sliders,
} from 'lucide-react';
import { MOTION_CATEGORIES, PENLIGHT_COLORS, SHORTCUT_OPTIONS, CAMERA_MOTIONS } from '../data/liveData';
import { HARDCORE_MOVES } from '../engine/HardcoreMoshChoreographer';
import { supportsTabCapture } from '../utils/mediaLinkParser';
import StageMediaDock from './StageMediaDock';

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export default function LiveHUD({
  phase,
  config,
  venue,
  area,
  group,
  oshiMember,
  currentSong,
  songIndex,
  totalSongs,
  hudState,
  masaiUi,
  activeResBanner,
  crowdEventLabel,
  crowdShouts,
  activeFloorEvent, // null | 'lift' | 'mosh' | 'circle_cw' | 'circle_ccw' | 'surf'
  onSkipSE,
  onAction,
  onMasaiCommand,
  onCycleOshi,
  hasStageVideo,
  stageDockSource,
  audioSourcePref,
  onSwitchAudioSource,
  onLiveTapBpm,
  uoSpinActive,
  onUoSpin,
  onAddCirclePeople,
  videoPaused,
  onToggleStageVideoPlay,
  showStageIdols,
  onToggleStageIdols,
  tabCaptureActive,
  onStartTabCapture,
  onStopTabCapture,
  onToggleOchisabi,
  sustainedMotion,
  onCancelSustainedMotion,
  ochisabiOn,
  kobushiOn,
  onToggleKobushi,
  audioSuspended,
  onUnlockAudio,
  onQteRespond,
  onCavalryRespond,
  onReverseCircle,
  onEndFloorEvent,
  onJoystickMove,
  onQuickTeleport,
  onRecenter,
  onToggleReverse,
  cameraViewMode,
  onSelectCameraViewMode,
  onCycleCameraViewMode,
  autoCamPrefs,
  onUpdateAutoCamPrefs,
  masaiJumpPower,
  onChangeMasaiJumpPower,
  dualPenlight,
  onToggleDualPenlight,
  onTriggerConfetti,
  onSkipSong,
  onFinishShow,
  onOpenTokutenkai,
  onBackToLobby,
  penlightOn,
  penlightColor,
  onTogglePenlight,
  onChangePenlightColor,
  muted,
  onToggleMute,
  effectIntensity,
  onChangeEffectIntensity,
  onChangeArea,
  // Phase 2 & 3 细粒度人群与操作设置（安保 / 前管壁子 / 后区猴子）
  crowdPrefs,
  onUpdateCrowdPrefs,
  onToggleUnrestricted,
  securityBanner,
  securityQte,
  stageDivePhase,
  onSecurityResist,
  onTriggerStageDive,
  onExitStage,
  securityStrikes,
  onTriggerCo2,
  onTriggerMonkeyRaid,
  onTriggerChaosWave,
  controlPrefs,
  onUpdateControlPrefs,
  // 手机直拍模式
  cameraMode,
  setCameraMode,
  camParams,
  onUpdateCamParams,
  onCameraMotion,
  onTakePhoto,
  photoCount,
}) {
  const [immersive, setImmersive] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState('cheer_ochi'); // 'cheer_ochi' | 'wotagei' | 'floor_wild' | 'prefs'
  const [compactControls, setCompactControls] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [bokehOn, setBokehOn] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [knobPos, setKnobPos] = useState({ x: 0, y: 0 });
  const stickRef = useRef(null);
  const draggingStick = useRef(false);

  // JUMP 触摸/鼠标手势追踪（点击短跳 / 长按蓄力满自动跳 / 空中先行入力 / 上滑初動 / 下滑連続LOCK / 右滑縦揺れ！）
  const jumpGestureRef = useRef({ active: false, startX: 0, startY: 0, mode: 'jump' });
  const leftSwipeRef = useRef({ startY: 0 });
  const rightSwipeRef = useRef({ startY: 0 });

  const mUi = masaiUi || {
    charge: 0,
    preBuffered: false,
    isAirborne: false,
    continuousLock: false,
    tateyure: false,
    shodoCharging: false,
    shodoGauge: 0,
    handstandActive: false,
    handstandRemain: 0,
    flippedOverFence: false,
    railGrip: true,
    railRattle: false,
    railKick: false,
    armsUp: false,
    handMode: 'point',
    sulking: false,
    leftHandHold: false,
    rightHandHold: false,
    leftArmRaised: false,
    rightArmRaised: false,
    lastHeightCm: 0,
    masaiChain: 0,
  };

  const isAtFrontRail = hudState.gaze?.isAtFrontRail;
  const isLiftLocked = activeFloorEvent === 'lift' || activeFloorEvent === 'cavalry';
  const isMoshLocked = activeFloorEvent === 'mosh';
  const isHardcorePit = activeFloorEvent === 'hardcore_pit';
  const isMasaiDisabled = isLiftLocked || isMoshLocked || mUi.flippedOverFence;
  const sustainedItem = sustainedMotion
    ? MOTION_CATEGORIES.flatMap((c) => c.items).find((it) => it.id === sustainedMotion)
    : null;

  const shortcut1 = SHORTCUT_OPTIONS.find((x) => x.id === controlPrefs.shortcut1) || SHORTCUT_OPTIONS[2];
  const shortcut2 = SHORTCUT_OPTIONS.find((x) => x.id === controlPrefs.shortcut2) || SHORTCUT_OPTIONS[3];

  const handleJumpPointerDown = (e) => {
    if (isMasaiDisabled) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    jumpGestureRef.current = { active: true, startX: e.clientX, startY: e.clientY, mode: 'jump' };
    onMasaiCommand('pressJump');
  };

  const handleJumpPointerMove = (e) => {
    const g = jumpGestureRef.current;
    if (!g.active) return;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;

    // 上滑 > 20px -> 切入 1:1 倒三角「初動」槽（240px 满槽，192px = 80% 白线越栏阈值！）
    if (dy < -20 && g.mode !== 'shodo') {
      g.mode = 'shodo';
      onMasaiCommand('releaseJumpCancel');
      onMasaiCommand('startShodo', Math.min(1, Math.abs(dy) / 240));
      return;
    }
    if (g.mode === 'shodo') {
      onMasaiCommand('setShodoGauge', Math.min(1, Math.max(0, -dy / 240)));
      return;
    }
    // 下滑 > 34px -> 切换「連続マサイ LOCK」
    if (dy > 34 && g.mode === 'jump') {
      g.mode = 'consumed';
      onMasaiCommand('releaseJumpCancel');
      onMasaiCommand('toggleContinuousLock');
      return;
    }
    // 右滑 > 34px -> 切换半拍「縦揺れ」
    if (dx > 34 && g.mode === 'jump') {
      g.mode = 'consumed';
      onMasaiCommand('releaseJumpCancel');
      onMasaiCommand('toggleTateyure');
    }
  };

  const handleJumpPointerUp = () => {
    const g = jumpGestureRef.current;
    if (!g.active) return;
    g.active = false;
    if (g.mode === 'shodo') {
      onMasaiCommand('releaseShodo');
    } else if (g.mode === 'jump') {
      onMasaiCommand('releaseJump');
    }
  };

  const updateStick = (clientX, clientY) => {
    const rect = stickRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnobPos({ x: dx, y: dy });
    onJoystickMove(dx / maxR, -dy / maxR);
  };

  const resetStick = () => {
    draggingStick.current = false;
    setKnobPos({ x: 0, y: 0 });
    onJoystickMove(0, 0);
  };

  // ==================== 手机直拍相机模式界面 ====================
  if (cameraMode && phase === 'live') {
    return (
      <div className="phone-cam-overlay">
        {showGrid && <div className="cam-grid-lines" />}
        {bokehOn && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              pointerEvents: 'none',
              boxShadow: 'inset 0 0 110px 36px rgba(0,0,0,0.62)',
            }}
          />
        )}

        {/* 相机顶部参数条 + 6 个相机专属动作芯片 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, zIndex: 2 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <span className="hud-chip-btn" style={{ background: 'rgba(0,0,0,0.75)', color: '#facc15' }}>
                StarPhone 18 Pro · 48MP 直拍
              </span>
              <span className="hud-chip-btn" style={{ background: 'rgba(0,0,0,0.75)', color: '#38bdf8' }}>
                AF LOCK · {(10 / Math.max(0.5, camParams.zoom)).toFixed(1)}m
              </span>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                className={`hud-chip-btn ${camParams.tracking ? 'active' : ''}`}
                onClick={() => onUpdateCamParams({ tracking: !camParams.tracking })}
              >
                <Focus size={14} /> 追焦本命推 {camParams.tracking ? 'ON' : 'OFF'}
              </button>
              <button className={`hud-chip-btn ${bokehOn ? 'active' : ''}`} onClick={() => setBokehOn((v) => !v)}>
                景深柔焦
              </button>
              <button className={`hud-chip-btn ${showGrid ? 'active' : ''}`} onClick={() => setShowGrid((v) => !v)}>
                九宫格
              </button>
              <button className="hud-chip-btn" onClick={() => setCameraMode(false)}>
                <X size={15} /> 退出直拍
              </button>
            </div>
          </div>

          {/* 6 种手机持机动作（复刻原站相机顶排动作） */}
          <div className="pill-row" style={{ justifyContent: 'center' }}>
            {CAMERA_MOTIONS.map((cm) => (
              <button
                key={cm.id}
                className="hud-chip-btn"
                style={{ padding: '4px 9px', fontSize: 11 }}
                onClick={() => onCameraMotion(cm.id)}
              >
                {cm.label}
              </button>
            ))}
          </div>
        </div>

        {/* 中央对焦框 */}
        <div
          style={{
            alignSelf: 'center',
            width: 84,
            height: 84,
            border: `2px solid ${camParams.tracking ? '#ec4899' : '#facc15'}`,
            borderRadius: 10,
            boxShadow: '0 0 18px rgba(250, 204, 21, 0.35)',
            position: 'relative',
          }}
        >
          <div
            style={{
              position: 'absolute',
              bottom: -22,
              left: '50%',
              transform: 'translateX(-50%)',
              whiteSpace: 'nowrap',
              fontSize: 11,
              fontWeight: 700,
              color: '#facc15',
            }}
          >
            {camParams.tracking ? `锁定追踪 · ${oshiMember.name}` : '拖拽画面调整构图'}
          </div>
        </div>

        {/* 底部焦段与快门栏 */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, zIndex: 2 }}>
          <div className="pill-row" style={{ justifyContent: 'center' }}>
            {[0.5, 1, 2, 4, 8, 15].map((z) => (
              <button
                key={z}
                className={`hud-chip-btn ${Math.abs(camParams.zoom - z) < 0.25 ? 'active' : ''}`}
                onClick={() => onUpdateCamParams({ zoom: z })}
              >
                {z}x
              </button>
            ))}
          </div>

          <div
            className="hud-interactive"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 16,
              background: 'rgba(8, 8, 18, 0.78)',
              padding: '8px 16px',
              borderRadius: 99,
              border: '1px solid rgba(255,255,255,0.16)',
            }}
          >
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
              焦距 {camParams.zoom.toFixed(1)}x
              <input
                type="range"
                min="0.5"
                max="18"
                step="0.1"
                value={camParams.zoom}
                onChange={(e) => onUpdateCamParams({ zoom: Number(e.target.value) })}
                style={{ width: 110, accentColor: '#facc15' }}
              />
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
              <Sun size={13} /> 曝光 {camParams.exposure >= 0 ? `+${camParams.exposure.toFixed(1)}` : camParams.exposure.toFixed(1)}
              <input
                type="range"
                min="-0.8"
                max="1.0"
                step="0.1"
                value={camParams.exposure}
                onChange={(e) => onUpdateCamParams({ exposure: Number(e.target.value) })}
                style={{ width: 90, accentColor: '#38bdf8' }}
              />
            </label>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 28 }}>
            <div style={{ fontSize: 12, color: '#cbd5e1', width: 90, textAlign: 'right' }}>
              已存入相册<br />
              <strong style={{ color: '#f472b6', fontSize: 15 }}>{photoCount} 张</strong>
            </div>
            <button className="shutter-btn" title="按下快门拍摄" onClick={onTakePhoto} />
            <div style={{ width: 90 }}>
              <button className="hud-chip-btn" onClick={onRecenter}>
                回正舞台
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="live-hud-layer">
      {/* ==================== PHASE 1: OPENING SE ==================== */}
      {phase === 'se' && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
          }}
        >
          <div
            className="hud-box hud-interactive"
            style={{
              textAlign: 'center',
              padding: '22px 32px',
              borderColor: 'rgba(236, 72, 153, 0.65)',
              boxShadow: '0 0 48px rgba(236, 72, 153, 0.3)',
            }}
          >
            <div className="brand-kicker" style={{ fontSize: 12 }}>
              OPENING SE · 检票号 {config.ticketNumber}
            </div>
            <h2 style={{ margin: '8px 0 4px', fontSize: 26, fontWeight: 900 }}>
              {group.name} 即将登场！
            </h2>
            <div style={{ fontSize: 13, color: '#cbd5e1', marginBottom: 16 }}>
              {venue.name} · 满员 {venue.capacity.toLocaleString()} 人 · 举起你的荧光棒准备打Call！
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14 }}>
              <span style={{ fontSize: 14, fontWeight: 800, color: '#facc15' }}>
                倒计时 {Math.ceil(hudState.seRemain)} 秒
              </span>
              <button className="btn btn-primary btn-sm" onClick={onSkipSE}>
                <SkipForward size={14} /> 跳过 SE 立刻开唱
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== PHASE 3: 终演 客电点灯 ==================== */}
      {phase === 'finale' && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(8, 8, 20, 0.45)',
            pointerEvents: 'auto',
          }}
        >
          <div className="modal-card" style={{ maxWidth: 460, textAlign: 'center', padding: 26 }}>
            <div className="brand-kicker">LIVE FINISH · 客电点灯</div>
            <h2 style={{ margin: '6px 0 4px', fontSize: 26, fontWeight: 900 }}>
              演出圆满落幕！感谢光临
            </h2>
            <p style={{ fontSize: 13, color: '#cbd5e1', margin: '0 0 18px' }}>
              {venue.shortName} · {group.name}
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 20 }}>
              <div className="section-card" style={{ padding: 12 }}>
                <div style={{ fontSize: 11, color: '#94a3b8' }}>打Call 总分</div>
                <div style={{ fontSize: 20, fontWeight: 900, color: '#fff', marginTop: 4 }}>
                  {hudState.score.toLocaleString()}
                </div>
              </div>
              <div className="section-card" style={{ padding: 12 }}>
                <div style={{ fontSize: 11, color: '#94a3b8' }}>最高连击</div>
                <div style={{ fontSize: 20, fontWeight: 900, color: '#facc15', marginTop: 4 }}>
                  {hudState.maxCombo}
                </div>
              </div>
              <div className="section-card" style={{ padding: 12 }}>
                <div style={{ fontSize: 11, color: '#94a3b8' }}>获得饭撒</div>
                <div style={{ fontSize: 20, fontWeight: 900, color: '#f472b6', marginTop: 4 }}>
                  {hudState.resCount} 次
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button className="btn btn-primary" style={{ padding: '12px 18px', fontSize: 15 }} onClick={onOpenTokutenkai}>
                <Heart size={16} fill="#fff" /> 前往特典会 · 生成限定拍立得切 →
              </button>
              <button className="btn" onClick={onBackToLobby}>
                直接返回演出大厅
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== PHASE 2: LIVE 现场 HUD ==================== */}
      {phase === 'live' && (
        <>
          {/* 1:1 letsmasai 倒三角「初動」蓄力槽（含 64~80% 金色杆上倒立平衡区 + 80% 越栏白线！） */}
          {mUi.shodoCharging && (
            <div className="shodo-triangle-wrap">
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 900,
                  color: mUi.shodoGauge >= 0.8 ? '#ff3d8b' : mUi.shodoGauge >= 0.64 ? '#facc15' : '#c2ff4a',
                  textShadow: '0 2px 10px #000',
                  background: 'rgba(8,6,18,0.9)',
                  padding: '5px 14px',
                  borderRadius: 99,
                  border: `1.5px solid ${mUi.shodoGauge >= 0.8 ? '#ff3d8b' : mUi.shodoGauge >= 0.64 ? '#facc15' : '#c2ff4a'}`,
                }}
              >
                {mUi.shodoGauge >= 0.8
                  ? `⚠ ${Math.round(mUi.shodoGauge * 100)}% 越过白线！松手翻出最前栏杆！`
                  : mUi.shodoGauge >= 0.64
                  ? `🤸 ${Math.round(mUi.shodoGauge * 100)}% 完美倒立区！立刻松手触发杆上倒立！`
                  : `初動 ${Math.round(mUi.shodoGauge * 100)}%（撑杆后踢腿 · 64~80%松手＝杆上倒立）`}
              </div>
              <div style={{ position: 'relative', width: 112, height: 240 }}>
                <svg viewBox="0 0 100 240" width="112" height="240" style={{ overflow: 'visible' }}>
                  <defs>
                    <clipPath id="shodoTriClip">
                      <polygon points="4,4 96,4 50,236" />
                    </clipPath>
                    <linearGradient id="shodoFillGrad" x1="0" y1="1" x2="0" y2="0">
                      <stop offset="0%" stopColor="#3df2ff" />
                      <stop offset="58%" stopColor="#c2ff4a" />
                      <stop offset="70%" stopColor="#facc15" />
                      <stop offset="81%" stopColor="#ff3d8b" />
                      <stop offset="100%" stopColor="#ef4444" />
                    </linearGradient>
                  </defs>
                  {/* 暗色倒三角底板 */}
                  <polygon points="4,4 96,4 50,236" fill="rgba(10, 8, 24, 0.82)" />
                  {/* 64%~80% 金色杆上倒立精准判定带 (y = 50 ~ 87) */}
                  <rect x="0" y="50" width="100" height="37" fill="rgba(250, 204, 21, 0.30)" clipPath="url(#shodoTriClip)" />
                  {/* 自下而上的蓄力填充 */}
                  <rect
                    x="0"
                    y={236 - Math.round(mUi.shodoGauge * 232)}
                    width="100"
                    height={Math.round(mUi.shodoGauge * 232) + 4}
                    fill="url(#shodoFillGrad)"
                    clipPath="url(#shodoTriClip)"
                  />
                  {/* 64% 倒立下限金线 */}
                  <line x1="16" y1="87" x2="84" y2="87" stroke="#facc15" strokeWidth="2.2" strokeDasharray="4 2" />
                  {/* 80% 越栏白线阈值 */}
                  <line x1="10" y1="50" x2="90" y2="50" stroke="#ffffff" strokeWidth="3.5" />
                  {/* 锐利外描边 */}
                  <polygon
                    points="4,4 96,4 50,236"
                    fill="none"
                    stroke={mUi.shodoGauge >= 0.8 ? '#ff3d8b' : mUi.shodoGauge >= 0.64 ? '#facc15' : 'rgba(255,255,255,0.65)'}
                    strokeWidth="2.5"
                  />
                </svg>
                <span
                  style={{
                    position: 'absolute',
                    left: 102,
                    top: 40,
                    whiteSpace: 'nowrap',
                    fontSize: 10,
                    fontWeight: 900,
                    color: '#ffffff',
                    background: 'rgba(8,6,18,0.84)',
                    padding: '2px 6px',
                    borderRadius: 6,
                  }}
                >
                  ← 80% 柵越え
                </span>
                <span
                  style={{
                    position: 'absolute',
                    left: 102,
                    top: 73,
                    whiteSpace: 'nowrap',
                    fontSize: 10,
                    fontWeight: 900,
                    color: '#facc15',
                    background: 'rgba(8,6,18,0.84)',
                    padding: '2px 6px',
                    borderRadius: 6,
                  }}
                >
                  ← 64% 🤸倒立区
                </span>
              </div>
            </div>
          )}

          {/* 实时マサイ高度 & 杆上倒立状态条 */}
          {(mUi.masaiChain > 0 || mUi.flippedOverFence || mUi.handstandActive) && !immersive && (
            <div
              className="hud-masai-telemetry"
              style={{
                position: 'absolute',
                top: 64,
                left: '50%',
                transform: 'translateX(-50%)',
                background: mUi.flippedOverFence
                  ? 'rgba(239, 68, 68, 0.92)'
                  : mUi.handstandActive
                  ? 'rgba(161, 98, 7, 0.92)'
                  : 'rgba(10, 8, 24, 0.82)',
                border: `1.5px solid ${mUi.flippedOverFence ? '#fff' : mUi.handstandActive ? '#fef08a' : '#c2ff4a'}`,
                color: '#fff',
                padding: '5px 14px',
                borderRadius: 99,
                fontSize: 12,
                fontWeight: 900,
                letterSpacing: 0.6,
                boxShadow: '0 6px 22px rgba(0,0,0,0.5)',
                whiteSpace: 'nowrap',
              }}
            >
              {mUi.flippedOverFence
                ? '💥 柵の向こうへひっくり返った！！（正在爬回最前...）'
                : mUi.handstandActive
                ? `🤸 杆上撑杆倒立バランス中 ${Math.max(0, mUi.handstandRemain || 0).toFixed(1)}s · 按 Space 跃起下杆！`
                : `⚡ マサイ ${mUi.lastHeightCm}cm · ${mUi.masaiChain} CHAIN ${mUi.preBuffered ? '· 先行入力OK' : ''}`}
            </div>
          )}

          {immersive && (
            <div style={{ position: 'absolute', top: 14, right: 14 }}>
              <button className="hud-chip-btn" onClick={() => setImmersive(false)}>
                <Eye size={14} /> 退出沉浸
              </button>
            </div>
          )}

          {!immersive && (
            <>
              {/* 左上角：得分、连击、4拍节拍灯、曲目进度、人群自主状态、本命注视读条 */}
              <div className="hud-top-left">
                <div className="hud-box hud-score-card">
                  <div className="hud-card-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4, gap: 4 }}>
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 900,
                        padding: '2px 7px',
                        borderRadius: 6,
                        whiteSpace: 'nowrap',
                        background: config.unrestricted ? 'rgba(34,197,94,0.22)' : 'rgba(56,189,248,0.2)',
                        color: config.unrestricted ? '#4ade80' : '#38bdf8',
                        border: `1px solid ${config.unrestricted ? 'rgba(74,222,128,0.45)' : 'rgba(56,189,248,0.45)'}`,
                      }}
                    >
                      {config.unrestricted
                        ? '無規制 LIVE'
                        : `規制 LIVE${securityStrikes > 0 ? ` · 警告 ${securityStrikes}/2` : ''}`}
                    </span>
                    <span className="mobile-hide" style={{ fontSize: 10.5, color: '#f472b6', fontWeight: 700, whiteSpace: 'nowrap' }}>
                      {!config.unrestricted && hudState.secTotalCount > 0 && (hudState.secBusyCount > 0 || hudState.npcEjectedCount > 0)
                        ? `🛡 安保 ${hudState.secBusyCount}/${hudState.secTotalCount} 抓捕中 · 已架走 ${hudState.npcEjectedCount}人`
                        : hudState.liftedCount > 0
                        ? `🙌 リフト ${hudState.liftedCount}人`
                        : hudState.airborneCount > 0
                        ? `⚡ 空中 ${hudState.airborneCount}人`
                        : `● SOLD OUT ${venue.capacity.toLocaleString()}人`}
                    </span>
                  </div>
                  <div className="score-row">
                    <span className="score-digits">{String(hudState.score).padStart(6, '0')}</span>
                    <span className="combo-badge">{hudState.combo > 0 ? `${hudState.combo} COMBO` : 'READY'}</span>
                  </div>
                  <div className="beat-dots">
                    {[0, 1, 2, 3].map((b) => (
                      <span key={b} className={`beat-dot ${hudState.beatInBar === b ? 'lit' : ''}`} />
                    ))}
                    {hudState.judge && (
                      <span key={hudState.judge.ts} className="judge-pill" style={{ color: hudState.judge.color }}>
                        {hudState.judge.grade}
                      </span>
                    )}
                  </div>
                  <div className="hud-song-title" style={{ marginTop: 6, fontSize: 12, fontWeight: 800, color: '#f8fafc' }}>
                    M{songIndex + 1}/{totalSongs} · {currentSong.title}
                  </div>
                  <div
                    style={{
                      height: 4,
                      borderRadius: 99,
                      background: 'rgba(255,255,255,0.14)',
                      margin: '4px 0 3px',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: `${Math.min(100, (hudState.elapsed / Math.max(1, hudState.duration)) * 100)}%`,
                        height: '100%',
                        background: 'linear-gradient(90deg, #ec4899, #38bdf8)',
                      }}
                    />
                  </div>
                  <div className="hud-song-meta" style={{ display: 'flex', justifyContent: 'space-between', gap: 6, fontSize: 10.5, color: '#cbd5e1' }}>
                    <span style={{ whiteSpace: 'nowrap' }}>
                      {formatTime(hudState.elapsed)}/{formatTime(hudState.duration)}
                      <span className="mobile-hide"> · {currentSong.bpm} BPM</span>
                    </span>
                    <span style={{ color: '#fde047', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {hudState.section?.label}
                    </span>
                  </div>
                </div>

                {/* 注视成员 & 本命饭撒充能条 */}
                <div className="hud-box hud-gaze-box" style={{ padding: '8px 12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5 }}>
                    <span>
                      本命推：<strong style={{ color: oshiMember.color }}>{oshiMember.name}</strong>
                    </span>
                    <span style={{ color: '#f472b6', fontWeight: 700 }}>饭撒 × {hudState.resCount}</span>
                  </div>
                  {hudState.gaze?.member ? (
                    <div style={{ marginTop: 5 }}>
                      <div style={{ fontSize: 11, color: hudState.gaze.isOshi ? '#f9a8d4' : '#cbd5e1' }}>
                        正在注视：{hudState.gaze.member.name}{' '}
                        {hudState.gaze.isOshi ? '（持续凝视触发确定饭撒♡）' : ''}
                      </div>
                      {hudState.gaze.isOshi && (
                        <div style={{ height: 5, background: 'rgba(255,255,255,0.15)', borderRadius: 99, marginTop: 4, overflow: 'hidden' }}>
                          <div
                            style={{
                              width: `${Math.round(hudState.gaze.progress * 100)}%`,
                              height: '100%',
                              background: oshiMember.color,
                              transition: 'width 0.08s linear',
                            }}
                          />
                        </div>
                      )}
                    </div>
                  ) : (
                    <div style={{ fontSize: 10.5, color: '#94a3b8', marginTop: 3 }}>
                      对准 {oshiMember.name} 凝视或点「♡ 向推比心」触发饭撒！
                    </div>
                  )}
                </div>

                {/* 周围自主人群动态徽章（手机端自动隐藏防信息打架） */}
                {crowdEventLabel && (
                  <div
                    className="hud-box hud-crowd-ev-box"
                    style={{
                      padding: '6px 11px',
                      borderColor: 'rgba(56,189,248,0.55)',
                      fontSize: 11.5,
                      color: '#7dd3fc',
                      fontWeight: 800,
                    }}
                  >
                    ⚡ {crowdEventLabel}
                  </div>
                )}

                {/* 官方真原唱 / B站MV 左上紧凑播放坞（支持原生 WebGL 标签页捕获直贴 3D 舞台大屏，零抖动不挡 3D 偶像！） */}
                {stageDockSource ? (
                  <StageMediaDock
                    activeSource={stageDockSource}
                    onSwitchAudioSource={onSwitchAudioSource}
                    onTapBpm={onLiveTapBpm}
                    onStartTabCapture={onStartTabCapture}
                    compactMobile={typeof window !== 'undefined' && window.innerWidth <= 768}
                  />
                ) : (currentSong?.bvid || currentSong?.neteaseId) && !tabCaptureActive ? (
                  <button
                    className="hud-chip-btn"
                    style={{ width: 'fit-content', borderColor: '#f472b6', color: '#fbcfe8', fontSize: 10.5 }}
                    onClick={() => onSwitchAudioSource?.('official')}
                    title="切回官方 B站MV / 网易云真原唱播放"
                  >
                    🎵 切回真原唱/MV
                  </button>
                ) : null}
              </div>

              {/* 右上角：音量/音频恢复、7机位切换、摄可、回正、单双棒、沉浸、菜单 & 快速站位 */}
              <div className="hud-top-right">
                <div className="hud-btn-strip">
                  {audioSuspended && !muted && (
                    <button
                      className="hud-chip-btn active"
                      style={{ borderColor: '#facc15', background: 'rgba(234, 179, 8, 0.35)', color: '#fef08a' }}
                      onClick={onUnlockAudio}
                    >
                      <Volume2 size={14} /> 点击开启伴奏
                    </button>
                  )}
                  <button
                    className={`hud-chip-btn ${muted ? '' : 'active'}`}
                    style={{ borderColor: muted ? '#ef4444' : 'rgba(56,189,248,0.5)' }}
                    onClick={onToggleMute}
                    title={muted ? '当前已静音，点击恢复现场声音' : '点击静音'}
                  >
                    {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                    <span className="desktop-only-label">{muted ? '静音' : '音量'}</span>
                  </button>
                  {supportsTabCapture() && (
                    <button
                      className={`hud-chip-btn desktop-only-chip ${tabCaptureActive ? 'active' : ''}`}
                      style={{ borderColor: tabCaptureActive ? '#4ade80' : '#38bdf8' }}
                      onClick={tabCaptureActive ? onStopTabCapture : onStartTabCapture}
                      title="直接捕获正在播放 B站/微博/抖音 的浏览器标签页贴到 3D 舞台大屏（100%零风控零黑屏！）"
                    >
                      📺 {tabCaptureActive ? '停止大屏捕获' : '捕获标签页投屏'}
                    </button>
                  )}
                  {hasStageVideo && !tabCaptureActive && (
                    <button
                      className={`hud-chip-btn ${!videoPaused ? 'active' : ''}`}
                      style={{ borderColor: '#f472b6' }}
                      onClick={onToggleStageVideoPlay}
                      title="暂停或继续 3D 舞台大屏视频播放"
                    >
                      {videoPaused ? '▶ 继续' : '⏸ 暂停'}
                    </button>
                  )}
                  {(hasStageVideo || tabCaptureActive) && (
                    <button
                      className={`hud-chip-btn desktop-only-chip ${showStageIdols ? 'active' : ''}`}
                      style={{ borderColor: '#a855f7' }}
                      onClick={onToggleStageIdols}
                      title="切换舞台前景 3D 偶像显示（开启时 3D 偶像立体站立在视频前方，绝不遮挡）"
                    >
                      {showStageIdols ? '👤 3D偶像:开' : '📺 纯享大屏'}
                    </button>
                  )}
                  <button
                    className="hud-chip-btn"
                    style={{ borderColor: '#c084fc', color: '#e9d5ff' }}
                    onClick={onCycleCameraViewMode}
                    title="循环切换 8 种演出机位视角 (快捷键 C)"
                  >
                    🎥 {cameraViewMode.label}
                  </button>
                  <button
                    className={`hud-chip-btn desktop-only-chip ${cameraViewMode.id === 'stage_side' ? 'active' : ''}`}
                    style={{ borderColor: '#38bdf8' }}
                    onClick={() => onSelectCameraViewMode?.('stage_side')}
                    title="舞台侧拍机位：清晰观测最前栏杆与你的马赛起跳高度、宅艺轮廓！"
                  >
                    📐 舞台侧拍
                  </button>
                  <button
                    className={`hud-chip-btn desktop-only-chip ${cameraViewMode.id === 'oshi_pov' ? 'active' : ''}`}
                    style={{ borderColor: oshiMember.color }}
                    onClick={() => onSelectCameraViewMode?.('oshi_pov')}
                    title="自推看你的视角（推し目線）：从舞台上本命推的双眼直看人群中的你！"
                  >
                    👁 自推视角
                  </button>
                  <button
                    className="hud-chip-btn"
                    style={{ borderColor: config.allowPhoto ? '#38bdf8' : undefined }}
                    onClick={() => {
                      if (config.allowPhoto) setCameraMode(true);
                    }}
                    disabled={!config.allowPhoto}
                  >
                    <Camera size={14} /> {config.allowPhoto ? '撮可' : '禁拍'}
                  </button>
                  <button className="hud-chip-btn desktop-only-chip" onClick={onRecenter} title="视角回正">
                    <Crosshair size={14} /> 正面回正
                  </button>
                  <button className="hud-chip-btn desktop-only-chip" onClick={onToggleReverse} title="回头看全场荧光棒海">
                    <RotateCcw size={14} /> 回头看海
                  </button>
                  <button
                    className={`hud-chip-btn desktop-only-chip ${penlightOn ? 'active' : ''}`}
                    onClick={onToggleDualPenlight}
                    title="切换手持道具：✋ 空手 → 🔦 单棒(1本) → ✨ 双棒(2本) (快捷键 N)"
                  >
                    {!penlightOn ? '✋ 空手' : dualPenlight ? '✨ 双棒2本' : '🔦 单棒1本'}
                  </button>
                  <button className="hud-chip-btn desktop-only-chip" onClick={() => setImmersive(true)}>
                    <EyeOff size={14} /> 沉浸
                  </button>
                  <button className="hud-chip-btn" onClick={() => setSettingsOpen(true)}>
                    <Menu size={15} /> 菜单
                  </button>
                </div>

                {/* 快速切换站位排（手机端收进菜单抽屉，避免遮挡画面） */}
                <div className="hud-btn-strip desktop-only-strip">
                  {(area.isFloor
                    ? [
                        { label: '最前下手', col: 0, row: 0 },
                        { label: '最前中央', col: 1, row: 0 },
                        { label: '最前上手', col: 2, row: 0 },
                        { label: '内场中区', col: 1, row: 1 },
                        { label: '后排全景', col: 1, row: 2 },
                      ]
                    : [
                        { label: '看台左', col: 0, row: 0 },
                        { label: '看台中', col: 1, row: 0 },
                        { label: '看台右', col: 2, row: 0 },
                      ]
                  ).map((pos) => (
                    <button
                      key={pos.label}
                      className="hud-chip-btn"
                      style={{ padding: '4px 8px', fontSize: 11 }}
                      onClick={() => onQuickTeleport(pos.col, pos.row)}
                    >
                      {pos.label}
                    </button>
                  ))}
                </div>

                {/* 场景事件互动条：サークル / リフト↔ダイブ↔サーフ无缝连携 / 多骑马战 / 日式ハーコーピット！ */}
                {(activeFloorEvent === 'circle_cw' || activeFloorEvent === 'circle_ccw') && (
                  <div className="hud-btn-strip desktop-only-strip" style={{ marginTop: 4 }}>
                    <span className="hud-chip-btn active">
                      🌀 {activeFloorEvent === 'circle_cw' ? 'サークル ↻' : 'サークル ↺'}
                    </span>
                    <button
                      className="hud-chip-btn"
                      style={{ borderColor: '#f43f5e', color: '#fda4af' }}
                      onClick={() => onAction({ id: 'hardcore_pit', label: 'ハーコーピット', points: 320 })}
                    >
                      ⚡ 进圈ハーコー打拳!
                    </button>
                    <button className="hud-chip-btn" onClick={onReverseCircle}>
                      逆回転 ⇄
                    </button>
                    <button className="hud-chip-btn" onClick={onEndFloorEvent}>
                      終了
                    </button>
                  </div>
                )}

                {(activeFloorEvent === 'lift' || activeFloorEvent === 'cavalry') && (
                  <div className="hud-btn-strip desktop-only-strip" style={{ marginTop: 4 }}>
                    <span className="hud-chip-btn active">
                      {activeFloorEvent === 'cavalry' ? '⚔ 空中騎馬戦 混戦中！' : '🙌 リフト固定中（无缝连携可）'}
                    </span>
                    <button
                      className="hud-chip-btn"
                      style={{ borderColor: '#38bdf8', color: '#bae6fd' }}
                      onClick={() => onAction({ id: 'dive', label: 'ダイブ / Dive', points: 350 })}
                    >
                      ↗ そのままダイブ
                    </button>
                    <button
                      className="hud-chip-btn"
                      style={{ borderColor: '#f472b6', color: '#fbcfe8' }}
                      onClick={() => onAction({ id: 'surf', label: 'サーフ / Surf', points: 320 })}
                    >
                      ≈ そのままサーフ
                    </button>
                    <button className="hud-chip-btn" onClick={onEndFloorEvent}>
                      降りる
                    </button>
                  </div>
                )}

                {activeFloorEvent === 'surf' && (
                  <div className="hud-btn-strip desktop-only-strip" style={{ marginTop: 4 }}>
                    <span className="hud-chip-btn active">🌊 横躺滚海冲浪中（无缝连携可）</span>
                    <button
                      className="hud-chip-btn"
                      style={{ borderColor: '#facc15', color: '#fef08a' }}
                      onClick={() => onAction({ id: 'lift', label: 'リフト / Lift', points: 300 })}
                    >
                      🙌 そのままリフト
                    </button>
                    <button
                      className="hud-chip-btn"
                      style={{ borderColor: '#38bdf8', color: '#bae6fd' }}
                      onClick={() => onAction({ id: 'dive', label: 'ダイブ / Dive', points: 350 })}
                    >
                      ↗ 二段ダイブ
                    </button>
                    <button className="hud-chip-btn" onClick={onEndFloorEvent}>
                      降りる
                    </button>
                  </div>
                )}

                {activeFloorEvent === 'mosh' && (
                  <div className="hud-btn-strip desktop-only-strip" style={{ marginTop: 4 }}>
                    <span className="hud-chip-btn active">⚔ モッシュ・空中 6 騎大乱闘！</span>
                    <button className="hud-chip-btn" style={{ borderColor: '#facc15', color: '#fef08a' }} onClick={() => onCavalryRespond('ride')}>
                      ⚔ 騎馬に乗る (+450)
                    </button>
                    <button
                      className="hud-chip-btn"
                      style={{ borderColor: '#f43f5e', color: '#fda4af' }}
                      onClick={() => onAction({ id: 'hardcore_pit', label: 'ハーコーピット', points: 320 })}
                    >
                      ⚡ ハーコーピット
                    </button>
                    <button className="hud-chip-btn" onClick={onEndFloorEvent}>
                      終了
                    </button>
                  </div>
                )}

                {isHardcorePit && (
                  <div
                    style={{
                      marginTop: 5,
                      padding: '8px 10px',
                      borderRadius: 10,
                      background: 'rgba(24, 8, 22, 0.92)',
                      border: '1.5px solid rgba(244, 63, 94, 0.85)',
                      boxShadow: '0 8px 26px rgba(244, 63, 94, 0.28)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                      maxWidth: 460,
                      pointerEvents: 'auto',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 11.5, fontWeight: 900, color: '#fda4af' }}>
                        ⚡ 日式ハーコーピット开放中（按 1~6 或点下方出拳踢腿 · 厄介持续乱入！）
                      </span>
                      <button className="hud-chip-btn" style={{ padding: '2px 8px', fontSize: 10.5 }} onClick={onEndFloorEvent}>
                        ピット終了
                      </button>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                      {HARDCORE_MOVES.map((mv) => (
                        <button
                          key={mv.id}
                          className="hud-chip-btn"
                          style={{
                            padding: '5px 9px',
                            fontSize: 11.5,
                            borderColor: mv.color,
                            background: 'rgba(15, 10, 26, 0.94)',
                            pointerEvents: 'auto',
                          }}
                          onClick={() => onAction(mv)}
                        >
                          {mv.icon} {mv.label} <span style={{ color: '#cbd5e1', fontSize: 9.5 }}>{mv.sub}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* 饭撒爆发横幅 + 限时 QTE 反应按钮 */}
              {activeResBanner && !securityBanner && (
                <div className="res-banner">
                  <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 2, opacity: 0.92 }}>
                    ★ OSHI FAN-SERVICE · 爆饭撒时刻 ★
                  </div>
                  <div style={{ fontSize: 20, fontWeight: 900, marginTop: 4 }}>
                    {activeResBanner.memberName} {activeResBanner.type.emoji} {activeResBanner.type.title}
                  </div>
                  <div style={{ fontSize: 12, color: '#fef08a', marginTop: 4 }}>
                    {activeResBanner.type.crowdNote}
                  </div>
                  {!activeResBanner.qteDone ? (
                    <div className="pill-row" style={{ justifyContent: 'center', marginTop: 10 }}>
                      <button className="btn btn-sm" style={{ background: '#fff', color: '#be185d' }} onClick={() => onQteRespond('wave')}>
                        👋 挥手/飞吻回应 (+500)
                      </button>
                      <button className="btn btn-sm" style={{ background: '#fef08a', color: '#713f12' }} onClick={() => onQteRespond('masai')}>
                        ⚡ 饭撒玛赛狂跳 (+650)
                      </button>
                    </div>
                  ) : (
                    <div style={{ marginTop: 8, fontSize: 12.5, fontWeight: 800, color: '#fde047' }}>
                      ✓ 饭撒回应成功！周围厄介全部转头看你沸腾！
                    </div>
                  )}
                </div>
              )}

              {/* 黑衣大檐帽 SECURITY 规制警告 / 抓捕 / 架出场红蓝警示横幅！ */}
              {securityQte?.active ? (
                (() => {
                  const isRailClimb = securityQte.kind === 'rail_climb';
                  return (
                    <div className={`security-qte-card ${isRailClimb ? 'is-rail-climb' : ''}`}>
                      <div className="security-qte-title">
                        {isRailClimb
                          ? '🧗 FRONT RAIL CLIMB · 冲浪爬上舞台！'
                          : '🚨 SECURITY GRAB · 挣脱冲上舞台！'}
                      </div>
                      <div className="security-qte-sub">
                        {isRailClimb
                          ? '连按成功 → 翻栏登台自由走动并向观众跳水冲浪｜失败 → 平稳落回前排'
                          : '挣脱成功 → 冲上舞台自由走动跳水并反向冲浪｜失败 → 沿走道押送退场'}
                      </div>
                      <div className="security-qte-bars">
                        <div className="security-qte-bar-row">
                          <span className="security-qte-bar-label">{isRailClimb ? '爬台进度' : '挣脱进度'}</span>
                          <span className="security-qte-bar-pct">{Math.round((securityQte.progress || 0) * 100)}%</span>
                        </div>
                        <div className="security-qte-track">
                          <div
                            className="security-qte-fill-resist"
                            style={{ width: `${Math.min(100, Math.max(0, (securityQte.progress || 0) * 100))}%` }}
                          />
                        </div>
                        <div className="security-qte-bar-row">
                          <span className="security-qte-bar-label">剩余时间</span>
                          <span className="security-qte-bar-pct">{(securityQte.remaining ?? 0).toFixed(1)}s</span>
                        </div>
                        <div className="security-qte-track">
                          <div
                            className="security-qte-fill-timer"
                            style={{
                              width: `${Math.min(
                                100,
                                Math.max(0, ((securityQte.remaining ?? 0) / (securityQte.duration || 2.2)) * 100)
                              )}%`,
                            }}
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        className="security-qte-btn"
                        onPointerDown={(e) => {
                          e.preventDefault();
                          onSecurityResist?.();
                        }}
                      >
                        {isRailClimb ? '🧗 连按爬上舞台 CLIMB! (R / Space)' : '⚡ 连按挣脱 RESIST! (R / Space)'}
                      </button>
                    </div>
                  );
                })()
              ) : stageDivePhase ? (
                <div className="stage-dive-banner">
                  {stageDivePhase === 'stage_climb' && (
                    <div className="stage-dive-text">🔥 挣脱安保成功！正在翻栏冲上舞台...</div>
                  )}
                  {stageDivePhase === 'stage_edge' && (
                    <>
                      <div className="stage-dive-title">🎤 舞台自由走动中！WASD / 摇杆挑点位，随时跳水！</div>
                      <div className="stage-dive-actions">
                        <button
                          type="button"
                          className="stage-dive-btn"
                          onClick={() => onTriggerStageDive?.()}
                        >
                          🦅 纵身舞台跳水 STAGE DIVE! (Space)
                        </button>
                        <button
                          type="button"
                          className="stage-exit-btn"
                          onClick={() => onExitStage?.()}
                        >
                          ⬇ 下台回内场
                        </button>
                      </div>
                    </>
                  )}
                  {stageDivePhase === 'stage_dive' && (
                    <div className="stage-dive-text">🦅 STAGE DIVE！！纵身飞跃扑入观众席手海！！</div>
                  )}
                  {stageDivePhase === 'crowd_surf_back' && (
                    <div className="stage-dive-text">🌊 反向人群冲浪冲回观众席中！！（左右键可微调航向）</div>
                  )}
                </div>
              ) : securityBanner && (
                <div className="security-alert-banner">
                  <div style={{ fontSize: 11, fontWeight: 900, letterSpacing: 2, color: securityBanner.phase === 'warn' ? '#fde047' : '#fca5a5' }}>
                    {securityBanner.phase === 'warn'
                      ? '⚠ SECURITY WARNING 1/2 · 规制场初犯警告 ⚠'
                      : '🚨 SECURITY ENFORCEMENT · 规制场安保出动 🚨'}
                  </div>
                  <div style={{ fontSize: 18, fontWeight: 900, marginTop: 4, color: '#ffffff' }}>
                    {securityBanner.phase === 'warn'
                      ? `警告 1/2：检测到违规「${securityBanner.reason}」，再犯一次将被黑衣安保强制架出场！`
                      : securityBanner.phase === 'chase'
                      ? `⚠ 违规行为：${securityBanner.reason}！黑衣安保正在全速抓捕！`
                      : securityBanner.phase === 'grab'
                      ? `🛡 挣脱失败！两名黑衣安保正沿走道将你架离出场...`
                      : `🚫 规制出场！（扣 600 分 · 已由黑衣安保架回后区罚站）`}
                  </div>
                </div>
              )}

              {/* 周围人群实时 Call 声 / 沸腾氛围弹幕 */}
              {crowdShouts && crowdShouts.length > 0 && (
                <div className="crowd-shouts-layer">
                  {crowdShouts.map((s) => (
                    <div key={s.id} className="crowd-shout-chip">
                      <span>🔊</span>
                      <span>{s.text}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* 左下角：区域与握栏状态 + 开肘突围按钮 + 360° 虚拟摇杆 */}
              <div className="hud-bottom-left">
                <div className="hud-bottom-left-tools" style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <div
                    className="hud-chip-btn hud-zone-pill"
                    style={{
                      background: hudState.gaze?.grippingRail
                        ? 'rgba(236, 72, 153, 0.36)'
                        : isAtFrontRail
                        ? 'rgba(168, 85, 247, 0.32)'
                        : 'rgba(15, 23, 42, 0.72)',
                      borderColor: isAtFrontRail ? '#f472b6' : 'rgba(255,255,255,0.2)',
                      color: isAtFrontRail ? '#fbcfe8' : '#cbd5e1',
                      pointerEvents: 'none',
                    }}
                  >
                    {hudState.gaze?.grippingRail
                      ? '★ 最前栏杆'
                      : isAtFrontRail
                      ? '✦ 前排区'
                      : area.isFloor
                      ? '内场站席'
                      : area.label}
                  </div>
                  {area.isFloor && (
                    <button
                      className={`hud-chip-btn elbow-btn ${mUi.crowdBlocked ? 'blocked-pulse' : ''}`}
                      onClick={() => onAction({ id: 'elbow_push', label: '开肘推开 / 肘押し', points: 160 })}
                      title="双肘横推冲开挡路观众（快捷键 B）"
                    >
                      💪 {mUi.crowdBlocked ? '挡路!开肘' : '开肘'}
                    </button>
                  )}
                </div>

                <div
                  ref={stickRef}
                  className="joystick-pad"
                  onPointerDown={(e) => {
                    draggingStick.current = true;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    updateStick(e.clientX, e.clientY);
                  }}
                  onPointerMove={(e) => {
                    if (draggingStick.current) updateStick(e.clientX, e.clientY);
                  }}
                  onPointerUp={resetStick}
                  onPointerCancel={resetStick}
                >
                  <div
                    className="joystick-knob"
                    style={{
                      transform: `translate(calc(-50% + ${knobPos.x}px), calc(-50% + ${knobPos.y}px))`,
                    }}
                  />
                </div>
                <div className="joystick-hint" style={{ fontSize: 10.5, color: 'rgba(226,232,240,0.72)' }}>
                  摇杆 / WASD 走位 · 拖拽环顾 · B 开肘 · H 拳付
                </div>
              </div>

              {/* 右下角：极简核心盘（JUMP / MOSH / HARDCORE / SURF / DIVE）+ 动态连携/杆位情景条 + 完整动作抽屉 */}
              <div className="hud-bottom-right">
                {drawerOpen && (
                  <div className="motion-drawer scroll-thin" onPointerDown={(e) => e.stopPropagation()}>
                    {/* 顶部标题栏 */}
                    <div className="motion-drawer-head">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span className="motion-drawer-title">✦ 动作指令盘</span>
                        <span className="motion-drawer-badge">25 招式</span>
                      </div>
                      <button className="motion-drawer-close" onClick={() => setDrawerOpen(false)} title="收起动作面板">
                        <X size={13} /> 收起
                      </button>
                    </div>

                    {/* 分类胶囊标签页：零杂乱、一秒直达！ */}
                    <div className="motion-drawer-tabs">
                      {MOTION_CATEGORIES.map((cat) => (
                        <button
                          key={cat.id}
                          className={`motion-tab-btn ${drawerTab === cat.id ? 'active' : ''}`}
                          style={drawerTab === cat.id ? { borderColor: cat.accent, color: '#fff', background: `${cat.accent}28` } : undefined}
                          onClick={() => setDrawerTab(cat.id)}
                        >
                          {cat.tabLabel}
                        </button>
                      ))}
                      <button
                        className={`motion-tab-btn ${drawerTab === 'prefs' ? 'active' : ''}`}
                        style={drawerTab === 'prefs' ? { borderColor: '#c084fc', color: '#fff', background: 'rgba(192,132,252,0.22)' } : undefined}
                        onClick={() => setDrawerTab('prefs')}
                      >
                        ⚙ 微调
                      </button>
                    </div>

                    {/* 当前选中的动作分类卡片网格（严格 minmax(0,1fr) 等宽整齐排版，绝不遮挡文字！） */}
                    {drawerTab !== 'prefs' ? (
                      (() => {
                        const activeCat = MOTION_CATEGORIES.find((c) => c.id === drawerTab) || MOTION_CATEGORIES[0];
                        return (
                          <div className="motion-drawer-body scroll-thin">
                            <div className="motion-cat-subtitle" style={{ color: activeCat.accent }}>
                              {activeCat.title}
                            </div>
                            <div className="motion-card-grid">
                              {activeCat.items.map((item) => {
                                const lockedFloor = item.requiresFloor && !area.isFloor;
                                const isBannedRegulated = item.requiresUnrestricted && !config.unrestricted;
                                const locked = lockedFloor;
                                const isSustainedActive = item.sustain && sustainedMotion === item.id;
                                return (
                                  <button
                                    key={item.id}
                                    className={`motion-card ${isSustainedActive ? 'is-active' : ''} ${isBannedRegulated ? 'is-regulated-warn' : ''}`}
                                    disabled={locked}
                                    style={{ '--card-accent': activeCat.accent }}
                                    onClick={() => {
                                      onAction(item);
                                      if (!item.sustain) setDrawerOpen(false);
                                    }}
                                    title={
                                      lockedFloor
                                        ? '看台坐席禁止内场地面动作'
                                        : isBannedRegulated
                                        ? `${item.label}（规制场违规！触发将被黑衣安保架出场）`
                                        : item.sustain
                                        ? `${item.label}：${item.sub}（点击保持，再点取消）`
                                        : `${item.label}：${item.sub}`
                                    }
                                  >
                                    <div className="motion-card-top">
                                      <span className="motion-card-name">{item.label}</span>
                                      {locked ? (
                                        <span className="motion-card-tag tag-lock"><Lock size={10} /></span>
                                      ) : isSustainedActive ? (
                                        <span className="motion-card-tag tag-hold">保持中</span>
                                      ) : isBannedRegulated ? (
                                        <span className="motion-card-tag tag-warn">🛡违规</span>
                                      ) : (
                                        <span className="motion-card-tag tag-pts">+{item.points}</span>
                                      )}
                                    </div>
                                    <div className="motion-card-sub">
                                      {isBannedRegulated ? '⚠ 规制场违规 · 安保抓捕' : item.sub}
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()
                    ) : (
                      /* 现场生态与操作微调独立分页 */
                      <div className="motion-drawer-body scroll-thin" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <div className="motion-cat-subtitle" style={{ color: '#38bdf8' }}>
                          人群自主生态与曲目控制
                        </div>
                        <div className="pill-row">
                          <button
                            className={`btn btn-sm ${crowdPrefs.autoNpcEnabled ? 'btn-active' : ''}`}
                            onClick={() => onUpdateCrowdPrefs({ autoNpcEnabled: !crowdPrefs.autoNpcEnabled })}
                          >
                            周围自主行动 {crowdPrefs.autoNpcEnabled ? 'ON' : 'OFF'}
                          </button>
                          <button
                            className={`btn btn-sm ${crowdPrefs.autoLiftEnabled ? 'btn-active' : ''}`}
                            onClick={() => onUpdateCrowdPrefs({ autoLiftEnabled: !crowdPrefs.autoLiftEnabled })}
                          >
                            自主托举 {crowdPrefs.autoLiftEnabled ? 'ON' : 'OFF'}
                          </button>
                          <button
                            className="btn btn-sm"
                            onClick={() => {
                              setDrawerOpen(false);
                              onSkipSong();
                            }}
                            disabled={songIndex >= totalSongs - 1}
                          >
                            下一首
                          </button>
                          <button className="btn btn-sm" onClick={() => setCompactControls((v) => !v)}>
                            按键：{compactControls ? '精简' : '全显'}
                          </button>
                        </div>

                        <div className="motion-cat-subtitle" style={{ color: '#c084fc', marginTop: 2 }}>
                          视角・手感・观众密度微调
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 11.5, color: '#cbd5e1' }}>
                          <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{ width: 68 }}>主观身高</span>
                            <input
                              type="range"
                              min="-0.3"
                              max="0.4"
                              step="0.05"
                              value={controlPrefs.heightOffset}
                              onChange={(e) => onUpdateControlPrefs({ heightOffset: Number(e.target.value) })}
                              style={{ flex: 1, accentColor: '#ec4899' }}
                            />
                            <span style={{ width: 42, textAlign: 'right' }}>{controlPrefs.heightOffset.toFixed(2)}m</span>
                          </label>
                          <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{ width: 68 }}>转头灵敏</span>
                            <input
                              type="range"
                              min="0.5"
                              max="2.0"
                              step="0.1"
                              value={controlPrefs.sensitivity}
                              onChange={(e) => onUpdateControlPrefs({ sensitivity: Number(e.target.value) })}
                              style={{ flex: 1, accentColor: '#ec4899' }}
                            />
                            <span style={{ width: 42, textAlign: 'right' }}>{controlPrefs.sensitivity.toFixed(1)}x</span>
                          </label>
                          <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{ width: 68 }}>镜头晃动</span>
                            <input
                              type="range"
                              min="0"
                              max="1.8"
                              step="0.1"
                              value={controlPrefs.shake}
                              onChange={(e) => onUpdateControlPrefs({ shake: Number(e.target.value) })}
                              style={{ flex: 1, accentColor: '#ec4899' }}
                            />
                            <span style={{ width: 42, textAlign: 'right' }}>{controlPrefs.shake.toFixed(1)}x</span>
                          </label>
                          <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{ width: 68 }}>观众密度</span>
                            <input
                              type="range"
                              min="0.3"
                              max="1.0"
                              step="0.05"
                              value={crowdPrefs.density}
                              onChange={(e) => onUpdateCrowdPrefs({ density: Number(e.target.value) })}
                              style={{ flex: 1, accentColor: '#38bdf8' }}
                            />
                            <span style={{ width: 42, textAlign: 'right' }}>{Math.round(crowdPrefs.density * 100)}%</span>
                          </label>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8, marginTop: 2 }}>
                            <label>
                              快捷键 1
                              <select
                                value={controlPrefs.shortcut1}
                                onChange={(e) => onUpdateControlPrefs({ shortcut1: e.target.value })}
                                style={{ width: '100%', marginTop: 3, background: '#111326', color: '#fff', border: '1px solid #334155', borderRadius: 6, padding: 5 }}
                              >
                                {SHORTCUT_OPTIONS.map((o) => (
                                  <option key={o.id} value={o.id}>{o.label}</option>
                                ))}
                              </select>
                            </label>
                            <label>
                              快捷键 2
                              <select
                                value={controlPrefs.shortcut2}
                                onChange={(e) => onUpdateControlPrefs({ shortcut2: e.target.value })}
                                style={{ width: '100%', marginTop: 3, background: '#111326', color: '#fff', border: '1px solid #334155', borderRadius: 6, padding: 5 }}
                              >
                                {SHORTCUT_OPTIONS.map((o) => (
                                  <option key={o.id} value={o.id}>{o.label}</option>
                                ))}
                              </select>
                            </label>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 当前保持中的 01 王道应援 / 落ちサビ 快捷取消徽章 */}
                {sustainedItem && (
                  <div className="context-combo-bar sustain-bar">
                    <span style={{ fontSize: 10.5, fontWeight: 900, color: '#86efac' }}>
                      ✦ 保持中：{sustainedItem.label}
                    </span>
                    <button className="masai-chip hold" style={{ padding: '3px 8px' }} onClick={onCancelSustainedMotion}>
                      × 取消
                    </button>
                  </div>
                )}

                {/* 动态情景连携条（开圈专属自由整活控制台 / 莫什 / 压缩 / 空中连携 / 杆位专属！） */}
                {activeFloorEvent === 'mass_masai' ? (
                  <div className="context-combo-bar combo-chain-bar">
                    <span style={{ fontSize: 10, fontWeight: 900, color: '#fde047', whiteSpace: 'nowrap' }}>
                      ⚡ 全体马赛中 · 随 BPM 错落高跳指出!
                    </span>
                    <button className="masai-chip hold" onClick={() => onAction({ id: 'mass_lift', label: '🙌 全体起飞', points: 350 })}>🙌 叠加全体起飞</button>
                    <button className="masai-chip on" onClick={() => onAction({ id: 'mass_surf', label: '🌊 全体冲浪', points: 350 })}>🌊 叠加全体冲浪</button>
                    <button className="masai-chip" onClick={onEndFloorEvent}>× 停止</button>
                  </div>
                ) : activeFloorEvent === 'mosh' ? (
                  <div className="context-combo-bar combo-chain-bar">
                    <button className="masai-chip hold" onClick={() => onAction({ id: 'wall_of_death', label: '🧱 开死墙 / WOD', points: 340 })}>🧱 开死墙</button>
                    <button className="masai-chip tate-on" onClick={() => onAction({ id: 'center_aiaiai', label: '🫶 名古屋式アイアイ', points: 340 })}>🫶 名古屋2小节</button>
                    <button className="masai-chip on" onClick={() => onCavalryRespond('ride')}>⚔ 騎馬に乗る</button>
                    <button className="masai-chip" onClick={() => onAction({ id: 'open_circle', label: '🌀 开圈清场', points: 240 })}>🌀 切大圈</button>
                    <button className="masai-chip" onClick={() => onAction({ id: 'hardcore_pit', label: 'ハーコーピット', points: 320 })}>⚡ ハーコー</button>
                  </div>
                ) : ['open_circle', 'circle_cw', 'circle_ccw', 'wall_of_death', 'center_aiaiai'].includes(activeFloorEvent) ? (
                  <div className="circle-activity-hub">
                    <div className="circle-hub-head">
                      <span className="circle-hub-status">
                        {activeFloorEvent === 'open_circle'
                          ? hudState.openCirclePhase === 'parting'
                            ? '🌀 ① 推开人群清场中...'
                            : hudState.openCirclePhase === 'forming'
                            ? '⭕ ② 同担落位成圈中...'
                            : `✨ 大圈成型 (${hudState.circleMemberCount || 8}人) · 自由整活`
                          : activeFloorEvent === 'circle_cw'
                          ? `↻ 顺时针跑圈中 (${hudState.circleMemberCount || 8}人)`
                          : activeFloorEvent === 'circle_ccw'
                          ? `↺ 逆时针跑圈中 (${hudState.circleMemberCount || 8}人)`
                          : activeFloorEvent === 'wall_of_death'
                          ? hudState.wodPhase === 'parting'
                            ? '🧱 死墙 ① 左右分海...'
                            : hudState.wodPhase === 'taunt'
                            ? '🔥 死墙 ② 对峙煽动!'
                            : hudState.wodPhase === 'charge'
                            ? '⚡ 死墙 ③ 全速冲锋!!'
                            : hudState.wodPhase === 'clash'
                            ? '💥 死墙 ④ 中心对撞!!'
                            : '⚡ 死墙余波狂跳!'
                          : (() => {
                              const b = hudState.nagoyaBeat || 1;
                              const barNum = b <= 8 ? 1 : 2;
                              const beatInBar = b <= 8 ? b : b - 8;
                              const pLabel =
                                hudState.nagoyaPhase === 'open_crouch'
                                  ? '示意蹲下'
                                  : hudState.nagoyaPhase === 'center_point_1'
                                  ? '中心指天'
                                  : hudState.nagoyaPhase === 'ring_rise_1'
                                  ? '外圈起身'
                                  : hudState.nagoyaPhase === 'encore_rush'
                                  ? '冲心アンコール!'
                                  : hudState.nagoyaPhase === 'push_and_center_2'
                                  ? '推开二次指天'
                                  : '外圈二次收官!';
                              return `🫶 名古屋 第${barNum}小节 ${beatInBar}/8拍 · ${pLabel}`;
                            })()}
                      </span>
                      <div className="circle-hub-controls">
                        <button
                          className="masai-chip on"
                          onClick={() => onAddCirclePeople?.(2)}
                          title="往圈里加 2 名同担并动态扩圈（快捷键 +）"
                        >
                          ＋人
                        </button>
                        <button className="masai-chip" onClick={() => onAddCirclePeople?.(-2)} title="减少圈内人数">
                          －
                        </button>
                        {activeFloorEvent !== 'open_circle' && (
                          <button
                            className="masai-chip"
                            onClick={() => onAction({ id: 'open_circle', label: '🌀 回到静圈', points: 80 })}
                            title="回到开圈待机态"
                          >
                            ⭕ 静圈
                          </button>
                        )}
                        <button className="masai-chip hold" onClick={onEndFloorEvent} title="解散圆圈并恢复原视角">
                          × 解散
                        </button>
                      </div>
                    </div>

                    {/* 第 1 行：跑圈（顺/逆）· 死墙 · 名古屋式(2小节) */}
                    <div className="circle-hub-row">
                      <button
                        className={`masai-chip ${activeFloorEvent === 'circle_cw' ? 'on' : ''}`}
                        onClick={() => onAction({ id: 'circle_cw', label: '↻ 顺时针跑圈', points: 280 })}
                      >
                        ↻ 顺跑圈
                      </button>
                      <button
                        className={`masai-chip ${activeFloorEvent === 'circle_ccw' ? 'on' : ''}`}
                        onClick={() => onAction({ id: 'circle_ccw', label: '↺ 逆时针跑圈', points: 280 })}
                      >
                        ↺ 逆跑圈
                      </button>
                      <button
                        className={`masai-chip ${activeFloorEvent === 'wall_of_death' ? 'hold' : ''}`}
                        onClick={() => onAction({ id: 'wall_of_death', label: '🧱 死墙 / WOD', points: 340 })}
                      >
                        🧱 死墙
                      </button>
                      <button
                        className={`masai-chip ${activeFloorEvent === 'center_aiaiai' ? 'tate-on' : ''}`}
                        style={{ flex: '1.38 1 0' }}
                        onClick={() => onAction({ id: 'center_aiaiai', label: '🫶 名古屋式アイアイ(2小节)', points: 340 })}
                      >
                        🫶 名古屋2小节
                      </button>
                    </div>

                    {/* 第 2 行：圈内全员 1:1 同步地下艺（雷蛇 / 龙矛 / 村正 / 禅蛇 / 全员 UO 转） */}
                    <div className="circle-hub-row">
                      <button className="masai-chip tate-on" onClick={() => onAction({ id: 'thundersnake', label: '⚡ 雷蛇', points: 255 })}>
                        ⚡ 雷蛇
                      </button>
                      <button className="masai-chip tate-on" onClick={() => onAction({ id: 'dragoon_spear', label: '🐉 龙矛', points: 265 })}>
                        🐉 龙矛
                      </button>
                      <button className="masai-chip tate-on" onClick={() => onAction({ id: 'muramasa', label: '⚔ 村正', points: 265 })}>
                        ⚔ 村正
                      </button>
                      <button className="masai-chip tate-on" onClick={() => onAction({ id: 'zensnake', label: '🐍 禅蛇', points: 270 })}>
                        🐍 禅蛇
                      </button>
                      <button
                        className={`masai-chip ${uoSpinActive ? 'hold' : ''}`}
                        onClick={() => onUoSpin?.(!uoSpinActive)}
                        title="点击开启/关闭全员大闪 UO 胸前滚转！"
                      >
                        🔥 {uoSpinActive ? '停UO转' : 'UO转'}
                      </button>
                    </div>
                  </div>
                ) : activeFloorEvent === 'compress' ? (
                  <div className="context-combo-bar combo-chain-bar">
                    <span style={{ fontSize: 10, fontWeight: 900, color: '#fdba74', whiteSpace: 'nowrap' }}>
                      {hudState.compressPhase === 'wave_back'
                        ? '🌊 ① 后排波浪前涌...'
                        : hudState.compressPhase === 'squeezing'
                        ? '🔥 ② 持续压紧升温!'
                        : '💥 ③ 冲击最前大爆发!!'}
                    </span>
                    <button className="masai-chip hold" onClick={() => onAction({ id: 'mass_lift', label: '🙌 全体リフト', points: 360 })}>🙌 趁势全体起飞</button>
                    <button className="masai-chip on" onClick={() => onAction({ id: 'mass_surf', label: '🌊 全体サーフ', points: 360 })}>🌊 全体冲浪</button>
                    <button className="masai-chip" onClick={onEndFloorEvent}>終了</button>
                  </div>
                ) : activeFloorEvent === 'surf' ? (
                  <div className="context-combo-bar combo-chain-bar">
                    <button className="masai-chip on" onClick={() => onAction({ id: 'lift', label: 'リフト / Lift', points: 300 })}>🙌 接リフト</button>
                    <button className="masai-chip tate-on" onClick={() => onAction({ id: 'dive', label: 'ダイブ / Dive', points: 350 })}>↗ 二段ダイブ</button>
                    <button className="masai-chip" onClick={onEndFloorEvent}>降りる</button>
                  </div>
                ) : isLiftLocked ? (
                  <div className="context-combo-bar combo-chain-bar">
                    {hudState.massLiftPhase && (
                      <span style={{ fontSize: 10, fontWeight: 900, color: '#fde047', whiteSpace: 'nowrap' }}>
                        {hudState.massLiftPhase === 'gather'
                          ? '🙌 ① 底座蹲身蓄力...'
                          : hudState.massLiftPhase === 'wave_launch'
                          ? '🚀 ② 波浪陆续升空!'
                          : hudState.massLiftPhase === 'climax'
                          ? '🔥 ③ 天际满员大爆发!!'
                          : '⬇ 平滑落地'}
                      </span>
                    )}
                    <button className="masai-chip tate-on" onClick={() => onAction({ id: 'dive', label: 'ダイブ / Dive', points: 350 })}>↗ そのままダイブ</button>
                    <button className="masai-chip hold" onClick={() => onAction({ id: 'surf', label: 'サーフ / Surf', points: 320 })}>≈ そのままサーフ</button>
                    <button className="masai-chip" onClick={onEndFloorEvent}>降りる</button>
                  </div>
                ) : mUi.masaiChain >= 2 || mUi.isAirborne ? (
                  /* マサイ连跳 / 腾空连携：起跳瞬间无缝衔接 腕上げ / 空中ダイブ / リフト / 雷蛇！ */
                  <div className="context-combo-bar combo-chain-bar">
                    <button className={`masai-chip ${mUi.armsUp ? 'on' : ''}`} onClick={() => onMasaiCommand('toggleArmsUp')}>
                      腕上げ Y
                    </button>
                    {area.isFloor && config.unrestricted && (
                      <>
                        <button className="masai-chip hold" onClick={() => onAction({ id: 'dive', label: 'ダイブ / Dive', points: 350 })}>
                          ↗ 空中ダイブ
                        </button>
                        <button className="masai-chip on" onClick={() => onAction({ id: 'lift', label: 'リフト / Lift', points: 300 })}>
                          🙌 顺势リフト
                        </button>
                      </>
                    )}
                    <button className="masai-chip tate-on" onClick={() => onAction({ id: 'thundersnake', label: 'サンダースネイク', points: 245 })}>
                      ✨ 雷蛇连携
                    </button>
                  </div>
                ) : isAtFrontRail ? (
                  /* ★ 杆位专属动作条：仅当你站在最前栏杆前才出现！离开杆位自动隐藏不占屏！ */
                  <div className="context-combo-bar rail-only-bar">
                    <button
                      className={`masai-chip ${mUi.shodoCharging || mUi.handstandActive ? 'hold' : ''}`}
                      disabled={isMasaiDisabled || !mUi.railGrip}
                      onPointerDown={(e) => {
                        e.currentTarget.setPointerCapture(e.pointerId);
                        onMasaiCommand('startShodoHold');
                      }}
                      onPointerUp={() => onMasaiCommand('releaseShodoHold')}
                      onPointerCancel={() => onMasaiCommand('releaseShodoHold')}
                      title="按住初動撑杆后踢腿（64~80%精准松手触发杆上倒立保持！>80%翻出栏杆）"
                    >
                      🤸 初動<span className="kb-key"> Shift</span>
                    </button>
                    <button
                      className={`masai-chip ${mUi.railRattle ? 'hold' : ''}`}
                      disabled={!mUi.railGrip || mUi.flippedOverFence}
                      onPointerDown={() => onMasaiCommand('setRailRattle', true)}
                      onPointerUp={() => onMasaiCommand('setRailRattle', false)}
                      onPointerLeave={() => onMasaiCommand('setRailRattle', false)}
                    >
                      柵ガタ<span className="kb-key"> K</span>
                    </button>
                    <button
                      className={`masai-chip ${mUi.railKick ? 'hold' : ''}`}
                      disabled={!mUi.railGrip || mUi.flippedOverFence}
                      onPointerDown={() => onMasaiCommand('setRailKick', true)}
                      onPointerUp={() => onMasaiCommand('setRailKick', false)}
                      onPointerLeave={() => onMasaiCommand('setRailKick', false)}
                    >
                      柵蹴り<span className="kb-key"> E</span>
                    </button>
                    <button
                      className={`masai-chip ${kobushiOn ? 'hold' : ''}`}
                      onClick={onToggleKobushi}
                      title="左手握栏 + 右手低频慢跳砸拳（点击保持，再点或按 H 取消）"
                    >
                      👊 拳振り<span className="kb-key"> H</span>
                    </button>
                    <button
                      className={`masai-chip ${mUi.railGrip ? 'on' : ''}`}
                      disabled={mUi.sulking || mUi.flippedOverFence}
                      onClick={() => onMasaiCommand('toggleRailGrip')}
                    >
                      {mUi.railGrip ? '柵持ち' : '柵離し'}<span className="kb-key"> X</span>
                    </button>
                  </div>
                ) : hudState.section?.ochisabi ? (
                  /* 落ちサビ降奏段自动浮现专属快捷连携 */
                  <div className="context-combo-bar combo-chain-bar">
                    <button className={`masai-chip ${kobushiOn ? 'hold' : ''}`} onClick={onToggleKobushi}>👊 拳振り H</button>
                    <button className={`masai-chip ${sustainedMotion === 'kecha' ? 'on' : ''}`} onClick={() => onAction({ id: 'kecha', label: 'ケチャ / Kecha', points: 150 })}>🙏 ケチャ</button>
                    <button className="masai-chip hold" onClick={() => onAction({ id: 'uo', label: '🔥 UO 折大闪', points: 240 })}>🔥 UO</button>
                    <button className={`masai-chip ${ochisabiOn ? 'on' : ''}`} onClick={onToggleOchisabi}>✦ 慢挥</button>
                  </div>
                ) : null}

                {/* 精简工具行：按住T大闪转圈 / 空手切棒 / 连续 / 小跳 / 切推 / 完整动作库 */}
                <div className="masai-chips-row">
                  <button
                    className={`masai-chip ${uoSpinActive ? 'uo-on' : ''}`}
                    style={{ borderColor: uoSpinActive ? '#ff8811' : 'rgba(255, 136, 17, 0.58)', color: uoSpinActive ? '#fff' : '#fdba74' }}
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture(e.pointerId);
                      onUoSpin?.(true);
                    }}
                    onPointerUp={() => onUoSpin?.(false)}
                    onPointerCancel={() => onUoSpin?.(false)}
                    title="按住持续开大闪 UO 并高速转圈（UO グルグル · 快捷键按住 T）"
                  >
                    🌀 UO转<span className="kb-key"> T</span>
                  </button>
                  <button
                    className={`masai-chip ${penlightOn ? 'on' : ''}`}
                    onClick={onToggleDualPenlight}
                    title="切换手持：✋ 空手 → 🔦 1本 → ✨ 2本 (快捷键 N)"
                  >
                    {!penlightOn ? '✋空手' : dualPenlight ? '✨2本' : '🔦1本'}<span className="kb-key"> N</span>
                  </button>
                  <button
                    className={`masai-chip ${mUi.continuousLock ? 'on' : ''}`}
                    disabled={isMasaiDisabled}
                    onClick={() => onMasaiCommand('toggleContinuousLock')}
                  >
                    連続<span className="kb-key"> Q</span>
                  </button>
                  <button
                    className={`masai-chip ${mUi.tateyure ? 'tate-on' : ''}`}
                    disabled={isMasaiDisabled}
                    onClick={() => onMasaiCommand('toggleTateyure')}
                    title="高频小跳マサイ（V 键 · 3.3次/秒 轻快连跳）"
                  >
                    小跳<span className="kb-key"> V</span>
                  </button>
                  <button
                    className="masai-chip"
                    onClick={onCycleOshi}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 3, borderColor: oshiMember.color }}
                  >
                    <span
                      style={{
                        width: 6,
                        height: 6,
                        borderRadius: '50%',
                        background: oshiMember.color,
                        boxShadow: `0 0 6px ${oshiMember.color}`,
                      }}
                    />
                    推し<span className="kb-key"> O</span>
                  </button>
                  <button
                    className={`masai-chip ${drawerOpen ? 'on' : ''}`}
                    onClick={() => setDrawerOpen((v) => !v)}
                  >
                    {drawerOpen ? '▾ 动作' : '▴ 动作'}<span className="kb-key">(25)</span>
                  </button>
                </div>

                {/* 核心 5 大内场常用玩法排：🌀开圈 / ⚔モッシュ / ⚡ハーコー / ≈サーフ / ↗ダイブ */}
                <div className="floor-special-row" style={{ gridTemplateColumns: 'repeat(5, minmax(56px, 1fr))' }}>
                  <button
                    className={`action-btn ${['open_circle', 'circle_cw', 'circle_ccw', 'wall_of_death', 'center_aiaiai'].includes(activeFloorEvent) ? 'main-jump' : ''}`}
                    style={{ padding: '7px 2px', fontSize: 11, borderColor: !config.unrestricted ? 'rgba(239, 68, 68, 0.65)' : 'rgba(34, 211, 238, 0.65)' }}
                    disabled={!area.isFloor}
                    title={config.unrestricted ? '推开人群清出大圆圈并自动切换「观圈视角」：圈内自由选 地下艺 / 顺逆跑圈 / 死墙 / 名古屋2小节！' : '⚠ 规制场开圈将被黑衣安保架出场！'}
                    onClick={() => onAction({ id: 'open_circle', label: '🌀 开圈清场', points: 240 })}
                  >
                    <span>🌀 开圈</span>
                    <span style={{ fontSize: 8.5, color: !config.unrestricted ? '#fca5a5' : '#67e8f9' }}>
                      {!config.unrestricted ? '⚠规制违规' : '清场整活'}
                    </span>
                  </button>
                  <button
                    className={`action-btn ${isMoshLocked ? 'main-call' : ''}`}
                    style={{ padding: '7px 2px', fontSize: 11, borderColor: !config.unrestricted ? 'rgba(239, 68, 68, 0.65)' : undefined }}
                    disabled={!area.isFloor}
                    title={config.unrestricted ? '全场 Wall of Death 对撞 + 6 组空中騎馬戦' : '⚠ 规制场违规动作！触发将被黑衣安保架出场！'}
                    onClick={() => onAction({ id: 'mosh', label: 'モッシュ / Mosh', points: 260 })}
                  >
                    <span>⚔ モッシュ</span>
                    <span style={{ fontSize: 8.5, color: !config.unrestricted ? '#fca5a5' : '#94a3b8' }}>
                      {!config.unrestricted ? '⚠规制违规' : '对撞/骑马'}
                    </span>
                  </button>
                  <button
                    className={`action-btn ${isHardcorePit ? 'main-call' : ''}`}
                    style={{ padding: '7px 2px', fontSize: 11, borderColor: 'rgba(244, 63, 94, 0.65)' }}
                    disabled={!area.isFloor}
                    title={config.unrestricted ? '开启日式ハーコーピット：解锁 1~6 六套拳脚大招！' : '⚠ 规制场打拳将被黑衣安保抓捕架出场！'}
                    onClick={() => onAction({ id: 'hardcore_pit', label: 'ハーコー / Pit', points: 320 })}
                  >
                    <span>⚡ ハーコー</span>
                    <span style={{ fontSize: 8.5, color: '#fda4af' }}>{!config.unrestricted ? '⚠安保抓捕' : 'Mosh Pit'}</span>
                  </button>
                  <button
                    className={`action-btn ${activeFloorEvent === 'surf' ? 'main-call' : ''}`}
                    style={{ padding: '7px 2px', fontSize: 11, borderColor: !config.unrestricted ? 'rgba(239, 68, 68, 0.65)' : undefined }}
                    disabled={!area.isFloor}
                    title={config.unrestricted ? '相对舞台横躺滚海冲浪（可无缝衔接 リフト / 二段ダイブ！）' : '⚠ 规制场冲浪将被黑衣安保架出场！'}
                    onClick={() => onAction({ id: 'surf', label: 'サーフ / Surf', points: 320 })}
                  >
                    <span>≈ サーフ</span>
                    <span style={{ fontSize: 8.5, color: !config.unrestricted ? '#fca5a5' : '#94a3b8' }}>
                      {!config.unrestricted ? '⚠规制违规' : '横躺冲浪'}
                    </span>
                  </button>
                  <button
                    className="action-btn"
                    style={{ padding: '7px 2px', fontSize: 11, borderColor: !config.unrestricted ? 'rgba(239, 68, 68, 0.65)' : undefined }}
                    disabled={!area.isFloor}
                    title={config.unrestricted ? '飞跃扑入人群无缝转横躺冲浪！' : '⚠ 规制场跳水将被黑衣安保架出场！'}
                    onClick={() => onAction({ id: 'dive', label: 'ダイブ / Dive', points: 350 })}
                  >
                    <span>↗ ダイブ</span>
                    <span style={{ fontSize: 8.5, color: !config.unrestricted ? '#fca5a5' : '#94a3b8' }}>
                      {!config.unrestricted ? '⚠规制违规' : '飞跃跳水'}
                    </span>
                  </button>
                </div>

                {/* 核心三联主操作盘 [ 左手 点指/↑举 ] [ JUMP Space ] [ 右手 点指/↑举 ] */}
                <div className="masai-big-dock">
                  <button
                    className={`masai-hand-pad ${mUi.leftHandHold || mUi.leftArmRaised ? 'active' : ''}`}
                    disabled={mUi.flippedOverFence || mUi.sulking}
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture(e.pointerId);
                      leftSwipeRef.current = { startY: e.clientY, downMs: performance.now(), swipedUp: false };
                      onMasaiCommand('setLeftHand', true);
                    }}
                    onPointerMove={(e) => {
                      if (!leftSwipeRef.current.downMs || leftSwipeRef.current.swipedUp) return;
                      if (e.clientY - leftSwipeRef.current.startY < -18) {
                        leftSwipeRef.current.swipedUp = true;
                        onMasaiCommand('setLeftHand', false);
                        onMasaiCommand('triggerLeftRaise');
                      }
                    }}
                    onPointerUp={() => {
                      const info = leftSwipeRef.current;
                      onMasaiCommand('setLeftHand', false);
                      if (info.downMs && !info.swipedUp && performance.now() - info.downMs < 240) {
                        onMasaiCommand('tapLeftHand');
                      }
                      leftSwipeRef.current = { startY: 0, downMs: 0, swipedUp: false };
                    }}
                    onPointerCancel={() => {
                      onMasaiCommand('setLeftHand', false);
                      leftSwipeRef.current = { startY: 0, downMs: 0, swipedUp: false };
                    }}
                    title="轻点/按住＝干脆指差し(F) · 往上轻滑＝立刻单次高举振り上げ（不锁定，随时可连指出！）"
                  >
                    <span>左手</span>
                    <span style={{ fontSize: 9.5, color: '#cbd5e1', marginTop: 2 }}>
                      {mUi.leftArmRaised ? '↑ 振り上げ!' : `${mUi.handMode === 'point' ? '点指' : '手振り'}/↑举`}
                      <span className="kb-key"> F/R</span>
                    </span>
                  </button>

                  <button
                    className={`masai-jump-pad ${mUi.isAirborne ? 'on' : ''} ${mUi.continuousLock ? 'lock' : ''} ${mUi.tateyure ? 'tate' : ''}`}
                    disabled={isMasaiDisabled}
                    onPointerDown={handleJumpPointerDown}
                    onPointerMove={handleJumpPointerMove}
                    onPointerUp={handleJumpPointerUp}
                    onPointerCancel={handleJumpPointerUp}
                    title="短按小跳 / 长按大跳 / 空中先行入力 / 上滑初動(Shift) / 下滑連続大跳(Q) / 右滑高频小跳(V)"
                  >
                    <span>{mUi.tateyure ? '小跳マサイ ON' : mUi.continuousLock ? '連続マサイ' : isAtFrontRail ? 'JUMP / 柵' : 'JUMP'}</span>
                    <span style={{ fontSize: 9.5, opacity: 0.9, marginTop: 2 }}>
                      {mUi.preBuffered ? '先行入力 QUEUED' : mUi.tateyure ? '高频连跳 · Space大跳' : 'Space · 上初動/下連/右小跳'}
                    </span>
                    <div className="masai-jg-track">
                      <div
                        className={`masai-jg-fill ${mUi.preBuffered ? 'pre' : ''}`}
                        style={{ width: `${Math.round(mUi.charge * 100)}%` }}
                      />
                    </div>
                  </button>

                  <button
                    className={`masai-hand-pad ${mUi.rightHandHold || mUi.rightArmRaised ? 'active' : ''}`}
                    disabled={mUi.flippedOverFence || mUi.sulking}
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture(e.pointerId);
                      rightSwipeRef.current = { startY: e.clientY, downMs: performance.now(), swipedUp: false };
                      onMasaiCommand('setRightHand', true);
                    }}
                    onPointerMove={(e) => {
                      if (!rightSwipeRef.current.downMs || rightSwipeRef.current.swipedUp) return;
                      if (e.clientY - rightSwipeRef.current.startY < -18) {
                        rightSwipeRef.current.swipedUp = true;
                        onMasaiCommand('setRightHand', false);
                        onMasaiCommand('triggerRightRaise');
                      }
                    }}
                    onPointerUp={() => {
                      const info = rightSwipeRef.current;
                      onMasaiCommand('setRightHand', false);
                      if (info.downMs && !info.swipedUp && performance.now() - info.downMs < 240) {
                        onMasaiCommand('tapRightHand');
                      }
                      rightSwipeRef.current = { startY: 0, downMs: 0, swipedUp: false };
                    }}
                    onPointerCancel={() => {
                      onMasaiCommand('setRightHand', false);
                      rightSwipeRef.current = { startY: 0, downMs: 0, swipedUp: false };
                    }}
                    title="轻点/按住＝干脆指差し(J) · 往上轻滑＝立刻单次高举振り上げ（不锁定，随时可连指出！）"
                  >
                    <span>右手</span>
                    <span style={{ fontSize: 9.5, color: '#cbd5e1', marginTop: 2 }}>
                      {mUi.rightArmRaised ? '↑ 振り上げ!' : `${mUi.handMode === 'point' ? '点指' : '手振り'}/↑举`}
                      <span className="kb-key"> J/U</span>
                    </span>
                  </button>
                </div>
              </div>
            </>
          )}

          {/* ==================== 场内右侧设置抽屉 ==================== */}
          {settingsOpen && (
            <div className="settings-drawer scroll-thin">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <strong style={{ fontSize: 16 }}>现场实时控制菜单</strong>
                <button className="btn btn-sm" onClick={() => setSettingsOpen(false)}>
                  <X size={15} />
                </button>
              </div>

              {/* 荧光棒开关与 16 色切换 */}
              <div className="section-card" style={{ padding: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <span style={{ fontSize: 13, fontWeight: 800 }}>应援棒（荧光棒）颜色</span>
                  <button className={`btn btn-sm ${penlightOn ? 'btn-active' : ''}`} onClick={onTogglePenlight}>
                    {penlightOn ? '已点亮 ON' : '已关闭 OFF'}
                  </button>
                </div>
                <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 6 }}>本团成员应援色：</div>
                <div className="pill-row" style={{ marginBottom: 10 }}>
                  {group.members.map((m) => (
                    <button
                      key={m.id}
                      className="btn btn-sm"
                      style={{
                        borderColor: penlightColor === m.color ? '#fff' : undefined,
                        padding: '4px 8px',
                      }}
                      onClick={() => onChangePenlightColor(m.color)}
                    >
                      <span className="color-dot" style={{ background: m.color, color: m.color, width: 10, height: 10 }} />
                      {m.name}
                    </button>
                  ))}
                </div>
                <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 6 }}>16色标准应援色：</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gap: 6 }}>
                  {PENLIGHT_COLORS.map((c) => (
                    <button
                      key={c.hex}
                      title={c.name}
                      onClick={() => onChangePenlightColor(c.hex)}
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: '50%',
                        background: c.hex,
                        border: penlightColor === c.hex ? '2px solid #fff' : '1px solid rgba(255,255,255,0.2)',
                        cursor: 'pointer',
                      }}
                    />
                  ))}
                </div>
              </div>

              {venue.areas.length > 1 && (
                <div className="section-card" style={{ padding: 12 }}>
                  <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 8 }}>切换观演楼层</div>
                  <div className="pill-row">
                    {venue.areas.map((a) => (
                      <button
                        key={a.id}
                        className={`btn btn-sm ${area.id === a.id ? 'btn-active' : ''}`}
                        onClick={() => onChangeArea(a.id)}
                      >
                        {a.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 手机端友好：站位瞬移 & 快捷功能区 */}
              <div className="section-card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontSize: 13, fontWeight: 800 }}>📍 快速站位 & 视角控制</div>
                <div className="pill-row">
                  {(area.isFloor
                    ? [
                        { label: '最前下手', col: 0, row: 0 },
                        { label: '最前中央', col: 1, row: 0 },
                        { label: '最前上手', col: 2, row: 0 },
                        { label: '内场中区', col: 1, row: 1 },
                        { label: '后排全景', col: 1, row: 2 },
                      ]
                    : [
                        { label: '看台左', col: 0, row: 0 },
                        { label: '看台中', col: 1, row: 0 },
                        { label: '看台右', col: 2, row: 0 },
                      ]
                  ).map((pos) => (
                    <button
                      key={pos.label}
                      className="btn btn-sm"
                      onClick={() => {
                        onQuickTeleport(pos.col, pos.row);
                        setSettingsOpen(false);
                      }}
                    >
                      {pos.label}
                    </button>
                  ))}
                </div>
                <div className="pill-row">
                  <button
                    className={`btn btn-sm ${cameraViewMode.id === 'stage_side' ? 'btn-active' : ''}`}
                    onClick={() => { onSelectCameraViewMode?.('stage_side'); setSettingsOpen(false); }}
                  >
                    📐 舞台侧拍(观マサイ)
                  </button>
                  <button
                    className={`btn btn-sm ${cameraViewMode.id === 'oshi_pov' ? 'btn-active' : ''}`}
                    onClick={() => { onSelectCameraViewMode?.('oshi_pov'); setSettingsOpen(false); }}
                  >
                    👁 自推看你视角
                  </button>
                  <button className="btn btn-sm" onClick={() => { onRecenter(); setSettingsOpen(false); }}>
                    <Crosshair size={13} /> 正面回正
                  </button>
                  <button className="btn btn-sm" onClick={() => { onToggleReverse(); setSettingsOpen(false); }}>
                    <RotateCcw size={13} /> 回头看海
                  </button>
                  <button className={`btn btn-sm ${dualPenlight ? 'btn-active' : ''}`} onClick={onToggleDualPenlight}>
                    ✦ {dualPenlight ? 'ペンラ2本' : 'ペンラ1本'}
                  </button>
                  <button className="btn btn-sm" onClick={() => { setImmersive(true); setSettingsOpen(false); }}>
                    <EyeOff size={13} /> 沉浸模式
                  </button>
                </div>
              </div>

              {/* 实时客制化：安保规制力度 / 最前管理＆壁子态度 / 后区猴子疯狂度 */}
              <div className="section-card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 9 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 13, fontWeight: 800 }}>🔥 现场生态与疯狂力度</span>
                  <button
                    className={`btn btn-sm ${!config.unrestricted ? 'btn-active' : ''}`}
                    style={{ padding: '2px 8px', fontSize: 11, borderColor: config.unrestricted ? '#4ade80' : '#38bdf8' }}
                    onClick={() => onToggleUnrestricted?.(!config.unrestricted)}
                  >
                    {config.unrestricted ? '無規制 LIVE' : '規制 LIVE'}
                  </button>
                </div>

                <div>
                  <div style={{ fontSize: 11.5, color: '#fca5a5', fontWeight: 800, marginBottom: 4 }}>
                    🛡 安保规制力度：{['放任', '温和', '严管抓捕', '铁腕清场'][crowdPrefs.securityLevel ?? 2]}
                  </div>
                  <div className="pill-row">
                    {[0, 1, 2, 3].map((lv) => (
                      <button
                        key={lv}
                        className={`btn btn-sm ${(crowdPrefs.securityLevel ?? 2) === lv ? 'btn-active' : ''}`}
                        style={{ padding: '3px 8px', fontSize: 11 }}
                        onClick={() => onUpdateCrowdPrefs({ securityLevel: lv })}
                      >
                        {['0 放任', '1 温和', '2 严管', '3 铁腕'][lv]}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: 11.5, color: '#fde047', fontWeight: 800, marginBottom: 4 }}>
                    💢 前管＆壁子：{['0 佛系(无反应)', '1 常规(无壁子·护杆)', '2 凶狠(5壁子)', '3 死守(10壁子紧贴)'][crowdPrefs.managerAttitude ?? 2]}
                  </div>
                  <div className="pill-row">
                    {[0, 1, 2, 3].map((lv) => (
                      <button
                        key={lv}
                        className={`btn btn-sm ${(crowdPrefs.managerAttitude ?? 2) === lv ? 'btn-active' : ''}`}
                        style={{ padding: '3px 8px', fontSize: 11 }}
                        onClick={() => onUpdateCrowdPrefs({ managerAttitude: lv })}
                      >
                        {['0 佛系', '1 常规', '2 凶狠', '3 死守'][lv]}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: 11.5, color: '#fdba74', fontWeight: 800, marginBottom: 4 }}>
                    🔥 后区「宴/空」疯狂度：{['乖巧', '活跃', '暴走冲浪', '地狱起飞'][crowdPrefs.monkeyCraziness ?? 2]}
                  </div>
                  <div className="pill-row">
                    {[0, 1, 2, 3].map((lv) => (
                      <button
                        key={lv}
                        className={`btn btn-sm ${(crowdPrefs.monkeyCraziness ?? 2) === lv ? 'btn-active' : ''}`}
                        style={{ padding: '3px 8px', fontSize: 11 }}
                        onClick={() => onUpdateCrowdPrefs({ monkeyCraziness: lv })}
                      >
                        {['0 乖巧', '1 活跃', '2 暴走', '3 地狱'][lv]}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                  <button
                    className="btn btn-sm"
                    style={{ borderColor: '#f97316', color: '#fed7aa' }}
                    onClick={() => {
                      onTriggerMonkeyRaid?.();
                      setSettingsOpen(false);
                    }}
                  >
                    💢 触发前排互肘
                  </button>
                  <button
                    className="btn btn-sm"
                    style={{ borderColor: '#f43f5e', color: '#fecdd3', fontWeight: 900 }}
                    onClick={() => {
                      onTriggerChaosWave?.();
                      setSettingsOpen(false);
                    }}
                  >
                    💀 一键混沌修罗场
                  </button>
                </div>
              </div>

              <div className="section-card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ fontSize: 13, fontWeight: 800 }}>🎥 自動カメラ切替 & マサイ跳躍力</div>
                <div className="pill-row">
                  {[0, 2, 4, 8, 16].map((b) => (
                    <button
                      key={b}
                      className={`btn btn-sm ${autoCamPrefs.beats === b ? 'btn-active' : ''}`}
                      onClick={() => onUpdateAutoCamPrefs({ beats: b })}
                    >
                      {b === 0 ? '手動' : `${b}拍`}
                    </button>
                  ))}
                  {autoCamPrefs.beats > 0 && (
                    <button
                      className="btn btn-sm"
                      onClick={() => onUpdateAutoCamPrefs({ smooth: !autoCamPrefs.smooth })}
                    >
                      {autoCamPrefs.smooth ? 'なめらか' : 'パッと'}
                    </button>
                  )}
                </div>
                <label style={{ fontSize: 12, color: '#cbd5e1', display: 'flex', alignItems: 'center', gap: 8 }}>
                  跳躍力 {Math.round(masaiJumpPower * 100)}%
                  <input
                    type="range"
                    min="0.7"
                    max="1.6"
                    step="0.05"
                    value={masaiJumpPower}
                    onChange={(e) => onChangeMasaiJumpPower(Number(e.target.value))}
                    style={{ flex: 1, accentColor: '#c2ff4a' }}
                  />
                </label>
              </div>

              <div className="section-card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                  <button className="btn btn-primary btn-sm" onClick={onTriggerConfetti}>
                    <Sparkles size={14} /> 彩带礼炮
                  </button>
                  <button
                    className="btn btn-sm"
                    style={{ borderColor: '#38bdf8', color: '#bae6fd' }}
                    onClick={onTriggerCo2}
                  >
                    💨 CO2 气柱
                  </button>
                </div>
                <button className="btn" onClick={onToggleMute}>
                  {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                  {muted ? '当前已静音（点击恢复声音）' : '演出现场音频 ON'}
                </button>
                <label style={{ fontSize: 12, color: '#cbd5e1', display: 'flex', alignItems: 'center', gap: 8 }}>
                  灯光强度
                  <input
                    type="range"
                    min="0.4"
                    max="1.6"
                    step="0.1"
                    value={effectIntensity}
                    onChange={(e) => onChangeEffectIntensity(Number(e.target.value))}
                    style={{ flex: 1, accentColor: '#ec4899' }}
                  />
                </label>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 'auto' }}>
                {songIndex < totalSongs - 1 && (
                  <button className="btn" onClick={() => { setSettingsOpen(false); onSkipSong(); }}>
                    <SkipForward size={15} /> 切到歌单下一首
                  </button>
                )}
                <button
                  className="btn"
                  style={{ borderColor: '#f43f5e', color: '#fda4af' }}
                  onClick={() => { setSettingsOpen(false); onFinishShow(); }}
                >
                  <Flag size={15} /> 提前结束演出 → 前往特典会
                </button>
                <button className="btn" onClick={() => { setSettingsOpen(false); onBackToLobby(); }}>
                  直接返回大厅重新配置
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
