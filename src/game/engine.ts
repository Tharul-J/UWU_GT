import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { RaceAudioEngine } from './audio';
import { CarVisuals, createSportsCar } from './carMesh';
import { getCarSpec, getTrackSpec, PAINT_SWATCHES, PLAYER_CARS } from './catalog';
import { createWorldEnvironment, WorldEnvironment } from './environment';
import { saveLeaderboardEntry } from './leaderboard';
import { ParticleSystem } from './particles';
import { createProceduralTextures, ProceduralTextureSet } from './textures';
import {
  createRaceTrack,
  RaceTrack,
  TRACK_SAMPLE_COUNT,
  TrackProjection,
} from './track';
import {
  CameraMode,
  CarDefinition,
  CarModelId,
  Difficulty,
  GamePhase,
  GameSettings,
  GraphicsQuality,
  HudSnapshot,
  InputState,
  LapOption,
  LeaderboardEntry,
  LocationId,
  RacerSnapshot,
  TrackId,
  TrackPoint2D,
} from './types';

export const DEFAULT_LAPS: LapOption = 3;

interface AiPreset {
  id: string;
  name: string;
  modelId: CarModelId;
  bodyColor: number;
  accentColor: number;
  underglowColor: number;
  cssColor: string;
  gridRow: number;
  gridCol: number;
  basePace: number;
  cornerSkill: number;
  overtakeSkill: number;
}

const AI_PRESETS: AiPreset[] = [
  {
    id: 'ai-1',
    name: 'Vortex GT',
    modelId: 'veloce_rs',
    bodyColor: 0x3b82f6,
    accentColor: 0x93c5fd,
    underglowColor: 0x38bdf8,
    cssColor: '#3b82f6',
    gridRow: 0,
    gridCol: -1,
    basePace: 1.025,
    cornerSkill: 1.02,
    overtakeSkill: 0.95,
  },
  {
    id: 'ai-2',
    name: 'Volt Lime',
    modelId: 'drift_spec',
    bodyColor: 0x84cc16,
    accentColor: 0xfef08a,
    underglowColor: 0xa3e635,
    cssColor: '#a3e635',
    gridRow: 0,
    gridCol: 1,
    basePace: 0.995,
    cornerSkill: 0.97,
    overtakeSkill: 0.9,
  },
  {
    id: 'ai-3',
    name: 'Nebula Indigo',
    modelId: 'apex_v8',
    bodyColor: 0x8b5cf6,
    accentColor: 0xddd6fe,
    underglowColor: 0xc084fc,
    cssColor: '#a78bfa',
    gridRow: 1,
    gridCol: -1,
    basePace: 0.975,
    cornerSkill: 1.0,
    overtakeSkill: 0.85,
  },
  {
    id: 'ai-4',
    name: 'Mint Pulse',
    modelId: 'veloce_rs',
    bodyColor: 0x10b981,
    accentColor: 0xd1fae5,
    underglowColor: 0x34d399,
    cssColor: '#34d399',
    gridRow: 1,
    gridCol: 1,
    basePace: 0.955,
    cornerSkill: 0.94,
    overtakeSkill: 0.8,
  },
];

interface DifficultyTuning {
  aiSpeedScale: number;
  cornerCaution: number;
  overtakeFrequency: number;
  aiBoostChance: number;
}

const DIFFICULTY_TUNING: Record<Difficulty, DifficultyTuning> = {
  easy: {
    aiSpeedScale: 0.77,
    cornerCaution: 1.24,
    overtakeFrequency: 0.5,
    aiBoostChance: 0.08,
  },
  medium: {
    aiSpeedScale: 0.92,
    cornerCaution: 1.0,
    overtakeFrequency: 0.85,
    aiBoostChance: 0.25,
  },
  hard: {
    aiSpeedScale: 1.02,
    cornerCaution: 0.85,
    overtakeFrequency: 1.0,
    aiBoostChance: 0.48,
  },
};

interface CarState {
  def: CarDefinition;
  visual: CarVisuals;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  heading: number;
  speed: number;
  steerAngle: number;
  bodyRoll: number;
  bodyPitch: number;
  wheelSpin: number;
  boostAmount: number;
  isBoosting: boolean;
  isBraking: boolean;
  driftSlip: number;
  sampleIndex: number;
  t: number;
  lateralOffset: number;
  lap: number;
  passedHalfway: boolean;
  crossedStartOnce: boolean;
  progressScore: number;
  rank: number;
  finished: boolean;
  finishTimeMs: number | null;
  targetLane: number;
  laneTimer: number;
  aiBoostTimer: number;
}

// Reusable scratch math objects (zero GC allocations per frame)
const _pos = new THREE.Vector3();
const _tan = new THREE.Vector3();
const _right = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _carRight = new THREE.Vector3();
const _carUp = new THREE.Vector3();
const _carFwdSlope = new THREE.Vector3();
const _carBack = new THREE.Vector3();
const _rotMat = new THREE.Matrix4();
const _camTargetPos = new THREE.Vector3();
const _camLookTarget = new THREE.Vector3();
const _camCurrentLook = new THREE.Vector3();
const _projBuf: TrackProjection = {
  sampleIndex: 0,
  t: 0,
  lateralOffset: 0,
  roadPos: new THREE.Vector3(),
  tangent: new THREE.Vector3(),
  right: new THREE.Vector3(),
  up: new THREE.Vector3(),
  curvature: 0,
};

const AI_LANES = [-6.4, -2.2, 2.2, 6.4];
const STORAGE_BEST_LAP_KEY = 'uwu_gt_best_lap_ms';
const STORAGE_SETTINGS_KEY = 'uwu_gt_settings_v1';
const STORAGE_RACER_NAME_KEY = 'uwu_gt_racer_name_v1';

const BASE_TOP_SPEED = 78;
const NITRO_TOP_SPEED = 95;
const SPEED_TO_KMH = 3.58;

function resolveUnderglowColor(paintHex: number): number {
  switch (paintHex) {
    case 0xd91e2a:
      return 0xff3b1f;
    case 0x06b6d4:
      return 0x00f0ff;
    case 0xf59e0b:
      return 0xffb703;
    case 0x10b981:
      return 0x10ff88;
    case 0x7c3aed:
      return 0xb455ff;
    default:
      return 0x38bdf8;
  }
}

function loadSavedSettings(): GameSettings {
  const defaults: GameSettings = {
    masterVolume: 0.85,
    sfxVolume: 0.85,
    muted: false,
    graphicsQuality: 'high',
    defaultCameraMode: 'chase',
  };
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      masterVolume:
        typeof parsed.masterVolume === 'number'
          ? THREE.MathUtils.clamp(parsed.masterVolume, 0, 1)
          : defaults.masterVolume,
      sfxVolume:
        typeof parsed.sfxVolume === 'number'
          ? THREE.MathUtils.clamp(parsed.sfxVolume, 0, 1)
          : defaults.sfxVolume,
      muted: typeof parsed.muted === 'boolean' ? parsed.muted : defaults.muted,
      graphicsQuality:
        parsed.graphicsQuality === 'performance' ? 'performance' : 'high',
      defaultCameraMode:
        parsed.defaultCameraMode === 'far_chase' ||
        parsed.defaultCameraMode === 'hood'
          ? parsed.defaultCameraMode
          : 'chase',
    };
  } catch {
    return defaults;
  }
}

export class RacingGameEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private onLeaderboardSaved?: (entries: LeaderboardEntry[]) => void;

  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private renderPass: RenderPass;
  private bloomPass: UnrealBloomPass;
  private outputPass: OutputPass;

  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;

  private textures: ProceduralTextureSet;
  private env: WorldEnvironment;
  private track: RaceTrack;
  private particles: ParticleSystem;
  private audio: RaceAudioEngine;
  private cars: CarState[] = [];

  private phase: GamePhase = 'start';
  private racerName = 'Racer';
  private difficulty: Difficulty = 'medium';
  private selectedCarId: CarModelId = 'apex_v8';
  private selectedPaintHex: number = PAINT_SWATCHES[0].hex;
  private selectedLocationId: LocationId = 'uva_sunset';
  private selectedTrackId: TrackId = 'hanthana';
  private selectedLaps: LapOption = DEFAULT_LAPS;
  private cameraMode: CameraMode = 'chase';
  private defaultCameraMode: CameraMode = 'chase';
  private graphicsQuality: GraphicsQuality = 'high';

  private countdownTimer = 0;
  private countdownLastInt = 4;
  private raceElapsedMs = 0;
  private lapStartMs = 0;
  private bestLapTimeMs: number | null = null;
  private bestSessionLapMs: number | null = null;
  private lapDeltaMs: number | null = null;
  private driftBoostTimer = 0;

  private referenceSplits = new Float32Array(TRACK_SAMPLE_COUNT);
  private currentSplits = new Float32Array(TRACK_SAMPLE_COUNT);
  private hasReferenceLap = false;

  private cameraShake = 0;
  private cameraInitialized = false;

  // Garage interactive orbit drag state
  private garageDragging = false;
  private garageLastPointerX = 0;
  private garageLastPointerY = 0;
  private garageOrbitYaw = 0.58;
  private garageOrbitPitch = 0.25;
  private garageTargetYaw = 0.58;
  private garageTargetPitch = 0.25;

  private playerGearNum = 1;
  private playerGearLabel = 'N';
  private playerRpm = 0.1;

  private input: InputState = {
    accelerate: false,
    brake: false,
    left: false,
    right: false,
    boost: false,
  };

  private touchInput: InputState = {
    accelerate: false,
    brake: false,
    left: false,
    right: false,
    boost: false,
  };

  private clock = new THREE.Clock();
  private elapsed = 0;
  private frameId = 0;
  private disposed = false;
  private contextLost = false;
  private lastHudPush = 0;
  private smokeAccum = 0;
  private sparkAccum = 0;

  private rankOrder: CarState[] = [];
  private racerSnapshots: RacerSnapshot[] = [];

  constructor(
    container: HTMLElement,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    onLeaderboardSaved?: (entries: LeaderboardEntry[]) => void,
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onLeaderboardSaved = onLeaderboardSaved;

    try {
      const savedBest = localStorage.getItem(STORAGE_BEST_LAP_KEY);
      if (savedBest) {
        const parsed = Number(savedBest);
        if (Number.isFinite(parsed) && parsed > 0) this.bestLapTimeMs = parsed;
      }
      const savedName = localStorage.getItem(STORAGE_RACER_NAME_KEY);
      if (savedName && savedName.trim().length > 0) {
        this.racerName = savedName.trim().slice(0, 18);
      }
    } catch {
      // Ignore storage errors
    }

    const savedSettings = loadSavedSettings();
    this.graphicsQuality = savedSettings.graphicsQuality;
    this.defaultCameraMode = savedSettings.defaultCameraMode;
    this.cameraMode = savedSettings.defaultCameraMode;

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    const pr = this.getEffectivePixelRatio();

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = false;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.cursor = 'grab';

    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(65, w / h, 0.3, 3500);

    // Lightweight Selective Bloom pipeline (used in High quality mode)
    this.composer = new EffectComposer(this.renderer);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5))),
      0.55,
      0.4,
      0.95,
    );
    this.outputPass = new OutputPass();
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.outputPass);

    const maxAnisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.textures = createProceduralTextures(maxAnisotropy);
    this.env = createWorldEnvironment(
      this.scene,
      this.renderer,
      this.selectedLocationId,
      this.textures,
    );
    this.track = createRaceTrack(
      this.textures,
      this.selectedTrackId,
      this.selectedLocationId,
    );
    this.scene.add(this.track.group);

    this.particles = new ParticleSystem(this.textures);
    this.scene.add(this.particles.group);

    this.audio = new RaceAudioEngine(
      savedSettings.muted,
      savedSettings.masterVolume,
      savedSettings.sfxVolume,
    );

    this.rebuildCars();
    this.resetGridPositions();

    this.renderer.compile(this.scene, this.camera);
    this.bindEvents();
    this.pushHud();
    this.clock.start();
    this.tick();
  }

  private getEffectivePixelRatio(): number {
    return this.graphicsQuality === 'performance'
      ? 1
      : Math.min(window.devicePixelRatio, 1.5);
  }

  private persistSettings(): void {
    const payload: GameSettings = {
      masterVolume: this.audio.getMasterVolume(),
      sfxVolume: this.audio.getSfxVolume(),
      muted: this.audio.isMuted(),
      graphicsQuality: this.graphicsQuality,
      defaultCameraMode: this.defaultCameraMode,
    };
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage errors
    }
  }

  private buildCarDefinitions(): CarDefinition[] {
    const playerSpec = getCarSpec(this.selectedCarId);
    const swatch = PAINT_SWATCHES.find((s) => s.hex === this.selectedPaintHex);
    const playerBodyHex = this.selectedPaintHex;
    const playerCssColor = swatch ? swatch.cssColor : playerSpec.cssColor;
    const playerAccent = playerBodyHex === 0xf59e0b ? 0x1e293b : playerSpec.accentColor;

    const cleanName = this.racerName.trim() || 'Racer';

    const playerDef: CarDefinition = {
      id: 'player',
      name: `${cleanName} · ${playerSpec.name}`,
      modelId: playerSpec.id,
      bodyColor: playerBodyHex,
      accentColor: playerAccent,
      underglowColor: resolveUnderglowColor(playerBodyHex),
      cssColor: playerCssColor,
      isPlayer: true,
      gridRow: 2,
      gridCol: 0,
      basePace: 1.0,
      cornerSkill: 1.0,
      overtakeSkill: 1.0,
      topSpeedMult: playerSpec.topSpeedMult,
      accelMult: playerSpec.accelMult,
      gripMult: playerSpec.gripMult,
      nitroRechargeMult: playerSpec.nitroRechargeMult,
    };

    const aiDefs: CarDefinition[] = AI_PRESETS.map((ai, i) => {
      const clash = Math.abs(ai.bodyColor - playerBodyHex) < 0x050505;
      const fallback = PLAYER_CARS[(i + 1) % PLAYER_CARS.length];
      const finalBody = clash ? fallback.bodyColor : ai.bodyColor;
      return {
        id: ai.id,
        name: ai.name,
        modelId: ai.modelId,
        bodyColor: finalBody,
        accentColor: clash ? fallback.accentColor : ai.accentColor,
        underglowColor: clash ? resolveUnderglowColor(finalBody) : ai.underglowColor,
        cssColor: clash ? fallback.cssColor : ai.cssColor,
        isPlayer: false,
        gridRow: ai.gridRow,
        gridCol: ai.gridCol,
        basePace: ai.basePace,
        cornerSkill: ai.cornerSkill,
        overtakeSkill: ai.overtakeSkill,
        topSpeedMult: 1.0,
        accelMult: 1.0,
        gripMult: 1.0,
        nitroRechargeMult: 1.0,
      };
    });

    return [playerDef, ...aiDefs];
  }

  private rebuildCars(): void {
    this.cars.forEach((c) => {
      this.scene.remove(c.visual.root);
      c.visual.dispose();
    });

    const isNight = this.selectedLocationId === 'colombo_night';
    const showRank = this.phase !== 'start';
    const defs = this.buildCarDefinitions();

    this.cars = defs.map((def) => {
      const visual = createSportsCar(def, this.textures);
      visual.setNightHeadlights(isNight);
      visual.setRankVisible(showRank);
      this.scene.add(visual.root);
      return {
        def,
        visual,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vz: 0,
        heading: 0,
        speed: 0,
        steerAngle: 0,
        bodyRoll: 0,
        bodyPitch: 0,
        wheelSpin: 0,
        boostAmount: 100,
        isBoosting: false,
        isBraking: false,
        driftSlip: 0,
        sampleIndex: 0,
        t: 0,
        lateralOffset: 0,
        lap: 1,
        passedHalfway: false,
        crossedStartOnce: false,
        progressScore: 0,
        rank: 5,
        finished: false,
        finishTimeMs: null,
        targetLane: 0,
        laneTimer: 0,
        aiBoostTimer: 0,
      };
    });

    this.rankOrder = [...this.cars];
    this.racerSnapshots = this.cars.map((c) => ({
      id: c.def.id,
      name: c.def.name,
      cssColor: c.def.cssColor,
      isPlayer: c.def.isPlayer,
      rank: c.rank,
      lap: c.lap,
      totalLaps: this.selectedLaps,
      speedKmh: 0,
      finished: false,
      finishTimeMs: null,
      x: 0,
      z: 0,
    }));
  }

  public getMiniMapPoints(): TrackPoint2D[] {
    return this.track.miniMapPoints;
  }

  public setDifficulty(diff: Difficulty): void {
    this.difficulty = diff;
    this.pushHud();
  }

  public setSelectedCar(carId: CarModelId): void {
    if (this.selectedCarId === carId) return;
    this.selectedCarId = carId;
    this.selectedPaintHex = getCarSpec(carId).bodyColor;
    this.rebuildCars();
    this.resetGridPositions();
    this.pushHud();
  }

  public setSelectedPaint(hex: number): void {
    if (this.selectedPaintHex === hex) return;
    this.selectedPaintHex = hex;
    this.rebuildCars();
    this.resetGridPositions();
    this.pushHud();
  }

  public setSelectedLocation(locationId: LocationId): void {
    if (this.selectedLocationId === locationId) return;
    this.selectedLocationId = locationId;

    this.env.dispose();
    this.env = createWorldEnvironment(
      this.scene,
      this.renderer,
      locationId,
      this.textures,
    );

    this.scene.remove(this.track.group);
    this.track.dispose();
    this.track = createRaceTrack(
      this.textures,
      this.selectedTrackId,
      this.selectedLocationId,
    );
    this.scene.add(this.track.group);

    const isNight = locationId === 'colombo_night';
    this.cars.forEach((c) => c.visual.setNightHeadlights(isNight));

    this.resetGridPositions();
    this.pushHud();
  }

  public setSelectedTrack(trackId: TrackId): void {
    if (this.selectedTrackId === trackId) return;
    this.selectedTrackId = trackId;

    this.scene.remove(this.track.group);
    this.track.dispose();
    this.track = createRaceTrack(
      this.textures,
      this.selectedTrackId,
      this.selectedLocationId,
    );
    this.scene.add(this.track.group);

    this.resetGridPositions();
    this.pushHud();
  }

  public cycleCameraMode(): void {
    if (this.cameraMode === 'chase') {
      this.cameraMode = 'far_chase';
    } else if (this.cameraMode === 'far_chase') {
      this.cameraMode = 'hood';
    } else {
      this.cameraMode = 'chase';
    }
    this.pushHud();
  }

  public setRacerName(name: string): void {
    const trimmed = name.slice(0, 18);
    this.racerName = trimmed;
    const clean = trimmed.trim() || 'Racer';
    if (this.cars[0]) {
      const spec = getCarSpec(this.selectedCarId);
      this.cars[0].def.name = `${clean} · ${spec.name}`;
    }
    try {
      localStorage.setItem(STORAGE_RACER_NAME_KEY, clean);
    } catch {
      // Ignore storage errors
    }
    this.pushHud();
  }

  public setSelectedLaps(laps: LapOption): void {
    if (this.selectedLaps === laps) return;
    this.selectedLaps = laps;
    this.pushHud();
  }

  public setMasterVolume(vol: number): void {
    this.audio.setMasterVolume(vol);
    this.persistSettings();
    this.pushHud();
  }

  public setSfxVolume(vol: number): void {
    this.audio.setSfxVolume(vol);
    this.persistSettings();
    this.pushHud();
  }

  public setGraphicsQuality(quality: GraphicsQuality): void {
    if (this.graphicsQuality === quality) return;
    this.graphicsQuality = quality;
    this.handleResize();
    this.persistSettings();
    this.pushHud();
  }

  public setDefaultCameraMode(mode: CameraMode): void {
    this.defaultCameraMode = mode;
    this.cameraMode = mode;
    this.persistSettings();
    this.pushHud();
  }

  public setMuted(muted: boolean): void {
    this.audio.setMuted(muted);
    this.persistSettings();
    this.pushHud();
  }

  public toggleMute(): void {
    this.setMuted(!this.audio.isMuted());
  }

  public setTouchControl(key: keyof InputState, active: boolean): void {
    this.touchInput[key] = active;
  }

  public startRace(): void {
    this.audio.unlock();
    this.particles.reset();
    this.resetGridPositions();
    this.phase = 'countdown';
    this.cameraMode = this.defaultCameraMode;
    this.garageDragging = false;
    this.renderer.domElement.style.cursor = 'default';
    this.cars.forEach((c) => c.visual.setRankVisible(true));

    this.countdownTimer = 3.2;
    this.countdownLastInt = 4;
    this.raceElapsedMs = 0;
    this.lapStartMs = 0;
    this.bestSessionLapMs = null;
    this.lapDeltaMs = null;
    this.driftBoostTimer = 0;
    this.hasReferenceLap = false;
    this.referenceSplits.fill(0);
    this.currentSplits.fill(-1);

    this.playerGearNum = 1;
    this.playerGearLabel = 'N';
    this.playerRpm = 0.14;
    this.track.setCountdownLights(3, false);
    this.pushHud();
  }

  public returnToGrid(): void {
    this.particles.reset();
    this.resetGridPositions();
    this.phase = 'start';
    this.garageDragging = false;
    this.renderer.domElement.style.cursor = 'grab';
    this.cars.forEach((c) => c.visual.setRankVisible(false));
    this.lapDeltaMs = null;
    this.driftBoostTimer = 0;
    this.hasReferenceLap = false;
    this.track.setCountdownLights(null, false);
    this.cameraInitialized = false;
    this.pushHud();
  }

  private resetGridPositions(): void {
    const startOffsetT = -14 / this.track.totalLength;
    this.cars.forEach((car, idx) => {
      const rowSpacingT = 11.5 / this.track.totalLength;
      const t = ((startOffsetT - car.def.gridRow * rowSpacingT) % 1 + 1) % 1;
      const lat = car.def.gridCol * 4.4;

      this.track.sampleAtT(t, _pos, _tan, _right);
      car.x = _pos.x + _right.x * lat;
      car.y = _pos.y + _right.y * lat;
      car.z = _pos.z + _right.z * lat;
      car.vx = 0;
      car.vz = 0;
      car.heading = Math.atan2(-_tan.x, -_tan.z);
      car.speed = 0;
      car.steerAngle = 0;
      car.bodyRoll = 0;
      car.bodyPitch = 0;
      car.wheelSpin = 0;
      car.boostAmount = 100;
      car.isBoosting = false;
      car.isBraking = false;
      car.driftSlip = 0;
      car.t = t;
      car.lateralOffset = lat;
      car.sampleIndex = Math.floor(t * TRACK_SAMPLE_COUNT) % TRACK_SAMPLE_COUNT;
      car.lap = 1;
      car.passedHalfway = false;
      car.crossedStartOnce = false;
      car.progressScore = -car.def.gridRow * 0.01 - Math.abs(car.def.gridCol) * 0.001;
      car.rank = idx + 1;
      car.finished = false;
      car.finishTimeMs = null;
      car.targetLane = THREE.MathUtils.clamp(lat, -6.4, 6.4);
      car.laneTimer = 0.2 + idx * 0.15;
      car.aiBoostTimer = 0;

      this.syncCarVisualTransform(car, 0.016);
    });
    this.updateRankings();
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    dom.addEventListener('webglcontextlost', this.handleContextLost);
    dom.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private unbindEvents(): void {
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);
    dom.removeEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.phase !== 'start' || e.button !== 0) return;
    this.garageDragging = true;
    this.garageLastPointerX = e.clientX;
    this.garageLastPointerY = e.clientY;
    this.renderer.domElement.style.cursor = 'grabbing';
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.garageDragging || this.phase !== 'start') return;
    const dx = e.clientX - this.garageLastPointerX;
    const dy = e.clientY - this.garageLastPointerY;
    this.garageLastPointerX = e.clientX;
    this.garageLastPointerY = e.clientY;

    this.garageTargetYaw -= dx * 0.0085;
    this.garageTargetPitch = THREE.MathUtils.clamp(
      this.garageTargetPitch + dy * 0.0055,
      0.1,
      0.66,
    );
  };

  private handlePointerUp = (): void => {
    if (!this.garageDragging) return;
    this.garageDragging = false;
    this.renderer.domElement.style.cursor = this.phase === 'start' ? 'grab' : 'default';
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const pr = this.getEffectivePixelRatio();
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    this.bloomPass.resolution.set(
      Math.max(1, Math.floor(w * 0.5)),
      Math.max(1, Math.floor(h * 0.5)),
    );
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        this.input.accelerate = true;
        break;
      case 'KeyS':
      case 'ArrowDown':
        this.input.brake = true;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        this.input.left = true;
        break;
      case 'KeyD':
      case 'ArrowRight':
        this.input.right = true;
        break;
      case 'Space':
        if (this.phase === 'racing' || this.phase === 'countdown') {
          e.preventDefault();
        }
        this.input.boost = true;
        break;
      case 'KeyC':
        if (!e.repeat && (this.phase === 'racing' || this.phase === 'countdown')) {
          this.cycleCameraMode();
        }
        break;
      case 'KeyM':
        if (!e.repeat) this.toggleMute();
        break;
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        this.input.accelerate = false;
        break;
      case 'KeyS':
      case 'ArrowDown':
        this.input.brake = false;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        this.input.left = false;
        break;
      case 'KeyD':
      case 'ArrowRight':
        this.input.right = false;
        break;
      case 'Space':
        this.input.boost = false;
        break;
    }
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    this.pushHud();
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
    this.pushHud();
  };

  private tick = (): void => {
    if (this.disposed) return;

    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.05);
    this.elapsed += dt;

    if (!this.contextLost) {
      this.stepSimulation(dt);
      const player = this.cars[0];
      this.env.update(dt, this.elapsed, player.x, player.z);
      this.track.update(dt);
      this.particles.update(dt, this.camera);
      this.updateCamera(dt);
      if (this.graphicsQuality === 'high') {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
    }

    const now = performance.now();
    if (now - this.lastHudPush > 40) {
      this.pushHud();
    }

    this.frameId = requestAnimationFrame(this.tick);
  };

  private stepSimulation(dt: number): void {
    if (this.phase === 'countdown') {
      this.countdownTimer -= dt;
      const step = Math.ceil(this.countdownTimer);

      if (step >= 1 && step <= 3 && step !== this.countdownLastInt) {
        this.countdownLastInt = step;
        this.track.setCountdownLights(step, false);
        this.audio.playCountdownTone(false);
        this.pushHud();
      }

      if (this.countdownTimer <= 0.15) {
        this.phase = 'racing';
        this.countdownLastInt = 0;
        this.track.setCountdownLights(0, true);
        this.audio.playCountdownTone(true);
        this.pushHud();
      }

      const revInput = this.input.accelerate || this.touchInput.accelerate;
      this.playerRpm = THREE.MathUtils.damp(this.playerRpm, revInput ? 0.78 : 0.16, 12, dt);
      this.playerGearLabel = '1';
      this.audio.updateContinuous({
        active: true,
        speedRatio: revInput ? 0.35 : 0.06,
        rpm: this.playerRpm,
        throttle: revInput,
        driftSlip: 0,
        steerPan: 0,
        boosting: false,
      });
      return;
    }

    if (this.phase === 'racing') {
      this.raceElapsedMs += dt * 1000;
      if (this.raceElapsedMs > 1600) {
        this.track.setCountdownLights(null, false);
      }

      const player = this.cars[0];
      this.updatePlayerCar(player, dt);

      for (let i = 1; i < this.cars.length; i++) {
        this.updateAiCar(this.cars[i], dt);
      }

      this.resolveCarCollisions();
      this.updateRankings();
      this.emitCarParticles(dt);

      const steerIn =
        (this.input.left || this.touchInput.left ? -1 : 0) +
        (this.input.right || this.touchInput.right ? 1 : 0);

      this.audio.updateContinuous({
        active: true,
        speedRatio: Math.abs(player.speed) / BASE_TOP_SPEED,
        rpm: this.playerRpm,
        throttle: this.input.accelerate || this.touchInput.accelerate,
        driftSlip: player.driftSlip,
        steerPan: steerIn * 0.75,
        boosting: player.isBoosting,
      });

      if (player.finished) {
        this.finishRace();
      }
      return;
    }

    if (this.phase === 'finished') {
      for (let i = 0; i < this.cars.length; i++) {
        this.updateAiCar(this.cars[i], dt, 0.6);
      }
      this.audio.updateContinuous({
        active: false,
        speedRatio: 0,
        rpm: 0.1,
        throttle: false,
        driftSlip: 0,
        steerPan: 0,
        boosting: false,
      });
      return;
    }

    // Start screen idle
    this.audio.updateContinuous({
      active: false,
      speedRatio: 0,
      rpm: 0.1,
      throttle: false,
      driftSlip: 0,
      steerPan: 0,
      boosting: false,
    });
  }

  private emitCarParticles(dt: number): void {
    this.smokeAccum += dt;
    this.sparkAccum += dt;

    const smokeInterval = this.graphicsQuality === 'performance' ? 0.064 : 0.032;
    const sparkInterval = this.graphicsQuality === 'performance' ? 0.05 : 0.025;

    const spawnSmokeNow = this.smokeAccum >= smokeInterval;
    if (spawnSmokeNow) this.smokeAccum = 0;

    const spawnSparkNow = this.sparkAccum >= sparkInterval;
    if (spawnSparkNow) this.sparkAccum = 0;

    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i];
      _fwd.set(-Math.sin(car.heading), 0, -Math.cos(car.heading));
      _carRight.set(Math.cos(car.heading), 0, -Math.sin(car.heading));

      if (spawnSmokeNow && car.driftSlip > 0.24 && car.speed > 20) {
        const rearX = car.x - _fwd.x * 1.45;
        const rearZ = car.z - _fwd.z * 1.45;
        this.particles.spawnSmoke(
          rearX - _carRight.x * 0.95,
          car.y,
          rearZ - _carRight.z * 0.95,
          car.vx,
          car.vz,
        );
        this.particles.spawnSmoke(
          rearX + _carRight.x * 0.95,
          car.y,
          rearZ + _carRight.z * 0.95,
          car.vx,
          car.vz,
        );
      }

      if (spawnSparkNow && car.isBoosting) {
        const tailX = car.x - _fwd.x * 2.55;
        const tailZ = car.z - _fwd.z * 2.55;
        this.particles.spawnNitroSpark(
          tailX - _carRight.x * 0.62,
          car.y + 0.3,
          tailZ - _carRight.z * 0.62,
          -_fwd.x,
          -_fwd.z,
          car.heading,
        );
        this.particles.spawnNitroSpark(
          tailX + _carRight.x * 0.62,
          car.y + 0.3,
          tailZ + _carRight.z * 0.62,
          -_fwd.x,
          -_fwd.z,
          car.heading,
        );
      }
    }
  }

  private updatePlayerCar(car: CarState, dt: number): void {
    const accelIn = this.input.accelerate || this.touchInput.accelerate;
    const brakeIn = this.input.brake || this.touchInput.brake;
    const leftIn = this.input.left || this.touchInput.left;
    const rightIn = this.input.right || this.touchInput.right;
    const boostIn = this.input.boost || this.touchInput.boost;

    const steerDir = (leftIn ? 1 : 0) - (rightIn ? 1 : 0);
    const targetSteer = steerDir * 0.56;
    car.steerAngle = THREE.MathUtils.damp(car.steerAngle, targetSteer, 12, dt);

    // Nitro Boost & Drift Boost bonus
    const canBoost = boostIn && car.boostAmount > 1.5 && car.speed > 6;
    car.isBoosting = canBoost;
    if (canBoost) {
      car.boostAmount = Math.max(0, car.boostAmount - 30 * dt);
      this.driftBoostTimer = Math.max(0, this.driftBoostTimer - dt);
    } else {
      const earningDrift = car.driftSlip > 0.22 && car.speed > 32;
      const driftBonus = car.driftSlip > 0.18 ? 8.5 : 0;
      car.boostAmount = Math.min(
        100,
        car.boostAmount + (11 * car.def.nitroRechargeMult + driftBonus) * dt,
      );
      if (earningDrift && car.boostAmount < 99.6) {
        this.driftBoostTimer = 0.85;
      } else {
        this.driftBoostTimer = Math.max(0, this.driftBoostTimer - dt);
      }
    }

    const baseTop = BASE_TOP_SPEED * car.def.topSpeedMult;
    const maxSpeed = car.isBoosting
      ? NITRO_TOP_SPEED * Math.max(1, car.def.topSpeedMult * 0.96)
      : baseTop;
    const reverseTop = -26;

    if (accelIn) {
      const torqueFactor =
        1 - Math.min(0.68, Math.max(0, car.speed) / (maxSpeed * 1.16));
      const accelForce =
        (car.isBoosting ? 96 : 62 * car.def.accelMult) * torqueFactor +
        (car.isBoosting ? 24 : 8);
      car.speed += accelForce * dt;
    } else if (brakeIn) {
      if (car.speed > 1.5) {
        car.speed -= 82 * dt;
      } else {
        car.speed -= 30 * dt;
      }
    } else {
      car.speed *= Math.exp(-1.05 * dt);
      if (Math.abs(car.speed) < 0.15) car.speed = 0;
    }

    if (car.isBoosting && !accelIn) {
      car.speed += 44 * dt;
    }

    car.speed = THREE.MathUtils.clamp(car.speed, reverseTop, maxSpeed);
    car.isBraking = brakeIn && car.speed > 0;

    this.updateGearAndRpm(car.speed, baseTop, car.isBoosting, dt);

    const speedFactor = THREE.MathUtils.clamp(Math.abs(car.speed) / 16, 0, 1);
    const highSpeedTightness = 1 - Math.min(0.36, Math.abs(car.speed) / 220);
    const turnSign = car.speed >= -0.2 ? 1 : -1;
    const yawRate = car.steerAngle * 3.15 * speedFactor * highSpeedTightness * turnSign;
    car.heading += yawRate * dt;

    _fwd.set(-Math.sin(car.heading), 0, -Math.cos(car.heading));
    _carRight.set(Math.cos(car.heading), 0, -Math.sin(car.heading));

    const curFwd = car.vx * _fwd.x + car.vz * _fwd.z;
    const curLat = car.vx * _carRight.x + car.vz * _carRight.z;

    const newFwd = THREE.MathUtils.lerp(curFwd, car.speed, 1 - Math.exp(-15 * dt));
    const baseGrip =
      (Math.abs(steerDir) > 0 && car.speed > 36 ? 6.0 : 9.8) * car.def.gripMult;
    const newLat = curLat * Math.exp(-baseGrip * dt);

    car.vx = _fwd.x * newFwd + _carRight.x * newLat;
    car.vz = _fwd.z * newFwd + _carRight.z * newLat;

    car.driftSlip = THREE.MathUtils.clamp(Math.abs(newLat) / 18, 0, 1);

    car.x += car.vx * dt;
    car.z += car.vz * dt;

    const targetRoll =
      -steerDir * THREE.MathUtils.clamp(car.speed / 62, 0, 1) * 0.115;
    const targetPitch = car.isBoosting
      ? -0.05
      : car.isBraking
        ? 0.048
        : accelIn
          ? -0.024
          : 0;
    car.bodyRoll = THREE.MathUtils.damp(car.bodyRoll, targetRoll, 9, dt);
    car.bodyPitch = THREE.MathUtils.damp(car.bodyPitch, targetPitch, 10, dt);

    this.constrainToTrackAndAdvanceLap(car, true);
    this.syncCarVisualTransform(car, dt);
  }

  private updateGearAndRpm(
    speed: number,
    baseTop: number,
    boosting: boolean,
    dt: number,
  ): void {
    if (speed < -0.5) {
      this.playerGearLabel = 'R';
      this.playerRpm = THREE.MathUtils.damp(
        this.playerRpm,
        Math.min(0.85, Math.abs(speed) / 26),
        12,
        dt,
      );
      return;
    }
    if (speed < 1.2) {
      this.playerGearLabel = 'N';
      this.playerRpm = THREE.MathUtils.damp(this.playerRpm, 0.14, 10, dt);
      return;
    }

    const norm = Math.max(0, speed / baseTop);
    let gear = 1;
    let gMin = 0;
    let gMax = 0.22;
    if (norm < 0.22) {
      gear = 1;
      gMin = 0;
      gMax = 0.22;
    } else if (norm < 0.42) {
      gear = 2;
      gMin = 0.16;
      gMax = 0.42;
    } else if (norm < 0.62) {
      gear = 3;
      gMin = 0.34;
      gMax = 0.62;
    } else if (norm < 0.8) {
      gear = 4;
      gMin = 0.54;
      gMax = 0.8;
    } else if (norm < 0.96) {
      gear = 5;
      gMin = 0.72;
      gMax = 0.96;
    } else {
      gear = 6;
      gMin = 0.86;
      gMax = 1.24;
    }

    if (gear !== this.playerGearNum && this.phase === 'racing') {
      this.audio.playGearShiftPop(gear > this.playerGearNum);
      this.playerGearNum = gear;
    }
    this.playerGearLabel = String(gear);

    const inGearRatio = THREE.MathUtils.clamp((norm - gMin) / (gMax - gMin), 0, 1);
    const targetRpm = Math.min(
      0.99,
      0.24 + inGearRatio * 0.68 + (boosting ? 0.08 : 0),
    );
    this.playerRpm = THREE.MathUtils.damp(this.playerRpm, targetRpm, 14, dt);
  }

  private updateAiCar(car: CarState, dt: number, cruiseScale = 1): void {
    const tuning = DIFFICULTY_TUNING[this.difficulty];

    const proj = this.track.projectPoint(car.x, car.z, car.sampleIndex, _projBuf);
    car.sampleIndex = proj.sampleIndex;

    const look1 = this.track.samples[(proj.sampleIndex + 20) % TRACK_SAMPLE_COUNT];
    const look2 = this.track.samples[(proj.sampleIndex + 44) % TRACK_SAMPLE_COUNT];
    const look3 = this.track.samples[(proj.sampleIndex + 68) % TRACK_SAMPLE_COUNT];
    const maxCurve = Math.max(
      proj.curvature,
      look1.curvature,
      look2.curvature,
      look3.curvature,
    );

    car.laneTimer -= dt;
    if (car.laneTimer <= 0) {
      car.laneTimer = 0.22 + (1 - tuning.overtakeFrequency) * 0.35;
      let blockedAhead = false;

      for (let i = 0; i < this.cars.length; i++) {
        const other = this.cars[i];
        if (other === car) continue;
        let dtForward = other.t - proj.t;
        if (dtForward < -0.5) dtForward += 1;
        if (dtForward > 0.5) dtForward -= 1;

        const distAhead = dtForward * this.track.totalLength;
        if (
          distAhead > 4 &&
          distAhead < 50 &&
          Math.abs(other.lateralOffset - car.targetLane) < 3.4
        ) {
          blockedAhead = true;
          break;
        }
      }

      if (blockedAhead) {
        let bestLane = car.targetLane;
        let bestScore = -Infinity;

        for (let l = 0; l < AI_LANES.length; l++) {
          const lane = AI_LANES[l];
          let clearance = 60;
          for (let i = 0; i < this.cars.length; i++) {
            const other = this.cars[i];
            if (other === car) continue;
            let dtF = other.t - proj.t;
            if (dtF < -0.5) dtF += 1;
            const dAhead = dtF * this.track.totalLength;
            if (dAhead > -6 && dAhead < 50 && Math.abs(other.lateralOffset - lane) < 3.4) {
              clearance = Math.min(clearance, Math.abs(dAhead));
            }
          }
          const bias = clearance - Math.abs(lane - car.targetLane) * 0.45;
          if (bias > bestScore) {
            bestScore = bias;
            bestLane = lane;
          }
        }
        car.targetLane = bestLane;
      }
    }

    if (car.aiBoostTimer > 0) {
      car.aiBoostTimer -= dt;
    } else if (
      this.phase === 'racing' &&
      maxCurve < 0.14 &&
      car.boostAmount > 45 &&
      Math.random() < tuning.aiBoostChance * dt
    ) {
      car.aiBoostTimer = 1.4;
    }

    car.isBoosting = car.aiBoostTimer > 0 && car.boostAmount > 2 && cruiseScale === 1;
    if (car.isBoosting) {
      car.boostAmount = Math.max(0, car.boostAmount - 30 * dt);
    } else {
      car.boostAmount = Math.min(100, car.boostAmount + 12 * dt);
    }

    const baseMax = BASE_TOP_SPEED * car.def.basePace * tuning.aiSpeedScale * cruiseScale;
    const cornerPenalty = Math.min(
      0.46,
      (maxCurve * 1.45 * tuning.cornerCaution) / car.def.cornerSkill,
    );
    const targetSpeed = (car.isBoosting ? baseMax * 1.2 : baseMax) * (1 - cornerPenalty);

    if (car.speed < targetSpeed) {
      car.speed = Math.min(targetSpeed, car.speed + (car.isBoosting ? 74 : 50) * dt);
      car.isBraking = false;
    } else {
      car.speed = Math.max(targetSpeed, car.speed - 56 * dt);
      car.isBraking = car.speed - targetSpeed > 9;
    }

    const aimT = (proj.t + 24 / this.track.totalLength) % 1;
    this.track.sampleAtT(aimT, _pos, _tan, _right);
    const aimX = _pos.x + _right.x * car.targetLane;
    const aimZ = _pos.z + _right.z * car.targetLane;

    const dx = aimX - car.x;
    const dz = aimZ - car.z;
    const desiredHeading = Math.atan2(-dx, -dz);
    let headingErr = desiredHeading - car.heading;
    while (headingErr > Math.PI) headingErr -= Math.PI * 2;
    while (headingErr < -Math.PI) headingErr += Math.PI * 2;

    const steerCmd = THREE.MathUtils.clamp(headingErr * 1.65, -0.55, 0.55);
    car.steerAngle = THREE.MathUtils.damp(car.steerAngle, steerCmd, 10, dt);
    car.heading +=
      car.steerAngle * 3.15 * THREE.MathUtils.clamp(car.speed / 20, 0.2, 1) * dt;

    _fwd.set(-Math.sin(car.heading), 0, -Math.cos(car.heading));
    car.vx = _fwd.x * car.speed;
    car.vz = _fwd.z * car.speed;

    car.x += car.vx * dt;
    car.z += car.vz * dt;

    car.driftSlip = Math.abs(steerCmd) * THREE.MathUtils.clamp(car.speed / 70, 0, 1) * 0.55;

    const targetRoll =
      -steerCmd * THREE.MathUtils.clamp(car.speed / 62, 0, 1) * 0.1;
    car.bodyRoll = THREE.MathUtils.damp(car.bodyRoll, targetRoll, 8, dt);
    car.bodyPitch = THREE.MathUtils.damp(
      car.bodyPitch,
      car.isBraking ? 0.032 : -0.02,
      8,
      dt,
    );

    this.constrainToTrackAndAdvanceLap(car, false);
    this.syncCarVisualTransform(car, dt);
  }

  private constrainToTrackAndAdvanceLap(car: CarState, isPlayer: boolean): void {
    const prevT = car.t;
    const proj = this.track.projectPoint(car.x, car.z, car.sampleIndex, _projBuf);
    car.sampleIndex = proj.sampleIndex;
    car.t = proj.t;
    car.lateralOffset = proj.lateralOffset;

    const maxLat = this.track.barrierHalfWidth - 1.25;
    if (Math.abs(proj.lateralOffset) > maxLat) {
      const sign = Math.sign(proj.lateralOffset);
      const clampedLat = sign * maxLat;
      car.x = proj.roadPos.x + proj.right.x * clampedLat;
      car.z = proj.roadPos.z + proj.right.z * clampedLat;
      car.lateralOffset = clampedLat;

      const outVel = car.vx * proj.right.x + car.vz * proj.right.z;
      if (outVel * sign > 0) {
        car.vx -= proj.right.x * outVel * 1.48;
        car.vz -= proj.right.z * outVel * 1.48;
        car.speed *= 0.87;

        const trackHeading = Math.atan2(-proj.tangent.x, -proj.tangent.z);
        let hDiff = trackHeading - car.heading;
        while (hDiff > Math.PI) hDiff -= Math.PI * 2;
        while (hDiff < -Math.PI) hDiff += Math.PI * 2;
        car.heading += hDiff * 0.35;

        if (isPlayer && Math.abs(outVel) > 2.2) {
          const intensity = THREE.MathUtils.clamp(Math.abs(outVel) / 20, 0.25, 1);
          this.cameraShake = Math.max(this.cameraShake, 0.35 * intensity);
          this.audio.playCollisionThud(intensity, true);
        }
      }
    }

    car.y = proj.roadPos.y;

    if (this.phase === 'racing' && !car.finished) {
      if (car.t > 0.35 && car.t < 0.72) {
        car.passedHalfway = true;
      }

      // Track live splits & lap delta for the player
      if (isPlayer && car.crossedStartOnce) {
        const curLapMs = Math.max(0, this.raceElapsedMs - this.lapStartMs);
        this.currentSplits[car.sampleIndex] = curLapMs;

        if (this.hasReferenceLap) {
          const refMs = this.referenceSplits[car.sampleIndex];
          if (refMs > 0) {
            this.lapDeltaMs = curLapMs - refMs;
          }
        }
      }

      if (prevT > 0.82 && car.t < 0.18) {
        if (!car.crossedStartOnce) {
          car.crossedStartOnce = true;
          if (isPlayer) {
            this.lapStartMs = this.raceElapsedMs;
            this.currentSplits.fill(-1);
          }
        } else if (car.passedHalfway) {
          car.passedHalfway = false;
          if (isPlayer) {
            const lapDuration = this.raceElapsedMs - this.lapStartMs;
            this.lapStartMs = this.raceElapsedMs;

            if (
              !this.hasReferenceLap ||
              this.bestSessionLapMs === null ||
              lapDuration < this.bestSessionLapMs
            ) {
              this.bestSessionLapMs = lapDuration;
              // Fill any skipped split samples linearly before saving reference lap
              let lastValid = 0;
              for (let s = 0; s < TRACK_SAMPLE_COUNT; s++) {
                if (this.currentSplits[s] >= 0) {
                  lastValid = this.currentSplits[s];
                } else {
                  this.currentSplits[s] = lastValid;
                }
              }
              this.referenceSplits.set(this.currentSplits);
              this.hasReferenceLap = true;
            }
            this.currentSplits.fill(-1);
            this.lapDeltaMs = 0;

            if (
              lapDuration > 4000 &&
              (this.bestLapTimeMs === null || lapDuration < this.bestLapTimeMs)
            ) {
              this.bestLapTimeMs = lapDuration;
              try {
                localStorage.setItem(
                  STORAGE_BEST_LAP_KEY,
                  String(Math.round(lapDuration)),
                );
              } catch {
                // Ignore storage errors
              }
            }
          }

          if (car.lap >= this.selectedLaps) {
            car.finished = true;
            car.finishTimeMs = this.raceElapsedMs;
            if (isPlayer) {
              this.audio.playLapChime(true);
            }
          } else {
            car.lap += 1;
            if (isPlayer) {
              this.audio.playLapChime(false);
              this.pushHud();
            }
          }
        }
      }

      let effectiveT = car.t;
      if (!car.crossedStartOnce && car.t > 0.75) {
        effectiveT = car.t - 1;
      }
      car.progressScore = car.finished
        ? 1000 - (car.finishTimeMs ?? 0) * 0.00001
        : car.lap - 1 + effectiveT;
    }
  }

  private resolveCarCollisions(): void {
    const minDist = 2.65;
    const minDistSq = minDist * minDist;

    for (let i = 0; i < this.cars.length; i++) {
      const a = this.cars[i];
      for (let j = i + 1; j < this.cars.length; j++) {
        const b = this.cars[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const distSq = dx * dx + dz * dz;
        if (distSq < minDistSq && distSq > 0.0001) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const nz = dz / dist;
          const overlap = (minDist - dist) * 0.5;

          a.x -= nx * overlap;
          a.z -= nz * overlap;
          b.x += nx * overlap;
          b.z += nz * overlap;

          const rvx = b.vx - a.vx;
          const rvz = b.vz - a.vz;
          const velAlongNormal = rvx * nx + rvz * nz;

          if (velAlongNormal < 0) {
            const impulse = -(1 + 0.52) * velAlongNormal * 0.5;
            a.vx -= impulse * nx;
            a.vz -= impulse * nz;
            b.vx += impulse * nx;
            b.vz += impulse * nz;

            a.speed *= 0.94;
            b.speed *= 0.94;

            if (a.def.isPlayer || b.def.isPlayer) {
              const impact = THREE.MathUtils.clamp(
                Math.abs(velAlongNormal) / 18,
                0.25,
                0.95,
              );
              this.cameraShake = Math.max(this.cameraShake, 0.25 * impact);
              this.audio.playCollisionThud(impact, false);
            }
          }
        }
      }
    }
  }

  private updateRankings(): void {
    for (let i = 0; i < this.cars.length; i++) {
      this.rankOrder[i] = this.cars[i];
    }
    this.rankOrder.sort((a, b) => b.progressScore - a.progressScore);
    for (let i = 0; i < this.rankOrder.length; i++) {
      const car = this.rankOrder[i];
      car.rank = i + 1;
      car.visual.setRankBadge(car.rank);
    }
  }

  private finishRace(): void {
    if (this.phase === 'finished') return;
    this.phase = 'finished';

    const tuning = DIFFICULTY_TUNING[this.difficulty];
    for (let i = 1; i < this.cars.length; i++) {
      const car = this.cars[i];
      if (!car.finished) {
        const remainingLaps = Math.max(0.01, this.selectedLaps - car.progressScore);
        const avgSpeed = Math.max(44, 68 * car.def.basePace * tuning.aiSpeedScale);
        const estRemainingMs = ((remainingLaps * this.track.totalLength) / avgSpeed) * 1000;
        car.finishTimeMs = this.raceElapsedMs + estRemainingMs;
      }
    }

    // Persist completed race to Leaderboard
    const player = this.cars[0];
    const cleanName = this.racerName.trim() || 'Racer';
    const trackSpec = getTrackSpec(this.selectedTrackId);
    const carSpec = getCarSpec(this.selectedCarId);
    const recordedBestLap =
      this.bestSessionLapMs !== null && this.bestSessionLapMs > 1000
        ? this.bestSessionLapMs
        : this.raceElapsedMs / Math.max(1, this.selectedLaps);

    const updatedBoard = saveLeaderboardEntry({
      racerName: cleanName,
      bestLapMs: Math.round(recordedBestLap),
      totalTimeMs: Math.round(this.raceElapsedMs),
      trackId: this.selectedTrackId,
      trackName: trackSpec.name,
      laps: this.selectedLaps,
      difficulty: this.difficulty,
      carName: carSpec.name,
      rank: player.rank,
    });
    this.onLeaderboardSaved?.(updatedBoard);

    this.pushHud();
  }

  private syncCarVisualTransform(car: CarState, dt: number): void {
    const proj = this.track.projectPoint(car.x, car.z, car.sampleIndex, _projBuf);

    car.visual.root.position.set(car.x, proj.roadPos.y, car.z);

    _fwd.set(-Math.sin(car.heading), 0, -Math.cos(car.heading));
    _carUp.copy(proj.up).normalize();
    _carRight.crossVectors(_fwd, _carUp).normalize();
    _carFwdSlope.crossVectors(_carUp, _carRight).normalize();
    _carBack.copy(_carFwdSlope).negate();

    _rotMat.makeBasis(_carRight, _carUp, _carBack);
    car.visual.root.quaternion.setFromRotationMatrix(_rotMat);

    car.visual.bodyGroup.rotation.z = car.bodyRoll;
    car.visual.bodyGroup.rotation.x = car.bodyPitch;

    const visualSteer = car.steerAngle * 0.72;
    car.visual.frontLeftSteer.rotation.y = visualSteer;
    car.visual.frontRightSteer.rotation.y = visualSteer;

    car.wheelSpin -= (car.speed / 0.42) * dt;
    for (let w = 0; w < car.visual.wheels.length; w++) {
      car.visual.wheels[w].rotation.x = car.wheelSpin;
    }

    car.visual.setBraking(car.isBraking);
    car.visual.setBoosting(car.isBoosting, this.elapsed);
  }

  private updateCamera(dt: number): void {
    const player = this.cars[0];

    const isPortrait = this.camera.aspect < 1;

    if (this.phase === 'start') {
      // Interactive click-and-drag orbital turntable view in Garage
      if (!this.garageDragging) {
        this.garageTargetYaw += dt * 0.24;
      }
      this.garageOrbitYaw = THREE.MathUtils.damp(
        this.garageOrbitYaw,
        this.garageTargetYaw,
        10,
        dt,
      );
      this.garageOrbitPitch = THREE.MathUtils.damp(
        this.garageOrbitPitch,
        this.garageTargetPitch,
        10,
        dt,
      );

      const orbitRadius = isPortrait ? 10.2 : 8.4;
      const cosP = Math.cos(this.garageOrbitPitch);

      _camTargetPos.set(
        player.x + Math.sin(this.garageOrbitYaw) * cosP * orbitRadius,
        player.y + 0.65 + Math.sin(this.garageOrbitPitch) * orbitRadius,
        player.z + Math.cos(this.garageOrbitYaw) * cosP * orbitRadius,
      );

      const wideOffset = !isPortrait && this.camera.aspect > 1.15 ? -1.85 : 0;
      _camLookTarget.set(player.x + wideOffset, player.y + 0.85, player.z);

      if (!this.cameraInitialized) {
        this.camera.position.copy(_camTargetPos);
        _camCurrentLook.copy(_camLookTarget);
        this.cameraInitialized = true;
      } else {
        const lerpAlpha = 1 - Math.exp(-8.5 * dt);
        this.camera.position.lerp(_camTargetPos, lerpAlpha);
        _camCurrentLook.lerp(_camLookTarget, lerpAlpha);
      }

      const startFov = isPortrait ? 58 : 52;
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, startFov, 6, dt);
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(_camCurrentLook);
      return;
    }

    if (this.phase === 'finished') {
      const angle = this.elapsed * 0.38 + 0.55;
      _camTargetPos.set(
        player.x + Math.sin(angle) * 10.5,
        player.y + 4.0,
        player.z + Math.cos(angle) * 10.5,
      );
      _camLookTarget.set(player.x, player.y + 1.1, player.z);

      const lerpAlpha = 1 - Math.exp(-3.5 * dt);
      this.camera.position.lerp(_camTargetPos, lerpAlpha);
      _camCurrentLook.lerp(_camLookTarget, lerpAlpha);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 58, 5, dt);
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(_camCurrentLook);
      return;
    }

    _fwd.set(-Math.sin(player.heading), 0, -Math.cos(player.heading));
    _carRight.set(Math.cos(player.heading), 0, -Math.sin(player.heading));

    if (this.cameraMode === 'hood') {
      const proj = this.track.projectPoint(player.x, player.z, player.sampleIndex, _projBuf);
      _carUp.copy(proj.up).normalize();
      _carFwdSlope.crossVectors(_carUp, _carRight).normalize();

      _camTargetPos.set(
        player.x + _carFwdSlope.x * 0.45 + _carUp.x * 1.24,
        player.y + _carFwdSlope.y * 0.45 + _carUp.y * 1.24,
        player.z + _carFwdSlope.z * 0.45 + _carUp.z * 1.24,
      );
      _camLookTarget.set(
        player.x + _carFwdSlope.x * 26 + _carUp.x * 0.9,
        player.y + _carFwdSlope.y * 26 + _carUp.y * 0.9,
        player.z + _carFwdSlope.z * 26 + _carUp.z * 0.9,
      );
    } else {
      const isFar = this.cameraMode === 'far_chase';
      const chaseDist = isFar
        ? player.isBoosting
          ? 11.4
          : 12.6
        : player.isBoosting
          ? 8.1
          : 8.9;
      const chaseHeight = isFar ? 4.8 : 3.45;
      const lookAhead = isFar ? 12.0 : 10.0;
      const lateralLag = -player.steerAngle * (isFar ? 1.45 : 1.15);

      _camTargetPos.set(
        player.x - _fwd.x * chaseDist + _carRight.x * lateralLag,
        player.y + chaseHeight,
        player.z - _fwd.z * chaseDist + _carRight.z * lateralLag,
      );
      _camLookTarget.set(
        player.x + _fwd.x * lookAhead,
        player.y + (isFar ? 1.7 : 1.5),
        player.z + _fwd.z * lookAhead,
      );
    }

    const posLambda =
      this.cameraMode === 'hood' ? 38 : this.phase === 'countdown' ? 4.8 : 11.2;
    const lookLambda =
      this.cameraMode === 'hood' ? 38 : this.phase === 'countdown' ? 5.8 : 14.5;

    this.camera.position.x = THREE.MathUtils.damp(
      this.camera.position.x,
      _camTargetPos.x,
      posLambda,
      dt,
    );
    this.camera.position.y = THREE.MathUtils.damp(
      this.camera.position.y,
      _camTargetPos.y,
      posLambda * 0.85,
      dt,
    );
    this.camera.position.z = THREE.MathUtils.damp(
      this.camera.position.z,
      _camTargetPos.z,
      posLambda,
      dt,
    );

    _camCurrentLook.x = THREE.MathUtils.damp(
      _camCurrentLook.x,
      _camLookTarget.x,
      lookLambda,
      dt,
    );
    _camCurrentLook.y = THREE.MathUtils.damp(
      _camCurrentLook.y,
      _camLookTarget.y,
      lookLambda,
      dt,
    );
    _camCurrentLook.z = THREE.MathUtils.damp(
      _camCurrentLook.z,
      _camLookTarget.z,
      lookLambda,
      dt,
    );

    const speedShake =
      this.phase === 'racing' && (player.isBoosting || player.speed > 70)
        ? player.isBoosting
          ? this.cameraMode === 'hood'
            ? 0.032
            : 0.065
          : 0.022
        : 0;
    const totalShake = this.cameraShake + speedShake;

    if (totalShake > 0.004) {
      this.camera.position.x += (Math.random() - 0.5) * totalShake;
      this.camera.position.y += (Math.random() - 0.5) * totalShake * 0.7;
      this.cameraShake *= Math.exp(-12 * dt);
    } else {
      this.cameraShake = 0;
    }

    const speedRatio = THREE.MathUtils.clamp(
      Math.abs(player.speed) / BASE_TOP_SPEED,
      0,
      1.25,
    );
    const baseFov = (this.cameraMode === 'hood' ? 72 : 65) + (isPortrait ? 6 : 0);
    const targetFov = Math.min(
      96,
      baseFov + speedRatio * 10 + (player.isBoosting ? 12.5 : 0),
    );
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 8, dt);
      this.camera.updateProjectionMatrix();
    }

    this.camera.lookAt(_camCurrentLook);
  }

  private pushHud(): void {
    this.lastHudPush = performance.now();
    const player = this.cars[0];

    for (let i = 0; i < this.rankOrder.length; i++) {
      const c = this.rankOrder[i];
      const snap = this.racerSnapshots[i];
      snap.id = c.def.id;
      snap.name = c.def.name;
      snap.cssColor = c.def.cssColor;
      snap.isPlayer = c.def.isPlayer;
      snap.rank = c.rank;
      snap.lap = c.lap;
      snap.totalLaps = this.selectedLaps;
      snap.speedKmh = Math.round(Math.abs(c.speed) * SPEED_TO_KMH);
      snap.finished = c.finished;
      snap.finishTimeMs = c.finishTimeMs;
      snap.x = c.x;
      snap.z = c.z;
    }

    const countdownValue =
      this.phase === 'countdown' ? Math.max(0, Math.ceil(this.countdownTimer)) : 0;

    this.onHudUpdate({
      phase: this.phase,
      racerName: this.racerName,
      difficulty: this.difficulty,
      selectedCarId: this.selectedCarId,
      selectedPaintHex: this.selectedPaintHex,
      selectedLocationId: this.selectedLocationId,
      selectedTrackId: this.selectedTrackId,
      selectedLaps: this.selectedLaps,
      cameraMode: this.cameraMode,
      defaultCameraMode: this.defaultCameraMode,
      graphicsQuality: this.graphicsQuality,
      masterVolume: this.audio.getMasterVolume(),
      sfxVolume: this.audio.getSfxVolume(),
      countdownValue,
      playerRank: player.rank,
      playerLap: player.lap,
      totalLaps: this.selectedLaps,
      currentLapTimeMs: Math.max(0, this.raceElapsedMs - this.lapStartMs),
      totalRaceTimeMs: this.raceElapsedMs,
      bestLapTimeMs: this.bestLapTimeMs,
      lapDeltaMs: this.lapDeltaMs,
      driftBoostActive: this.driftBoostTimer > 0 && this.phase === 'racing',
      speedKmh: Math.round(Math.abs(player.speed) * SPEED_TO_KMH),
      rpm: this.playerRpm,
      gear: this.playerGearLabel,
      boostAmount: player.boostAmount,
      isBoosting: player.isBoosting,
      racers: [...this.racerSnapshots],
      muted: this.audio.isMuted(),
      contextLost: this.contextLost,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    this.unbindEvents();

    this.cars.forEach((c) => c.visual.dispose());
    this.track.dispose();
    this.env.dispose();
    this.particles.dispose();
    this.textures.dispose();
    this.audio.dispose();
    this.bloomPass.dispose();
    this.outputPass.dispose();
    this.composer.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
