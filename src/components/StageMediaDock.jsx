import React, { useState } from 'react';
import { ChevronDown, ChevronUp, ExternalLink, Headphones, MonitorPlay, Music, Tv } from 'lucide-react';
import { buildBiliEmbedUrl, buildNeteaseEmbedUrl, supportsTabCapture } from '../utils/mediaLinkParser';

/**
 * 官方真原唱 / B站MV 左上紧凑播放坞：
 * - 默认紧贴左上角得分卡下方播放真原唱 / MV（绝不浮空遮挡 3D 舞台与偶像！）
 * - 点「📺 投大屏」：采用原生 WebGL VideoTexture 标签页捕获方案（先新标签页打开本曲高清 B站 MV，再选该标签页直贴 3D 舞台 LED 大屏，100% 零抖动、真透视、3D 偶像立体立于视频前方！）
 * - 点「仅听」收起视频画面并保持 iframe 常驻挂载，原声绝不中断！
 */
export default function StageMediaDock({
  activeSource,
  onSwitchAudioSource,
  onTapBpm,
  onStartTabCapture,
  compactMobile = false,
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [showStageCastGuide, setShowStageCastGuide] = useState(false);

  if (!activeSource) return null;

  const isBili = activeSource.kind === 'embed-bili' && (activeSource.bvid || activeSource.aid);
  const isNetease = activeSource.kind === 'embed-netease' && activeSource.neteaseId;
  const isBgSync = activeSource.kind === 'bg-sync';
  const canTabCapture = supportsTabCapture();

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
      {/* 顶部极简控制条：真 3D 标签页投大屏 / 切网易云 / 切合成 / 仅听原声 */}
      <div className="stage-media-dock-head">
        <div className="stage-media-dock-title" title={activeSource.title}>
          {isBili ? <Tv size={11} color="#f472b6" /> : isNetease ? <Music size={11} color="#f87171" /> : <Headphones size={11} color="#38bdf8" />}
          <span>
            {isBili ? 'B站MV' : isNetease ? '网易云原唱' : '后台同步'} · {activeSource.title}
          </span>
        </div>
        <div className="stage-media-dock-actions">
          {isBili && canTabCapture && (
            <button
              className={`dock-mini-btn ${showStageCastGuide ? 'active' : ''}`}
              onClick={() => setShowStageCastGuide((v) => !v)}
              title="使用原生 WebGL 标签页捕获直贴 3D 舞台大屏（零抖动、不遮挡 3D 偶像！）"
            >
              <MonitorPlay size={10} />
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
              title="新标签页打开原视频"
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

      {/* 真 3D 舞台 LED 大屏直投 2 步条（与「捕获标签页投屏」完全同款原生 WebGL VideoTexture，零抖动不挡人！） */}
      {isBili && canTabCapture && showStageCastGuide && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 5,
            padding: '6px 7px',
            borderRadius: 8,
            background: 'rgba(12, 34, 62, 0.85)',
            border: '1px solid rgba(56, 189, 248, 0.55)',
          }}
        >
          <div style={{ fontSize: 10, color: '#bae6fd', fontWeight: 800, lineHeight: 1.35 }}>
            📺 原生 3D LED 大屏直投（零抖动 · 3D 偶像立于视频前方）：
          </div>
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
            {activeSource.sourceUrl && (
              <button
                className="dock-mini-btn"
                style={{ borderColor: '#38bdf8', color: '#e0f2fe' }}
                onClick={() => {
                  window.open(activeSource.sourceUrl, '_blank', 'noopener,noreferrer');
                  setCollapsed(true);
                }}
              >
                ① 新标签页开本曲 B站 MV
              </button>
            )}
            <button
              className="dock-mini-btn active"
              style={{ background: 'rgba(16, 185, 129, 0.42)', borderColor: '#4ade80' }}
              onClick={() => {
                setShowStageCastGuide(false);
                onStartTabCapture?.();
              }}
            >
              ② 选标签页直贴 3D 大屏
            </button>
          </div>
        </div>
      )}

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
            ? canTabCapture
              ? '点「投大屏」通过标签页捕获直贴 3D 舞台大屏（零抖动不挡偶像）· 点「仅听」收起'
              : '左上角小屏播官方原唱 · 点「仅听」收起仅听原声'
            : '点左侧 ▶ 播放网易云真原唱 · 3D 灯光与打Call音效同步'}
        </div>
      )}
    </div>
  );
}
