import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const gltfLoader = new GLTFLoader();
const stageJsonCache = new Map();
const glbSourceCache = new Map();
const textureCache = new Map();

const TINT_ROLE_MAP = {
  ART_primary: 'primary',
  ART_secondary: 'secondary',
  ART_roof: 'primary',
  'ART_roof-flip': 'secondary',
};

function decodeBase64ToArrayBuffer(b64) {
  const bin = atob(b64);
  const len = bin.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

function loadImageTexture(src) {
  if (!src) return Promise.resolve(null);
  if (textureCache.has(src)) return textureCache.get(src);
  const p = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      resolve(tex);
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
  textureCache.set(src, p);
  return p;
}

// 1:1 复刻 STARRY 工作台的 GLB 解析与 Z-up 归一化（支持单部件与完整场景）
async function parseGlbSource(cacheKey, source) {
  if (glbSourceCache.has(cacheKey)) {
    return glbSourceCache.get(cacheKey);
  }
  const promise = (async () => {
    const buffer = decodeBase64ToArrayBuffer(source.data);
    const gltf = await gltfLoader.parseAsync(buffer, '');
    const wrapper = new THREE.Group();
    wrapper.rotation.x = Math.PI / 2; // glTF Y-up -> STARRY Z-up
    wrapper.add(gltf.scene);
    wrapper.updateMatrixWorld(true);

    const parts = [];
    wrapper.traverse((node) => {
      if (!node.isMesh || !node.geometry) return;
      const geo = node.geometry.clone();
      geo.applyMatrix4(node.matrixWorld);
      geo.computeBoundingBox();
      const center = geo.boundingBox.getCenter(new THREE.Vector3());
      const size = geo.boundingBox.getSize(new THREE.Vector3());
      geo.translate(-center.x, -center.y, -center.z);
      const mesh = new THREE.Mesh(geo, node.material);
      mesh.name = node.name;
      mesh.position.copy(center);
      parts.push({
        mesh,
        center: center.toArray(),
        size: size.toArray(),
        name: node.name,
      });
    });

    if (!parts.length) {
      throw new Error(`GLB source empty: ${source.name || cacheKey}`);
    }

    const group = new THREE.Group();
    parts.forEach((p) => group.add(p.mesh));
    const box = new THREE.Box3().setFromObject(group);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    group.children.forEach((child) => child.position.sub(center));
    group.updateMatrixWorld(true);

    return {
      group,
      parts,
      center: center.toArray(),
      size: size.toArray(),
    };
  })();

  glbSourceCache.set(cacheKey, promise);
  try {
    return await promise;
  } catch (err) {
    glbSourceCache.delete(cacheKey);
    throw err;
  }
}

function makeStdMat(color = '#aaaaaa', extra = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.72,
    metalness: 0.08,
    ...extra,
  });
}

function addBox(parent, size, pos, color, extra = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), makeStdMat(color, extra));
  mesh.position.set(pos[0], pos[1], pos[2]);
  parent.add(mesh);
  return mesh;
}

function addCyl(parent, rTop, rBot, height, pos, mat, segs = 14) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, height, segs), mat);
  mesh.rotation.x = Math.PI / 2; // Cylinder 默认 Y-up -> 旋到 STARRY Z-up
  mesh.position.set(pos[0], pos[1], pos[2]);
  parent.add(mesh);
  return mesh;
}

function normalizeSceneryToSize(group, targetSize) {
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  if (box.isEmpty()) return;
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  for (const child of group.children) {
    child.position.sub(center);
  }
  group.scale.set(
    targetSize[0] / Math.max(size.x, 1e-5),
    targetSize[1] / Math.max(size.y, 1e-5),
    targetSize[2] / Math.max(size.z, 1e-5)
  );
  group.updateMatrixWorld(true);
}

// 舞美道具（生诞祭蝴蝶结 / 罗马柱 / 棉花云 / 气球柱 / 气球拱门 / KT 立牌）
async function buildSceneryProp(obj) {
  const grp = new THREE.Group();
  const [sx, sy, sz] = obj.size || [1, 1, 1];
  const color = obj.color || '#eeeae2';
  const secColor = obj.secondaryColor || '#fffdf5';
  const propType = obj.propType || 'box';

  if (propType === 'column') {
    const mat = makeStdMat(color, { roughness: 0.62 });
    addBox(grp, [sx, sx, 0.05], [0, 0, 0.025], color);
    addBox(grp, [sx * 0.88, sx * 0.88, 0.06], [0, 0, 0.08], color);
    const shaftH = Math.max(0.2, sz - 0.36);
    addCyl(grp, sx * 0.27, sx * 0.3, shaftH, [0, 0, 0.14 + shaftH / 2], mat, 20);
    addBox(grp, [sx * 0.94, sx * 0.94, 0.08], [0, 0, sz - 0.04], color);
  } else if (propType === 'cloud') {
    const mat = makeStdMat(color, { roughness: 0.98, metalness: 0 });
    let seed = 371;
    const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0), seed / 4294967296);
    for (let i = 0; i < 16; i++) {
      const rx = i < 6 ? -0.65 + i * 0.26 : (rand() - 0.5) * 1.25;
      const ry = (rand() - 0.5) * 0.44;
      const rz = (rand() - 0.5) * 0.32;
      const r = 0.22 + rand() * 0.18;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), mat);
      puff.position.set(rx, ry, rz);
      grp.add(puff);
    }
  } else if (propType === 'bow') {
    const mat = makeStdMat(color, { roughness: 0.5, metalness: 0.12, side: THREE.DoubleSide });
    const knot = new THREE.Mesh(new THREE.SphereGeometry(sx * 0.11, 10, 10), mat);
    knot.position.set(0, 0, sz * 0.32);
    grp.add(knot);
    for (const dir of [-1, 1]) {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(sx * 0.22, sx * 0.065, 8, 16), mat);
      loop.scale.set(1.25, 0.55, 0.85);
      loop.position.set(dir * sx * 0.26, 0, sz * 0.34);
      loop.rotation.y = dir * 0.25;
      grp.add(loop);

      const tail = new THREE.Mesh(new THREE.BoxGeometry(sx * 0.14, sy * 0.24, sz * 0.55), mat);
      tail.position.set(dir * sx * 0.14, 0, 0.02);
      tail.rotation.y = -dir * 0.18;
      grp.add(tail);
    }
  } else if (propType === 'balloonColumn') {
    const matA = makeStdMat(color, { roughness: 0.26, metalness: 0.12 });
    const matB = makeStdMat(secColor, { roughness: 0.28, metalness: 0.08 });
    const poleMat = makeStdMat('#cbd5e1', { metalness: 0.55, roughness: 0.35 });
    for (let h = 0; h < 4; h++) {
      const a = (h * Math.PI) / 2 + Math.PI / 4;
      const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), matB);
      b1.position.set(Math.cos(a) * 0.16, Math.sin(a) * 0.16, 0.14);
      const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), matA);
      b2.position.set(Math.cos(a) * 0.13, Math.sin(a) * 0.13, 0.33);
      grp.add(b1, b2);
    }
    addCyl(grp, 0.012, 0.014, 1.2, [0, 0, 0.7], poleMat, 8);
    const topBall = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 12), matA);
    topBall.position.set(0, 0, 1.34);
    grp.add(topBall);
  } else if (propType === 'balloonArch') {
    const matA = makeStdMat(color, { roughness: 0.28, metalness: 0.1 });
    const matB = makeStdMat(secColor, { roughness: 0.3, metalness: 0.06 });
    const span = Math.max(1.2, sx);
    const archH = Math.max(1.2, sz);
    const steps = 28;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const ang = Math.PI * (1 - t);
      const ax = Math.cos(ang) * (span * 0.48);
      const az = Math.sin(ang) * (archH * 0.92);
      for (let j = 0; j < 2; j++) {
        const off = (j === 0 ? -1 : 1) * 0.12;
        const r = 0.15 + ((i + j) % 3) * 0.025;
        const b = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), (i + j) % 2 === 0 ? matA : matB);
        b.position.set(ax + off * 0.6, off * 0.5, az + (j === 0 ? 0.06 : -0.05));
        grp.add(b);
      }
    }
  } else if (propType === 'board') {
    if (obj.image) {
      const tex = await loadImageTexture(obj.image);
      const isTrans = obj.options?.transparentImage !== false;
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: isTrans,
        alphaTest: isTrans ? 0.12 : 0,
        side: THREE.DoubleSide,
        toneMapped: false,
      });
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), mat);
      plane.rotation.x = Math.PI / 2;
      grp.add(plane);
      return grp;
    }
    addBox(grp, [sx, sy, sz], [0, 0, 0], color);
    return grp;
  } else {
    addBox(grp, [sx, sy, sz], [0, 0, 0], color);
    return grp;
  }

  normalizeSceneryToSize(grp, [sx, sy, sz]);
  return grp;
}

function applyTintableColors(root, obj) {
  if (!obj.options?.tintableModel) return;
  const cloned = new Map();
  root.traverse((node) => {
    if (!node.isMesh || !node.material) return;
    const tintOne = (mat) => {
      const role = TINT_ROLE_MAP[mat?.name];
      if (!role) return mat;
      if (!cloned.has(mat)) {
        const c = mat.clone();
        c.color.set(role === 'secondary' ? obj.secondaryColor || '#ffffff' : obj.color || '#ffffff');
        cloned.set(mat, c);
      }
      return cloned.get(mat);
    };
    node.material = Array.isArray(node.material) ? node.material.map(tintOne) : tintOne(node.material);
  });
}

async function buildStageObject(stageId, obj, sources, options) {
  const root = new THREE.Group();
  root.name = obj.name || obj.id;
  const [sx, sy, sz] = obj.size || [1, 1, 1];
  const color = obj.color || '#aaaaaa';
  let screenSurface = null;
  let screenDefaultTex = null;

  if (obj.kind === 'scenery') {
    const prop = await buildSceneryProp(obj);
    root.add(prop);
  } else if (obj.kind === 'model') {
    const src = sources?.[obj.sourceId];
    if (src && src.data) {
      try {
        const parsed = await parseGlbSource(`${stageId}:${obj.sourceId}`, src);
        let meshObj;
        let baseSize;
        if (obj.part !== undefined && parsed.parts[obj.part]) {
          meshObj = parsed.parts[obj.part].mesh.clone();
          meshObj.position.set(0, 0, 0);
          baseSize = parsed.parts[obj.part].size;
        } else {
          meshObj = parsed.group.clone(true);
          baseSize = parsed.size;
        }
        meshObj.scale.set(
          sx / Math.max(baseSize[0], 1e-5),
          sy / Math.max(baseSize[1], 1e-5),
          sz / Math.max(baseSize[2], 1e-5)
        );
        applyTintableColors(meshObj, obj);
        root.add(meshObj);
      } catch {
        addBox(root, [sx, sy, sz], [0, 0, 0], color);
      }
    } else {
      addBox(root, [sx, sy, sz], [0, 0, 0], color);
    }
  } else if (obj.kind === 'speaker') {
    addBox(root, [sx, sy, sz], [0, 0, 0], color, { roughness: 0.75 });
    addBox(root, [sx * 0.88, 0.01, sz * 0.84], [0, -sy / 2 - 0.006, 0], '#0c1118', { roughness: 0.9 });
    const wooferMat = makeStdMat('#232c37', { roughness: 0.65 });
    for (const zOff of [-sz * 0.21, sz * 0.21]) {
      const cone = new THREE.Mesh(new THREE.CircleGeometry(Math.min(sx, sz) * 0.28, 16), wooferMat);
      cone.rotation.x = Math.PI / 2;
      cone.position.set(0, -sy / 2 - 0.012, zOff);
      root.add(cone);
    }
  } else if (obj.kind === 'screen') {
    addBox(root, [sx, sy, sz], [0, 0, 0], '#111820', { roughness: 0.6 });
    const isMain = obj.id === options.mainScreenId;
    const isSide = options.sideScreenIds?.includes(obj.id);

    const mat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      toneMapped: false,
      side: THREE.DoubleSide,
    });

    if (isMain && options.initialMainScreenMap) {
      mat.map = options.initialMainScreenMap;
    } else if (isSide && options.sideImagTexture) {
      mat.map = options.sideImagTexture;
    } else if (obj.image) {
      const tex = await loadImageTexture(obj.image);
      if (tex) {
        mat.map = tex;
        screenDefaultTex = tex;
      }
    }

    const plane = new THREE.Mesh(new THREE.PlaneGeometry(sx * 0.985, sz * 0.985), mat);
    plane.rotation.x = Math.PI / 2;
    plane.position.y = -sy / 2 - 0.025;
    plane.userData.isScreen = true;
    plane.userData.screenId = obj.id;
    root.add(plane);
    screenSurface = plane;
  } else if (obj.kind === 'railing') {
    const railMatOpts = { metalness: 0.72, roughness: 0.34 };
    addBox(root, [sx, sy * 0.9, 0.048], [0, 0, sz / 2 - 0.025], color, railMatOpts);
    addBox(root, [sx, sy * 0.7, 0.036], [0, 0, 0], color, railMatOpts);
    for (const lx of [-sx / 2 + 0.025, sx / 2 - 0.025]) {
      addBox(root, [0.046, sy, sz], [lx, 0, 0], color, railMatOpts);
    }
  } else if (obj.kind === 'desk') {
    addBox(root, [sx, sy, 0.06], [0, 0, sz / 2 - 0.03], color);
    for (const lx of [-sx * 0.43, sx * 0.43]) {
      for (const ly of [-sy * 0.38, sy * 0.38]) {
        addBox(root, [0.05, 0.05, Math.max(0.05, sz - 0.06)], [lx, ly, -0.03], color);
      }
    }
  } else if (obj.kind === 'light') {
    const bodyMat = makeStdMat('#303843', { metalness: 0.65, roughness: 0.38 });
    addCyl(root, Math.min(sx, sy) / 2, Math.min(sx, sy) / 2, sz * 0.7, [0, 0, -sz * 0.1], bodyMat, 12);
    const lensMat = new THREE.MeshBasicMaterial({
      color: obj.enabled === false ? '#222633' : color,
      side: THREE.DoubleSide,
    });
    const lens = new THREE.Mesh(new THREE.CircleGeometry(Math.min(sx, sy) * 0.42, 12), lensMat);
    lens.position.z = -sz * 0.45;
    root.add(lens);

    if (obj.enabled !== false && obj.beam !== false) {
      const beamLen = Math.min(6.5, obj.beamLength ?? 2.8);
      const angRad = THREE.MathUtils.degToRad(Math.min(55, obj.angle ?? 32));
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(Math.tan(angRad) * beamLen, beamLen, 16, 1, true),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.055,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
        })
      );
      cone.rotation.x = Math.PI / 2;
      cone.position.z = -sz * 0.5 - beamLen / 2;
      root.add(cone);
    }
  } else {
    addBox(root, [sx, sy, sz], [0, 0, 0], color, {
      roughness: obj.kind === 'platform' ? 0.88 : 0.72,
    });
  }

  root.position.fromArray(obj.pos || [0, 0, 0]);
  const rot = obj.rot || [0, 0, 0];
  root.rotation.set(
    THREE.MathUtils.degToRad(rot[0] || 0),
    THREE.MathUtils.degToRad(rot[1] || 0),
    THREE.MathUtils.degToRad(rot[2] || 0)
  );
  // 在沉浸第一人称演出中始终渲染所有围墙与天花（仅隐藏明确 hidden: true 的辅助物件）
  root.visible = !obj.hidden;

  return { root, screenSurface, screenDefaultTex };
}

function isFrontBarrierObject(obj, starryConfig) {
  if (!starryConfig?.frontRailY) return false;
  const nm = obj.name || '';
  const id = (obj.id || '').toLowerCase();
  const isRailLike =
    obj.kind === 'railing' ||
    id.includes('front-rail') ||
    id.includes('barricade') ||
    nm.includes('台前护栏') ||
    nm.includes('台前栏杆') ||
    nm.includes('台前左端护栏');
  if (!isRailLike) return false;
  const y = obj.pos?.[1] ?? -999;
  const z = obj.pos?.[2] ?? 0;
  return Math.abs(y - starryConfig.frontRailY) < 0.85 && z < 1.5;
}

export async function fetchStarryStageData(stageFile) {
  if (stageJsonCache.has(stageFile)) {
    return stageJsonCache.get(stageFile);
  }
  const baseUrl = (import.meta.env?.BASE_URL || './').replace(/\/?$/, '/');
  const p = fetch(`${baseUrl}venues/${stageFile}`).then((res) => {
    if (!res.ok) throw new Error(`HTTP ${res.status} loading ${stageFile}`);
    return res.json();
  });
  stageJsonCache.set(stageFile, p);
  try {
    return await p;
  } catch (err) {
    stageJsonCache.delete(stageFile);
    throw err;
  }
}

/**
 * 加载 STARRY .stage 真实实测场馆，并精准对齐到 Starlight Live 世界坐标：
 * - 舞台前沿对齐至 worldZ = 2.2，舞台中心 X = 0，地面 worldY = 0
 * - 返回可直接挂接 LiveStageEngine 的 mainScreenMesh、sideScreenMeshes、frontBarrierGroup
 */
export async function loadStarryVenueIntoGroup(venue, targetGroup, options = {}) {
  const cfg = venue.starry;
  if (!cfg || !cfg.file) return null;

  const data = await fetchStarryStageData(cfg.file);
  const stageId = venue.id;

  const offsetX = -(cfg.stageCenterX || 0);
  const offsetZ = (cfg.stageFrontY || 0) + 2.2;

  // 主场馆结构容器（STARRY Z-up -> Three.js Y-up: 绕 X 轴旋转 -90°）
  const staticContainer = new THREE.Group();
  staticContainer.name = `starry-venue-${stageId}`;
  staticContainer.rotation.x = -Math.PI / 2;
  staticContainer.position.set(offsetX, 0, offsetZ);

  // 独立最前防冲栏杆容器（外层保持 World Y-up，以便柵ガタ/柵蹴り直接沿 World Z 震动！）
  const frontBarrierWorldGroup = new THREE.Group();
  frontBarrierWorldGroup.name = `starry-front-barrier-${stageId}`;
  const frontBarrierInner = new THREE.Group();
  frontBarrierInner.rotation.x = -Math.PI / 2;
  frontBarrierInner.position.set(offsetX, 0, offsetZ);
  frontBarrierWorldGroup.add(frontBarrierInner);

  let mainScreenMesh = null;
  let mainScreenBounds = null;
  const sideScreenMeshes = [];
  let frontRailCount = 0;

  // 逐个构建场馆实体：
  // 1) 普通标准场馆自动过滤掉 STARRY 工作台残留的生诞/舞美示例素材（罗马柱/浮云/气球柱/蝴蝶结等），仅 keepScenery:true 的生诞特装场保留
  // 2) NEO BAR 大屋自动过滤掉远端无关的「小屋」(neo-small-*) 房间模型，避免俯瞰/全景杂乱并大幅提帧！
  const keepScenery = Boolean(cfg.keepScenery);
  const objects = Array.isArray(data.objects) ? data.objects : [];
  for (const obj of objects) {
    if (obj.hidden) continue;
    if (!keepScenery && obj.kind === 'scenery') continue;
    if (stageId === 'neo-bar' && ((obj.id || '').startsWith('neo-small-') || (obj.name || '').startsWith('小屋'))) {
      continue;
    }
    const { root, screenSurface } = await buildStageObject(stageId, obj, data.sources, {
      mainScreenId: cfg.mainScreenId,
      sideScreenIds: cfg.sideScreenIds || [],
      initialMainScreenMap: options.initialMainScreenMap,
      sideImagTexture: options.sideImagTexture,
    });

    if (isFrontBarrierObject(obj, cfg)) {
      frontBarrierInner.add(root);
      frontRailCount++;
    } else {
      staticContainer.add(root);
    }

    if (screenSurface) {
      if (obj.id === cfg.mainScreenId) {
        mainScreenMesh = screenSurface;
        const [sx, , sz] = obj.size || [8, 0.14, 4.5];
        const [px, py, pz] = obj.pos || [0, cfg.stageFrontY + 4, 3];
        mainScreenBounds = {
          w: sx,
          h: sz,
          pos: new THREE.Vector3(px + offsetX, pz, offsetZ - py),
        };
      } else if (cfg.sideScreenIds?.includes(obj.id)) {
        sideScreenMeshes.push(screenSurface);
      }
    }
  }

  // 在场馆内加 2 盏低消耗补光点光源，让木质地板/二楼栏杆/桁架层次更有真实 Livehouse 质感
  const stageFill = new THREE.PointLight('#ffd8f0', 22, 26, 1.35);
  stageFill.position.set(0, Math.max(3.6, (venue.ceilingHeight || 6) - 0.8), 1.5);
  const floorFill = new THREE.PointLight('#8ab4ff', 14, 32, 1.4);
  floorFill.position.set(0, Math.max(3.4, (venue.ceilingHeight || 6) - 1.0), 10.5);

  targetGroup.add(staticContainer, frontBarrierWorldGroup, stageFill, floorFill);

  return {
    staticContainer,
    frontBarrierGroup: frontRailCount > 0 ? frontBarrierWorldGroup : null,
    mainScreenMesh,
    mainScreenBounds,
    sideScreenMeshes,
    title: data.title,
    notes: data.room?.notes || '',
  };
}
