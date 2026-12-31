export interface HouseLevelDef {
  level: number;
  name: string;
  costGold: number;
  durationSec: number;
  durationLabel: string;
  /** Footprint scale multiplier on the map from the claimed building centroid */
  scale: number;
  /** Base height (m) for map 3D fill-extrusion */
  wallHeightM: number;
  /** Roof / upper tier height (m) */
  roofHeightM: number;
  /** Has a second floor / upper tower block on the map */
  hasUpperTier: boolean;
  /** Palette for both the 3D map model and SVG preview */
  wallColor: string;
  roofColor: string;
  trimColor: string;
  accentColor: string;
}

export const HOUSE_LEVELS: HouseLevelDef[] = [
  {
    level: 1,
    name: 'Pondok Atap Daun',
    costGold: 0,
    durationSec: 0,
    durationLabel: 'Gratis',
    scale: 1.0,
    wallHeightM: 4.5,
    roofHeightM: 2.2,
    hasUpperTier: false,
    wallColor: '#c9a679',
    roofColor: '#6f9c54',
    trimColor: '#8d6e4c',
    accentColor: '#a3be67',
  },
  {
    level: 2,
    name: 'Gubuk Bambu',
    costGold: 20,
    durationSec: 5 * 60,
    durationLabel: '5 mnt',
    scale: 1.08,
    wallHeightM: 5.5,
    roofHeightM: 2.4,
    hasUpperTier: false,
    wallColor: '#dfd199',
    roofColor: '#b9935a',
    trimColor: '#9c7c3e',
    accentColor: '#7fb069',
  },
  {
    level: 3,
    name: 'Rumah Panggung',
    costGold: 50,
    durationSec: 15 * 60,
    durationLabel: '15 mnt',
    scale: 1.16,
    wallHeightM: 7.2,
    roofHeightM: 2.6,
    hasUpperTier: false,
    wallColor: '#c48f60',
    roofColor: '#8c5338',
    trimColor: '#6b4228',
    accentColor: '#e8c499',
  },
  {
    level: 4,
    name: 'Rumah Kayu Jati',
    costGold: 100,
    durationSec: 60 * 60,
    durationLabel: '1 jam',
    scale: 1.24,
    wallHeightM: 8.5,
    roofHeightM: 2.8,
    hasUpperTier: false,
    wallColor: '#a86b3e',
    roofColor: '#7a3d24',
    trimColor: '#5c2e1c',
    accentColor: '#f3d5a5',
  },
  {
    level: 5,
    name: 'Rumah Keluarga',
    costGold: 200,
    durationSec: 3 * 60 * 60,
    durationLabel: '3 jam',
    scale: 1.32,
    wallHeightM: 9.8,
    roofHeightM: 3.0,
    hasUpperTier: true,
    wallColor: '#f4e8d6',
    roofColor: '#d0724c',
    trimColor: '#9b6b50',
    accentColor: '#38bdf8',
  },
  {
    level: 6,
    name: 'Rumah Taman Bunga',
    costGold: 400,
    durationSec: 6 * 60 * 60,
    durationLabel: '6 jam',
    scale: 1.40,
    wallHeightM: 11.2,
    roofHeightM: 3.2,
    hasUpperTier: true,
    wallColor: '#fff4ec',
    roofColor: '#e07a5f',
    trimColor: '#68a357',
    accentColor: '#f472b6',
  },
  {
    level: 7,
    name: 'Rumah Bata Merah',
    costGold: 800,
    durationSec: 12 * 60 * 60,
    durationLabel: '12 jam',
    scale: 1.50,
    wallHeightM: 13.0,
    roofHeightM: 3.4,
    hasUpperTier: true,
    wallColor: '#c85a47',
    roofColor: '#475569',
    trimColor: '#f5efe6',
    accentColor: '#fcd34d',
  },
  {
    level: 8,
    name: 'Vila Dua Lantai',
    costGold: 1500,
    durationSec: 24 * 60 * 60,
    durationLabel: '1 hari',
    scale: 1.62,
    wallHeightM: 16.5,
    roofHeightM: 3.6,
    hasUpperTier: true,
    wallColor: '#f8fafc',
    roofColor: '#0d9488',
    trimColor: '#cbd5e1',
    accentColor: '#2dd4bf',
  },
  {
    level: 9,
    name: 'Rumah Megah',
    costGold: 3000,
    durationSec: 2 * 24 * 60 * 60,
    durationLabel: '2 hari',
    scale: 1.76,
    wallHeightM: 21.0,
    roofHeightM: 4.5,
    hasUpperTier: true,
    wallColor: '#fef6e4',
    roofColor: '#3b4f78',
    trimColor: '#d9a441',
    accentColor: '#60a5fa',
  },
  {
    level: 10,
    name: 'Istana Terranoova',
    costGold: 6000,
    durationSec: 3 * 24 * 60 * 60,
    durationLabel: '3 hari',
    scale: 1.95,
    wallHeightM: 27.0,
    roofHeightM: 6.5,
    hasUpperTier: true,
    wallColor: '#fffdf7',
    roofColor: '#eab308',
    trimColor: '#0f766e',
    accentColor: '#38bdf8',
  },
];

export function getHouseLevelDef(level: number): HouseLevelDef {
  const clamped = Math.max(1, Math.min(10, Math.floor(level)));
  return HOUSE_LEVELS[clamped - 1];
}

export function formatRemainingTime(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  if (days > 0) {
    return `${days}h ${hours}j ${minutes}m`;
  }
  if (hours > 0) {
    return `${hours}j ${minutes}m ${seconds.toString().padStart(2, '0')}d`;
  }
  return `${minutes}m ${seconds.toString().padStart(2, '0')}d`;
}

export function getInstantFinishDiamondCost(remainingMs: number): number {
  if (remainingMs <= 0) return 0;
  return Math.max(1, Math.ceil(remainingMs / 3_600_000));
}
