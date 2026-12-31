import type { LiveThemeRenderer } from '../types';

const TAU = Math.PI * 2;

interface BikeRider {
  x: number;
  lane: number;
  speed: number;
  direction: 1 | -1;
  scale: number;
  hue: number;
  wobble: number;
}

interface SkylineBlock {
  x: number;
  width: number;
  height: number;
  windows: number;
  seed: number;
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

function buildScene(
  width: number,
  height: number
): { blocks: SkylineBlock[]; riders: BikeRider[] } {
  const random = seededRandom(23);
  const blocks: SkylineBlock[] = [];
  const blockCount = clamp(Math.round(width / 85), 8, 20);
  const blockWidth = width / blockCount;
  for (let i = 0; i < blockCount; i += 1) {
    const h = height * (0.1 + random() * 0.25);
    blocks.push({
      x: i * blockWidth,
      width: blockWidth + 1,
      height: h,
      windows: 2 + Math.floor(random() * 3),
      seed: random() * 100,
    });
  }

  const riders: BikeRider[] = [];
  for (let i = 0; i < 5; i += 1) {
    riders.push({
      x: random(),
      lane: i % 2 === 0 ? -0.12 : 0.16,
      speed: 0.055 + random() * 0.055,
      direction: i % 3 === 0 ? -1 : 1,
      scale: 0.82 + random() * 0.38,
      hue: i % 2 === 0 ? 0 : 1,
      wobble: random() * TAU,
    });
  }
  return { blocks, riders };
}

export function createBikeRidersRenderer(): LiveThemeRenderer {
  let width = 1280;
  let height = 720;
  let dpr = 1;
  let blocks: SkylineBlock[] = [];
  let riders: BikeRider[] = [];
  let pointerX = 0.5;
  let pointerY = 0.5;
  let pointerActive = false;
  let pressed = false;

  const configure = (nextWidth: number, nextHeight: number, nextDpr: number) => {
    width = Math.max(1, nextWidth);
    height = Math.max(1, nextHeight);
    dpr = clamp(nextDpr || 1, 1, 2);
    const scene = buildScene(width, height);
    blocks = scene.blocks;
    riders = scene.riders;
  };

  return {
    id: 'bike-riders',
    name: 'Night Riders',
    tagline: 'Neon bikes gliding across a midnight skyline',
    init(nextWidth, nextHeight, nextDpr) {
      configure(nextWidth, nextHeight, nextDpr);
    },
    resize(nextWidth, nextHeight, nextDpr) {
      configure(nextWidth, nextHeight, nextDpr);
    },
    onPointer(x, y, isPressed) {
      pointerActive = true;
      pointerX = clamp(x / width, 0, 1);
      pointerY = clamp(y / height, 0, 1);
      pressed = isPressed;
    },
    render(ctx, dtMs, elapsedMs, options) {
      const dt = Number.isFinite(dtMs) ? clamp(dtMs, 0, 50) : 0;
      const elapsed = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
      const light = options?.colorScheme === 'light';
      const opacity = clamp(options?.opacity ?? 0.55, 0.25, 0.85);
      const horizon = height * 0.72;
      const parallax = pointerActive ? (pointerX - 0.5) * 10 : 0;

      ctx.save();
      ctx.fillStyle = light
        ? `rgba(240, 245, 252, ${0.2 * opacity})`
        : `rgba(2, 5, 12, ${0.28 * opacity})`;
      ctx.fillRect(0, 0, width, height);

      // Soft distant sky glow.
      ctx.fillStyle = light
        ? 'rgba(120, 150, 180, 0.08)'
        : 'rgba(40, 120, 180, 0.09)';
      ctx.beginPath();
      ctx.arc(width * 0.72, horizon * 0.28, Math.min(width, height) * 0.34, 0, TAU);
      ctx.fill();

      // Skyline silhouettes with sparse lit windows.
      const blockBase = light ? 'rgba(70, 84, 105, 0.2)' : 'rgba(10, 16, 28, 0.72)';
      const windowTone = light
        ? 'rgba(40, 75, 105, 0.28)'
        : 'rgba(120, 215, 255, 0.3)';
      for (let i = 0; i < blocks.length; i += 1) {
        const block = blocks[i];
        const bx = block.x + parallax * (0.4 + (i % 4) * 0.12);
        const by = horizon - block.height;
        ctx.fillStyle = blockBase;
        ctx.fillRect(bx, by, block.width, block.height);
        ctx.fillStyle = windowTone;
        const cols = Math.max(1, Math.min(3, Math.floor(block.width / 18)));
        const rows = Math.max(2, Math.min(4, Math.floor(block.height / 28)));
        for (let row = 0; row < rows; row += 1) {
          for (let col = 0; col < cols; col += 1) {
            const flicker = Math.sin(elapsed * 0.0004 + block.seed + row * 2.1 + col) > -0.55;
            if (!flicker) continue;
            const wx = bx + 6 + col * ((block.width - 10) / cols);
            const wy = by + 8 + row * 17;
            ctx.fillRect(Math.round(wx), Math.round(wy), 4, 6);
          }
        }
      }

      // Horizon road and reflection band.
      ctx.strokeStyle = light
        ? 'rgba(35, 45, 65, 0.22)'
        : 'rgba(170, 220, 255, 0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, horizon + 1);
      ctx.lineTo(width, horizon + 1);
      ctx.stroke();
      ctx.fillStyle = light
        ? 'rgba(80, 95, 120, 0.06)'
        : 'rgba(90, 180, 255, 0.05)';
      ctx.fillRect(0, horizon, width, height - horizon);

      // Speed streaks trailing through the scene.
      const streakCount = 14;
      for (let i = 0; i < streakCount; i += 1) {
        const speed = 0.11 + (i % 5) * 0.025;
        const lane = horizon - 18 - (i % 4) * 13;
        const span = 40 + (i % 3) * 28;
        const rawX = ((i * 127 + elapsed * 0.00022 * speed * 1000) % (width + 160)) - 80;
        const sx = i % 2 === 0 ? rawX : width - rawX;
        ctx.strokeStyle = light
          ? `rgba(30, 80, 120, ${0.07 + (i % 3) * 0.025})`
          : `rgba(160, 225, 255, ${0.08 + (i % 3) * 0.035})`;
        ctx.lineWidth = i % 4 === 0 ? 1.5 : 1;
        ctx.beginPath();
        ctx.moveTo(sx, lane);
        ctx.lineTo(sx + span * (i % 2 === 0 ? 1 : -1), lane);
        ctx.stroke();
      }

      // Riders cruising across the horizon.
      for (let i = 0; i < riders.length; i += 1) {
        const rider = riders[i];
        rider.x += rider.direction * rider.speed * (dt / 1000);
        if (rider.x > 1.16) rider.x = -0.16;
        if (rider.x < -0.16) rider.x = 1.16;
        const px = rider.x * width;
        const py =
          horizon +
          rider.lane * height +
          Math.sin(elapsed * 0.0018 + rider.wobble) * 1.4;
        const scale = rider.scale;
        const dir = rider.direction;
        const accent = rider.hue === 0
          ? light
            ? 'rgba(20, 100, 145, 0.55)'
            : 'rgba(100, 225, 255, 0.68)'
          : light
            ? 'rgba(130, 85, 25, 0.5)'
            : 'rgba(255, 204, 120, 0.62)';

        // Speed streaks behind each bike.
        for (let s = 0; s < 3; s += 1) {
          const len = (20 + s * 14) * scale;
          ctx.strokeStyle = light
            ? `rgba(40, 65, 90, ${0.1 - s * 0.02})`
            : `rgba(150, 225, 255, ${0.16 - s * 0.035})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(px - dir * (18 + s * 5) * scale, py - 14 * scale - s * 4);
          ctx.lineTo(px - dir * (18 * scale + len), py - 14 * scale - s * 4);
          ctx.stroke();
        }

        // Headlight cone.
        const coneLength = (pointerActive && pressed ? 74 : 58) * scale;
        const coneSpread = (14 + (pointerActive ? pointerY * 8 : 4)) * scale;
        const frontX = px + dir * 14 * scale;
        ctx.fillStyle = light
          ? 'rgba(180, 125, 25, 0.1)'
          : 'rgba(255, 236, 170, 0.11)';
        ctx.beginPath();
        ctx.moveTo(frontX, py - 8 * scale);
        ctx.lineTo(frontX + dir * coneLength, py - 8 * scale - coneSpread);
        ctx.lineTo(frontX + dir * coneLength, py - 8 * scale + coneSpread);
        ctx.closePath();
        ctx.fill();

        // Bicycle wheels and glowing frame.
        ctx.strokeStyle = accent;
        ctx.lineWidth = Math.max(1, 1.4 * scale);
        ctx.beginPath();
        ctx.arc(px - 8 * scale, py, 5.5 * scale, 0, TAU);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(px + 10 * scale, py, 5.5 * scale, 0, TAU);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(px - 8 * scale, py);
        ctx.lineTo(px + 1 * scale, py - 9 * scale);
        ctx.lineTo(px + 10 * scale, py);
        ctx.moveTo(px + 1 * scale, py - 9 * scale);
        ctx.lineTo(px + 7 * scale, py - 9 * scale);
        ctx.moveTo(px - 5 * scale, py - 8 * scale);
        ctx.lineTo(px + 2 * scale, py - 8 * scale);
        ctx.stroke();

        // Rider silhouette.
        ctx.strokeStyle = light
          ? 'rgba(18, 24, 34, 0.62)'
          : 'rgba(235, 246, 255, 0.72)';
        ctx.lineWidth = Math.max(1.2, 2 * scale);
        ctx.beginPath();
        ctx.moveTo(px + 1 * scale, py - 8 * scale);
        ctx.lineTo(px + 4 * scale * dir, py - 18 * scale);
        ctx.lineTo(px + 10 * scale * dir, py - 12 * scale);
        ctx.stroke();
        ctx.fillStyle = light
          ? 'rgba(18, 24, 34, 0.62)'
          : 'rgba(235, 246, 255, 0.76)';
        ctx.beginPath();
        ctx.arc(px + 6 * scale * dir, py - 22 * scale, 3.2 * scale, 0, TAU);
        ctx.fill();

        // Red/amber tail light dot.
        ctx.fillStyle = light
          ? 'rgba(190, 55, 40, 0.55)'
          : 'rgba(255, 110, 90, 0.78)';
        ctx.beginPath();
        ctx.arc(px - 15 * scale * dir, py - 10 * scale, 1.6 * scale, 0, TAU);
        ctx.fill();
      }

      // Subtle road reflection aligned with the pointer when interactive.
      if (pointerActive) {
        const glowX = pointerX * width;
        const glowAlpha = light ? 0.06 : 0.1;
        ctx.fillStyle = light
          ? `rgba(40, 90, 130, ${glowAlpha})`
          : `rgba(100, 210, 255, ${glowAlpha})`;
        ctx.beginPath();
        ctx.arc(glowX, horizon + 12, 26 + (pressed ? 10 : 0), 0, TAU);
        ctx.fill();
      }

      ctx.restore();
      void dpr;
    },
  };
}

export const createBikeRiders = createBikeRidersRenderer;
export const bikeRidersRenderer = createBikeRidersRenderer;
export default createBikeRidersRenderer;
