import React, { useState } from 'react';
import { ChevronDown, ChevronUp, ExternalLink, Headphones, Music, Tv } from 'lucide-react';
import { buildBiliEmbedUrl, buildNeteaseEmbedUrl } from '../utils/mediaLinkParser';

/**
 * 非遮挡式官方真原唱 / MV 贴边悬浮播放坞（手机端 iOS/Android & 电脑端全通！）
 * - 支持 Bilibili 官方 HTML5 播放器（可一键折叠成「🎧 仅听原声」极简条，iframe 常驻不中断音频！）
 * - 支持网易云音乐官方外链播放器（单曲原声直播，不遮挡 3D 舞台与人物）
 * - 支持「后台听歌静音节拍同步」模式（手机后台播 QQ/网易云 App，前台按 BPM 同步应援）
 */
export default function StageMediaDock({
  activeSource, // { kind: 'embed-bili' | 'embed-netease' | 'bg-sync', title, bvid, aid, page, neteaseId, sourceUrl, bpm, hasBili, hasNetease }
  audioSourcePref, // 'official' | 'netease' | 'bili' | 'synth' | 'bg-sync'
  onSwitchAudioSource,
  onTapBpm,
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

  const biliW = compactMobile ? 210 : 272;
  const biliH = compactMobile ? 118 : 153;
  const neteaseW = compactMobile ? 242 : 296;
  const neteaseH = 86;

  return (
    <div
      className={`stage-media-dock ${collapsed ? 'is-collapsed' : ''} ${isBili ? 'kind-bili' : isNetease ? 'kind-netease' : 'kind-bg'}`}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* 极简顶部控制条：标明音源 + 一键折叠仅听原声 + 切音源（B站MV / 网易云 / 合成） */}
      <div className="stage-media-dock-head">
        <div className="stage-media-dock-title" title={activeSource.title}>
          {isBili ? <Tv size={11} color="#f472b6" /> : isNetease ? <Music size={11} color="#f87171" /> : <Headphones size={11} color="#38bdf8" />}
          <span>
            {isBili ? 'B站原声MV' : isNetease ? '网易云原唱' : '后台同步'} · {activeSource.title}
          </span>
        </div>
        <div className="stage-media-dock-actions">
          {activeSource.hasBili && activeSource.hasNetease && (
            <button
              className="dock-mini-btn"
              onClick={() => onSwitchAudioSource?.(isBili ? 'netease' : 'bili')}
              title={isBili ? '切到网易云纯原唱（更省流）' : '切到 B站官方 MV 画面'}
            >
              {isBili ? '切网易云' : '切B站MV'}
            </button>
          )}
          <button
            className="dock-mini-btn"
            onClick={() => onSwitchAudioSource?.('synth')}
            title="切回离线合成伴奏"
          >
            切合成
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
        /* iframe 始终保持挂载，收起时仅压缩尺寸而不卸载，保证切「仅听原声」时真原唱绝不中断！ */
        <div
          className="stage-media-frame-wrap"
          style={
            collapsed
              ? { width: 1, height: 1, opacity: 0.01, overflow: 'hidden', pointerEvents: 'none' }
              : { width: isBili ? biliW : neteaseW, height: isBili ? biliH : neteaseH }
          }
        >
          <iframe
            key={iframeSrc}
            src={iframeSrc}
            width={isBili ? biliW : neteaseW}
            height={isBili ? biliH : neteaseH}
            frameBorder="0"
            allow="autoplay; encrypted-media; fullscreen"
            allowFullScreen
            referrerPolicy="no-referrer-when-downgrade"
            title={activeSource.title || '官方音乐播放器'}
            style={{
              display: 'block',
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
            ? '点播放器 ▶ 播真原声 · 点「仅听」收起画面不挡3D舞台'
            : '点左侧 ▶ 播放网易云真原唱 · 3D 灯光与打Call音效同步'}
        </div>
      )}
    </div>
  );
}
