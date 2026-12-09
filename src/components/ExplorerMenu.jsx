import { useState } from 'react';
import { EXPLORER_CATEGORIES } from '../data/catalog';
import { PLANETS_DATA, SUN_DATA } from '../data/planets';
import { MOONS_DATA } from '../data/moons';
import { DWARF_PLANETS_DATA } from '../data/dwarfPlanets';
import { COMETS_DATA, MAJOR_ASTEROIDS_DATA } from '../data/minorBodies';

const DIRECTORY_TABS = [
  { id: 'planets', label: 'Planets' },
  { id: 'moons', label: 'Moons' },
  { id: 'dwarf-planets', label: 'Dwarfs' },
  { id: 'asteroids', label: 'Asteroids' },
  { id: 'comets', label: 'Comets' },
];

export default function ExplorerMenu({
  isOpen,
  selectedId,
  categoryVisibility,
  asteroidDensity,
  onToggleCategory,
  onChangeAsteroidDensity,
  onSelectBody,
  onClose,
}) {
  const [activeTab, setActiveTab] = useState('planets');

  if (!isOpen) return null;

  const ceres = DWARF_PLANETS_DATA.find((d) => d.id === 'ceres');
  const asteroidBodies = ceres
    ? [ceres, ...MAJOR_ASTEROIDS_DATA]
    : MAJOR_ASTEROIDS_DATA;

  const getTabItems = () => {
    switch (activeTab) {
      case 'planets':
        return [SUN_DATA, ...PLANETS_DATA];
      case 'moons':
        return MOONS_DATA;
      case 'dwarf-planets':
        return DWARF_PLANETS_DATA;
      case 'asteroids':
        return asteroidBodies;
      case 'comets':
        return COMETS_DATA;
      default:
        return [];
    }
  };

  const items = getTabItems();

  return (
    <aside className="explorer-drawer" aria-label="Celestial Explorer Navigation">
      <div className="explorer-header">
        <div>
          <div className="explorer-kicker">SOLARIS CATALOG</div>
          <h3 className="explorer-title">Celestial Explorer</h3>
        </div>
        <button
          type="button"
          className="explorer-close-btn"
          onClick={onClose}
          aria-label="Close Celestial Explorer"
        >
          ×
        </button>
      </div>

      {/* Feature 6: Category Visibility Filters */}
      <div className="explorer-section">
        <div className="explorer-section-label">LAYER FILTERS</div>
        <div className="category-grid">
          {EXPLORER_CATEGORIES.map((cat) => {
            const enabled = Boolean(categoryVisibility[cat.id]);
            return (
              <button
                key={cat.id}
                type="button"
                className={`category-toggle ${enabled ? 'is-enabled' : ''}`}
                style={{ '--cat-accent': cat.accent }}
                onClick={() => onToggleCategory(cat.id)}
              >
                <span className="category-pip" />
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Feature 2: Asteroid Belt Density Control */}
      <div className="explorer-section">
        <div className="explorer-density-row">
          <span className="explorer-section-label">ASTEROID BELT DENSITY</span>
          <span className="explorer-density-val">
            {categoryVisibility.asteroids ? `${asteroidDensity} bodies` : 'Hidden'}
          </span>
        </div>
        <div className="density-controls">
          <input
            type="range"
            min="0"
            max="2400"
            step="200"
            value={asteroidDensity}
            disabled={!categoryVisibility.asteroids}
            onChange={(e) => onChangeAsteroidDensity(Number(e.target.value))}
            className="density-slider"
            aria-label="Asteroid belt density"
          />
          <div className="density-presets">
            {[
              { label: 'Off', val: 0 },
              { label: 'Low', val: 400 },
              { label: 'Med', val: 1200 },
              { label: 'High', val: 2400 },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                className={`density-btn ${asteroidDensity === p.val ? 'is-active' : ''}`}
                disabled={!categoryVisibility.asteroids}
                onClick={() => onChangeAsteroidDensity(p.val)}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Quick Select Directory */}
      <div className="explorer-section explorer-directory">
        <div className="directory-tabs" role="tablist">
          {DIRECTORY_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              className={`directory-tab ${activeTab === tab.id ? 'is-active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="directory-list">
          {items.map((item) => {
            const active = selectedId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`directory-item ${active ? 'is-active' : ''}`}
                style={{ '--item-accent': item.accentColor || '#38bdf8' }}
                onClick={() => onSelectBody(item.id)}
              >
                <span className="directory-item-main">
                  <span className="directory-dot" />
                  <span className="directory-name">{item.name}</span>
                </span>
                <span className="directory-meta">
                  {item.telemetry?.parentBody || item.type}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <p className="explorer-scale-note">
        Illustrative 3D orbital distances &amp; sizes; telemetry values reflect published NASA/IAU measurements.
      </p>
    </aside>
  );
}
