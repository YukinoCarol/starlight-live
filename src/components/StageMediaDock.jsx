import React, { useState } from 'react';
import { ChevronDown, ChevronUp, ExternalLink, Headphones, Maximize2, Minimize2, MousePointerClick, Music, Tv, UserCheck } from 'lucide-react';
import { buildBiliEmbedUrl, buildNeteaseEmbedUrl } from '../utils/mediaLinkParser';

/**
 * 官方真原唱 / B站MV 播放控制坞：
 * - 左上浮窗模式：紧贴左上得分卡下方，随时看 MV 或点「仅听」收起仅听原声
 * - 3D 舞台大屏模式（投大屏）：由 App.jsx 的 60fps CSS3D + WebGL 深度镂空层精准贴合在 3D 舞台 LED 主屏内部（零抖动、真透视、3D 偶像立于视频前方），此处切换为极简控制胶囊！
 */
export default function StageMediaDock({
  activeSource,
  onSwitchAudioSource,
  onTapBpm,
  dockOnStage = false,
  onToggleDockOnStage,
  stageScreenInteract = false,
  onToggleStageScreenInteract,
  showStageIdols = true,
  onToggleStageIdols,
  compactMobile = false,
}) {
  const [collapsed, setCollapsed] = useState(false);

  if (!activeSource) return null;

  const isBili = activeSource.kind === 'embed-bili' && (activeSource.bvid || activeSource.aid);
  const isNetease = activeSource.kind === 'embed-netease' && activeSource.neteaseId;
  const isBgSync = activeSource.kind === 'bg-sync';

  // 当「📺 投大屏」开启时，真实 B站 iframe 已 60fps 精确嵌合在 3D 舞台 LED 屏幕上；左上只保留紧凑控制条，绝不再出现挡视野浮窗！
  if (dockOnStage && isBili) {
    return (
      <div
        className="stage-media-dock kind-bili stage-projected-pill"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="stage-media-dock-head">
          <div className="stage-media-dock-title" title={activeSource.title}>
            <Tv size={11} color="#4ade80" />
            <span>3D舞台大屏中 · {activeSource.title}</span>
          </div>
          <div className="stage-media-dock-actions">
            <button
              className={`dock-mini-btn ${stageScreenInteract ? 'active' : ''}`}
              onClick={() => onToggleStageScreenInteract?.()}
              title={stageScreenInteract ? '锁回 3D 视角拖拽' : '解锁点击舞台 LED 大屏里的 ▶/音量'}
            >
              <MousePointerClick size={10} />
              <span>{stageScreenInteract ? '锁回视角' : '点大屏'}</span>
            </button>
            <button
              className="dock-mini-btn active"
              onClick={() => onToggleDockOnStage?.()}
              title="收回左上角浮窗"
            >
              <Minimize2 size={10} />
              <span>回左上</span>
            </button>
            <button
              className={`dock-mini-btn ${showStageIdols ? '' : 'active'}`}
              onClick={() => onToggleStageIdols?.()}
              title={showStageIdols ? '隐藏前景 3D 偶像（纯享大屏 MV）' : '显示前景 3D 偶像'}
            >
              <UserCheck size={10} />
              <span>{showStageIdols ? '纯享' : '3D人'}</span>
            </button>
            <button
              className="dock-mini-btn"
              onClick={() => onSwitchAudioSource?.('synth')}
              title="切回离线合成伴奏"
            >
              合成
            </button>
          </div>
        </div>
        <div className="stage-media-dock-tip">
          {stageScreenInteract
            ? '🖱 现可直接点击舞台大屏上的 ▶ 播放/调音量，点完再点「锁回视角」'
            : '✨ 已精确贴合 3D 舞台 LED 屏 · 3D 偶像立于视频前方 · 点「点大屏」可操控播放器'}
        </div>
      </div>
    );
  }

  const iframeSrc = isBili
    ? buildBiliEmbedUrl({
        bvid: activeSource.bvid,
        aid: activeSource.aid,
        page: activeSource.page || 1,
        autoplay: true,
      })
    : isNetease
    ? buildNeteaseEmbedUrl(activeSource.neteaseId, true)
    : '';

  const frameW = isBili ? (compactMobile ? 210 : 272) : compactMobile ? 242 : 296;
  const frameH = isBili ? (compactMobile ? 118 : 153) : 86;

  return (
    <div
      className={`stage-media-dock ${collapsed ? 'is-collapsed' : ''} ${isBili ? 'kind-bili' : isNetease ? 'kind-netease' : 'kind-bg'}`}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* 顶部极简控制条：一键投 3D 舞台大屏 / 仅听原声 / 切换音源 */}
      <div className="stage-media-dock-head">
        <div className="stage-media-dock-title" title={activeSource.title}>
          {isBili ? <Tv size={11} color="#f472b6" /> : isNetease ? <Music size={11} color="#f87171" /> : <Headphones size={11} color="#38bdf8" />}
          <span>
            {isBili ? 'B站MV' : isNetease ? '网易云原唱' : '后台同步'} · {activeSource.title}
          </span>
        </div>
        <div className="stage-media-dock-actions">
          {isBili && !collapsed && (
            <button
              className="dock-mini-btn active"
              onClick={() => onToggleDockOnStage?.()}
              title="精准嵌合投射到 3D 舞台 LED 主大屏（3D 偶像立体立于前方，零抖动！）"
            >
              <Maximize2 size={10} />
              <span>投大屏</span>
            </button>
          )}
          {activeSource.hasBili && activeSource.hasNetease && (
            <button
              className="dock-mini-btn"
              onClick={() => onSwitchAudioSource?.(isBili ? 'netease' : 'bili')}
              title={isBili ? '切到网易云纯原唱（更省流）' : '切到 B站官方 MV 画面'}
            >
              {isBili ? '网易云' : 'B站MV'}
            </button>
          )}
          <button
            className="dock-mini-btn"
            onClick={() => onSwitchAudioSource?.('synth')}
            title="切回离线合成伴奏"
          >
            合成
          </button>
          {activeSource.sourceUrl && (
            <button
              className="dock-mini-btn"
              onClick={() => window.open(activeSource.sourceUrl, '_blank', 'noopener,noreferrer')}
              title="原站打开"
            >
              <ExternalLink size={10} />
            </button>
          )}
          {!isBgSync && (
            <button
              className="dock-mini-btn"
              onClick={() => setCollapsed((v) => !v)}
              title={collapsed ? '展开播放器' : '收起为仅听原声模式（音乐不停）'}
            >
              {collapsed ? <ChevronDown size={11} /> : <ChevronUp size={11} />}
              <span>{collapsed ? '展开' : '仅听'}</span>
            </button>
          )}
        </div>
      </div>

      {/* 后台听歌同步模式：极简 BPM 对拍条 */}
      {isBgSync ? (
        <div className="stage-media-bg-body">
          <span style={{ fontSize: 10.5, color: '#bae6fd' }}>
            手机后台放歌 · 舞台按 <strong>{activeSource.bpm || 180} BPM</strong> 同步
          </span>
          {onTapBpm && (
            <button className="dock-mini-btn active" onClick={onTapBpm}>
              点拍对齐
            </button>
          )}
        </div>
      ) : (
        <div
          className="stage-media-frame-wrap"
          style={
            collapsed
              ? { width: 1, height: 1, opacity: 0.01, overflow: 'hidden', pointerEvents: 'none' }
              : { width: frameW, height: frameH }
          }
        >
          <iframe
            key={iframeSrc}
            src={iframeSrc}
            width={frameW}
            height={frameH}
            frameBorder="0"
            allow="autoplay; encrypted-media; fullscreen"
            allowFullScreen
            referrerPolicy="no-referrer-when-downgrade"
            title={activeSource.title || '官方音乐播放器'}
            style={{
              display: 'block',
              width: '100%',
              height: '100%',
              border: 0,
              borderRadius: 8,
              background: '#090b18',
            }}
          />
        </div>
      )}

      {!collapsed && !isBgSync && (
        <div className="stage-media-dock-tip">
          {isBili
            ? '点「投大屏」精准贴合 3D 舞台 LED 巨幕 · 点「仅听」收起仅听原声'
            : '点左侧 ▶ 播放网易云真原唱 · 3D 灯光与打Call音效同步'}
        </div>
      )}
    </div>
  );
}
