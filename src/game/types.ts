export type Difficulty = 'easy' | 'medium' | 'hard';

export type GamePhase = 'start' | 'countdown' | 'racing' | 'finished';

export type CarModelId = 'apex_v8' | 'veloce_rs' | 'drift_spec';

export type LocationId = 'uva_sunset' | 'colombo_night' | 'coastal_twilight';

export type TrackId = 'hanthana' | 'ella' | 'uwu_gp';

export type CameraMode = 'chase' | 'far_chase' | 'hood';

export type GraphicsQuality = 'high' | 'performance';

export type LapOption = 1 | 3 | 5;

export type MainMenuView =
  | 'main'
  | 'new_game'
  | 'options'
  | 'leaderboard'
  | 'settings'
  | 'credits';

export interface GameSettings {
  masterVolume: number; // 0..1
  sfxVolume: number; // 0..1
  muted: boolean;
  graphicsQuality: GraphicsQuality;
  defaultCameraMode: CameraMode;
}

export interface LeaderboardEntry {
  id: string;
  racerName: string;
  bestLapMs: number;
  totalTimeMs: number;
  trackId: TrackId;
  trackName: string;
  laps: number;
  difficulty: Difficulty;
  carName: string;
  rank: number;
  createdAt: number;
}

export interface PaintSwatch {
  id: string;
  name: string;
  hex: number;
  cssColor: string;
}

export interface CarModelSpec {
  id: CarModelId;
  name: string;
  tagline: string;
  bodyColor: number;
  accentColor: number;
  cssColor: string;
  statSpeed: number;
  statAccel: number;
  statHandling: number;
  topSpeedMult: number;
  accelMult: number;
  gripMult: number;
  nitroRechargeMult: number;
}

export interface LocationSpec {
  id: LocationId;
  name: string;
  subtitle: string;
  badgeColor: string;
  skyHorizon: string;
  skyMid: string;
  skyZenith: string;
  fogColor: number;
  fogDensity: number;
  sunColor: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  rimColor: number;
  rimIntensity: number;
  terrainColor: number;
  barrierGlow: number;
}

export interface TrackLayoutSpec {
  id: TrackId;
  name: string;
  difficultyLabel: string;
  subtitle: string;
  roadWidth: number;
  controlPoints: Array<[number, number, number]>;
}

export interface CarDefinition {
  id: string;
  name: string;
  modelId: CarModelId;
  bodyColor: number;
  accentColor: number;
  underglowColor: number;
  cssColor: string;
  isPlayer: boolean;
  gridRow: number;
  gridCol: number;
  basePace: number;
  cornerSkill: number;
  overtakeSkill: number;
  topSpeedMult: number;
  accelMult: number;
  gripMult: number;
  nitroRechargeMult: number;
}

export interface RacerSnapshot {
  id: string;
  name: string;
  cssColor: string;
  isPlayer: boolean;
  rank: number;
  lap: number;
  totalLaps: number;
  speedKmh: number;
  finished: boolean;
  finishTimeMs: number | null;
  x: number;
  z: number;
}

export interface TrackPoint2D {
  x: number;
  z: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  racerName: string;
  difficulty: Difficulty;
  selectedCarId: CarModelId;
  selectedPaintHex: number;
  selectedLocationId: LocationId;
  selectedTrackId: TrackId;
  selectedLaps: LapOption;
  cameraMode: CameraMode;
  defaultCameraMode: CameraMode;
  graphicsQuality: GraphicsQuality;
  masterVolume: number;
  sfxVolume: number;
  countdownValue: number;
  playerRank: number;
  playerLap: number;
  totalLaps: number;
  currentLapTimeMs: number;
  totalRaceTimeMs: number;
  bestLapTimeMs: number | null;
  lapDeltaMs: number | null;
  driftBoostActive: boolean;
  speedKmh: number;
  rpm: number;
  gear: string;
  boostAmount: number;
  isBoosting: boolean;
  racers: RacerSnapshot[];
  muted: boolean;
  contextLost: boolean;
}

export interface InputState {
  accelerate: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  boost: boolean;
}
