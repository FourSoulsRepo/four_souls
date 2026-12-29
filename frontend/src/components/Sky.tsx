import { reducedMotion } from '../motionPref';
import { skyLayers, skyStyle } from '../sky';
import { useHeldSky } from '../skyWatch';
import { useApp } from '../store';
import './Sky.css';

// Sky is the drifting night sky behind the menu screens (15.42); without
// the images, nothing, and the screens keep their plain color. It stops
// for the session when the menu draws slowly (37.20).
export function Sky() {
  const images = useApp((s) => s.icons.sky);
  const speed = useApp((s) => s.settings.animation);
  const layers = skyLayers(images, speed);
  const held = useHeldSky(layers.some((l) => l.seconds > 0) && !reducedMotion());
  if (layers.length === 0) {
    return null;
  }
  return (
    <div className="sky" aria-hidden="true">
      {layers.map((l) => (
        <div key={l.image} className="sky-layer" style={skyStyle(l, held)} />
      ))}
    </div>
  );
}
