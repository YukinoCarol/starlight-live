import React, { useState } from 'react';
import { ChevronDown, ChevronUp, ExternalLink, Headphones, Maximize2, Minimize2, Music, Tv } from 'lucide-react';
import { buildBiliEmbedUrl, buildNeteaseEmbedUrl } from '../utils/mediaLinkParser';

/**
 * 官方真原唱 / B站MV 悬浮播放坞（支持一键在「📌 左上得分卡下方」与「📺 3D 舞台大屏」之间切换！）
 * - 支持 Bilibili 官方 HTML5 播放器 & 网易云音乐官方外链播放器（手机/电脑全端零后端可用）
 * - 点「📺 舞台大屏」直接贴合投射到 3D 舞台 LED 主屏幕区域；点「📌 收回浮窗」切回左上角不挡视野！
 * - 点「仅听」收起视频画面并保持 iframe 常驻挂载，真原声绝不中断！
 */
export default function StageMediaDock({
  activeSource, // { kind: 'embed-bili' | 'embed-netease' | 'bg-sync', title, bvid, aid, page, neteaseId, sourceUrl, bpm, hasBili, hasNetease }
  audioSourcePref,
  onSwitchAudioSource,
  onTapBpm,
  dockOnStage = false,
  onToggleDockOnStage,
  stageScreenRect = null,
  compactMobile = false,
}) {
  const [collapsed, setCollapsed] = useState(false);

  if (!activeSource) return null;

  const isBili = activeSource.kind === 'embed-bili' && (activeSource.bvid || activeSource.aid);
  const isNetease = activeSource.kind === 'embed-netease' && activeSource.neteaseId;
  const isBgSync = activeSource.kind === 'bg-sync';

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

  // 当「📺 舞台大屏」模式激活且未折叠时，自动贴合 3D 舞台大屏实时投影矩形（若机位偏转出屏则优雅居中置顶兜底）
  const onStageActive = Boolean(dockOnStage && isBili && !collapsed);
  const hasValidRect = Boolean(stageScreenRect?.visible && stageScreenRect.width >= 160 && stageScreenRect.height >= 90);
  const fallbackW = compactMobile ? Math.min(340, (typeof window !== 'undefined' ? window.innerWidth : 390) - 24) : 520;
  const fallbackH = Math.round((fallbackW * 9) / 16);

  const stageStyle = onStageActive
    ? hasValidRect
      ? {
          position: 'fixed',
          left: stageScreenRect.left,
          top: stageScreenRect.top,
          width: stageScreenRect.width,
          zIndex: 18,
          maxWidth: 'none',
        }
      : {
          position: 'fixed',
          left: '50%',
          top: compactMobile ? 54 : 58,
          transform: 'translateX(-50%)',
          width: fallbackW,
          zIndex: 18,
          maxWidth: 'calc(100vw - 16px)',
        }
    : undefined;

  const frameW = onStageActive
    ? Math.max(160, (hasValidRect ? stageScreenRect.width : fallbackW) - 12)
    : isBili
    ? compactMobile
      ? 210
      : 272
    : compactMobile
    ? 242
    : 296;

  const frameH = onStageActive
    ? Math.max(96, (hasValidRect ? stageScreenRect.height : fallbackH) - 28)
    : isBili
    ? compactMobile
      ? 118
      : 153
    : 86;

  return (
    <div
      className={`stage-media-dock ${collapsed ? 'is-collapsed' : ''} ${onStageActive ? 'on-stage-screen' : ''} ${isBili ? 'kind-bili' : isNetease ? 'kind-netease' : 'kind-bg'}`}
      style={stageStyle}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* 顶部极简控制条：一键投到舞台大屏 / 收回左上浮窗 / 仅听原声 / 切换音源 */}
      <div className="stage-media-dock-head">
        <div className="stage-media-dock-title" title={activeSource.title}>
          {isBili ? <Tv size={11} color="#f472b6" /> : isNetease ? <Music size={11} color="#f87171" /> : <Headphones size={11} color="#38bdf8" />}
          <span>
            {isBili ? (onStageActive ? '舞台大屏MV' : 'B站MV') : isNetease ? '网易云原唱' : '后台同步'} · {activeSource.title}
          </span>
        </div>
        <div className="stage-media-dock-actions">
          {isBili && !collapsed && (
            <button
              className={`dock-mini-btn ${onStageActive ? 'active' : ''}`}
              onClick={() => onToggleDockOnStage?.()}
              title={onStageActive ? '收回左上角得分卡下方浮窗' : '一键投射到 3D 舞台大屏'}
            >
              {onStageActive ? <Minimize2 size={10} /> : <Maximize2 size={10} />}
              <span>{onStageActive ? '回左上' : '投大屏'}</span>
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
        /* iframe 始终保持挂载，收起时仅压缩尺寸而不卸载，保证切「仅听原声」或切舞台大屏时音频绝不中断！ */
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
              borderRadius: onStageActive ? 6 : 8,
              background: '#090b18',
            }}
          />
        </div>
      )}

      {!collapsed && !isBgSync && !onStageActive && (
        <div className="stage-media-dock-tip">
          {isBili
            ? '点「投大屏」一键上舞台巨幕 · 点「仅听」收起仅听原声'
            : '点左侧 ▶ 播放网易云真原唱 · 3D 灯光与打Call音效同步'}
        </div>
      )}
    </div>
  );
}
