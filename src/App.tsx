/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { PAINT_SWATCHES } from './game/catalog';
import { DEFAULT_LAPS, RacingGameEngine } from './game/engine';
import { clearLeaderboard, loadLeaderboard } from './game/leaderboard';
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
} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'start',
  racerName: 'Racer',
  difficulty: 'medium',
  selectedCarId: 'apex_v8',
  selectedPaintHex: PAINT_SWATCHES[0].hex,
  selectedLocationId: 'uva_sunset',
  selectedTrackId: 'hanthana',
  selectedLaps: DEFAULT_LAPS,
  cameraMode: 'chase',
  defaultCameraMode: 'chase',
  graphicsQuality: 'high',
  masterVolume: 0.85,
  sfxVolume: 0.85,
  countdownValue: 3,
  playerRank: 5,
  playerLap: 1,
  totalLaps: DEFAULT_LAPS,
  currentLapTimeMs: 0,
  totalRaceTimeMs: 0,
  bestLapTimeMs: null,
  lapDeltaMs: null,
  driftBoostActive: false,
  speedKmh: 0,
  rpm: 0.12,
  gear: 'N',
  boostAmount: 100,
  isBoosting: false,
  racers: [],
  muted: false,
  contextLost: false,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RacingGameEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [trackPoints, setTrackPoints] = useState<TrackPoint2D[]>([]);
  const [menuView, setMenuView] = useState<MainMenuView>('main');
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>(() =>
    loadLeaderboard(),
  );

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const engine = new RacingGameEngine(
      mountEl,
      (snapshot) => {
        setHud(snapshot);
      },
      (updatedBoard) => {
        setLeaderboard(updatedBoard);
      },
    );
    engineRef.current = engine;
    setTrackPoints(engine.getMiniMapPoints());

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStartRace = useCallback(() => {
    engineRef.current?.startRace();
  }, []);

  const handleReturnToGrid = useCallback(() => {
    engineRef.current?.returnToGrid();
  }, []);

  const handleSetRacerName = useCallback((name: string) => {
    engineRef.current?.setRacerName(name);
  }, []);

  const handleSelectDifficulty = useCallback((diff: Difficulty) => {
    engineRef.current?.setDifficulty(diff);
  }, []);

  const handleSelectLaps = useCallback((laps: LapOption) => {
    engineRef.current?.setSelectedLaps(laps);
  }, []);

  const handleSelectCar = useCallback((carId: CarModelId) => {
    engineRef.current?.setSelectedCar(carId);
  }, []);

  const handleSelectPaint = useCallback((hex: number) => {
    engineRef.current?.setSelectedPaint(hex);
  }, []);

  const handleSelectLocation = useCallback((locId: LocationId) => {
    engineRef.current?.setSelectedLocation(locId);
  }, []);

  const handleSelectTrack = useCallback((trackId: TrackId) => {
    engineRef.current?.setSelectedTrack(trackId);
    if (engineRef.current) {
      setTrackPoints(engineRef.current.getMiniMapPoints());
    }
  }, []);

  const handleCycleCamera = useCallback(() => {
    engineRef.current?.cycleCameraMode();
  }, []);

  const handleSetDefaultCamera = useCallback((mode: CameraMode) => {
    engineRef.current?.setDefaultCameraMode(mode);
  }, []);

  const handleSetGraphicsQuality = useCallback((quality: GraphicsQuality) => {
    engineRef.current?.setGraphicsQuality(quality);
  }, []);

  const handleSetMasterVolume = useCallback((vol: number) => {
    engineRef.current?.setMasterVolume(vol);
  }, []);

  const handleSetSfxVolume = useCallback((vol: number) => {
    engineRef.current?.setSfxVolume(vol);
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  const handleClearLeaderboard = useCallback(() => {
    setLeaderboard(clearLeaderboard());
  }, []);

  const handleTouchControl = useCallback((key: keyof InputState, active: boolean) => {
    engineRef.current?.setTouchControl(key, active);
  }, []);

  return (
    <main className="relative h-[100dvh] w-screen overflow-hidden bg-[#0b0e16]">
      <div
        ref={canvasMountRef}
        className="absolute inset-0 h-full w-full"
        aria-label="3D Sunset Arcade Racing Viewport"
      />
      <GameHud
        hud={hud}
        trackPoints={trackPoints}
        menuView={menuView}
        leaderboard={leaderboard}
        onChangeMenuView={setMenuView}
        onStartRace={handleStartRace}
        onReturnToGrid={handleReturnToGrid}
        onSetRacerName={handleSetRacerName}
        onSelectDifficulty={handleSelectDifficulty}
        onSelectLaps={handleSelectLaps}
        onSelectCar={handleSelectCar}
        onSelectPaint={handleSelectPaint}
        onSelectLocation={handleSelectLocation}
        onSelectTrack={handleSelectTrack}
        onCycleCamera={handleCycleCamera}
        onSetDefaultCamera={handleSetDefaultCamera}
        onSetGraphicsQuality={handleSetGraphicsQuality}
        onSetMasterVolume={handleSetMasterVolume}
        onSetSfxVolume={handleSetSfxVolume}
        onToggleMute={handleToggleMute}
        onClearLeaderboard={handleClearLeaderboard}
        onTouchControl={handleTouchControl}
      />
    </main>
  );
}
