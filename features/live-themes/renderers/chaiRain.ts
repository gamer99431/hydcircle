import type { LiveThemeRenderer } from '../types';

const TAU = Math.PI * 2;

interface RainDrop {
  x: number;
  y: number;
  length: number;
  speed: number;
  alpha: number;
  width: number;
}

interface SteamCurl {
  offset: number;
  rise: number;
  phase: number;
  speed: number;
  sway: number;
  width: number;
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

function buildRain(width: number, height: number): RainDrop[] {
  const random = seededRandom(57);
  const drops: RainDrop[] = [];
  for (let i = 0; i < 82; i += 1) {
    const depth = random();
    drops.push({
      x: random() * (width + 160) - 80,
      y: random() * height,
      length: 14 + depth * 32,
      speed: 420 + depth * 460,
      alpha: 0.34 + depth * 0.48,
      width: depth > 0.65 ? 1.8 : 1.2,
    });
  }
  return drops;
}

function buildSteam(): SteamCurl[] {
  const random = seededRandom(33);
  const curls: SteamCurl[] = [];
  for (let i = 0; i < 7; i += 1) {
    curls.push({
      offset: (i - 3) * 8 + (random() - 0.5) * 8,
      rise: random() * 130,
      phase: random() * TAU,
      speed: 20 + random() * 16,
      sway: 12 + random() * 16,
      width: 1.4 + random() * 2.2,
    });
  }
  return curls;
}

export function createChaiRainRenderer(): LiveThemeRenderer {
  let width = 1280;
  let height = 720;
  let dpr = 1;
  let rain: RainDrop[] = [];
  let steam: SteamCurl[] = [];
  let pointerX = 0.5;
  let pointerY = 0.5;
  let pointerActive = false;
  let pressed = false;

  const configure = (nextWidth: number, nextHeight: number, nextDpr: number) => {
    width = Math.max(1, nextWidth);
    height = Math.max(1, nextHeight);
    dpr = clamp(nextDpr || 1, 1, 2);
    rain = buildRain(width, height);
    steam = buildSteam();
  };

  return {
    id: 'chai-rain',
    name: 'Chai Monsoon',
    tagline: 'Monsoon rain and slow curls of chai steam',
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
      const seconds = dt / 1000;

      ctx.save();

      // Monsoon haze bands across mid-screen.
      ctx.fillStyle = light
        ? 'rgba(55, 95, 135, 0.11)'
        : 'rgba(85, 145, 195, 0.14)';
      ctx.fillRect(0, height * 0.48, width, height * 0.12);
      ctx.fillRect(0, height * 0.68, width, height * 0.08);

      // Wind bends the rain softly toward the pointer.
      const pointerBias = pointerActive ? (pointerX - 0.5) * 120 : 0;
      const gust = Math.sin(elapsed * 0.0008) * 34 + pointerBias;
      const rainColor = light ? '25, 85, 135' : '150, 218, 255';

      for (let i = 0; i < rain.length; i += 1) {
        const drop = rain[i];
        drop.y += drop.speed * seconds;
        drop.x += (gust * 0.45 + drop.speed * 0.12) * seconds;
        if (drop.y > height + drop.length) {
          drop.y = -drop.length - (i % 9) * 12;
          drop.x = ((i * 149.3) % (width + 160)) - 80;
        }
        if (drop.x > width + 90) drop.x = -80;
        if (drop.x < -90) drop.x = width + 80;
        const slant = clamp(gust * 0.0012, -0.25, 0.25);
        ctx.strokeStyle = `rgba(${rainColor}, ${drop.alpha})`;
        ctx.lineWidth = drop.width;
        ctx.beginPath();
        ctx.moveTo(drop.x, drop.y);
        ctx.lineTo(drop.x + slant * drop.length * 3, drop.y + drop.length);
        ctx.stroke();
      }

      // Puddle ripples lifted above the floating bottom nav.
      const rippleY = height * 0.76;
      const rippleColor = light
        ? 'rgba(25, 90, 140, 0.36)'
        : 'rgba(145, 215, 255, 0.42)';
      ctx.strokeStyle = rippleColor;
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 6; i += 1) {
        const phase = ((elapsed * 0.0005 + i * 0.17) % 1 + 1) % 1;
        const rx = ((i * 197 + 40) % width);
        const radius = 4 + phase * 18;
        ctx.beginPath();
        ctx.arc(rx, rippleY, radius, Math.PI, TAU);
        ctx.stroke();
      }

      // Warm cutting-chai cup positioned clearly above bottom nav & FAB.
      const cupScale = clamp(Math.min(width, height) / 620, 0.88, 1.35);
      const cupX = width * (width < 640 ? 0.68 : 0.8);
      const cupBaseY = height * 0.72;
      const cupTopY = cupBaseY - 58 * cupScale;
      const steamLift = pressed ? 24 : 0;
      const steamAmt = 0.68 + pointerY * 0.22;

      // Warm golden glow behind the chai glass.
      ctx.fillStyle = light
        ? 'rgba(205, 125, 35, 0.18)'
        : 'rgba(255, 175, 75, 0.22)';
      ctx.beginPath();
      ctx.arc(cupX, cupBaseY - 18 * cupScale, 92 * cupScale, 0, TAU);
      ctx.fill();

      // Cup silhouette: cutting-chai glass shape.
      ctx.strokeStyle = light
        ? 'rgba(85, 50, 20, 0.82)'
        : 'rgba(255, 228, 185, 0.9)';
      ctx.fillStyle = light
        ? 'rgba(185, 105, 35, 0.28)'
        : 'rgba(255, 185, 95, 0.26)';
      ctx.lineWidth = Math.max(1.6, 2.2 * cupScale);
      ctx.beginPath();
      ctx.moveTo(cupX - 20 * cupScale, cupTopY);
      ctx.lineTo(cupX - 13 * cupScale, cupBaseY);
      ctx.lineTo(cupX + 13 * cupScale, cupBaseY);
      ctx.lineTo(cupX + 20 * cupScale, cupTopY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Tea line inside the glass.
      ctx.strokeStyle = light
        ? 'rgba(175, 95, 25, 0.75)'
        : 'rgba(255, 190, 95, 0.82)';
      ctx.beginPath();
      ctx.moveTo(cupX - 16 * cupScale, cupTopY + 13 * cupScale);
      ctx.lineTo(cupX + 16 * cupScale, cupTopY + 13 * cupScale);
      ctx.stroke();
      // Saucer line.
      ctx.strokeStyle = light
        ? 'rgba(85, 50, 20, 0.58)'
        : 'rgba(245, 215, 175, 0.65)';
      ctx.beginPath();
      ctx.moveTo(cupX - 27 * cupScale, cupBaseY + 2 * cupScale);
      ctx.lineTo(cupX + 27 * cupScale, cupBaseY + 2 * cupScale);
      ctx.stroke();

      // Rising warm steam curls reaching into the upper-middle screen.
      const steamColor = light ? '175, 95, 25' : '255, 215, 155';
      for (let i = 0; i < steam.length; i += 1) {
        const curl = steam[i];
        curl.rise += curl.speed * 1.2 * seconds;
        if (curl.rise > 210 + steamLift) curl.rise = 0;
        const progress = curl.rise / (210 + steamLift);
        const fade = Math.sin(Math.min(1, progress * 1.15) * Math.PI);
        const baseX = cupX + curl.offset * cupScale + Math.sin(elapsed * 0.0008 + curl.phase) * 9;
        const baseY = cupTopY - 4 * cupScale - curl.rise * cupScale;
        const sway =
          Math.sin(elapsed * 0.0018 + curl.phase + progress * 3.6) *
          curl.sway *
          (0.5 + progress) *
          cupScale;
        const alpha = fade * steamAmt * 0.86;
        if (alpha <= 0.004) continue;
        ctx.strokeStyle = `rgba(${steamColor}, ${alpha})`;
        ctx.lineWidth = Math.max(1.2, curl.width * cupScale);
        ctx.beginPath();
        ctx.moveTo(baseX, baseY);
        ctx.bezierCurveTo(
          baseX + sway,
          baseY - 18 * cupScale,
          baseX - sway * 1.2,
          baseY - 36 * cupScale,
          baseX + Math.sin(elapsed * 0.0012 + curl.phase) * 10 * cupScale,
          baseY - 54 * cupScale
        );
        ctx.stroke();
      }

      // Pointer warmth: a gentle steam shimmer near the pointer.
      if (pointerActive) {
        ctx.fillStyle = light
          ? 'rgba(150, 95, 45, 0.07)'
          : 'rgba(255, 205, 150, 0.09)';
        ctx.beginPath();
        ctx.arc(pointerX * width, pointerY * height, 18 + (pressed ? 8 : 0), 0, TAU);
        ctx.fill();
      }

      ctx.restore();
      void dpr;
    },
  };
}

export const createChaiRain = createChaiRainRenderer;
export const chaiRainRenderer = createChaiRainRenderer;
export default createChaiRainRenderer;
