import * as THREE from 'three';
import { getLocationSpec } from './catalog';
import { ProceduralTextureSet } from './textures';
import { LocationId } from './types';

export interface WorldEnvironment {
  locationId: LocationId;
  update: (dt: number, elapsed: number, focusX: number, focusZ: number) => void;
  dispose: () => void;
}

function buildLocationEnvironmentMap(
  renderer: THREE.WebGLRenderer,
  horizonHex: string,
  midHex: string,
  zenithHex: string,
  isNight: boolean,
): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();

  const domeGeo = new THREE.SphereGeometry(20, 20, 14);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uHorizon: { value: new THREE.Color(horizonHex) },
      uMid: { value: new THREE.Color(midHex) },
      uZenith: { value: new THREE.Color(zenithHex) },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      uniform vec3 uHorizon;
      uniform vec3 uMid;
      uniform vec3 uZenith;
      void main() {
        float h = clamp(vDir.y, -0.2, 1.0);
        vec3 col = h < 0.22
          ? mix(uHorizon * 1.15, uMid, smoothstep(-0.1, 0.22, h))
          : mix(uMid, uZenith, smoothstep(0.22, 0.88, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));

  const stripGeo = new THREE.PlaneGeometry(14, 2.2);
  const stripMat1 = new THREE.MeshBasicMaterial({
    color: isNight ? 0x38bdf8 : 0xffdfba,
    side: THREE.DoubleSide,
  });
  const stripMat2 = new THREE.MeshBasicMaterial({
    color: isNight ? 0xf472b6 : 0xff9b54,
    side: THREE.DoubleSide,
  });

  const topStrip = new THREE.Mesh(stripGeo, stripMat1);
  topStrip.position.set(0, 11, 0);
  topStrip.rotation.x = Math.PI / 2;
  envScene.add(topStrip);

  const sideStrip1 = new THREE.Mesh(stripGeo, stripMat2);
  sideStrip1.position.set(10, 4, -5);
  sideStrip1.lookAt(0, 0, 0);
  envScene.add(sideStrip1);

  const sideStrip2 = new THREE.Mesh(stripGeo, stripMat1);
  sideStrip2.position.set(-10, 4, 5);
  sideStrip2.lookAt(0, 0, 0);
  envScene.add(sideStrip2);

  const envTex = pmrem.fromScene(envScene, 0.035).texture;
  domeGeo.dispose();
  domeMat.dispose();
  stripGeo.dispose();
  stripMat1.dispose();
  stripMat2.dispose();
  pmrem.dispose();

  return envTex;
}

/**
 * Generates a smooth, undulating mountain ridge ring geometry with multiple harmonic
 * peaks and valleys so distant horizons feel organic instead of sharp pyramids.
 */
function createMountainRidgeRing(
  centerX: number,
  centerZ: number,
  radius: number,
  thickness: number,
  baseY: number,
  minHeight: number,
  maxHeight: number,
  phase: number,
  segments = 160,
): THREE.BufferGeometry {
  const ringVerts = segments + 1;
  const totalVerts = ringVerts * 3; // 0: inner foot, 1: crest ridge, 2: outer foot
  const positions = new Float32Array(totalVerts * 3);
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const a = ((i % segments) / segments) * Math.PI * 2;
    const wave1 = Math.sin(a * 4 + phase) * 0.45 + 0.5;
    const wave2 = Math.sin(a * 9 - phase * 1.4) * 0.3;
    const wave3 = Math.cos(a * 17 + phase * 2.1) * 0.16;
    const wave4 = Math.sin(a * 29 + phase * 0.7) * 0.09;
    const normH = THREE.MathUtils.clamp((wave1 + wave2 + wave3 + wave4 + 0.25) / 1.5, 0, 1);

    const crestH = baseY + minHeight + normH * (maxHeight - minHeight);
    const crestRadius = radius + Math.sin(a * 6 + phase) * (thickness * 0.22);
    const innerRadius = crestRadius - thickness * 0.55;
    const outerRadius = crestRadius + thickness * 0.55;

    const cosA = Math.cos(a);
    const sinA = Math.sin(a);

    const baseIdx = i * 3;
    // Inner foot
    positions[baseIdx * 3] = centerX + cosA * innerRadius;
    positions[baseIdx * 3 + 1] = baseY;
    positions[baseIdx * 3 + 2] = centerZ + sinA * innerRadius;

    // Smooth crest
    positions[(baseIdx + 1) * 3] = centerX + cosA * crestRadius;
    positions[(baseIdx + 1) * 3 + 1] = crestH;
    positions[(baseIdx + 1) * 3 + 2] = centerZ + sinA * crestRadius;

    // Outer foot
    positions[(baseIdx + 2) * 3] = centerX + cosA * outerRadius;
    positions[(baseIdx + 2) * 3 + 1] = baseY;
    positions[(baseIdx + 2) * 3 + 2] = centerZ + sinA * outerRadius;
  }

  for (let i = 0; i < segments; i++) {
    const cur = i * 3;
    const nxt = (i + 1) * 3;
    // Inner slope (visible from track)
    indices.push(cur, nxt, cur + 1, cur + 1, nxt, nxt + 1);
    // Outer slope
    indices.push(cur + 1, nxt + 1, cur + 2, cur + 2, nxt + 1, nxt + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createWorldEnvironment(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  locationId: LocationId,
  textures: ProceduralTextureSet,
): WorldEnvironment {
  const loc = getLocationSpec(locationId);
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();
  scene.add(root);

  const isNight = locationId === 'colombo_night';

  const envTex = buildLocationEnvironmentMap(
    renderer,
    loc.skyHorizon,
    loc.skyMid,
    loc.skyZenith,
    isNight,
  );
  scene.environment = envTex;
  disposables.push(envTex);

  scene.fog = new THREE.FogExp2(loc.fogColor, loc.fogDensity);

  const sunDirection = new THREE.Vector3(-0.72, isNight ? 0.36 : 0.2, -0.66).normalize();

  // 1. Sky Dome Shader with Drifting Sunset / Twilight Cloud Wisps
  const skyGeo = new THREE.SphereGeometry(2600, 36, 28);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uHorizon: { value: new THREE.Color(loc.skyHorizon) },
      uMid: { value: new THREE.Color(loc.skyMid) },
      uZenith: { value: new THREE.Color(loc.skyZenith) },
      uSunDir: { value: sunDirection.clone() },
      uSunGlowColor: {
        value: new THREE.Color(
          isNight ? 0x38bdf8 : locationId === 'coastal_twilight' ? 0xff9ec4 : 0xffa64d,
        ),
      },
      uCloudColor: {
        value: new THREE.Color(
          isNight ? 0x253b6e : locationId === 'coastal_twilight' ? 0xffb4c8 : 0xffbd75,
        ),
      },
      uCloudStrength: { value: isNight ? 0.22 : 0.42 },
      uDiscStrength: { value: isNight ? 0.35 : 1.35 },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      varying vec3 vWorldDir;
      uniform float uTime;
      uniform vec3 uHorizon;
      uniform vec3 uMid;
      uniform vec3 uZenith;
      uniform vec3 uSunDir;
      uniform vec3 uSunGlowColor;
      uniform vec3 uCloudColor;
      uniform float uCloudStrength;
      uniform float uDiscStrength;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float fbmClouds(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 3; i++) {
          v += a * noise2(p);
          p = p * 2.07 + vec2(13.4, 7.2);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, -0.15, 1.0);

        vec3 col;
        if (h < 0.0) {
          col = mix(uHorizon, uZenith * 0.6, smoothstep(0.0, -0.15, h));
        } else if (h < 0.24) {
          col = mix(uHorizon, uMid, smoothstep(0.0, 0.24, h));
        } else {
          col = mix(uMid, uZenith, smoothstep(0.24, 0.88, h));
        }

        // Drifting horizontal cloud wisps above the horizon
        if (dir.y > 0.01) {
          vec2 cloudUv = dir.xz / (dir.y + 0.16);
          cloudUv = cloudUv * vec2(0.45, 1.15) + vec2(uTime * 0.018, uTime * 0.005);
          float wisp = fbmClouds(cloudUv);
          float cloudMask = smoothstep(0.47, 0.78, wisp);
          float bandMask = smoothstep(0.015, 0.12, dir.y) * (1.0 - smoothstep(0.28, 0.65, dir.y));
          float sunLit = 0.55 + 0.45 * max(dot(dir, normalize(uSunDir)), 0.0);
          col = mix(col, uCloudColor * sunLit, cloudMask * bandMask * uCloudStrength);
        }

        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        col += uSunGlowColor * pow(sunDot, 10.0) * 0.36;
        // Clamp ambient sky safely below 0.95 bloom threshold so only the sun disc blooms cleanly
        col = min(col, vec3(0.88));
        col += vec3(1.0, 0.92, 0.78) * smoothstep(0.9978, 0.9994, sunDot) * uDiscStrength;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  root.add(skyDome);
  disposables.push(skyGeo, skyMat);

  // 2. Lightweight Lighting Rig
  const hemiLight = new THREE.HemisphereLight(loc.hemiSky, loc.hemiGround, loc.hemiIntensity);
  root.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(loc.sunColor, loc.sunIntensity);
  keyLight.position.copy(sunDirection).multiplyScalar(180);
  keyLight.castShadow = false;
  root.add(keyLight);

  const rimLight = new THREE.DirectionalLight(loc.rimColor, loc.rimIntensity);
  rimLight.position.set(120, 50, 110);
  root.add(rimLight);

  // 3. Location-Specific Distant Scenery
  const rotorGroups: Array<{ group: THREE.Group; speed: number }> = [];
  let beaconMat: THREE.MeshBasicMaterial | null = null;

  if (locationId === 'uva_sunset') {
    // Multi-layered smooth mountain ridge rings
    const ridgeLayers = [
      { radius: 520, thick: 155, baseY: -22, minH: 36, maxH: 98, phase: 0.4, color: 0x341c38 },
      { radius: 740, thick: 210, baseY: -26, minH: 64, maxH: 155, phase: 2.1, color: 0x26152c },
      { radius: 980, thick: 260, baseY: -30, minH: 95, maxH: 215, phase: 4.3, color: 0x1c1026 },
    ];
    ridgeLayers.forEach((layer) => {
      const ridgeGeo = createMountainRidgeRing(
        140,
        20,
        layer.radius,
        layer.thick,
        layer.baseY,
        layer.minH,
        layer.maxH,
        layer.phase,
      );
      const ridgeMat = new THREE.MeshStandardMaterial({
        color: layer.color,
        roughness: 0.94,
        metalness: 0.03,
      });
      root.add(new THREE.Mesh(ridgeGeo, ridgeMat));
      disposables.push(ridgeGeo, ridgeMat);
    });

    // Wind turbines
    const turbineMat = new THREE.MeshStandardMaterial({
      color: 0x352542,
      roughness: 0.6,
      metalness: 0.3,
    });
    const towerGeo = new THREE.CylinderGeometry(1.1, 2.5, 68, 8);
    const nacelleGeo = new THREE.BoxGeometry(3.4, 3.2, 8.2);
    const bladeGeo = new THREE.BoxGeometry(1.1, 28, 0.35);
    bladeGeo.translate(0, 14, 0);

    const turbineAngles = [0.25, 0.38, 0.5, 1.45, 1.6, 2.65, 2.8, 3.85, 4.0, 5.2, 5.36];
    turbineAngles.forEach((angle, idx) => {
      const dist = 475 + (idx % 3) * 24;
      const turbine = new THREE.Group();
      turbine.position.set(140 + Math.cos(angle) * dist, -6, 20 + Math.sin(angle) * dist);
      turbine.lookAt(140, -6, 20);

      const tower = new THREE.Mesh(towerGeo, turbineMat);
      tower.position.y = 34;
      const nacelle = new THREE.Mesh(nacelleGeo, turbineMat);
      nacelle.position.set(0, 68, 1);

      const rotor = new THREE.Group();
      rotor.position.set(0, 68, 5.2);
      for (let b = 0; b < 3; b++) {
        const blade = new THREE.Mesh(bladeGeo, turbineMat);
        blade.rotation.z = (b * Math.PI * 2) / 3;
        rotor.add(blade);
      }
      turbine.add(tower, nacelle, rotor);
      root.add(turbine);
      rotorGroups.push({ group: rotor, speed: 1.2 + (idx % 3) * 0.3 });
    });

    // Radio towers with blinking warning beacons
    beaconMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
    const spireGeo = new THREE.CylinderGeometry(0.45, 4.5, 115, 4);
    const beaconGeo = new THREE.SphereGeometry(1.7, 8, 8);
    [0.92, 2.15, 3.35, 4.65, 5.82].forEach((angle, idx) => {
      const dist = 540 + (idx % 2) * 85;
      const tower = new THREE.Group();
      tower.position.set(140 + Math.cos(angle) * dist, -12, 20 + Math.sin(angle) * dist);
      const spire = new THREE.Mesh(spireGeo, turbineMat);
      spire.position.y = 57.5;
      const beacon = new THREE.Mesh(beaconGeo, beaconMat!);
      beacon.position.y = 116;
      tower.add(spire, beacon);
      root.add(tower);
    });

    disposables.push(turbineMat, towerGeo, nacelleGeo, bladeGeo, spireGeo, beaconGeo, beaconMat);
  } else if (locationId === 'colombo_night') {
    // Starfield
    const starCount = 320;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.44;
      const r = 1900;
      starPos[i * 3] = Math.cos(theta) * Math.cos(phi) * r;
      starPos[i * 3 + 1] = Math.sin(phi) * r + 120;
      starPos[i * 3 + 2] = Math.sin(theta) * Math.cos(phi) * r;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({ color: 0xe2e8f0, size: 3.5, fog: false });
    root.add(new THREE.Points(starGeo, starMat));
    disposables.push(starGeo, starMat);

    // Skyline Skyscrapers with emissive window grids
    const bldgGeo = new THREE.BoxGeometry(1, 1, 1);
    const bldgMat = new THREE.MeshStandardMaterial({
      map: textures.cityWindows,
      emissiveMap: textures.cityWindows,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.9,
      roughness: 0.35,
      metalness: 0.6,
    });
    const bldgCount = 46;
    const bldgs = new THREE.InstancedMesh(bldgGeo, bldgMat, bldgCount);
    const dummy = new THREE.Object3D();

    for (let i = 0; i < bldgCount; i++) {
      const angle = (i / bldgCount) * Math.PI * 2;
      const dist = 470 + (i % 4) * 85;
      const width = 26 + (i % 5) * 9;
      const height = 90 + (i % 7) * 34;
      dummy.position.set(
        140 + Math.cos(angle) * dist,
        height * 0.5 - 16,
        20 + Math.sin(angle) * dist,
      );
      dummy.rotation.set(0, -angle, 0);
      dummy.scale.set(width, height, width * 0.85);
      dummy.updateMatrix();
      bldgs.setMatrixAt(i, dummy.matrix);
    }
    bldgs.instanceMatrix.needsUpdate = true;
    bldgs.computeBoundingSphere();
    root.add(bldgs);

    // Glowing neon crown rings on tallest towers (selective bloom)
    beaconMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.25, 1.55, 2.1),
      toneMapped: false,
    });
    const crownGeo = new THREE.BoxGeometry(30, 3.5, 30);
    for (let i = 0; i < 10; i++) {
      const angle = (i / 10) * Math.PI * 2;
      const dist = 480 + (i % 3) * 80;
      const crown = new THREE.Mesh(crownGeo, beaconMat);
      crown.position.set(
        140 + Math.cos(angle) * dist,
        195 + (i % 3) * 38,
        20 + Math.sin(angle) * dist,
      );
      root.add(crown);
    }

    disposables.push(bldgGeo, bldgMat, crownGeo, beaconMat);
  } else {
    // Coastal Twilight: Shimmering ocean horizon + smooth coastal mountain ridges
    const oceanGeo = new THREE.CircleGeometry(2200, 48);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanMat = new THREE.MeshStandardMaterial({
      color: 0x162447,
      roughness: 0.16,
      metalness: 0.82,
      envMapIntensity: 1.5,
    });
    const ocean = new THREE.Mesh(oceanGeo, oceanMat);
    ocean.position.set(140, -10.5, 20);
    root.add(ocean);
    disposables.push(oceanGeo, oceanMat);

    const coastalRidges = [
      { radius: 640, thick: 175, baseY: -18, minH: 24, maxH: 76, phase: 1.1, color: 0x2a1c36 },
      { radius: 890, thick: 220, baseY: -22, minH: 48, maxH: 118, phase: 3.6, color: 0x1e152c },
    ];
    coastalRidges.forEach((layer) => {
      const ridgeGeo = createMountainRidgeRing(
        140,
        20,
        layer.radius,
        layer.thick,
        layer.baseY,
        layer.minH,
        layer.maxH,
        layer.phase,
      );
      const ridgeMat = new THREE.MeshStandardMaterial({
        color: layer.color,
        roughness: 0.9,
        metalness: 0.04,
      });
      root.add(new THREE.Mesh(ridgeGeo, ridgeMat));
      disposables.push(ridgeGeo, ridgeMat);
    });
  }

  return {
    locationId,
    update: (dt: number, elapsed: number, focusX: number, focusZ: number) => {
      skyMat.uniforms.uTime.value = elapsed;

      for (let i = 0; i < rotorGroups.length; i++) {
        rotorGroups[i].group.rotation.z += dt * rotorGroups[i].speed;
      }

      if (beaconMat) {
        if (locationId === 'uva_sunset') {
          const blink = 0.55 + 0.45 * Math.sin(elapsed * 3.2);
          beaconMat.color.setRGB(1.8 * blink + 0.4, 0.12 * blink, 0.12 * blink);
        } else {
          const pulse = 0.78 + 0.22 * Math.sin(elapsed * 2.4);
          beaconMat.color.setRGB(0.25 * pulse, 1.55 * pulse, 2.1 * pulse);
        }
      }

      skyDome.position.set(focusX, 0, focusZ);
    },
    dispose: () => {
      scene.remove(root);
      disposables.forEach((d) => d.dispose());
    },
  };
}
