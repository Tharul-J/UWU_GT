import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Camera,
  ChevronLeft,
  ChevronRight,
  Download,
  Flame,
  Gamepad2,
  MapPin,
  MoveHorizontal,
  Play,
  RotateCcw,
  Route,
  Share,
  SlidersHorizontal,
  Trash2,
  Trophy,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import {
  getCarSpec,
  getLocationSpec,
  getTrackSpec,
  LOCATIONS,
  PAINT_SWATCHES,
  PLAYER_CARS,
  TRACK_LAYOUTS,
} from '../game/catalog';
import {
  CameraMode,
  CarModelId,
  Difficulty,
  GraphicsQuality,
  HudSnapshot,
  InputState,
  LapOption,
  LeaderboardEntry,
  LocationId,
  MainMenuView,
  TrackId,
  TrackPoint2D,
} from '../game/types';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { MiniMap } from './MiniMap';
import { TachometerGauge } from './TachometerGauge';

interface GameHudProps {
  hud: HudSnapshot;
  trackPoints: TrackPoint2D[];
  menuView: MainMenuView;
  leaderboard: LeaderboardEntry[];
  onChangeMenuView: (view: MainMenuView) => void;
  onStartRace: () => void;
  onReturnToGrid: () => void;
  onSetRacerName: (name: string) => void;
  onSelectDifficulty: (diff: Difficulty) => void;
  onSelectLaps: (laps: LapOption) => void;
  onSelectCar: (carId: CarModelId) => void;
  onSelectPaint: (hex: number) => void;
  onSelectLocation: (locId: LocationId) => void;
  onSelectTrack: (trackId: TrackId) => void;
  onCycleCamera: () => void;
  onSetDefaultCamera: (mode: CameraMode) => void;
  onSetGraphicsQuality: (quality: GraphicsQuality) => void;
  onSetMasterVolume: (vol: number) => void;
  onSetSfxVolume: (vol: number) => void;
  onToggleMute: () => void;
  onClearLeaderboard: () => void;
  onTouchControl: (key: keyof InputState, active: boolean) => void;
}

function formatTimeMs(ms: number): string {
  const clamped = Math.max(0, ms);
  const minutes = Math.floor(clamped / 60000);
  const seconds = Math.floor((clamped % 60000) / 1000);
  const hundredths = Math.floor((clamped % 1000) / 10);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

function formatDeltaMs(ms: number): string {
  const sign = ms <= 0 ? '-' : '+';
  const secs = Math.abs(ms) / 1000;
  return `${sign}${secs.toFixed(2)}s`;
}

function ordinalSuffix(rank: number): string {
  if (rank === 1) return 'st';
  if (rank === 2) return 'nd';
  if (rank === 3) return 'rd';
  return 'th';
}

function rankAccentText(rank: number): string {
  if (rank === 1) return 'text-emerald-400';
  if (rank === 2) return 'text-amber-300';
  if (rank === 3) return 'text-rose-400';
  return 'text-slate-100';
}

function cameraLabel(mode: CameraMode): string {
  if (mode === 'far_chase') return 'Far Chase';
  if (mode === 'hood') return 'Hood Cam';
  return 'Chase Cam';
}

const DIFFICULTIES: Array<{ id: Difficulty; label: string }> = [
  { id: 'easy', label: 'Easy' },
  { id: 'medium', label: 'Medium' },
  { id: 'hard', label: 'Hard' },
];

const LAP_OPTIONS: LapOption[] = [1, 3, 5];

const MAIN_MENU_ITEMS: Array<{ id: MainMenuView; label: string }> = [
  { id: 'new_game', label: 'New Game' },
  { id: 'options', label: 'Options' },
  { id: 'leaderboard', label: 'Leaderboard' },
  { id: 'settings', label: 'Settings' },
  { id: 'credits', label: 'Credits' },
];

const EMPTY_PADS: Record<keyof InputState, boolean> = {
  accelerate: false,
  brake: false,
  left: false,
  right: false,
  boost: false,
};

export function GameHud({
  hud,
  trackPoints,
  menuView,
  leaderboard,
  onChangeMenuView,
  onStartRace,
  onReturnToGrid,
  onSetRacerName,
  onSelectDifficulty,
  onSelectLaps,
  onSelectCar,
  onSelectPaint,
  onSelectLocation,
  onSelectTrack,
  onCycleCamera,
  onSetDefaultCamera,
  onSetGraphicsQuality,
  onSetMasterVolume,
  onSetSfxVolume,
  onToggleMute,
  onClearLeaderboard,
  onTouchControl,
}: GameHudProps) {
  const [isAutoTouchEnv, setIsAutoTouchEnv] = useState(false);
  const [touchOverride, setTouchOverride] = useState<boolean | null>(null);
  const [autoAccelerate, setAutoAccelerate] = useState(false);
  const [pressedPads, setPressedPads] = useState<Record<keyof InputState, boolean>>(EMPTY_PADS);
  const [boardFilter, setBoardFilter] = useState<'all' | TrackId>('all');
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const { isInstallable, isInstalled, isIOS, isOnline, install } = usePWAInstall();

  const pointerSetsRef = useRef<Record<keyof InputState, Set<number>>>({
    accelerate: new Set(),
    brake: new Set(),
    left: new Set(),
    right: new Set(),
    boost: new Set(),
  });

  useEffect(() => {
    const checkTouchEnv = () => {
      const hasTouch =
        'ontouchstart' in window ||
        navigator.maxTouchPoints > 0 ||
        window.matchMedia('(pointer: coarse)').matches;
      const isNarrow = window.innerWidth <= 768;
      setIsAutoTouchEnv(hasTouch || isNarrow);
    };
    checkTouchEnv();
    window.addEventListener('resize', checkTouchEnv);
    window.addEventListener('orientationchange', checkTouchEnv);
    return () => {
      window.removeEventListener('resize', checkTouchEnv);
      window.removeEventListener('orientationchange', checkTouchEnv);
    };
  }, []);

  const speedRays = useMemo(() => {
    const rays: Array<{ x1: number; y1: number; x2: number; y2: number; w: number }> = [];
    const count = 36;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (i % 2) * 0.03;
      const inner = 37 + (i % 3) * 4;
      const outer = 68;
      rays.push({
        x1: 50 + Math.cos(angle) * inner,
        y1: 50 + Math.sin(angle) * inner,
        x2: 50 + Math.cos(angle) * outer,
        y2: 50 + Math.sin(angle) * outer,
        w: i % 3 === 0 ? 0.24 : 0.14,
      });
    }
    return rays;
  }, []);

  const filteredLeaderboard = useMemo(() => {
    if (boardFilter === 'all') return leaderboard;
    return leaderboard.filter((entry) => entry.trackId === boardFilter);
  }, [leaderboard, boardFilter]);

  const touchControlsEnabled = touchOverride ?? isAutoTouchEnv;
  const showTouchControls =
    touchControlsEnabled &&
    (hud.phase === 'racing' || hud.phase === 'countdown');

  // Clear active touch inputs whenever leaving race/countdown or disabling touch controls
  useEffect(() => {
    if (!showTouchControls) {
      (Object.keys(pointerSetsRef.current) as Array<keyof InputState>).forEach((k) => {
        pointerSetsRef.current[k].clear();
        onTouchControl(k, false);
      });
      setPressedPads(EMPTY_PADS);
    }
    if (hud.phase === 'start' || hud.phase === 'finished') {
      setAutoAccelerate(false);
    }
  }, [showTouchControls, hud.phase, onTouchControl]);

  // Sync Auto-Accelerate alongside manual GAS / BRAKE without clobbering keyboard when disabled
  useEffect(() => {
    if (!showTouchControls) return;
    const effectiveGas =
      pressedPads.accelerate ||
      (autoAccelerate && hud.phase === 'racing' && !pressedPads.brake);
    onTouchControl('accelerate', effectiveGas);
  }, [
    showTouchControls,
    autoAccelerate,
    hud.phase,
    pressedPads.accelerate,
    pressedPads.brake,
    onTouchControl,
  ]);

  const updatePadPointer = useCallback(
    (key: keyof InputState, pointerId: number, pressed: boolean) => {
      const set = pointerSetsRef.current[key];
      if (pressed) {
        set.add(pointerId);
      } else {
        set.delete(pointerId);
      }
      const nextActive = set.size > 0;
      setPressedPads((prev) =>
        prev[key] === nextActive ? prev : { ...prev, [key]: nextActive },
      );
      if (key !== 'accelerate') {
        onTouchControl(key, nextActive);
      }
    },
    [onTouchControl],
  );

  const bindPad = (key: keyof InputState) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      try {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failures on synthetic pointers
      }
      updatePadPointer(key, e.pointerId, true);
    },
    onPointerUp: (e: React.PointerEvent) => {
      e.preventDefault();
      updatePadPointer(key, e.pointerId, false);
    },
    onPointerCancel: (e: React.PointerEvent) => {
      updatePadPointer(key, e.pointerId, false);
    },
    onLostPointerCapture: (e: React.PointerEvent) => {
      updatePadPointer(key, e.pointerId, false);
    },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  if (hud.contextLost) {
    return (
      <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#0b0e16]/90 p-6">
        <div className="hud-panel-strong max-w-md rounded-2xl p-6 text-center">
          <h2 className="font-[family-name:var(--font-display)] text-2xl font-bold text-white">
            Graphics Context Paused
          </h2>
          <p className="mt-2 text-sm text-slate-300">
            Waiting for the browser WebGL context to restore automatically.
          </p>
        </div>
      </div>
    );
  }

  const activeCar = getCarSpec(hud.selectedCarId);
  const activeSwatch =
    PAINT_SWATCHES.find((s) => s.hex === hud.selectedPaintHex) ?? PAINT_SWATCHES[0];
  const activeLoc = getLocationSpec(hud.selectedLocationId);
  const activeTrack = getTrackSpec(hud.selectedTrackId);

  const nitroStat = Math.round(
    Math.min(99, 72 * activeCar.nitroRechargeMult + (activeCar.id === 'drift_spec' ? 10 : 0)),
  );

  const speedLineOpacity =
    hud.phase === 'racing' && hud.speedKmh > 240
      ? Math.min(0.46, ((hud.speedKmh - 240) / 95) * 0.46)
      : 0;

  const boostPercent = Math.round(Math.max(0, Math.min(100, hud.boostAmount)));

  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between hud-safe-inset">
      {/* Radial White Speed-Lines above 240 KM/H */}
      {speedLineOpacity > 0.01 && (
        <svg
          className="pointer-events-none fixed inset-0 h-full w-full"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          style={{ opacity: speedLineOpacity }}
          aria-hidden="true"
        >
          <defs>
            <radialGradient id="speedMaskGrad" cx="50%" cy="50%" r="55%">
              <stop offset="56%" stopColor="white" stopOpacity="0" />
              <stop offset="86%" stopColor="white" stopOpacity="0.65" />
              <stop offset="100%" stopColor="white" stopOpacity="1" />
            </radialGradient>
            <mask id="speedEdgeMask">
              <rect x="0" y="0" width="100" height="100" fill="url(#speedMaskGrad)" />
            </mask>
          </defs>
          <g mask="url(#speedEdgeMask)">
            {speedRays.map((ray, idx) => (
              <line
                key={idx}
                x1={ray.x1}
                y1={ray.y1}
                x2={ray.x2}
                y2={ray.y2}
                stroke="#ffffff"
                strokeWidth={ray.w}
                strokeLinecap="round"
              />
            ))}
          </g>
        </svg>
      )}

      {/* START MENU & SUB-SCREENS OVER LIVE 3D BACKGROUND */}
      {hud.phase === 'start' && (
        <div className="flex h-full min-h-0 flex-col justify-between">
          {/* Top-Left Brand Header + Top-Right Audio Toggle */}
          <div className="flex items-start justify-between gap-3 shrink-0">
            <div className="pointer-events-none min-w-0">
              <div className="flex items-center gap-2.5 sm:gap-3">
                <span className="h-6 sm:h-7 w-1.5 rounded-sm bg-gradient-to-b from-amber-400 to-orange-600 shrink-0" />
                <h1 className="font-[family-name:var(--font-display)] text-2xl sm:text-5xl font-bold italic tracking-tight text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.75)]">
                  UWU GT
                </h1>
              </div>
              <div className="mt-1 pl-4 text-[11px] sm:text-sm text-slate-200/90 drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)] truncate">
                <span>{activeTrack.name}</span>
                <span className="mx-1.5 sm:mx-2 text-amber-400">·</span>
                <span>{activeLoc.name}</span>
                <span className="mx-1.5 sm:mx-2 text-amber-400">·</span>
                <span>{activeCar.name}</span>
              </div>
            </div>

            <div className="pointer-events-auto flex items-center gap-2 shrink-0">
              {!isInstalled && (isInstallable || isIOS) && (
                <button
                  type="button"
                  onClick={() => {
                    if (isInstallable) {
                      void install();
                    } else {
                      setShowIOSGuide(true);
                    }
                  }}
                  aria-label="Install UWU GT App"
                  className="hud-panel flex h-10 items-center gap-1.5 rounded-xl border-amber-400/55 px-3 text-xs font-semibold text-amber-300 transition-colors hover:border-amber-300 hover:bg-amber-500/15 hover:text-amber-200 cursor-pointer whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Install App</span>
                </button>
              )}
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
                className="hud-panel flex h-10 w-10 sm:h-10 sm:w-10 items-center justify-center rounded-xl text-slate-100 transition-colors hover:border-white/35 cursor-pointer"
              >
                {hud.muted ? (
                  <VolumeX className="h-4 w-4 text-rose-400" />
                ) : (
                  <Volume2 className="h-4 w-4 text-emerald-400" />
                )}
              </button>
            </div>
          </div>

          {/* 1. CLASSIC VERTICAL MAIN MENU */}
          {menuView === 'main' && (
            <div className="my-auto flex items-end justify-between gap-6 min-h-0">
              <nav
                aria-label="Main Menu"
                className="pointer-events-auto flex w-full max-w-full sm:max-w-[290px] max-h-[calc(100dvh-6.5rem)] overflow-y-auto flex-col gap-2 sm:gap-2.5 py-1"
              >
                {MAIN_MENU_ITEMS.map((item, idx) => {
                  const isPrimary = idx === 0;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onChangeMenuView(item.id)}
                      className={`group flex min-h-[48px] h-12 sm:h-13 shrink-0 items-center justify-between rounded-xl px-5 text-left transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400 ${
                        isPrimary
                          ? 'bg-gradient-to-r from-orange-500 via-amber-500 to-orange-500 text-slate-950 shadow-[0_12px_30px_rgba(245,158,11,0.32)] hover:translate-x-1.5 hover:brightness-110'
                          : 'hud-panel text-slate-100 hover:translate-x-1.5 hover:border-amber-400/60 hover:text-white'
                      }`}
                    >
                      <span className="font-[family-name:var(--font-display)] text-lg font-bold tracking-wide uppercase whitespace-nowrap">
                        {item.label}
                      </span>
                      {isPrimary ? (
                        <Play className="h-4 w-4 fill-slate-950 text-slate-950 transition-transform group-hover:translate-x-0.5" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-amber-400" />
                      )}
                    </button>
                  );
                })}
              </nav>

              <div className="hidden lg:flex items-center gap-2 rounded-xl hud-panel px-3.5 py-2 text-xs text-slate-200">
                <MoveHorizontal className="h-3.5 w-3.5 text-amber-400" />
                <span>Drag 3D viewport to inspect car</span>
              </div>
            </div>
          )}

          {/* 2. NEW GAME SETUP DRAWER */}
          {menuView === 'new_game' && (
            <div className="my-auto flex items-center justify-between gap-6 min-h-0">
              <div className="pointer-events-auto hud-panel-strong w-full max-w-[530px] max-h-[calc(100dvh-6.5rem)] overflow-y-auto rounded-2xl p-3.5 sm:p-5">
                {/* Drawer Header */}
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <button
                    type="button"
                    onClick={() => onChangeMenuView('main')}
                    className="flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-300 transition-colors hover:bg-white/10 hover:text-white cursor-pointer whitespace-nowrap"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    <span>Back</span>
                  </button>
                  <h2 className="font-[family-name:var(--font-display)] text-base sm:text-lg font-bold tracking-wide text-white uppercase">
                    New Race Setup
                  </h2>
                  <div className="w-14" aria-hidden="true" />
                </div>

                {/* Racer Name + Laps Row */}
                <div className="mt-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="racer-name-input"
                      className="mb-1.5 block text-xs font-semibold text-slate-300"
                    >
                      Racer Name
                    </label>
                    <input
                      id="racer-name-input"
                      type="text"
                      maxLength={18}
                      value={hud.racerName}
                      onChange={(e) => onSetRacerName(e.target.value)}
                      placeholder="Racer"
                      className="h-11 w-full rounded-xl border border-white/15 bg-black/45 px-3 text-sm font-medium text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <span className="mb-1.5 block text-xs font-semibold text-slate-300">
                      Number of Laps
                    </span>
                    <div className="grid grid-cols-3 gap-1 rounded-xl bg-black/45 p-1 border border-white/10 h-11">
                      {LAP_OPTIONS.map((laps) => {
                        const active = hud.selectedLaps === laps;
                        return (
                          <button
                            key={laps}
                            type="button"
                            onClick={() => onSelectLaps(laps)}
                            className={`rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                              active
                                ? 'bg-amber-500 text-slate-950'
                                : 'text-slate-300 hover:bg-white/5 hover:text-white'
                            }`}
                          >
                            {laps} {laps === 1 ? 'Lap' : 'Laps'}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Car Selection + Speed/Handling/Nitro Bars + Paint Swatches */}
                <div className="mt-4 border-t border-white/10 pt-3.5">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-300">
                      Car Selection
                    </span>
                    <span className="text-xs font-medium text-amber-400 truncate">
                      {activeCar.tagline}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {PLAYER_CARS.map((car) => {
                      const selected = car.id === hud.selectedCarId;
                      return (
                        <button
                          key={car.id}
                          type="button"
                          onClick={() => onSelectCar(car.id)}
                          className={`flex min-h-[52px] flex-col items-start justify-center rounded-xl border px-2.5 sm:px-3 py-2 text-left transition-colors cursor-pointer ${
                            selected
                              ? 'border-amber-400/80 bg-white/10 text-white'
                              : 'border-white/10 bg-black/35 text-slate-300 hover:bg-white/5 hover:text-white'
                          }`}
                        >
                          <span
                            className="mb-1.5 h-2 w-7 rounded-sm"
                            style={{ backgroundColor: car.cssColor }}
                          />
                          <span className="font-[family-name:var(--font-display)] text-xs sm:text-sm font-bold leading-tight truncate w-full">
                            {car.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Speed / Handling / Nitro Bars + Paint Swatches */}
                  <div className="mt-2.5 grid grid-cols-3 gap-2.5 sm:gap-3 px-1">
                    {[
                      { label: 'Speed', val: activeCar.statSpeed },
                      { label: 'Handling', val: activeCar.statHandling },
                      { label: 'Nitro', val: nitroStat },
                    ].map((stat) => (
                      <div key={stat.label}>
                        <div className="mb-1 flex items-center justify-between text-[11px] text-slate-300">
                          <span>{stat.label}</span>
                          <span className="font-[family-name:var(--font-mono)] tabular-nums text-white">
                            {stat.val}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                          <div
                            className="h-full bg-gradient-to-r from-orange-500 to-amber-400 transition-[width] duration-200"
                            style={{ width: `${stat.val}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-1">
                    <div className="text-xs text-slate-300">
                      <span className="text-slate-400">Paint: </span>
                      <span className="font-medium text-white">{activeSwatch.name}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {PAINT_SWATCHES.map((swatch) => {
                        const active = hud.selectedPaintHex === swatch.hex;
                        return (
                          <button
                            key={swatch.id}
                            type="button"
                            onClick={() => onSelectPaint(swatch.hex)}
                            aria-label={`Paint ${swatch.name}`}
                            title={swatch.name}
                            className={`h-7 w-7 rounded-full border transition-transform cursor-pointer ${
                              active
                                ? 'scale-110 border-white ring-2 ring-amber-400/80'
                                : 'border-white/25 hover:scale-105'
                            }`}
                            style={{
                              background: `linear-gradient(135deg, ${swatch.cssColor} 0%, #ffffff55 45%, ${swatch.cssColor} 100%)`,
                            }}
                          />
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* AI Difficulty */}
                <div className="mt-4 border-t border-white/10 pt-3.5">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-300">
                      AI Difficulty
                    </span>
                    {hud.bestLapTimeMs !== null && (
                      <span className="font-[family-name:var(--font-mono)] text-[11px] text-emerald-400 tabular-nums whitespace-nowrap">
                        Best · {formatTimeMs(hud.bestLapTimeMs)}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-1 rounded-xl bg-black/45 p-1 border border-white/10">
                    {DIFFICULTIES.map((diff) => {
                      const active = hud.difficulty === diff.id;
                      return (
                        <button
                          key={diff.id}
                          type="button"
                          onClick={() => onSelectDifficulty(diff.id)}
                          className={`min-h-[40px] h-10 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                            active
                              ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-slate-950'
                              : 'text-slate-300 hover:bg-white/5 hover:text-white'
                          }`}
                        >
                          {diff.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Track Layout & Location */}
                <div className="mt-4 border-t border-white/10 pt-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                      <Route className="h-3.5 w-3.5 text-amber-400" />
                      <span>Track Layout</span>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      {TRACK_LAYOUTS.map((trk) => {
                        const selected = trk.id === hud.selectedTrackId;
                        return (
                          <button
                            key={trk.id}
                            type="button"
                            onClick={() => onSelectTrack(trk.id)}
                            className={`flex min-h-[44px] items-center justify-between rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                              selected
                                ? 'border-amber-400/75 bg-white/10 text-white'
                                : 'border-white/10 bg-black/30 text-slate-300 hover:bg-white/5 hover:text-white'
                            }`}
                          >
                            <span className="text-xs font-semibold truncate pr-2">
                              {trk.name}
                            </span>
                            <span className="font-[family-name:var(--font-mono)] text-[10px] font-semibold text-amber-400 shrink-0">
                              {trk.difficultyLabel}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                      <MapPin className="h-3.5 w-3.5 text-amber-400" />
                      <span>Location & Atmosphere</span>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      {LOCATIONS.map((loc) => {
                        const selected = loc.id === hud.selectedLocationId;
                        return (
                          <button
                            key={loc.id}
                            type="button"
                            onClick={() => onSelectLocation(loc.id)}
                            className={`flex min-h-[44px] items-center gap-2 rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                              selected
                                ? 'border-amber-400/75 bg-white/10 text-white'
                                : 'border-white/10 bg-black/30 text-slate-300 hover:bg-white/5 hover:text-white'
                            }`}
                          >
                            <span
                              className="h-2.5 w-2.5 rounded-sm shrink-0"
                              style={{ backgroundColor: loc.badgeColor }}
                            />
                            <span className="text-xs font-semibold truncate">
                              {loc.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Launch Race Primary Action */}
                <button
                  type="button"
                  onClick={onStartRace}
                  className="mt-4 flex min-h-[48px] h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 via-amber-500 to-orange-500 font-[family-name:var(--font-display)] text-lg font-bold tracking-wide text-slate-950 shadow-lg transition-transform active:scale-[0.99] hover:brightness-110 cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-slate-950" />
                  <span>LAUNCH RACE</span>
                </button>
              </div>

              <div className="hidden lg:flex flex-col items-end self-end gap-2">
                <div className="hud-panel rounded-xl px-3.5 py-1.5 flex items-center gap-2 text-xs text-slate-200">
                  <MoveHorizontal className="h-3.5 w-3.5 text-amber-400" />
                  <span>Drag 3D view to inspect</span>
                </div>
                <MiniMap trackPoints={trackPoints} racers={hud.racers} />
              </div>
            </div>
          )}

          {/* 3. LEADERBOARD PANEL */}
          {menuView === 'leaderboard' && (
            <div className="my-auto flex items-center justify-start min-h-0">
              <div className="pointer-events-auto hud-panel-strong w-full max-w-[780px] max-h-[calc(100dvh-6.5rem)] flex flex-col rounded-2xl p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                  <div className="flex items-center gap-2 sm:gap-3">
                    <button
                      type="button"
                      onClick={() => onChangeMenuView('main')}
                      className="flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-300 transition-colors hover:bg-white/10 hover:text-white cursor-pointer whitespace-nowrap"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>Back</span>
                    </button>
                    <h2 className="font-[family-name:var(--font-display)] text-lg sm:text-xl font-bold tracking-wide text-white uppercase">
                      Leaderboard
                    </h2>
                  </div>

                  <button
                    type="button"
                    onClick={onClearLeaderboard}
                    className="flex min-h-[40px] items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 transition-colors hover:bg-rose-500/20 hover:text-rose-200 cursor-pointer whitespace-nowrap"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Clear Records</span>
                  </button>
                </div>

                {/* Track Filter Tabs */}
                <div className="mt-3 flex flex-wrap items-center gap-1.5 shrink-0">
                  {[
                    { id: 'all' as const, label: 'All Tracks' },
                    ...TRACK_LAYOUTS.map((t) => ({ id: t.id, label: t.name })),
                  ].map((tab) => {
                    const active = boardFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setBoardFilter(tab.id)}
                        className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          active
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {/* Leaderboard Table */}
                <div className="mt-3.5 overflow-auto rounded-xl border border-white/10 bg-black/35">
                  {filteredLeaderboard.length === 0 ? (
                    <div className="px-6 py-12 text-center text-sm text-slate-400">
                      No lap records saved yet. Complete a race in New Game to post your time.
                    </div>
                  ) : (
                    <table className="w-full min-w-[540px] text-left text-xs sm:text-sm">
                      <thead className="border-b border-white/10 bg-white/[0.03] text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                        <tr>
                          <th className="px-3 py-2.5">Rank</th>
                          <th className="px-3 py-2.5">Racer</th>
                          <th className="px-3 py-2.5">Best Lap</th>
                          <th className="px-3 py-2.5">Total Time</th>
                          <th className="px-3 py-2.5">Track</th>
                          <th className="px-3 py-2.5">Difficulty</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/10">
                        {filteredLeaderboard.map((entry, idx) => (
                          <tr key={entry.id} className="hover:bg-white/[0.04]">
                            <td
                              className={`px-3 py-2.5 font-[family-name:var(--font-display)] text-base font-bold tabular-nums ${rankAccentText(idx + 1)}`}
                            >
                              {idx + 1}
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="font-semibold text-white">{entry.racerName}</div>
                              <div className="text-[11px] text-slate-400">{entry.carName}</div>
                            </td>
                            <td className="px-3 py-2.5 font-[family-name:var(--font-mono)] font-semibold text-emerald-400 tabular-nums whitespace-nowrap">
                              {formatTimeMs(entry.bestLapMs)}
                            </td>
                            <td className="px-3 py-2.5 font-[family-name:var(--font-mono)] text-slate-200 tabular-nums whitespace-nowrap">
                              {formatTimeMs(entry.totalTimeMs)}
                            </td>
                            <td className="px-3 py-2.5 text-slate-200 whitespace-nowrap">
                              <span>{entry.trackName}</span>
                              <span className="ml-1.5 text-[11px] text-slate-400">
                                · {entry.laps}L
                              </span>
                            </td>
                            <td className="px-3 py-2.5 capitalize text-slate-300">
                              {entry.difficulty}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 4. OPTIONS (AUDIO & CONTROLS) */}
          {menuView === 'options' && (
            <div className="my-auto flex items-center justify-start min-h-0">
              <div className="pointer-events-auto hud-panel-strong w-full max-w-[540px] max-h-[calc(100dvh-6.5rem)] overflow-y-auto rounded-2xl p-4 sm:p-5">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <button
                    type="button"
                    onClick={() => onChangeMenuView('main')}
                    className="flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-300 transition-colors hover:bg-white/10 hover:text-white cursor-pointer whitespace-nowrap"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    <span>Back</span>
                  </button>
                  <h2 className="font-[family-name:var(--font-display)] text-lg sm:text-xl font-bold tracking-wide text-white uppercase">
                    Options
                  </h2>
                  <div className="w-14" aria-hidden="true" />
                </div>

                {/* Audio Sliders */}
                <div className="mt-4 space-y-4">
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-200">
                      <span>Master Audio</span>
                      <span className="font-[family-name:var(--font-mono)] text-amber-400 tabular-nums">
                        {Math.round(hud.masterVolume * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(hud.masterVolume * 100)}
                      onChange={(e) => onSetMasterVolume(Number(e.target.value) / 100)}
                      className="h-2.5 w-full cursor-pointer accent-amber-500"
                    />
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-200">
                      <span>Engine & Race SFX</span>
                      <span className="font-[family-name:var(--font-mono)] text-amber-400 tabular-nums">
                        {Math.round(hud.sfxVolume * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(hud.sfxVolume * 100)}
                      onChange={(e) => onSetSfxVolume(Number(e.target.value) / 100)}
                      className="h-2.5 w-full cursor-pointer accent-amber-500"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-3.5">
                    <div>
                      <div className="text-sm font-semibold text-white">Mute Audio</div>
                      <div className="text-xs text-slate-400">
                        Silence all engine, tire, and race audio
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={onToggleMute}
                      className={`min-h-[40px] h-10 rounded-lg px-4 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        hud.muted
                          ? 'bg-rose-500/20 border border-rose-400/50 text-rose-300'
                          : 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-300'
                      }`}
                    >
                      {hud.muted ? 'Muted' : 'Audio On'}
                    </button>
                  </div>
                </div>

                {/* Controls Reference */}
                <div className="mt-5 border-t border-white/10 pt-4">
                  <div className="mb-2.5 text-xs font-semibold text-slate-300 uppercase tracking-wider">
                    Controls Reference
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {[
                      { keys: 'W / ↑', action: 'Accelerate' },
                      { keys: 'S / ↓', action: 'Brake & Reverse' },
                      { keys: 'A / D / ← / →', action: 'Steer Left / Right' },
                      { keys: 'Space', action: 'Nitro Boost' },
                      { keys: 'C', action: 'Switch Camera' },
                      { keys: 'M', action: 'Mute / Unmute' },
                    ].map((row) => (
                      <div
                        key={row.keys}
                        className="flex items-center justify-between rounded-lg bg-black/35 px-3 py-2 border border-white/10"
                      >
                        <span className="text-slate-300">{row.action}</span>
                        <span className="font-[family-name:var(--font-mono)] font-semibold text-amber-400">
                          {row.keys}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 5. SETTINGS (GRAPHICS, CAMERA & DISPLAY) */}
          {menuView === 'settings' && (
            <div className="my-auto flex items-center justify-start min-h-0">
              <div className="pointer-events-auto hud-panel-strong w-full max-w-[540px] max-h-[calc(100dvh-6.5rem)] overflow-y-auto rounded-2xl p-4 sm:p-5">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <button
                    type="button"
                    onClick={() => onChangeMenuView('main')}
                    className="flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-300 transition-colors hover:bg-white/10 hover:text-white cursor-pointer whitespace-nowrap"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    <span>Back</span>
                  </button>
                  <div className="flex items-center gap-2">
                    <SlidersHorizontal className="h-4 w-4 text-amber-400" />
                    <h2 className="font-[family-name:var(--font-display)] text-lg sm:text-xl font-bold tracking-wide text-white uppercase">
                      Settings
                    </h2>
                  </div>
                  <div className="w-14" aria-hidden="true" />
                </div>

                {/* Graphics Quality Preset */}
                <div className="mt-4">
                  <div className="mb-2 text-xs font-semibold text-slate-300 uppercase tracking-wider">
                    Graphics Quality Preset
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {[
                      {
                        id: 'high' as const,
                        title: 'High Quality',
                        desc: 'Selective Bloom, 1.5x sharpness & full particle density',
                      },
                      {
                        id: 'performance' as const,
                        title: 'Performance',
                        desc: 'Fast direct pass & 1.0x scale for smooth low-spec FPS',
                      },
                    ].map((preset) => {
                      const active = hud.graphicsQuality === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => onSetGraphicsQuality(preset.id)}
                          className={`min-h-[60px] rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                            active
                              ? 'border-amber-400/80 bg-white/10 text-white'
                              : 'border-white/10 bg-black/35 text-slate-300 hover:bg-white/5 hover:text-white'
                          }`}
                        >
                          <div className="text-sm font-semibold">{preset.title}</div>
                          <div className="mt-1 text-[11px] text-slate-400 leading-snug">
                            {preset.desc}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Default Camera Preset */}
                <div className="mt-5 border-t border-white/10 pt-4">
                  <div className="mb-2 text-xs font-semibold text-slate-300 uppercase tracking-wider">
                    Default Race Camera
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-black/45 p-1 border border-white/10">
                    {(['chase', 'far_chase', 'hood'] as CameraMode[]).map((mode) => {
                      const active = hud.defaultCameraMode === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => onSetDefaultCamera(mode)}
                          className={`min-h-[40px] h-10 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                            active
                              ? 'bg-amber-500 text-slate-950'
                              : 'text-slate-300 hover:bg-white/5 hover:text-white'
                          }`}
                        >
                          {cameraLabel(mode)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Touch Controls Display Mode */}
                <div className="mt-5 border-t border-white/10 pt-4">
                  <div className="mb-2 flex items-center justify-between">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        On-Screen Touch Pedals
                      </div>
                      <div className="text-xs text-slate-400">
                        Automatically active on phones, tablets & narrow screens
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-black/45 p-1 border border-white/10">
                    {[
                      { id: null, label: 'Auto' },
                      { id: true, label: 'Always On' },
                      { id: false, label: 'Hidden' },
                    ].map((opt) => {
                      const active = touchOverride === opt.id;
                      return (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => setTouchOverride(opt.id)}
                          className={`min-h-[40px] h-10 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                            active
                              ? 'bg-amber-500 text-slate-950'
                              : 'text-slate-300 hover:bg-white/5 hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* PWA Install Section (hidden once installed) */}
                {!isInstalled && (isInstallable || isIOS) && (
                  <div className="mt-5 border-t border-white/10 pt-4 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        Install UWU GT App
                      </div>
                      <div className="text-xs text-slate-400">
                        Play fullscreen offline from your home screen
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (isInstallable) {
                          void install();
                        } else {
                          setShowIOSGuide(true);
                        }
                      }}
                      className="flex min-h-[40px] h-10 shrink-0 items-center gap-1.5 rounded-lg bg-gradient-to-r from-orange-500 to-amber-500 px-3.5 text-xs font-bold text-slate-950 transition-transform active:scale-[0.98] hover:brightness-110 cursor-pointer whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Install App</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 6. CREDITS CARD */}
          {menuView === 'credits' && (
            <div className="my-auto flex items-center justify-start min-h-0">
              <div className="pointer-events-auto hud-panel-strong w-full max-w-[520px] max-h-[calc(100dvh-6.5rem)] overflow-y-auto rounded-2xl p-4 sm:p-6">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <button
                    type="button"
                    onClick={() => onChangeMenuView('main')}
                    className="flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-300 transition-colors hover:bg-white/10 hover:text-white cursor-pointer whitespace-nowrap"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    <span>Back</span>
                  </button>
                  <div className="flex items-center gap-2">
                    <Award className="h-4 w-4 text-amber-400" />
                    <h2 className="font-[family-name:var(--font-display)] text-lg sm:text-xl font-bold tracking-wide text-white uppercase">
                      Credits
                    </h2>
                  </div>
                  <div className="w-14" aria-hidden="true" />
                </div>

                <div className="mt-5">
                  <div className="font-[family-name:var(--font-display)] text-3xl font-bold italic text-white">
                    UWU GT
                  </div>
                  <p className="mt-1 text-xs text-amber-400">
                    Uva Wellassa University · 3D Arcade Browser Racing Project
                  </p>
                </div>

                <div className="mt-4 space-y-3 border-t border-white/10 pt-4 text-sm">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Creator & Lead Developer
                    </div>
                    <div className="mt-0.5 font-semibold text-white">
                      Tharul Jayasundara
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Browser Technologies
                    </div>
                    <ul className="mt-1.5 space-y-1 text-xs text-slate-300">
                      <li>Three.js WebGL2 Engine · ACES Filmic Selective Bloom & InstancedMesh</li>
                      <li>Web Audio API · Procedural 6-Gear Engine, Tire Screech & Nitro Synth</li>
                      <li>React 19, TypeScript & Tailwind CSS · Zero External Asset Dependencies</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="h-2 shrink-0" />
        </div>
      )}

      {/* IN-RACE & COUNTDOWN HUD */}
      {(hud.phase === 'countdown' || hud.phase === 'racing') && (
        <>
          {/* Top HUD Row */}
          <div className="relative flex items-start justify-between gap-2 md:gap-4">
            {/* Compact Mobile Telemetry Bar (< md) */}
            <div className="md:hidden hud-panel rounded-xl px-2.5 py-1.5 min-w-0">
              <div className="flex items-center gap-1.5 whitespace-nowrap text-xs leading-tight">
                <span className="font-[family-name:var(--font-display)] text-sm font-bold tabular-nums">
                  <span className={rankAccentText(hud.playerRank)}>
                    {hud.playerRank}
                    {ordinalSuffix(hud.playerRank)}
                  </span>
                  <span className="font-normal text-slate-400">/5</span>
                </span>
                <span className="text-white/25">·</span>
                <span className="font-semibold text-white tabular-nums">
                  Lap {hud.playerLap}/{hud.totalLaps}
                </span>
                {hud.lapDeltaMs !== null && (
                  <>
                    <span className="text-white/25">·</span>
                    <span
                      className={`font-[family-name:var(--font-mono)] text-[11px] font-bold tabular-nums ${
                        hud.lapDeltaMs <= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {formatDeltaMs(hud.lapDeltaMs)}
                    </span>
                  </>
                )}
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 whitespace-nowrap font-[family-name:var(--font-mono)] text-[11px] leading-tight tabular-nums">
                <span>
                  <span className="text-slate-400">LAP </span>
                  <span className="text-white">{formatTimeMs(hud.currentLapTimeMs)}</span>
                </span>
                <span className="text-slate-600">·</span>
                <span className="text-slate-300">{formatTimeMs(hud.totalRaceTimeMs)}</span>
              </div>
            </div>

            {/* Full Desktop Telemetry Card (md+) */}
            <div className="hidden md:block hud-panel rounded-xl px-4 py-3">
              <div className="flex items-baseline gap-4">
                <div>
                  <div className="text-[11px] font-medium text-slate-400">Position</div>
                  <div className="font-[family-name:var(--font-display)] text-3xl font-bold leading-none tabular-nums">
                    <span className={rankAccentText(hud.playerRank)}>{hud.playerRank}</span>
                    <span className={`text-base ${rankAccentText(hud.playerRank)}`}>
                      {ordinalSuffix(hud.playerRank)}
                    </span>
                    <span className="ml-1 text-base font-medium text-slate-400">/ 5</span>
                  </div>
                </div>

                <div className="h-8 w-px bg-white/15" />

                <div>
                  <div className="text-[11px] font-medium text-slate-400">Lap</div>
                  <div className="font-[family-name:var(--font-display)] text-2xl font-bold leading-none text-white tabular-nums">
                    {hud.playerLap}
                    <span className="text-base font-medium text-slate-400">/{hud.totalLaps}</span>
                  </div>
                </div>

                {hud.lapDeltaMs !== null && (
                  <>
                    <div className="h-8 w-px bg-white/15" />
                    <div>
                      <div className="text-[11px] font-medium text-slate-400">Delta</div>
                      <div
                        className={`font-[family-name:var(--font-mono)] text-sm font-bold leading-none tabular-nums ${
                          hud.lapDeltaMs <= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {formatDeltaMs(hud.lapDeltaMs)}
                      </div>
                    </div>
                  </>
                )}
              </div>

              <div className="mt-2.5 flex items-center gap-3 border-t border-white/10 pt-2 font-[family-name:var(--font-mono)] text-xs tabular-nums">
                <div>
                  <span className="text-slate-400">LAP </span>
                  <span className="text-white">{formatTimeMs(hud.currentLapTimeMs)}</span>
                </div>
                <span className="text-slate-600">·</span>
                <div>
                  <span className="text-slate-400">TOTAL </span>
                  <span className="text-slate-200">{formatTimeMs(hud.totalRaceTimeMs)}</span>
                </div>
              </div>
            </div>

            {hud.phase === 'countdown' && (
              <div className="absolute left-1/2 top-14 md:top-1 -translate-x-1/2 flex flex-col items-center">
                <div className="hud-panel flex items-center gap-3 rounded-2xl px-4 sm:px-5 py-1.5 sm:py-2">
                  <div className="flex items-center gap-1.5 sm:gap-2">
                    {[3, 2, 1].map((step) => {
                      const lit = hud.countdownValue <= step && hud.countdownValue > 0;
                      return (
                        <div
                          key={step}
                          className={`h-3 w-3 sm:h-3.5 sm:w-3.5 rounded-full border transition-colors ${
                            lit
                              ? 'border-rose-300 bg-rose-500 shadow-[0_0_12px_rgba(244,63,94,0.85)]'
                              : 'border-white/20 bg-slate-900/70'
                          }`}
                        />
                      );
                    })}
                  </div>
                  <div
                    key={hud.countdownValue}
                    className="animate-countdown-pop font-[family-name:var(--font-display)] text-3xl sm:text-5xl font-bold italic leading-none text-amber-400 tabular-nums"
                  >
                    {hud.countdownValue > 0 ? hud.countdownValue : 'GO!'}
                  </div>
                </div>
              </div>
            )}

            {hud.phase === 'racing' && hud.totalRaceTimeMs < 900 && (
              <div className="absolute left-1/2 top-14 md:top-2 -translate-x-1/2">
                <div className="hud-panel animate-countdown-pop rounded-2xl border-emerald-400/40 px-5 sm:px-6 py-1 sm:py-1.5 font-[family-name:var(--font-display)] text-3xl sm:text-5xl font-bold italic text-emerald-400">
                  GO!
                </div>
              </div>
            )}

            <div className="flex flex-col items-end gap-1.5 md:gap-2 shrink-0">
              <div className="pointer-events-auto flex items-center gap-1.5 md:gap-2">
                <button
                  type="button"
                  onClick={onCycleCamera}
                  aria-label="Cycle Camera View"
                  title="Switch Camera (C)"
                  className="hud-panel flex h-9 w-9 md:h-10 md:w-auto items-center justify-center gap-1.5 rounded-xl md:px-3 text-xs font-semibold text-slate-100 transition-colors hover:border-white/30 cursor-pointer"
                >
                  <Camera className="h-4 w-4 text-cyan-400" />
                  <span className="hidden md:inline whitespace-nowrap">
                    {cameraLabel(hud.cameraMode)}
                  </span>
                  <span className="hidden md:inline rounded bg-white/10 px-1 py-0.5 font-[family-name:var(--font-mono)] text-[10px] text-slate-300">
                    C
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setTouchOverride((prev) => !(prev ?? isAutoTouchEnv))}
                  aria-label="Toggle touch controls"
                  title="Toggle Touch Controls"
                  className={`hud-panel flex h-9 w-9 md:h-10 md:w-10 items-center justify-center rounded-xl transition-colors cursor-pointer ${
                    touchControlsEnabled
                      ? 'border-amber-400/60 text-amber-300'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Gamepad2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={onToggleMute}
                  aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
                  className="hud-panel flex h-9 w-9 md:h-10 md:w-10 items-center justify-center rounded-xl text-slate-100 transition-colors hover:border-white/30 cursor-pointer"
                >
                  {hud.muted ? (
                    <VolumeX className="h-4 w-4 text-rose-400" />
                  ) : (
                    <Volume2 className="h-4 w-4 text-emerald-400" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={onReturnToGrid}
                  aria-label="Return to Main Menu"
                  title="Main Menu"
                  className="hud-panel flex h-9 w-9 md:h-10 md:w-10 items-center justify-center rounded-xl text-slate-300 transition-colors hover:border-white/30 hover:text-white cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              </div>
              <MiniMap trackPoints={trackPoints} racers={hud.racers} />
            </div>
          </div>

          {hud.driftBoostActive && (
            <div className="pointer-events-none fixed top-24 md:top-auto md:bottom-12 left-1/2 -translate-x-1/2">
              <div className="hud-panel animate-drift-pop flex items-center gap-2 rounded-xl border-cyan-400/50 px-3.5 py-1.5 whitespace-nowrap">
                <Flame className="h-4 w-4 text-cyan-400" />
                <span className="font-[family-name:var(--font-display)] text-xs sm:text-sm font-bold italic tracking-wider text-white">
                  DRIFT BOOST
                </span>
                <span className="font-[family-name:var(--font-mono)] text-xs font-bold text-cyan-300">
                  +NITRO
                </span>
              </div>
            </div>
          )}

          {/* Slim Mobile Speedometer, Gear & Nitro Pill (< md) */}
          <div
            className={`md:hidden pointer-events-none fixed left-1/2 -translate-x-1/2 z-10 ${
              showTouchControls
                ? 'portrait:bottom-[142px] landscape:bottom-3'
                : 'bottom-3'
            }`}
          >
            <div className="hud-panel flex items-center gap-2.5 rounded-full px-3.5 py-1.5 whitespace-nowrap">
              <div className="flex items-baseline gap-1">
                <span className="font-[family-name:var(--font-display)] text-xl font-bold leading-none text-white tabular-nums">
                  {hud.speedKmh}
                </span>
                <span className="text-[10px] font-semibold text-slate-400">KM/H</span>
              </div>

              <div className="h-4 w-px bg-white/15" />

              <div className="flex items-baseline gap-1">
                <span className="text-[10px] font-semibold text-slate-400">GEAR</span>
                <span className="font-[family-name:var(--font-mono)] text-xs font-bold text-amber-400 tabular-nums">
                  {hud.gear}
                </span>
              </div>

              <div className="h-4 w-px bg-white/15" />

              <div className="flex items-center gap-1.5">
                <Flame
                  className={`h-3.5 w-3.5 ${
                    hud.isBoosting ? 'text-cyan-300' : 'text-cyan-400/80'
                  }`}
                />
                <div className="h-2 w-12 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full transition-[width] duration-75 ${
                      hud.isBoosting
                        ? 'bg-gradient-to-r from-cyan-300 to-white'
                        : 'bg-gradient-to-r from-cyan-500 to-sky-400'
                    }`}
                    style={{ width: `${boostPercent}%` }}
                  />
                </div>
                <span className="font-[family-name:var(--font-mono)] text-[10px] font-semibold text-cyan-300 tabular-nums w-7 text-right">
                  {boostPercent}%
                </span>
              </div>
            </div>
          </div>

          {/* Bottom Controls & Desktop Tachometer */}
          <div className="mt-auto flex items-end justify-between gap-2 md:gap-4">
            {showTouchControls ? (
              <div className="pointer-events-auto flex items-center gap-3 touch-control-btn">
                <button
                  type="button"
                  aria-label="Steer Left"
                  {...bindPad('left')}
                  className={`touch-control-btn hud-panel-strong flex min-w-[64px] min-h-[64px] h-16 w-16 items-center justify-center rounded-2xl transition-colors ${
                    pressedPads.left
                      ? 'border-amber-300 bg-amber-500/85 text-slate-950'
                      : 'bg-[#0b0f1c]/70 text-white'
                  }`}
                >
                  <ChevronLeft className="h-8 w-8" />
                </button>
                <button
                  type="button"
                  aria-label="Steer Right"
                  {...bindPad('right')}
                  className={`touch-control-btn hud-panel-strong flex min-w-[64px] min-h-[64px] h-16 w-16 items-center justify-center rounded-2xl transition-colors ${
                    pressedPads.right
                      ? 'border-amber-300 bg-amber-500/85 text-slate-950'
                      : 'bg-[#0b0f1c]/70 text-white'
                  }`}
                >
                  <ChevronRight className="h-8 w-8" />
                </button>
              </div>
            ) : (
              <div className="hidden md:block text-xs text-slate-300/80">
                <span>W/S Drive</span>
                <span className="mx-2 text-slate-500">·</span>
                <span>A/D Steer</span>
                <span className="mx-2 text-slate-500">·</span>
                <span>Space Nitro</span>
                <span className="mx-2 text-slate-500">·</span>
                <span>C Camera</span>
              </div>
            )}

            <div className="flex items-end gap-3 ml-auto">
              {showTouchControls && (
                <div className="pointer-events-auto flex flex-col items-end gap-2 touch-control-btn">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="Toggle Auto Accelerate"
                      aria-pressed={autoAccelerate}
                      onClick={() => setAutoAccelerate((v) => !v)}
                      className={`touch-control-btn hud-panel-strong flex min-h-[44px] h-11 items-center justify-center rounded-xl px-3 text-[11px] font-bold tracking-wider transition-colors cursor-pointer ${
                        autoAccelerate
                          ? 'border-emerald-400 bg-emerald-500/80 text-slate-950'
                          : 'bg-[#0b0f1c]/70 text-slate-300'
                      }`}
                    >
                      AUTO
                    </button>
                    <button
                      type="button"
                      aria-label="Nitro Boost"
                      {...bindPad('boost')}
                      className={`touch-control-btn hud-panel-strong flex min-h-[44px] h-11 min-w-[84px] items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-bold tracking-wider transition-colors ${
                        pressedPads.boost
                          ? 'border-cyan-200 bg-cyan-400/90 text-slate-950'
                          : 'border-cyan-400/50 bg-[#0b0f1c]/70 text-cyan-300'
                      }`}
                    >
                      <Flame className="h-4 w-4" />
                      <span>NITRO</span>
                    </button>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      aria-label="Brake or Reverse"
                      {...bindPad('brake')}
                      className={`touch-control-btn hud-panel-strong flex min-w-[64px] min-h-[60px] h-[60px] items-center justify-center rounded-2xl px-3 text-xs font-bold transition-colors ${
                        pressedPads.brake
                          ? 'border-rose-300 bg-rose-500/90 text-white'
                          : 'border-rose-400/40 bg-[#0b0f1c]/70 text-rose-300'
                      }`}
                    >
                      BRAKE
                    </button>
                    <button
                      type="button"
                      aria-label="Accelerate"
                      {...bindPad('accelerate')}
                      className={`touch-control-btn hud-panel-strong flex min-w-[74px] min-h-[60px] h-[60px] items-center justify-center rounded-2xl px-4 text-xs font-bold transition-colors ${
                        pressedPads.accelerate || (autoAccelerate && !pressedPads.brake)
                          ? 'border-emerald-300 bg-emerald-500/85 text-slate-950'
                          : 'border-emerald-400/50 bg-[#0b0f1c]/70 text-emerald-300'
                      }`}
                    >
                      GAS
                    </button>
                  </div>
                </div>
              )}

              <div className="hidden md:block">
                <TachometerGauge
                  speedKmh={hud.speedKmh}
                  rpm={hud.rpm}
                  gear={hud.gear}
                  boostAmount={hud.boostAmount}
                  isBoosting={hud.isBoosting}
                />
              </div>
            </div>
          </div>
        </>
      )}

      {/* FINISH SCREEN */}
      {hud.phase === 'finished' && (
        <>
          <div className="flex items-start justify-end shrink-0">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
              className="pointer-events-auto hud-panel flex h-10 w-10 items-center justify-center rounded-xl text-slate-100 transition-colors hover:border-white/30 cursor-pointer"
            >
              {hud.muted ? (
                <VolumeX className="h-4 w-4 text-rose-400" />
              ) : (
                <Volume2 className="h-4 w-4 text-emerald-400" />
              )}
            </button>
          </div>

          <div className="my-auto flex items-center justify-center min-h-0">
            <div className="pointer-events-auto hud-panel-strong w-full max-w-[520px] max-h-[calc(100dvh-5rem)] overflow-y-auto rounded-2xl p-4 sm:p-7">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold tracking-widest text-amber-400 uppercase truncate">
                    {activeTrack.name} · {hud.totalLaps} {hud.totalLaps === 1 ? 'Lap' : 'Laps'} · {hud.difficulty}
                  </p>
                  <h2 className="mt-0.5 font-[family-name:var(--font-display)] text-2xl sm:text-4xl font-bold italic text-white">
                    {hud.playerRank === 1
                      ? '1ST PLACE VICTORY'
                      : `FINISHED ${hud.playerRank}${ordinalSuffix(hud.playerRank).toUpperCase()}`}
                  </h2>
                </div>
                <div className="flex h-11 w-11 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-400/30">
                  <Trophy className={`h-5 w-5 sm:h-6 sm:w-6 ${rankAccentText(hud.playerRank)}`} />
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-3 sm:gap-4 text-xs text-slate-300 font-[family-name:var(--font-mono)] tabular-nums">
                <div>
                  <span className="text-slate-400">TOTAL TIME </span>
                  <span className="font-bold text-white">
                    {formatTimeMs(hud.totalRaceTimeMs)}
                  </span>
                </div>
                {hud.bestLapTimeMs !== null && (
                  <>
                    <span className="text-slate-600">·</span>
                    <div>
                      <span className="text-slate-400">BEST LAP </span>
                      <span className="font-bold text-emerald-400">
                        {formatTimeMs(hud.bestLapTimeMs)}
                      </span>
                    </div>
                  </>
                )}
              </div>

              <div className="mt-4 sm:mt-5 divide-y divide-white/10 rounded-xl border border-white/10 bg-black/35 overflow-hidden">
                {hud.racers.map((racer) => (
                  <div
                    key={racer.id}
                    className={`flex items-center justify-between px-3.5 sm:px-4 py-2.5 text-sm ${
                      racer.isPlayer ? 'bg-orange-500/15 font-semibold text-white' : 'text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-6 shrink-0 font-[family-name:var(--font-display)] text-base font-bold tabular-nums ${rankAccentText(racer.rank)}`}
                      >
                        {racer.rank}
                      </span>
                      <span
                        className="h-3 w-3 rounded-sm shrink-0"
                        style={{ backgroundColor: racer.cssColor }}
                      />
                      <span className="truncate">{racer.name}</span>
                    </div>
                    <span className="font-[family-name:var(--font-mono)] text-xs text-slate-300 tabular-nums shrink-0 ml-2">
                      {racer.finishTimeMs !== null
                        ? formatTimeMs(racer.finishTimeMs)
                        : '--:--.--'}
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-5 sm:mt-6 flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={onStartRace}
                  className="flex min-h-[48px] h-12 sm:flex-1 items-center justify-center rounded-xl bg-gradient-to-r from-orange-500 via-amber-500 to-orange-500 font-[family-name:var(--font-display)] text-base font-bold tracking-wide text-slate-950 transition-transform active:scale-[0.99] hover:brightness-110 cursor-pointer"
                >
                  RACE AGAIN
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onChangeMenuView('leaderboard');
                    onReturnToGrid();
                  }}
                  className="flex min-h-[48px] h-12 items-center justify-center rounded-xl border border-white/15 bg-white/5 px-4 text-sm font-semibold text-slate-200 transition-colors hover:bg-white/10 hover:text-white whitespace-nowrap cursor-pointer"
                >
                  Leaderboard
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onChangeMenuView('main');
                    onReturnToGrid();
                  }}
                  className="flex min-h-[48px] h-12 items-center justify-center rounded-xl border border-white/15 bg-white/5 px-4 text-sm font-semibold text-slate-200 transition-colors hover:bg-white/10 hover:text-white whitespace-nowrap cursor-pointer"
                >
                  Main Menu
                </button>
              </div>
            </div>
          </div>

          <div className="h-2 shrink-0" />
        </>
      )}

      {/* Subtle Offline Indicator when cached assets are running offline */}
      {!isOnline && hud.phase === 'start' && (
        <div className="pointer-events-none fixed bottom-3 left-3 z-30 flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-[#0b0e16]/90 px-2.5 py-1 text-[11px] font-medium text-amber-300 shadow-lg">
          <WifiOff className="h-3 w-3" />
          <span>Offline Ready</span>
        </div>
      )}

      {/* iOS Safari Add to Home Screen Modal */}
      {showIOSGuide && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="hud-panel-strong w-full max-w-sm rounded-2xl p-5">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="font-[family-name:var(--font-display)] text-lg font-bold tracking-wide text-white uppercase">
                Install UWU GT on iOS
              </h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Close install instructions"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ol className="mt-4 space-y-2.5 text-sm text-slate-200">
              <li className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-500 text-xs font-bold text-slate-950">
                  1
                </span>
                <span>
                  Tap the <Share className="inline h-4 w-4 text-cyan-400 mx-0.5 -mt-0.5" />{' '}
                  <strong className="text-white">Share</strong> button in Safari&apos;s toolbar.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-500 text-xs font-bold text-slate-950">
                  2
                </span>
                <span>
                  Scroll down and tap <strong className="text-white">Add to Home Screen</strong>.
                </span>
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 flex min-h-[44px] w-full items-center justify-center rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-sm font-bold text-slate-950 cursor-pointer"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
