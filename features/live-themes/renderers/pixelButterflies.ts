import type { LiveThemeRenderer } from '../types';

const TAU = Math.PI * 2;

interface PixelButterfly {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  flapSpeed: number;
  size: number;
  palette: number;
  drift: number;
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

function buildButterflies(width: number, height: number): PixelButterfly[] {
  const random = seededRandom(41);
  const butterflies: PixelButterfly[] = [];
  for (let i = 0; i < 14; i += 1) {
    butterflies.push({
      x: width * (0.08 + random() * 0.84),
      y: height * (0.08 + random() * 0.72),
      vx: (random() - 0.5) * 34,
      vy: (random() - 0.5) * 22,
      phase: random() * TAU,
      flapSpeed: 3.4 + random() * 2.2,
      size: 3 + (i % 2),
      palette: i % 3,
      drift: random() * TAU,
    });
  }
  return butterflies;
}

function butterflyColors(light: boolean, palette: number): [string, string, string] {
  if (light) {
    if (palette === 0) {
      return [
        'rgba(15, 115, 185, 0.88)',
        'rgba(55, 150, 215, 0.72)',
        'rgba(15, 25, 42, 0.92)',
      ];
    }
    if (palette === 1) {
      return [
        'rgba(205, 95, 25, 0.86)',
        'rgba(230, 145, 70, 0.7)',
        'rgba(32, 20, 12, 0.92)',
      ];
    }
    return [
      'rgba(18, 135, 95, 0.85)',
      'rgba(65, 175, 135, 0.7)',
      'rgba(16, 32, 26, 0.9)',
    ];
  }
  if (palette === 0) {
    return [
      'rgba(95, 230, 255, 0.96)',
      'rgba(55, 170, 235, 0.78)',
      'rgba(240, 250, 255, 0.98)',
    ];
  }
  if (palette === 1) {
    return [
      'rgba(255, 195, 105, 0.95)',
      'rgba(240, 130, 70, 0.76)',
      'rgba(255, 248, 232, 0.96)',
    ];
  }
  return [
    'rgba(130, 245, 190, 0.94)',
    'rgba(70, 185, 145, 0.75)',
    'rgba(240, 255, 248, 0.96)',
  ];
}

export function createPixelButterfliesRenderer(): LiveThemeRenderer {
  let width = 1280;
  let height = 720;
  let dpr = 1;
  let butterflies: PixelButterfly[] = [];
  let pointerX = 0;
  let pointerY = 0;
  let pointerActive = false;
  let pressed = false;

  const configure = (nextWidth: number, nextHeight: number, nextDpr: number) => {
    width = Math.max(1, nextWidth);
    height = Math.max(1, nextHeight);
    dpr = clamp(nextDpr || 1, 1, 2);
    butterflies = buildButterflies(width, height);
    pointerX = width * 0.5;
    pointerY = height * 0.45;
  };

  return {
    id: 'pixel-butterflies',
    name: 'Pixel Butterflies',
    tagline: 'Crisp pixel wings drifting toward your touch',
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
    },
    render(ctx, dtMs, elapsedMs, options) {
      const dt = Number.isFinite(dtMs) ? clamp(dtMs, 0, 50) : 0;
      const elapsed = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
      const light = options?.colorScheme === 'light';
      const seconds = dt / 1000;

      ctx.save();

      // Soft pixel-sparkle ambience across the canvas.
      ctx.fillStyle = light
        ? 'rgba(20, 95, 150, 0.22)'
        : 'rgba(130, 220, 255, 0.26)';
      const grid = 32;
      for (let i = 0; i < 16; i += 1) {
        const gx = ((i * 97 + elapsed * 0.004) % (width + grid)) - grid;
        const gy = ((i * 173 + elapsed * 0.002) % (height + grid)) - grid;
        ctx.fillRect(Math.round(gx / 4) * 4, Math.round(gy / 4) * 4, 2.5, 2.5);
      }

      for (let i = 0; i < butterflies.length; i += 1) {
        const bug = butterflies[i];
        bug.phase += bug.flapSpeed * seconds * TAU * 0.55;
        bug.drift += seconds * (0.6 + (i % 3) * 0.15);

        if (pointerActive) {
          const dx = pointerX - bug.x;
          const dy = pointerY - bug.y;
          const distance = Math.hypot(dx, dy) || 1;
          const pull = pressed ? 36 : 20;
          if (distance > 18) {
            const ease = Math.min(1, distance / 160);
            bug.vx += (dx / distance) * pull * ease * seconds;
            bug.vy += (dy / distance) * pull * ease * seconds;
          }
          // Gentle orbital flutter near the pointer.
          bug.vx += (-dy / distance) * 8 * seconds;
          bug.vy += (dx / distance) * 8 * seconds;
        }

        bug.vx += Math.sin(bug.drift * 1.4) * 12 * seconds;
        bug.vy += Math.cos(bug.drift * 1.1) * 9 * seconds;
        bug.vx *= 0.985;
        bug.vy *= 0.985;
        const maxSpeed = pointerActive ? 78 : 48;
        const speed = Math.hypot(bug.vx, bug.vy);
        if (speed > maxSpeed) {
          bug.vx = (bug.vx / speed) * maxSpeed;
          bug.vy = (bug.vy / speed) * maxSpeed;
        }

        // When not actively pulled, keep a calm wandering baseline pace.
        if (!pointerActive) {
          bug.vx += 9 * seconds * Math.cos(bug.drift);
          bug.vy += 6 * seconds * Math.sin(bug.drift * 0.8);
        }

        bug.x += bug.vx * seconds;
        bug.y += bug.vy * seconds;

        const margin = 24;
        if (bug.x < margin) {
          bug.x = margin;
          bug.vx = Math.abs(bug.vx);
        } else if (bug.x > width - margin) {
          bug.x = width - margin;
          bug.vx = -Math.abs(bug.vx);
        }
        if (bug.y < margin) {
          bug.y = margin;
          bug.vy = Math.abs(bug.vy);
        } else if (bug.y > height - margin) {
          bug.y = height - margin;
          bug.vy = -Math.abs(bug.vy);
        }

        const px = Math.round(bug.x / 2) * 2;
        const py = Math.round(bug.y / 2) * 2;
        const unit = bug.size;
        const facing = bug.vx >= 0 ? 1 : -1;
        const flap = Math.sin(bug.phase + bug.drift);
        const wingHeight = flap > 0.15 ? 2 : flap > -0.45 ? 1.5 : 1;
        const [wing, wingSoft, body] = butterflyColors(light, bug.palette);

        // Pixel-art butterfly: blocky wings and segmented body.
        ctx.fillStyle = wing;
        // Upper wings.
        for (let row = 0; row < 2; row += 1) {
          const span = Math.round((2 - row * 0.5) * wingHeight * 1.4);
          ctx.fillRect(px + facing * unit * (1 + row), py - unit * (2 + row), span * unit, unit);
          ctx.fillRect(px - facing * unit * (1 + row) - (span - 1) * unit, py - unit * (2 + row), span * unit, unit);
        }
        // Lower wings.
        ctx.fillStyle = wingSoft;
        ctx.fillRect(px + facing * unit, py + unit * 0, Math.max(1, Math.round(wingHeight)) * unit, unit);
        ctx.fillRect(px - facing * unit - (Math.max(1, Math.round(wingHeight)) - 1) * unit, py + unit * 0, Math.max(1, Math.round(wingHeight)) * unit, unit);
        // Wing pixels / spots.
        ctx.fillStyle = wing;
        ctx.fillRect(px + facing * unit * 2, py - unit * 2, unit, unit);
        ctx.fillRect(px - facing * unit * 3, py - unit * 2, unit, unit);

        // Body and antennae pixels.
        ctx.fillStyle = body;
        ctx.fillRect(px, py - unit * 2, unit, unit * 4);
        ctx.fillRect(px + facing * unit, py - unit * 3, unit, unit);
        ctx.fillRect(px - facing * unit, py - unit * 3, unit, unit);
        ctx.fillRect(px + facing * unit * 2, py - unit * 4, unit, unit);
        ctx.fillRect(px - facing * unit * 2, py - unit * 4, unit, unit);
      }

      // Pointer/tap dot that attracts the butterflies.
      if (pointerActive) {
        const pulse = 0.5 + Math.sin(elapsed * 0.004) * 0.5;
        ctx.strokeStyle = light
          ? 'rgba(30, 65, 95, 0.22)'
          : 'rgba(175, 230, 255, 0.28)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(pointerX, pointerY, 9 + pulse * 5 + (pressed ? 4 : 0), 0, TAU);
        ctx.stroke();
        ctx.fillStyle = light
          ? 'rgba(25, 60, 90, 0.3)'
          : 'rgba(215, 245, 255, 0.45)';
        ctx.fillRect(pointerX - 1, pointerY - 1, 2, 2);
      }

      ctx.restore();
      void dpr;
    },
  };
}

export const createPixelButterflies = createPixelButterfliesRenderer;
export const pixelButterfliesRenderer = createPixelButterfliesRenderer;
export default createPixelButterfliesRenderer;
