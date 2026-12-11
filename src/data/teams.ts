/** Team colors and names used across the game (includes old franchises like MNL, SEA, STL). */
export interface TeamMeta {
  abbr: string;
  city: string;
  name: string;
  bg: string;
  accent: string;
}

export const TEAM_META: Record<string, TeamMeta> = {
  ATL: { abbr: 'ATL', city: 'Atlanta', name: 'Hawks', bg: '#E03A3E', accent: '#C1D32F' },
  BOS: { abbr: 'BOS', city: 'Boston', name: 'Celtics', bg: '#007A33', accent: '#BA9653' },
  BKN: { abbr: 'BKN', city: 'Brooklyn', name: 'Nets', bg: '#18181B', accent: '#E4E4E7' },
  CHA: { abbr: 'CHA', city: 'Charlotte', name: 'Hornets', bg: '#1D1160', accent: '#00788C' },
  CHI: { abbr: 'CHI', city: 'Chicago', name: 'Bulls', bg: '#CE1141', accent: '#111827' },
  CLE: { abbr: 'CLE', city: 'Cleveland', name: 'Cavaliers', bg: '#860038', accent: '#FDBB30' },
  DAL: { abbr: 'DAL', city: 'Dallas', name: 'Mavericks', bg: '#00538C', accent: '#B8C4CA' },
  DEN: { abbr: 'DEN', city: 'Denver', name: 'Nuggets', bg: '#0E2240', accent: '#FEC524' },
  DET: { abbr: 'DET', city: 'Detroit', name: 'Pistons', bg: '#C8102E', accent: '#1D42BA' },
  GSW: { abbr: 'GSW', city: 'Golden State', name: 'Warriors', bg: '#1D428A', accent: '#FFC72C' },
  HOU: { abbr: 'HOU', city: 'Houston', name: 'Rockets', bg: '#CE1141', accent: '#D1D5DB' },
  IND: { abbr: 'IND', city: 'Indiana', name: 'Pacers', bg: '#002D62', accent: '#FDBB30' },
  LAC: { abbr: 'LAC', city: 'LA', name: 'Clippers', bg: '#C8102E', accent: '#1D428A' },
  LAL: { abbr: 'LAL', city: 'Los Angeles', name: 'Lakers', bg: '#552583', accent: '#FDB927' },
  MEM: { abbr: 'MEM', city: 'Memphis', name: 'Grizzlies', bg: '#12173F', accent: '#5D76A9' },
  MIA: { abbr: 'MIA', city: 'Miami', name: 'Heat', bg: '#98002E', accent: '#F9A01B' },
  MIL: { abbr: 'MIL', city: 'Milwaukee', name: 'Bucks', bg: '#00471B', accent: '#EEE1C6' },
  MIN: { abbr: 'MIN', city: 'Minnesota', name: 'Timberwolves', bg: '#0C2340', accent: '#78BE20' },
  MNL: { abbr: 'MNL', city: 'Minneapolis', name: 'Lakers', bg: '#1E40AF', accent: '#FBBF24' },
  NJN: { abbr: 'NJN', city: 'New Jersey', name: 'Nets', bg: '#0F172A', accent: '#94A3B8' },
  NOP: { abbr: 'NOP', city: 'New Orleans', name: 'Pelicans', bg: '#0C2340', accent: '#C8102E' },
  NYK: { abbr: 'NYK', city: 'New York', name: 'Knicks', bg: '#006BB6', accent: '#F58426' },
  OKC: { abbr: 'OKC', city: 'Oklahoma City', name: 'Thunder', bg: '#007AC1', accent: '#EF3B24' },
  ORL: { abbr: 'ORL', city: 'Orlando', name: 'Magic', bg: '#0077C0', accent: '#C4CED4' },
  PHI: { abbr: 'PHI', city: 'Philadelphia', name: '76ers', bg: '#006BB6', accent: '#ED174C' },
  PHX: { abbr: 'PHX', city: 'Phoenix', name: 'Suns', bg: '#1D1160', accent: '#E56020' },
  POR: { abbr: 'POR', city: 'Portland', name: 'Trail Blazers', bg: '#E03A3E', accent: '#18181B' },
  SAC: { abbr: 'SAC', city: 'Sacramento', name: 'Kings', bg: '#5A2D81', accent: '#9CA3AF' },
  SAS: { abbr: 'SAS', city: 'San Antonio', name: 'Spurs', bg: '#27272A', accent: '#D4D4D8' },
  SEA: { abbr: 'SEA', city: 'Seattle', name: 'SuperSonics', bg: '#00653A', accent: '#FFC200' },
  STL: { abbr: 'STL', city: 'St. Louis', name: 'Hawks', bg: '#C8102E', accent: '#FDB927' },
  TOR: { abbr: 'TOR', city: 'Toronto', name: 'Raptors', bg: '#CE1141', accent: '#18181B' },
  UTA: { abbr: 'UTA', city: 'Utah', name: 'Jazz', bg: '#002B5C', accent: '#F9A01B' },
  WAS: { abbr: 'WAS', city: 'Washington', name: 'Wizards', bg: '#002B5C', accent: '#E31837' },
};

