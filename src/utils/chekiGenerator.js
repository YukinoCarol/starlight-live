// 特典会拍立得切（Cheki）生成引擎 — 输出高清复古相纸风格纪念 PNG

export async function generateChekiImage({
  snapshotUrl,
  member,
  groupName,
  venueName,
  pose,
  message,
  resCount,
  dateStr,
}) {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 820;
  const ctx = canvas.getContext('2d');

  // 1. 拍立得相纸底板（轻微暖白质感 + 阴影纹理）
  ctx.fillStyle = '#fcfaf7';
  ctx.fillRect(0, 0, 640, 820);

  // 相纸边框微噪点
  ctx.strokeStyle = 'rgba(0,0,0,0.06)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 636, 816);

  // 2. 照片区 (40, 44, 560, 560)
  const px = 40;
  const py = 44;
  const pw = 560;
  const ph = 560;

  ctx.save();
  ctx.beginPath();
  ctx.rect(px, py, pw, ph);
  ctx.clip();

  // 底色渐变（兜底背景）
  const bg = ctx.createLinearGradient(px, py, px + pw, py + ph);
  bg.addColorStop(0, '#18102d');
  bg.addColorStop(1, '#3b154c');
  ctx.fillStyle = bg;
  ctx.fillRect(px, py, pw, ph);

  // 若有现场 3D 特写抓拍图，直接绘制并叠加富士胶片滤镜
  if (snapshotUrl) {
    await new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const ratio = Math.max(pw / img.width, ph / img.height);
        const dw = img.width * ratio;
        const dh = img.height * ratio;
        ctx.drawImage(img, px + (pw - dw) / 2, py + (ph - dh) / 2, dw, dh);
        resolve();
      };
      img.onerror = resolve;
      img.src = snapshotUrl;
    });
  }

  // 柔和富士拍立得闪光灯暗角 + 暖粉柔光
  const vignette = ctx.createRadialGradient(px + pw / 2, py + ph * 0.45, 90, px + pw / 2, py + ph / 2, 390);
  vignette.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
  vignette.addColorStop(1, 'rgba(18, 6, 30, 0.42)');
  ctx.fillStyle = vignette;
  ctx.fillRect(px, py, pw, ph);

  // 成员应援色荧光涂鸦边框（手绘虚线框）
  ctx.strokeStyle = member.color || '#ff5ca8';
  ctx.lineWidth = 6;
  ctx.setLineDash([16, 10]);
  ctx.strokeRect(px + 14, py + 14, pw - 28, ph - 28);
  ctx.setLineDash([]);

  // 荧光笔涂鸦星星、爱心与姿势贴纸
  const drawSticker = (txt, x, y, size, rot) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.font = `bold ${size}px "Microsoft YaHei", sans-serif`;
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = member.color || '#ff5ca8';
    ctx.shadowBlur = 14;
    ctx.fillText(txt, 0, 0);
    ctx.restore();
  };

  drawSticker('♡', px + 36, py + 76, 48, -0.2);
  drawSticker('★', px + pw - 86, py + 74, 44, 0.25);
  drawSticker('✦', px + pw - 74, py + ph - 48, 36, -0.15);

  // 姿势标签角标
  ctx.fillStyle = 'rgba(12, 10, 26, 0.72)';
  ctx.fillRect(px + 22, py + ph - 66, 210, 42);
  ctx.strokeStyle = member.color || '#ff5ca8';
  ctx.lineWidth = 2;
  ctx.strokeRect(px + 22, py + ph - 66, 210, 42);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px "Microsoft YaHei", sans-serif';
  ctx.fillText(pose?.label || '元气比耶 ✌', px + 36, py + ph - 38);

  // 照片内手写签名风文字
  ctx.save();
  ctx.translate(px + pw - 200, py + ph - 36);
  ctx.rotate(-0.08);
  ctx.font = 'italic bold 34px "Segoe Script", "KaiTi", cursive';
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = member.color || '#ff5ca8';
  ctx.shadowBlur = 12;
  ctx.fillText(`${member.name} ♡`, 0, 0);
  ctx.restore();

  ctx.restore();

  // 3. 底部宽白边：荧光笔留言 & 场次印章
  ctx.fillStyle = '#1f1630';
  ctx.font = 'bold 26px "KaiTi", "Microsoft YaHei", sans-serif';
  const finalMsg = (message || member.quote || '谢谢你来看今晚的演出♡').slice(0, 26);
  ctx.fillText(`“${finalMsg}”`, 44, 658);

  // 成员应援色小圆点 + 名称
  ctx.fillStyle = member.color || '#ff5ca8';
  ctx.beginPath();
  ctx.arc(54, 704, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#334155';
  ctx.font = 'bold 20px "Microsoft YaHei", sans-serif';
  ctx.fillText(`${member.name}  /  ${groupName}`, 76, 712);

  // 演出信息印章
  ctx.fillStyle = '#64748b';
  ctx.font = '16px "Microsoft YaHei", sans-serif';
  ctx.fillText(`📍 ${venueName}  ·  ${dateStr}`, 44, 756);

  // 饭撒纪念徽章
  ctx.fillStyle = member.color || '#ec4899';
  ctx.globalAlpha = 0.14;
  ctx.fillRect(435, 720, 165, 50);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = member.color || '#ec4899';
  ctx.lineWidth = 2;
  ctx.strokeRect(435, 720, 165, 50);
  ctx.fillStyle = '#1e1b4b';
  ctx.font = 'bold 17px "Microsoft YaHei", sans-serif';
  ctx.fillText(`本场饭撒 × ${resCount}`, 454, 752);

  // 角落水印
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 13px monospace';
  ctx.fillText('STARLIGHT LIVE · 特典会限定拍立得', 44, 792);

  return canvas.toDataURL('image/png');
}
