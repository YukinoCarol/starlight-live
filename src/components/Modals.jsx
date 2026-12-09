import React, { useState } from 'react';
import { X, Download, Trash2, Sparkles, Camera, Heart, BookOpen } from 'lucide-react';
import { CHEKI_POSES } from '../data/liveData';
import { generateChekiImage } from '../utils/chekiGenerator';

function downloadDataUrl(dataUrl, filename) {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  a.click();
}

// ==================== 1. 特典会拍立得切生成弹窗 ====================
export function TokutenkaiModal({
  oshiMember,
  groupName,
  venueName,
  resCount,
  snapshotUrl,
  onSaveCheki,
  onOpenChekiAlbum,
  onFinish,
}) {
  const [poseId, setPoseId] = useState(CHEKI_POSES[0].id);
  const [customMsg, setCustomMsg] = useState(oshiMember.quote || '今天也在人群中第一眼看到你啦♡');
  const [generatedUrl, setGeneratedUrl] = useState(null);
  const [busy, setBusy] = useState(false);

  const handleGenerate = async () => {
    setBusy(true);
    const pose = CHEKI_POSES.find((p) => p.id === poseId) || CHEKI_POSES[0];
    const now = new Date();
    const dateStr = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')}`;
    const url = await generateChekiImage({
      snapshotUrl,
      member: oshiMember,
      groupName,
      venueName,
      pose,
      message: customMsg,
      resCount,
      dateStr,
    });
    setGeneratedUrl(url);
    onSaveCheki({
      id: `cheki-${Date.now()}`,
      dataUrl: url,
      memberName: oshiMember.name,
      groupName,
      venueName,
      dateStr,
    });
    setBusy(false);
  };

  return (
    <div className="overlay-backdrop">
      <div className="modal-card" style={{ maxWidth: 680 }}>
        <div className="modal-header">
          <div>
            <div className="brand-kicker">TOKUTENKAI · 终演特典会</div>
            <h2 style={{ margin: '2px 0 0', fontSize: 19, fontWeight: 900 }}>
              与 {oshiMember.name} 拍摄纪念拍立得切
            </h2>
          </div>
          <button className="btn btn-sm" onClick={onFinish}>
            <X size={15} /> 返回大厅
          </button>
        </div>

        <div className="modal-body" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 18 }}>
          {/* 左侧设置 */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="section-card" style={{ padding: 12 }}>
              <div style={{ fontSize: 12, color: '#94a3b8' }}>本场本命战报</div>
              <div style={{ fontSize: 15, fontWeight: 800, marginTop: 4 }}>
                <span style={{ color: oshiMember.color }}>●</span> {oshiMember.name} · 累计爆饭撒 {resCount} 次
              </div>
            </div>

            <div>
              <div style={{ fontSize: 12.5, fontWeight: 800, marginBottom: 8 }}>选择拍立得姿势：</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                {CHEKI_POSES.map((p) => (
                  <button
                    key={p.id}
                    className={`btn btn-sm ${poseId === p.id ? 'btn-active' : ''}`}
                    style={{ flexDirection: 'column', padding: '10px 8px', alignItems: 'flex-start' }}
                    onClick={() => setPoseId(p.id)}
                  >
                    <strong>{p.label}</strong>
                    <span style={{ fontSize: 10, color: '#cbd5e1', fontWeight: 400 }}>{p.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div style={{ fontSize: 12.5, fontWeight: 800, marginBottom: 6 }}>拍立得手写寄语（可自由修改）：</div>
              <input
                type="text"
                maxLength={26}
                value={customMsg}
                onChange={(e) => setCustomMsg(e.target.value)}
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: 10,
                  border: '1px solid rgba(255,255,255,0.2)',
                  background: 'rgba(10,10,24,0.9)',
                  color: '#fff',
                  fontSize: 13,
                }}
              />
            </div>

            <button className="btn btn-primary" style={{ padding: '12px 16px' }} onClick={handleGenerate} disabled={busy}>
              <Camera size={16} /> {busy ? '显影中...' : generatedUrl ? '重新生成一张拍立得切' : '咔嚓！生成限定拍立得切'}
            </button>

            <div className="pill-row">
              {generatedUrl && (
                <button
                  className="btn btn-sm"
                  onClick={() => downloadDataUrl(generatedUrl, `cheki-${oshiMember.name}-${Date.now()}.png`)}
                >
                  <Download size={14} /> 保存 PNG 到本地
                </button>
              )}
              <button className="btn btn-sm" onClick={onOpenChekiAlbum}>
                <Heart size={14} /> 查看我的切册
              </button>
            </div>
          </div>

          {/* 右侧拍立得成品预览 */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {generatedUrl ? (
              <img
                src={generatedUrl}
                alt="拍立得切成品"
                style={{
                  width: '100%',
                  maxWidth: 270,
                  borderRadius: 8,
                  boxShadow: '0 18px 44px rgba(0,0,0,0.65)',
                  transform: 'rotate(-1.5deg)',
                }}
              />
            ) : (
              <div
                style={{
                  width: 240,
                  aspectRatio: '640 / 820',
                  borderRadius: 12,
                  border: '2px dashed rgba(236, 72, 153, 0.45)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  textAlign: 'center',
                  padding: 20,
                  color: '#94a3b8',
                  fontSize: 13,
                }}
              >
                <Sparkles size={32} color="#f472b6" style={{ marginBottom: 10 }} />
                点击左侧按钮<br />现场显影你的专属签名拍立得切！
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ==================== 2. 切册 / 手机相册 通用画廊弹窗 ====================
export function GalleryModal({ title, subtitle, items, onDelete, onClose }) {
  return (
    <div className="overlay-backdrop">
      <div className="modal-card" style={{ maxWidth: 780 }}>
        <div className="modal-header">
          <div>
            <div className="brand-kicker">ARCHIVE · 本地收藏</div>
            <h2 style={{ margin: '2px 0 0', fontSize: 19, fontWeight: 900 }}>
              {title}（{items.length}）
            </h2>
          </div>
          <button className="btn btn-sm" onClick={onClose}>
            <X size={15} /> 关闭
          </button>
        </div>
        <div className="modal-body">
          <p style={{ fontSize: 12, color: '#94a3b8', marginTop: 0 }}>{subtitle}</p>
          {items.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '44px 12px', color: '#94a3b8' }}>
              暂无保存记录，快去现场打Call直拍或在特典会生成拍立得切吧！
            </div>
          ) : (
            <div className="gallery-grid">
              {items.map((item) => (
                <div key={item.id} className="gallery-card">
                  <img src={item.dataUrl} alt={item.memberName || item.title} />
                  <div style={{ padding: '8px 10px' }}>
                    <div style={{ fontSize: 12.5, fontWeight: 800 }}>{item.memberName || item.title}</div>
                    <div style={{ fontSize: 10.5, color: '#94a3b8', marginTop: 2 }}>
                      {item.venueName} · {item.dateStr}
                    </div>
                    <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                      <button
                        className="btn btn-sm"
                        style={{ flex: 1 }}
                        onClick={() => downloadDataUrl(item.dataUrl, `${item.id}.png`)}
                      >
                        <Download size={12} /> 下载
                      </button>
                      <button className="btn btn-sm" onClick={() => onDelete(item.id)}>
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ==================== 3. 演出历史弹窗 ====================
export function HistoryModal({ items, onClose }) {
  return (
    <div className="overlay-backdrop">
      <div className="modal-card" style={{ maxWidth: 620 }}>
        <div className="modal-header">
          <div>
            <div className="brand-kicker">LIVE LOG · 参战记录</div>
            <h2 style={{ margin: '2px 0 0', fontSize: 19, fontWeight: 900 }}>演出历史（{items.length} 场）</h2>
          </div>
          <button className="btn btn-sm" onClick={onClose}>
            <X size={15} /> 关闭
          </button>
        </div>
        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {items.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 12px', color: '#94a3b8' }}>
              还没有参战记录，立刻选择场馆开启你的第一场 3D Live 吧！
            </div>
          ) : (
            items.map((h) => (
              <div key={h.id} className="section-card" style={{ padding: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 800 }}>
                    {h.venueName} · <span style={{ color: '#f472b6' }}>{h.groupName}</span>
                  </div>
                  <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 3 }}>
                    本命推：{h.oshiName} · 整理番号 {h.ticketNumber} · {h.dateStr}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 16, fontWeight: 900, color: '#facc15' }}>{h.score.toLocaleString()} pts</div>
                  <div style={{ fontSize: 11, color: '#f9a8d4' }}>
                    Max Combo {h.maxCombo} · 饭撒 ×{h.resCount}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

// ==================== 4. 玩法指南弹窗 ====================
export function GuideModal({ onClose }) {
  return (
    <div className="overlay-backdrop">
      <div className="modal-card" style={{ maxWidth: 640 }}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <BookOpen size={18} color="#f472b6" />
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 900 }}>新手入场指南 · 怎么玩转星光现场？</h2>
          </div>
          <button className="btn btn-sm" onClick={onClose}>
            <X size={15} /> 我知道了
          </button>
        </div>
        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13, lineHeight: 1.65 }}>
          <div className="section-card">
            <strong style={{ color: '#f472b6' }}>01｜场馆、歌单与本地音视频直投</strong>
            <p style={{ margin: '6px 0 0', color: '#cbd5e1' }}>
              自由切换 5 座本土化场馆（贴脸 Livehouse 到 万人体育馆）。除了内置多风格电子合成偶像曲库外，你还可以直接上传本地 <strong>MP3 / WAV / MP4</strong>，视频将直接投射到 3D 舞台大屏上播放，完全无需翻墙！
            </p>
          </div>
          <div className="section-card">
            <strong style={{ color: '#38bdf8' }}>02｜第一人称走位与节拍打Call</strong>
            <p style={{ margin: '6px 0 0', color: '#cbd5e1' }}>
              入场后可用左下角摇杆或键盘 <code>W/A/S/D</code> 在人群中穿梭，鼠标/手指拖拽环顾全场。跟着左上角 4 拍光点按下 <code>Space</code> 打Call、<code>K</code> 跳跃（最前排自动变成栏杆跳！），或在「更多应援动作」解锁折大闪(UO)、开圈跑、莫什、踩背托举、人体冲浪！
            </p>
          </div>
          <div className="section-card">
            <strong style={{ color: '#facc15' }}>03｜盯紧本命推 · 触发确定饭撒 & QTE</strong>
            <p style={{ margin: '6px 0 0', color: '#cbd5e1' }}>
              将视角对准你的本命推持续凝视约 2.2 秒，她会跑向舞台前沿面向你比心/飞吻/Wink（若你在最前栏杆还会触发贴脸蹲下营业！）。趁弹出 QTE 时迅速按「挥手回应」或「原地玛赛」获取超高爆分！
            </p>
          </div>
          <div className="section-card">
            <strong style={{ color: '#c084fc' }}>04｜摄可手机直拍 & 终演特典会拍立得切</strong>
            <p style={{ margin: '6px 0 0', color: '#cbd5e1' }}>
              开启摄可权限后，场内按右上角「摄可直拍」可掏出高倍变焦手机，支持一键追焦本命推并保存直拍图。演出结束后进入「特典会」，自动抓拍本命特写并生成带签名涂鸦的复古拍立得切，可下载 PNG 永久留念！
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
