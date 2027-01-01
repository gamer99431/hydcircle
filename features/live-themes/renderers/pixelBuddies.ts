import type { LiveThemeRenderer } from '../types';

const TAU = Math.PI * 2;

interface PixelBuddy {
  x: number;
  speed: number;
  direction: 1 | -1;
  phase: number;
  kind: number;
  hop: number;
  hopVelocity: number;
  wave: number;
  scale: number;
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

function buildBuddies(width: number): PixelBuddy[] {
  const random = seededRandom(91);
  const buddies: PixelBuddy[] = [];
  for (let i = 0; i < 4; i += 1) {
    buddies.push({
      x: width * (0.14 + i * 0.23 + random() * 0.05),
      speed: 18 + random() * 18,
      direction: i % 2 === 0 ? 1 : -1,
      phase: random() * TAU,
      kind: i,
      hop: 0,
      hopVelocity: 0,
      wave: random() * TAU,
      scale: 1 + (i % 2) * 0.12,
    });
  }
  return buddies;
}

function drawBuddy(
  ctx: CanvasRenderingContext2D,
  kind: number,
  px: number,
  groundY: number,
  unit: number,
  facing: 1 | -1,
  hop: number,
  wave: number,
  light: boolean,
  elapsed: number
): void {
  const body = light
    ? 'rgba(18, 25, 40, 0.88)'
    : 'rgba(235, 244, 255, 0.94)';
  const soft = light
    ? 'rgba(45, 75, 110, 0.7)'
    : 'rgba(140, 200, 245, 0.8)';
  const accent = light
    ? 'rgba(15, 115, 180, 0.88)'
    : 'rgba(90, 230, 255, 0.96)';
  const y = Math.round(groundY - hop);

  // Shadow stays on the ground while the buddy hops.
  ctx.fillStyle = light
    ? 'rgba(20, 25, 40, 0.1)'
    : 'rgba(0, 0, 0, 0.32)';
  ctx.fillRect(px - unit * 5, groundY + unit, unit * 10, Math.max(1, unit * 0.6));

  const step = Math.sin(elapsed * 0.008 + px * 0.02) > 0 ? 1 : 0;

  if (kind === 0) {
    // Bunny companion with tall pixel ears.
    ctx.fillStyle = body;
    ctx.fillRect(px - unit * 4, y - unit * 7, unit * 8, unit * 7);
    ctx.fillRect(px - unit * 3, y - unit * 12, unit * 2, unit * 5);
    ctx.fillRect(px + unit * 1, y - unit * 12, unit * 2, unit * 5);
    ctx.fillRect(px - unit * 4, y - unit * 8, unit * 8, unit * 3);
    ctx.fillStyle = soft;
    ctx.fillRect(px + facing * unit * 2, y - unit * 4, unit * 2, unit * 2);
    ctx.fillStyle = accent;
    ctx.fillRect(px + facing * unit * 2 + (facing > 0 ? 0 : unit), y - unit * 7, unit, unit);
    // Feet.
    ctx.fillStyle = body;
    ctx.fillRect(px - unit * 5, y, unit * 3, unit * 2);
    ctx.fillRect(px + unit * 2, y, unit * 3, unit * 2);
    // Tail.
    ctx.fillStyle = soft;
    ctx.fillRect(px - facing * unit * 5, y - unit * 4, unit * 2, unit * 2);
  } else if (kind === 1) {
    // Tiny robot companion with blinking antenna.
    ctx.fillStyle = body;
    ctx.fillRect(px - unit * 5, y - unit * 8, unit * 10, unit * 7);
    ctx.fillRect(px - unit * 4, y - unit * 11, unit * 8, unit * 3);
    ctx.fillRect(px - unit * 1, y - unit * 14, unit * 2, unit * 3);
    ctx.fillStyle = accent;
    ctx.fillRect(px - unit, y - unit * 15, unit * 2, unit * 2);
    ctx.fillRect(px - unit * 3, y - unit * 9, unit * 2, unit * 2);
    ctx.fillRect(px + unit * 1, y - unit * 9, unit * 2, unit * 2);
    ctx.fillStyle = soft;
    ctx.fillRect(px - unit * 3, y - unit * 1, unit * 2, unit * 3 + step * unit);
    ctx.fillRect(px + unit * 1, y - unit * 1, unit * 2, unit * 3 + (1 - step) * unit);
    // Waving antenna arm.
    const armLift = Math.round((Math.sin(wave) * 0.5 + 0.5) * unit * 3);
    ctx.fillStyle = body;
    ctx.fillRect(px + facing * unit * 5, y - unit * 6 - armLift, unit * 2, unit * 4);
  } else if (kind === 2) {
    // Fox-like companion with pointy pixel ears and a swishing tail.
    ctx.fillStyle = body;
    ctx.fillRect(px - unit * 4, y - unit * 7, unit * 8, unit * 7);
    ctx.fillRect(px - unit * 3, y - unit * 11, unit * 6, unit * 4);
    ctx.fillRect(px - unit * 3, y - unit * 13, unit * 2, unit * 3);
    ctx.fillRect(px + unit * 1, y - unit * 13, unit * 2, unit * 3);
    ctx.fillStyle = soft;
    ctx.fillRect(px - unit * 2, y - unit * 4, unit * 4, unit * 3);
    ctx.fillStyle = accent;
    ctx.fillRect(px + facing * unit * 2, y - unit * 9, unit, unit);
    const tailSwing = Math.round(Math.sin(elapsed * 0.006 + wave) * unit);
    ctx.fillStyle = body;
    ctx.fillRect(px - facing * unit * 7, y - unit * 5 + tailSwing, unit * 3, unit * 2);
    ctx.fillRect(px - facing * unit * 9, y - unit * 7 + tailSwing, unit * 2, unit * 3);
    ctx.fillStyle = soft;
    ctx.fillRect(px - unit * 3, y, unit * 2, unit * 2);
    ctx.fillRect(px + unit * 1, y, unit * 2, unit * 2);
  } else {
    // Slime/blob companion with a bobbing crown.
    const bob = Math.round(Math.sin(elapsed * 0.006 + wave) * unit);
    ctx.fillStyle = body;
    ctx.fillRect(px - unit * 4, y - unit * 5 + bob, unit * 8, unit * 6 - bob);
    ctx.fillRect(px - unit * 3, y - unit * 8 + bob, unit * 6, unit * 3);
    ctx.fillRect(px - unit * 2, y - unit * 10 + bob, unit * 4, unit * 2);
    ctx.fillStyle = accent;
    ctx.fillRect(px - unit * 2, y - unit * 6 + bob, unit * 2, unit * 2);
    ctx.fillRect(px + unit * 1, y - unit * 6 + bob, unit * 2, unit * 2);
    ctx.fillStyle = soft;
    ctx.fillRect(px - unit * 1, y - unit * 3, unit * 2, unit);
    // Waving little side nub.
    const waveLift = Math.round((Math.sin(wave + 1) * 0.5 + 0.5) * unit * 2);
    ctx.fillStyle = body;
    ctx.fillRect(px + facing * unit * 5, y - unit * 5 - waveLift, unit * 2, unit * 2);
  }
}

export function createPixelBuddiesRenderer(): LiveThemeRenderer {
  let width = 1280;
  let height = 720;
  let dpr = 1;
  let buddies: PixelBuddy[] = [];
  let pointerX = 0;
  let pointerY = 0;
  let pointerActive = false;
  let pressed = false;

  const configure = (nextWidth: number, nextHeight: number, nextDpr: number) => {
    width = Math.max(1, nextWidth);
    height = Math.max(1, nextHeight);
    dpr = clamp(nextDpr || 1, 1, 2);
    buddies = buildBuddies(width);
    pointerX = width * 0.5;
    pointerY = height * 0.7;
  };

  return {
    id: 'pixel-buddies',
    name: 'Pixel Buddies',
    tagline: 'Tiny pixel companions strolling along the edge',
    init(nextWidth, nextHeight, nextDpr) {
      configure(nextWidth, nextHeight, nextDpr);
    },
    resize(nextWidth, nextHeight, nextDpr) {
      configure(nextWidth, nextHeight, nextDpr);
    },
    onPointer(x, y, isPressed) {
      pointerActive = true;
      pointerX = clamp(x, 0, width);
      pointerY = clamp(y, 0, height);
      pressed = isPressed;
      if (isPressed) {
        for (let i = 0; i < buddies.length; i += 1) {
          if (Math.abs(buddies[i].x - pointerX) < 110) {
            buddies[i].hopVelocity = 150;
            buddies[i].wave = 0;
          }
        }
      }
    },
    render(ctx, dtMs, elapsedMs, options) {
      const dt = Number.isFinite(dtMs) ? clamp(dtMs, 0, 50) : 0;
      const elapsed = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
      const light = options?.colorScheme === 'light';
      const seconds = dt / 1000;
      const upperShelfY = height * 0.25;
      const lowerShelfY = height * 0.72;
      const unit = clamp(Math.round(Math.min(width, height) / 140), 3, 5);

      ctx.save();

      // Two floating pixel shelves (upper & above-bottom-nav) so buddies are visible on every screen.
      ctx.strokeStyle = light
        ? 'rgba(25, 65, 110, 0.34)'
        : 'rgba(135, 205, 250, 0.42)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, upperShelfY + unit * 2.5);
      ctx.lineTo(width, upperShelfY + unit * 2.5);
      ctx.moveTo(0, lowerShelfY + unit * 2.5);
      ctx.lineTo(width, lowerShelfY + unit * 2.5);
      ctx.stroke();

      // Floating pixel stars & dust across upper, middle, and lower viewport.
      for (let i = 0; i < 18; i += 1) {
        const dx = ((i * 137 + elapsed * 0.006) % (width + 20)) - 10;
        const dy = height * (0.08 + ((i * 41) % 72) * 0.01);
        ctx.fillStyle =
          i % 3 === 0
            ? light
              ? 'rgba(200, 105, 20, 0.55)'
              : 'rgba(255, 205, 110, 0.65)'
            : light
              ? 'rgba(15, 115, 175, 0.45)'
              : 'rgba(120, 225, 255, 0.55)';
        ctx.fillRect(Math.round(dx / 3) * 3, Math.round(dy), Math.max(2, unit * 0.7), Math.max(2, unit * 0.7));
      }

      for (let i = 0; i < buddies.length; i += 1) {
        const buddy = buddies[i];
        const shelfY = i % 2 === 0 ? upperShelfY : lowerShelfY;
        if (pointerActive) {
          const towardPointer = pointerX >= buddy.x ? 1 : -1;
          if (Math.abs(pointerX - buddy.x) > 6) {
            buddy.direction = towardPointer as 1 | -1;
          }
          const proximity = clamp(1 - Math.abs(pointerX - buddy.x) / 150, 0, 1);
          if (pressed && proximity > 0.7 && buddy.hop <= 0) {
            buddy.hopVelocity = 140 + proximity * 70;
          }
        }

        // Gentle stroll, except while hopping.
        if (buddy.hop <= 0) {
          buddy.x += buddy.direction * (buddy.speed * 1.25) * seconds;
          buddy.phase += seconds * 2.4;
        }
        buddy.wave += seconds * 2.6;
        const margin = unit * 10;
        if (buddy.x < margin) {
          buddy.x = margin;
          buddy.direction = 1;
        } else if (buddy.x > width - margin) {
          buddy.x = width - margin;
          buddy.direction = -1;
        }

        // Simple vertical hop physics.
        if (buddy.hop > 0 || buddy.hopVelocity > 0) {
          buddy.hop += buddy.hopVelocity * seconds;
          buddy.hopVelocity -= 420 * seconds;
          if (buddy.hop <= 0) {
            buddy.hop = 0;
            buddy.hopVelocity = 0;
          }
        }

        const px = Math.round(buddy.x / 2) * 2;
        const idleHop = Math.max(0, Math.sin(buddy.phase)) * unit * 0.9;
        const normalWave = Math.sin(buddy.wave) * 0.4 + 0.5;
        drawBuddy(
          ctx,
          buddy.kind,
          px,
          shelfY,
          unit * buddy.scale,
          buddy.direction,
          buddy.hop + idleHop,
          buddy.wave + normalWave,
          light,
          elapsed
        );
      }

      // Pointer marker: a tiny pixel sparkle so touch feels acknowledged.
      if (pointerActive) {
        const pulse = Math.sin(elapsed * 0.006) * 0.5 + 0.5;
        ctx.fillStyle = light
          ? 'rgba(35, 65, 95, 0.25)'
          : 'rgba(180, 225, 255, 0.32)';
        const s = Math.max(1, Math.round(unit * (0.6 + pulse * 0.4)));
        ctx.fillRect(pointerX - s, pointerY, s * 2, 1);
        ctx.fillRect(pointerX, pointerY - s, 1, s * 2);
      }

      ctx.restore();
      void dpr;
    },
  };
}

export const createPixelBuddies = createPixelBuddiesRenderer;
export const pixelBuddiesRenderer = createPixelBuddiesRenderer;
export default createPixelBuddiesRenderer;
