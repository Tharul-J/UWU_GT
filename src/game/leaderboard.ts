import { LeaderboardEntry } from './types';

export const LEADERBOARD_STORAGE_KEY = 'uwu_gt_leaderboard_v1';

const SAMPLE_ENTRIES: LeaderboardEntry[] = [
  {
    id: 'seed-1',
    racerName: 'K. Perera',
    bestLapMs: 36420,
    totalTimeMs: 111840,
    trackId: 'hanthana',
    trackName: 'Hanthana Circuit',
    laps: 3,
    difficulty: 'hard',
    carName: 'Veloce RS',
    rank: 1,
    createdAt: 1733500000000,
  },
  {
    id: 'seed-2',
    racerName: 'A. Silva',
    bestLapMs: 38190,
    totalTimeMs: 116450,
    trackId: 'hanthana',
    trackName: 'Hanthana Circuit',
    laps: 3,
    difficulty: 'medium',
    carName: 'Apex V8',
    rank: 1,
    createdAt: 1733450000000,
  },
  {
    id: 'seed-3',
    racerName: 'M. Fernando',
    bestLapMs: 41080,
    totalTimeMs: 125620,
    trackId: 'ella',
    trackName: 'Ella Switchbacks',
    laps: 3,
    difficulty: 'medium',
    carName: 'Drift Spec GT',
    rank: 2,
    createdAt: 1733400000000,
  },
  {
    id: 'seed-4',
    racerName: 'S. Jayawardena',
    bestLapMs: 43750,
    totalTimeMs: 133910,
    trackId: 'uwu_gp',
    trackName: 'UWU Grand Prix',
    laps: 3,
    difficulty: 'easy',
    carName: 'Apex V8',
    rank: 1,
    createdAt: 1733350000000,
  },
];

function sortEntries(entries: LeaderboardEntry[]): LeaderboardEntry[] {
  return [...entries].sort((a, b) => {
    if (a.bestLapMs !== b.bestLapMs) return a.bestLapMs - b.bestLapMs;
    return a.totalTimeMs - b.totalTimeMs;
  });
}

export function loadLeaderboard(): LeaderboardEntry[] {
  try {
    const raw = localStorage.getItem(LEADERBOARD_STORAGE_KEY);
    if (raw === null) {
      localStorage.setItem(LEADERBOARD_STORAGE_KEY, JSON.stringify(SAMPLE_ENTRIES));
      return sortEntries(SAMPLE_ENTRIES);
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    const valid = parsed.filter(
      (e): e is LeaderboardEntry =>
        e &&
        typeof e.id === 'string' &&
        typeof e.racerName === 'string' &&
        typeof e.bestLapMs === 'number' &&
        typeof e.totalTimeMs === 'number' &&
        typeof e.trackId === 'string',
    );
    return sortEntries(valid);
  } catch {
    return sortEntries(SAMPLE_ENTRIES);
  }
}

export function saveLeaderboardEntry(
  entry: Omit<LeaderboardEntry, 'id' | 'createdAt'>,
): LeaderboardEntry[] {
  const existing = loadLeaderboard();
  const nextEntry: LeaderboardEntry = {
    ...entry,
    racerName: entry.racerName.trim() || 'Racer',
    id: `rec-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: Date.now(),
  };

  const updated = sortEntries([...existing, nextEntry]).slice(0, 30);
  try {
    localStorage.setItem(LEADERBOARD_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota errors
  }
  return updated;
}

export function clearLeaderboard(): LeaderboardEntry[] {
  try {
    localStorage.setItem(LEADERBOARD_STORAGE_KEY, JSON.stringify([]));
  } catch {
    // Ignore storage errors
  }
  return [];
}
