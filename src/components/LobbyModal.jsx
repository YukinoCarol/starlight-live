import React, { useRef, useState } from 'react';
import {
  Sparkles,
  HelpCircle,
  History,
  Image as ImageIcon,
  Camera,
  Star,
  Shuffle,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Upload,
  Music,
  Film,
  Flame,
  ArrowRight,
  Sliders,
  Link2,
  Bookmark,
  MonitorPlay,
  ExternalLink,
} from 'lucide-react';
import { VENUES, GROUPS, SONGS, ENTRANCE_SES, PENLIGHT_COLORS } from '../data/liveData';
import { CN_IDOL_GROUPS, IDOL_AGENCIES, parseOfficialWeiboRosterText } from '../data/cnIdolGroupsDb';
import { supportsTabCapture } from '../utils/mediaLinkParser';

export default function LobbyModal({
  config,
  setConfig,
  favorites,
  onToggleFavorite,
  previewingSongId,
  onTogglePreviewSong,
  onOpenEntry,
  onOpenGuide,
  onOpenHistory,
  onOpenChekis,
  onOpenPhotos,
  localMedia,
  onUploadLocalMedia,
  onClearLocalMedia,
  externalVideo,
  savedExternalVideos,
  audioSourcePref = 'official',
  onChangeAudioSourcePref,
  allGroups,
  customIdolGroups,
  recognizedGroupInfo,
  onApplyWeiboGroup,
  onDeleteCustomGroup,
  tabCaptureActive,
  onStartTabCapture,
  onStopTabCapture,
  onImportExternalUrl,
  onSelectSavedExternalVideo,
  onDeleteSavedExternalVideo,
  onClearExternalVideo,
  crowdPrefs,
  onUpdateCrowdPrefs,
  lastSummary,
}) {
  const [groupFilter, setGroupFilter] = useState('all');
  const [onlyFavs, setOnlyFavs] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [tapTimes, setTapTimes] = useState([]);
  const [urlInput, setUrlInput] = useState('');
  const [resolvingUrl, setResolvingUrl] = useState(false);
  const [agencyFilter, setAgencyFilter] = useState('all');
  const [showWeiboParser, setShowWeiboParser] = useState(false);
  const [weiboGroupName, setWeiboGroupName] = useState('');
  const [weiboHandleInput, setWeiboHandleInput] = useState('');
  const [weiboRosterText, setWeiboRosterText] = useState('');
  const fileInputRef = useRef(null);
  const canTabCapture = supportsTabCapture();
  const officialSongsCount = SONGS.filter((s) => s.bvid || s.neteaseId).length;

  const groupPool = allGroups && allGroups.length ? allGroups : GROUPS;
  const selectedVenue = VENUES.find((v) => v.id === config.venueId) || VENUES[0];
  const selectedGroup = groupPool.find((g) => g.id === config.groupId) || groupPool[0];
  const selectedArea = selectedVenue.areas.find((a) => a.id === config.areaId) || selectedVenue.areas[0];

  const visibleSongs = SONGS.filter((s) => {
    if (onlyFavs && !favorites.includes(s.id)) return false;
    if (groupFilter !== 'all' && s.groupId !== groupFilter) return false;
    return true;
  });

  // 预设：一键切换“高燃无限制拼盘专场”（上海 MAO + 究極Ultima + 真实燃曲歌单）
  const applyPreset = (presetMode) => {
    if (presetMode === 'hype') {
      setConfig((prev) => ({
        ...prev,
        livePreset: 'hype',
        venueId: 'shanghai-mao',
        areaId: 'floor',
        groupId: 'cn-ultima',
        oshiId: 'ult-1',
        penlightColor: '#2563eb',
        setlist: ['song-ult-1', 'song-vtx-3', 'song-lps-5'],
        unrestricted: true,
        resMode: 'guaranteed',
        seId: 'se-royal',
        effectIntensity: 1.35,
      }));
      setGroupFilter('all');
    } else {
      setConfig((prev) => ({ ...prev, livePreset: 'free' }));
    }
  };

  const handleSelectVenue = (venue) => {
    setConfig((prev) => ({
      ...prev,
      venueId: venue.id,
      areaId: venue.areas[0].id,
    }));
  };

  const handleSelectGroup = (group) => {
    const hasOwnSongs = SONGS.some((s) => s.groupId === group.id);
    setGroupFilter(hasOwnSongs ? group.id : 'all');
    const firstSong = SONGS.find((s) => s.groupId === group.id);
    setConfig((prev) => ({
      ...prev,
      groupId: group.id,
      oshiId: group.members[0].id,
      penlightColor: group.members[0].color,
      customOshiName: '',
      setlist: firstSong ? [firstSong.id] : prev.setlist,
    }));
  };

  const addToSetlist = (songId) => {
    if (externalVideo) onClearExternalVideo?.();
    if (localMedia) onClearLocalMedia?.();
    setConfig((prev) => ({
      ...prev,
      setlist: prev.setlist.includes(songId) ? prev.setlist : [...prev.setlist, songId],
    }));
  };

  const selectSingleSong = (songId) => {
    if (externalVideo) onClearExternalVideo?.();
    if (localMedia) onClearLocalMedia?.();
    setConfig((prev) => ({
      ...prev,
      setlist: [songId],
    }));
  };

  const moveSetlist = (idx, dir) => {
    setConfig((prev) => {
      const arr = [...prev.setlist];
      const nextIdx = idx + dir;
      if (nextIdx < 0 || nextIdx >= arr.length) return prev;
      [arr[idx], arr[nextIdx]] = [arr[nextIdx], arr[idx]];
      return { ...prev, setlist: arr };
    });
  };

  const removeSetlist = (idx) => {
    setConfig((prev) => {
      const next = prev.setlist.filter((_, i) => i !== idx);
      return { ...prev, setlist: next.length ? next : [SONGS[0].id] };
    });
  };

  const randomSong = () => {
    const pool = visibleSongs.length ? visibleSongs : SONGS;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    selectSingleSong(pick.id);
  };

  // 手动打拍测速 (Tap BPM) — 为本地导入音乐快速对齐鼓点
  const handleTapBpm = () => {
    const now = performance.now();
    const recent = [...tapTimes, now].filter((t) => now - t < 4000).slice(-6);
    setTapTimes(recent);
    if (recent.length >= 2) {
      const diffs = [];
      for (let i = 1; i < recent.length; i++) diffs.push(recent[i] - recent[i - 1]);
      const avgMs = diffs.reduce((a, b) => a + b, 0) / diffs.length;
      const bpm = Math.round(Math.max(80, Math.min(220, 60000 / avgMs)));
      setConfig((prev) => ({ ...prev, localBpm: bpm }));
    }
  };

  return (
    <div className="overlay-backdrop">
      <div className="lobby-shell">
        {/* 顶部标题栏 */}
        <div className="lobby-header">
          <div>
            <div className="brand-kicker">IMMERSIVE 3D IDOL LIVE · 本地中文改造版</div>
            <h1 className="brand-title">
              {lastSummary ? 'LIVE FINISH · 再来一场？' : '星光现场 STARLIGHT LIVE.'}
            </h1>
          </div>
          <div className="pill-row">
            <button className="btn btn-sm" onClick={onOpenGuide}>
              <HelpCircle size={15} /> 玩法指南
            </button>
            <button className="btn btn-sm" onClick={onOpenHistory}>
              <History size={15} /> 演出历史
            </button>
            <button className="btn btn-sm" onClick={onOpenChekis}>
              <ImageIcon size={15} /> 切册
            </button>
            <button className="btn btn-sm" onClick={onOpenPhotos}>
              <Camera size={15} /> 直拍相册
            </button>
          </div>
        </div>

        {/* 主配置内容滚动区 */}
        <div className="lobby-body">
          {/* 01 模式预设 & 客制化观众应援疯狂力度（安保 / 前管壁子 / 后区猴子） */}
          <div className="section-card">
            <div className="section-head">
              <div>
                <span className="section-num">01 / LIVE MODE & CROWD ECOLOGY</span>
                <span className="section-title">演出规制与观众生态客制化</span>
              </div>
              <div className="pill-row">
                <button
                  className={`btn btn-sm ${config.unrestricted ? 'btn-active' : ''}`}
                  style={{ borderColor: config.unrestricted ? '#4ade80' : undefined }}
                  onClick={() => setConfig((prev) => ({ ...prev, unrestricted: true }))}
                >
                  無規制 LIVE
                </button>
                <button
                  className={`btn btn-sm ${!config.unrestricted ? 'btn-active' : ''}`}
                  style={{ borderColor: !config.unrestricted ? '#38bdf8' : undefined }}
                  onClick={() => setConfig((prev) => ({ ...prev, unrestricted: false }))}
                >
                  規制 LIVE（起飞冲浪会被黑衣安保抓捕！）
                </button>
              </div>
            </div>
            <div className="pill-row" style={{ marginBottom: 12 }}>
              <button
                className={`btn btn-sm ${config.livePreset === 'free' ? 'btn-active' : ''}`}
                onClick={() => applyPreset('free')}
              >
                <Sparkles size={14} /> 自由定制场
              </button>
              <button
                className={`btn btn-sm ${config.livePreset === 'hype' ? 'btn-active' : ''}`}
                onClick={() => applyPreset('hype')}
              >
                <Flame size={14} /> 满员无限制拼盘
              </button>
              <button
                className="btn btn-sm"
                style={{ borderColor: '#f43f5e', color: '#fecdd3' }}
                onClick={() => {
                  setConfig((prev) => ({ ...prev, unrestricted: false }));
                  onUpdateCrowdPrefs?.({ securityLevel: 2, managerAttitude: 3, monkeyCraziness: 3 });
                }}
              >
                🔥 混沌规制修罗场（前管壁子互肘＋安保抓不完的宴/空冲浪潮！）
              </button>
              <button
                className="btn btn-sm"
                style={{ borderColor: '#f97316', color: '#fed7aa' }}
                onClick={() => {
                  setConfig((prev) => ({ ...prev, unrestricted: true }));
                  onUpdateCrowdPrefs?.({ securityLevel: 0, managerAttitude: 3, monkeyCraziness: 3 });
                }}
              >
                💀 无规制地狱场（全员放飞·前管死守）
              </button>
            </div>

            {crowdPrefs && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: 10,
                  padding: '10px 12px',
                  borderRadius: 12,
                  background: 'rgba(10, 11, 26, 0.72)',
                  border: '1px solid rgba(168, 85, 247, 0.3)',
                }}
              >
                {/* 1. 场内规制安保力度（1~4 级分点说明） */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: '#fca5a5' }}>
                    🛡 安保规制力度：{['1. 放任不管', '2. 温和劝阻', '3. 严管抓捕', '4. 铁腕清场'][crowdPrefs.securityLevel ?? 2]}
                  </div>
                  <div className="pill-row">
                    {[0, 1, 2, 3].map((lv) => (
                      <button
                        key={lv}
                        className={`btn btn-sm ${(crowdPrefs.securityLevel ?? 2) === lv ? 'btn-active' : ''}`}
                        style={{ padding: '3px 8px', fontSize: 11 }}
                        onClick={() => onUpdateCrowdPrefs?.({ securityLevel: lv })}
                      >
                        {lv + 1}. {['放任', '温和', '严管', '铁腕'][lv]}
                      </button>
                    ))}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2.5, fontSize: 10.5, lineHeight: 1.4, color: '#94a3b8' }}>
                    {[
                      '1. 放任：0 名安保，全场无规制抓捕',
                      '2. 温和：2 名安保，规制场违规先警告 1 次、再犯架出场',
                      '3. 严管：4 名安保走道巡逻，抓捕起飞/冲浪（全员冲浪会管不过来）',
                      '4. 铁腕：6 名安保高敏盯防，规制场初犯零警告直接秒抓架离',
                    ].map((desc, i) => (
                      <div
                        key={i}
                        style={{
                          color: (crowdPrefs.securityLevel ?? 2) === i ? '#fecaca' : '#94a3b8',
                          fontWeight: (crowdPrefs.securityLevel ?? 2) === i ? 700 : 400,
                        }}
                      >
                        {desc}
                      </div>
                    ))}
                  </div>
                </div>

                {/* 2. 最前管理 & 壁子态度（1~4 级分点说明） */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: '#fde047' }}>
                    💢 最前管理＆壁子：{['1. 佛系和平', '2. 常规护杆', '3. 凶狠(5壁子)', '4. 死守(10壁子)'][crowdPrefs.managerAttitude ?? 2]}
                  </div>
                  <div className="pill-row">
                    {[0, 1, 2, 3].map((lv) => (
                      <button
                        key={lv}
                        className={`btn btn-sm ${(crowdPrefs.managerAttitude ?? 2) === lv ? 'btn-active' : ''}`}
                        style={{ padding: '3px 8px', fontSize: 11 }}
                        onClick={() => onUpdateCrowdPrefs?.({ managerAttitude: lv })}
                      >
                        {lv + 1}. {['佛系', '常规', '凶狠', '死守'][lv]}
                      </button>
                    ))}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2.5, fontSize: 10.5, lineHeight: 1.4, color: '#94a3b8' }}>
                    {[
                      '1. 佛系：0 名壁子，前管和平看演，不肘击玩家（入场杆位永不被肘）',
                      '2. 常规：0 名壁子，前管平日交替/副歌集体马赛；碰别人杆会被肘骂',
                      '3. 凶狠：5 名壁子后排护杆，拦截冲排与起飞底座（需按 B 指挥底座开肘）',
                      '4. 死守：10 名壁子紧贴护管，拦截一切冲排/起飞底座，硬顶将被肘翻坠落',
                    ].map((desc, i) => (
                      <div
                        key={i}
                        style={{
                          color: (crowdPrefs.managerAttitude ?? 2) === i ? '#fef08a' : '#94a3b8',
                          fontWeight: (crowdPrefs.managerAttitude ?? 2) === i ? 700 : 400,
                        }}
                      >
                        {desc}
                      </div>
                    ))}
                  </div>
                </div>

                {/* 3. 后区「宴 / 空」猴子疯狂度（1~4 级分点说明） */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: '#fdba74' }}>
                    🔥 后区「宴/空」猴子：{['1. 乖巧打Call', '2. 活跃应援', '3. 暴走冲浪', '4. 地狱厄介'][crowdPrefs.monkeyCraziness ?? 2]}
                  </div>
                  <div className="pill-row">
                    {[0, 1, 2, 3].map((lv) => (
                      <button
                        key={lv}
                        className={`btn btn-sm ${(crowdPrefs.monkeyCraziness ?? 2) === lv ? 'btn-active' : ''}`}
                        style={{ padding: '3px 8px', fontSize: 11 }}
                        onClick={() => onUpdateCrowdPrefs?.({ monkeyCraziness: lv })}
                      >
                        {lv + 1}. {['乖巧', '活跃', '暴走', '地狱'][lv]}
                      </button>
                    ))}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2.5, fontSize: 10.5, lineHeight: 1.4, color: '#94a3b8' }}>
                    {[
                      '1. 乖巧：老实跟节奏挥棒/振りコピ，不开圈不冲前排',
                      '2. 活跃：副歌积极推しジャン/二步跳，偶发小规模起飞与冲浪',
                      '3. 暴走：高频开圈/冲浪/多点起飞/压缩，往前冲排时与壁子互肘',
                      '4. 地狱：满场 UO 转圈/冲浪潮/全体起飞，压缩与起飞冲前触发互肘及底座被肘坠落',
                    ].map((desc, i) => (
                      <div
                        key={i}
                        style={{
                          color: (crowdPrefs.monkeyCraziness ?? 2) === i ? '#fed7aa' : '#94a3b8',
                          fontWeight: (crowdPrefs.monkeyCraziness ?? 2) === i ? 700 : 400,
                        }}
                      >
                        {desc}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 02 场馆与观演区域 */}
          <div className="section-card">
            <div className="section-head">
              <div>
                <span className="section-num">02 / VENUE</span>
                <span className="section-title">场馆与观演区域</span>
              </div>
              <span style={{ fontSize: 12, color: '#f472b6', fontWeight: 700 }}>
                满员容量 · {selectedVenue.capacity.toLocaleString()} 人
              </span>
            </div>
            <div className="venue-grid">
              {VENUES.map((v) => (
                <button
                  key={v.id}
                  className={`venue-card ${config.venueId === v.id ? 'active' : ''}`}
                  onClick={() => handleSelectVenue(v)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                    <span style={{ fontWeight: 800, fontSize: 13 }}>{v.shortName}</span>
                    {v.badge && (
                      <span
                        style={{
                          fontSize: 9.5,
                          fontWeight: 900,
                          padding: '1px 5px',
                          borderRadius: 5,
                          background: 'rgba(56, 189, 248, 0.2)',
                          color: '#7dd3fc',
                          border: '1px solid rgba(56, 189, 248, 0.45)',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {v.badge}
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 4 }}>{v.subtitle}</div>
                  <div style={{ fontSize: 11, color: v.accent, marginTop: 6, fontWeight: 700 }}>
                    {v.capacity.toLocaleString()} 人 · {v.areas.length > 1 ? `${v.areas.length}层区` : '全地面'}
                  </div>
                </button>
              ))}
            </div>
            {selectedVenue.areas.length > 1 && (
              <div className="pill-row" style={{ marginTop: 12 }}>
                <span style={{ fontSize: 12, color: '#94a3b8', alignSelf: 'center' }}>观演区域：</span>
                {selectedVenue.areas.map((area) => (
                  <button
                    key={area.id}
                    className={`btn btn-sm ${config.areaId === area.id ? 'btn-active' : ''}`}
                    onClick={() => setConfig((prev) => ({ ...prev, areaId: area.id }))}
                  >
                    {area.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 03 团体、歌单 & 本地音视频导入 */}
          <div className="section-card">
            <div className="section-head">
              <div>
                <span className="section-num">03 / GROUP & SETLIST</span>
                <span className="section-title">演出团体、歌单与本地音源</span>
              </div>
              <div className="pill-row">
                <button
                  className={`btn btn-sm ${onlyFavs ? 'btn-active' : ''}`}
                  onClick={() => setOnlyFavs((v) => !v)}
                >
                  <Star size={13} /> 仅看收藏
                </button>
                <button className="btn btn-sm" onClick={randomSong}>
                  <Shuffle size={13} /> 随机选曲
                </button>
              </div>
            </div>

            {/* 真实中国地偶事务所与官方微博资料库（已移除所有虚构团体，仅保留真实存在的团体与原唱曲目） */}
            <div
              style={{
                marginBottom: 12,
                padding: '9px 11px',
                borderRadius: 10,
                background: 'rgba(15, 23, 42, 0.58)',
                border: '1px solid rgba(244, 114, 182, 0.34)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                <span style={{ fontSize: 11.5, fontWeight: 800, color: '#f9a8d4' }}>
                  🎤 真实中国地偶事务所与官博资料库（共 {CN_IDOL_GROUPS.length + (customIdolGroups?.length || 0)} 团 · 选团自动同步成员/应援色与原唱曲）：
                </span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    className={`btn btn-sm ${groupFilter === 'all' ? 'btn-active' : ''}`}
                    style={{ padding: '2px 8px', fontSize: 11 }}
                    onClick={() => setGroupFilter('all')}
                  >
                    全部原唱曲 ({SONGS.length})
                  </button>
                  <button
                    className="btn btn-sm"
                    style={{ padding: '2px 8px', fontSize: 11 }}
                    onClick={() => setShowWeiboParser((v) => !v)}
                  >
                    {showWeiboParser ? '收起官博文案解析 ▴' : '＋ 粘贴官博文案导入新团'}
                  </button>
                </div>
              </div>
              {/* 事务所快速筛选标签：STAR/STARRY、究极事务所、MOMENTIA、绮丽偶像日、真实文化等 */}
              <div className="pill-row" style={{ marginBottom: 8 }}>
                {IDOL_AGENCIES.map((ag) => {
                  const poolAll = [...CN_IDOL_GROUPS, ...(customIdolGroups || [])];
                  const cnt = ag.id === 'all' ? poolAll.length : poolAll.filter((g) => (g.agencyId || 'other') === ag.id).length;
                  return (
                    <button
                      key={ag.id}
                      className={`btn btn-sm ${agencyFilter === ag.id ? 'btn-active' : ''}`}
                      style={{ fontSize: 11, padding: '3px 8px', borderColor: agencyFilter === ag.id ? '#38bdf8' : undefined }}
                      onClick={() => setAgencyFilter(ag.id)}
                      title={ag.weibo ? `${ag.label} · 总博 ${ag.weibo}` : ag.label}
                    >
                      {ag.label} <span style={{ opacity: 0.75, marginLeft: 3 }}>({cnt})</span>
                    </button>
                  );
                })}
              </div>
              <div className="pill-row">
                {[...CN_IDOL_GROUPS, ...(customIdolGroups || [])]
                  .filter((g) => agencyFilter === 'all' || (g.agencyId || 'other') === agencyFilter)
                  .map((g) => (
                    <button
                      key={g.id}
                      className={`btn btn-sm ${config.groupId === g.id ? 'btn-active' : ''}`}
                      style={{ fontSize: 11.5, padding: '4px 8px' }}
                      onClick={() => handleSelectGroup(g)}
                      title={`${g.agencyName || ''} · ${g.name} · ${g.weiboHandle || ''} (${g.members.length}人)`}
                    >
                      <span className="color-dot" style={{ background: g.themeColor, color: g.themeColor }} />
                      {g.name}
                      <span style={{ fontSize: 10, color: '#94a3b8', marginLeft: 3 }}>
                        {g.city || ''} · {g.members.length}人
                      </span>
                    </button>
                  ))}
              </div>

              {showWeiboParser && (
                <div
                  style={{
                    marginTop: 10,
                    padding: 10,
                    borderRadius: 8,
                    background: 'rgba(8, 10, 24, 0.85)',
                    border: '1px solid rgba(56, 189, 248, 0.4)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div style={{ fontSize: 11.5, color: '#bae6fd', fontWeight: 700 }}>
                    粘贴任意地偶官方微博的成员介绍文案（支持中文色名、#色号、❤️💙💛💚💜🩷🤍 爱心 Emoji），自动生成真实成员与应援色同步 3D 舞台：
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <input
                      type="text"
                      value={weiboGroupName}
                      onChange={(e) => setWeiboGroupName(e.target.value)}
                      placeholder="团体名称（如：StarHoney）"
                      style={{ flex: 1, minWidth: 150, padding: '6px 10px', borderRadius: 8, border: '1px solid rgba(255,255,255,0.2)', background: '#0b0e1e', color: '#fff', fontSize: 12 }}
                    />
                    <input
                      type="text"
                      value={weiboHandleInput}
                      onChange={(e) => setWeiboHandleInput(e.target.value)}
                      placeholder="官博名（选填，如：@StarHoneyOfficial）"
                      style={{ flex: 1, minWidth: 160, padding: '6px 10px', borderRadius: 8, border: '1px solid rgba(255,255,255,0.2)', background: '#0b0e1e', color: '#fff', fontSize: 12 }}
                    />
                  </div>
                  <textarea
                    rows={3}
                    value={weiboRosterText}
                    onChange={(e) => setWeiboRosterText(e.target.value)}
                    placeholder="示例：&#10;🩷恋恋 桃色  🤍梦梦 白色  🩵兔兔 水色&#10;小唯（黄色）、白泠（赤色）、理理（紫色）"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid rgba(255,255,255,0.2)', background: '#0b0e1e', color: '#fff', fontSize: 12, resize: 'vertical' }}
                  />
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                    <button
                      className="btn btn-primary btn-sm"
                      disabled={!weiboRosterText.trim()}
                      onClick={() => {
                        const parsed = parseOfficialWeiboRosterText(weiboGroupName, weiboRosterText, weiboHandleInput);
                        if (parsed) {
                          onApplyWeiboGroup?.(parsed);
                          setWeiboGroupName('');
                          setWeiboHandleInput('');
                          setWeiboRosterText('');
                          setShowWeiboParser(false);
                        }
                      }}
                    >
                      ✨ 解析并同步到 3D 舞台
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* 音源引擎偏好（真原唱零成本直嵌 vs 离线合成伴奏 vs 手机后台同步） */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 8,
                padding: '9px 12px',
                marginBottom: 10,
                borderRadius: 10,
                background: 'rgba(18, 22, 48, 0.85)',
                border: '1px solid rgba(56, 189, 248, 0.42)',
              }}
            >
              <div style={{ fontSize: 11.5, color: '#e0f2fe', fontWeight: 800 }}>
                🎵 内置真实地偶原唱直连（已收录 <span style={{ color: '#4ade80' }}>{officialSongsCount}</span> 首官方 B站MV / 网易云原唱，零流量成本·手机电脑通用）：
              </div>
              <div className="pill-row">
                {[
                  { id: 'official', label: '🎵 优先真原唱/MV（推荐）' },
                  { id: 'netease', label: '🔴 优先网易云原唱' },
                  { id: 'synth', label: '🎹 离线合成伴奏' },
                  { id: 'bg-sync', label: '🎧 后台听歌静音同步' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    className={`btn btn-sm ${audioSourcePref === opt.id ? 'btn-active' : ''}`}
                    style={{ fontSize: 11, padding: '3px 9px' }}
                    onClick={() => onChangeAudioSourcePref?.(opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 曲目列表 */}
            <div className="song-list scroll-thin">
              {visibleSongs.map((s) => {
                const inSetlist = config.setlist.includes(s.id);
                const isFav = favorites.includes(s.id);
                return (
                  <div
                    key={s.id}
                    className={`song-item ${inSetlist ? 'active' : ''}`}
                    onClick={() => selectSingleSong(s.id)}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'flex', alignItems: 'center', gap: 5 }}>
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.title}</span>
                      </div>
                      <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 5 }}>
                        {s.bvid && (
                          <span style={{ fontSize: 9.5, fontWeight: 900, padding: '1px 5px', borderRadius: 4, background: 'rgba(244,114,182,0.22)', color: '#f9a8d4', border: '1px solid rgba(244,114,182,0.45)' }}>
                            📺 B站MV
                          </span>
                        )}
                        {s.neteaseId && (
                          <span style={{ fontSize: 9.5, fontWeight: 900, padding: '1px 5px', borderRadius: 4, background: 'rgba(239,68,68,0.22)', color: '#fca5a5', border: '1px solid rgba(239,68,68,0.45)' }}>
                            🎵 网易云原唱
                          </span>
                        )}
                        {!s.bvid && !s.neteaseId && (
                          <span style={{ fontSize: 9.5, fontWeight: 800, padding: '1px 5px', borderRadius: 4, background: 'rgba(148,163,184,0.16)', color: '#cbd5e1' }}>
                            🎹 合成
                          </span>
                        )}
                        <span>
                          {s.category} · {s.bpm} BPM · {Math.floor(s.duration / 60)}:{String(s.duration % 60).padStart(2, '0')}
                        </span>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 4, flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
                      <button
                        className={`btn btn-sm ${previewingSongId === s.id ? 'btn-active' : ''}`}
                        title={previewingSongId === s.id ? '停止试听' : '试听该内置曲目伴奏'}
                        onClick={() => onTogglePreviewSong?.(s)}
                      >
                        {previewingSongId === s.id ? '⏹' : '▶'}
                      </button>
                      <button
                        className="btn btn-sm"
                        title="加入歌单连播"
                        onClick={() => addToSetlist(s.id)}
                      >
                        <Plus size={13} />
                      </button>
                      <button
                        className={`btn btn-sm ${isFav ? 'btn-active' : ''}`}
                        title="收藏曲目"
                        onClick={() => onToggleFavorite(s.id)}
                      >
                        <Star size={13} fill={isFav ? '#facc15' : 'none'} color={isFav ? '#facc15' : 'currentColor'} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 当前歌单队列 */}
            {!localMedia && !externalVideo && (
              <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                <div style={{ fontSize: 12, color: '#cbd5e1', marginBottom: 6, fontWeight: 700 }}>
                  当前演出歌单（共 {config.setlist.length} 首，支持多首连演）：
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {config.setlist.map((sid, idx) => {
                    const song = SONGS.find((x) => x.id === sid);
                    if (!song) return null;
                    return (
                      <div
                        key={`${sid}-${idx}`}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '6px 10px',
                          background: 'rgba(255,255,255,0.04)',
                          borderRadius: 8,
                          fontSize: 12,
                        }}
                      >
                        <span>
                          <strong style={{ color: '#f472b6', marginRight: 8 }}>M{idx + 1}</strong>
                          {song.title} <span style={{ color: '#94a3b8' }}>({song.bpm} BPM)</span>
                        </span>
                        <div style={{ display: 'flex', gap: 4 }}>
                          <button className="btn btn-sm" onClick={() => moveSetlist(idx, -1)} disabled={idx === 0}>
                            <ArrowUp size={12} />
                          </button>
                          <button className="btn btn-sm" onClick={() => moveSetlist(idx, 1)} disabled={idx === config.setlist.length - 1}>
                            <ArrowDown size={12} />
                          </button>
                          <button className="btn btn-sm" onClick={() => removeSetlist(idx)}>
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 王牌方案：电脑端标签页画面直投真 3D 巨幕（手机端浏览器不支持 getDisplayMedia，自动隐藏不误导！） */}
            {canTabCapture && (
              <div
                className="upload-zone"
                style={{
                  borderColor: tabCaptureActive ? '#4ade80' : 'rgba(56, 189, 248, 0.72)',
                  background: tabCaptureActive ? 'rgba(16, 56, 36, 0.5)' : 'rgba(12, 34, 62, 0.52)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <MonitorPlay size={22} color={tabCaptureActive ? '#4ade80' : '#38bdf8'} />
                  <div>
                    <div style={{ fontSize: 13.5, fontWeight: 900, color: tabCaptureActive ? '#bbf7d0' : '#e0f2fe' }}>
                      {tabCaptureActive
                        ? '🟢 实时标签页捕获直投中（真 3D 舞台大屏 · 零风控零黑屏！）'
                        : '💻 电脑端进阶：一键捕获浏览器标签页直投 3D 巨幕（微博 / 抖音 / 任意网页）'}
                    </div>
                    <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 2 }}>
                      电脑端另开标签页播放微博/B站视频，勾选“共享音频”即可贴到 3D 大屏；手机端请直接使用下方「全端链接直连」或上方预设原唱！
                    </div>
                  </div>
                </div>
                <div className="pill-row">
                  {tabCaptureActive ? (
                    <>
                      <button className="btn btn-sm" onClick={handleTapBpm}>
                        打拍测速 ({config.localBpm} BPM)
                      </button>
                      <button className="btn btn-sm" onClick={onStopTabCapture}>
                        停止捕获
                      </button>
                    </>
                  ) : (
                    <button className="btn btn-primary btn-sm" onClick={onStartTabCapture}>
                      <MonitorPlay size={14} /> 捕获标签页直投 3D 巨幕
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* 一键导入外部链接（手机端 & 电脑端全通！支持 B站 BV/b23.tv、网易云音乐、QQ音乐、微博、MP4/MP3直链） */}
            <div
              className="upload-zone"
              style={{
                borderColor: 'rgba(244, 114, 182, 0.58)',
                background: 'rgba(42, 16, 48, 0.42)',
                flexDirection: 'column',
                alignItems: 'stretch',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                  <Link2 size={18} color="#f472b6" />
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 800, color: '#fbcfe8' }}>
                      {externalVideo
                        ? `已载入 [${externalVideo.platform === 'bilibili' ? 'B站' : externalVideo.platform === 'netease' ? '网易云' : externalVideo.platform === 'qqmusic' ? 'QQ音乐' : externalVideo.platform === 'weibo' ? '微博' : '直链'}]：${externalVideo.title}`
                        : '📱 手机/电脑全端链接直连（B站 BV/b23.tv · 网易云音乐 · QQ音乐 · 微博 · MP4/MP3）'}
                    </div>
                    <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 2 }}>
                      {externalVideo?.note ||
                        '无需电脑捕获网页！手机直接粘贴 B站 BV 号、网易云单曲链接即可官方直嵌播放真原声，并自动识别团名同步成员应援色！'}
                    </div>
                  </div>
                </div>
                {externalVideo && (
                  <div className="pill-row">
                    {externalVideo.sourceUrl && (
                      <button
                        className="btn btn-sm"
                        onClick={() => window.open(externalVideo.sourceUrl, '_blank', 'noopener,noreferrer')}
                      >
                        <ExternalLink size={12} /> {externalVideo.mode === 'b23-pending' ? '打开获取 BV 号' : '打开原链接'}
                      </button>
                    )}
                    {canTabCapture && externalVideo.mode === 'tab-capture' && !tabCaptureActive && (
                      <button className="btn btn-primary btn-sm" onClick={onStartTabCapture}>
                        <MonitorPlay size={12} /> 捕获该标签页直投 3D 大屏
                      </button>
                    )}
                    <button className="btn btn-sm" onClick={handleTapBpm}>
                      打拍测速 ({config.localBpm} BPM)
                    </button>
                    <button className="btn btn-sm" onClick={onClearExternalVideo}>
                      取消链接
                    </button>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input
                  type="text"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  onKeyDown={async (e) => {
                    if (e.key === 'Enter' && urlInput.trim() && !resolvingUrl) {
                      setResolvingUrl(true);
                      const ok = await onImportExternalUrl(urlInput.trim());
                      if (ok) setUrlInput('');
                      setResolvingUrl(false);
                    }
                  }}
                  placeholder="粘贴 B站 BV/b23.tv / 网易云单曲链接 / QQ音乐分享文案 / MP4·MP3直链..."
                  style={{
                    flex: 1,
                    minWidth: 200,
                    padding: '8px 12px',
                    borderRadius: 10,
                    border: '1px solid rgba(244,114,182,0.45)',
                    background: 'rgba(10,10,24,0.9)',
                    color: '#fff',
                    fontSize: 12.5,
                  }}
                />
                <button
                  className="btn btn-primary btn-sm"
                  disabled={!urlInput.trim() || resolvingUrl}
                  onClick={async () => {
                    setResolvingUrl(true);
                    const ok = await onImportExternalUrl(urlInput.trim());
                    if (ok) setUrlInput('');
                    setResolvingUrl(false);
                  }}
                >
                  {resolvingUrl ? '解析中...' : '解析并直连开演'}
                </button>
              </div>

              {/* 手机端 1 键快捷试填示例，直观体验手机端链接识别 + 原唱直连！ */}
              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6, fontSize: 11, color: '#94a3b8' }}>
                <span>一键试连：</span>
                {[
                  {
                    label: '🎵 网易云·绝叫Emotion',
                    val: '分享究極Ultima的单曲《绝叫Emotion》: https://y.music.163.com/m/song?id=1901890684',
                  },
                  {
                    label: '📺 B站MV·StarHoney',
                    val: '【StarHoney】STARHONEY SYNDROME LIVE映像 https://www.bilibili.com/video/BV1X3cpzTE8U',
                  },
                  {
                    label: '🎵 网易云·碎夜瑠璃 夏夕空',
                    val: '分享碎夜瑠璃LapisLazuli的单曲《夏夕空》: https://y.music.163.com/m/song?id=3346003881',
                  },
                ].map((ex) => (
                  <button
                    key={ex.label}
                    className="btn btn-sm"
                    style={{ padding: '2px 8px', fontSize: 10.5 }}
                    onClick={async () => {
                      setResolvingUrl(true);
                      await onImportExternalUrl(ex.val);
                      setResolvingUrl(false);
                    }}
                  >
                    {ex.label}
                  </button>
                ))}
              </div>

              {/* 链接自动识别结果卡片：根据官方微博资料给出团体人物与对应应援色！ */}
              {recognizedGroupInfo && (
                <div
                  style={{
                    marginTop: 6,
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: recognizedGroupInfo.group
                      ? 'rgba(20, 48, 42, 0.55)'
                      : 'rgba(30, 27, 56, 0.6)',
                    border: `1px solid ${recognizedGroupInfo.group ? 'rgba(52, 211, 153, 0.6)' : 'rgba(148, 163, 184, 0.35)'}`,
                  }}
                >
                  {recognizedGroupInfo.group ? (
                    <>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                        <div style={{ fontSize: 12.5, fontWeight: 900, color: '#6ee7b7' }}>
                          ✓ 已识别偶像团体：{recognizedGroupInfo.group.name}
                          <span style={{ color: '#cbd5e1', fontWeight: 600, marginLeft: 8 }}>
                            官博 {recognizedGroupInfo.group.weiboHandle} · {recognizedGroupInfo.group.source}
                          </span>
                        </div>
                        <div style={{ display: 'flex', gap: 6 }}>
                          {recognizedGroupInfo.group.weiboUrl && (
                            <button
                              className="btn btn-sm"
                              style={{ padding: '2px 8px', fontSize: 11 }}
                              onClick={() => window.open(recognizedGroupInfo.group.weiboUrl, '_blank', 'noopener,noreferrer')}
                            >
                              <ExternalLink size={11} /> 查看官方微博
                            </button>
                          )}
                          <button
                            className="btn btn-sm"
                            style={{ padding: '2px 8px', fontSize: 11 }}
                            onClick={() => onApplyWeiboGroup?.(recognizedGroupInfo.group)}
                          >
                            重新同步到 3D 舞台
                          </button>
                        </div>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                        {recognizedGroupInfo.group.members.map((m) => (
                          <button
                            key={m.id}
                            onClick={() =>
                              setConfig((prev) => ({
                                ...prev,
                                groupId: recognizedGroupInfo.group.id,
                                oshiId: m.id,
                                penlightColor: m.color,
                                customOshiName: '',
                              }))
                            }
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                              padding: '4px 9px',
                              borderRadius: 99,
                              background: config.oshiId === m.id ? 'rgba(236,72,153,0.32)' : 'rgba(10,12,24,0.85)',
                              border: `1px solid ${config.oshiId === m.id ? m.color : 'rgba(255,255,255,0.18)'}`,
                              color: '#fff',
                              fontSize: 11.5,
                              cursor: 'pointer',
                            }}
                          >
                            <span
                              style={{
                                width: 10,
                                height: 10,
                                borderRadius: '50%',
                                background: m.color,
                                boxShadow: `0 0 8px ${m.color}`,
                                flexShrink: 0,
                              }}
                            />
                            <strong>{m.name}</strong>
                            <span style={{ color: '#cbd5e1', fontSize: 10.5 }}>{m.colorName}</span>
                          </button>
                        ))}
                      </div>
                    </>
                  ) : (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                      <div style={{ fontSize: 11.5, color: '#cbd5e1' }}>
                        未在链接标题/标签中自动匹配到已收录地偶团（标签：{recognizedGroupInfo.tags?.slice(0, 5).join(' / ') || '无'}）。可在上方一键选择团体，或粘贴该团官博成员文案快速解析！
                      </div>
                      <button
                        className="btn btn-sm"
                        style={{ padding: '3px 9px', fontSize: 11 }}
                        onClick={() => {
                          setWeiboGroupName(recognizedGroupInfo.unmatchedTitle?.slice(0, 14) || '');
                          setShowWeiboParser(true);
                        }}
                      >
                        粘贴官博成员介绍解析
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* 本地持久化的中国地偶外部视频收藏夹 */}
              {savedExternalVideos && savedExternalVideos.length > 0 && (
                <div style={{ marginTop: 4 }}>
                  <div style={{ fontSize: 11, color: '#f9a8d4', fontWeight: 700, marginBottom: 5, display: 'flex', alignItems: 'center', gap: 5 }}>
                    <Bookmark size={12} /> 已保存的中国地偶外部视频库（点击一键切换）：
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {savedExternalVideos.map((v) => {
                      const active = externalVideo?.sourceUrl === v.sourceUrl;
                      return (
                        <div
                          key={v.id}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            background: active ? 'rgba(236,72,153,0.32)' : 'rgba(12,12,28,0.85)',
                            border: `1px solid ${active ? '#ec4899' : 'rgba(255,255,255,0.16)'}`,
                            borderRadius: 8,
                            padding: '4px 8px',
                            fontSize: 11.5,
                          }}
                        >
                          <button
                            style={{ background: 'none', border: 0, color: '#fff', cursor: 'pointer', fontSize: 11.5, fontWeight: 700, padding: 0 }}
                            onClick={() => onSelectSavedExternalVideo(v)}
                          >
                            <span style={{ color: v.platform === 'bilibili' ? '#f472b6' : v.platform === 'weibo' ? '#fb923c' : '#38bdf8', marginRight: 5 }}>
                              [{v.platform === 'bilibili' ? 'B站' : v.platform === 'weibo' ? '微博' : '直链'}]
                            </span>
                            {v.title.slice(0, 22)}
                          </button>
                          <button
                            style={{ background: 'none', border: 0, color: '#94a3b8', cursor: 'pointer', padding: '0 2px' }}
                            title="移除收藏"
                            onClick={() => onDeleteSavedExternalVideo(v.id)}
                          >
                            ×
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* 本地改造王牌：本地 MP3/WAV/MP4 导入（无需外网！） */}
            <div className="upload-zone">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                {localMedia?.isVideo ? <Film size={20} color="#38bdf8" /> : <Music size={20} color="#38bdf8" />}
                <div>
                  <div style={{ fontSize: 13, fontWeight: 800, color: '#e0f2fe' }}>
                    {localMedia ? `已载入本地文件：${localMedia.name}` : '本地音视频直投舞台大屏（替代外网 YouTube）'}
                  </div>
                  <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>
                    {localMedia
                      ? localMedia.isVideo
                        ? 'MP4/WebM 视频将直接投射到 3D 主舞台巨幕并同步音频脉冲！'
                        : '本地音频将与 3D 实时多机位直拍舞台同步演奏！'
                      : '支持导入本地 MP3 / WAV / MP4 / WebM，断网离线也能用自己的本命曲开 Live！'}
                  </div>
                </div>
              </div>
              <div className="pill-row">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*,video/*"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onUploadLocalMedia(file);
                    e.target.value = '';
                  }}
                />
                <button className="btn btn-sm" onClick={() => fileInputRef.current?.click()}>
                  <Upload size={13} /> 导入本地 MP3 / MP4
                </button>
                {localMedia && (
                  <>
                    <button className="btn btn-sm" onClick={handleTapBpm}>
                      打拍测速 ({config.localBpm} BPM)
                    </button>
                    <button className="btn btn-sm" onClick={onClearLocalMedia}>
                      切回内置曲库
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* 04 本命推与饭撒设置 */}
          <div className="section-card">
            <div className="section-head">
              <div>
                <span className="section-num">04 / OSHI & RES</span>
                <span className="section-title">
                  本命推与饭撒营业设置
                  {selectedGroup.weiboHandle && (
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: '#6ee7b7', marginLeft: 8 }}>
                      {selectedGroup.agencyName ? `[${selectedGroup.agencyName}] ` : ''}
                      {selectedGroup.name} · 官博 {selectedGroup.weiboHandle}
                    </span>
                  )}
                </span>
              </div>
              <div className="pill-row">
                {[
                  { id: 'normal', label: '标准饭撒' },
                  { id: 'guaranteed', label: '确定爆饭撒' },
                  { id: 'rare', label: '高冷盐对应' },
                ].map((m) => (
                  <button
                    key={m.id}
                    className={`btn btn-sm ${config.resMode === m.id ? 'btn-active' : ''}`}
                    onClick={() => setConfig((prev) => ({ ...prev, resMode: m.id }))}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="member-grid">
              {selectedGroup.members.map((m) => (
                <button
                  key={m.id}
                  className={`member-chip ${config.oshiId === m.id ? 'active' : ''}`}
                  style={{ '--chip-color': m.color }}
                  onClick={() =>
                    setConfig((prev) => ({
                      ...prev,
                      oshiId: m.id,
                      penlightColor: m.color,
                    }))
                  }
                >
                  <span className="color-dot" style={{ background: m.color, color: m.color }} />
                  <div style={{ textAlign: 'left', lineHeight: 1.2 }}>
                    <div>{m.name}</div>
                    <div style={{ fontSize: 10, color: '#94a3b8' }}>{m.colorName}</div>
                  </div>
                </button>
              ))}
            </div>

            {/* 自定义推的名字（本地化DIY体验） */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginTop: 12 }}>
              <span style={{ fontSize: 12, color: '#94a3b8' }}>自定义本命推昵称（选填，将同步到舞台与拍立得）：</span>
              <input
                type="text"
                maxLength={12}
                placeholder="留空则使用默认成员名"
                value={config.customOshiName}
                onChange={(e) => setConfig((prev) => ({ ...prev, customOshiName: e.target.value }))}
                style={{
                  background: 'rgba(10,10,24,0.85)',
                  border: '1px solid rgba(255,255,255,0.18)',
                  color: '#fff',
                  borderRadius: 8,
                  padding: '6px 10px',
                  fontSize: 12,
                  width: 170,
                }}
              />
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 12, color: '#94a3b8' }}>初始应援棒色：</span>
                {PENLIGHT_COLORS.slice(0, 8).map((c) => (
                  <button
                    key={c.hex}
                    title={c.name}
                    onClick={() => setConfig((prev) => ({ ...prev, penlightColor: c.hex }))}
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: '50%',
                      background: c.hex,
                      border: config.penlightColor === c.hex ? '2px solid #fff' : '1px solid rgba(255,255,255,0.2)',
                      cursor: 'pointer',
                    }}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* 折叠高级设置：SE / 摄可 / 演出特效 */}
          <div className="section-card">
            <button
              className="btn btn-sm"
              style={{ width: '100%', justifyContent: 'space-between' }}
              onClick={() => setShowAdvanced((v) => !v)}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Sliders size={14} /> 详细现场设置｜登场 SE · 摄可规则 · 灯光特效
              </span>
              <span>{showAdvanced ? '收起 ▴' : '展开 ▾'}</span>
            </button>

            {showAdvanced && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 14 }}>
                <div className="pill-row" style={{ alignItems: 'center' }}>
                  <span style={{ fontSize: 12, color: '#94a3b8', width: 84 }}>登场 SE：</span>
                  {ENTRANCE_SES.map((se) => (
                    <button
                      key={se.id}
                      className={`btn btn-sm ${config.seId === se.id ? 'btn-active' : ''}`}
                      onClick={() => setConfig((prev) => ({ ...prev, seId: se.id }))}
                    >
                      {se.name}
                    </button>
                  ))}
                </div>
                <div className="pill-row" style={{ alignItems: 'center' }}>
                  <span style={{ fontSize: 12, color: '#94a3b8', width: 84 }}>手机拍摄：</span>
                  <button
                    className={`btn btn-sm ${config.allowPhoto ? 'btn-active' : ''}`}
                    onClick={() => setConfig((prev) => ({ ...prev, allowPhoto: true }))}
                  >
                    允许摄可（场内可掏手机直拍）
                  </button>
                  <button
                    className={`btn btn-sm ${!config.allowPhoto ? 'btn-active' : ''}`}
                    onClick={() => setConfig((prev) => ({ ...prev, allowPhoto: false }))}
                  >
                    禁止摄影（纯享沉浸打Call）
                  </button>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span style={{ fontSize: 12, color: '#94a3b8', width: 84 }}>灯光特效：</span>
                  <input
                    type="range"
                    min="0.4"
                    max="1.6"
                    step="0.1"
                    value={config.effectIntensity}
                    onChange={(e) => setConfig((prev) => ({ ...prev, effectIntensity: Number(e.target.value) }))}
                    style={{ flex: 1, maxWidth: 240, accentColor: '#ec4899' }}
                  />
                  <span style={{ fontSize: 12, color: '#f9a8d4', fontWeight: 700 }}>
                    {Math.round(config.effectIntensity * 100)}%
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 底部吸底操作栏 */}
        <div className="lobby-footer">
          <div style={{ fontSize: 12.5, color: '#cbd5e1', lineHeight: 1.4 }}>
            <strong style={{ color: '#fff' }}>{selectedVenue.shortName}</strong> · {selectedArea.label}
            <br />
            <span style={{ color: '#f472b6' }}>{selectedGroup.name}</span> ·{' '}
            {tabCaptureActive
              ? `实时标签页直投 3D 大屏 (${config.localBpm} BPM)`
              : externalVideo
              ? `外部投屏：${externalVideo.title.slice(0, 18)} (${config.localBpm} BPM)`
              : localMedia
              ? `本地文件 (${config.localBpm} BPM)`
              : `歌单 ${config.setlist.length} 首`}
          </div>
          <button className="btn btn-primary" style={{ padding: '11px 22px', fontSize: 14 }} onClick={onOpenEntry}>
            选择站位并入场 <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
