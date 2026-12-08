import * as THREE from 'three';
import { ProceduralTextureSet } from './textures';
import { CarDefinition } from './types';

export interface CarVisuals {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  frontLeftSteer: THREE.Group;
  frontRightSteer: THREE.Group;
  wheels: THREE.Group[];
  taillightMat: THREE.MeshStandardMaterial;
  caliperMat: THREE.MeshStandardMaterial;
  exhaustFlames: THREE.Group[];
  rankSprite: THREE.Sprite;
  setRankBadge: (rank: number) => void;
  setRankVisible: (visible: boolean) => void;
  setBraking: (braking: boolean) => void;
  setBoosting: (boosting: boolean, elapsed: number) => void;
  setNightHeadlights: (bright: boolean) => void;
  dispose: () => void;
}

export function createSportsCar(
  def: CarDefinition,
  textures: ProceduralTextureSet,
): CarVisuals {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();

  // Soft-shadow decal directly beneath the car
  const shadowGeo = new THREE.PlaneGeometry(3.25, 5.75);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    depthWrite: false,
    opacity: 0.84,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.032;
  root.add(contactShadow);
  disposables.push(shadowGeo, shadowMat);

  // Soft neon underglow floor pool directly above contact shadow
  const glowPoolGeo = new THREE.PlaneGeometry(2.6, 4.9);
  glowPoolGeo.rotateX(-Math.PI / 2);
  const glowPoolMat = new THREE.MeshBasicMaterial({
    map: textures.underglowPool,
    color: def.underglowColor,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    opacity: 0.48,
  });
  const glowPool = new THREE.Mesh(glowPoolGeo, glowPoolMat);
  glowPool.position.y = 0.042;
  root.add(glowPool);
  disposables.push(glowPoolGeo, glowPoolMat);

  // Suspension body group (car nose faces -Z)
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Glossy metallic PBR paint (kept below bloom threshold so only lights bloom)
  const paintMat = new THREE.MeshStandardMaterial({
    color: def.bodyColor,
    metalness: 0.8,
    roughness: 0.2,
    envMapIntensity: 1.35,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    map: textures.carbonFiber,
    color: 0xffffff,
    roughness: 0.42,
    metalness: 0.48,
    envMapIntensity: 1.05,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x090e1c,
    roughness: 0.06,
    metalness: 0.85,
    envMapIntensity: 1.5,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: def.accentColor,
    roughness: 0.24,
    metalness: 0.72,
    envMapIntensity: 1.15,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xdbe4ef,
    roughness: 0.16,
    metalness: 0.92,
    envMapIntensity: 1.2,
  });
  // Emissive light sources pushed > 1.0 for clean selective bloom
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: new THREE.Color(0xfff4d6),
    emissiveIntensity: 2.6,
    roughness: 0.15,
  });
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfff1c9,
    transparent: true,
    opacity: 0.1,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xff2424,
    emissive: new THREE.Color(0xff1414),
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const underglowStripMat = new THREE.MeshStandardMaterial({
    color: def.underglowColor,
    emissive: new THREE.Color(def.underglowColor),
    emissiveIntensity: 2.3,
    roughness: 0.2,
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: 0xff5a14,
    emissive: new THREE.Color(0xff4800),
    emissiveIntensity: 0.0,
    roughness: 0.3,
    metalness: 0.65,
  });

  disposables.push(
    paintMat,
    carbonMat,
    glassMat,
    stripeMat,
    chromeMat,
    headlightMat,
    beamMat,
    taillightMat,
    underglowStripMat,
    caliperMat,
  );

  // 1. Sculpted Aerodynamic Lower Body Profile
  const lowerShape = new THREE.Shape();
  lowerShape.moveTo(-2.34, 0.2);
  lowerShape.quadraticCurveTo(-2.32, 0.46, -1.96, 0.56);
  lowerShape.quadraticCurveTo(-1.32, 0.74, -0.78, 0.78);
  lowerShape.lineTo(0.85, 0.82);
  lowerShape.quadraticCurveTo(1.55, 0.92, 2.18, 0.84);
  lowerShape.lineTo(2.3, 0.72);
  lowerShape.lineTo(2.26, 0.26);
  lowerShape.lineTo(1.75, 0.2);
  lowerShape.lineTo(-2.34, 0.2);

  const chassisGeo = new THREE.ExtrudeGeometry(lowerShape, {
    depth: 1.84,
    bevelEnabled: true,
    bevelThickness: 0.13,
    bevelSize: 0.09,
    bevelSegments: 3,
    curveSegments: 10,
  });
  chassisGeo.translate(0, 0, -0.92);
  chassisGeo.rotateY(-Math.PI / 2);
  bodyGroup.add(new THREE.Mesh(chassisGeo, paintMat));
  disposables.push(chassisGeo);

  // Sculpted Hood Bulge
  const hoodShape = new THREE.Shape();
  hoodShape.moveTo(-2.05, 0.48);
  hoodShape.quadraticCurveTo(-1.35, 0.8, -0.75, 0.84);
  hoodShape.lineTo(-0.75, 0.72);
  hoodShape.lineTo(-2.05, 0.44);

  const hoodGeo = new THREE.ExtrudeGeometry(hoodShape, {
    depth: 1.12,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.05,
    bevelSegments: 2,
    curveSegments: 8,
  });
  hoodGeo.translate(0, 0, -0.56);
  hoodGeo.rotateY(-Math.PI / 2);
  bodyGroup.add(new THREE.Mesh(hoodGeo, paintMat));
  disposables.push(hoodGeo);

  // Procedural Twin Racing Stripes across Hood, Roof & Rear Deck
  const hoodStripeGeo = new THREE.BoxGeometry(0.15, 0.032, 1.38);
  [-0.14, 0.14].forEach((sx) => {
    const hs = new THREE.Mesh(hoodStripeGeo, stripeMat);
    hs.position.set(sx, 0.74, -1.42);
    hs.rotation.x = 0.22;
    bodyGroup.add(hs);
  });

  const rearStripeGeo = new THREE.BoxGeometry(0.15, 0.032, 0.54);
  [-0.14, 0.14].forEach((sx) => {
    const rs = new THREE.Mesh(rearStripeGeo, stripeMat);
    rs.position.set(sx, 0.88, 1.98);
    rs.rotation.x = -0.06;
    bodyGroup.add(rs);
  });

  const ventGeo = new THREE.BoxGeometry(0.68, 0.06, 0.34);
  const hoodVent = new THREE.Mesh(ventGeo, carbonMat);
  hoodVent.position.set(0, 0.77, -1.24);
  hoodVent.rotation.x = 0.22;
  bodyGroup.add(hoodVent);
  disposables.push(hoodStripeGeo, rearStripeGeo, ventGeo);

  // 2. Curved Panoramic Windshield & Fastback Side Windows
  const cabinShape = new THREE.Shape();
  cabinShape.moveTo(-0.92, 0.74);
  cabinShape.quadraticCurveTo(-0.36, 1.24, 0.14, 1.25);
  cabinShape.lineTo(0.76, 1.22);
  cabinShape.quadraticCurveTo(1.36, 1.04, 1.82, 0.82);
  cabinShape.lineTo(-0.92, 0.74);

  const cabinGeo = new THREE.ExtrudeGeometry(cabinShape, {
    depth: 1.32,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.07,
    bevelSegments: 3,
    curveSegments: 10,
  });
  cabinGeo.translate(0, 0, -0.66);
  cabinGeo.rotateY(-Math.PI / 2);
  bodyGroup.add(new THREE.Mesh(cabinGeo, glassMat));
  disposables.push(cabinGeo);

  // Dark Carbon-Fiber Roof Canopy Panel + Roof Racing Stripes
  const roofGeo = new THREE.BoxGeometry(1.14, 0.065, 0.94);
  const roof = new THREE.Mesh(roofGeo, carbonMat);
  roof.position.set(0, 1.29, 0.28);
  bodyGroup.add(roof);

  const roofStripeGeo = new THREE.BoxGeometry(0.14, 0.02, 0.92);
  [-0.14, 0.14].forEach((sx) => {
    const rfs = new THREE.Mesh(roofStripeGeo, stripeMat);
    rfs.position.set(sx, 1.33, 0.28);
    bodyGroup.add(rfs);
  });
  disposables.push(roofGeo, roofStripeGeo);

  // 3. Flared Wheel Arches
  const archGeo = new THREE.TorusGeometry(0.49, 0.085, 8, 16, Math.PI);
  archGeo.rotateY(Math.PI / 2);
  const archPositions: Array<[number, number, number]> = [
    [-1.02, 0.43, -1.42],
    [1.02, 0.43, -1.42],
    [-1.04, 0.44, 1.4],
    [1.04, 0.44, 1.4],
  ];
  archPositions.forEach(([ax, ay, az]) => {
    const arch = new THREE.Mesh(archGeo, carbonMat);
    arch.position.set(ax, ay, az);
    bodyGroup.add(arch);
  });
  disposables.push(archGeo);

  // 4. Front Splitter, Side Canards, Carbon Skirts & Neon Underglow Strips
  const splitterGeo = new THREE.BoxGeometry(2.14, 0.08, 0.48);
  const splitter = new THREE.Mesh(splitterGeo, carbonMat);
  splitter.position.set(0, 0.2, -2.24);
  bodyGroup.add(splitter);

  const canardGeo = new THREE.BoxGeometry(0.12, 0.08, 0.36);
  const leftCanard = new THREE.Mesh(canardGeo, stripeMat);
  leftCanard.position.set(-1.08, 0.32, -2.14);
  leftCanard.rotation.z = 0.28;
  const rightCanard = new THREE.Mesh(canardGeo, stripeMat);
  rightCanard.position.set(1.08, 0.32, -2.14);
  rightCanard.rotation.z = -0.28;
  bodyGroup.add(leftCanard, rightCanard);

  const skirtGeo = new THREE.BoxGeometry(2.16, 0.12, 2.35);
  const skirts = new THREE.Mesh(skirtGeo, carbonMat);
  skirts.position.set(0, 0.23, 0.0);
  bodyGroup.add(skirts);

  // Glowing neon underglow LED tubes along left, right, front & rear underside
  const sideGlowGeo = new THREE.BoxGeometry(0.06, 0.045, 2.6);
  const leftGlow = new THREE.Mesh(sideGlowGeo, underglowStripMat);
  leftGlow.position.set(-0.98, 0.17, 0);
  const rightGlow = new THREE.Mesh(sideGlowGeo, underglowStripMat);
  rightGlow.position.set(0.98, 0.17, 0);
  const frontGlowGeo = new THREE.BoxGeometry(1.78, 0.045, 0.06);
  const frontGlow = new THREE.Mesh(frontGlowGeo, underglowStripMat);
  frontGlow.position.set(0, 0.17, -2.18);
  const rearGlow = new THREE.Mesh(frontGlowGeo, underglowStripMat);
  rearGlow.position.set(0, 0.17, 2.18);
  bodyGroup.add(leftGlow, rightGlow, frontGlow, rearGlow);

  const mirrorGeo = new THREE.BoxGeometry(0.24, 0.11, 0.18);
  const leftMirror = new THREE.Mesh(mirrorGeo, carbonMat);
  leftMirror.position.set(-1.04, 0.89, -0.56);
  const rightMirror = new THREE.Mesh(mirrorGeo, carbonMat);
  rightMirror.position.set(1.04, 0.89, -0.56);
  bodyGroup.add(leftMirror, rightMirror);

  disposables.push(
    splitterGeo,
    canardGeo,
    skirtGeo,
    sideGlowGeo,
    frontGlowGeo,
    mirrorGeo,
  );

  // 5. Rear Diffuser + Dual Chrome Exhausts + High-HDR Plasma Nitro Flame Cones
  const diffuserGeo = new THREE.BoxGeometry(1.86, 0.22, 0.28);
  const diffuser = new THREE.Mesh(diffuserGeo, carbonMat);
  diffuser.position.set(0, 0.29, 2.26);
  bodyGroup.add(diffuser);

  const finGeo = new THREE.BoxGeometry(0.04, 0.22, 0.34);
  [-0.52, -0.18, 0.18, 0.52].forEach((fx) => {
    const fin = new THREE.Mesh(finGeo, carbonMat);
    fin.position.set(fx, 0.27, 2.3);
    bodyGroup.add(fin);
  });

  const exhaustGeo = new THREE.CylinderGeometry(0.095, 0.105, 0.28, 12);
  exhaustGeo.rotateX(Math.PI / 2);
  const leftExhaust = new THREE.Mesh(exhaustGeo, chromeMat);
  leftExhaust.position.set(-0.62, 0.3, 2.38);
  const rightExhaust = new THREE.Mesh(exhaustGeo, chromeMat);
  rightExhaust.position.set(0.62, 0.3, 2.38);
  bodyGroup.add(leftExhaust, rightExhaust);

  // Twin Blue-Orange Plasma Flame Cones (HDR color values > 1.0 for clean bloom)
  const outerFlameGeo = new THREE.ConeGeometry(0.18, 1.25, 10);
  outerFlameGeo.rotateX(Math.PI / 2);
  outerFlameGeo.translate(0, 0, 0.62);
  const outerFlameMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(3.4, 1.25, 0.22),
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });

  const innerFlameGeo = new THREE.ConeGeometry(0.095, 0.85, 10);
  innerFlameGeo.rotateX(Math.PI / 2);
  innerFlameGeo.translate(0, 0, 0.42);
  const innerFlameMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.9, 2.4, 4.2),
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });

  const createFlameGroup = (fx: number): THREE.Group => {
    const fg = new THREE.Group();
    fg.position.set(fx, 0.3, 2.46);
    fg.add(new THREE.Mesh(outerFlameGeo, outerFlameMat));
    fg.add(new THREE.Mesh(innerFlameGeo, innerFlameMat));
    fg.visible = false;
    bodyGroup.add(fg);
    return fg;
  };
  const exhaustFlames = [createFlameGroup(-0.62), createFlameGroup(0.62)];

  disposables.push(
    diffuserGeo,
    finGeo,
    exhaustGeo,
    outerFlameGeo,
    outerFlameMat,
    innerFlameGeo,
    innerFlameMat,
  );

  // 6. Carbon-Fiber GT Wing Spoiler
  const wingWidth =
    def.modelId === 'drift_spec' ? 2.26 : def.modelId === 'veloce_rs' ? 2.04 : 2.14;
  const wingHeight =
    def.modelId === 'drift_spec' ? 1.44 : def.modelId === 'veloce_rs' ? 1.24 : 1.36;
  const wingBladeGeo = new THREE.BoxGeometry(wingWidth, 0.065, 0.42);
  const wingBlade = new THREE.Mesh(wingBladeGeo, carbonMat);
  wingBlade.position.set(0, wingHeight, 2.08);
  wingBlade.rotation.x = def.modelId === 'drift_spec' ? 0.18 : 0.1;
  bodyGroup.add(wingBlade);

  const endplateGeo = new THREE.BoxGeometry(
    0.055,
    def.modelId === 'drift_spec' ? 0.32 : 0.24,
    0.52,
  );
  const leftEndplate = new THREE.Mesh(endplateGeo, paintMat);
  leftEndplate.position.set(-wingWidth * 0.5, wingHeight - 0.02, 2.08);
  const rightEndplate = new THREE.Mesh(endplateGeo, paintMat);
  rightEndplate.position.set(wingWidth * 0.5, wingHeight - 0.02, 2.08);
  bodyGroup.add(leftEndplate, rightEndplate);

  const strutGeo = new THREE.BoxGeometry(0.075, wingHeight - 0.85, 0.16);
  const leftStrut = new THREE.Mesh(strutGeo, carbonMat);
  leftStrut.position.set(-0.56, (wingHeight + 0.85) * 0.5, 2.0);
  leftStrut.rotation.x = -0.22;
  const rightStrut = new THREE.Mesh(strutGeo, carbonMat);
  rightStrut.position.set(0.56, (wingHeight + 0.85) * 0.5, 2.0);
  rightStrut.rotation.x = -0.22;
  bodyGroup.add(leftStrut, rightStrut);
  disposables.push(wingBladeGeo, endplateGeo, strutGeo);

  // 7. LED Headlights, Light Beams & Dynamic Brake Lights
  const headlightGeo = new THREE.BoxGeometry(0.46, 0.09, 0.12);
  const leftHeadlight = new THREE.Mesh(headlightGeo, headlightMat);
  leftHeadlight.position.set(-0.72, 0.52, -2.28);
  leftHeadlight.rotation.y = 0.16;
  const rightHeadlight = new THREE.Mesh(headlightGeo, headlightMat);
  rightHeadlight.position.set(0.72, 0.52, -2.28);
  rightHeadlight.rotation.y = -0.16;
  bodyGroup.add(leftHeadlight, rightHeadlight);

  const beamGeo = new THREE.ConeGeometry(1.15, 7.5, 12, 1, true);
  beamGeo.rotateX(-Math.PI / 2);
  beamGeo.translate(0, 0, -3.75);
  const leftBeam = new THREE.Mesh(beamGeo, beamMat);
  leftBeam.position.set(-0.72, 0.44, -2.35);
  leftBeam.scale.set(1, 0.35, 1);
  const rightBeam = new THREE.Mesh(beamGeo, beamMat);
  rightBeam.position.set(0.72, 0.44, -2.35);
  rightBeam.scale.set(1, 0.35, 1);
  bodyGroup.add(leftBeam, rightBeam);

  const taillightBarGeo = new THREE.BoxGeometry(1.94, 0.11, 0.1);
  const taillightBar = new THREE.Mesh(taillightBarGeo, taillightMat);
  taillightBar.position.set(0, 0.72, 2.32);
  bodyGroup.add(taillightBar);
  disposables.push(headlightGeo, beamGeo, taillightBarGeo);

  // 8. Spinning Multi-Spoke Alloy Wheels with Glowing Brake Calipers
  const tireGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.32, 18);
  tireGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x111319,
    roughness: 0.85,
    metalness: 0.05,
  });
  const rimRingGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.33, 14);
  rimRingGeo.rotateZ(Math.PI / 2);
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.22,
    metalness: 0.9,
    envMapIntensity: 1.3,
  });
  const spokeGeo = new THREE.BoxGeometry(0.35, 0.055, 0.5);
  const rotorGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.08, 12);
  rotorGeo.rotateZ(Math.PI / 2);
  const caliperBlockGeo = new THREE.BoxGeometry(0.14, 0.2, 0.16);
  const hubGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.35, 8);
  hubGeo.rotateZ(Math.PI / 2);

  disposables.push(
    tireGeo,
    tireMat,
    rimRingGeo,
    rimMat,
    spokeGeo,
    rotorGeo,
    caliperBlockGeo,
    hubGeo,
  );

  function buildWheelAssembly(): THREE.Group {
    const wheelSpinGroup = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, tireMat);
    const rim = new THREE.Mesh(rimRingGeo, rimMat);
    const rotor = new THREE.Mesh(rotorGeo, chromeMat);
    const hub = new THREE.Mesh(hubGeo, stripeMat);
    wheelSpinGroup.add(tire, rim, rotor, hub);

    for (let s = 0; s < 5; s++) {
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      spoke.rotation.x = (s * Math.PI) / 5;
      wheelSpinGroup.add(spoke);
    }
    return wheelSpinGroup;
  }

  const frontLeftSteer = new THREE.Group();
  frontLeftSteer.position.set(-1.03, 0.42, -1.42);
  frontLeftSteer.add(buildWheelAssembly());
  // Non-spinning brake caliper inside wheel well
  const flCaliper = new THREE.Mesh(caliperBlockGeo, caliperMat);
  flCaliper.position.set(0.06, 0.02, 0.13);
  frontLeftSteer.add(flCaliper);

  const frontRightSteer = new THREE.Group();
  frontRightSteer.position.set(1.03, 0.42, -1.42);
  frontRightSteer.add(buildWheelAssembly());
  const frCaliper = new THREE.Mesh(caliperBlockGeo, caliperMat);
  frCaliper.position.set(-0.06, 0.02, 0.13);
  frontRightSteer.add(frCaliper);

  const rlWheel = buildWheelAssembly();
  rlWheel.position.set(-1.05, 0.42, 1.4);
  const rlCaliper = new THREE.Mesh(caliperBlockGeo, caliperMat);
  rlCaliper.position.set(-0.98, 0.44, 1.26);

  const rrWheel = buildWheelAssembly();
  rrWheel.position.set(1.05, 0.42, 1.4);
  const rrCaliper = new THREE.Mesh(caliperBlockGeo, caliperMat);
  rrCaliper.position.set(0.98, 0.44, 1.26);

  root.add(frontLeftSteer, frontRightSteer, rlWheel, rrWheel, rlCaliper, rrCaliper);
  const wheels = [
    frontLeftSteer.children[0] as THREE.Group,
    frontRightSteer.children[0] as THREE.Group,
    rlWheel,
    rrWheel,
  ];

  // 9. Floating 3D Rank Badge Sprite (hidden in Garage mode)
  let currentRank = 5;
  const spriteMat = new THREE.SpriteMaterial({
    map: textures.rankBadges[currentRank - 1],
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const rankSprite = new THREE.Sprite(spriteMat);
  rankSprite.position.set(0, 2.78, 0);
  rankSprite.scale.set(1.55, 1.55, 1);
  root.add(rankSprite);
  disposables.push(spriteMat);

  return {
    root,
    bodyGroup,
    frontLeftSteer,
    frontRightSteer,
    wheels,
    taillightMat,
    caliperMat,
    exhaustFlames,
    rankSprite,
    setRankBadge: (rank: number) => {
      const clamped = Math.max(1, Math.min(5, rank));
      if (clamped !== currentRank) {
        currentRank = clamped;
        spriteMat.map = textures.rankBadges[clamped - 1];
        spriteMat.needsUpdate = true;
      }
    },
    setRankVisible: (visible: boolean) => {
      rankSprite.visible = visible;
    },
    setBraking: (braking: boolean) => {
      taillightMat.emissiveIntensity = braking ? 5.6 : 2.1;
      caliperMat.emissiveIntensity = braking ? 3.5 : 0.0;
    },
    setBoosting: (boosting: boolean, elapsed: number) => {
      const flicker = 0.85 + Math.sin(elapsed * 55) * 0.28;
      for (let i = 0; i < exhaustFlames.length; i++) {
        exhaustFlames[i].visible = boosting;
        if (boosting) {
          exhaustFlames[i].scale.set(1, 1, flicker);
        }
      }
    },
    setNightHeadlights: (bright: boolean) => {
      beamMat.opacity = bright ? 0.19 : 0.08;
      headlightMat.emissiveIntensity = bright ? 3.6 : 2.4;
      glowPoolMat.opacity = bright ? 0.65 : 0.42;
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
