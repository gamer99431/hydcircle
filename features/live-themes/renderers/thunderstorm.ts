import type { LiveThemeRenderer } from '../types';

const TAU = Math.PI * 2;

export const MAX_LIGHTNING_FLASH_ALPHA = 0.18;

interface StormDrop {
  x: number;
  y: number;
  length: number;
  speed: number;
  alpha: number;
  width: number;
}

interface StormCloud {
  x: number;
  y: number;
  radius: number;
  speed: number;
  phase: number;
  layer: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function buildRain(width: number, height: number): StormDrop[] {
  const random = seededRandom(173);
  const drops: StormDrop[] = [];
  for (let i = 0; i < 104; i += 1) {
    const depth = random();
    drops.push({
      x: random() * (width + 200) - 100,
      y: random() * height,
      length: 12 + depth * 32,
      speed: 380 + depth * 520,
      alpha: 0.1 + depth * 0.28,
      width: depth > 0.78 ? 1.8 : 1,
    });
  }
  return drops;
}

function buildClouds(width: number, height: number): StormCloud[] {
  const random = seededRandom(271);
  const clouds: StormCloud[] = [];
  for (let i = 0; i < 7; i += 1) {
    clouds.push({
      x: random() * width,
      y: height * (0.06 + random() * 0.16),
      radius: 70 + random() * 120,
      speed: 4 + random() * 9,
      phase: random() * TAU,
      layer: i % 2,
    });
  }
  return clouds;
}

/**
 * Smooth, eye-safe lightning envelope. The returned value is capped at
 * MAX_LIGHTNING_FLASH_ALPHA so distant lightning never flashes harshly.
 */
export function getLightningFlashAlpha(elapsedMs: number): number {
  const cycle = ((elapsedMs % 9200) + 9200) % 9200;
  let envelope = 0;
  if (cycle > 5200 && cycle < 5980) {
    const t = (cycle - 5200) / 780;
    const mainPulse = Math.sin(Math.min(1, t * 1.35) * Math.PI);
    const echo = Math.sin(Math.min(1, Math.max(0, (t - 0.32) / 0.5)) * Math.PI);
    envelope = Math.max(0, mainPulse * 0.72 + echo * 0.32);
  } else if (cycle > 6500 && cycle < 6900) {
    const t = (cycle - 6500) / 400;
    envelope = Math.sin(t * Math.PI) * 0.34;
  }
  return Math.min(MAX_LIGHTNING_FLASH_ALPHA, envelope * MAX_LIGHTNING_FLASH_ALPHA);
}

export function createThunderstormRenderer(): LiveThemeRenderer {
  let width = 1280;
  let height = 720;
  let dpr = 1;
  let rain: StormDrop[] = [];
  let clouds: StormCloud[] = [];
  let pointerX = 0.5;
  let pointerY = 0.5;
  let pointerActive = false;
  let pressed = false;

  const configure = (nextWidth: number, nextHeight: number, nextDpr: number) => {
    width = Math.max(1, nextWidth);
    height = Math.max(1, nextHeight);
    dpr = clamp(nextDpr || 1, 1, 2);
    rain = buildRain(width, height);
    clouds = buildClouds(width, height);
  };

  return {
    id: 'thunderstorm',
    name: 'Distant Thunder',
    tagline: 'Layered rain with soft, distant lightning',
    init(nextWidth, nextHeight, nextDpr) {
      configure(nextWidth, nextHeight, nextDpr);
    },
    resize(nextWidth, nextHeight, nextDpr) {
      configure(nextWidth, nextHeight, nextDpr);
    },
    onPointer(x, y, pressedArg) {
      pointerActive = true;
      pointerX = clamp(x / width, 0, 1);
      pointerY = clamp(y / height, 0, 1);
      pressed = pressedArg;
    },
    render(ctx, dtMs, elapsedMs, options) {
      const dt = Number.isFinite(dtMs) ? clamp(dtMs, 0, 50) : 0;
      const elapsed = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
      const light = options?.colorScheme === 'light';
      const opacity = clamp(options?.opacity ?? 0.55, 0.25, 0.85);
      const seconds = dt / 1000;
      const flash = getLightningFlashAlpha(elapsed);
      const wind = Math.sin(elapsed * 0.00035) * 42 + (pointerActive ? (pointerX - 0.5) * 90 : 0);

      ctx.save();
      ctx.fillStyle = light
        ? `rgba(225, 232, 242, ${0.26 * opacity})`
        : `rgba(5, 9, 17, ${0.34 * opacity})`;
      ctx.fillRect(0, 0, width, height);

      // Cloud bank drifting slowly across the top.
      for (let i = 0; i < clouds.length; i += 1) {
        const cloud = clouds[i];
        cloud.x += cloud.speed * seconds * (wind >= 0 ? 1 : 0.6);
        const radius = cloud.radius;
        if (cloud.x - radius > width + 40) cloud.x = -radius - 40;
        if (cloud.x + radius < -40) cloud.x = width + radius + 40;
        const driftY = Math.sin(elapsed * 0.00035 + cloud.phase) * 6;
        const baseAlpha = cloud.layer === 0 ? 0.16 : 0.22;
        ctx.fillStyle = light
          ? `rgba(85, 100, 122, ${baseAlpha * opacity})`
          : `rgba(105, 125, 155, ${baseAlpha * opacity})`;
        ctx.beginPath();
        ctx.arc(cloud.x, cloud.y + driftY, radius * 0.7, 0, TAU);
        ctx.arc(
          cloud.x + radius * 0.52,
          cloud.y + driftY + radius * 0.16,
          radius * 0.52,
          0,
          TAU
        );
        ctx.arc(
          cloud.x - radius * 0.48,
          cloud.y + driftY + radius * 0.2,
          radius * 0.44,
          0,
          TAU
        );
        ctx.fill();
        // Cloud tops catch the distant flash light.
        if (flash > 0.005) {
          ctx.fillStyle = light
            ? `rgba(250, 252, 255, ${flash * 0.9})`
            : `rgba(200, 225, 255, ${flash * 0.95})`;
          ctx.beginPath();
          ctx.arc(
            cloud.x + radius * 0.12,
            cloud.y + driftY - radius * 0.12,
            radius * 0.34,
            0,
            TAU
          );
          ctx.fill();
        }
      }

      // Distant rain veils layered behind the closer rain.
      const veilAlpha = light ? 0.05 : 0.07;
      ctx.fillStyle = light
        ? `rgba(100, 120, 145, ${veilAlpha * opacity})`
        : `rgba(135, 170, 205, ${veilAlpha * opacity})`;
      ctx.fillRect(0, height * 0.28, width, height * 0.32);
      ctx.fillRect(width * 0.15, height * 0.32, width * 0.38, height * 0.55);

      // Deep rain layers.
      const rainColor = light ? '55, 78, 105' : '170, 205, 235';
      for (let i = 0; i < rain.length; i += 1) {
        const drop = rain[i];
        drop.y += drop.speed * seconds;
        drop.x += (wind * 0.42 + drop.speed * 0.1) * seconds;
        if (drop.y > height + drop.length) {
          drop.y = -drop.length - (i % 11) * 10;
          drop.x = ((i * 163.7) % (width + 200)) - 100;
        }
        if (drop.x > width + 110) drop.x = -100;
        if (drop.x < -110) drop.x = width + 90;
        const slant = clamp(wind * 0.0015, -0.3, 0.3);
        ctx.strokeStyle = `rgba(${rainColor}, ${drop.alpha * opacity})`;
        ctx.lineWidth = drop.width;
        ctx.beginPath();
        ctx.moveTo(drop.x, drop.y);
        ctx.lineTo(drop.x + slant * drop.length * 3, drop.y + drop.length);
        ctx.stroke();
      }

      // Soft distant lightning: a capped full-screen pulse and a faint forked
      // silhouette far on the horizon. Never exceeds MAX_LIGHTNING_FLASH_ALPHA.
      if (flash > 0.002) {
        const cappedFlash = Math.min(MAX_LIGHTNING_FLASH_ALPHA, flash);
        ctx.fillStyle = light
          ? `rgba(235, 244, 255, ${cappedFlash * 0.72})`
          : `rgba(178, 210, 255, ${cappedFlash})`;
        ctx.fillRect(0, 0, width, height);

        // Faint cloud underside glow.
        ctx.fillStyle = light
          ? `rgba(255, 255, 255, ${cappedFlash * 0.8})`
          : `rgba(200, 225, 255, ${cappedFlash * 0.62})`;
        ctx.beginPath();
        ctx.arc(width * 0.68, height * 0.16, Math.min(width, height) * 0.32, 0, TAU);
        ctx.fill();

        // Distant fork silhouette, barely visible through the rain.
        const boltAlpha = Math.min(
          MAX_LIGHTNING_FLASH_ALPHA * 1.25,
          cappedFlash * 2.6
        );
        const boltX = width * 0.68;
        const boltTop = height * 0.13;
        ctx.strokeStyle = light
          ? `rgba(120, 140, 170, ${boltAlpha * 0.7})`
          : `rgba(225, 240, 255, ${boltAlpha})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(boltX, boltTop);
        ctx.lineTo(boltX - 12, boltTop + height * 0.08);
        ctx.lineTo(boltX + 6, boltTop + height * 0.14);
        ctx.lineTo(boltX - 9, boltTop + height * 0.22);
        ctx.lineTo(boltX + 2, boltTop + height * 0.27);
        ctx.stroke();
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(boltX - 12, boltTop + height * 0.08);
        ctx.lineTo(boltX - 28, boltTop + height * 0.13);
        ctx.lineTo(boltX - 22, boltTop + height * 0.19);
        ctx.stroke();
      }

      // Low mist band and subtle pointer ripple.
      ctx.fillStyle = light
        ? 'rgba(110, 128, 150, 0.06)'
        : 'rgba(140, 174, 205, 0.07)';
      ctx.fillRect(0, height * 0.86, width, height * 0.14);

      if (pointerActive) {
        const rippleY = height * (0.9 + (pointerY - 0.5) * 0.08);
        const alpha = pressed ? 0.18 : 0.1;
        ctx.strokeStyle = light
          ? `rgba(60, 85, 115, ${alpha})`
          : `rgba(180, 215, 245, ${alpha})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(pointerX * width, rippleY, pressed ? 22 : 14, 0, TAU);
        ctx.stroke();
      }

      ctx.restore();
      void dpr;
    },
  };
}

export const createThunderstorm = createThunderstormRenderer;
export const thunderstormRenderer = createThunderstormRenderer;
export default createThunderstormRenderer;
