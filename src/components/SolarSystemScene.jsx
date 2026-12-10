import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { PLANETS_DATA, SUN_DATA } from '../data/planets';
import { DWARF_PLANETS_DATA } from '../data/dwarfPlanets';
import { COMETS_DATA, MAJOR_ASTEROIDS_DATA } from '../data/minorBodies';
import { getMoonsForParent } from '../data/catalog';
import SpaceEnvironment from './SpaceEnvironment';
import Sun from './Sun';
import OrbitPath from './OrbitPath';
import Planet from './Planet';
import DwarfPlanet from './DwarfPlanet';
import MinorBody from './MinorBody';
import Comet from './Comet';
import InstancedBelt from './InstancedBelt';
import CameraController from './CameraController';
import GestureSelectionController from './GestureSelectionController';

const ASTEROID_PALETTE = ['#6b6762', '#8a8278', '#57534e', '#a39b8e'];
const KUIPER_PALETTE = ['#64748b', '#93c5fd', '#cbd5e1', '#7dd3fc'];

export default function SolarSystemScene({
  selectedId,
  hoveredId,
  categoryVisibility,
  asteroidDensity,
  showOrbits,
  showLabels,
  isPaused,
  timeScale,
  resetSignal,
  onSelect,
  onResetView,
  onHoverChange,
  planetPositionsRef,
   gestureRef,
}) {
  const isFocused = selectedId !== null;
  const showPlanets = categoryVisibility.planets;
  const showMoons = categoryVisibility.moons;
  const showAsteroids = categoryVisibility.asteroids;
  const showDwarfs = categoryVisibility['dwarf-planets'];
  const showComets = categoryVisibility.comets;
  const showOuter = categoryVisibility['outer-system'];

  const visibleDwarfs = DWARF_PLANETS_DATA.filter(
    (d) => showDwarfs || (d.alsoAsteroid && showAsteroids)
  );

  return (
    <div className="canvas-wrapper">
      <Canvas
        dpr={[1, 2]}
        camera={{ position: [0, 40, 86], fov: 45, near: 0.01, far: 1200 }}
        gl={{
          antialias: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.08,
        }}
      >
        <SpaceEnvironment isFocused={isFocused} />

        <Sun
          sunData={SUN_DATA}
          isSelected={selectedId === 'sun'}
          isFocused={isFocused}
          showLabels={showLabels}
          isPaused={isPaused}
          timeScale={timeScale}
          onSelect={onSelect}
          planetPositionsRef={planetPositionsRef}
        />

        {/* Major Planets & their Natural Satellites */}
        {showPlanets &&
          showOrbits &&
          PLANETS_DATA.map((planet) => (
            <OrbitPath
              key={`orbit-${planet.id}`}
              orbitRadius={planet.orbitRadius}
              orbitInclination={planet.orbitInclination}
              accentColor={planet.accentColor}
              isSelected={selectedId === planet.id}
              isHovered={hoveredId === planet.id}
              isFocused={isFocused}
            />
          ))}

        {showPlanets &&
          PLANETS_DATA.map((planet) => (
            <Planet
              key={planet.id}
              planet={planet}
              moons={getMoonsForParent(planet.id)}
              selectedId={selectedId}
              hoveredId={hoveredId}
              isSelected={selectedId === planet.id}
              isHovered={hoveredId === planet.id}
              isFocused={isFocused}
              showOrbits={showOrbits}
              showLabels={showLabels}
              showMoons={showMoons}
              isPaused={isPaused}
              timeScale={timeScale}
              onSelect={onSelect}
              onHoverChange={onHoverChange}
              planetPositionsRef={planetPositionsRef}
            />
          ))}

        {/* Dwarf Planets (Pluto + Charon, Ceres, Haumea, Makemake, Eris) */}
        {showOrbits &&
          visibleDwarfs.map((dwarf) => (
            <OrbitPath
              key={`orbit-${dwarf.id}`}
              orbitRadius={dwarf.orbitRadius}
              orbitInclination={dwarf.orbitInclination}
              eccentricity={dwarf.eccentricity || 0}
              accentColor={dwarf.accentColor}
              defaultColor="#3b334f"
              baseOpacity={0.22}
              isSelected={selectedId === dwarf.id}
              isHovered={hoveredId === dwarf.id}
              isFocused={isFocused}
            />
          ))}

        {visibleDwarfs.map((dwarf) => (
          <DwarfPlanet
            key={dwarf.id}
            dwarf={dwarf}
            moons={getMoonsForParent(dwarf.id)}
            selectedId={selectedId}
            hoveredId={hoveredId}
            isFocused={isFocused}
            showOrbits={showOrbits}
            showLabels={showLabels}
            showMoons={showMoons}
            isPaused={isPaused}
            timeScale={timeScale}
            onSelect={onSelect}
            onHoverChange={onHoverChange}
            planetPositionsRef={planetPositionsRef}
          />
        ))}

        {/* Main Asteroid Belt (Instanced) & Selectable Major Asteroids */}
        {showAsteroids && asteroidDensity > 0 && (
          <InstancedBelt
            maxCount={2400}
            activeCount={asteroidDensity}
            innerRadius={25.3}
            outerRadius={31.8}
            verticalSpread={1.05}
            minScale={0.03}
            maxScale={0.11}
            baseSpeed={0.135}
            palette={ASTEROID_PALETTE}
            roughness={0.94}
            metalness={0.08}
            seed={1402}
            isFocused={isFocused}
            isPaused={isPaused}
            timeScale={timeScale}
          />
        )}

        {showAsteroids &&
          showOrbits &&
          MAJOR_ASTEROIDS_DATA.map((ast) => (
            <OrbitPath
              key={`orbit-${ast.id}`}
              orbitRadius={ast.orbitRadius}
              orbitInclination={ast.orbitInclination}
              accentColor={ast.accentColor}
              defaultColor="#3d3a36"
              baseOpacity={0.18}
              isSelected={selectedId === ast.id}
              isHovered={hoveredId === ast.id}
              isFocused={isFocused}
            />
          ))}

        {showAsteroids &&
          MAJOR_ASTEROIDS_DATA.map((ast) => (
            <MinorBody
              key={ast.id}
              body={ast}
              selectedId={selectedId}
              hoveredId={hoveredId}
              isFocused={isFocused}
              isPaused={isPaused}
              timeScale={timeScale}
              onSelect={onSelect}
              onHoverChange={onHoverChange}
              planetPositionsRef={planetPositionsRef}
            />
          ))}

        {/* Periodic Comets */}
        {showComets &&
          showOrbits &&
          COMETS_DATA.map((comet) => (
            <OrbitPath
              key={`orbit-${comet.id}`}
              orbitRadius={comet.semiMajorAxis}
              orbitInclination={comet.orbitInclination}
              eccentricity={comet.eccentricity}
              accentColor={comet.accentColor}
              defaultColor="#1d4d6b"
              baseOpacity={0.24}
              isSelected={selectedId === comet.id}
              isHovered={hoveredId === comet.id}
              isFocused={isFocused}
            />
          ))}

        {showComets &&
          COMETS_DATA.map((comet) => (
            <Comet
              key={comet.id}
              comet={comet}
              selectedId={selectedId}
              hoveredId={hoveredId}
              isFocused={isFocused}
              showLabels={showLabels}
              isPaused={isPaused}
              timeScale={timeScale}
              onSelect={onSelect}
              onHoverChange={onHoverChange}
              planetPositionsRef={planetPositionsRef}
            />
          ))}

        {/* Outer Kuiper Belt beyond Neptune */}
        {showOuter && (
          <InstancedBelt
            maxCount={1800}
            activeCount={1800}
            innerRadius={68.5}
            outerRadius={104}
            verticalSpread={4.8}
            minScale={0.05}
            maxScale={0.17}
            baseSpeed={0.025}
            palette={KUIPER_PALETTE}
            roughness={0.68}
            metalness={0.05}
            seed={8821}
            isFocused={isFocused}
            isPaused={isPaused}
            timeScale={timeScale}
          />
        )}

        <CameraController
  selectedId={selectedId}
  resetSignal={resetSignal}
  planetPositionsRef={planetPositionsRef}
  gestureRef={gestureRef}
  onResetView={onResetView}
/>
<GestureSelectionController
  gestureRef={gestureRef}
  onSelect={onSelect}
/>
      </Canvas>
    </div>
  );
}
