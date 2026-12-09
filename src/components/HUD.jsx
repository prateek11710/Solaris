import { ALL_BODIES } from '../data/planets';

const SPEED_OPTIONS = [0.25, 1, 3];

export default function HUD({
  selectedId,
  hoveredId,
  isPaused,
  timeScale,
  showOrbits,
  showLabels,
  isExplorerOpen,
  onSelectBody,
  onHoverBody,
  onTogglePause,
  onChangeSpeed,
  onToggleOrbits,
  onToggleLabels,
  onToggleExplorer,
  onResetView,
}) {
  const isFocused = selectedId !== null;

  return (
    <div className={`hud-layer ${isFocused ? 'is-focused' : ''}`}>
      {/* Top Bar */}
      <header className="hud-top">
        {isFocused ? (
          <button
            type="button"
            className="back-control"
            onClick={onResetView}
            title="Return to Solar System (Esc)"
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            >
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
            <span>BACK</span>
          </button>
        ) : (
          <div className="brand-block">
            <div className="brand-mark" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 32 32" fill="none">
                <circle cx="16" cy="16" r="4" fill="#38bdf8" />
                <ellipse
                  cx="16"
                  cy="16"
                  rx="13"
                  ry="5.2"
                  transform="rotate(-24 16 16)"
                  stroke="#38bdf8"
                  strokeWidth="1.4"
                  strokeOpacity="0.85"
                />
                <ellipse
                  cx="16"
                  cy="16"
                  rx="13"
                  ry="5.2"
                  transform="rotate(24 16 16)"
                  stroke="#60a5fa"
                  strokeWidth="1"
                  strokeOpacity="0.45"
                />
              </svg>
            </div>
            <div>
              <div className="brand-title-row">
                <h1 className="brand-title">SOLARIS</h1>
                <span className="status-indicator">
                  <span className={`status-dot ${isPaused ? 'paused' : 'live'}`} />
                  {isPaused ? 'PAUSED' : `${timeScale}×`}
                </span>
              </div>
              <p className="brand-subtitle">HELIOCENTRIC OBSERVATORY</p>
            </div>
          </div>
        )}

        <div className="hud-top-actions">
          <span className="controls-hint">
            {isFocused
              ? 'Drag to orbit · Scroll to zoom · Click another body'
              : 'Drag to orbit · Scroll to zoom · Select any body'}
          </span>

          <button
            type="button"
            className={`explorer-trigger ${isExplorerOpen ? 'is-active' : ''}`}
            onClick={onToggleExplorer}
            title="Open Celestial Explorer & Filters"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
            </svg>
            <span>EXPLORER</span>
          </button>
        </div>
      </header>

      {/* Bottom Navigation & Minimal Simulation Controls */}
      <nav className="hud-dock" aria-label="Solar System Navigation and Controls">
        <div className="planet-selector-strip">
          {ALL_BODIES.map((body) => {
            const active = selectedId === body.id;
            const hovered = hoveredId === body.id;
            return (
              <button
                key={body.id}
                type="button"
                className={`planet-chip ${active ? 'is-active' : ''} ${hovered ? 'is-hovered' : ''}`}
                style={{ '--chip-accent': body.accentColor }}
                onClick={() => onSelectBody(body.id)}
                onMouseEnter={() => onHoverBody(body.id)}
                onMouseLeave={() => onHoverBody(null)}
                title={`Explore ${body.name}`}
              >
                <span
                  className={`planet-orb ${body.hasRings ? 'has-ring' : ''} ${body.id === 'sun' ? 'is-sun' : ''}`}
                />
                <span className="planet-chip-name">{body.name}</span>
              </button>
            );
          })}
        </div>

        <div className="dock-divider" aria-hidden="true" />

        <div className="sim-controls">
          <button
            type="button"
            className={`sim-btn ${isPaused ? 'is-active' : ''}`}
            onClick={onTogglePause}
            title={isPaused ? 'Resume orbital motion (Space)' : 'Pause orbital motion (Space)'}
            aria-label={isPaused ? 'Resume simulation' : 'Pause simulation'}
          >
            {isPaused ? (
              <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
                <path d="M8 5v14l11-7z" />
              </svg>
            ) : (
              <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
                <path d="M6 5h4v14H6zm8 0h4v14h-4z" />
              </svg>
            )}
          </button>

          <div className="speed-group" role="group" aria-label="Orbital speed">
            {SPEED_OPTIONS.map((spd) => (
              <button
                key={spd}
                type="button"
                className={`speed-btn ${timeScale === spd ? 'is-active' : ''}`}
                onClick={() => onChangeSpeed(spd)}
              >
                {spd}×
              </button>
            ))}
          </div>

          {!isFocused && (
            <>
              <button
                type="button"
                className={`sim-text-btn ${showOrbits ? 'is-active' : ''}`}
                onClick={onToggleOrbits}
                title="Toggle orbital paths"
              >
                Orbits
              </button>
              <button
                type="button"
                className={`sim-text-btn ${showLabels ? 'is-active' : ''}`}
                onClick={onToggleLabels}
                title="Toggle planet labels"
              >
                Labels
              </button>
            </>
          )}
        </div>
      </nav>
    </div>
  );
}
