import * as migration_20261209_091645_initial from './20261209_091645_initial';

export const migrations = [
  {
    up: migration_20261209_091645_initial.up,
    down: migration_20261209_091645_initial.down,
    name: '20261209_091645_initial'
  },
];
