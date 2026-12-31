import type { LiveThemeRenderer } from '../types';

const TAU = Math.PI * 2;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function createLaserCatRenderer(): LiveThemeRenderer {
  let width = 1280;
  let height = 720;
  let dpr = 1;
  let pointerX = 0;
  let pointerY = 0;
  let pointerActive = false;
  let pressed = false;
  let catX = 0;
  let catY = 0;
  let catVx = 0;
  let catVy = 0;
  let facing = 1;
  let pounce = 0;
  let laserX = 0;
  let laserY = 0;

  const configure = (nextWidth: number, nextHeight: number, nextDpr: number) => {
    width = Math.max(1, nextWidth);
    height = Math.max(1, nextHeight);
    dpr = clamp(nextDpr || 1, 1, 2);
    catX = width * 0.38;
    catY = height * 0.68;
    catVx = 0;
    catVy = 0;
    laserX = width * 0.62;
    laserY = height * 0.56;
  };

  return {
    id: 'laser-cat',
    name: 'Laser Cat',
    tagline: 'A curious cat pouncing after a glowing dot',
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
      // Taps make the dot jump immediately; the cat reacts next frame.
      if (isPressed) {
        laserX = pointerX;
        laserY = pointerY;
      }
    },
    render(ctx, dtMs, elapsedMs, options) {
      const dt = Number.isFinite(dtMs) ? clamp(dtMs, 0, 50) : 0;
      const elapsed = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
      const light = options?.colorScheme === 'light';
      const opacity = clamp(options?.opacity ?? 0.55, 0.25, 0.85);
      const seconds = dt / 1000;

      ctx.save();
      ctx.fillStyle = light
        ? `rgba(246, 247, 252, ${0.18 * opacity})`
        : `rgba(3, 4, 9, ${0.24 * opacity})`;
      ctx.fillRect(0, 0, width, height);

      // Floor line and soft stage glow.
      const floorY = height * 0.83;
      ctx.strokeStyle = light
        ? 'rgba(35, 40, 55, 0.12)'
        : 'rgba(210, 220, 245, 0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, floorY);
      ctx.lineTo(width, floorY);
      ctx.stroke();

      // Autonomous wandering path when the pointer hasn't interacted yet.
      const wanderX = width * (0.5 + Math.sin(elapsed * 0.00043) * 0.24 + Math.sin(elapsed * 0.00091) * 0.08);
      const wanderY = height * (0.6 + Math.cos(elapsed * 0.00067) * 0.16);
      const targetX = pointerActive ? pointerX : wanderX;
      const targetY = pointerActive ? pointerY : wanderY;

      // Laser dot eases toward the target with a tiny jitter.
      const laserEase = Math.min(1, seconds * 18);
      laserX += (targetX - laserX) * laserEase;
      laserY += (targetY - laserY) * laserEase;
      const jitterX = Math.sin(elapsed * 0.011) * 5;
      const jitterY = Math.cos(elapsed * 0.008) * 4;
      const dotX = laserX + jitterX;
      const dotY = laserY + jitterY;

      // Cat tracks the laser with spring-like inertia.
      const catScale = clamp(Math.min(width, height) / 720, 0.8, 1.5);
      const bodyWidth = 74 * catScale;
      const bodyHeight = 46 * catScale;
      const dx = dotX - catX;
      const dy = dotY - catY;
      const distance = Math.hypot(dx, dy) || 1;
      const speed = pressed ? 520 : 300;
      const desiredVx = (dx / distance) * speed;
      const desiredVy = (dy / distance) * speed * 0.55;
      const accel = Math.min(1, seconds * 3.4);
      catVx += (desiredVx - catVx) * accel;
      catVy += (desiredVy - catVy) * accel;
      catX += catVx * seconds;
      catY += catVy * seconds;

      // Keep the cat in bounds above the floor.
      catX = clamp(catX, bodyWidth * 0.55, width - bodyWidth * 0.55);
      catY = clamp(catY, height * 0.2, floorY - bodyHeight * 0.35);

      if (Math.abs(catVx) > 4) facing = catVx >= 0 ? 1 : -1;

      // Pounce anticipation: when close to the dot, spring upward slightly.
      const near = 1 - clamp(distance / (160 * catScale), 0, 1);
      const pounceTarget = near > 0.55 ? near : 0;
      pounce += (pounceTarget - pounce) * Math.min(1, seconds * 10);
      const hop = Math.sin(pounce * Math.PI) * 22 * catScale;

      // Shadow on floor.
      const shadowWidth = bodyWidth * (0.7 + pounce * 0.2);
      ctx.fillStyle = light
        ? 'rgba(20, 25, 40, 0.1)'
        : 'rgba(0, 0, 0, 0.36)';
      ctx.beginPath();
      ctx.arc(catX, floorY + 2, shadowWidth * 0.34, 0, TAU);
      ctx.fill();

      const fur = light
        ? 'rgba(18, 22, 34, 0.78)'
        : 'rgba(226, 232, 248, 0.82)';
      const furSoft = light
        ? 'rgba(35, 42, 60, 0.55)'
        : 'rgba(178, 190, 220, 0.65)';
      const catGround = catY - hop * 0.45;
      const bodyY = catGround - bodyHeight * 0.2;
      const headX = catX + facing * bodyWidth * 0.3;
      const headY = catGround - bodyHeight * 0.72 - hop * 0.4;
      const headR = bodyHeight * 0.34;

      // Tail: curved line trailing behind the body.
      const tailWag = Math.sin(elapsed * 0.006 + catX * 0.01) * 10;
      ctx.strokeStyle = fur;
      ctx.lineWidth = Math.max(3, 7 * catScale);
      ctx.beginPath();
      ctx.moveTo(catX - facing * bodyWidth * 0.42, bodyY + bodyHeight * 0.1);
      ctx.quadraticCurveTo(
        catX - facing * bodyWidth * 0.8,
        bodyY - bodyHeight * 0.15 + tailWag,
        catX - facing * bodyWidth * 0.64,
        bodyY - bodyHeight * 0.65 + tailWag
      );
      ctx.stroke();

      // Body: rounded silhouette built from overlapping circles and a rect.
      ctx.fillStyle = fur;
      ctx.beginPath();
      ctx.arc(catX - bodyWidth * 0.14, bodyY, bodyHeight * 0.42, 0, TAU);
      ctx.arc(catX + bodyWidth * 0.13, bodyY - bodyHeight * 0.04, bodyHeight * 0.38, 0, TAU);
      ctx.fill();
      ctx.fillRect(
        catX - bodyWidth * 0.3,
        bodyY - bodyHeight * 0.12,
        bodyWidth * 0.55,
        bodyHeight * 0.36
      );

      // Legs with a walking cadence.
      const legSwing = Math.sin(elapsed * 0.01 + catX * 0.02) * (near > 0.6 ? 2 : 5);
      ctx.strokeStyle = fur;
      ctx.lineWidth = Math.max(3, 6 * catScale);
      ctx.beginPath();
      ctx.moveTo(catX - bodyWidth * 0.2, bodyY + bodyHeight * 0.26);
      ctx.lineTo(catX - bodyWidth * 0.24 + legSwing, floorY - 1);
      ctx.moveTo(catX + bodyWidth * 0.16, bodyY + bodyHeight * 0.26);
      ctx.lineTo(catX + bodyWidth * 0.2 - legSwing, floorY - 1);
      ctx.stroke();

      // Head, ears, and pixel-like face.
      ctx.fillStyle = fur;
      ctx.beginPath();
      ctx.arc(headX, headY, headR, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(headX - headR * 0.72, headY - headR * 0.42);
      ctx.lineTo(headX - headR * 0.5, headY - headR * 1.28);
      ctx.lineTo(headX - headR * 0.08, headY - headR * 0.76);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(headX + headR * 0.72, headY - headR * 0.42);
      ctx.lineTo(headX + headR * 0.5, headY - headR * 1.28);
      ctx.lineTo(headX + headR * 0.08, headY - headR * 0.76);
      ctx.closePath();
      ctx.fill();

      // Chest patch detail.
      ctx.fillStyle = furSoft;
      ctx.beginPath();
      ctx.arc(catX + facing * bodyWidth * 0.05, bodyY + bodyHeight * 0.06, bodyHeight * 0.16, 0, TAU);
      ctx.fill();

      // Eyes track the laser dot.
      const eyeOffsetX = clamp((dotX - headX) / (220 * catScale), -1, 1) * headR * 0.1;
      const eyeOffsetY = clamp((dotY - headY) / (220 * catScale), -1, 1) * headR * 0.08;
      const eyeY = headY - headR * 0.06;
      ctx.fillStyle = light ? 'rgba(250, 250, 255, 0.9)' : 'rgba(12, 15, 24, 0.95)';
      ctx.fillRect(
        headX - headR * 0.34 + eyeOffsetX,
        eyeY + eyeOffsetY,
        Math.max(2, headR * 0.18),
        Math.max(2, headR * 0.22)
      );
      ctx.fillRect(
        headX + headR * 0.16 + eyeOffsetX,
        eyeY + eyeOffsetY,
        Math.max(2, headR * 0.18),
        Math.max(2, headR * 0.22)
      );
      // Tiny nose.
      ctx.fillStyle = light
        ? 'rgba(90, 65, 70, 0.5)'
        : 'rgba(30, 35, 50, 0.75)';
      ctx.fillRect(headX - 1 + eyeOffsetX * 0.5, headY + headR * 0.26, 2, 2);

      // Laser beam and dot.
      const pulse = 0.55 + Math.sin(elapsed * 0.012) * 0.35;
      const glowRadius = (14 + pulse * 8 + (pressed ? 5 : 0)) * catScale;
      ctx.fillStyle = light
        ? 'rgba(190, 40, 60, 0.12)'
        : 'rgba(255, 70, 105, 0.16)';
      ctx.beginPath();
      ctx.arc(dotX, dotY, glowRadius, 0, TAU);
      ctx.fill();
      ctx.fillStyle = light
        ? 'rgba(180, 35, 55, 0.32)'
        : 'rgba(255, 95, 125, 0.42)';
      ctx.beginPath();
      ctx.arc(dotX, dotY, glowRadius * 0.48, 0, TAU);
      ctx.fill();
      ctx.fillStyle = light
        ? 'rgba(220, 50, 70, 0.9)'
        : 'rgba(255, 190, 200, 0.96)';
      ctx.beginPath();
      ctx.arc(dotX, dotY, Math.max(2, 3.2 * catScale), 0, TAU);
      ctx.fill();

      // Pounce sparkles when the cat gets close.
      if (pounce > 0.4) {
        const spark = (pounce - 0.4) / 0.6;
        ctx.strokeStyle = light
          ? `rgba(120, 35, 50, ${spark * 0.35})`
          : `rgba(255, 150, 170, ${spark * 0.45})`;
        ctx.lineWidth = 1.5;
        for (let i = 0; i < 5; i += 1) {
          const angle = (i / 5) * TAU + elapsed * 0.002;
          const r1 = 10 * catScale;
          const r2 = (16 + spark * 6) * catScale;
          ctx.beginPath();
          ctx.moveTo(dotX + Math.cos(angle) * r1, dotY + Math.sin(angle) * r1);
          ctx.lineTo(dotX + Math.cos(angle) * r2, dotY + Math.sin(angle) * r2);
          ctx.stroke();
        }
      }

      ctx.restore();
      void dpr;
    },
  };
}

export const createLaserCat = createLaserCatRenderer;
export const laserCatRenderer = createLaserCatRenderer;
export default createLaserCatRenderer;
