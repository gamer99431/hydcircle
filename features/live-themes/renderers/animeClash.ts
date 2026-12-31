import type { LiveThemeRenderer } from '../types';

const TAU = Math.PI * 2;

interface Ember {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  warmth: number;
}

interface SlashArc {
  radius: number;
  speed: number;
  offset: number;
  width: number;
  direction: 1 | -1;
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

function makeEmber(width: number, height: number, random: () => number): Ember {
  return {
    x: random() * width,
    y: height * (0.35 + random() * 0.65),
    vx: (random() - 0.5) * 16,
    vy: -(14 + random() * 34),
    size: 1 + random() * 2.2,
    life: random() * 3,
    maxLife: 2.4 + random() * 3.2,
    warmth: random(),
  };
}

export function createAnimeClashRenderer(): LiveThemeRenderer {
  let width = 1280;
  let height = 720;
  let dpr = 1;
  let embers: Ember[] = [];
  let arcs: SlashArc[] = [];
  let pointerX = 0.5;
  let pointerY = 0.5;
  let pointerActive = false;
  let pressed = false;

  const configure = (nextWidth: number, nextHeight: number, nextDpr: number) => {
    width = Math.max(1, nextWidth);
    height = Math.max(1, nextHeight);
    dpr = clamp(nextDpr || 1, 1, 2);
    const random = seededRandom(77);
    embers = [];
    for (let i = 0; i < 56; i += 1) {
      embers.push(makeEmber(width, height, random));
    }
    arcs = [
      { radius: 0.34, speed: 0.00055, offset: 0, width: 16, direction: 1 },
      { radius: 0.43, speed: 0.00042, offset: 2.1, width: 11, direction: -1 },
      { radius: 0.25, speed: 0.00068, offset: 4.2, width: 7, direction: 1 },
    ];
  };

  return {
    id: 'anime-clash',
    name: 'Obsidian Clash',
    tagline: 'Sweeping blade arcs and drifting embers',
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
      const focusX = width * (pointerActive ? 0.5 + (pointerX - 0.5) * 0.16 : 0.5);
      const focusY = height * (pointerActive ? 0.5 + (pointerY - 0.5) * 0.16 : 0.48);
      const scale = Math.min(width, height);

      ctx.save();
      ctx.fillStyle = light
        ? `rgba(242, 243, 248, ${0.22 * opacity})`
        : `rgba(3, 3, 7, ${0.34 * opacity})`;
      ctx.fillRect(0, 0, width, height);

      // Ground plane and spine of light.
      ctx.fillStyle = light
        ? 'rgba(25, 25, 32, 0.06)'
        : 'rgba(180, 190, 230, 0.05)';
      ctx.fillRect(0, height * 0.76, width, height * 0.24);
      ctx.strokeStyle = light
        ? 'rgba(25, 25, 35, 0.14)'
        : 'rgba(220, 228, 255, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, height * 0.76);
      ctx.lineTo(width, height * 0.76);
      ctx.stroke();

      // Distant duelists in silhouette, braced toward the clash point.
      const silhouette = light
        ? 'rgba(15, 15, 22, 0.58)'
        : 'rgba(225, 230, 248, 0.62)';
      const leftX = width * 0.27;
      const rightX = width * 0.73;
      const groundY = height * 0.76;
      const figureH = scale * 0.26;
      for (let side = 0; side < 2; side += 1) {
        const dir = side === 0 ? 1 : -1;
        const fx = side === 0 ? leftX : rightX;
        const lean = Math.sin(elapsed * 0.0012 + side * Math.PI) * 3;
        const headX = fx + dir * 8 + lean;
        const headY = groundY - figureH;
        ctx.fillStyle = silhouette;
        ctx.beginPath();
        ctx.arc(headX, headY, figureH * 0.12, 0, TAU);
        ctx.fill();
        // Torso and cloak wedge.
        ctx.beginPath();
        ctx.moveTo(headX - dir * figureH * 0.09, headY + figureH * 0.1);
        ctx.lineTo(headX + dir * figureH * 0.13, headY + figureH * 0.16);
        ctx.lineTo(fx + dir * figureH * 0.22, groundY);
        ctx.lineTo(fx - dir * figureH * 0.22, groundY);
        ctx.closePath();
        ctx.fill();
        // Legs.
        ctx.beginPath();
        ctx.moveTo(fx - figureH * 0.12, groundY);
        ctx.lineTo(fx - figureH * 0.18, groundY + figureH * 0.08);
        ctx.moveTo(fx + figureH * 0.12, groundY);
        ctx.lineTo(fx + figureH * 0.18, groundY + figureH * 0.08);
        ctx.strokeStyle = silhouette;
        ctx.lineWidth = Math.max(2, figureH * 0.045);
        ctx.stroke();
        // Blade line toward the clash.
        const bladeTipX = focusX - dir * scale * 0.06;
        const bladeTipY = focusY + scale * 0.04;
        ctx.strokeStyle = light
          ? 'rgba(20, 40, 65, 0.42)'
          : 'rgba(180, 230, 255, 0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(headX + dir * figureH * 0.1, headY + figureH * 0.32);
        ctx.lineTo(bladeTipX, bladeTipY);
        ctx.stroke();
      }

      // Sweeping energy arcs around the clash point.
      for (let a = 0; a < arcs.length; a += 1) {
        const arc = arcs[a];
        const phase = elapsed * arc.speed * arc.direction + arc.offset;
        const radius = scale * arc.radius;
        const span = 1.05 + Math.sin(elapsed * 0.0007 + a) * 0.55;
        const start = phase;
        const end = phase + span * arc.direction;
        const low = Math.min(start, end);
        const high = Math.max(start, end);

        // Layered trail gives the blade a soft kinetic tail.
        for (let layer = 0; layer < 3; layer += 1) {
          const lw = Math.max(1, arc.width * (1 - layer * 0.28));
          const alpha = (0.3 - layer * 0.085) * (0.7 + opacity * 0.4);
          ctx.strokeStyle =
            a % 2 === 0
              ? light
                ? `rgba(40, 80, 125, ${alpha * 0.7})`
                : `rgba(140, 225, 255, ${alpha})`
              : light
                ? `rgba(130, 50, 55, ${alpha * 0.65})`
                : `rgba(255, 130, 140, ${alpha})`;
          ctx.lineWidth = lw;
          ctx.beginPath();
          ctx.arc(focusX, focusY, radius + layer * 5, low, high);
          ctx.stroke();
        }
      }

      // Central crossing slash pulse.
      const pulse = 0.5 + Math.sin(elapsed * 0.0028) * 0.5;
      const slashAlpha = (pressed ? 0.36 : 0.2) + pulse * 0.12;
      ctx.strokeStyle = light
        ? `rgba(25, 45, 75, ${slashAlpha * 0.65})`
        : `rgba(235, 246, 255, ${slashAlpha})`;
      ctx.lineWidth = 1.5 + pulse * 1.5;
      ctx.beginPath();
      ctx.moveTo(focusX - scale * 0.36, focusY + scale * 0.16);
      ctx.quadraticCurveTo(focusX, focusY - scale * 0.09, focusX + scale * 0.36, focusY - scale * 0.17);
      ctx.stroke();
      ctx.strokeStyle = light
        ? `rgba(130, 50, 55, ${slashAlpha * 0.45})`
        : `rgba(255, 140, 150, ${slashAlpha * 0.55})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(focusX - scale * 0.25, focusY - scale * 0.18);
      ctx.quadraticCurveTo(focusX + scale * 0.02, focusY + scale * 0.02, focusX + scale * 0.3, focusY + scale * 0.2);
      ctx.stroke();

      // Glowing clash core.
      ctx.fillStyle = light
        ? 'rgba(60, 95, 130, 0.16)'
        : 'rgba(190, 235, 255, 0.18)';
      ctx.beginPath();
      ctx.arc(focusX, focusY, 10 + pulse * 7 + (pressed ? 4 : 0), 0, TAU);
      ctx.fill();
      ctx.fillStyle = light
        ? 'rgba(25, 35, 50, 0.44)'
        : 'rgba(250, 252, 255, 0.72)';
      ctx.beginPath();
      ctx.arc(focusX, focusY, 2.4 + pulse * 1.2, 0, TAU);
      ctx.fill();

      // Drifting ember sparks.
      for (let i = 0; i < embers.length; i += 1) {
        const ember = embers[i];
        ember.life += dt / 1000;
        const swirl = Math.sin(elapsed * 0.0015 + i) * 8;
        ember.x += (ember.vx + swirl * 0.25) * (dt / 1000);
        ember.y += ember.vy * (dt / 1000);
        if (ember.life > ember.maxLife || ember.y < -10) {
          ember.life = 0;
          ember.x = focusX + (Math.sin(i * 12.7) * width * 0.22);
          ember.y = groundY - scale * 0.1 + Math.cos(i * 4.3) * 18;
          ember.vy = -(14 + (i % 7) * 4);
        }
        const remaining = 1 - ember.life / ember.maxLife;
        const flicker = 0.55 + Math.sin(elapsed * 0.006 + i * 2.4) * 0.35;
        const alpha = Math.max(0, remaining * flicker * 0.55 * opacity);
        ctx.fillStyle =
          ember.warmth > 0.45
            ? light
              ? `rgba(155, 70, 30, ${alpha})`
              : `rgba(255, 155, 95, ${alpha})`
            : light
              ? `rgba(35, 75, 105, ${alpha})`
              : `rgba(155, 220, 255, ${alpha})`;
        const size = ember.size * (0.7 + remaining * 0.4);
        ctx.fillRect(ember.x, ember.y, size, size);
      }

      ctx.restore();
      void dpr;
    },
  };
}

export const createAnimeClash = createAnimeClashRenderer;
export const animeClashRenderer = createAnimeClashRenderer;
export default createAnimeClashRenderer;
