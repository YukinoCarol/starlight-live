import React from 'react';
import { ArrowLeft, Ticket, ShieldAlert, Flame, Play } from 'lucide-react';
import { VENUES } from '../data/liveData';

const COL_LABELS = ['下手（左）', '舞台正中央', '上手（右）'];

export default function EntryModal({ config, setConfig, onBack, onStartLive }) {
  const venue = VENUES.find((v) => v.id === config.venueId) || VENUES[0];
  const area = venue.areas.find((a) => a.id === config.areaId) || venue.areas[0];
  const rowLabels = area.rowLabels || ['最前栏杆', '中区', '后区'];

  return (
    <div className="overlay-backdrop">
      <div className="modal-card" style={{ maxWidth: 560 }}>
        <div className="modal-header">
          <div>
            <div className="brand-kicker">ENTRY · 检票入场选位</div>
            <h2 style={{ margin: '2px 0 0', fontSize: 19, fontWeight: 900 }}>
              {venue.shortName} · {area.label}
            </h2>
          </div>
          <button className="btn btn-sm" onClick={onBack}>
            <ArrowLeft size={14} /> 返回配置
          </button>
        </div>

        <div className="modal-body">
          {/* 舞台方向指示条 */}
          <div
            style={{
              textAlign: 'center',
              padding: '7px 12px',
              borderRadius: 10,
              background: 'linear-gradient(90deg, rgba(168,85,247,0.18), rgba(236,72,153,0.38), rgba(168,85,247,0.18))',
              border: '1px solid rgba(244,114,182,0.45)',
              fontSize: 12,
              fontWeight: 800,
              letterSpacing: 3,
              color: '#fbcfe8',
            }}
          >
            ▲ STAGE 演出舞台方向 ▲
          </div>

          {/* 3x3 互动站位网格 */}
          <div className="entry-grid">
            {[0, 1, 2].map((row) =>
              [0, 1, 2].map((col) => {
                const isSelected = config.gridCol === col && config.gridRow === row;
                return (
                  <button
                    key={`${row}-${col}`}
                    className={`entry-cell ${isSelected ? 'active' : ''}`}
                    onClick={() => setConfig((prev) => ({ ...prev, gridCol: col, gridRow: row }))}
                  >
                    <div style={{ fontSize: 13, fontWeight: 800 }}>{rowLabels[row]}</div>
                    <div style={{ fontSize: 11, color: isSelected ? '#fbcfe8' : '#94a3b8', marginTop: 3 }}>
                      {COL_LABELS[col]}
                    </div>
                    {row === 0 && area.isFloor && (
                      <div style={{ fontSize: 10, color: '#facc15', marginTop: 4 }}>★ 最前栏杆贴脸</div>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* 现场规制与整理番号 */}
          <div className="section-card" style={{ marginTop: 8 }}>
            <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 8 }}>现场规制规则</div>
            <div className="pill-row">
              <button
                className={`btn btn-sm ${config.unrestricted ? 'btn-active' : ''}`}
                onClick={() => setConfig((prev) => ({ ...prev, unrestricted: true }))}
              >
                <Flame size={14} /> 無規制 LIVE（解禁 モッシュ / サークル / リフト / サーフ · 全场狂热）
              </button>
              <button
                className={`btn btn-sm ${!config.unrestricted ? 'btn-active' : ''}`}
                onClick={() => setConfig((prev) => ({ ...prev, unrestricted: false }))}
              >
                <ShieldAlert size={14} /> 規制 LIVE（文明打Call · 整齐挥棒/振りコピ）
              </button>
            </div>
            {!area.isFloor && (
              <div style={{ fontSize: 11.5, color: '#fbbf24', marginTop: 8 }}>
                ※ 当前选择为看台坐席，内场地面专属动作（开圈/莫什/托举等）将自动锁定。
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 14 }}>
              <Ticket size={16} color="#c084fc" />
              <span style={{ fontSize: 12.5, color: '#cbd5e1' }}>入场整理番号：</span>
              <input
                type="text"
                maxLength={10}
                value={config.ticketNumber}
                onChange={(e) => setConfig((prev) => ({ ...prev, ticketNumber: e.target.value }))}
                style={{
                  width: 110,
                  padding: '5px 10px',
                  borderRadius: 8,
                  border: '1px solid rgba(255,255,255,0.2)',
                  background: 'rgba(10,10,24,0.9)',
                  color: '#fff',
                  fontSize: 13,
                  fontWeight: 700,
                }}
              />
              <span style={{ fontSize: 11, color: '#94a3b8' }}>例：A-001 / S席-18</span>
            </div>
          </div>

          <button
            className="btn btn-primary"
            style={{ width: '100%', padding: '13px 18px', fontSize: 15, marginTop: 16 }}
            onClick={onStartLive}
          >
            <Play size={17} fill="#fff" /> 检票入场 · 立刻开演！
          </button>
        </div>
      </div>
    </div>
  );
}
