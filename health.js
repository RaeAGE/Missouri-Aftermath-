// Shared health and slow regeneration for every character: player, bot, future teammates.
export function createHealth({ maxHp = 100, regenDelay = 4, regenRate = 10 } = {}) {
  const health = {
    maxHp, hp: maxHp, timeSinceDamage: regenDelay, regenDelay, regenRate, regenerating: false,
    // Returns true when this hit is the eliminating one.
    damage(amount) {
      if (health.hp <= 0) return false;
      health.hp = Math.max(0, health.hp - amount);
      health.timeSinceDamage = 0;
      health.regenerating = false;
      return health.hp === 0;
    },
    update(dt) {
      health.timeSinceDamage += dt;
      health.regenerating = health.hp > 0 && health.hp < maxHp && health.timeSinceDamage >= regenDelay;
      if (health.regenerating) health.hp = Math.min(maxHp, health.hp + regenRate * dt);
    },
    reset() {
      health.hp = maxHp;
      health.timeSinceDamage = regenDelay;
      health.regenerating = false;
    },
  };
  return health;
}
