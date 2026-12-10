import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ALL_BODIES } from './data/planets';
import {
  DEFAULT_CATEGORY_VISIBILITY,
  getBodyById,
} from './data/catalog';
import SolarSystemScene from './components/SolarSystemScene';
import HUD from './components/HUD';
import PlanetFocusOverlay from './components/PlanetFocusOverlay';
import ExplorerMenu from './components/ExplorerMenu';
import HandControls from './components/HandControls';

export default function App() {
  const [selectedId, setSelectedId] = useState(null);
  const [hoveredId, setHoveredId] = useState(null);
  const [isPaused, setIsPaused] = useState(false);
  const [timeScale, setTimeScale] = useState(1);
  const [showOrbits, setShowOrbits] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [resetSignal, setResetSignal] = useState(0);
  const [isExplorerOpen, setIsExplorerOpen] = useState(false);
  const [categoryVisibility, setCategoryVisibility] = useState(
    DEFAULT_CATEGORY_VISIBILITY
  );
  const [asteroidDensity, setAsteroidDensity] = useState(1200);

  const planetPositionsRef = useRef(new Map());
  const gestureRef = useRef({
  hand: null,
});

  const selectedBody = useMemo(
    () => (selectedId ? getBodyById(selectedId) : null),
    [selectedId]
  );

  // Ensure a selected body's category (and parent if it's a moon) is visible
  const handleSelectBody = useCallback((id) => {
    const body = getBodyById(id);
    if (body) {
      setCategoryVisibility((prev) => {
        const next = { ...prev };
        let changed = false;

        if (body.category && body.category !== 'star' && !next[body.category]) {
          next[body.category] = true;
          changed = true;
        }
        if (body.parentId) {
          const parent = getBodyById(body.parentId);
          if (parent?.category && !next[parent.category]) {
            next[parent.category] = true;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }
    setSelectedId(id);
  }, []);

  const handleToggleCategory = useCallback((catId) => {
    setCategoryVisibility((prev) => ({
      ...prev,
      [catId]: !prev[catId],
    }));
  }, []);

  const handleResetView = useCallback(() => {
    setSelectedId(null);
    setResetSignal((n) => n + 1);
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (isExplorerOpen) {
          setIsExplorerOpen(false);
        } else {
          handleResetView();
        }
      } else if (e.key === ' ' && e.target.tagName !== 'BUTTON') {
        e.preventDefault();
        setIsPaused((prev) => !prev);
      } else if (e.key >= '0' && e.key <= '8') {
        const index = Number(e.key);
        if (ALL_BODIES[index]) {
          handleSelectBody(ALL_BODIES[index].id);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleResetView, handleSelectBody, isExplorerOpen]);

  return (
    <main className="solaris-app">
      <SolarSystemScene
      gestureRef={gestureRef}
        selectedId={selectedId}
        hoveredId={hoveredId}
        categoryVisibility={categoryVisibility}
        asteroidDensity={asteroidDensity}
        showOrbits={showOrbits}
        showLabels={showLabels}
        isPaused={isPaused}
        timeScale={timeScale}
        resetSignal={resetSignal}
        onSelect={handleSelectBody}
        onResetView={handleResetView}
        onHoverChange={setHoveredId}
        planetPositionsRef={planetPositionsRef}
      />

      <div
        className={`focus-vignette ${selectedBody ? 'is-active' : ''}`}
        aria-hidden="true"
      />

      <PlanetFocusOverlay
        body={selectedBody}
        showMoons={categoryVisibility.moons}
        onSelectBody={handleSelectBody}
      />

      <HUD
        selectedId={selectedId}
        hoveredId={hoveredId}
        isPaused={isPaused}
        timeScale={timeScale}
        showOrbits={showOrbits}
        showLabels={showLabels}
        isExplorerOpen={isExplorerOpen}
        onSelectBody={handleSelectBody}
        onHoverBody={setHoveredId}
        onTogglePause={() => setIsPaused((p) => !p)}
        onChangeSpeed={setTimeScale}
        onToggleOrbits={() => setShowOrbits((o) => !o)}
        onToggleLabels={() => setShowLabels((l) => !l)}
        onToggleExplorer={() => setIsExplorerOpen((o) => !o)}
        onResetView={handleResetView}
      />

      <ExplorerMenu
        isOpen={isExplorerOpen}
        selectedId={selectedId}
        categoryVisibility={categoryVisibility}
        asteroidDensity={asteroidDensity}
        onToggleCategory={handleToggleCategory}
        onChangeAsteroidDensity={setAsteroidDensity}
        onSelectBody={handleSelectBody}
        onClose={() => setIsExplorerOpen(false)}
      />
      <HandControls gestureRef={gestureRef} />
    </main>
  );
}
