export type Attention = { x: number; y: number; wakeX: number; wakeY: number; pull: number };
export type ScreenPoint = { x: number; y: number };

const NOTICES_WITHIN_RADII = 4;
const FULL_PULL_AT_RADII = 1.2;
const FURTHEST_LEAN = 0.8;
const SPRING = 46;
const DAMPING = 9.5;
const WAKE_FOLLOW = 7;
const WAKE_PER_SPEED = 0.16;
const WAKE_LIMIT = 0.42;
const STILL = 0.002;

export const createAttention = () => {
  const now: Attention = { x: 0, y: 0, wakeX: 0, wakeY: 0, pull: 0 };
  let speedX = 0, speedY = 0;

  function aim(pointer: ScreenPoint | null, disc: DOMRect) {
    if (!pointer) return { x: 0, y: 0, pull: 0 };
    const radius = disc.width / 2;
    const x = (pointer.x - disc.left - radius) / radius;
    const y = -(pointer.y - disc.top - radius) / radius;
    const distance = Math.hypot(x, y);
    const nearness = Math.min(1, Math.max(0, (NOTICES_WITHIN_RADII - distance) / (NOTICES_WITHIN_RADII - FULL_PULL_AT_RADII)));
    const pull = nearness * nearness * (3 - 2 * nearness);
    const reach = pull * Math.min(1, FURTHEST_LEAN / Math.max(distance, 0.001));
    return { x: x * reach, y: y * reach, pull };
  }

  function step(pointer: ScreenPoint | null, disc: DOMRect, seconds: number): Attention {
    const target = aim(pointer, disc);
    speedX += (SPRING * (target.x - now.x) - DAMPING * speedX) * seconds;
    speedY += (SPRING * (target.y - now.y) - DAMPING * speedY) * seconds;
    now.x += speedX * seconds;
    now.y += speedY * seconds;
    now.pull += (target.pull - now.pull) * Math.min(1, 5 * seconds);
    const speed = Math.hypot(speedX, speedY);
    const wake = speed > 0 ? Math.min(WAKE_LIMIT, speed * WAKE_PER_SPEED) / speed : 0;
    const follow = Math.min(1, WAKE_FOLLOW * seconds);
    now.wakeX += (speedX * wake - now.wakeX) * follow;
    now.wakeY += (speedY * wake - now.wakeY) * follow;
    return now;
  }

  function rest() {
    Object.assign(now, { x: 0, y: 0, wakeX: 0, wakeY: 0, pull: 0 });
    speedX = speedY = 0;
    return now;
  }

  const isStirred = () => now.pull > STILL || Math.hypot(now.x, now.y, now.wakeX, now.wakeY) > STILL;
  return { step, rest, isStirred };
};
