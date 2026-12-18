import * as THREE from 'three';

function buildCurvedShirtPatch() {
  const geo = new THREE.PlaneGeometry(0.27, 0.29, 8, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    pos.setZ(i, -(x * x) * 0.95);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function mergeNonIndexedGeos(geos) {
  const list = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  let total = 0;
  for (const g of list) total += g.attributes.position.count;
  const positions = new Float32Array(total * 3);
  const normals = new Float32Array(total * 3);
  let offset = 0;
  for (const g of list) {
    const pos = g.attributes.position;
    const nrm = g.attributes.normal;
    positions.set(pos.array, offset * 3);
    if (nrm) normals.set(nrm.array, offset * 3);
    offset += pos.count;
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return merged;
}

function buildBentInstancedArmGeometry() {
  const upperArm = new THREE.CapsuleGeometry(0.036, 0.16, 4, 8)
    .rotateX(-0.22)
    .translate(0, 0.11, -0.025);
  const elbowBall = new THREE.SphereGeometry(0.038, 6, 6).translate(0, 0.21, -0.05);
  const foreArm = new THREE.CapsuleGeometry(0.032, 0.17, 4, 8)
    .rotateX(-0.78)
    .translate(0, 0.30, -0.14);
  return mergeNonIndexedGeos([upperArm, elbowBall, foreArm]);
}

export const SHARED_CHAR_GEO = {
  torsoCapsule: new THREE.CapsuleGeometry(0.175, 0.22, 6, 12).scale(1.18, 1.0, 0.72),
  pelvisCapsule: new THREE.CapsuleGeometry(0.145, 0.07, 4, 10).scale(1.15, 0.72, 0.75),
  neckCyl: new THREE.CylinderGeometry(0.052, 0.058, 0.11, 10),
  sleeveCap: new THREE.CapsuleGeometry(0.058, 0.075, 4, 10),
  upperArm: new THREE.CapsuleGeometry(0.041, 0.14, 4, 10),
  foreArm: new THREE.CapsuleGeometry(0.036, 0.145, 4, 10),
  elbowBall: new THREE.SphereGeometry(0.040, 8, 8),
  wristband: new THREE.CylinderGeometry(0.042, 0.042, 0.036, 10),
  handBall: new THREE.SphereGeometry(0.044, 10, 10),
  thigh: new THREE.CapsuleGeometry(0.064, 0.26, 4, 10),
  calf: new THREE.CapsuleGeometry(0.054, 0.25, 4, 10),
  kneeBall: new THREE.SphereGeometry(0.057, 8, 8),
  headOval: new THREE.SphereGeometry(0.132, 14, 12).scale(0.96, 1.06, 0.98),
  noseBall: new THREE.SphereGeometry(0.022, 8, 8),
  earBall: new THREE.SphereGeometry(0.025, 8, 8).scale(0.65, 1.0, 0.85),
  sneakerUpper: new THREE.CapsuleGeometry(0.052, 0.095, 4, 10).rotateX(Math.PI / 2).scale(1.0, 0.82, 1.0),
  sneakerSole: new THREE.CapsuleGeometry(0.056, 0.102, 4, 10).rotateX(Math.PI / 2).scale(1.0, 0.36, 1.0),
  hairCrown: new THREE.SphereGeometry(0.139, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62).scale(0.97, 1.04, 1.0),
  hairBun: new THREE.SphereGeometry(0.062, 10, 8),
  hairPony: new THREE.CapsuleGeometry(0.036, 0.13, 4, 8),
  contactShadowPlane: new THREE.PlaneGeometry(0.76, 0.76).rotateX(-Math.PI / 2),
  curvedShirtPatch: buildCurvedShirtPatch(),
  instBentArm: buildBentInstancedArmGeometry(),
};

export function createCleanFaceTexture(skinHex = '#f3ceb8') {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = skinHex;
  ctx.fillRect(0, 0, 64, 64);

  const blush = ctx.createRadialGradient(32, 30, 6, 32, 32, 40);
  blush.addColorStop(0, 'rgba(255, 228, 214, 0.32)');
  blush.addColorStop(1, 'rgba(255, 228, 214, 0)');
  ctx.fillStyle = blush;
  ctx.fillRect(0, 0, 64, 64);

  ctx.fillStyle = '#1f1a2e';
  ctx.beginPath();
  ctx.arc(22, 29, 4.0, 0, Math.PI * 2);
  ctx.arc(42, 29, 4.0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#8a4b52';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(32, 38, 7.5, Math.PI * 0.22, Math.PI * 0.78);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let _shadowTexture = null;

function getContactShadowTexture() {
  if (_shadowTexture) return _shadowTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.92)');
  grad.addColorStop(0.42, 'rgba(0, 0, 0, 0.56)');
  grad.addColorStop(0.76, 'rgba(0, 0, 0, 0.18)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  _shadowTexture = new THREE.CanvasTexture(canvas);
  return _shadowTexture;
}

export function createContactShadowMesh() {
  const mat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    color: '#000000',
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const shadowMesh = new THREE.Mesh(SHARED_CHAR_GEO.contactShadowPlane, mat);
  shadowMesh.position.y = 0.025;
  return shadowMesh;
}

export function updateContactShadow(shadowMesh, worldLiftY, visible = true) {
  if (!shadowMesh) return;
  if (!visible) {
    shadowMesh.visible = false;
    return;
  }
  shadowMesh.visible = true;
  const lift = Math.max(0, Number.isFinite(worldLiftY) ? worldLiftY : 0);
  shadowMesh.position.y = Math.max(-3.0, 0.025 - lift);
  const t = Math.min(1, lift / 0.9);
  const scale = 1 - 0.58 * t;
  shadowMesh.scale.set(scale, 1, scale);
  if (shadowMesh.material) {
    shadowMesh.material.opacity = 0.52 - 0.42 * t;
  }
}

export function attachShirtPrintPatches(torsoPivot, shirtTex, opts = {}) {
  if (!torsoPivot || !shirtTex) return [];
  const { front = true, back = true, y = 0.29 } = opts || {};
  const mat = new THREE.MeshStandardMaterial({
    map: shirtTex,
    roughness: 0.65,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const patches = [];
  if (back) {
    const backPatch = new THREE.Mesh(SHARED_CHAR_GEO.curvedShirtPatch, mat);
    backPatch.position.set(0, y, 0.130);
    backPatch.rotation.y = 0;
    torsoPivot.add(backPatch);
    patches.push(backPatch);
  }
  if (front) {
    const frontPatch = new THREE.Mesh(SHARED_CHAR_GEO.curvedShirtPatch, mat);
    frontPatch.position.set(0, y, -0.130);
    frontPatch.rotation.y = Math.PI;
    torsoPivot.add(frontPatch);
    patches.push(frontPatch);
  }
  return patches;
}

export function buildStylizedHead(headGroup, { skinMat, faceMat, hairMat, hairStyle = 'short', faceDir = -1 }) {
  if (!headGroup) return null;

  const skull = new THREE.Mesh(SHARED_CHAR_GEO.headOval, faceMat || skinMat);
  if (faceMat) skull.rotation.y = Math.PI / 2;
  headGroup.add(skull);

  const nose = new THREE.Mesh(SHARED_CHAR_GEO.noseBall, skinMat);
  nose.position.set(0, -0.014, faceDir * 0.126);
  headGroup.add(nose);

  const leftEar = new THREE.Mesh(SHARED_CHAR_GEO.earBall, skinMat);
  leftEar.position.set(-0.126, -0.01, 0);
  const rightEar = new THREE.Mesh(SHARED_CHAR_GEO.earBall, skinMat);
  rightEar.position.set(0.126, -0.01, 0);
  headGroup.add(leftEar, rightEar);

  const crown = new THREE.Mesh(SHARED_CHAR_GEO.hairCrown, hairMat);
  crown.position.y = 0.012;
  headGroup.add(crown);

  const backDir = faceDir * -1;
  if (hairStyle === 'ponytail') {
    const pony = new THREE.Mesh(SHARED_CHAR_GEO.hairPony, hairMat);
    pony.position.set(0, 0.055, backDir * 0.145);
    pony.rotation.x = backDir * 0.72;
    headGroup.add(pony);
  } else if (hairStyle === 'bun') {
    const bun = new THREE.Mesh(SHARED_CHAR_GEO.hairBun, hairMat);
    bun.position.set(0, 0.145, backDir * 0.055);
    headGroup.add(bun);
  } else if (hairStyle === 'bob') {
    const backMass = new THREE.Mesh(SHARED_CHAR_GEO.hairBun, hairMat);
    backMass.position.set(0, -0.052, backDir * 0.042);
    backMass.scale.set(2.08, 1.15, 1.32);
    headGroup.add(backMass);

    const leftLock = new THREE.Mesh(SHARED_CHAR_GEO.hairBun, hairMat);
    leftLock.position.set(-0.118, -0.042, backDir * 0.012);
    leftLock.scale.set(0.62, 1.08, 0.86);
    const rightLock = new THREE.Mesh(SHARED_CHAR_GEO.hairBun, hairMat);
    rightLock.position.set(0.118, -0.042, backDir * 0.012);
    rightLock.scale.set(0.62, 1.08, 0.86);
    headGroup.add(leftLock, rightLock);
  }

  return skull;
}
