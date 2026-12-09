import { PLANETS_DATA, SUN_DATA } from './planets';
import { MOONS_DATA } from './moons';
import { DWARF_PLANETS_DATA } from './dwarfPlanets';
import { COMETS_DATA, MAJOR_ASTEROIDS_DATA } from './minorBodies';

export const EXPLORER_CATEGORIES = [
  { id: 'planets', label: 'Planets', accent: '#38bdf8' },
  { id: 'moons', label: 'Moons', accent: '#cbd5e1' },
  { id: 'asteroids', label: 'Asteroids', accent: '#a8a29e' },
  { id: 'dwarf-planets', label: 'Dwarf Planets', accent: '#e2c09d' },
  { id: 'comets', label: 'Comets', accent: '#7dd3fc' },
  { id: 'outer-system', label: 'Outer Solar System', accent: '#818cf8' },
];

export const DEFAULT_CATEGORY_VISIBILITY = {
  planets: true,
  moons: true,
  asteroids: true,
  'dwarf-planets': true,
  comets: true,
  'outer-system': true,
};

export const ALL_CELESTIAL_BODIES = [
  { ...SUN_DATA, category: 'star' },
  ...PLANETS_DATA.map((p) => ({ ...p, category: 'planets' })),
  ...DWARF_PLANETS_DATA,
  ...MAJOR_ASTEROIDS_DATA,
  ...MOONS_DATA,
  ...COMETS_DATA,
];

export function getBodyById(id) {
  return ALL_CELESTIAL_BODIES.find((b) => b.id === id) || null;
}

export function getMoonsForParent(parentId) {
  return MOONS_DATA.filter((m) => m.parentId === parentId);
}
