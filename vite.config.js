import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { Readable } from 'node:stream';

const STANDARD_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// 内存缓存解析出的 B站 MP4 直链（有效期 20 分钟，到期自动刷新，收藏库永不过期）
const biliStreamCache = new Map();

function isSafeExternalHttpUrl(raw) {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '::1' ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function resolveBilibiliPlayable({ bvid = '', aid = '', page = 1 }) {
  const key = `${bvid || 'av' + aid}:p${page}`;
  const cached = biliStreamCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached;
  }

  const pageQuery = bvid ? `bvid=${encodeURIComponent(bvid)}` : `aid=${encodeURIComponent(aid)}`;
  const pRes = await fetch(`https://api.bilibili.com/x/player/pagelist?${pageQuery}`, {
    headers: { 'User-Agent': STANDARD_UA, Referer: 'https://www.bilibili.com/' },
  });
  if (!pRes.ok) {
    throw new Error(`pagelist HTTP ${pRes.status}`);
  }
  const pJson = await pRes.json();
  const pages = Array.isArray(pJson?.data) ? pJson.data : [];
  if (pJson?.code !== 0 || pages.length === 0) {
    throw new Error(pJson?.message || '未找到分P信息');
  }
  const targetPage = pages[Math.max(0, Math.min(pages.length - 1, page - 1))] || pages[0];
  const cid = targetPage.cid;
  const partTitle = (targetPage.part || '').trim();
  const duration = Number(targetPage.duration) || 210;

  // 调用 B站公开 HTML5 渐进式 MP4 播放流接口（音画合一，可直接作为 Three.js 原生 VideoTexture 渲染！）
  const playUrl = `https://api.bilibili.com/x/player/playurl?${pageQuery}&cid=${cid}&qn=64&fnval=1&platform=html5&high_quality=1`;
  const tagsUrl = bvid
    ? `https://api.bilibili.com/x/tag/archive/tags?bvid=${encodeURIComponent(bvid)}`
    : `https://api.bilibili.com/x/tag/archive/tags?aid=${encodeURIComponent(aid)}`;

  const [uRes, tRes] = await Promise.all([
    fetch(playUrl, { headers: { 'User-Agent': STANDARD_UA, Referer: 'https://www.bilibili.com/' } }),
    fetch(tagsUrl, { headers: { 'User-Agent': STANDARD_UA, Referer: 'https://www.bilibili.com/' } }).catch(() => null),
  ]);

  let tags = [];
  if (tRes && tRes.ok) {
    try {
      const tJson = await tRes.json();
      if (tJson?.code === 0 && Array.isArray(tJson.data)) {
        tags = tJson.data.map((x) => x.tag_name).filter(Boolean).slice(0, 20);
      }
    } catch {
      // ignore tag parse error
    }
  }

  if (!uRes.ok) {
    throw new Error(`playurl HTTP ${uRes.status}`);
  }
  const uJson = await uRes.json();
  const durl = uJson?.data?.durl?.[0];
  if (uJson?.code !== 0 || !durl?.url) {
    throw new Error(uJson?.message || '该视频需登录或无公开 HTML5 流');
  }

  const qualityLabel = uJson?.data?.quality >= 64 ? '720P MP4' : '标清 MP4';
  const entry = {
    bvid,
    aid,
    cid,
    page,
    partTitle,
    duration,
    tags,
    qualityLabel,
    mp4Url: durl.url,
    expiresAt: Date.now() + 20 * 60 * 1000,
  };
  biliStreamCache.set(key, entry);
  return entry;
}

// 公共 MediaWiki (cpop.fandom.com) 在线兜底查询：当链接包含未内置的新地偶团名时，尝试提取公开词条里的成员与官博应援色
const WIKI_COLOR_MAP = [
  ['pink', '#ff6fa5', '粉色'],
  ['red', '#ef4444', '红色'],
  ['light blue', '#38bdf8', '水色'],
  ['sky', '#38bdf8', '水色'],
  ['aqua', '#38bdf8', '水色'],
  ['blue', '#2563eb', '蓝色'],
  ['yellow', '#facc15', '黄色'],
  ['gold', '#f59e0b', '金色'],
  ['orange', '#fb923c', '橙色'],
  ['green', '#22c55e', '绿色'],
  ['mint', '#6becc3', '薄荷绿'],
  ['purple', '#a855f7', '紫色'],
  ['violet', '#a855f7', '紫色'],
  ['white', '#f8fafc', '白色'],
  ['black', '#334155', '黑色'],
  ['magenta', '#e879f9', '洋红色'],
];

async function lookupIdolGroupOnPublicWiki(query) {
  const q = String(query || '').trim();
  if (!q || q.length < 2) return null;
  try {
    const sRes = await fetch(
      `https://cpop.fandom.com/api.php?action=opensearch&search=${encodeURIComponent(q)}&limit=3&format=json`,
      { headers: { 'User-Agent': STANDARD_UA } }
    );
    if (!sRes.ok) return null;
    const sJson = await sRes.json();
    const titles = Array.isArray(sJson?.[1]) ? sJson[1] : [];
    if (!titles.length) return null;
    const pageTitle = titles[0];

    const pRes = await fetch(
      `https://cpop.fandom.com/api.php?action=parse&page=${encodeURIComponent(pageTitle)}&prop=wikitext&format=json`,
      { headers: { 'User-Agent': STANDARD_UA } }
    );
    if (!pRes.ok) return null;
    const pJson = await pRes.json();
    const wiki = pJson?.parse?.wikitext?.['*'] || '';
    if (!wiki) return null;

    const weiboMatch = wiki.match(/weibo\.com\/(?:u\/|n\/)?([^\s\]|}<>"']+)/i);
    const weiboHandle = weiboMatch ? `@${decodeURIComponent(weiboMatch[1])}` : `@${pageTitle}`;

    // 提取 Members 区块中的行项目（* [[Name]] ... 或表格行）
    const membersSection = wiki.match(/==\s*Members\s*==([\s\S]{0,3500}?)(?:\n==|$)/i)?.[1] || wiki.slice(0, 3500);
    const lines = membersSection.split(/\r?\n/);
    const members = [];
    const seen = new Set();

    for (const line of lines) {
      if (!/^\*|\|\s*\[\[/.test(line.trim())) continue;
      if (/former|graduated|前成员|毕业/i.test(line)) break;
      const nameMatch = line.match(/\[\[(?:[^\]|]+\|)?([^\]]+)\]\]/);
      if (!nameMatch) continue;
      const rawName = nameMatch[1].replace(/\s*\([^)]*\)\s*/g, '').trim();
      if (!rawName || rawName.length > 24 || seen.has(rawName.toLowerCase())) continue;
      seen.add(rawName.toLowerCase());

      const low = line.toLowerCase();
      let picked = null;
      for (const [k, hex, cn] of WIKI_COLOR_MAP) {
        if (low.includes(k)) {
          picked = { hex, cn };
          break;
        }
      }
      const fallbackPalette = [
        ['#ff5ca8', '粉色'],
        ['#ef4444', '红色'],
        ['#38bdf8', '水色'],
        ['#facc15', '黄色'],
        ['#22c55e', '绿色'],
        ['#a855f7', '紫色'],
        ['#f8fafc', '白色'],
        ['#fb923c', '橙色'],
      ];
      const fb = fallbackPalette[members.length % fallbackPalette.length];
      members.push({
        id: `wiki-${members.length + 1}`,
        name: rawName,
        en: rawName,
        color: picked ? picked.hex : fb[0],
        colorName: picked ? picked.cn : fb[1],
        quote: `${rawName}看到你的应援棒啦！谢谢支持♡`,
      });
      if (members.length >= 10) break;
    }

    if (members.length < 2) return null;
    return {
      id: `cn-wiki-${pageTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      name: pageTitle,
      city: '中国地偶',
      tag: 'Wiki / 官博联动',
      tagline: `来自公开中国偶像资料库的实时检索结果（共 ${members.length} 名成员）`,
      weiboHandle,
      weiboUrl: weiboMatch ? `https://weibo.com/${weiboMatch[1]}` : `https://s.weibo.com/user?q=${encodeURIComponent(pageTitle)}`,
      source: '在线资料库 (Cpop Wiki)',
      themeColor: members[0].color,
      aliases: [pageTitle.toLowerCase()],
      members,
    };
  } catch {
    return null;
  }
}

// 本地开发中间件：解析外部视频链接 + 同源 Range 流代理（实现原生 WebGL 3D 巨幕渲染，彻底告别 2D 遮挡与 CORS 黑屏！）
function externalVideoResolverPlugin() {
  return {
    name: 'external-video-resolver',
    configureServer(server) {
      // 1. 解析 B站 / 微博 / 直链 MP4
      server.middlewares.use('/api/resolve-video', async (req, res) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        try {
          const urlObj = new URL(req.url, 'http://127.0.0.1');
          const rawInput = (urlObj.searchParams.get('url') || '').trim();
          if (!rawInput) {
            res.statusCode = 400;
            res.end(JSON.stringify({ ok: false, error: '请输入视频链接或 BV 号' }));
            return;
          }

          // 从手机复制的整段分享文案中提取真正 URL
          const urlExtract = rawInput.match(/https?:\/\/[^\s"'<>]+/i);
          let rawUrl = urlExtract ? urlExtract[0] : rawInput;
          const bracketTitle = rawInput.match(/【([^】]{2,48})】/)?.[1] || '';

          const bareBv = rawInput.match(/\b(BV[0-9A-Za-z]{10})\b/);
          if (bareBv && !urlExtract) {
            rawUrl = `https://www.bilibili.com/video/${bareBv[1]}`;
          }

          // 展开 b23.tv 短链
          if (/b23\.tv\//i.test(rawUrl)) {
            try {
              const r = await fetch(rawUrl, {
                redirect: 'follow',
                headers: { 'User-Agent': STANDARD_UA },
              });
              if (r.url) rawUrl = r.url;
            } catch {
              // ignore timeout
            }
          }

          // A. Bilibili：解析公开 HTML5 音画合一 MP4，并通过本地同源 /api/video-proxy 作为真 3D VideoTexture 播放！
          const bvMatch = rawUrl.match(/BV[0-9A-Za-z]{10}/) || rawInput.match(/BV[0-9A-Za-z]{10}/);
          const avMatch = rawUrl.match(/(?:\/av|aid=)(\d+)/i);
          if (bvMatch || avMatch || /bilibili\.com|b23\.tv/i.test(rawUrl)) {
            const bvid = bvMatch ? bvMatch[0] : '';
            const aid = avMatch ? avMatch[1] : '';
            const pageMatch = rawUrl.match(/[?&]p=(\d+)/);
            const page = pageMatch ? Math.max(1, Number(pageMatch[1])) : 1;
            const sourceUrl = bvid
              ? `https://www.bilibili.com/video/${bvid}${page > 1 ? `?p=${page}` : ''}`
              : aid
              ? `https://www.bilibili.com/video/av${aid}`
              : rawUrl;

            if (!bvid && !aid) {
              res.end(
                JSON.stringify({
                  ok: true,
                  platform: 'bilibili',
                  mode: 'tab-capture',
                  title: bracketTitle || 'B站视频（未识别到BV号，推荐标签页直投）',
                  author: 'Bilibili',
                  duration: 210,
                  embedUrl: rawUrl,
                  sourceUrl,
                  note: '未识别到有效 BV/av 号，请点「新窗口打开」并用「捕获标签页直投 3D 巨幕」播放！',
                })
              );
              return;
            }

            try {
              const stream = await resolveBilibiliPlayable({ bvid, aid, page });
              const title =
                bracketTitle ||
                (stream.partTitle && stream.partTitle.length >= 2 ? stream.partTitle : '') ||
                (bvid ? `B站现场 · ${bvid}` : `B站现场 · av${aid}`);
              const proxyQuery = bvid
                ? `bvid=${encodeURIComponent(bvid)}&p=${page}`
                : `aid=${encodeURIComponent(aid)}&p=${page}`;

              res.end(
                JSON.stringify({
                  ok: true,
                  platform: 'bilibili',
                  mode: 'video',
                  bvid,
                  aid,
                  page,
                  title,
                  author: `Bilibili · ${stream.qualityLabel}`,
                  duration: stream.duration,
                  tags: stream.tags || [],
                  embedUrl: `/api/video-proxy?${proxyQuery}`,
                  sourceUrl,
                  note: `已直连 B站 ${stream.qualityLabel} 原生流 -> 真 3D 舞台巨幕渲染（3D 偶像立体站立在画面前方，绝不遮挡，且现场灯光随原声实时律动！）`,
                })
              );
              return;
            } catch (err) {
              res.end(
                JSON.stringify({
                  ok: true,
                  platform: 'bilibili',
                  mode: 'tab-capture',
                  bvid,
                  title: bracketTitle || (bvid ? `B站现场 · ${bvid}` : `B站现场 · av${aid}`),
                  author: 'Bilibili',
                  duration: 210,
                  embedUrl: sourceUrl,
                  sourceUrl,
                  note: `该 B站视频暂无法直接获取公开流（${err?.message || '需登录/大会员'}），请点「新窗口打开」后用「捕获标签页直投 3D 巨幕」即可无遮挡播放！`,
                })
              );
              return;
            }
          }

          // B. 直链 MP4 / WebM / OGG / MP3 / 微博 CDN 直链 -> 同源 Range 代理直投真 3D VideoTexture！
          if (/\.(mp4|webm|ogg|mp3|wav|m4a)(\?|$)/i.test(rawUrl) || /weibocdn\.com\/.*\.(mp4|mov)/i.test(rawUrl)) {
            const name = decodeURIComponent(rawUrl.split('/').pop()?.split('?')[0] || '外部直链视频');
            res.end(
              JSON.stringify({
                ok: true,
                platform: /weibocdn\.com/i.test(rawUrl) ? 'weibo' : 'direct',
                mode: 'video',
                title: bracketTitle || name.replace(/\.[^.]+$/, ''),
                author: '直链视频',
                duration: 210,
                embedUrl: `/api/video-proxy?url=${encodeURIComponent(rawUrl)}`,
                sourceUrl: rawUrl,
                note: '已通过本地同源代理直连真 3D 舞台巨幕（支持进度拖拽与音频律动，绝不遮挡 3D 偶像！）',
              })
            );
            return;
          }

          // C. 微博网页链接（微博全站强制 X-Frame-Options 禁嵌 + Sina Visitor 登录墙，必须尊重平台限制并引导标签页捕获直投真 3D 大屏）
          if (/weibo\.com|weibo\.cn|miaopai\.com/i.test(rawUrl)) {
            const fidMatch = rawUrl.match(/1034:\d+/);
            const fid = fidMatch ? fidMatch[0] : '';
            const cleanUrl = fid ? `https://weibo.com/tv/show/${fid}` : rawUrl;
            const title = bracketTitle || (fid ? `微博现场 · ${fid.slice(-6)}` : '微博地偶现场视频');

            res.end(
              JSON.stringify({
                ok: true,
                platform: 'weibo',
                mode: 'tab-capture',
                fid,
                title,
                author: '微博视频',
                duration: 210,
                embedUrl: cleanUrl,
                sourceUrl: cleanUrl,
                note: '微博网页端启用防跨站嵌入与访客登录验证，无法直接抓取视频流；请点「① 新窗口打开微博」播放后，再点「② 捕获标签页直投 3D 巨幕」，画面会直接贴在真 3D 舞台巨幕上，3D 偶像立体挡在前方不遮挡！',
              })
            );
            return;
          }

          // D. 其他平台（抖音/小红书等）-> 同样走标签页直投真 3D 巨幕
          res.end(
            JSON.stringify({
              ok: true,
              platform: 'web',
              mode: 'tab-capture',
              title: bracketTitle || '外部平台现场视频',
              author: '全平台直投',
              duration: 210,
              embedUrl: rawUrl,
              sourceUrl: rawUrl,
              note: '请点「① 新窗口打开原视频」播放后，再用「② 捕获标签页直投 3D 巨幕」，画面原生渲染在 3D 舞台后方大屏，绝不遮挡舞台偶像！',
            })
          );
        } catch (err) {
          res.statusCode = 500;
          res.end(JSON.stringify({ ok: false, error: err?.message || '解析异常' }));
        }
      });

      // 1.5 在线中国偶像团体资料兜底查询（供未内置在本地官博库的冷门/新团体使用）
      server.middlewares.use('/api/lookup-idol-group', async (req, res) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        try {
          const urlObj = new URL(req.url, 'http://127.0.0.1');
          const q = (urlObj.searchParams.get('q') || '').trim();
          const group = await lookupIdolGroupOnPublicWiki(q);
          if (group) {
            res.end(JSON.stringify({ ok: true, group }));
          } else {
            res.end(JSON.stringify({ ok: false }));
          }
        } catch {
          res.end(JSON.stringify({ ok: false }));
        }
      });

      // 2. 同源 MP4/音视频 Range 流代理（解决 Referer 403 与 WebGL VideoTexture CORS 跨域污染！）
      server.middlewares.use('/api/video-proxy', async (req, res) => {
        const controller = new AbortController();
        req.on('close', () => controller.abort());

        try {
          const urlObj = new URL(req.url, 'http://127.0.0.1');
          const bvid = (urlObj.searchParams.get('bvid') || '').trim();
          const aid = (urlObj.searchParams.get('aid') || '').trim();
          const page = Math.max(1, Number(urlObj.searchParams.get('p') || '1') || 1);
          let targetUrl = (urlObj.searchParams.get('url') || '').trim();
          let referer = '';

          if (bvid || aid) {
            const stream = await resolveBilibiliPlayable({ bvid, aid, page });
            targetUrl = stream.mp4Url;
            referer = 'https://www.bilibili.com/';
          } else {
            if (!isSafeExternalHttpUrl(targetUrl)) {
              res.statusCode = 400;
              res.end('Invalid or disallowed video URL');
              return;
            }
            if (/bilivideo\.com|bilibili\.com/i.test(targetUrl)) {
              referer = 'https://www.bilibili.com/';
            } else if (/weibocdn\.com|weibo\.com/i.test(targetUrl)) {
              referer = 'https://weibo.com/';
            }
          }

          const upstreamHeaders = {
            'User-Agent': STANDARD_UA,
          };
          if (referer) upstreamHeaders.Referer = referer;
          if (req.headers.range) upstreamHeaders.Range = req.headers.range;

          let upstream = await fetch(targetUrl, {
            method: req.method === 'HEAD' ? 'HEAD' : 'GET',
            headers: upstreamHeaders,
            signal: controller.signal,
          });

          // 若缓存的 B站直链碰巧过期（403/410），清缓存重拉一次
          if ((bvid || aid) && (upstream.status === 403 || upstream.status === 410)) {
            biliStreamCache.delete(`${bvid || 'av' + aid}:p${page}`);
            const fresh = await resolveBilibiliPlayable({ bvid, aid, page });
            upstream = await fetch(fresh.mp4Url, {
              method: req.method === 'HEAD' ? 'HEAD' : 'GET',
              headers: upstreamHeaders,
              signal: controller.signal,
            });
          }

          res.statusCode = upstream.status;
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
          const ct = upstream.headers.get('content-type');
          if (ct) res.setHeader('Content-Type', ct);
          const cl = upstream.headers.get('content-length');
          if (cl) res.setHeader('Content-Length', cl);
          const cr = upstream.headers.get('content-range');
          if (cr) res.setHeader('Content-Range', cr);
          res.setHeader('Cache-Control', 'no-store');

          if (req.method === 'HEAD' || !upstream.body) {
            res.end();
            return;
          }

          const nodeStream = Readable.fromWeb(upstream.body);
          nodeStream.on('error', () => {
            if (!res.headersSent) res.statusCode = 502;
            res.end();
          });
          nodeStream.pipe(res);
        } catch (err) {
          if (err?.name === 'AbortError') return;
          if (!res.headersSent) {
            res.statusCode = 502;
            res.end(`Video proxy error: ${err?.message || 'unknown'}`);
          } else {
            res.end();
          }
        }
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), externalVideoResolverPlugin()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    watch: {
      ignored: ['**/release/**'],
    },
  },
});
