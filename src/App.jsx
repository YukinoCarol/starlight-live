import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { VENUES, GROUPS, SONGS, ENTRANCE_SES, RES_TYPES, CROWD_SHOUTS, SUSTAINED_MOTION_IDS, getSongSection } from './data/liveData';
import { CN_IDOL_GROUPS, matchCnIdolGroupFromSignals } from './data/cnIdolGroupsDb';
import { HARDCORE_MOVES, HARDCORE_MOVE_IDS } from './engine/HardcoreMoshChoreographer';
import { LiveStageEngine, CAMERA_MODES } from './engine/LiveStageEngine';
import { audioEngine } from './engine/AudioSynthEngine';
import { storage } from './utils/storage';
import {
  parseExternalMediaClientSide,
  matchBuiltinOfficialSong,
  supportsTabCapture,
  buildBiliEmbedUrl,
  buildNeteaseEmbedUrl,
} from './utils/mediaLinkParser';
import LobbyModal from './components/LobbyModal';
import EntryModal from './components/EntryModal';
import LiveHUD from './components/LiveHUD';
import { TokutenkaiModal, GalleryModal, HistoryModal, GuideModal } from './components/Modals';

export default function App() {
  const viewportRef = useRef(null);
  const engineRef = useRef(null);
  const localMediaElRef = useRef(null);
  const captureVideoElRef = useRef(null);
  const captureStreamRef = useRef(null);

  // 全局流程阶段：lobby | entry | se | live | finale | tokutenkai
  const [phase, setPhase] = useState('lobby');
  const [activeModal, setActiveModal] = useState(null); // guide | history | chekis | photos

  // 演出核心配置（默认使用真实场馆 上海 MAO + 真实团体 碎夜瑠璃 LapisLazuli + 真实原创曲）
  const [config, setConfig] = useState({
    livePreset: 'free',
    venueId: 'shanghai-mao',
    areaId: 'floor',
    groupId: 'cn-lapislazuli',
    oshiId: 'lps-1',
    customOshiName: '',
    penlightColor: '#f43f5e',
    setlist: ['song-ilf-1', 'song-lps-2', 'song-ult-1'],
    seId: 'se-royal',
    allowPhoto: true,
    unrestricted: true,
    resMode: 'normal', // normal | guaranteed | rare
    effectIntensity: 1.0,
    gridCol: 1,
    gridRow: 0,
    ticketNumber: 'A-001',
    localBpm: 165,
  });

  // 本地导入的 MP3/MP4 媒体 + 外部链接视频 (Bilibili 官方直嵌/原生 MP4 / 网易云官方外链 / QQ后台同步 / 微博捕获) + 实时标签页捕获直投
  const [localMedia, setLocalMedia] = useState(null);
  const [externalVideo, setExternalVideo] = useState(null);
  const [audioSourcePref, setAudioSourcePref] = useState('official'); // 'official' | 'bili' | 'netease' | 'synth' | 'bg-sync'
  const audioSourcePrefRef = useRef(audioSourcePref);
  audioSourcePrefRef.current = audioSourcePref;
  const tapBpmTimesRef = useRef([]);
  const [savedExternalVideos, setSavedExternalVideos] = useState(() => storage.getExternalVideos());
  const [customIdolGroups, setCustomIdolGroups] = useState(() => storage.getCustomIdolGroups());
  const [recognizedGroupInfo, setRecognizedGroupInfo] = useState(null);
  const [tabCaptureActive, setTabCaptureActive] = useState(false);
  const [videoPaused, setVideoPaused] = useState(false);
  const [showStageIdols, setShowStageIdols] = useState(true);
  const [loadingVenueName, setLoadingVenueName] = useState(null);

  // 持久化本地档案
  const [favorites, setFavorites] = useState(() => storage.getFavorites());
  const [history, setHistory] = useState(() => storage.getHistory());
  const [chekis, setChekis] = useState(() => storage.getChekis());
  const [photos, setPhotos] = useState(() => storage.getPhotos());

  // 演出实时状态
  const [songIndex, setSongIndex] = useState(0);
  const [penlightOn, setPenlightOn] = useState(false); // 默认空手！不必手里一直拿荧光棒，随时切换 空手/单棒/双棒/UO大闪
  const [dualPenlight, setDualPenlight] = useState(false);
  const [uoSpinActive, setUoSpinActive] = useState(false);
  const [sustainedMotion, setSustainedMotion] = useState(null); // 01王道应援与落ちサビ保持态（点击保持、再点取消！）
  const sustainedMotionRef = useRef(sustainedMotion);
  sustainedMotionRef.current = sustainedMotion;
  const [audioSuspended, setAudioSuspended] = useState(false);
  const [previewingSongId, setPreviewingSongId] = useState(null);
  const [camModeIdx, setCamModeIdx] = useState(0);
  const camModeIdxRef = useRef(0);
  camModeIdxRef.current = camModeIdx;
  const prevCamBeforeCircleRef = useRef(0);
  const [muted, setMuted] = useState(false);
  const [cameraMode, setCameraMode] = useState(false);
  const [camParams, setCamParams] = useState({ zoom: 1.0, tracking: false, exposure: 0 });
  const [flashVisible, setFlashVisible] = useState(false);
  const [toast, setToast] = useState(null);
  const [crowdEventLabel, setCrowdEventLabel] = useState(null);
  const [crowdShouts, setCrowdShouts] = useState([]);
  const [activeFloorEvent, setActiveFloorEvent] = useState(null); // null | lift | mosh | cavalry | hardcore_pit | circle_cw | circle_ccw | surf
  const activeFloorEventRef = useRef(activeFloorEvent);
  activeFloorEventRef.current = activeFloorEvent;
  const [crowdPrefs, setCrowdPrefs] = useState({
    autoNpcEnabled: true,
    autoLiftEnabled: true,
    density: 1.0,
    securityLevel: 2, // 0放任 / 1温和 / 2严管抓捕 / 3铁腕清场
    managerAttitude: 2, // 0佛系 / 1常规 / 2凶狠护杆 / 3死守开肘
    monkeyCraziness: 2, // 0乖巧 / 1活跃 / 2暴走 / 3地狱厄介
  });
  const crowdPrefsRef = useRef(crowdPrefs);
  crowdPrefsRef.current = crowdPrefs;
  const [securityBanner, setSecurityBanner] = useState(null); // null | { phase, reason }
  const [securityQte, setSecurityQte] = useState(null);
  const [stageDivePhase, setStageDivePhase] = useState(null);
  const securityQteRef = useRef(null);
  securityQteRef.current = securityQte;
  const stageDivePhaseRef = useRef(null);
  stageDivePhaseRef.current = stageDivePhase;
  const [securityStrikes, setSecurityStrikes] = useState(0);
  const securityStrikesRef = useRef(0);
  securityStrikesRef.current = securityStrikes;
  const [autoCamPrefs, setAutoCamPrefs] = useState({ beats: 0, smooth: true });
  const [masaiJumpPower, setMasaiJumpPower] = useState(1.0);
  const [masaiUi, setMasaiUi] = useState(null);
  const [controlPrefs, setControlPrefs] = useState({
    heightOffset: 0,
    sensitivity: 1.0,
    shake: 1.0,
    shortcut1: 'kecha',
    shortcut2: 'furicopy',
  });

  // HUD 实时数据
  const [hudState, setHudState] = useState({
    score: 0,
    combo: 0,
    maxCombo: 0,
    beatInBar: 0,
    judge: null,
    elapsed: 0,
    duration: 110,
    section: getSongSection(0, 110),
    gaze: null,
    resCount: 0,
    seRemain: 0,
  });

  const [activeResBanner, setActiveResBanner] = useState(null);
  const [chekiSnapshot, setChekiSnapshot] = useState(null);
  const [lastSummary, setLastSummary] = useState(null);

  // 内部 ref 避免定时器闭包过期
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const configRef = useRef(config);
  configRef.current = config;
  const hudRef = useRef(hudState);
  hudRef.current = hudState;
  const resCooldownRef = useRef(0);
  const climaxConfettiFiredRef = useRef(false);
  const seEndTimeRef = useRef(0);
  const keysDownRef = useRef(new Set());
  const pointerLookRef = useRef({ active: false, id: null, x: 0, y: 0 });

  const allGroups = useMemo(
    () => [...CN_IDOL_GROUPS, ...customIdolGroups],
    [customIdolGroups]
  );

  const selectedVenue = VENUES.find((v) => v.id === config.venueId) || VENUES[0];
  const selectedArea = selectedVenue.areas.find((a) => a.id === config.areaId) || selectedVenue.areas[0];
  const selectedGroup = allGroups.find((g) => g.id === config.groupId) || allGroups[0];
  const rawOshi = selectedGroup.members.find((m) => m.id === config.oshiId) || selectedGroup.members[0];
  const oshiMember = {
    ...rawOshi,
    name: config.customOshiName.trim() || rawOshi.name,
  };

  const activeSetlistSongs = useMemo(() => {
    if (tabCaptureActive) {
      return [
        {
          id: 'tab-capture-live',
          title: externalVideo?.title || '浏览器标签页直投 · 真 3D 现场巨幕',
          bpm: config.localBpm,
          duration: 3600,
          callCues: ['B站/微博原画真3D巨幕直投中！', '灯光随原声实时脉冲！', '全力マサイ＆打Call！'],
        },
      ];
    }
    if (externalVideo) {
      return [
        {
          id: externalVideo.id || 'external-video',
          title: externalVideo.title,
          bpm: externalVideo.bpm || config.localBpm,
          duration: externalVideo.duration || 210,
          bvid: externalVideo.bvid || '',
          aid: externalVideo.aid || '',
          page: externalVideo.page || 1,
          neteaseId: externalVideo.neteaseId || '',
          callCues: ['中国地偶现场原声同步中！', '跟着官方原声打Call/マサイ！', '点击左上角悬浮窗可随时收起仅听原声'],
        },
      ];
    }
    if (localMedia) {
      return [
        {
          id: 'local-custom',
          title: localMedia.name.replace(/\.[^.]+$/, ''),
          bpm: config.localBpm,
          duration: localMedia.duration || 180,
          callCues: ['自由打Call中!', '跟着节奏挥舞荧光棒!', '高燃时刻 · 全场起跳!'],
        },
      ];
    }
    return config.setlist.map((id) => SONGS.find((s) => s.id === id) || SONGS[0]);
  }, [tabCaptureActive, externalVideo, localMedia, config.localBpm, config.setlist]);

  const currentSong = activeSetlistSongs[songIndex] || activeSetlistSongs[0];

  // 计算当前 Live 应使用的悬浮官方播放器（B站 MV / 网易云官方原唱 / 手机后台同步），不遮挡 3D 舞台偶像！
  const resolveStageDockSource = useCallback(
    (song, prefOverride = null) => {
      if (tabCaptureActive || localMedia) return null;
      const pref = prefOverride ?? audioSourcePrefRef.current;

      if (externalVideo) {
        if (pref === 'synth') return null;
        if (externalVideo.mode === 'video' || externalVideo.mode === 'audio') return null;
        if (pref === 'bili' && (externalVideo.bvid || externalVideo.aid)) {
          return {
            kind: 'embed-bili',
            title: externalVideo.title,
            bvid: externalVideo.bvid,
            aid: externalVideo.aid,
            page: externalVideo.page || 1,
            sourceUrl: externalVideo.sourceUrl,
            bpm: externalVideo.bpm || configRef.current.localBpm,
            hasBili: true,
            hasNetease: Boolean(externalVideo.neteaseId),
          };
        }
        if (pref === 'netease' && externalVideo.neteaseId) {
          return {
            kind: 'embed-netease',
            title: externalVideo.title,
            neteaseId: externalVideo.neteaseId,
            sourceUrl: externalVideo.sourceUrl,
            bpm: externalVideo.bpm || configRef.current.localBpm,
            hasBili: Boolean(externalVideo.bvid || externalVideo.aid),
            hasNetease: true,
          };
        }
        if (externalVideo.mode === 'embed-bili' && (externalVideo.bvid || externalVideo.aid)) {
          return {
            kind: 'embed-bili',
            title: externalVideo.title,
            bvid: externalVideo.bvid,
            aid: externalVideo.aid,
            page: externalVideo.page || 1,
            sourceUrl: externalVideo.sourceUrl,
            bpm: externalVideo.bpm || configRef.current.localBpm,
            hasBili: true,
            hasNetease: Boolean(externalVideo.neteaseId),
          };
        }
        if (externalVideo.mode === 'embed-netease' && externalVideo.neteaseId) {
          return {
            kind: 'embed-netease',
            title: externalVideo.title,
            neteaseId: externalVideo.neteaseId,
            sourceUrl: externalVideo.sourceUrl,
            bpm: externalVideo.bpm || configRef.current.localBpm,
            hasBili: Boolean(externalVideo.bvid || externalVideo.aid),
            hasNetease: true,
          };
        }
        if (externalVideo.mode === 'bg-sync' || externalVideo.mode === 'b23-pending' || pref === 'bg-sync') {
          return {
            kind: 'bg-sync',
            title: externalVideo.title,
            sourceUrl: externalVideo.sourceUrl,
            bpm: externalVideo.bpm || configRef.current.localBpm,
          };
        }
        return null;
      }

      if (!song) return null;
      if (pref === 'synth') return null;
      if (pref === 'bg-sync') {
        return { kind: 'bg-sync', title: song.title, bpm: song.bpm || 180 };
      }

      const hasBili = Boolean(song.bvid);
      const hasNetease = Boolean(song.neteaseId);
      if (pref === 'bili' && hasBili) {
        return {
          kind: 'embed-bili',
          title: song.title,
          bvid: song.bvid,
          page: song.page || 1,
          sourceUrl: `https://www.bilibili.com/video/${song.bvid}`,
          bpm: song.bpm || 180,
          hasBili,
          hasNetease,
        };
      }
      if (pref === 'netease' && hasNetease) {
        return {
          kind: 'embed-netease',
          title: song.title,
          neteaseId: song.neteaseId,
          sourceUrl: `https://music.163.com/#/song?id=${song.neteaseId}`,
          bpm: song.bpm || 180,
          hasBili,
          hasNetease,
        };
      }
      if (pref === 'official') {
        if (hasBili) {
          return {
            kind: 'embed-bili',
            title: song.title,
            bvid: song.bvid,
            page: song.page || 1,
            sourceUrl: `https://www.bilibili.com/video/${song.bvid}`,
            bpm: song.bpm || 180,
            hasBili,
            hasNetease,
          };
        }
        if (hasNetease) {
          return {
            kind: 'embed-netease',
            title: song.title,
            neteaseId: song.neteaseId,
            sourceUrl: `https://music.163.com/#/song?id=${song.neteaseId}`,
            bpm: song.bpm || 180,
            hasBili,
            hasNetease,
          };
        }
      }
      return null;
    },
    [tabCaptureActive, localMedia, externalVideo]
  );

  const stageDockSource = useMemo(
    () => (phase === 'live' ? resolveStageDockSource(currentSong, audioSourcePref) : null),
    [phase, currentSong, audioSourcePref, resolveStageDockSource]
  );

  const showToast = useCallback((msg) => {
    setToast(msg);
    window.clearTimeout(window.__toastTimer);
    window.__toastTimer = window.setTimeout(() => setToast(null), 2400);
  }, []);

  // 全局首次/持续手势音频解锁（解决移动端 Safari / Chrome 浏览器拦截 Web Audio 导致内置歌曲无声的问题！）
  useEffect(() => {
    const tryUnlock = () => {
      audioEngine.unlock();
      if (audioEngine.getAudioState() === 'running') {
        setAudioSuspended(false);
      }
    };
    window.addEventListener('pointerdown', tryUnlock, { passive: true });
    window.addEventListener('touchstart', tryUnlock, { passive: true });
    window.addEventListener('keydown', tryUnlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', tryUnlock);
      window.removeEventListener('touchstart', tryUnlock);
      window.removeEventListener('keydown', tryUnlock);
    };
  }, []);

  // 1. 初始化 Three.js 3D 舞台引擎
  useEffect(() => {
    if (!viewportRef.current) return;
    const engine = new LiveStageEngine(viewportRef.current);
    engineRef.current = engine;

    engine.setAudioProvider(() => {
      const beat = audioEngine.getBeatInfo();
      const dur = Math.max(1, hudRef.current.duration || 110);
      const sec = getSongSection(beat.elapsed, dur);
      return {
        energy: audioEngine.isPlaying ? audioEngine.getEnergy() : 0.22,
        beatPhase: audioEngine.isPlaying ? beat.phase : (performance.now() * 0.002) % 1,
        exactBeat: audioEngine.isPlaying ? beat.exactBeat : performance.now() * 0.002,
        isOchisabi: sec.ochisabi,
        sectionId: sec.id,
      };
    });

    engine.setCrowdEventCallback((label) => setCrowdEventLabel(label));
    engine.onAutoCameraSwitch = (modeId) => {
      const idx = CAMERA_MODES.findIndex((m) => m.id === modeId);
      if (idx >= 0) setCamModeIdx(idx);
    };
    engine.onVenueLoadingChange = (loading, name) => {
      setLoadingVenueName(loading ? name || '3D 场馆' : null);
    };

    return () => {
      audioEngine.stopAll();
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // 2. 配置变化时实时重建 3D 舞台预览
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setupConcert({
      venue: selectedVenue,
      area: selectedArea,
      group: selectedGroup,
      oshiId: rawOshi.id,
      customOshiName: config.customOshiName.trim(),
      customOshiColor: rawOshi.color,
    });
    engine.setPenlight(penlightOn, config.penlightColor, dualPenlight);
    engine.setEffectIntensity(config.effectIntensity);
    engine.setScreenInfo({
      groupName: selectedGroup.name,
      songTitle: currentSong.title,
      sectionLabel: phase === 'live' ? 'LIVE ON AIR' : 'STAGE READY',
      accent: selectedVenue.accent,
    });
  }, [
    config.venueId,
    config.areaId,
    config.groupId,
    config.customOshiName,
  ]);

  // 场内切本命推时不重建场景，平滑移动舞台脚底光环与指差し瞄准目标！
  useEffect(() => {
    engineRef.current?.setOshiId(config.oshiId);
  }, [config.oshiId]);

  useEffect(() => {
    engineRef.current?.setIdolsVisible(showStageIdols);
  }, [showStageIdols]);

  useEffect(() => {
    engineRef.current?.setCurrentBpm(currentSong?.bpm || config.localBpm || 175);
  }, [currentSong?.bpm, config.localBpm]);

  // 同步特效强度与荧光棒色/双棒模式
  useEffect(() => {
    engineRef.current?.setPenlight(penlightOn, config.penlightColor, dualPenlight);
  }, [penlightOn, config.penlightColor, dualPenlight]);

  useEffect(() => {
    const mode = CAMERA_MODES[camModeIdx] || CAMERA_MODES[0];
    engineRef.current?.setCameraMode(mode.id);
  }, [camModeIdx]);

  useEffect(() => {
    engineRef.current?.setCrowdSettings({ ...crowdPrefs, unrestricted: config.unrestricted });
  }, [crowdPrefs, config.unrestricted]);

  // 现场周围观众实时 Call 呐喊氛围弹幕
  const pushCrowdShout = useCallback((text) => {
    const id = `${Date.now()}-${Math.random()}`;
    setCrowdShouts((prev) => [...prev.slice(-2), { id, text }]);
    window.setTimeout(() => {
      setCrowdShouts((prev) => prev.filter((s) => s.id !== id));
    }, 3200);
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (phaseRef.current !== 'live') return;
      const isOchi = hudRef.current.section?.ochisabi;
      const pool = isOchi
        ? CROWD_SHOUTS.ochisabi
        : configRef.current.unrestricted
        ? CROWD_SHOUTS.unrestricted
        : CROWD_SHOUTS.regulated;
      const raw = pool[Math.floor(Math.random() * pool.length)];
      pushCrowdShout(raw.replace(/○○/g, oshiMember.name));
    }, config.unrestricted ? 2600 : 4400);
    return () => clearInterval(timer);
  }, [config.unrestricted, oshiMember.name, pushCrowdShout]);

  useEffect(() => {
    engineRef.current?.setControlPreferences(controlPrefs);
  }, [controlPrefs]);

  useEffect(() => {
    engineRef.current?.setAutoCameraConfig(autoCamPrefs);
  }, [autoCamPrefs]);

  useEffect(() => {
    engineRef.current?.setMasaiJumpPower(masaiJumpPower);
  }, [masaiJumpPower]);

  // 绑定 letsmasai 物理回调（起跳计分/音效/人群联动、越栏翻车起哄、栏杆碰撞声）
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.masai.onJumpLaunch = ({ chargeRatio, chain, isRapidHop }) => {
      audioEngine.playSfx(isRapidHop ? 'rapid_hop' : 'jump');
      const judge = audioEngine.judgeTiming();
      const pts = isRapidHop
        ? Math.round((65 + Math.min(80, chain * 6)) * judge.mult)
        : Math.round((130 + chargeRatio * 180 + Math.min(160, chain * 20)) * judge.mult);
      eng.crowdSystem.propagatePlayerAction('masai', eng.playerPos);
      setHudState((prev) => ({
        ...prev,
        score: prev.score + pts,
        combo: prev.combo + 1,
        maxCombo: Math.max(prev.maxCombo, prev.combo + 1),
        judge: {
          grade: isRapidHop
            ? `⚡ 小跳 ${chain}連!`
            : chain >= 3
            ? `マサイ ${chain}連!!`
            : chargeRatio >= 0.85
            ? 'SUPER マサイ!'
            : judge.grade,
          color: isRapidHop ? '#3df2ff' : chain >= 3 ? '#c2ff4a' : judge.color,
          ts: Date.now(),
        },
      }));
    };
    eng.masai.onFenceFlip = () => {
      audioEngine.playSfx('flip');
      eng.crowdSystem.notifyPlayerRes();
      showToast('💥 初動蓄力过猛(>80%)！直接翻过最前栏杆摔到舞台侧了！！');
      pushCrowdShout('柵越えしたあああ！！草！！STAFF 回収！！');
      if (!configRef.current.unrestricted && crowdPrefsRef.current.securityLevel > 0) {
        eng.triggerSecurityArrest('翻越最前栏杆');
      }
    };
    eng.masai.onHandstandSuccess = () => {
      audioEngine.playSfx('handstand');
      eng.crowdSystem.notifyPlayerRes();
      showToast('🤸 神级卡点！最前杆上撑杆倒立保持 3.2 秒！（按 Space 可提前跃起下杆）');
      pushCrowdShout('柵の上で逆立ちしたあああ！！神業！！🤸');
      setHudState((prev) => ({
        ...prev,
        score: prev.score + 800,
        combo: prev.combo + 3,
        maxCombo: Math.max(prev.maxCombo, prev.combo + 3),
        judge: { grade: '🤸 杆上倒立バランス!!', color: '#facc15', ts: Date.now() },
      }));
    };
    eng.masai.onBarrierHit = (kind) => {
      audioEngine.playSfx(kind);
      if (kind === 'kick' && !configRef.current.unrestricted && crowdPrefsRef.current.securityLevel >= 3) {
        eng.triggerSecurityArrest('猛踹最前栏杆');
      }
    };
    eng.onHardcoreImpact = (moveId) => {
      if (moveId === 'hc_floorpunch') audioEngine.playSfx('floor_slam');
      else if (moveId === 'hc_spinkick') audioEngine.playSfx('kick_whoosh');
      else audioEngine.playSfx('punch');
    };
    eng.onWodClash = () => {
      audioEngine.playSfx('co2');
      audioEngine.playSfx('pit_roar');
      showToast('💥 死墙 ④：暴烈中心对撞大爆发！！舞台 CO2 气柱喷射！！');
      pushCrowdShout('ウォー・オブ・デス突撃ああああ！！💥💨');
    };
    eng.onWodPhase = (phase) => {
      if (phase === 'parting') {
        showToast('🧱 死墙 ①：人海从中央缓缓向左右分开清场！');
        pushCrowdShout('左右に割れろ！！道開けろおおお！！🧱');
      } else if (phase === 'taunt') {
        audioEngine.playSfx('wod_horn');
        showToast('🔥 死墙 ②：左右列阵极限对峙煽动！蓄势待发！');
        pushCrowdShout('向かい合って煽れ！！行くぞおおお！！🔥');
      } else if (phase === 'charge') {
        audioEngine.playSfx('pit_roar');
        showToast('⚡ 死墙 ③：冲锋号响！！两翼全员全速冲向中央！！');
        pushCrowdShout('走れえええ！！全力突撃！！⚡');
      }
    };
    eng.onCompressPhase = (phase) => {
      if (phase === 'wave_back') {
        showToast('💥 压缩 ①：后排人浪开始向前排涌动推进！');
        pushCrowdShout('後ろから詰めるぞ！！前へ押せえええ！！🌊');
      } else if (phase === 'squeezing') {
        audioEngine.playSfx('shove');
        showToast('🔥 压缩 ②：人浪波次持续向最前压紧升温！');
        pushCrowdShout('ぎゅうぎゅうに詰まってきた！！もっと前へ！！🔥');
      } else if (phase === 'front_impact') {
        audioEngine.playSfx('floor_slam');
        audioEngine.playSfx('pit_roar');
        showToast('💥 压缩 ③：轰！！后排人浪狠狠冲击最前栏杆大爆发！！');
        pushCrowdShout('最前まで押し込んだあああ！！爆発だあああ！！💥');
      }
    };
    eng.onMassLiftPhase = (phase) => {
      if (phase === 'gather') {
        showToast('🙌 全体起飞 ①：10 组底座集结蹲身踩背蓄力！');
        pushCrowdShout('足場組め！！せーので上げるぞ！！🙌');
      } else if (phase === 'wave_launch') {
        audioEngine.playSfx('jump');
        showToast('🚀 全体起飞 ②：从后向前波浪式接连腾空起飞！！');
        pushCrowdShout('後ろから次々飛んでるあああ！！🚀');
      } else if (phase === 'climax') {
        audioEngine.playSfx('pit_roar');
        audioEngine.playSfx('uo');
        showToast('🔥 全体起飞 ③：天际满员大爆发！！全场 42 根 UO 大闪齐亮！！');
        pushCrowdShout('空が「宴 / 空」で埋まったあああ！！UO 爆閃！！🔥');
      }
    };
    eng.onOpenCirclePhase = (phase) => {
      if (phase === 'parting') {
        audioEngine.playSfx('shove');
        showToast('🌀 开圈 ①：推开人群，场内缓缓清出大圆圈！已切至「观圈视角」');
        pushCrowdShout('開けろ開けろ！！中央にでかいサークル作れ！！🌀');
      } else if (phase === 'forming') {
        showToast('⭕ 开圈 ②：周围同担沿圆周落位，面朝圆心集结！');
        pushCrowdShout('輪になれ！！真ん中見て集まれえええ！！⭕');
      } else if (phase === 'ready') {
        audioEngine.playSfx('call');
        showToast('✨ 开圈完成！可自由在圈内选择：地下艺 / 顺逆跑圈 / 死墙 / 名古屋2小节！');
        pushCrowdShout('サークル完成！！地下艺・跑圈・死墙・名古屋随便整活！！🔥');
      }
    };
    eng.onCircleSessionRestore = () => {
      window.clearTimeout(window.__floorEvTimer);
      setActiveFloorEvent('open_circle');
      showToast('⭕ 圈内整活圆满结束！已回到大圈待机，可继续切换下一个整活！');
    };
    eng.onNagoyaPhase = (phase) => {
      if (phase === 'open_crouch') {
        audioEngine.playSfx('shove');
        showToast('🫶 名古屋 ① [第1小节 1~2拍]：压手示意全员迅速深蹲（しゃがみ）！');
        pushCrowdShout('全員しゃがめえええ！！🫶');
      } else if (phase === 'center_point_1') {
        audioEngine.playSfx('aiaiai');
        showToast('☝ 名古屋 ② [第1小节 3~5拍]：圆心双手指天领喊「アイ！アイ！アイ！」');
        pushCrowdShout('中心ソロ指天！！アイ！アイ！アイ！！☝');
      } else if (phase === 'ring_rise_1') {
        audioEngine.playSfx('aiaiai');
        showToast('🙌 名古屋 ③ [第1小节 6~8拍]：外圈全员齐刷刷起身指天跟喊「アイ！アイ！アイ！」');
        pushCrowdShout('全員起立！！アイ！アイ！アイ！！🙌');
      } else if (phase === 'encore_rush') {
        audioEngine.playSfx('encore_chant');
        showToast('📣 名古屋 ④ [第2小节 9~11拍]：全员冲向圆心围拢高呼「アンコール！アンコール！」');
        pushCrowdShout('アンコール！アンコール！アンコール！！📣');
      } else if (phase === 'push_and_center_2') {
        audioEngine.playSfx('shove');
        audioEngine.playSfx('aiaiai');
        showToast('💥 名古屋 ⑤ [第2小节 12~14拍]：推开人群重开大圈再蹲 → 二次指天「アイ！アイ！」');
        pushCrowdShout('押し広げてしゃがめ！！もう一回アイ！アイ！！💥');
      } else if (phase === 'ring_rise_2') {
        audioEngine.playSfx('aiaiai');
        showToast('🔥 名古屋 ⑥ [第2小节 14~16拍]：外圈二次弹起大合喊「アイ！アイ！アイ！」完美覆盖 2 小节！');
        pushCrowdShout('ラスト起立！！アイ！アイ！アイ！！最高！！🔥');
      }
    };
    eng.onSecurityNpcEject = ({ count, label }) => {
      audioEngine.playSfx('whistle_soft');
      pushCrowdShout(`🛡 黑衣安保架走了${label}（本场已架走 ${count} 人）但后面又有人飞起来了！`);
    };
    eng.onSecurityEvent = (ev) => {
      if (ev.type === 'chase') {
        audioEngine.playSfx('whistle_eject');
        setSecurityBanner({ phase: 'chase', reason: ev.reason });
        showToast(`🚨 规制场违规（${ev.reason}）！黑衣大檐帽安保冲过来抓你了！！`);
        pushCrowdShout('ピーッ！！黑衣安保冲过来了！！快跑！！🛡');
      } else if (ev.type === 'struggle_start') {
        audioEngine.playSfx('shove');
        setActiveFloorEvent(null);
        setSustainedMotion(null);
        setSecurityBanner({ phase: 'struggle', reason: ev.reason });
        setSecurityQte({
          active: true,
          kind: 'security_grab',
          progress: ev.progress || 0.14,
          remaining: ev.duration || 2.2,
          duration: ev.duration || 2.2,
          reason: ev.reason,
        });
        showToast('🚨 被黑衣安保抓住了！2 秒内狂按 R / Space 或连点挣脱冲上舞台！！');
        pushCrowdShout('うわあああ安保に捕まった！！振り切れ！！R連打！！🚨');
      } else if (ev.type === 'escaped') {
        audioEngine.playSfx('handstand');
        audioEngine.playSfx('wod_horn');
        setSecurityQte(null);
        setSecurityBanner(null);
        setStageDivePhase('stage_climb');
        setHudState((prev) => ({
          ...prev,
          score: prev.score + 500,
          judge: { grade: '⚡ 挣脱安保 +500', color: '#facc15', ts: Date.now() },
        }));
        showToast('🔥 挣脱安保成功！正在翻栏冲上舞台！！');
        pushCrowdShout('安保を振り切ったあああ！！ステージ突入！！🔥');
      } else if (ev.type === 'stage_edge') {
        setStageDivePhase('stage_edge');
        showToast('🎤 已登上舞台！WASD / 摇杆自由走动挑点位，随时按 Space / 点「舞台跳水」跃入人海！！');
        pushCrowdShout('ステージ最前だあああ！！客席にダイブしろおおお！！🦅');
      } else if (ev.type === 'rail_climb_qte_start') {
        audioEngine.playSfx('shove');
        setSecurityQte({
          active: true,
          kind: 'rail_climb',
          progress: ev.progress || 0.14,
          remaining: ev.duration || 2.2,
          duration: ev.duration || 2.2,
          reason: '冲浪登台',
        });
        showToast('🧗 冲到最前栏杆了！2 秒内狂按 R / Space 或连点爬上舞台！！');
        pushCrowdShout('最前まで流れてきた！！ステージに登れえええ！！🧗');
      } else if (ev.type === 'rail_climb_success') {
        audioEngine.playSfx('handstand');
        audioEngine.playSfx('wod_horn');
        setActiveFloorEvent(null);
        setSustainedMotion(null);
        setSecurityQte(null);
        setStageDivePhase('stage_climb');
        setHudState((prev) => ({
          ...prev,
          score: prev.score + 300,
          judge: { grade: '🧗 爬台成功 +300', color: '#38bdf8', ts: Date.now() },
        }));
        showToast('🔥 爬台成功！翻越铁马登上舞台，可自由走动挑选跳水点位！');
        pushCrowdShout('ステージ登ったあああ！！好きなところからダイブしろ！！🔥');
      } else if (ev.type === 'rail_climb_fail') {
        setActiveFloorEvent(null);
        setSecurityQte(null);
        showToast('💨 没能抓稳栏杆，平稳落回前排地板（再次冲浪到杆前可重新挑战爬台！）');
      } else if (ev.type === 'stage_exit') {
        setActiveFloorEvent(null);
        setStageDivePhase(null);
        showToast('⬇ 已安全下台回到内场前排！');
      } else if (ev.type === 'stage_dive_launch') {
        audioEngine.playSfx('jump');
        audioEngine.playSfx('pit_roar');
        setStageDivePhase('stage_dive');
        pushCrowdShout('ステージダイブ来たあああ！！全員手で受け止めろ！！🌊');
      } else if (ev.type === 'stage_dive_complete') {
        audioEngine.playSfx('highfive');
        setActiveFloorEvent(null);
        setStageDivePhase(null);
        setHudState((prev) => ({
          ...prev,
          score: prev.score + 1200,
          combo: prev.combo + 5,
          maxCombo: Math.max(prev.maxCombo, prev.combo + 5),
          judge: { grade: '🦅 STAGE DIVE +1200', color: '#38bdf8', ts: Date.now() },
        }));
        showToast('🌊 完美舞台跳水＋反向冲浪制霸全场！+1200 分！！');
        pushCrowdShout('ダイブからの逆サーフ最高すぎる！！伝説回！！👑');
      } else if (ev.type === 'grab') {
        audioEngine.playSfx('shove');
        setActiveFloorEvent(null);
        setSustainedMotion(null);
        setSecurityQte(null);
        setSecurityBanner({ phase: 'grab', reason: ev.reason });
        // 切至三人称让你清清楚楚看到两名黑衣大檐帽安保架着你往外拖！
        const tpIdx = CAMERA_MODES.findIndex((m) => m.id === 'tp');
        if (tpIdx >= 0) setCamModeIdx(tpIdx);
        showToast(`🛡 挣脱失败！两名黑衣安保正沿走道将你架离出场...`);
        pushCrowdShout('うわあああ被黑衣保安架住了！！草！！🛡');
      } else if (ev.type === 'overwhelmed') {
        showToast(`😈 场上安保都在忙着抓捕违规冲浪/起飞的「宴 / 空」厄介，根本管不过来！你趁乱逃过一劫！`);
        pushCrowdShout('草！！安保忙疯了根本管不过来！！全员继续起飞！！🌊');
      } else if (ev.type === 'ejected') {
        audioEngine.playSfx('whistle_eject');
        setSecurityQte(null);
        setStageDivePhase(null);
        setSecurityBanner({ phase: 'ejected', reason: ev.reason });
        setHudState((prev) => ({
          ...prev,
          score: Math.max(0, prev.score - 600),
          combo: 0,
          judge: { grade: '🚨 规制出场 -600', color: '#ef4444', ts: Date.now() },
        }));
        showToast(`🚨 已被黑衣安保规制出场！（扣 600 分 · 已架回后区罚站）`);
        pushCrowdShout('规制场别起飞冲浪啊哈哈哈哈！保安真敬业！！');
        window.clearTimeout(window.__secBannerTimer);
        window.__secBannerTimer = window.setTimeout(() => setSecurityBanner(null), 2800);
      }
    };
    eng.onFrontBrawl = (ev) => {
      if (ev.kind === 'manager_rail') {
        audioEngine.playSfx('elbow_clash');
        if ((ev.attitude ?? 1) <= 1) {
          showToast('💢 前管肘击了你：「别碰我的杆！」（可按 B / 点开肘反推！）');
        } else {
          showToast('💢 前管＆壁子联手开肘：「别碰我的杆！」（快按 B / 点开肘反推！）');
        }
        pushCrowdShout('「别碰我的杆！」前管直接开肘了！！💢');
      } else if (ev.kind === 'kabeko_block') {
        audioEngine.playSfx('elbow_clash');
        showToast('🧱 壁子人墙死死顶住了你！按 B / 点「💪 开肘」强行劈开！');
      } else if (ev.kind === 'lift_base_blocked') {
        audioEngine.playSfx('elbow_clash');
        showToast('🧱 起飞底座被壁子拦住了！快按 B / 点「💪 开肘」指挥底座肘开！（继续硬顶会被肘翻坠落！）');
        pushCrowdShout('壁子拦住起飞底座了！！快按 B 开肘冲开！！🧱');
      } else if (ev.kind === 'lift_base_toppled') {
        audioEngine.playSfx('floor_slam');
        audioEngine.playSfx('elbow_clash');
        setActiveFloorEvent(null);
        showToast('💥 底座被壁子狠狠肘翻！起飞者当场被迫高空坠落！！');
        pushCrowdShout('うわあああ底座被壁子肘翻了！！起飞的摔下来了！！💥');
        setHudState((prev) => ({
          ...prev,
          combo: 0,
          judge: { grade: '💥 底座被肘坠落!', color: '#ef4444', ts: Date.now() },
        }));
      } else if (ev.kind === 'npc_lift_fall') {
        audioEngine.playSfx('floor_slam');
        pushCrowdShout(`💥 前排「${ev.brand || '宴'}」起飞底座被壁子肘翻！起飞者当场高空坠落！！`);
      } else if (ev.kind === 'monkey_charge') {
        pushCrowdShout('🔥 后区「宴 / 空」厄介趁浪冲向前排！！壁子紧急封堵！！');
      } else if (ev.kind === 'monkey_clash') {
        audioEngine.playSfx('elbow_clash');
        pushCrowdShout('💥 炸裂！前管＆壁子 和 后区「宴 / 空」厄介 在最前互相肘击干起来了！！');
      }
    };
    eng.onMoshStrikeHit = ({ moveId, hitCount }) => {
      audioEngine.playSfx(moveId === 'hc_floorpunch' ? 'floor_slam' : 'elbow_clash');
      const bonus = hitCount * 150;
      setHudState((prev) => ({
        ...prev,
        score: prev.score + bonus,
        combo: prev.combo + hitCount,
        maxCombo: Math.max(prev.maxCombo, prev.combo + hitCount),
        judge: { grade: `💥 HIT ×${hitCount} (+${bonus})`, color: '#facc15', ts: Date.now() },
      }));
      pushCrowdShout(`💥 莫什正面击中场内 ${hitCount} 名猛男！！オラオラ！！`);
    };
    eng.onMoshBodyCheck = () => {
      audioEngine.playSfx('elbow_clash');
      showToast('💥 死墙中心正面肉搏对撞！被猛男狠狠顶飞半步！！');
      pushCrowdShout('うおおお正面撞上了！！最高！！💥');
    };
    eng.onKobushiSlam = () => {
      audioEngine.playSfx('kobushi_slam');
      setHudState((prev) => ({
        ...prev,
        score: prev.score + 160,
        combo: prev.combo + 1,
        maxCombo: Math.max(prev.maxCombo, prev.combo + 1),
        judge: { grade: '👊 拳振り下ろし!!', color: '#f97316', ts: Date.now() },
      }));
    };
    eng.onElbowShove = (shovedCount) => {
      if (shovedCount > 0) {
        showToast(`💪 开肘突围！横向推开 ${shovedCount} 名挡路观众！`);
        pushCrowdShout('うわっ押すなよ！！前へ行くぞ！！💪');
      } else {
        showToast('💪 双肘横推开道！（靠近挡路观众时可直接推开）');
      }
    };
  }, [showToast, pushCrowdShout]);

  useEffect(() => {
    engineRef.current?.setEffectIntensity(config.effectIntensity);
  }, [config.effectIntensity]);

  // 同步引擎模式
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;
    if (phase === 'lobby' || phase === 'entry') eng.setMode('lobby');
    else if (phase === 'se') eng.setMode('se');
    else if (phase === 'live') eng.setMode('live');
    else if (phase === 'finale' || phase === 'tokutenkai') eng.setMode('finale');
  }, [phase]);

  // 触发一次本命推饭撒！
  const triggerOshiRes = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    const isFront = eng.isAtFrontRail();
    const candidates = RES_TYPES.filter((r) => !r.frontOnly || isFront);
    const pick = isFront && Math.random() < 0.45
      ? RES_TYPES.find((r) => r.id === 'crouch')
      : candidates[Math.floor(Math.random() * candidates.length)];

    eng.triggerResEvent(rawOshi.id, pick);
    audioEngine.playSfx('res');
    resCooldownRef.current = configRef.current.resMode === 'guaranteed' ? 9 : 15;

    setHudState((prev) => ({ ...prev, resCount: prev.resCount + 1, score: prev.score + 300 }));
    setActiveResBanner({
      memberName: oshiMember.name,
      type: pick,
      qteDone: false,
    });
    window.clearTimeout(window.__resBannerTimer);
    window.__resBannerTimer = window.setTimeout(() => setActiveResBanner(null), 5500);
  }, [rawOshi.id, oshiMember.name]);

  // 绑定注视本命推回调
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.onGazeChange = (gazeInfo) => {
      setHudState((prev) => ({ ...prev, gaze: gazeInfo }));
      if (
        phaseRef.current === 'live' &&
        gazeInfo.isOshi &&
        gazeInfo.progress >= 0.99 &&
        resCooldownRef.current <= 0
      ) {
        const mode = configRef.current.resMode;
        if (mode === 'rare' && Math.random() > 0.4) {
          resCooldownRef.current = 8;
        } else {
          triggerOshiRes();
        }
      }
    };
  }, [triggerOshiRes]);

  // 开始播放指定索引曲目
  const startSongAtIndex = useCallback(
    (idx) => {
      const song = activeSetlistSongs[idx];
      if (!song) {
        finishConcert();
        return;
      }
      setSongIndex(idx);
      setPhase('live');
      climaxConfettiFiredRef.current = false;

      if (tabCaptureActive && captureVideoElRef.current && captureStreamRef.current) {
        engineRef.current?.setLocalVideoElement(captureVideoElRef.current);
        audioEngine.startStreamAnalyser(captureStreamRef.current, configRef.current.localBpm);
        setVideoPaused(false);
      } else if (externalVideo && (externalVideo.mode === 'video' || externalVideo.mode === 'audio') && localMediaElRef.current) {
        engineRef.current?.setLocalVideoElement(externalVideo.mode === 'video' ? localMediaElRef.current : null);
        audioEngine.startLocalMedia(localMediaElRef.current, externalVideo.bpm || configRef.current.localBpm);
        setVideoPaused(false);
      } else if (localMedia && localMediaElRef.current) {
        const el = localMediaElRef.current;
        if (localMedia.isVideo) {
          engineRef.current?.setLocalVideoElement(el);
        } else {
          engineRef.current?.setLocalVideoElement(null);
        }
        audioEngine.startLocalMedia(el, configRef.current.localBpm);
        setVideoPaused(false);
      } else {
        engineRef.current?.setLocalVideoElement(null);
        const dock = resolveStageDockSource(song);
        if (dock) {
          // 启用官方 B站MV / 网易云原唱 / 后台同步时，使用静音节拍时钟驱动灯光与全套打Call音效，不叠加合成旋律！
          audioEngine.startSilentBeatClock(song.bpm || configRef.current.localBpm);
        } else {
          audioEngine.startSynthSong(song);
        }
        setVideoPaused(false);
      }

      engineRef.current?.setScreenInfo({
        groupName: selectedGroup.name,
        songTitle: song.title,
        sectionLabel: '前奏 INTRO',
        callCue: song.callCues?.[0] || '',
        accent: selectedVenue.accent,
      });

      setHudState((prev) => ({
        ...prev,
        elapsed: 0,
        duration: song.duration || 110,
        section: getSongSection(0, song.duration || 110),
      }));
    },
    [activeSetlistSongs, localMedia, externalVideo, tabCaptureActive, selectedGroup.name, selectedVenue.accent, resolveStageDockSource]
  );

  // 场内一键切换音源（B站MV / 网易云原唱 / 离线合成伴奏 / 后台同步）立即生效！
  const handleSwitchAudioSource = useCallback(
    (nextPref) => {
      setAudioSourcePref(nextPref);
      audioSourcePrefRef.current = nextPref;
      if (phaseRef.current !== 'live' || tabCaptureActive || localMedia) return;
      const dock = resolveStageDockSource(currentSong, nextPref);
      if (dock) {
        audioEngine.startSilentBeatClock(currentSong.bpm || configRef.current.localBpm);
        showToast(
          dock.kind === 'embed-bili'
            ? '📺 已切换至 B站官方 MV 原声（点播放器 ▶ 开播）'
            : dock.kind === 'embed-netease'
            ? '🎵 已切换至网易云官方原唱（点播放器 ▶ 开播）'
            : '🎧 已切换至后台听歌静音节拍同步模式！'
        );
      } else {
        audioEngine.startSynthSong(currentSong);
        showToast('🎹 已切换至离线合成伴奏模式！');
      }
    },
    [currentSong, tabCaptureActive, localMedia, resolveStageDockSource, showToast]
  );

  // 场内快速点拍对齐 BPM（配合后台听歌同步模式）
  const handleLiveTapBpm = useCallback(() => {
    const now = performance.now();
    const recent = [...tapBpmTimesRef.current, now].filter((t) => now - t < 4000).slice(-6);
    tapBpmTimesRef.current = recent;
    if (recent.length >= 2) {
      const diffs = [];
      for (let i = 1; i < recent.length; i++) diffs.push(recent[i] - recent[i - 1]);
      const avgMs = diffs.reduce((a, b) => a + b, 0) / diffs.length;
      const bpm = Math.round(Math.max(80, Math.min(220, 60000 / avgMs)));
      setConfig((prev) => ({ ...prev, localBpm: bpm }));
      audioEngine.bpm = bpm;
      showToast(`🥁 节拍已对齐：${bpm} BPM`);
    } else {
      showToast('🥁 跟着鼓点连续轻点 2~4 下即可精准对齐 BPM！');
    }
  }, [showToast]);

  // 终演结算（客电点灯 + 写入演出历史 + 后台预抓拍本命特写）
  const finishConcert = useCallback(() => {
    audioEngine.stopAll();
    setCameraMode(false);
    engineRef.current?.setCameraPhotoParams({ zoom: 1.0, tracking: false, exposure: 0 });
    setCamParams({ zoom: 1.0, tracking: false, exposure: 0 });

    const snap = engineRef.current?.captureOshiCloseUp();
    setChekiSnapshot(snap);

    const now = new Date();
    const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const summary = {
      id: `live-${Date.now()}`,
      venueName: selectedVenue.shortName,
      groupName: selectedGroup.name,
      oshiName: oshiMember.name,
      ticketNumber: configRef.current.ticketNumber,
      score: hudRef.current.score,
      maxCombo: hudRef.current.maxCombo,
      resCount: hudRef.current.resCount,
      dateStr,
    };
    setLastSummary(summary);
    setHistory(storage.addHistory(summary));
    setPhase('finale');
  }, [selectedVenue.shortName, selectedGroup.name, oshiMember.name]);

  // 3. 主节拍与演出进程刷新循环 (12Hz HUD 刷新，不卡顿)
  useEffect(() => {
    const id = window.setInterval(() => {
      if (resCooldownRef.current > 0) resCooldownRef.current -= 0.1;

      if (phaseRef.current === 'se') {
        const remain = Math.max(0, (seEndTimeRef.current - performance.now()) / 1000);
        setHudState((prev) => ({ ...prev, seRemain: remain }));
        if (remain <= 0) {
          startSongAtIndex(0);
        }
      } else if (phaseRef.current === 'live') {
        const beat = audioEngine.getBeatInfo();
        const dur =
          (localMedia || externalVideo?.mode === 'video') &&
          localMediaElRef.current?.duration &&
          Number.isFinite(localMediaElRef.current.duration)
            ? localMediaElRef.current.duration
            : currentSong.duration || 110;
        const sec = getSongSection(beat.elapsed, dur);

        // 终极副歌自动发射一次彩带 + CO2 气柱庆祝！
        if (sec.id === 'final' && !climaxConfettiFiredRef.current) {
          climaxConfettiFiredRef.current = true;
          engineRef.current?.triggerConfetti();
          engineRef.current?.triggerCo2Jets();
          audioEngine.playSfx('confetti');
          audioEngine.playSfx('co2');
        }

        // 更新舞台主屏信息
        const cueList = currentSong.callCues || [];
        const cueIdx = Math.floor(beat.elapsed / 7) % Math.max(1, cueList.length);
        engineRef.current?.setScreenInfo({
          groupName: selectedGroup.name,
          songTitle: currentSong.title,
          sectionLabel: sec.label,
          callCue: cueList[cueIdx] || '',
          accent: selectedVenue.accent,
        });

        const cStats = engineRef.current?.getCrowdStats?.() || {};
        setHudState((prev) => ({
          ...prev,
          beatInBar: beat.beatInBar,
          elapsed: beat.elapsed,
          duration: dur,
          section: sec,
          airborneCount: cStats.airborneCount || 0,
          liftedCount: cStats.liftedCount || 0,
          wodPhase: cStats.wodPhase || null,
          compressPhase: cStats.compressPhase || null,
          massLiftPhase: cStats.massLiftPhase || null,
          nagoyaPhase: cStats.nagoyaPhase || null,
          nagoyaBeat: cStats.nagoyaBeat || 0,
          openCirclePhase: cStats.openCirclePhase || null,
          circleMemberCount: cStats.circleMemberCount || 8,
          secBusyCount: cStats.secBusyCount || 0,
          secTotalCount: cStats.secTotalCount || 0,
          npcEjectedCount: cStats.npcEjectedCount || 0,
          massMasaiActive: Boolean(cStats.massMasaiActive),
        }));
        const mUi = engineRef.current?.getMasaiUiState();
        if (mUi) setMasaiUi({ ...mUi });
        const st = audioEngine.getAudioState();
        setAudioSuspended(st === 'suspended');

        // 歌曲播完自动切下一首或终演
        if (beat.elapsed >= dur - 0.15) {
          if (songIndex + 1 < activeSetlistSongs.length) {
            startSongAtIndex(songIndex + 1);
          } else {
            finishConcert();
          }
        }
      }
    }, 40);

    return () => clearInterval(id);
  }, [currentSong, songIndex, activeSetlistSongs.length, localMedia, selectedGroup.name, selectedVenue.accent, startSongAtIndex, finishConcert]);

  // 检票入场开始演出
  const handleStartLive = () => {
    setPreviewingSongId(null);
    audioEngine.unlock();
    setAudioSuspended(audioEngine.getAudioState() === 'suspended');
    setSustainedMotion(null);
    setSecurityStrikes(0);
    setSecurityBanner(null);
    engineRef.current?.setSustainedMotion(null);
    setHudState({
      score: 0,
      combo: 0,
      maxCombo: 0,
      beatInBar: 0,
      judge: null,
      elapsed: 0,
      duration: currentSong.duration || 110,
      section: getSongSection(0, 110),
      gaze: null,
      resCount: 0,
      seRemain: 0,
    });
    setActiveResBanner(null);
    engineRef.current?.setGridPosition(config.gridCol, config.gridRow, true);

    const se = ENTRANCE_SES.find((x) => x.id === config.seId) || ENTRANCE_SES[0];
    if (se.duration > 0) {
      setPhase('se');
      seEndTimeRef.current = performance.now() + se.duration * 1000;
      audioEngine.playEntranceSE(se.style, se.duration);
    } else {
      startSongAtIndex(0);
    }
  };

  // 执行一次应援/打Call动作（01 分类王道应援与落ちサビ支持「点击保持，再点取消」！）
  const handleAction = useCallback(
    (item) => {
      if (phaseRef.current !== 'live') return;

      // 01 分类王道应援与落ちサビ：点击开启持续保持，再次点击同一项取消！
      if (SUSTAINED_MOTION_IDS.has(item.id)) {
        const isSame = sustainedMotionRef.current === item.id;
        if (isSame) {
          setSustainedMotion(null);
          engineRef.current?.setSustainedMotion(null);
          showToast(`✦ 已取消保持：${item.label}`);
          return;
        }
        setSustainedMotion(item.id);
        engineRef.current?.setSustainedMotion(item.id);

        if (item.id === 'send_heart') {
          audioEngine.playSfx('qte');
          showToast(`💖 持续向 ${oshiMember.name} 比心保持中（再次点击取消）`);
          if (resCooldownRef.current <= 0) triggerOshiRes();
        } else if (item.id === 'ochi_kobushi') {
          audioEngine.playSfx('kobushi_slam');
          showToast('👊 拳振り下ろし保持中！左手握栏 + 右手低频慢跳砸拳（再点或按 H 取消）');
          pushCrowdShout('落ちサビ拳振り下ろし！！ドォン！！ドォン！！👊');
        } else if (item.id === 'kecha' || item.id === 'dogeza_kecha') {
          audioEngine.playSfx('call');
          showToast(`🙏 ${item.label} 持续保持中（再次点击取消）`);
          pushCrowdShout(`${oshiMember.name}〜〜！！全力ケチャ！！`);
        } else if (item.id === 'katakumi') {
          audioEngine.playSfx('call');
          showToast('🤝 肩組み保持中！与左右同担勾肩搭背整齐横摇（再点取消）');
          pushCrowdShout('隣と肩組んで揺れろおおお！！🤝');
        } else if (item.id === 'jizo') {
          showToast('🗿 地蔵模式保持中！抱臂冷静站桩看周围狂沸（再点取消）');
          pushCrowdShout('隣に最強の地蔵いて草！！🗿');
        } else {
          audioEngine.playSfx('call');
          showToast(`✦ ${item.label} 持续保持中（再次点击取消）`);
        }

        const judge = audioEngine.judgeTiming();
        setHudState((prev) => {
          const nextCombo = prev.combo + 1;
          return {
            ...prev,
            score: prev.score + Math.round((item.points || 140) * judge.mult),
            combo: nextCombo,
            maxCombo: Math.max(prev.maxCombo, nextCombo),
            judge: { ...judge, ts: Date.now() },
          };
        });
        return;
      }

      // 触发一次性招式/大招时自动退出当前保持态
      if (sustainedMotionRef.current) {
        setSustainedMotion(null);
        engineRef.current?.setSustainedMotion(null);
      }

      const judge = audioEngine.judgeTiming();
      engineRef.current?.triggerAction(item.id);

      // 规制场强行违规（起飞/冲浪/跳水/开圈/死墙/中心アイアイ/莫什/打拳）：
      // 安保力度 1~2 为「1次警告 → 2次黑衣安保强制架出场」（吸收自 HEROINES LIVE）；安保力度 3 铁腕则初犯即刻秒抓！
      const BANNED_IN_REGULATED = new Set([
        'open_circle', 'lift', 'surf', 'dive', 'mosh', 'circle_cw', 'circle_ccw',
        'wall_of_death', 'center_aiaiai', 'mass_surf', 'mass_lift',
        'hardcore_pit', ...HARDCORE_MOVE_IDS,
      ]);
      if (!configRef.current.unrestricted && crowdPrefsRef.current.securityLevel > 0 && BANNED_IN_REGULATED.has(item.id)) {
        const secLv = crowdPrefsRef.current.securityLevel;
        const nextStrike = securityStrikesRef.current + 1;
        if (secLv < 3 && nextStrike === 1) {
          setSecurityStrikes(1);
          audioEngine.playSfx('whistle_eject');
          setSecurityBanner({ phase: 'warn', reason: item.label || item.id });
          showToast(`⚠ SECURITY 警告 1/2：规制场禁止「${item.label}」！再犯将强制架出场！`);
          pushCrowdShout('ピーッ！！1回目警告来た！次やったら退場だぞ！！⚠');
          window.clearTimeout(window.__secBannerTimer);
          window.__secBannerTimer = window.setTimeout(() => setSecurityBanner(null), 3200);
        } else {
          setSecurityStrikes(0);
          engineRef.current?.triggerSecurityArrest(item.label || item.id);
        }
      }

      if (['jump', 'oshijump', 'masai', 'dive'].includes(item.id)) {
        audioEngine.playSfx('jump');
      } else if (item.id === 'elbow_push') {
        audioEngine.playSfx('shove');
      } else if (item.id === 'wall_of_death') {
        audioEngine.playSfx('wod_horn');
      } else if (item.id === 'center_aiaiai') {
        audioEngine.playSfx('aiaiai');
      } else if (item.id === 'highfive') {
        audioEngine.playSfx('highfive');
      } else if (item.id === 'hardcore_pit' || item.id === 'mosh') {
        audioEngine.playSfx('pit_roar');
      } else if (item.id === 'mass_masai') {
        audioEngine.playSfx('pit_roar');
        audioEngine.playSfx('jump');
      } else if (item.id === 'hc_spinkick') {
        audioEngine.playSfx('kick_whoosh');
      } else if (item.id === 'hc_floorpunch') {
        audioEngine.playSfx('floor_slam');
      } else if (HARDCORE_MOVE_IDS.has(item.id)) {
        audioEngine.playSfx('punch');
      } else if (item.id === 'uo') {
        audioEngine.playSfx('uo');
        showToast('🔥 UO 掰折咔嚓爆闪！周围厄介跟着折大闪！');
        pushCrowdShout('UO 折ったあああ！！🔥 周囲も続々点火！');
      } else if (item.id === 'send_heart') {
        audioEngine.playSfx('qte');
        showToast(`💖 向 ${oshiMember.name} 送出 ♡ ハート！`);
        if (resCooldownRef.current <= 0) triggerOshiRes();
      } else if (item.id === 'kecha') {
        audioEngine.playSfx('call');
        pushCrowdShout(`${oshiMember.name}〜〜！！全力ケチャ！！`);
      } else if (item.id === 'twostep') {
        audioEngine.playSfx('call');
        pushCrowdShout('ツーステ来た！横スペース空けろ！！');
      } else {
        audioEngine.playSfx('call');
      }

      // 内场大招与自动机位联动（开圈与跑圈独立解耦 + 专属「观圈视角」+ 圈内自由切换整活！）
      const circleCamIdx = CAMERA_MODES.findIndex((m) => m.id === 'circle_cam');
      const ensureCircleCam = () => {
        if (circleCamIdx < 0) return;
        if (camModeIdxRef.current !== circleCamIdx) {
          prevCamBeforeCircleRef.current = camModeIdxRef.current;
          setCamModeIdx(circleCamIdx);
        }
      };
      const isInOpenCircle = Boolean(engineRef.current?.crowdSystem?.circleOpenedSession);

      if (item.id === 'open_circle') {
        ensureCircleCam();
        setActiveFloorEvent('open_circle');
        window.clearTimeout(window.__floorEvTimer);
      } else if (item.id === 'circle_cw' || item.id === 'circle_ccw') {
        ensureCircleCam();
        setActiveFloorEvent(item.id);
        showToast(`🏃 全场启动${item.id === 'circle_cw' ? '顺时针 ↻' : '逆时针 ↺'} 跑圈！（可随时切 逆转 / 地下艺 / 死墙 / 名古屋2小节）`);
        pushCrowdShout(item.id === 'circle_cw' ? '右回りサークル！！走れ走れ！！↻' : '左回り逆サークル！！走れ走れ！！↺');
        window.clearTimeout(window.__floorEvTimer);
        if (!isInOpenCircle) {
          window.__floorEvTimer = window.setTimeout(() => setActiveFloorEvent(null), 18200);
        }
      } else if (item.id === 'wall_of_death') {
        ensureCircleCam();
        setActiveFloorEvent('wall_of_death');
        window.clearTimeout(window.__floorEvTimer);
        if (!isInOpenCircle) {
          window.__floorEvTimer = window.setTimeout(() => setActiveFloorEvent(null), 12600);
        }
      } else if (item.id === 'center_aiaiai') {
        ensureCircleCam();
        setActiveFloorEvent('center_aiaiai');
        const bpmNow = Math.max(120, Math.min(220, engineRef.current?.currentBpm || 180));
        const nagoyaMs = Math.round(((16 * 60) / bpmNow) * 1000) + 250;
        window.clearTimeout(window.__floorEvTimer);
        if (!isInOpenCircle) {
          window.__floorEvTimer = window.setTimeout(() => setActiveFloorEvent(null), nagoyaMs);
        }
      } else if (item.id === 'mass_surf') {
        const overviewIdx = CAMERA_MODES.findIndex((m) => m.id === 'overview');
        if (overviewIdx >= 0 && camModeIdx === 0) setCamModeIdx(overviewIdx);
        setActiveFloorEvent('surf');
        showToast('🌊 发动全体冲浪潮！6 名「宴 / 空」大字T 连续滚海，有限安保根本管不过来！！');
        pushCrowdShout('全体サーフだあああ！！安保管不过来了！！🌊');
        window.clearTimeout(window.__floorEvTimer);
        window.__floorEvTimer = window.setTimeout(() => setActiveFloorEvent(null), 11000);
      } else if (item.id === 'mass_lift') {
        const overviewIdx = CAMERA_MODES.findIndex((m) => m.id === 'overview');
        if (overviewIdx >= 0 && camModeIdx === 0) setCamModeIdx(overviewIdx);
        setActiveFloorEvent('lift');
        window.clearTimeout(window.__floorEvTimer);
        window.__floorEvTimer = window.setTimeout(() => setActiveFloorEvent(null), 12200);
      } else if (item.id === 'mass_masai') {
        const curCamId = CAMERA_MODES[camModeIdxRef.current]?.id;
        if (curCamId === 'fp') {
          const overviewIdx = CAMERA_MODES.findIndex((m) => m.id === 'overview');
          if (overviewIdx >= 0) setCamModeIdx(overviewIdx);
        }
        setActiveFloorEvent('mass_masai');
        showToast('⚡ 全体マサイ爆发！全场观众随 BPM 错落起伏原地奋力指出！！');
        pushCrowdShout('全体マサイだあああ！！みんなで指差し高跳び！！⚡');
        window.clearTimeout(window.__floorEvTimer);
        window.__floorEvTimer = window.setTimeout(() => setActiveFloorEvent(null), 16200);
      } else if (item.id === 'highfive') {
        showToast('✋ 与周围同担激情击掌！！全场氛围瞬间拉满！');
        pushCrowdShout('イェーイ！！ハイタッチ最高！！✋');
      } else if (item.id === 'mosh') {
        setActiveFloorEvent('mosh');
        const tpIdx = CAMERA_MODES.findIndex((m) => m.id === 'tp');
        if (tpIdx >= 0 && camModeIdx === 0) setCamModeIdx(tpIdx);
        showToast('⚔ Wall of Death 全场大对撞 + 6 组空中騎馬戦爆发！点右上角「騎馬に乗る」升空混战！');
        pushCrowdShout('壁作れ！！ウォー・オブ・デス＆騎馬戦来いあああ！！⚔');
        window.clearTimeout(window.__floorEvTimer);
        window.__floorEvTimer = window.setTimeout(() => setActiveFloorEvent(null), 12000);
      } else if (item.id === 'hardcore_pit') {
        setActiveFloorEvent('hardcore_pit');
        const tpIdx = CAMERA_MODES.findIndex((m) => m.id === 'tp');
        if (tpIdx >= 0) setCamModeIdx(tpIdx);
        showToast('⚡ 日式ハーコーピット (Hardcore Mosh Pit) 开放！按 1~6 或点击上方招式打拳踢腿，周围厄介会不断冲进来乱入！');
        pushCrowdShout('ピット空けろ！！ハーコー来い！！オイ！オイ！オイ！！⚡');
        window.clearTimeout(window.__floorEvTimer);
        window.__floorEvTimer = window.setTimeout(() => setActiveFloorEvent(null), 24000);
      } else if (HARDCORE_MOVE_IDS.has(item.id)) {
        setActiveFloorEvent('hardcore_pit');
        const hcCnt = engineRef.current?.crowdSystem?.getActiveHardcoreNpcCount?.() || 0;
        if (item.id === 'hc_windmill') pushCrowdShout(`🌪 ウィンドミル炸裂！！（ピット内 ${hcCnt + 1} 人狂舞中！）`);
        else if (item.id === 'hc_spinkick') pushCrowdShout('🦵 360° スピンキックやばあああ！！');
        else if (item.id === 'hc_picking') pushCrowdShout('🪙 ピッキング（捡硬币）キレッキレ！！');
        else if (item.id === 'hc_floorpunch') pushCrowdShout('💥 フロアパンチ地面揺れてる！！');
        window.clearTimeout(window.__floorEvTimer);
        window.__floorEvTimer = window.setTimeout(() => setActiveFloorEvent(null), 18000);
      } else if (item.id === 'lift') {
        const chained = activeFloorEventRef.current === 'surf';
        setActiveFloorEvent('lift');
        showToast(chained ? '🙌 冲浪无缝起身 → 直接托举起飞！(可再直接点 ダイブ / サーフ 连携！)' : '🙌 踩背托举固定中！可直接点「ダイブ」或「サーフ」无缝空中连携！');
        window.clearTimeout(window.__floorEvTimer);
        window.__floorEvTimer = window.setTimeout(() => setActiveFloorEvent(null), 8000);
      } else if (item.id === 'surf') {
        const chained = activeFloorEventRef.current === 'lift';
        setActiveFloorEvent('surf');
        showToast(chained ? '🌊 从托举高空无缝侧翻 → 相对舞台横躺滚海冲浪！' : '🌊 相对舞台横躺滚海冲浪中！(可无缝衔接 リフト / ダイブ！)');
        window.clearTimeout(window.__floorEvTimer);
        window.__floorEvTimer = window.setTimeout(() => setActiveFloorEvent(null), 7000);
      } else if (item.id === 'dive') {
        const chained = activeFloorEventRef.current === 'lift' || activeFloorEventRef.current === 'surf';
        setActiveFloorEvent('surf');
        showToast(chained ? '↗ 高空直接二次起飞扑跃 → 顺滑扭身横躺滚海冲浪！' : '↗ 飞跃扑入人群 → 顺滑扭身横躺滚海冲浪！');
        window.clearTimeout(window.__floorEvTimer);
        window.__floorEvTimer = window.setTimeout(() => setActiveFloorEvent(null), 6500);
      } else if (item.id === 'compress') {
        const overviewIdx = CAMERA_MODES.findIndex((m) => m.id === 'overview');
        if (overviewIdx >= 0 && camModeIdx === 0) setCamModeIdx(overviewIdx);
        setActiveFloorEvent('compress');
        window.clearTimeout(window.__floorEvTimer);
        window.__floorEvTimer = window.setTimeout(() => setActiveFloorEvent(null), 9200);
      } else if (item.id === 'dogeza_kecha') {
        showToast('🙇 土下座跪地祈祷！极低视角虔诚膜拜！');
      } else if (['thundersnake', 'dragoon_spear', 'muramasa', 'zensnake'].includes(item.id)) {
        const curCam = CAMERA_MODES[camModeIdxRef.current]?.id;
        if (curCam === 'circle_cam') {
          showToast(`✨ 圈内全员 1:1 同步开打地下艺「${item.label}」！`);
        } else {
          if (curCam === 'fp') {
            const tpIdx = CAMERA_MODES.findIndex((m) => m.id === 'tp');
            if (tpIdx >= 0) setCamModeIdx(tpIdx);
          }
          showToast(`✨ 1:1 复刻地下艺「${item.label}」开打！已切换三人称观赏全身动作（按 C 可随时切回主観）`);
        }
      } else if (['rosario', 'amaterasu', 'romance', 'oad'].includes(item.id)) {
        showToast(`✨ 触发地下艺：${item.label}！（开圈期间圈内观众同步跟打！）`);
      } else if (item.id === 'elbow_push' && activeFloorEventRef.current === 'lift') {
        showToast('💪 已指挥起飞底座强行开肘，劈开壁子人墙！！');
      }

      const gained = Math.round((item.points || 100) * judge.mult);
      setHudState((prev) => {
        const nextCombo = prev.combo + 1;
        return {
          ...prev,
          score: prev.score + gained,
          combo: nextCombo,
          maxCombo: Math.max(prev.maxCombo, nextCombo),
          judge: { ...judge, ts: Date.now() },
        };
      });

      if (
        configRef.current.resMode === 'guaranteed' &&
        (hudRef.current.combo + 1) % 14 === 0 &&
        resCooldownRef.current <= 0
      ) {
        triggerOshiRes();
      }
    },
    [showToast, triggerOshiRes, oshiMember.name, pushCrowdShout]
  );

  // 统一执行 letsmasai 马赛指令
  const handleMasaiCommand = useCallback(
    (cmd, arg) => {
      const eng = engineRef.current;
      if (!eng || phaseRef.current !== 'live') return;
      const m = eng.masai;
      if (cmd === 'pressJump') m.pressJump();
      else if (cmd === 'releaseJump') m.releaseJump();
      else if (cmd === 'releaseJumpCancel') m.cancelJumpPress();
      else if (cmd === 'startShodo') {
        if (!eng.isAtFrontRail()) {
          showToast('⚠ 需走到最前栏杆前才能触发「初動」撑杆踢腿与倒立！');
          return;
        }
        m.startShodo(arg);
      } else if (cmd === 'setShodoGauge') m.setShodoGauge(arg);
      else if (cmd === 'releaseShodo') m.releaseShodo();
      else if (cmd === 'startShodoHold') {
        if (!eng.isAtFrontRail()) {
          showToast('⚠ 需走到最前栏杆前才能触发「初動」撑杆踢腿与倒立！');
          return;
        }
        eng.isKeyboardShodoHeld = true;
        m.startShodo(0.05);
      } else if (cmd === 'releaseShodoHold') {
        eng.isKeyboardShodoHeld = false;
        m.releaseShodo();
      } else if (cmd === 'toggleContinuousLock') {
        const on = m.toggleContinuousLock();
        showToast(on ? '🟢 連続マサイ LOCK ON！(Q)' : '连续マサイ OFF');
      } else if (cmd === 'toggleTateyure') {
        const on = m.toggleTateyure();
        showToast(on ? '⚡ 高频小跳マサイ ON！(V · 3.3次/秒 轻快小跳，按 Space 可穿插大跳)' : '小跳マサイ OFF');
      } else if (cmd === 'setRailRattle') {
        if (arg && !eng.isAtFrontRail()) return;
        m.setRailRattle(arg);
      } else if (cmd === 'setRailKick') {
        if (arg && !eng.isAtFrontRail()) return;
        m.setRailKick(arg);
      } else if (cmd === 'toggleArmsUp') m.toggleArmsUp();
      else if (cmd === 'toggleHandMode') {
        const mode = m.toggleHandMode();
        showToast(mode === 'point' ? '👉 手势模式：指差し' : '👋 手势模式：手振り');
      } else if (cmd === 'toggleRailGrip') {
        if (!eng.isAtFrontRail()) {
          showToast('⚠ 走到最前栏杆前才能切 柵持ち/柵離し');
          return;
        }
        const on = m.toggleRailGrip();
        showToast(on ? '★ 柵持ち（站立IK扶栏 / 腾空松栏）' : '✦ 柵離し（后退半步自由站立）');
      } else if (cmd === 'toggleSulking') {
        const on = m.toggleSulking();
        showToast(on ? '😢 拗ねる（没拿到 Res，抱膝蹲地）' : '重新站起！');
      } else if (cmd === 'setLeftHand') {
        m.leftHandHold = Boolean(arg);
        if (arg) {
          m.leftRaiseToggle = false;
          m.leftRaisePulse = 0;
        }
      } else if (cmd === 'setRightHand') {
        m.rightHandHold = Boolean(arg);
        if (arg) {
          m.rightRaiseToggle = false;
          m.rightRaisePulse = 0;
        }
      } else if (cmd === 'tapLeftHand') m.tapLeftHand(arg || 0.34);
      else if (cmd === 'tapRightHand') m.tapRightHand(arg || 0.34);
      else if (cmd === 'triggerLeftRaise') m.triggerLeftRaise(arg || 0.52);
      else if (cmd === 'triggerRightRaise') m.triggerRightRaise(arg || 0.52);
      else if (cmd === 'setLeftRaiseHold') m.leftRaiseHold = Boolean(arg);
      else if (cmd === 'setRightRaiseHold') m.rightRaiseHold = Boolean(arg);
      else if (cmd === 'toggleLeftRaise') m.triggerLeftRaise(0.52);
      else if (cmd === 'toggleRightRaise') m.triggerRightRaise(0.52);
      const snap = eng.getMasaiUiState();
      if (snap) setMasaiUi({ ...snap });
    },
    [showToast]
  );

  // 场内按 O 键循环切换目标本命推（1:1 复刻 letsmasai 推し O）
  const handleCycleOshi = useCallback(() => {
    const members = selectedGroup.members;
    if (!members.length) return;
    const curIdx = members.findIndex((m) => m.id === configRef.current.oshiId);
    const next = members[(curIdx + 1) % members.length];
    setConfig((prev) => ({ ...prev, oshiId: next.id, penlightColor: next.color }));
    showToast(`💖 切换目標推し：${next.name} (${next.colorName})`);
  }, [selectedGroup.members, showToast]);

  // 按住 T 键（或手机按钮）持续开大闪 UO 转圈 (UO グルグル)
  const handleUoSpin = useCallback(
    (active) => {
      if (phaseRef.current !== 'live') return;
      setUoSpinActive(Boolean(active));
      engineRef.current?.setUoSpin(Boolean(active));
      if (active) {
        audioEngine.playSfx('uo');
        showToast('🔥 按住 T 持续大闪 UO グルグル高速转圈中！（松开停止转圈）');
        pushCrowdShout('UO グルグル回せえええ！！🔥🧡');
        setHudState((prev) => ({
          ...prev,
          score: prev.score + 220,
          combo: prev.combo + 1,
          maxCombo: Math.max(prev.maxCombo, prev.combo + 1),
          judge: { grade: '🔥 UO グルグル!!', color: '#ff8811', ts: Date.now() },
        }));
      }
    },
    [showToast, pushCrowdShout]
  );

  // 手动给开圈加人 / 减人（支持开圈内同步人数与动态扩圈！）
  const handleAddCirclePeople = useCallback(
    (delta = 2) => {
      const next = engineRef.current?.addCirclePeople(delta);
      if (typeof next === 'number') {
        audioEngine.playSfx('call');
        showToast(delta > 0 ? `🌀 开圈手动加人！当前内圈成员：${next} 人（打地下艺全圈同步跟打！）` : `🌀 已缩减内圈人数至 ${next} 人`);
      }
    },
    [showToast]
  );

  // 切换手持道具：✋ 空手 → 🔦 单棒 (1本) → ✨ 双棒 (2本) → ✋ 空手
  const handleCycleHandMode = useCallback(() => {
    if (!penlightOn) {
      setPenlightOn(true);
      setDualPenlight(false);
      showToast('🔦 已切换：单棒应援 (1本)');
    } else if (!dualPenlight) {
      setDualPenlight(true);
      showToast('✨ 已切换：双棒应援 (2本)');
    } else {
      setPenlightOn(false);
      setDualPenlight(false);
      showToast('✋ 已切换：空手模式（自由鼓掌 / 裸手マサイ！）');
    }
  }, [penlightOn, dualPenlight, showToast]);

  const handleSecurityResist = useCallback(() => {
    const ok = engineRef.current?.pushSecurityResist();
    if (ok) audioEngine.playSfx('shove');
  }, []);
  const handleTriggerStageDive = useCallback(() => {
    engineRef.current?.triggerStageDiveNow();
  }, []);
  const handleExitStage = useCallback(() => {
    engineRef.current?.exitStageToFloor();
  }, []);

  // 挣脱 QTE / 舞台跳水阶段轻量实时同步（仅触发期间 50ms 轮询，结束自动停止）
  useEffect(() => {
    if (!securityQte?.active && !stageDivePhase) return;
    const id = window.setInterval(() => {
      const qte = engineRef.current?.getSecurityQteState();
      if (qte?.active) {
        setSecurityQte((prev) =>
          prev &&
          prev.active &&
          prev.kind === qte.kind &&
          prev.progress === qte.progress &&
          prev.remaining === qte.remaining
            ? prev
            : {
                active: true,
                kind: qte.kind || prev?.kind || 'security_grab',
                progress: qte.progress,
                remaining: qte.remaining,
                duration: qte.duration,
                reason: qte.reason,
              }
        );
      }
      const phase = engineRef.current?.getStageDivePhase() || null;
      setStageDivePhase((prev) => (prev === phase ? prev : phase));
    }, 50);
    return () => window.clearInterval(id);
  }, [securityQte?.active, stageDivePhase]);

  // 键盘操作支持（WASD 纯走路无冲突 + Shift 初動 + Space マサイ + T 键按住持续 UO 转圈 + N 切空手/棒）
  useEffect(() => {
    const syncKeysToMove = () => {
      const k = keysDownRef.current;
      const x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
      const y = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
      engineRef.current?.setMoveInput(x, y);
    };

    const onKeyDown = (e) => {
      if (phaseRef.current !== 'live') return;
      if (['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
      if (e.repeat) return;

      if (securityQteRef.current?.active && (e.code === 'KeyR' || e.code === 'Space')) {
        e.preventDefault();
        handleSecurityResist();
        return;
      }
      if (stageDivePhaseRef.current === 'stage_edge' && e.code === 'Space') {
        e.preventDefault();
        handleTriggerStageDive();
        return;
      }

      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) {
        keysDownRef.current.add(e.code);
        syncKeysToMove();
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        handleMasaiCommand('pressJump');
      } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        e.preventDefault();
        handleMasaiCommand('startShodoHold');
      } else if (e.code === 'KeyQ') {
        handleMasaiCommand('toggleContinuousLock');
      } else if (e.code === 'KeyV') {
        handleMasaiCommand('toggleTateyure');
      } else if (e.code === 'KeyK') {
        handleMasaiCommand('setRailRattle', true);
      } else if (e.code === 'KeyE') {
        handleMasaiCommand('setRailKick', true);
      } else if (e.code === 'KeyY') {
        handleMasaiCommand('toggleArmsUp');
      } else if (e.code === 'KeyG') {
        handleMasaiCommand('toggleHandMode');
      } else if (e.code === 'KeyX') {
        handleMasaiCommand('toggleRailGrip');
      } else if (e.code === 'KeyZ') {
        handleMasaiCommand('toggleSulking');
      } else if (e.code === 'KeyF') {
        handleMasaiCommand('setLeftHand', true);
      } else if (e.code === 'KeyJ') {
        handleMasaiCommand('setRightHand', true);
      } else if (e.code === 'KeyR') {
        handleMasaiCommand('setLeftRaiseHold', true);
      } else if (e.code === 'KeyU') {
        handleMasaiCommand('setRightRaiseHold', true);
      } else if (e.code === 'KeyO') {
        handleCycleOshi();
      } else if (e.code === 'KeyT') {
        handleUoSpin(true);
      } else if (e.code === 'KeyN') {
        handleCycleHandMode();
      } else if (e.code === 'Equal' || e.code === 'NumpadAdd') {
        if (['circle_cw', 'circle_ccw', 'center_aiaiai'].includes(activeFloorEventRef.current)) {
          handleAddCirclePeople(2);
        }
      } else if (e.code === 'KeyB') {
        handleAction({ id: 'elbow_push', label: '开肘推开 / 肘押し', points: 160 });
      } else if (e.code === 'KeyH') {
        handleAction({ id: 'ochi_kobushi', label: '落ちサビ拳付', points: 210 });
      } else if (['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'].includes(e.code)) {
        const idx = Number(e.code.replace('Digit', '')) - 1;
        if (activeFloorEventRef.current === 'hardcore_pit') {
          const mv = HARDCORE_MOVES[idx];
          if (mv) handleAction(mv);
        } else if (idx === 0) {
          handleAction({ id: 'penlight', label: 'ペンラ振り', points: 100 });
        } else if (idx === 1) {
          handleAction({ id: 'ochisabi', label: '落ちサビ', points: 140 });
        } else if (idx === 2) {
          handleAction({ id: 'kecha', label: 'ケチャ', points: 150 });
        } else if (idx === 3) {
          handleAction({ id: 'furicopy', label: '振りコピ', points: 130 });
        }
      } else if (e.code === 'KeyC') {
        setCamModeIdx((idx) => (idx + 1) % CAMERA_MODES.length);
      } else if (e.code === 'KeyP' && configRef.current.allowPhoto) {
        setCameraMode((v) => !v);
      } else if (e.code === 'Escape') {
        setCameraMode(false);
      }
    };

    const onKeyUp = (e) => {
      if (keysDownRef.current.has(e.code)) {
        keysDownRef.current.delete(e.code);
        syncKeysToMove();
      }
      if (e.code === 'Space') handleMasaiCommand('releaseJump');
      else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') handleMasaiCommand('releaseShodoHold');
      else if (e.code === 'KeyK') handleMasaiCommand('setRailRattle', false);
      else if (e.code === 'KeyE') handleMasaiCommand('setRailKick', false);
      else if (e.code === 'KeyF') handleMasaiCommand('setLeftHand', false);
      else if (e.code === 'KeyJ') handleMasaiCommand('setRightHand', false);
      else if (e.code === 'KeyR') handleMasaiCommand('setLeftRaiseHold', false);
      else if (e.code === 'KeyU') handleMasaiCommand('setRightRaiseHold', false);
      else if (e.code === 'KeyT') handleUoSpin(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [handleAction, handleMasaiCommand, handleCycleOshi, handleUoSpin, handleCycleHandMode, handleAddCirclePeople, handleSecurityResist, handleTriggerStageDive]);

  // 退出手机直拍时恢复焦距
  useEffect(() => {
    if (!cameraMode) {
      engineRef.current?.setCameraPhotoParams({ zoom: 1.0, tracking: false, exposure: 0 });
      setCamParams({ zoom: 1.0, tracking: false, exposure: 0 });
    }
  }, [cameraMode]);

  // 一键捕获浏览器标签页（B站/微博/抖音/小红书）实时贴到真 3D 舞台大屏（100% 零风控、零黑屏！）
  const handleStartTabCapture = async () => {
    try {
      if (!navigator.mediaDevices?.getDisplayMedia) {
        showToast('⚠ 当前浏览器不支持标签页画面捕获，请使用 Chrome / Edge 桌面端');
        return;
      }
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 60, max: 60 } },
        audio: true,
      });
      if (captureStreamRef.current) {
        captureStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      captureStreamRef.current = stream;
      const vid = captureVideoElRef.current;
      if (vid) {
        vid.srcObject = stream;
        vid.muted = true; // 原标签页自身已出声，避免双倍回声
        await vid.play().catch(() => {});
        engineRef.current?.setLocalVideoElement(vid);
      }
      if (phaseRef.current === 'live') {
        audioEngine.startStreamAnalyser(stream, configRef.current.localBpm);
      }
      setTabCaptureActive(true);
      showToast('🟢 已将标签页实时投射到真 3D 舞台巨幕！（零风控 · 零黑屏！）');

      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        handleStopTabCapture();
      });
    } catch {
      showToast('已取消标签页捕获');
    }
  };

  const handleStopTabCapture = () => {
    if (captureStreamRef.current) {
      captureStreamRef.current.getTracks().forEach((t) => t.stop());
      captureStreamRef.current = null;
    }
    if (captureVideoElRef.current) {
      captureVideoElRef.current.srcObject = null;
    }
    setTabCaptureActive(false);
    engineRef.current?.setLocalVideoElement(null);
    showToast('已停止标签页直投');
  };

  // 上传本地 MP3/WAV/MP4
  const handleUploadLocalMedia = (file) => {
    if (localMedia?.url) URL.revokeObjectURL(localMedia.url);
    setExternalVideo(null);
    const url = URL.createObjectURL(file);
    const isVideo = file.type.startsWith('video/');
    setLocalMedia({ url, name: file.name, isVideo, duration: 180 });
    showToast(`✓ 已载入本地${isVideo ? '视频（原生 3D 巨幕贴图，绝不遮挡舞台偶像）' : '音频'}：${file.name}`);
  };

  const handleClearLocalMedia = () => {
    if (localMedia?.url) URL.revokeObjectURL(localMedia.url);
    setLocalMedia(null);
    engineRef.current?.setLocalVideoElement(null);
  };

  // 一键解析并导入外部音视频链接（手机端 iOS/Android & GitHub Pages 静态部署 100% 通用！）
  // 支持：B站 BV/av/b23.tv、网易云音乐单曲/手机分享链接、QQ音乐分享文案、微博视频、MP4/MP3 直链
  const handleImportExternalUrl = async (rawUrl) => {
    try {
      const canTabCapture = supportsTabCapture();
      const needsServerResolve = /b23\.tv|bilibili\.com|BV[0-9A-Za-z]{10}|weibo\.com|weibo\.cn/i.test(rawUrl);
      let data = null;

      // 优先尝试本地 Vite 代理接口（仅本地开发态存在，可直出 B站 720P 原生 MP4 纹理或展开 b23.tv）
      if (needsServerResolve) {
        try {
          const res = await fetch(`/api/resolve-video?url=${encodeURIComponent(rawUrl)}`);
          if (res.ok) {
            const ct = res.headers.get('content-type') || '';
            if (ct.includes('application/json')) {
              const parsed = await res.json();
              if (parsed?.ok) data = parsed;
            }
          }
        } catch {
          // 静态部署（GitHub Pages）或移动端直接走纯客户端解析，零报错！
        }
      }

      // 若本地代理仅回退到 tab-capture：优先按歌名匹配内置官方原唱，或升级为手机/电脑通用的官方直嵌播放器，绝不把手机端困在电脑捕获模式！
      if (data && data.mode === 'tab-capture') {
        const builtin = matchBuiltinOfficialSong(`${rawUrl} ${data.title || ''}`);
        if (builtin) {
          data = {
            ...data,
            platform: builtin.bvid ? 'bilibili' : 'netease',
            mode: builtin.bvid ? 'embed-bili' : 'embed-netease',
            bvid: builtin.bvid || '',
            neteaseId: builtin.neteaseId || '',
            page: 1,
            bpm: builtin.bpm,
            title: builtin.title,
            duration: builtin.duration || 215,
            embedUrl: builtin.bvid
              ? buildBiliEmbedUrl({ bvid: builtin.bvid, autoplay: true })
              : buildNeteaseEmbedUrl(builtin.neteaseId, true),
            note: `已从分享文案自动命中官方原唱「${builtin.title}」，手机/电脑直接开播！`,
          };
        } else if (data.bvid) {
          data = {
            ...data,
            mode: 'embed-bili',
            embedUrl: buildBiliEmbedUrl({ bvid: data.bvid, page: data.page || 1, autoplay: true }),
            note: '已启用 B站官方 HTML5 直嵌播放器（手机/电脑全端零风控有声播放！）',
          };
        } else if (!canTabCapture || /b23\.tv/i.test(rawUrl)) {
          data = parseExternalMediaClientSide(rawUrl) || {
            ...data,
            mode: 'bg-sync',
            note: '已为您识别团体并开启「🎧 后台听歌节拍同步模式」！（支持复制带 BV 号链接手机直连）',
          };
        }
      }

      if (!data || !data.ok) {
        data = parseExternalMediaClientSide(rawUrl);
      }

      if (!data || !data.ok) {
        showToast('⚠ 未识别到有效链接：请粘贴 B站 BV/b23.tv、网易云音乐、QQ音乐、微博或 MP4/MP3 链接');
        return false;
      }

      if (data.bpm) {
        setConfig((prev) => ({ ...prev, localBpm: data.bpm }));
      }

      const record = { ...data, id: `ext-${Date.now()}` };
      if (localMedia?.url) URL.revokeObjectURL(localMedia.url);
      setLocalMedia(null);
      setExternalVideo(record);
      setSavedExternalVideos(storage.saveExternalVideo(record));

      // 自动识别链接/标题/B站标签中的中国地偶团体，并同步官方微博成员名单与应援色到 3D 舞台！
      let matched = matchCnIdolGroupFromSignals(
        {
          title: record.title,
          tags: record.tags || [],
          rawText: rawUrl,
          url: record.sourceUrl,
        },
        customIdolGroups
      );

      // 若本地 14 团官博资料库未命中，再尝试用视频标签或【团名】在线检索公开中国偶像资料库
      if (!matched) {
        const candidates = [
          rawUrl.match(/【([^】]{2,20})】/)?.[1],
          ...(record.tags || []).filter((t) => t.length >= 2 && t.length <= 20 && !/地偶|偶像|live|直拍|饭拍|现场|音乐|舞蹈|女团|舞台/i.test(t)),
        ].filter(Boolean);
        for (const cand of candidates.slice(0, 3)) {
          try {
            const r = await fetch(`/api/lookup-idol-group?q=${encodeURIComponent(cand)}`);
            if (r.ok) {
              const j = await r.json();
              if (j?.ok && j.group) {
                setCustomIdolGroups(storage.saveCustomIdolGroup(j.group));
                matched = { group: j.group, matchedKey: cand };
                break;
              }
            }
          } catch {
            // ignore network error
          }
        }
      }

      if (matched?.group) {
        const g = matched.group;
        setRecognizedGroupInfo({
          group: g,
          matchedKey: matched.matchedKey,
          tags: record.tags || [],
        });
        setConfig((prev) => ({
          ...prev,
          groupId: g.id,
          oshiId: g.members[0]?.id || prev.oshiId,
          penlightColor: g.members[0]?.color || prev.penlightColor,
          customOshiName: '',
        }));
        showToast(`🎤 已识别团体「${g.name}」(${g.weiboHandle})，已同步 ${g.members.length} 名成员与官方应援色到 3D 舞台！`);
      } else {
        setRecognizedGroupInfo({
          group: null,
          unmatchedTitle: record.title,
          tags: record.tags || [],
        });
        if (record.mode === 'tab-capture') {
          showToast('💡 电脑端请点「打开原视频」后点「捕获标签页直投 3D 巨幕」即可原画无遮挡播放！');
        } else if (record.mode === 'embed-bili') {
          showToast(`📺 已直连 B站官方播放器（手机/电脑通用）：${record.title}`);
        } else if (record.mode === 'embed-netease') {
          showToast(`🎵 已直连网易云官方原唱播放器（手机/电脑通用）：${record.title}`);
        } else if (record.mode === 'b23-pending') {
          showToast('📱 已识别 b23.tv 分享！点「打开原视频」复制地址栏 BV 号粘贴即可手机端秒播！');
        } else if (record.mode === 'bg-sync') {
          showToast(`🎧 已切换后台听歌同步模式：${record.title}`);
        } else {
          showToast(`📺 已直连原生 3D 巨幕视频：${record.title}`);
        }
      }
      return true;
    } catch {
      showToast('⚠ 链接解析异常，建议直接用「捕获标签页直投 3D 巨幕」全平台通吃！');
      return false;
    }
  };

  const handleApplyWeiboGroup = (group) => {
    if (!group || !group.members?.length) return;
    if (group.id.startsWith('cn-custom-')) {
      setCustomIdolGroups(storage.saveCustomIdolGroup(group));
    }
    setRecognizedGroupInfo({ group, matchedKey: group.name, tags: [] });
    setConfig((prev) => ({
      ...prev,
      groupId: group.id,
      oshiId: group.members[0].id,
      penlightColor: group.members[0].color,
      customOshiName: '',
    }));
    showToast(`✨ 已将「${group.name}」(${group.members.length}人 · 官方应援色) 同步到 3D 舞台！`);
  };

  const handleClearExternalVideo = () => {
    setExternalVideo(null);
    engineRef.current?.setLocalVideoElement(null);
  };

  // 场内切换 B站/直链/本地视频暂停与继续
  const handleToggleStageVideoPlay = () => {
    const el = localMediaElRef.current;
    if (!el) return;
    if (el.paused) {
      audioEngine.ensureContext();
      el.play().catch(() => {});
      setVideoPaused(false);
    } else {
      el.pause();
      setVideoPaused(true);
    }
  };

  // 拍摄直拍照片并存入相册
  const handleTakePhoto = () => {
    const dataUrl = engineRef.current?.capturePhoto(true);
    if (!dataUrl) return;
    audioEngine.playSfx('shutter');
    setFlashVisible(true);
    window.setTimeout(() => setFlashVisible(false), 280);

    const now = new Date();
    const dateStr = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')}`;
    const item = {
      id: `photo-${Date.now()}`,
      dataUrl,
      title: `${selectedGroup.name} · ${camParams.zoom.toFixed(1)}x直拍`,
      venueName: selectedVenue.shortName,
      dateStr,
    };
    setPhotos(storage.addPhoto(item));
    showToast('📸 直拍照片已保存至本地相册！');
  };

  return (
    <>
      {/* 隐藏的标签页实时捕获 <video> 元素（实时作为真 3D VideoTexture 贴在舞台主巨幕，绝不遮挡 3D 偶像！） */}
      <video ref={captureVideoElRef} playsInline muted style={{ display: 'none' }} />

      {/* 隐藏的本地/B站代理/直链音视频元素（原生 WebGL VideoTexture 贴在 3D 舞台大屏，3D 偶像立体站立在前方！） */}
      {(localMedia || (externalVideo && (externalVideo.mode === 'video' || externalVideo.mode === 'audio'))) &&
        ((localMedia ? localMedia.isVideo : externalVideo.mode === 'video') ? (
          <video
            ref={localMediaElRef}
            src={localMedia ? localMedia.url : externalVideo.embedUrl}
            playsInline
            preload="auto"
            crossOrigin="anonymous"
            style={{ display: 'none' }}
            onLoadedMetadata={(e) => {
              const dur = e.currentTarget.duration;
              if (dur && Number.isFinite(dur)) {
                if (localMedia) setLocalMedia((prev) => (prev ? { ...prev, duration: Math.round(dur) } : prev));
                else setExternalVideo((prev) => (prev ? { ...prev, duration: Math.round(dur) } : prev));
              }
            }}
            onError={() => {
              showToast('⚠ 直链视频载入受限，可切官方直嵌或导入本地 MP4 文件！');
            }}
          />
        ) : (
          <audio
            ref={localMediaElRef}
            src={localMedia ? localMedia.url : externalVideo.embedUrl}
            style={{ display: 'none' }}
            onLoadedMetadata={(e) => {
              const dur = e.currentTarget.duration;
              if (dur && Number.isFinite(dur)) {
                if (localMedia) setLocalMedia((prev) => (prev ? { ...prev, duration: Math.round(dur) } : prev));
                else setExternalVideo((prev) => (prev ? { ...prev, duration: Math.round(dur) } : prev));
              }
            }}
          />
        ))}

      {/* 全屏常驻 3D 舞台画布（原生 WebGL 渲染 + 捕获标签页直贴真 3D LED 大屏，零抖动不遮挡 3D 偶像！） */}
      <div
        ref={viewportRef}
        className="stage-viewport"
        onPointerDown={(e) => {
          if (phase !== 'live' && phase !== 'se') return;
          if (pointerLookRef.current.active) return;
          pointerLookRef.current = { active: true, id: e.pointerId, x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          if (!pointerLookRef.current.active || pointerLookRef.current.id !== e.pointerId) return;
          const dx = e.clientX - pointerLookRef.current.x;
          const dy = e.clientY - pointerLookRef.current.y;
          pointerLookRef.current.x = e.clientX;
          pointerLookRef.current.y = e.clientY;
          engineRef.current?.addLookDelta(dx, dy);
        }}
        onPointerUp={(e) => {
          if (pointerLookRef.current.id === e.pointerId) {
            pointerLookRef.current.active = false;
            pointerLookRef.current.id = null;
          }
        }}
        onPointerCancel={(e) => {
          if (pointerLookRef.current.id === e.pointerId) {
            pointerLookRef.current.active = false;
            pointerLookRef.current.id = null;
          }
        }}
      />

      {/* 1. 大厅筹备界面 */}
      {phase === 'lobby' && (
        <LobbyModal
          config={config}
          setConfig={setConfig}
          favorites={favorites}
          onToggleFavorite={(sid) => setFavorites(storage.toggleFavorite(sid))}
          previewingSongId={previewingSongId}
          onTogglePreviewSong={(song) => {
            if (previewingSongId === song.id) {
              audioEngine.stopAll();
              setPreviewingSongId(null);
            } else {
              audioEngine.previewSong(song);
              setPreviewingSongId(song.id);
              showToast(`🎵 正在试听：${song.title} (${song.bpm} BPM)`);
            }
          }}
          onOpenEntry={() => {
            if (previewingSongId) {
              audioEngine.stopAll();
              setPreviewingSongId(null);
            }
            audioEngine.unlock();
            setPhase('entry');
          }}
          onOpenGuide={() => setActiveModal('guide')}
          onOpenHistory={() => setActiveModal('history')}
          onOpenChekis={() => setActiveModal('chekis')}
          onOpenPhotos={() => setActiveModal('photos')}
          localMedia={localMedia}
          onUploadLocalMedia={handleUploadLocalMedia}
          onClearLocalMedia={handleClearLocalMedia}
          externalVideo={externalVideo}
          savedExternalVideos={savedExternalVideos}
          audioSourcePref={audioSourcePref}
          onChangeAudioSourcePref={setAudioSourcePref}
          allGroups={allGroups}
          customIdolGroups={customIdolGroups}
          recognizedGroupInfo={recognizedGroupInfo}
          onApplyWeiboGroup={handleApplyWeiboGroup}
          onDeleteCustomGroup={(id) => {
            setCustomIdolGroups(storage.deleteCustomIdolGroup(id));
            if (config.groupId === id) {
              setConfig((prev) => ({ ...prev, groupId: GROUPS[0].id, oshiId: GROUPS[0].members[0].id, penlightColor: GROUPS[0].members[0].color }));
            }
          }}
          tabCaptureActive={tabCaptureActive}
          onStartTabCapture={handleStartTabCapture}
          onStopTabCapture={handleStopTabCapture}
          onImportExternalUrl={handleImportExternalUrl}
          onSelectSavedExternalVideo={(v) => {
            setLocalMedia(null);
            // 兼容旧版收藏中遗留记录：自动升级为手机/电脑全通的 B站/网易云官方直嵌播放器！
            const upgraded =
              (v.mode === 'iframe' || v.mode === 'tab-capture') && v.bvid
                ? {
                    ...v,
                    mode: 'embed-bili',
                    embedUrl: buildBiliEmbedUrl({ bvid: v.bvid, page: v.page || 1, autoplay: true }),
                    note: '已自动升级为 B站官方 HTML5 直嵌播放器（手机/电脑全端通用！）',
                  }
                : v.neteaseId && v.mode !== 'embed-netease'
                ? {
                    ...v,
                    mode: 'embed-netease',
                    embedUrl: buildNeteaseEmbedUrl(v.neteaseId, true),
                    note: '已切换网易云音乐官方外链播放器（手机/电脑全端通用！）',
                  }
                : v;
            setExternalVideo(upgraded);
            showToast(`📺 已切换外部音源：${upgraded.title}`);
          }}
          onDeleteSavedExternalVideo={(id) => setSavedExternalVideos(storage.deleteExternalVideo(id))}
          onClearExternalVideo={handleClearExternalVideo}
          crowdPrefs={crowdPrefs}
          onUpdateCrowdPrefs={(patch) => setCrowdPrefs((prev) => ({ ...prev, ...patch }))}
          lastSummary={lastSummary}
        />
      )}

      {/* 2. 入场站位选择弹窗 */}
      {phase === 'entry' && (
        <EntryModal
          config={config}
          setConfig={setConfig}
          onBack={() => setPhase('lobby')}
          onStartLive={handleStartLive}
        />
      )}

      {/* 3. Live 现场界面 (SE / Live / Finale) */}
      {(phase === 'se' || phase === 'live' || phase === 'finale') && (
        <LiveHUD
          phase={phase}
          config={config}
          venue={selectedVenue}
          area={selectedArea}
          group={selectedGroup}
          oshiMember={oshiMember}
          currentSong={currentSong}
          songIndex={songIndex}
          totalSongs={activeSetlistSongs.length}
          hudState={hudState}
          masaiUi={masaiUi}
          activeResBanner={activeResBanner}
          crowdEventLabel={crowdEventLabel}
          crowdShouts={crowdShouts}
          activeFloorEvent={activeFloorEvent}
          onSkipSE={() => startSongAtIndex(0)}
          onAction={handleAction}
          onMasaiCommand={handleMasaiCommand}
          onCycleOshi={handleCycleOshi}
          hasStageVideo={Boolean((externalVideo && externalVideo.mode === 'video') || localMedia?.isVideo)}
          stageDockSource={stageDockSource}
          audioSourcePref={audioSourcePref}
          onSwitchAudioSource={handleSwitchAudioSource}
          onLiveTapBpm={handleLiveTapBpm}
          uoSpinActive={uoSpinActive}
          onUoSpin={handleUoSpin}
          onAddCirclePeople={handleAddCirclePeople}
          videoPaused={videoPaused}
          onToggleStageVideoPlay={handleToggleStageVideoPlay}
          showStageIdols={showStageIdols}
          onToggleStageIdols={() => {
            setShowStageIdols((v) => {
              showToast(!v ? '👤 已显示舞台 3D 偶像（立体站立于大屏前方）' : '📺 已隐藏 3D 偶像（纯净观赏大屏现场视频）');
              return !v;
            });
          }}
          tabCaptureActive={tabCaptureActive}
          onStartTabCapture={handleStartTabCapture}
          onStopTabCapture={handleStopTabCapture}
          autoCamPrefs={autoCamPrefs}
          onUpdateAutoCamPrefs={(patch) => setAutoCamPrefs((prev) => ({ ...prev, ...patch }))}
          masaiJumpPower={masaiJumpPower}
          onChangeMasaiJumpPower={setMasaiJumpPower}
          sustainedMotion={sustainedMotion}
          onCancelSustainedMotion={() => {
            setSustainedMotion(null);
            engineRef.current?.setSustainedMotion(null);
            showToast('✦ 已取消当前保持动作');
          }}
          ochisabiOn={sustainedMotion === 'ochisabi'}
          kobushiOn={sustainedMotion === 'ochi_kobushi'}
          audioSuspended={audioSuspended}
          onUnlockAudio={() => {
            audioEngine.unlock();
            setAudioSuspended(false);
            showToast('🔊 现场音频已恢复播放！');
          }}
          onToggleOchisabi={() => handleAction({ id: 'ochisabi', label: '✦ 落ちサビ慢挥', points: 140 })}
          onToggleKobushi={() => handleAction({ id: 'ochi_kobushi', label: '👊 拳振り下ろし', points: 210 })}
          onCavalryRespond={(role) => {
            audioEngine.playSfx('pit_roar');
            if (role === 'ride') {
              engineRef.current?.triggerAction('cavalry_ride');
              setActiveFloorEvent('cavalry');
              const tpIdx = CAMERA_MODES.findIndex((m) => m.id === 'tp');
              if (tpIdx >= 0 && camModeIdx === 0) setCamModeIdx(tpIdx);
              showToast('⚔ 升空骑上人墙！与天上 6 组 NPC 騎馬战队正面大混战！(+450)');
              pushCrowdShout('騎馬戦突撃いいい！！天上 7 騎大乱闘！！⚔');
              window.clearTimeout(window.__floorEvTimer);
              window.__floorEvTimer = window.setTimeout(() => setActiveFloorEvent(null), 9500);
            } else {
              engineRef.current?.triggerAction('compress');
              showToast('🛡 稳稳扛起队友发起骑马冲锋！(+380)');
              setActiveFloorEvent(null);
            }
            setHudState((prev) => ({ ...prev, score: prev.score + (role === 'ride' ? 450 : 380), combo: prev.combo + 2 }));
          }}
          onReverseCircle={() => {
            const nextDir = activeFloorEvent === 'circle_cw' ? 'circle_ccw' : 'circle_cw';
            setActiveFloorEvent(nextDir);
            engineRef.current?.setCrowdFormation(nextDir, 18.0);
            showToast(`⇄ 跑圈方向已反转为：${nextDir === 'circle_cw' ? '顺时针 ↻' : '逆时针 ↺'}`);
          }}
          onEndFloorEvent={() => {
            window.clearTimeout(window.__floorEvTimer);
            setActiveFloorEvent(null);
            engineRef.current?.releaseSpecialPose();
            engineRef.current?.setCrowdFormation('normal', 0);
            if (CAMERA_MODES[camModeIdxRef.current]?.id === 'circle_cam') {
              setCamModeIdx(prevCamBeforeCircleRef.current || 0);
            } else {
              setCamModeIdx(0);
            }
          }}
          crowdPrefs={crowdPrefs}
          onUpdateCrowdPrefs={(patch) => setCrowdPrefs((prev) => ({ ...prev, ...patch }))}
          onToggleUnrestricted={(val) => setConfig((prev) => ({ ...prev, unrestricted: val }))}
          securityBanner={securityBanner}
          securityQte={securityQte}
          stageDivePhase={stageDivePhase}
          onSecurityResist={handleSecurityResist}
          onTriggerStageDive={handleTriggerStageDive}
          onExitStage={handleExitStage}
          securityStrikes={securityStrikes}
          onTriggerCo2={() => {
            engineRef.current?.triggerCo2Jets();
            audioEngine.playSfx('co2');
            showToast('💨 舞台前沿 6 门高压 CO2 气柱喷射！！');
          }}
          onTriggerMonkeyRaid={() => {
            const ok = engineRef.current?.triggerMonkeyRaid();
            if (ok) showToast('🔥 已触发后区「宴 / 空」厄介冲前排！前管＆壁子迎面开肘互撞！');
            else showToast('🔥 前排正在激烈互肘混战中！');
          }}
          onTriggerChaosWave={() => {
            engineRef.current?.triggerMonkeyRaid();
            engineRef.current?.triggerMassSurf(13.0);
            engineRef.current?.triggerMassLift(11.5);
            const overviewIdx = CAMERA_MODES.findIndex((m) => m.id === 'overview');
            if (overviewIdx >= 0) setCamModeIdx(overviewIdx);
            showToast('💀 混沌修罗场全开！前管壁子＆宴/空互肘 + 安保满场狂抓 + 源源不断起飞冲浪！');
            pushCrowdShout('修罗场爆发！！前排互肘、安保狂抓、天上全在飞！！💀🌊');
          }}
          controlPrefs={controlPrefs}
          onUpdateControlPrefs={(patch) => setControlPrefs((prev) => ({ ...prev, ...patch }))}
          onCameraMotion={(cmId) => {
            engineRef.current?.triggerCameraMotion(cmId);
            if (cmId === 'cam_zoomin') {
              const nextZoom = Math.min(18, camParams.zoom + 2.5);
              setCamParams((p) => ({ ...p, zoom: nextZoom }));
              engineRef.current?.setCameraPhotoParams({ zoom: nextZoom });
            }
            audioEngine.playSfx('call');
          }}
          onQteRespond={(type) => {
            audioEngine.playSfx('qte');
            if (type === 'masai') engineRef.current?.triggerAction('masai');
            else engineRef.current?.triggerAction('penlight');
            setHudState((prev) => ({
              ...prev,
              score: prev.score + (type === 'masai' ? 650 : 500),
              combo: prev.combo + 3,
              maxCombo: Math.max(prev.maxCombo, prev.combo + 3),
            }));
            setActiveResBanner((prev) => (prev ? { ...prev, qteDone: true } : null));
          }}
          onJoystickMove={(x, y) => engineRef.current?.setMoveInput(x, y)}
          onQuickTeleport={(col, row) => {
            engineRef.current?.setGridPosition(col, row);
            showToast('已快速切换至新站位');
          }}
          onRecenter={() => engineRef.current?.recenterCamera()}
          onToggleReverse={() => engineRef.current?.toggleReverseView()}
          cameraViewMode={CAMERA_MODES[camModeIdx] || CAMERA_MODES[0]}
          onSelectCameraViewMode={(modeId) => {
            const idx = CAMERA_MODES.findIndex((m) => m.id === modeId);
            if (idx >= 0) {
              setCamModeIdx(idx);
              showToast(`🎥 切换机位：${CAMERA_MODES[idx].label}`);
            }
          }}
          onCycleCameraViewMode={() => {
            const nextIdx = (camModeIdx + 1) % CAMERA_MODES.length;
            setCamModeIdx(nextIdx);
            showToast(`🎥 切换机位：${CAMERA_MODES[nextIdx].label}`);
          }}
          dualPenlight={dualPenlight}
          onToggleDualPenlight={handleCycleHandMode}
          onTriggerConfetti={() => {
            engineRef.current?.triggerConfetti();
            audioEngine.playSfx('confetti');
            showToast('🎊 彩带与金银丝已喷射！');
          }}
          onSkipSong={() => startSongAtIndex(songIndex + 1)}
          onFinishShow={finishConcert}
          onOpenTokutenkai={() => setPhase('tokutenkai')}
          onBackToLobby={() => {
            audioEngine.stopAll();
            setCameraMode(false);
            setPhase('lobby');
          }}
          penlightOn={penlightOn}
          penlightColor={config.penlightColor}
          onTogglePenlight={() => setPenlightOn((v) => !v)}
          onChangePenlightColor={(hex) => setConfig((prev) => ({ ...prev, penlightColor: hex }))}
          muted={muted}
          onToggleMute={() => {
            const next = !muted;
            setMuted(next);
            audioEngine.setMuted(next);
          }}
          effectIntensity={config.effectIntensity}
          onChangeEffectIntensity={(val) => setConfig((prev) => ({ ...prev, effectIntensity: val }))}
          onChangeArea={(areaId) => setConfig((prev) => ({ ...prev, areaId }))}
          cameraMode={cameraMode}
          setCameraMode={setCameraMode}
          camParams={camParams}
          onUpdateCamParams={(patch) => {
            const next = { ...camParams, ...patch };
            setCamParams(next);
            engineRef.current?.setCameraPhotoParams(next);
          }}
          onTakePhoto={handleTakePhoto}
          photoCount={photos.length}
        />
      )}

      {/* 4. 特典会拍立得生成界面 */}
      {phase === 'tokutenkai' && (
        <TokutenkaiModal
          oshiMember={oshiMember}
          groupName={selectedGroup.name}
          venueName={selectedVenue.shortName}
          resCount={hudState.resCount}
          snapshotUrl={chekiSnapshot}
          onSaveCheki={(item) => {
            setChekis(storage.addCheki(item));
            showToast('💖 限定拍立得切已收入切册！');
          }}
          onOpenChekiAlbum={() => setActiveModal('chekis')}
          onFinish={() => setPhase('lobby')}
        />
      )}

      {/* 各类档案与帮助弹窗 */}
      {activeModal === 'guide' && <GuideModal onClose={() => setActiveModal(null)} />}
      {activeModal === 'history' && <HistoryModal items={history} onClose={() => setActiveModal(null)} />}
      {activeModal === 'chekis' && (
        <GalleryModal
          title="拍立得切册"
          subtitle="特典会生成的签名涂鸦拍立得切，支持一键下载高清 PNG 保存至电脑/手机。"
          items={chekis}
          onDelete={(id) => setChekis(storage.deleteCheki(id))}
          onClose={() => setActiveModal(null)}
        />
      )}
      {activeModal === 'photos' && (
        <GalleryModal
          title="现场直拍相册"
          subtitle="在演出现场使用「摄可直拍」手机拍摄的珍藏画面（最多保留最近 12 张）。"
          items={photos}
          onDelete={(id) => setPhotos(storage.deletePhoto(id))}
          onClose={() => setActiveModal(null)}
        />
      )}

      {/* 快门闪光、场馆加载指示 & 提示条 */}
      {flashVisible && <div className="camera-flash" />}
      {loadingVenueName && (
        <div
          className="toast-banner"
          style={{ top: 56, background: 'rgba(15, 23, 42, 0.92)', borderColor: '#38bdf8', color: '#e0f2fe' }}
        >
          🏗 正在载入 STARRY 实测 3D 场馆建模：{loadingVenueName}...
        </div>
      )}
      {toast && <div className="toast-banner">{toast}</div>}
    </>
  );
}
