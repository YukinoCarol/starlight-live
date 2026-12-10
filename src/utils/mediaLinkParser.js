// 通用音视频外链解析器（100% 兼容手机端 iOS/Android 与 GitHub Pages 静态部署，零后端依赖！）
// 支持：B站 BV/av/b23.tv 分享文案、网易云音乐网页/手机分享链接、QQ音乐分享文案、微博视频、MP4/MP3 直链
import { SONGS } from '../data/liveData';

export function isMobileDevice() {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|HarmonyOS|Mobile|MicroMessenger/i.test(navigator.userAgent || '');
}

export function supportsTabCapture() {
  if (typeof navigator === 'undefined') return false;
  if (isMobileDevice()) return false;
  return Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === 'function');
}

export function buildBiliEmbedUrl({ bvid = '', aid = '', page = 1, autoplay = true }) {
  const qs = new URLSearchParams();
  if (bvid) qs.set('bvid', bvid);
  else if (aid) qs.set('aid', String(aid));
  qs.set('page', String(Math.max(1, Number(page) || 1)));
  qs.set('high_quality', '1');
  qs.set('danmaku', '0');
  qs.set('as_wide', '1');
  if (autoplay) qs.set('autoplay', '1');
  return `https://player.bilibili.com/player.html?${qs.toString()}`;
}

export function buildNeteaseEmbedUrl(neteaseId, autoplay = true) {
  const cleanId = String(neteaseId || '').replace(/\D+/g, '');
  return `https://music.163.com/outchain/player?type=2&id=${cleanId}&auto=${autoplay ? '1' : '0'}&height=66`;
}

// 从分享文案中提取标题（兼容 B站【标题】、网易云/QQ音乐《歌名》等常见手机 App 分享格式）
export function extractTitleFromShareText(rawText = '') {
  const text = String(rawText || '').trim();
  const book = text.match(/《([^》]{1,40})》/);
  if (book) return book[1].trim();
  const bracket = text.match(/【([^】]{2,50})】/);
  if (bracket) return bracket[1].trim();
  const quoted = text.match(/「([^」]{1,40})」/);
  if (quoted) return quoted[1].trim();
  const beforeHttp = text.split(/https?:\/\//i)[0].replace(/分享.*的单曲/g, '').trim();
  if (beforeHttp.length >= 2 && beforeHttp.length <= 46) return beforeHttp;
  return '';
}

// 按分享文案中的歌名，匹配内置官方原唱曲库（当遇到 b23.tv / QQ音乐 / 163cn.tv 短链无法跨域展开时自动命中真原唱！）
export function matchBuiltinOfficialSong(rawText = '') {
  const norm = String(rawText || '')
    .toLowerCase()
    .replace(/[\s·\-_/()（）《》【】「」!?！？☆♡]+/g, '');
  if (!norm || norm.length < 2) return null;

  for (const s of SONGS) {
    if (!s.bvid && !s.neteaseId) continue;
    const pureSongName = (s.title.split('·')[0] || s.title)
      .replace(/（[^）]*）/g, '')
      .replace(/\([^)]*\)/g, '')
      .trim()
      .toLowerCase()
      .replace(/[\s·\-_/()（）《》【】「」!?！？☆♡]+/g, '');
    if (pureSongName.length >= 2 && norm.includes(pureSongName)) {
      return s;
    }
  }
  return null;
}

/**
 * 纯前端客户端通用链接解析（手机 & GitHub Pages 静态部署 100% 可用！）
 * 当本地 Vite 代理 `/api/resolve-video` 不可用时无缝接管，绝不把手机端引流到不可用的“电脑捕获标签页”。
 */
export function parseExternalMediaClientSide(rawInput = '') {
  const raw = String(rawInput || '').trim();
  if (!raw) return null;

  const extractedUrl = raw.match(/https?:\/\/[^\s"'<>]+/i)?.[0] || raw;
  const guessTitle = extractTitleFromShareText(raw);

  // 1. B站 BV / av 链接或纯 BV 号 -> 官方 HTML5 嵌入式直播（手机/电脑全端零风控秒播！）
  const bvMatch = raw.match(/BV[0-9A-Za-z]{10}/);
  const avMatch = !bvMatch ? raw.match(/(?:^|[^a-zA-Z0-9])av(\d{4,12})(?:[^0-9]|$)/i) : null;
  const pageMatch = extractedUrl.match(/[?&]p=(\d+)/i);
  const page = pageMatch ? Math.max(1, Number(pageMatch[1]) || 1) : 1;

  if (bvMatch || avMatch) {
    const bvid = bvMatch ? bvMatch[0] : '';
    const aid = avMatch ? avMatch[1] : '';
    const sourceUrl = bvid
      ? `https://www.bilibili.com/video/${bvid}${page > 1 ? `?p=${page}` : ''}`
      : `https://www.bilibili.com/video/av${aid}${page > 1 ? `?p=${page}` : ''}`;
    return {
      ok: true,
      platform: 'bilibili',
      mode: 'embed-bili',
      bvid,
      aid,
      page,
      title: guessTitle || `B站现场 · ${bvid || 'av' + aid}`,
      author: 'Bilibili 官方播放器',
      duration: 220,
      embedUrl: buildBiliEmbedUrl({ bvid, aid, page, autoplay: true }),
      sourceUrl,
      note: '已启用 B站官方 HTML5 直嵌播放器（手机/电脑全端零风控有声播放，3D 舞台节拍同步不遮挡偶像！）',
    };
  }

  // 2. 网易云音乐单曲链接（桌面端 music.163.com / 手机端 y.music.163.com/m/song?id=xxx）
  const isNeteaseUrl = /music\.163\.com|163cn\.tv/i.test(raw);
  const neteaseIdMatch = isNeteaseUrl ? raw.match(/[?&#]id=(\d{5,14})/i) : null;
  if (neteaseIdMatch) {
    const neteaseId = neteaseIdMatch[1];
    const sourceUrl = `https://music.163.com/#/song?id=${neteaseId}`;
    return {
      ok: true,
      platform: 'netease',
      mode: 'embed-netease',
      neteaseId,
      title: guessTitle || `网易云音乐 · #${neteaseId}`,
      author: '网易云音乐官方外链',
      duration: 220,
      embedUrl: buildNeteaseEmbedUrl(neteaseId, true),
      sourceUrl,
      note: '已启用网易云音乐官方外链播放器（手机/电脑通用，零流量成本直接听原唱！）',
    };
  }

  // 3. B站手机 App 短链 b23.tv/xxxx（手机端最常见的分享格式！）
  const b23Match = raw.match(/https?:\/\/b23\.tv\/[0-9A-Za-z]+/i);
  if (b23Match) {
    const shortUrl = b23Match[0];
    const builtin = matchBuiltinOfficialSong(raw);
    if (builtin) {
      return {
        ok: true,
        platform: builtin.bvid ? 'bilibili' : 'netease',
        mode: builtin.bvid ? 'embed-bili' : 'embed-netease',
        bvid: builtin.bvid || '',
        neteaseId: builtin.neteaseId || '',
        page: 1,
        bpm: builtin.bpm,
        title: builtin.title,
        author: builtin.officialSource || '官方预设曲库自动命中',
        duration: builtin.duration || 215,
        embedUrl: builtin.bvid
          ? buildBiliEmbedUrl({ bvid: builtin.bvid, autoplay: true })
          : buildNeteaseEmbedUrl(builtin.neteaseId, true),
        sourceUrl: shortUrl,
        note: `已从手机分享文案自动匹配内置官方原唱「${builtin.title}」，手机端直接开播！`,
      };
    }
    return {
      ok: true,
      platform: 'bilibili',
      mode: 'b23-pending',
      title: guessTitle || 'B站手机分享短链 (b23.tv)',
      author: 'Bilibili 手机分享',
      duration: 215,
      embedUrl: shortUrl,
      sourceUrl: shortUrl,
      note: 'b23.tv 短链在纯静态网页下受跨域限制无法自动展开：点「打开原视频」复制地址栏里的 BV 号粘贴进来即可手机端秒播！或切「后台听歌同步模式」。',
    };
  }

  // 4. 网易云短链 (163cn.tv) / QQ音乐分享链接 (y.qq.com / c6.y.qq.com)
  if (/163cn\.tv|y\.qq\.com|qq\.com\/.*song/i.test(raw)) {
    const isQQ = /qq\.com/i.test(raw);
    const builtin = matchBuiltinOfficialSong(raw);
    if (builtin) {
      return {
        ok: true,
        platform: builtin.neteaseId ? 'netease' : 'bilibili',
        mode: builtin.neteaseId ? 'embed-netease' : 'embed-bili',
        bvid: builtin.bvid || '',
        neteaseId: builtin.neteaseId || '',
        bpm: builtin.bpm,
        title: builtin.title,
        author: builtin.officialSource || '官方原唱曲库自动匹配',
        duration: builtin.duration || 215,
        embedUrl: builtin.neteaseId
          ? buildNeteaseEmbedUrl(builtin.neteaseId, true)
          : buildBiliEmbedUrl({ bvid: builtin.bvid, autoplay: true }),
        sourceUrl: extractedUrl,
        note: `已从${isQQ ? 'QQ音乐' : '网易云'}分享文案自动匹配内置官方原唱「${builtin.title}」，手机/电脑直接播放！`,
      };
    }
    return {
      ok: true,
      platform: isQQ ? 'qqmusic' : 'netease',
      mode: 'bg-sync',
      title: guessTitle || (isQQ ? 'QQ音乐曲目（后台同步）' : '网易云短链曲目（后台同步）'),
      author: isQQ ? 'QQ音乐' : '网易云音乐',
      duration: 215,
      embedUrl: extractedUrl,
      sourceUrl: extractedUrl,
      note: isQQ
        ? 'QQ音乐不支持外部网页直嵌，已自动切为「🎧 后台听歌节拍同步」：手机后台播 QQ音乐，前台 3D 舞台自动按节拍同步应援！'
        : '网易云短链受跨域限制，可点链接打开后复制带 ?id=数字 的完整网址，或直接在手机后台播放网易云配合前台 3D 应援！',
    };
  }

  // 5. 微博视频链接
  const fidMatch = raw.match(/1034:\d+/);
  if (fidMatch || /weibo\.com|weibo\.cn/i.test(extractedUrl)) {
    const fid = fidMatch ? fidMatch[0] : '';
    const clean = fid ? `https://weibo.com/tv/show/${fid}` : extractedUrl;
    const builtin = matchBuiltinOfficialSong(raw);
    if (builtin) {
      return {
        ok: true,
        platform: builtin.bvid ? 'bilibili' : 'netease',
        mode: builtin.bvid ? 'embed-bili' : 'embed-netease',
        bvid: builtin.bvid || '',
        neteaseId: builtin.neteaseId || '',
        bpm: builtin.bpm,
        title: builtin.title,
        author: builtin.officialSource || '官方曲库自动匹配',
        duration: builtin.duration || 215,
        embedUrl: builtin.bvid
          ? buildBiliEmbedUrl({ bvid: builtin.bvid, autoplay: true })
          : buildNeteaseEmbedUrl(builtin.neteaseId, true),
        sourceUrl: clean,
        note: `已从微博分享文案识别并匹配官方原唱「${builtin.title}」！`,
      };
    }
    return {
      ok: true,
      platform: 'weibo',
      mode: supportsTabCapture() ? 'tab-capture' : 'bg-sync',
      fid,
      title: guessTitle || '微博地偶现场视频',
      author: '微博视频',
      duration: 210,
      embedUrl: clean,
      sourceUrl: clean,
      note: supportsTabCapture()
        ? '微博网页端禁止跨站嵌入：电脑端可点「打开原视频」+「捕获标签页直投 3D 巨幕」无遮挡播放！'
        : '微博禁止外站嵌入：已为您同步识别团体与应援色，并开启「🎧 后台同步模式」（也支持导入本地视频 MP4）。',
    };
  }

  // 6. 直链音视频（MP4 / WebM / MP3 / M4A / WAV / OGG）—— 静态站直接原生播放，不走不存在的本地代理！
  if (/\.(mp4|webm|ogg|mp3|m4a|wav|aac)(\?|$)/i.test(extractedUrl)) {
    const isAudioOnly = /\.(mp3|m4a|wav|aac)(\?|$)/i.test(extractedUrl);
    return {
      ok: true,
      platform: 'direct',
      mode: isAudioOnly ? 'audio' : 'video',
      title: guessTitle || (isAudioOnly ? '外部音频直链' : '外部视频直链'),
      author: '直链媒体',
      duration: 210,
      embedUrl: extractedUrl,
      sourceUrl: extractedUrl,
      note: isAudioOnly ? '已直接挂载外部音频直链！' : '已直接挂载原生 MP4/WebM 视频流到 3D 舞台大屏！',
    };
  }

  return null;
}
