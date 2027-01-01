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
  for (let i = 0; i < 7; i += 1) {
    const upperDeck = i >= 4;
    riders.push({
      x: random(),
      lane: upperDeck
        ? -0.42 + (i - 4) * 0.055
        : i % 2 === 0
          ? -0.06
          : 0.07,
      speed: (upperDeck ? 0.065 : 0.075) + random() * 0.055,
      direction: i % 2 === 0 ? 1 : -1,
      scale: (upperDeck ? 0.78 : 0.96) + random() * 0.34,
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
      const horizon = height * 0.65;
      const upperDeckY = height * 0.24;
      const parallax = pointerActive ? (pointerX - 0.5) * 12 : 0;

      ctx.save();

      // Twinkling skyline stars / drones in the upper viewport so top/header/Stories areas feel alive.
      for (let s = 0; s < 22; s += 1) {
        const sx = ((s * 97 + Math.sin(elapsed * 0.0003 + s) * 14) % width + width) % width;
        const sy = height * (0.05 + ((s * 43) % 34) * 0.01);
        const twinkle = 0.45 + Math.sin(elapsed * 0.003 + s * 1.9) * 0.45;
        ctx.fillStyle =
          s % 3 === 0
            ? light
              ? `rgba(195, 105, 15, ${0.42 + twinkle * 0.38})`
              : `rgba(255, 200, 105, ${0.48 + twinkle * 0.45})`
            : light
              ? `rgba(15, 110, 175, ${0.42 + twinkle * 0.38})`
              : `rgba(95, 225, 255, ${0.5 + twinkle * 0.45})`;
        const sz = s % 4 === 0 ? 3 : 2;
        ctx.fillRect(Math.round(sx), Math.round(sy), sz, sz);
      }

      // Soft distant sky glow.
      ctx.fillStyle = light
        ? 'rgba(25, 125, 195, 0.16)'
        : 'rgba(35, 155, 235, 0.2)';
      ctx.beginPath();
      ctx.arc(width * 0.72, horizon * 0.3, Math.min(width, height) * 0.34, 0, TAU);
      ctx.fill();

      // Upper elevated neon skyway rail (visible behind Profile, Settings & Stories).
      ctx.strokeStyle = light
        ? 'rgba(15, 105, 165, 0.38)'
        : 'rgba(95, 215, 255, 0.42)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, upperDeckY + 2);
      ctx.lineTo(width, upperDeckY + 2);
      ctx.stroke();

      // Skyline silhouettes with bright lit windows.
      const blockBase = light ? 'rgba(55, 75, 105, 0.26)' : 'rgba(16, 28, 48, 0.82)';
      const windowTone = light
        ? 'rgba(15, 105, 165, 0.65)'
        : 'rgba(110, 228, 255, 0.78)';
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
        ? 'rgba(15, 95, 155, 0.5)'
        : 'rgba(130, 225, 255, 0.58)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, horizon + 1);
      ctx.lineTo(width, horizon + 1);
      ctx.stroke();
      ctx.fillStyle = light
        ? 'rgba(35, 110, 175, 0.12)'
        : 'rgba(70, 180, 255, 0.14)';
      ctx.fillRect(0, horizon, width, height - horizon);

      // Speed streaks trailing through both upper and main lanes.
      const streakCount = 16;
      for (let i = 0; i < streakCount; i += 1) {
        const speed = 0.13 + (i % 5) * 0.03;
        const lane =
          i >= 11
            ? upperDeckY - 6 - ((i - 11) % 3) * 14
            : horizon - 18 - (i % 5) * 22;
        const span = 46 + (i % 3) * 32;
        const rawX = ((i * 127 + elapsed * 0.00026 * speed * 1000) % (width + 160)) - 80;
        const sx = i % 2 === 0 ? rawX : width - rawX;
        ctx.strokeStyle = light
          ? `rgba(15, 110, 170, ${0.26 + (i % 3) * 0.08})`
          : `rgba(125, 230, 255, ${0.32 + (i % 3) * 0.1})`;
        ctx.lineWidth = i % 3 === 0 ? 1.8 : 1.2;
        ctx.beginPath();
        ctx.moveTo(sx, lane);
        ctx.lineTo(sx + span * (i % 2 === 0 ? 1 : -1), lane);
        ctx.stroke();
      }

      // Riders cruising across both the upper skyway and main horizon.
      for (let i = 0; i < riders.length; i += 1) {
        const rider = riders[i];
        rider.x += rider.direction * rider.speed * (dt / 1000);
        if (rider.x > 1.16) rider.x = -0.16;
        if (rider.x < -0.16) rider.x = 1.16;
        const px = rider.x * width;
        const py =
          horizon +
          rider.lane * height +
          Math.sin(elapsed * 0.0018 + rider.wobble) * 1.6;
        const scale = rider.scale;
        const dir = rider.direction;
        const accent = rider.hue === 0
          ? light
            ? 'rgba(10, 125, 185, 0.9)'
            : 'rgba(80, 235, 255, 0.96)'
          : light
            ? 'rgba(195, 105, 15, 0.88)'
            : 'rgba(255, 205, 95, 0.95)';

        // Speed streaks behind each bike.
        for (let s = 0; s < 3; s += 1) {
          const len = (24 + s * 16) * scale;
          ctx.strokeStyle = light
            ? `rgba(15, 105, 160, ${0.34 - s * 0.07})`
            : `rgba(130, 232, 255, ${0.46 - s * 0.09})`;
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.moveTo(px - dir * (18 + s * 5) * scale, py - 14 * scale - s * 4);
          ctx.lineTo(px - dir * (18 * scale + len), py - 14 * scale - s * 4);
          ctx.stroke();
        }

        // Headlight cone.
        const coneLength = (pointerActive && pressed ? 82 : 66) * scale;
        const coneSpread = (15 + (pointerActive ? pointerY * 8 : 5)) * scale;
        const frontX = px + dir * 14 * scale;
        ctx.fillStyle = light
          ? 'rgba(215, 140, 20, 0.24)'
          : 'rgba(255, 232, 145, 0.28)';
        ctx.beginPath();
        ctx.moveTo(frontX, py - 8 * scale);
        ctx.lineTo(frontX + dir * coneLength, py - 8 * scale - coneSpread);
        ctx.lineTo(frontX + dir * coneLength, py - 8 * scale + coneSpread);
        ctx.closePath();
        ctx.fill();

        // Bicycle wheels and glowing frame.
        ctx.strokeStyle = accent;
        ctx.lineWidth = Math.max(1.6, 2.1 * scale);
        ctx.beginPath();
        ctx.arc(px - 8 * scale, py, 5.8 * scale, 0, TAU);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(px + 10 * scale, py, 5.8 * scale, 0, TAU);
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
          ? 'rgba(15, 23, 38, 0.86)'
          : 'rgba(240, 250, 255, 0.94)';
        ctx.lineWidth = Math.max(1.6, 2.3 * scale);
        ctx.beginPath();
        ctx.moveTo(px + 1 * scale, py - 8 * scale);
        ctx.lineTo(px + 4 * scale * dir, py - 18 * scale);
        ctx.lineTo(px + 10 * scale * dir, py - 12 * scale);
        ctx.stroke();
        ctx.fillStyle = light
          ? 'rgba(15, 23, 38, 0.88)'
          : 'rgba(240, 250, 255, 0.96)';
        ctx.beginPath();
        ctx.arc(px + 6 * scale * dir, py - 22 * scale, 3.4 * scale, 0, TAU);
        ctx.fill();

        // Red/amber tail light dot.
        ctx.fillStyle = light
          ? 'rgba(220, 45, 35, 0.88)'
          : 'rgba(255, 95, 80, 0.98)';
        ctx.beginPath();
        ctx.arc(px - 15 * scale * dir, py - 10 * scale, 2.2 * scale, 0, TAU);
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
