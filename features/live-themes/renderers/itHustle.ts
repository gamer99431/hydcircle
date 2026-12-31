import type { LiveThemeRenderer } from '../types';

const TAU = Math.PI * 2;

interface TechTower {
  x: number;
  width: number;
  height: number;
  cols: number;
  rows: number;
  phase: number;
}

interface PulseNode {
  x: number;
  y: number;
  phase: number;
  speed: number;
  radius: number;
}

interface MatrixColumn {
  x: number;
  offset: number;
  speed: number;
  length: number;
  phase: number;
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

function buildTowers(width: number, height: number): TechTower[] {
  const random = seededRandom(131);
  const towers: TechTower[] = [];
  const count = clamp(Math.round(width / 100), 7, 14);
  for (let i = 0; i < count; i += 1) {
    const w = width / count + 2;
    const h = height * (0.16 + random() * 0.24);
    towers.push({
      x: i * (width / count) - 4,
      width: w,
      height: h,
      cols: 3 + Math.floor(random() * 2),
      rows: 4 + Math.floor(random() * 3),
      phase: random() * TAU,
    });
  }
  return towers;
}

function buildNodes(width: number, height: number): PulseNode[] {
  const random = seededRandom(211);
  const nodes: PulseNode[] = [];
  for (let i = 0; i < 18; i += 1) {
    nodes.push({
      x: random() * width,
      y: height * (0.12 + random() * 0.56),
      phase: random() * TAU,
      speed: 0.2 + random() * 0.45,
      radius: 1.5 + random() * 2.4,
    });
  }
  return nodes;
}

function buildMatrixColumns(width: number): MatrixColumn[] {
  const random = seededRandom(311);
  const columns: MatrixColumn[] = [];
  for (let i = 0; i < 12; i += 1) {
    columns.push({
      x: ((i + 0.5) / 12) * width + (random() - 0.5) * 24,
      offset: random(),
      speed: 0.025 + random() * 0.045,
      length: 4 + Math.floor(random() * 5),
      phase: random() * TAU,
    });
  }
  return columns;
}

export function createItHustleRenderer(): LiveThemeRenderer {
  let width = 1280;
  let height = 720;
  let dpr = 1;
  let towers: TechTower[] = [];
  let nodes: PulseNode[] = [];
  let columns: MatrixColumn[] = [];
  let pointerX = 0.5;
  let pointerY = 0.5;
  let pointerActive = false;
  let pressed = false;

  const configure = (nextWidth: number, nextHeight: number, nextDpr: number) => {
    width = Math.max(1, nextWidth);
    height = Math.max(1, nextHeight);
    dpr = clamp(nextDpr || 1, 1, 2);
    towers = buildTowers(width, height);
    nodes = buildNodes(width, height);
    columns = buildMatrixColumns(width);
  };

  return {
    id: 'it-hustle',
    name: 'IT Hustle',
    tagline: 'A quiet tech-park skyline alive with pulse nodes',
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
      const horizon = height * 0.74;
      const pointerPx = pointerX * width;
      const pointerPy = pointerY * height;

      ctx.save();
      ctx.fillStyle = light
        ? `rgba(242, 246, 252, ${0.22 * opacity})`
        : `rgba(2, 5, 13, ${0.3 * opacity})`;
      ctx.fillRect(0, 0, width, height);

      // Subtle grid horizon suggesting a tech corridor.
      const horizonGlow = light
        ? 'rgba(35, 100, 145, 0.08)'
        : 'rgba(90, 185, 255, 0.085)';
      ctx.fillStyle = horizonGlow;
      ctx.fillRect(0, horizon - 1, width, height - horizon);

      // Faint vertical matrix columns with drifting droplets.
      const matrixColor = light ? '55, 100, 130' : '135, 215, 255';
      for (let c = 0; c < columns.length; c += 1) {
        const col = columns[c];
        const drift = ((col.offset + (elapsed * 0.00003 * col.speed * 1000)) % 1 + 1) % 1;
        const startY = drift * (height * 0.72) - 30;
        for (let d = 0; d < col.length; d += 1) {
          const y = startY - d * 13;
          if (y < 0 || y > horizon) continue;
          const alpha =
            (0.08 + (1 - d / col.length) * 0.16) *
            opacity *
            (0.7 + Math.sin(elapsed * 0.002 + col.phase + d) * 0.3);
          ctx.fillStyle = `rgba(${matrixColor}, ${alpha})`;
          const w = d === 0 ? 2 : 1.5;
          ctx.fillRect(Math.round(col.x), Math.round(y), w, 5);
        }
      }

      // Drifting network nodes and connecting pulses.
      const positions: { x: number; y: number; hot: boolean }[] = [];
      for (let i = 0; i < nodes.length; i += 1) {
        const node = nodes[i];
        const driftX = Math.sin(elapsed * 0.0002 * node.speed + node.phase) * width * 0.055;
        const driftY = Math.cos(elapsed * 0.00016 * node.speed + node.phase * 1.4) * height * 0.045;
        const nx = clamp(node.x + driftX, 0, width);
        const ny = clamp(node.y + driftY, 0, height * 0.68);
        const pointerDistance = pointerActive ? Math.hypot(nx - pointerPx, ny - pointerPy) : 999;
        const hot = pointerDistance < (pressed ? 170 : 120);
        positions.push({ x: nx, y: ny, hot });
      }

      const lineLimit = Math.min(width * 0.2, 230);
      const lineBase = light ? '55, 105, 140' : '115, 195, 255';
      ctx.lineWidth = 1;
      for (let i = 0; i < positions.length; i += 1) {
        for (let j = i + 1; j < positions.length; j += 1) {
          const a = positions[i];
          const b = positions[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const distance = Math.hypot(dx, dy);
          if (distance > lineLimit || distance < 12) continue;
          const strength = 1 - distance / lineLimit;
          const alpha = (0.06 + strength * 0.14) * opacity * (a.hot || b.hot ? 1.7 : 1);
          ctx.strokeStyle = `rgba(${lineBase}, ${alpha})`;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();

          if ((i * 7 + j * 3) % 5 === 0) {
            const travel = ((elapsed * 0.00018 + (i + j) * 0.13) % 1 + 1) % 1;
            const px = a.x + dx * travel;
            const py = a.y + dy * travel;
            ctx.fillStyle = light
              ? `rgba(35, 80, 120, ${alpha * 2.4})`
              : `rgba(205, 240, 255, ${alpha * 2.6})`;
            ctx.fillRect(px - 1, py - 1, 2.5, 2.5);
          }
        }
      }

      for (let i = 0; i < positions.length; i += 1) {
        const pos = positions[i];
        const pulse = 0.5 + Math.sin(elapsed * 0.0026 + i * 1.7) * 0.5;
        const radius = nodes[i].radius * (pos.hot ? 1.6 : 1);
        ctx.fillStyle = light
          ? `rgba(35, 80, 120, ${(pos.hot ? 0.32 : 0.4) * opacity})`
          : `rgba(185, 228, 255, ${(pos.hot ? 0.5 : 0.55) * opacity})`;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, radius + pulse * 0.8, 0, TAU);
        ctx.fill();
        if (pos.hot) {
          ctx.strokeStyle = light
            ? 'rgba(35, 80, 120, 0.22)'
            : 'rgba(160, 220, 255, 0.28)';
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, radius + 5 + pulse * 3, 0, TAU);
          ctx.stroke();
        }
      }

      // Tech-park towers rising from the horizon.
      const towerBase = light
        ? 'rgba(52, 68, 92, 0.24)'
        : 'rgba(6, 11, 22, 0.74)';
      const windowLit = light
        ? 'rgba(30, 95, 135, 0.4)'
        : 'rgba(135, 215, 255, 0.48)';
      const windowWarm = light
        ? 'rgba(145, 95, 30, 0.34)'
        : 'rgba(255, 205, 130, 0.42)';

      for (let t = 0; t < towers.length; t += 1) {
        const tower = towers[t];
        const topY = horizon - tower.height;
        const x = tower.x;
        ctx.fillStyle = towerBase;
        ctx.fillRect(x, topY, tower.width, tower.height);
        // Rooftop line detail.
        ctx.fillStyle = light
          ? 'rgba(30, 45, 65, 0.26)'
          : 'rgba(150, 205, 245, 0.18)';
        ctx.fillRect(x + tower.width * 0.2, topY - 3, tower.width * 0.6, 2);

        const cellW = (tower.width - 12) / tower.cols;
        const cellH = (tower.height - 14) / tower.rows;
        for (let row = 0; row < tower.rows; row += 1) {
          for (let col = 0; col < tower.cols; col += 1) {
            const seed = t * 31 + row * 7 + col * 3;
            const blink = Math.sin(elapsed * 0.0005 + seed + tower.phase);
            if (blink < -0.62) continue;
            const lit = blink > 0.55;
            ctx.fillStyle = lit && seed % 5 === 0 ? windowWarm : windowLit;
            const wx = x + 6 + col * cellW + 1;
            const wy = topY + 8 + row * cellH;
            ctx.fillRect(Math.round(wx), Math.round(wy), Math.max(2, cellW - 4), Math.max(3, cellH * 0.42));
          }
        }
      }

      // Ground line and tiny road lights.
      ctx.strokeStyle = light
        ? 'rgba(35, 55, 80, 0.2)'
        : 'rgba(150, 215, 255, 0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, horizon + 1);
      ctx.lineTo(width, horizon + 1);
      ctx.stroke();
      for (let i = 0; i < 8; i += 1) {
        const lx = ((i * width) / 7 + elapsed * 0.012) % width;
        ctx.fillStyle = light
          ? 'rgba(45, 80, 110, 0.16)'
          : 'rgba(255, 205, 130, 0.22)';
        ctx.fillRect(lx, horizon + 8, 16, 1.5);
      }

      ctx.restore();
      void dpr;
      void dt;
    },
  };
}

export const createItHustle = createItHustleRenderer;
export const itHustleRenderer = createItHustleRenderer;
export default createItHustleRenderer;
