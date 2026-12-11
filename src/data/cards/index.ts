import type { PlayerCard } from '../../types/game';
import { CLASSIC1950S } from './classic1950s';
import { CLASSIC1960S } from './classic1960s';
import { CLASSIC1970S } from './classic1970s';
import { CLASSIC1980S } from './classic1980s';
import { CLASSIC1990S } from './classic1990s';
import { CLASSIC2000S } from './classic2000s';
import { CLASSIC2010S } from './classic2010s';
import { NBA2K09 } from './nba2k09';
import { NBA2K12 } from './nba2k12';
import { NBA2K13 } from './nba2k13';
import { NBA2K14 } from './nba2k14';
import { NBA2K15 } from './nba2k15';
import { NBA2K16 } from './nba2k16';
import { NBA2K17 } from './nba2k17';
import { NBA2K18 } from './nba2k18';
import { NBA2K19 } from './nba2k19';
import { NBA2K20 } from './nba2k20';
import { NBA2K21 } from './nba2k21';
import { NBA2K22 } from './nba2k22';
import { NBA2K23 } from './nba2k23';
import { NBA2K24 } from './nba2k24';
import { NBA2K25 } from './nba2k25';
import { NBA2K26 } from './nba2k26';
import { NBA2K27 } from './nba2k27';

/** Every card in the game, oldest classic seasons first, then each 2K edition. */
export const ALL_CARDS: PlayerCard[] = [
  ...CLASSIC1950S,
  ...CLASSIC1960S,
  ...CLASSIC1970S,
  ...CLASSIC1980S,
  ...CLASSIC1990S,
  ...CLASSIC2000S,
  ...CLASSIC2010S,
  ...NBA2K09,
  ...NBA2K12,
  ...NBA2K13,
  ...NBA2K14,
  ...NBA2K15,
  ...NBA2K16,
  ...NBA2K17,
  ...NBA2K18,
  ...NBA2K19,
  ...NBA2K20,
  ...NBA2K21,
  ...NBA2K22,
  ...NBA2K23,
  ...NBA2K24,
  ...NBA2K25,
  ...NBA2K26,
  ...NBA2K27,
];
