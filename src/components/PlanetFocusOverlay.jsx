import { getBodyById, getMoonsForParent } from '../data/catalog';

export default function PlanetFocusOverlay({ body, showMoons, onSelectBody }) {
  if (!body) return null;

  const parentBody = body.parentId ? getBodyById(body.parentId) : null;
  const childMoons = showMoons ? getMoonsForParent(body.id) : [];

  return (
    <div
      key={body.id}
      className="focus-overlay"
      style={{ '--focus-accent': body.accentColor }}
      aria-live="polite"
    >
      {/* Top-center cinematic title + parent/moon quick navigation */}
      <header className="focus-title-stage">
        <div className="focus-designation">{body.designation}</div>
        <h2 className="focus-planet-name">{body.name.toUpperCase()}</h2>
        <div className="focus-title-underline" aria-hidden="true" />

        {parentBody && (
          <button
            type="button"
            className="focus-parent-link"
            onClick={() => onSelectBody(parentBody.id)}
          >
            ↑ ORBITING {parentBody.name.toUpperCase()}
          </button>
        )}

        {childMoons.length > 0 && (
          <div className="focus-satellites-bar" aria-label="Natural satellites">
            <span className="focus-sat-label">MOONS</span>
            {childMoons.map((moon) => (
              <button
                key={moon.id}
                type="button"
                className="focus-sat-btn"
                onClick={() => onSelectBody(moon.id)}
              >
                {moon.name}
              </button>
            ))}
          </div>
        )}
      </header>

      {/* Bottom-center transparent scientific description */}
      <div className="focus-description-stage">
        <p className="focus-description">{body.description}</p>
      </div>
    </div>
  );
}
