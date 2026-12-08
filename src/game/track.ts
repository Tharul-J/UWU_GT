import * as THREE from 'three';
import { getLocationSpec, getTrackSpec } from './catalog';
import { ProceduralTextureSet } from './textures';
import { LocationId, TrackId, TrackPoint2D } from './types';

export const TRACK_SAMPLE_COUNT = 900;

export interface TrackSample {
  index: number;
  t: number;
  arcLength: number;
  pos: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
  curvature: number;
  turnSign: number; // +1 left turn, -1 right turn
}

export interface TrackProjection {
  sampleIndex: number;
  t: number;
  lateralOffset: number;
  roadPos: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
  curvature: number;
}

export interface RaceTrack {
  trackId: TrackId;
  roadWidth: number;
  halfRoadWidth: number;
  barrierHalfWidth: number;
  curve: THREE.CatmullRomCurve3;
  totalLength: number;
  samples: TrackSample[];
  miniMapPoints: TrackPoint2D[];
  group: THREE.Group;
  setCountdownLights: (step: number | null, isGo: boolean) => void;
  update: (dt: number) => void;
  sampleAtT: (t: number, outPos: THREE.Vector3, outTan: THREE.Vector3, outRight: THREE.Vector3) => void;
  projectPoint: (x: number, z: number, hintIndex?: number, out?: TrackProjection) => TrackProjection;
  dispose: () => void;
}

// Reusable scratch objects for zero-GC projection queries
const _diff = new THREE.Vector3();
const _roadPos = new THREE.Vector3();
const _tan = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();

const _sharedProjection: TrackProjection = {
  sampleIndex: 0,
  t: 0,
  lateralOffset: 0,
  roadPos: new THREE.Vector3(),
  tangent: new THREE.Vector3(),
  right: new THREE.Vector3(),
  up: new THREE.Vector3(),
  curvature: 0,
};

export function createRaceTrack(
  textures: ProceduralTextureSet,
  trackId: TrackId,
  locationId: LocationId,
): RaceTrack {
  const layout = getTrackSpec(trackId);
  const loc = getLocationSpec(locationId);
  const isNight = locationId === 'colombo_night';
  const roadWidth = layout.roadWidth;
  const halfRoadWidth = roadWidth / 2;
  const barrierHalfWidth = halfRoadWidth + 1.45;

  const disposables: Array<{ dispose: () => void }> = [];
  const group = new THREE.Group();

  const controlPoints = layout.controlPoints.map(
    ([x, y, z]) => new THREE.Vector3(x, y, z),
  );
  const curve = new THREE.CatmullRomCurve3(controlPoints, true, 'catmullrom', 0.45);
  const totalLength = curve.getLength();

  const samples: TrackSample[] = [];
  const worldUp = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i < TRACK_SAMPLE_COUNT; i++) {
    const t = i / TRACK_SAMPLE_COUNT;
    const pos = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();
    const right = new THREE.Vector3().crossVectors(tangent, worldUp).normalize();
    const up = new THREE.Vector3().crossVectors(right, tangent).normalize();

    samples.push({
      index: i,
      t,
      arcLength: t * totalLength,
      pos,
      tangent,
      right,
      up,
      curvature: 0,
      turnSign: 0,
    });
  }

  const _crossTmp = new THREE.Vector3();
  for (let i = 0; i < TRACK_SAMPLE_COUNT; i++) {
    const prev = samples[(i - 4 + TRACK_SAMPLE_COUNT) % TRACK_SAMPLE_COUNT];
    const next = samples[(i + 4) % TRACK_SAMPLE_COUNT];
    samples[i].curvature = prev.tangent.angleTo(next.tangent);
    _crossTmp.crossVectors(prev.tangent, next.tangent);
    samples[i].turnSign = _crossTmp.y >= 0 ? 1 : -1;
  }

  const miniMapPoints: TrackPoint2D[] = [];
  for (let i = 0; i < 120; i++) {
    const s = samples[Math.floor((i / 120) * TRACK_SAMPLE_COUNT)];
    miniMapPoints.push({ x: s.pos.x, z: s.pos.z });
  }

  // Verify placed props never overlap any winding segment of the track
  function isClearOfTrack(px: number, pz: number, minDist: number): boolean {
    const minSq = minDist * minDist;
    for (let i = 0; i < TRACK_SAMPLE_COUNT; i += 4) {
      const s = samples[i];
      const dx = px - s.pos.x;
      const dz = pz - s.pos.z;
      if (dx * dx + dz * dz < minSq) return false;
    }
    return true;
  }

  function buildTrackRibbon(
    leftOffset: number,
    rightOffset: number,
    leftY: number,
    rightY: number,
    uScale: number,
    vRepeat: number,
    flipNormals = false,
  ): THREE.BufferGeometry {
    const segs = TRACK_SAMPLE_COUNT;
    const vertexCount = (segs + 1) * 2;
    const positions = new Float32Array(vertexCount * 3);
    const uvs = new Float32Array(vertexCount * 2);
    const indices: number[] = [];

    for (let i = 0; i <= segs; i++) {
      const s = samples[i % segs];
      const uProgress = (i / segs) * totalLength;

      const lx = s.pos.x + s.right.x * leftOffset + s.up.x * leftY;
      const ly = s.pos.y + s.right.y * leftOffset + s.up.y * leftY;
      const lz = s.pos.z + s.right.z * leftOffset + s.up.z * leftY;

      const rx = s.pos.x + s.right.x * rightOffset + s.up.x * rightY;
      const ry = s.pos.y + s.right.y * rightOffset + s.up.y * rightY;
      const rz = s.pos.z + s.right.z * rightOffset + s.up.z * rightY;

      const vIdx = i * 2;
      positions[vIdx * 3] = lx;
      positions[vIdx * 3 + 1] = ly;
      positions[vIdx * 3 + 2] = lz;

      positions[(vIdx + 1) * 3] = rx;
      positions[(vIdx + 1) * 3 + 1] = ry;
      positions[(vIdx + 1) * 3 + 2] = rz;

      uvs[vIdx * 2] = 0;
      uvs[vIdx * 2 + 1] = uProgress / uScale;
      uvs[(vIdx + 1) * 2] = vRepeat;
      uvs[(vIdx + 1) * 2 + 1] = uProgress / uScale;
    }

    for (let i = 0; i < segs; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      if (!flipNormals) {
        indices.push(a, c, b, b, c, d);
      } else {
        indices.push(a, b, c, b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  // 1. Main Asphalt Road (Colombo Neon Night has sleek low roughness 0.25 for light reflections)
  const roadGeo = buildTrackRibbon(-halfRoadWidth, halfRoadWidth, 0, 0, 12, 2.2);
  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.asphalt,
    normalMap: textures.asphaltNormal,
    normalScale: new THREE.Vector2(isNight ? 0.55 : 0.85, isNight ? 0.55 : 0.85),
    roughnessMap: isNight ? null : textures.asphaltRoughness,
    roughness: isNight ? 0.25 : 0.9,
    metalness: isNight ? 0.28 : 0.14,
    envMapIntensity: isNight ? 1.65 : 1.0,
  });
  group.add(new THREE.Mesh(roadGeo, roadMat));
  disposables.push(roadGeo, roadMat);

  // Viaduct Side Skirts
  const leftSkirtGeo = buildTrackRibbon(
    -barrierHalfWidth - 0.5,
    -barrierHalfWidth - 0.5,
    0.1,
    -6.5,
    14,
    1,
    true,
  );
  const rightSkirtGeo = buildTrackRibbon(
    barrierHalfWidth + 0.5,
    barrierHalfWidth + 0.5,
    0.1,
    -6.5,
    14,
    1,
    false,
  );
  const skirtMat = new THREE.MeshStandardMaterial({
    color: 0x161923,
    roughness: 0.9,
    metalness: 0.15,
    side: THREE.DoubleSide,
  });
  group.add(new THREE.Mesh(leftSkirtGeo, skirtMat));
  group.add(new THREE.Mesh(rightSkirtGeo, skirtMat));
  disposables.push(leftSkirtGeo, rightSkirtGeo, skirtMat);

  // 2. Red & White Rumble Curbs
  const leftCurbGeo = buildTrackRibbon(
    -halfRoadWidth - 1.45,
    -halfRoadWidth + 0.1,
    0.09,
    0.03,
    8,
    1,
  );
  const rightCurbGeo = buildTrackRibbon(
    halfRoadWidth - 0.1,
    halfRoadWidth + 1.45,
    0.03,
    0.09,
    8,
    1,
  );
  const curbMat = new THREE.MeshStandardMaterial({
    map: textures.curb,
    roughness: 0.7,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  group.add(new THREE.Mesh(leftCurbGeo, curbMat));
  group.add(new THREE.Mesh(rightCurbGeo, curbMat));
  disposables.push(leftCurbGeo, rightCurbGeo, curbMat);

  // 3. Dashed White Lane Markings
  const dashCount = Math.floor(totalLength / 14);
  const dashGeo = new THREE.PlaneGeometry(0.38, 6.2);
  dashGeo.rotateX(-Math.PI / 2);
  const dashMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.55,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const laneOffsets = [-3.6, 3.6];
  const dashInst = new THREE.InstancedMesh(dashGeo, dashMat, dashCount * laneOffsets.length);
  const dummy = new THREE.Object3D();
  const lookTarget = new THREE.Vector3();
  let dashIdx = 0;

  for (let i = 0; i < dashCount; i++) {
    const sIdx = Math.floor((i / dashCount) * TRACK_SAMPLE_COUNT);
    const s = samples[sIdx];
    for (let l = 0; l < laneOffsets.length; l++) {
      const off = laneOffsets[l];
      dummy.position.set(
        s.pos.x + s.right.x * off + s.up.x * 0.03,
        s.pos.y + s.right.y * off + s.up.y * 0.03,
        s.pos.z + s.right.z * off + s.up.z * 0.03,
      );
      lookTarget.copy(dummy.position).add(s.tangent);
      dummy.up.copy(s.up);
      dummy.lookAt(lookTarget);
      dummy.updateMatrix();
      dashInst.setMatrixAt(dashIdx++, dummy.matrix);
    }
  }
  dashInst.instanceMatrix.needsUpdate = true;
  dashInst.computeBoundingSphere();
  group.add(dashInst);
  disposables.push(dashGeo, dashMat);

  // 4. Glowing Animated Directional Chevron Barriers (>>>) — emissive > 2.0 for selective bloom
  function buildBarrierWall(lateral: number, height: number, inwardLeftWall: boolean): THREE.BufferGeometry {
    const segs = TRACK_SAMPLE_COUNT;
    const vertexCount = (segs + 1) * 2;
    const positions = new Float32Array(vertexCount * 3);
    const uvs = new Float32Array(vertexCount * 2);
    const indices: number[] = [];

    for (let i = 0; i <= segs; i++) {
      const s = samples[i % segs];
      const uCoord = ((i / segs) * totalLength) / 11;

      const bx = s.pos.x + s.right.x * lateral;
      const by = s.pos.y + s.right.y * lateral;
      const bz = s.pos.z + s.right.z * lateral;

      const tx = bx + s.up.x * height;
      const ty = by + s.up.y * height;
      const tz = bz + s.up.z * height;

      const vIdx = i * 2;
      positions[vIdx * 3] = bx;
      positions[vIdx * 3 + 1] = by;
      positions[vIdx * 3 + 2] = bz;

      positions[(vIdx + 1) * 3] = tx;
      positions[(vIdx + 1) * 3 + 1] = ty;
      positions[(vIdx + 1) * 3 + 2] = tz;

      uvs[vIdx * 2] = uCoord;
      uvs[vIdx * 2 + 1] = 0;
      uvs[(vIdx + 1) * 2] = uCoord;
      uvs[(vIdx + 1) * 2 + 1] = 1;
    }

    for (let i = 0; i < segs; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      if (inwardLeftWall) {
        indices.push(a, b, c, b, d, c);
      } else {
        indices.push(a, c, b, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  const leftBarrierGeo = buildBarrierWall(-barrierHalfWidth, 1.32, true);
  const rightBarrierGeo = buildBarrierWall(barrierHalfWidth, 1.32, false);
  const barrierMat = new THREE.MeshStandardMaterial({
    map: textures.chevron,
    emissiveMap: textures.chevron,
    emissive: new THREE.Color(loc.barrierGlow),
    emissiveIntensity: isNight ? 2.4 : 2.1,
    roughness: 0.35,
    metalness: 0.2,
    side: THREE.DoubleSide,
  });
  group.add(new THREE.Mesh(leftBarrierGeo, barrierMat));
  group.add(new THREE.Mesh(rightBarrierGeo, barrierMat));
  disposables.push(leftBarrierGeo, rightBarrierGeo, barrierMat);

  const leftCapGeo = buildTrackRibbon(
    -barrierHalfWidth - 0.35,
    -barrierHalfWidth + 0.05,
    1.33,
    1.33,
    10,
    1,
  );
  const rightCapGeo = buildTrackRibbon(
    barrierHalfWidth - 0.05,
    barrierHalfWidth + 0.35,
    1.33,
    1.33,
    10,
    1,
  );
  const capMat = new THREE.MeshStandardMaterial({
    color: 0x1b2230,
    roughness: 0.35,
    metalness: 0.75,
  });
  group.add(new THREE.Mesh(leftCapGeo, capMat));
  group.add(new THREE.Mesh(rightCapGeo, capMat));
  disposables.push(leftCapGeo, rightCapGeo, capMat);

  // 5. Roadside Distance Braking Markers (300m, 200m, 100m) before sharp turns
  const sharpTurnCenters: number[] = [];
  const minTurnSpacing = Math.floor((140 / totalLength) * TRACK_SAMPLE_COUNT);
  for (let i = 30; i < TRACK_SAMPLE_COUNT - 20; i++) {
    const s = samples[i];
    if (s.curvature > 0.22) {
      const prevPeak = sharpTurnCenters[sharpTurnCenters.length - 1];
      if (prevPeak === undefined || i - prevPeak > minTurnSpacing) {
        let maxIdx = i;
        let maxCurv = s.curvature;
        for (let k = i + 1; k < Math.min(TRACK_SAMPLE_COUNT, i + 25); k++) {
          if (samples[k].curvature > maxCurv) {
            maxCurv = samples[k].curvature;
            maxIdx = k;
          }
        }
        sharpTurnCenters.push(maxIdx);
        i = maxIdx + minTurnSpacing;
      }
    }
  }

  const boardGeo = new THREE.BoxGeometry(2.6, 1.9, 0.2);
  const boardPostGeo = new THREE.CylinderGeometry(0.1, 0.1, 2.2, 6);
  const boardPostMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.5,
    metalness: 0.65,
  });
  const markerMats = textures.distanceMarkers.map(
    (tex) =>
      new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: isNight ? 0.55 : 0.25,
        roughness: 0.4,
      }),
  );
  disposables.push(boardGeo, boardPostGeo, boardPostMat, ...markerMats);

  const markerOffsetsMeters = [105, 72, 40];
  sharpTurnCenters.slice(0, 5).forEach((apexIdx) => {
    const apexSample = samples[apexIdx];
    const outsideSign = apexSample.turnSign >= 0 ? 1 : -1;

    markerOffsetsMeters.forEach((metersBefore, mIdx) => {
      const sampleOffset = Math.round((metersBefore / totalLength) * TRACK_SAMPLE_COUNT);
      const sIdx = (apexIdx - sampleOffset + TRACK_SAMPLE_COUNT) % TRACK_SAMPLE_COUNT;
      const s = samples[sIdx];
      const lateral = outsideSign * (barrierHalfWidth + 1.55);

      const boardGroup = new THREE.Group();
      boardGroup.position.set(
        s.pos.x + s.right.x * lateral,
        s.pos.y + s.right.y * lateral,
        s.pos.z + s.right.z * lateral,
      );
      lookTarget.copy(boardGroup.position).add(s.tangent);
      boardGroup.lookAt(lookTarget);

      const post = new THREE.Mesh(boardPostGeo, boardPostMat);
      post.position.y = 1.1;
      const board = new THREE.Mesh(boardGeo, markerMats[mIdx]);
      board.position.y = 2.45;
      board.rotation.y = outsideSign * -0.18;

      boardGroup.add(post, board);
      group.add(boardGroup);
    });
  });

  // 6. Checkered Start/Finish Line & Gantry Arch
  const startSample = samples[0];
  const startGroup = new THREE.Group();
  startGroup.position.copy(startSample.pos);
  const startTarget = new THREE.Vector3().copy(startSample.pos).add(startSample.tangent);
  startGroup.up.copy(startSample.up);
  startGroup.lookAt(startTarget);
  group.add(startGroup);

  const finishLineGeo = new THREE.PlaneGeometry(roadWidth, 3.8);
  finishLineGeo.rotateX(-Math.PI / 2);
  textures.checkered.repeat.set(4, 1);
  const finishLineMat = new THREE.MeshStandardMaterial({
    map: textures.checkered,
    roughness: 0.65,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const finishLineMesh = new THREE.Mesh(finishLineGeo, finishLineMat);
  finishLineMesh.position.y = 0.04;
  startGroup.add(finishLineMesh);
  disposables.push(finishLineGeo, finishLineMat);

  const gantryMat = new THREE.MeshStandardMaterial({
    color: 0x1f2433,
    roughness: 0.38,
    metalness: 0.8,
  });
  const pillarGeo = new THREE.BoxGeometry(1.1, 8.8, 1.4);
  const leftPillar = new THREE.Mesh(pillarGeo, gantryMat);
  leftPillar.position.set(-barrierHalfWidth - 0.7, 4.4, 0);
  const rightPillar = new THREE.Mesh(pillarGeo, gantryMat);
  rightPillar.position.set(barrierHalfWidth + 0.7, 4.4, 0);

  const spanGeo = new THREE.BoxGeometry(barrierHalfWidth * 2 + 2.8, 0.9, 1.5);
  const spanBeam = new THREE.Mesh(spanGeo, gantryMat);
  spanBeam.position.set(0, 8.6, 0);

  const bannerGeo = new THREE.BoxGeometry(16, 2.7, 0.4);
  const bannerMat = new THREE.MeshStandardMaterial({
    map: textures.gantryBanner,
    roughness: 0.4,
    metalness: 0.25,
    emissive: new THREE.Color(0x28120c),
    emissiveIntensity: 0.45,
  });
  const banner = new THREE.Mesh(bannerGeo, bannerMat);
  banner.position.set(0, 7.6, 0);

  const podMat = new THREE.MeshStandardMaterial({
    color: 0x0d1017,
    roughness: 0.4,
    metalness: 0.7,
  });
  const podHousingGeo = new THREE.BoxGeometry(5.8, 1.3, 0.65);
  const podHousing = new THREE.Mesh(podHousingGeo, podMat);
  podHousing.position.set(0, 5.75, 0);
  startGroup.add(leftPillar, rightPillar, spanBeam, banner, podHousing);

  const lightGeo = new THREE.SphereGeometry(0.34, 12, 12);
  const countdownLightMats: THREE.MeshBasicMaterial[] = [];
  [-1.7, 0, 1.7].forEach((lx) => {
    const mat = new THREE.MeshBasicMaterial({ color: 0x261215, toneMapped: false });
    countdownLightMats.push(mat);
    const bulbBack = new THREE.Mesh(lightGeo, mat);
    bulbBack.position.set(lx, 5.75, 0.35);
    const bulbFront = new THREE.Mesh(lightGeo, mat);
    bulbFront.position.set(lx, 5.75, -0.35);
    startGroup.add(bulbBack, bulbFront);
  });

  disposables.push(
    gantryMat,
    pillarGeo,
    spanGeo,
    bannerGeo,
    bannerMat,
    podMat,
    podHousingGeo,
    lightGeo,
    ...countdownLightMats,
  );

  // 7. Trackside Floodlight / Sunset Poles (lamps bloom softly)
  const poleCount = 34;
  const poleGeo = new THREE.CylinderGeometry(0.14, 0.2, 6.4, 6);
  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x1e2230,
    roughness: 0.5,
    metalness: 0.7,
  });
  const lampGeo = new THREE.BoxGeometry(1.5, 0.22, 0.55);
  const lampColor = isNight ? 0x67e8f9 : 0xffb26b;
  const lampMat = new THREE.MeshStandardMaterial({
    color: lampColor,
    emissive: new THREE.Color(lampColor),
    emissiveIntensity: isNight ? 2.4 : 2.1,
    roughness: 0.2,
  });

  const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, poleCount * 2);
  const lampInst = new THREE.InstancedMesh(lampGeo, lampMat, poleCount * 2);
  let pIdx = 0;

  for (let i = 0; i < poleCount; i++) {
    const sIdx = Math.floor(((i + 0.5) / poleCount) * TRACK_SAMPLE_COUNT);
    const s = samples[sIdx];
    const sides = [-1, 1];
    for (const side of sides) {
      const dist = barrierHalfWidth + 1.85;
      dummy.position.set(
        s.pos.x + s.right.x * dist * side,
        s.pos.y + s.right.y * dist * side + 3.2,
        s.pos.z + s.right.z * dist * side,
      );
      lookTarget.copy(dummy.position).add(s.tangent);
      dummy.up.set(0, 1, 0);
      dummy.lookAt(lookTarget);
      dummy.updateMatrix();
      poleInst.setMatrixAt(pIdx, dummy.matrix);

      dummy.position.set(
        s.pos.x + s.right.x * (dist - 0.65) * side,
        s.pos.y + s.right.y * (dist - 0.65) * side + 6.35,
        s.pos.z + s.right.z * (dist - 0.65) * side,
      );
      lookTarget.copy(dummy.position).add(s.right);
      dummy.lookAt(lookTarget);
      dummy.updateMatrix();
      lampInst.setMatrixAt(pIdx, dummy.matrix);
      pIdx++;
    }
  }
  poleInst.instanceMatrix.needsUpdate = true;
  lampInst.instanceMatrix.needsUpdate = true;
  poleInst.computeBoundingSphere();
  lampInst.computeBoundingSphere();
  group.add(poleInst, lampInst);
  disposables.push(poleGeo, poleMat, lampGeo, lampMat);

  // 8. Ground Terrain Basin beneath the circuit
  if (locationId !== 'coastal_twilight') {
    const terrainGeo = new THREE.PlaneGeometry(1600, 1600, 56, 56);
    terrainGeo.rotateX(-Math.PI / 2);
    const tPos = terrainGeo.attributes.position;
    for (let i = 0; i < tPos.count; i++) {
      const vx = tPos.getX(i);
      const vz = tPos.getZ(i);
      const distFromCenter = Math.hypot(vx - 140, vz - 30);
      const outerRise = Math.max(0, distFromCenter - 380) * 0.045;
      const ripple = Math.sin(vx * 0.015) * Math.cos(vz * 0.015) * 2.1;
      tPos.setY(i, -9.0 + outerRise + ripple);
    }
    terrainGeo.computeVertexNormals();
    const terrainMat = new THREE.MeshStandardMaterial({
      color: loc.terrainColor,
      roughness: 0.94,
      metalness: 0.02,
      flatShading: true,
    });
    const terrain = new THREE.Mesh(terrainGeo, terrainMat);
    terrain.position.set(140, 0, 20);
    group.add(terrain);
    disposables.push(terrainGeo, terrainMat);
  }

  // 9. RICH TRACKSIDE ENVIRONMENT (ALL VIA InstancedMesh FOR 60 FPS)

  // 9A. Overhead Neon Light Arches on fast straightaways (excluding start gantry zone)
  const archIndices: number[] = [];
  for (let i = 75; i < TRACK_SAMPLE_COUNT - 75; i += 12) {
    if (samples[i].curvature < 0.075) {
      const last = archIndices[archIndices.length - 1];
      if (last === undefined || i - last >= 150) {
        archIndices.push(i);
      }
    }
  }
  const archList = archIndices.slice(0, 5);
  if (archList.length > 0) {
    const archFrameMat = new THREE.MeshStandardMaterial({
      color: 0x181d2b,
      roughness: 0.35,
      metalness: 0.82,
    });
    const archNeonHex = isNight
      ? 0x22d3ee
      : locationId === 'coastal_twilight'
        ? 0xf472b6
        : 0xff7b29;
    const archNeonMat = new THREE.MeshStandardMaterial({
      color: archNeonHex,
      emissive: new THREE.Color(archNeonHex),
      emissiveIntensity: 2.35,
      roughness: 0.2,
    });

    const archLegGeo = new THREE.BoxGeometry(0.65, 9.2, 0.85);
    const archBeamGeo = new THREE.BoxGeometry(barrierHalfWidth * 2 + 2.4, 0.75, 0.95);
    const archNeonStripGeo = new THREE.BoxGeometry(barrierHalfWidth * 2 + 1.2, 0.24, 1.05);

    const legInst = new THREE.InstancedMesh(archLegGeo, archFrameMat, archList.length * 2);
    const beamInst = new THREE.InstancedMesh(archBeamGeo, archFrameMat, archList.length);
    const neonInst = new THREE.InstancedMesh(archNeonStripGeo, archNeonMat, archList.length);

    archList.forEach((sIdx, idx) => {
      const s = samples[sIdx];
      [-1, 1].forEach((side, sSideIdx) => {
        const lat = side * (barrierHalfWidth + 0.65);
        dummy.position.set(
          s.pos.x + s.right.x * lat + s.up.x * 4.6,
          s.pos.y + s.right.y * lat + s.up.y * 4.6,
          s.pos.z + s.right.z * lat + s.up.z * 4.6,
        );
        lookTarget.copy(dummy.position).add(s.tangent);
        dummy.up.copy(s.up);
        dummy.lookAt(lookTarget);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        legInst.setMatrixAt(idx * 2 + sSideIdx, dummy.matrix);
      });

      dummy.position.set(
        s.pos.x + s.up.x * 9.0,
        s.pos.y + s.up.y * 9.0,
        s.pos.z + s.up.z * 9.0,
      );
      lookTarget.copy(dummy.position).add(s.tangent);
      dummy.up.copy(s.up);
      dummy.lookAt(lookTarget);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      beamInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(
        s.pos.x + s.up.x * 8.65,
        s.pos.y + s.up.y * 8.65,
        s.pos.z + s.up.z * 8.65,
      );
      lookTarget.copy(dummy.position).add(s.tangent);
      dummy.up.copy(s.up);
      dummy.lookAt(lookTarget);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      neonInst.setMatrixAt(idx, dummy.matrix);
    });

    legInst.instanceMatrix.needsUpdate = true;
    beamInst.instanceMatrix.needsUpdate = true;
    neonInst.instanceMatrix.needsUpdate = true;
    legInst.computeBoundingSphere();
    beamInst.computeBoundingSphere();
    neonInst.computeBoundingSphere();
    group.add(legInst, beamInst, neonInst);
    disposables.push(
      archFrameMat,
      archNeonMat,
      archLegGeo,
      archBeamGeo,
      archNeonStripGeo,
    );
  }

  // 9B. Grandstands / Bleachers flanking the Start-Finish Straight (InstancedMesh)
  const standSampleIndices: number[] = [];
  for (let offset = -54; offset <= 54; offset += 18) {
    const sIdx = (offset + TRACK_SAMPLE_COUNT) % TRACK_SAMPLE_COUNT;
    standSampleIndices.push(sIdx);
  }

  const standPlacements: Array<{ s: TrackSample; side: number }> = [];
  standSampleIndices.forEach((sIdx) => {
    const s = samples[sIdx];
    [-1, 1].forEach((side) => {
      const lat = side * (barrierHalfWidth + 9.2);
      const px = s.pos.x + s.right.x * lat;
      const pz = s.pos.z + s.right.z * lat;
      if (isClearOfTrack(px, pz, barrierHalfWidth + 5.0)) {
        standPlacements.push({ s, side });
      }
    });
  });

  if (standPlacements.length > 0) {
    const tierGeo = new THREE.BoxGeometry(1.6, 1.0, 14.5);
    const canopyGeo = new THREE.BoxGeometry(6.8, 0.35, 14.8);
    const standMat = new THREE.MeshStandardMaterial({
      color: 0x1e2536,
      roughness: 0.72,
      metalness: 0.25,
    });
    const canopyMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.5,
      metalness: 0.55,
    });

    const tierInst = new THREE.InstancedMesh(
      tierGeo,
      standMat,
      standPlacements.length * 4,
    );
    const canopyInst = new THREE.InstancedMesh(
      canopyGeo,
      canopyMat,
      standPlacements.length,
    );

    let tIdx = 0;
    standPlacements.forEach(({ s, side }, idx) => {
      const baseLat = side * (barrierHalfWidth + 6.4);
      // 4 stepped seating tiers rising outward away from track
      for (let step = 0; step < 4; step++) {
        const tierLat = baseLat + side * step * 1.45;
        const tierH = 0.7 + step * 1.05;
        dummy.position.set(
          s.pos.x + s.right.x * tierLat,
          s.pos.y + tierH,
          s.pos.z + s.right.z * tierLat,
        );
        lookTarget.copy(dummy.position).add(s.tangent);
        dummy.up.set(0, 1, 0);
        dummy.lookAt(lookTarget);
        dummy.scale.set(1, 1 + step * 0.45, 1);
        dummy.updateMatrix();
        tierInst.setMatrixAt(tIdx++, dummy.matrix);
      }

      const canopyLat = baseLat + side * 2.5;
      dummy.position.set(
        s.pos.x + s.right.x * canopyLat,
        s.pos.y + 7.1,
        s.pos.z + s.right.z * canopyLat,
      );
      lookTarget.copy(dummy.position).add(s.tangent);
      dummy.up.set(0, 1, 0);
      dummy.lookAt(lookTarget);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      canopyInst.setMatrixAt(idx, dummy.matrix);
    });

    tierInst.instanceMatrix.needsUpdate = true;
    canopyInst.instanceMatrix.needsUpdate = true;
    tierInst.computeBoundingSphere();
    canopyInst.computeBoundingSphere();
    group.add(tierInst, canopyInst);
    disposables.push(tierGeo, canopyGeo, standMat, canopyMat);
  }

  // 9C. Trackside Sponsor / Racing Billboards ("UWU GT", "TURBO", "APEX") via InstancedMesh
  const billboardSlots: Array<{ s: TrackSample; side: number; sponsorIdx: number }> = [];
  for (let i = 0; i < 12; i++) {
    const sIdx = Math.floor(((i + 0.35) / 12) * TRACK_SAMPLE_COUNT);
    if (sIdx < 48 || sIdx > TRACK_SAMPLE_COUNT - 48) continue;
    const s = samples[sIdx];
    const side = i % 2 === 0 ? 1 : -1;
    const lat = side * (barrierHalfWidth + 4.4);
    const px = s.pos.x + s.right.x * lat;
    const pz = s.pos.z + s.right.z * lat;
    if (isClearOfTrack(px, pz, barrierHalfWidth + 2.8)) {
      billboardSlots.push({ s, side, sponsorIdx: i % 3 });
    }
  }

  if (billboardSlots.length > 0) {
    const bbFrameGeo = new THREE.BoxGeometry(8.8, 3.4, 0.35);
    const bbFaceGeo = new THREE.PlaneGeometry(8.4, 3.0);
    const bbPostGeo = new THREE.CylinderGeometry(0.16, 0.2, 3.0, 6);
    const bbFrameMat = new THREE.MeshStandardMaterial({
      color: 0x161b28,
      roughness: 0.45,
      metalness: 0.72,
    });
    const bbFrameInst = new THREE.InstancedMesh(bbFrameGeo, bbFrameMat, billboardSlots.length);
    const bbPostInst = new THREE.InstancedMesh(bbPostGeo, bbFrameMat, billboardSlots.length * 2);

    const bbFaceMats = textures.sponsorBillboards.map(
      (tex) =>
        new THREE.MeshStandardMaterial({
          map: tex,
          emissiveMap: tex,
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: isNight ? 0.75 : 0.32,
          roughness: 0.35,
          side: THREE.DoubleSide,
        }),
    );
    const groupedByBrand: Array<Array<{ s: TrackSample; side: number }>> = [[], [], []];
    billboardSlots.forEach((slot) => groupedByBrand[slot.sponsorIdx].push(slot));

    let postCursor = 0;
    billboardSlots.forEach(({ s, side }, idx) => {
      const lat = side * (barrierHalfWidth + 4.4);
      const bx = s.pos.x + s.right.x * lat;
      const by = s.pos.y + s.right.y * lat;
      const bz = s.pos.z + s.right.z * lat;

      // Angle billboard slightly toward approaching racers
      dummy.position.set(bx, by + 3.4, bz);
      lookTarget.set(
        s.pos.x - s.tangent.x * 16,
        s.pos.y + 2.6,
        s.pos.z - s.tangent.z * 16,
      );
      dummy.up.set(0, 1, 0);
      dummy.lookAt(lookTarget);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      bbFrameInst.setMatrixAt(idx, dummy.matrix);

      // 2 support posts
      [-2.8, 2.8].forEach((pOff) => {
        dummy.position.set(
          bx + s.tangent.x * pOff,
          by + 1.5,
          bz + s.tangent.z * pOff,
        );
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bbPostInst.setMatrixAt(postCursor++, dummy.matrix);
      });
    });

    bbFrameInst.instanceMatrix.needsUpdate = true;
    bbPostInst.instanceMatrix.needsUpdate = true;
    bbFrameInst.computeBoundingSphere();
    bbPostInst.computeBoundingSphere();
    group.add(bbFrameInst, bbPostInst);

    groupedByBrand.forEach((slots, brandIdx) => {
      if (slots.length === 0) return;
      const faceInst = new THREE.InstancedMesh(bbFaceGeo, bbFaceMats[brandIdx], slots.length);
      slots.forEach(({ s, side }, fIdx) => {
        const lat = side * (barrierHalfWidth + 4.4);
        dummy.position.set(
          s.pos.x + s.right.x * lat,
          s.pos.y + s.right.y * lat + 3.4,
          s.pos.z + s.right.z * lat,
        );
        lookTarget.set(
          s.pos.x - s.tangent.x * 16,
          s.pos.y + 2.6,
          s.pos.z - s.tangent.z * 16,
        );
        dummy.up.set(0, 1, 0);
        dummy.lookAt(lookTarget);
        dummy.translateZ(0.2);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        faceInst.setMatrixAt(fIdx, dummy.matrix);
      });
      faceInst.instanceMatrix.needsUpdate = true;
      faceInst.computeBoundingSphere();
      group.add(faceInst);
    });

    disposables.push(bbFrameGeo, bbFaceGeo, bbPostGeo, bbFrameMat, ...bbFaceMats);
  }

  // 9D. Location-Matched Trackside Stylized Trees / Palms via InstancedMesh
  const treeCoords: Array<{ x: number; y: number; z: number; scale: number; rot: number }> = [];
  let treeSeed = 918273;
  const randTree = () => {
    treeSeed = (treeSeed * 16807) % 2147483647;
    return (treeSeed - 1) / 2147483646;
  };

  for (let i = 0; i < 160 && treeCoords.length < 108; i++) {
    const sIdx = Math.floor(randTree() * TRACK_SAMPLE_COUNT);
    const s = samples[sIdx];
    const side = randTree() > 0.5 ? 1 : -1;
    const dist = barrierHalfWidth + 11 + randTree() * 34;
    const px = s.pos.x + s.right.x * dist * side;
    const pz = s.pos.z + s.right.z * dist * side;
    const py =
      locationId === 'coastal_twilight'
        ? Math.max(-7.5, s.pos.y - 3.5)
        : -6.5 + Math.sin(px * 0.015) * Math.cos(pz * 0.015) * 1.8;

    if (isClearOfTrack(px, pz, barrierHalfWidth + 7.5)) {
      treeCoords.push({
        x: px,
        y: py,
        z: pz,
        scale: 0.78 + randTree() * 0.65,
        rot: randTree() * Math.PI * 2,
      });
    }
  }

  if (treeCoords.length > 0) {
    if (locationId === 'coastal_twilight' || isNight) {
      // Stylized Tropical Palms (or Urban Cyber-Palms at night)
      const trunkGeo = new THREE.CylinderGeometry(0.28, 0.56, 10.5, 6);
      const frondGeo = new THREE.ConeGeometry(4.2, 2.2, 5);
      const trunkMat = new THREE.MeshStandardMaterial({
        color: isNight ? 0x1e293b : 0x3b242c,
        roughness: 0.85,
      });
      const frondMat = new THREE.MeshStandardMaterial({
        color: isNight ? 0x0f2e3a : 0x1e3a2f,
        emissive: isNight ? new THREE.Color(0x0ea5e9) : new THREE.Color(0x000000),
        emissiveIntensity: isNight ? 0.38 : 0,
        roughness: 0.78,
        flatShading: true,
      });

      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
      const frondInst = new THREE.InstancedMesh(frondGeo, frondMat, treeCoords.length);

      treeCoords.forEach((tc, idx) => {
        const tilt = ((idx % 2 === 0 ? 1 : -1) * 0.14);
        dummy.position.set(tc.x, tc.y + 5.0 * tc.scale, tc.z);
        dummy.rotation.set(tilt, tc.rot, tilt * 0.6);
        dummy.scale.setScalar(tc.scale);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(
          tc.x + Math.sin(tc.rot) * tilt * 3.5 * tc.scale,
          tc.y + 10.1 * tc.scale,
          tc.z + Math.cos(tc.rot) * tilt * 3.5 * tc.scale,
        );
        dummy.rotation.set(0, tc.rot, 0);
        dummy.scale.setScalar(tc.scale);
        dummy.updateMatrix();
        frondInst.setMatrixAt(idx, dummy.matrix);
      });

      trunkInst.instanceMatrix.needsUpdate = true;
      frondInst.instanceMatrix.needsUpdate = true;
      trunkInst.computeBoundingSphere();
      frondInst.computeBoundingSphere();
      group.add(trunkInst, frondInst);
      disposables.push(trunkGeo, frondGeo, trunkMat, frondMat);
    } else {
      // Uva Sunset: Stylized Highland Pines
      const trunkGeo = new THREE.CylinderGeometry(0.32, 0.55, 5.2, 6);
      const crownGeo = new THREE.ConeGeometry(3.1, 8.6, 6);
      const trunkMat = new THREE.MeshStandardMaterial({
        color: 0x2b1921,
        roughness: 0.9,
      });
      const crownMat = new THREE.MeshStandardMaterial({
        color: 0x1e2c26,
        roughness: 0.85,
        flatShading: true,
      });

      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
      const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, treeCoords.length * 2);

      treeCoords.forEach((tc, idx) => {
        dummy.position.set(tc.x, tc.y + 2.5 * tc.scale, tc.z);
        dummy.rotation.set(0, tc.rot, 0);
        dummy.scale.setScalar(tc.scale);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(idx, dummy.matrix);

        // Lower tier cone
        dummy.position.set(tc.x, tc.y + 7.2 * tc.scale, tc.z);
        dummy.rotation.set(0, tc.rot, 0);
        dummy.scale.setScalar(tc.scale);
        dummy.updateMatrix();
        crownInst.setMatrixAt(idx * 2, dummy.matrix);

        // Upper tier cone
        dummy.position.set(tc.x, tc.y + 10.6 * tc.scale, tc.z);
        dummy.rotation.set(0, tc.rot + 0.5, 0);
        dummy.scale.setScalar(tc.scale * 0.72);
        dummy.updateMatrix();
        crownInst.setMatrixAt(idx * 2 + 1, dummy.matrix);
      });

      trunkInst.instanceMatrix.needsUpdate = true;
      crownInst.instanceMatrix.needsUpdate = true;
      trunkInst.computeBoundingSphere();
      crownInst.computeBoundingSphere();
      group.add(trunkInst, crownInst);
      disposables.push(trunkGeo, crownGeo, trunkMat, crownMat);
    }
  }

  function setCountdownLights(step: number | null, isGo: boolean): void {
    if (isGo) {
      countdownLightMats.forEach((m) => m.color.setRGB(0.25, 2.8, 0.75));
      return;
    }
    if (step === null) {
      countdownLightMats.forEach((m) => m.color.setHex(0x261215));
      return;
    }
    const litCount = Math.max(0, Math.min(3, 4 - step));
    countdownLightMats.forEach((m, idx) => {
      if (idx < litCount) {
        m.color.setRGB(3.0, 0.18, 0.18);
      } else {
        m.color.setHex(0x261215);
      }
    });
  }

  function sampleAtT(
    t: number,
    outPos: THREE.Vector3,
    outTan: THREE.Vector3,
    outRight: THREE.Vector3,
  ): void {
    const wrappedT = ((t % 1) + 1) % 1;
    const fIdx = wrappedT * TRACK_SAMPLE_COUNT;
    const i0 = Math.floor(fIdx) % TRACK_SAMPLE_COUNT;
    const i1 = (i0 + 1) % TRACK_SAMPLE_COUNT;
    const alpha = fIdx - Math.floor(fIdx);

    const s0 = samples[i0];
    const s1 = samples[i1];

    outPos.lerpVectors(s0.pos, s1.pos, alpha);
    outTan.lerpVectors(s0.tangent, s1.tangent, alpha).normalize();
    outRight.lerpVectors(s0.right, s1.right, alpha).normalize();
  }

  function projectPoint(
    x: number,
    z: number,
    hintIndex?: number,
    out: TrackProjection = _sharedProjection,
  ): TrackProjection {
    let bestIdx = 0;
    let bestDistSq = Infinity;

    if (hintIndex !== undefined) {
      const windowRadius = 42;
      for (let offset = -windowRadius; offset <= windowRadius; offset++) {
        const idx = (hintIndex + offset + TRACK_SAMPLE_COUNT) % TRACK_SAMPLE_COUNT;
        const s = samples[idx];
        const dx = x - s.pos.x;
        const dz = z - s.pos.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = idx;
        }
      }
    }

    if (bestDistSq > 950) {
      for (let i = 0; i < TRACK_SAMPLE_COUNT; i++) {
        const s = samples[i];
        const dx = x - s.pos.x;
        const dz = z - s.pos.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = i;
        }
      }
    }

    const s = samples[bestIdx];
    const prev = samples[(bestIdx - 1 + TRACK_SAMPLE_COUNT) % TRACK_SAMPLE_COUNT];
    const next = samples[(bestIdx + 1) % TRACK_SAMPLE_COUNT];

    _diff.set(x - s.pos.x, 0, z - s.pos.z);
    const along = _diff.x * s.tangent.x + _diff.z * s.tangent.z;
    const segLen = totalLength / TRACK_SAMPLE_COUNT;
    const localAlpha = THREE.MathUtils.clamp(along / segLen, -0.5, 0.5);

    if (localAlpha >= 0) {
      _roadPos.lerpVectors(s.pos, next.pos, localAlpha);
      _tan.lerpVectors(s.tangent, next.tangent, localAlpha).normalize();
      _right.lerpVectors(s.right, next.right, localAlpha).normalize();
      _up.lerpVectors(s.up, next.up, localAlpha).normalize();
    } else {
      _roadPos.lerpVectors(s.pos, prev.pos, -localAlpha);
      _tan.lerpVectors(s.tangent, prev.tangent, -localAlpha).normalize();
      _right.lerpVectors(s.right, prev.right, -localAlpha).normalize();
      _up.lerpVectors(s.up, prev.up, -localAlpha).normalize();
    }

    const lateralOffset = (x - _roadPos.x) * _right.x + (z - _roadPos.z) * _right.z;
    const t =
      ((bestIdx + localAlpha + TRACK_SAMPLE_COUNT) % TRACK_SAMPLE_COUNT) /
      TRACK_SAMPLE_COUNT;

    out.sampleIndex = bestIdx;
    out.t = t;
    out.lateralOffset = lateralOffset;
    out.roadPos.copy(_roadPos);
    out.tangent.copy(_tan);
    out.right.copy(_right);
    out.up.copy(_up);
    out.curvature = s.curvature;

    return out;
  }

  return {
    trackId,
    roadWidth,
    halfRoadWidth,
    barrierHalfWidth,
    curve,
    totalLength,
    samples,
    miniMapPoints,
    group,
    setCountdownLights,
    update: (dt: number) => {
      textures.chevron.offset.x = (textures.chevron.offset.x - dt * 1.85) % 1;
    },
    sampleAtT,
    projectPoint,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
