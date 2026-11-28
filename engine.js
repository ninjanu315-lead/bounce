window.Bounce = window.Bounce || {};

Bounce.Engine = {
  GROUND_Y: 420,
  PX_PER_M: 22,

  // 7-Metric Difficulty Matrix for any Level N (1 .. Infinity)
  getMetrics(N) {
    // 1. Base Run Speed (logarithmic soft cap so Lvl 200+ stays playable)
    const baseSpeed = Math.round(315 + 185 * Math.log10(1 + N * 0.45));

    // 2. Level Length (meters)
    const lengthM = Math.round(280 + 36 * Math.sqrt(N) + Math.min(N, 60) * 2.5);
    const lengthPx = lengthM * this.PX_PER_M;

    // 3. Safe-Gap Buffer (mathematically clamped to landing safety)
    const minSafeGap = Math.max(baseSpeed * 0.52, baseSpeed * (0.76 - Math.min(0.22, N * 0.008)));

    // 4. Obstacle Pool unlocked by level
    const pool = ["ac_unit", "iron_fence", "overhead_beam"];
    if (N >= 2) pool.push("street_lamp");
    if (N >= 3) pool.push("low_vent");

    // 5. Combo Frequency (back-to-back move chains)
    const comboChance = Math.min(0.62, 0.08 + N * 0.022);

    // 6. Upgrade Thresholds (scales obstacle heights & vent lengths)
    const tallHeight = Math.min(138, 72 + N * 5.2);     // Needs Jump/Air upgrades past Lvl 4
    const ventLength = Math.min(265, 110 + N * 11.5);   // Needs Power Slide upgrades past Lvl 5

    // 7. Par Time & Finite Coin Quota
    const parTime = Number(((lengthPx / baseSpeed) * 0.96).toFixed(1));
    const coinQuota = 8 + Math.min(22, Math.floor(N * 0.85));

    return { N, baseSpeed, lengthM, lengthPx, minSafeGap, pool, comboChance, tallHeight, ventLength, parTime, coinQuota };
  },

  // Just-In-Time (JIT) level track builder — zero pre-stored maps
  generateLevel(N) {
    const m = this.getMetrics(N);
    const obstacles = [];
    const coins = [];
    const G = this.GROUND_Y;

    let cursorX = 560; // Calm runway at start
    const finishX = m.lengthPx;
    let lastType = null;

    while (cursorX < finishX - 360) {
      let type = m.pool[Math.floor(Math.random() * m.pool.length)];
      if (type === lastType && Math.random() < 0.65) {
        type = m.pool[(m.pool.indexOf(type) + 1) % m.pool.length];
      }

      let obs = null;
      if (type === "ac_unit") {
        const w = 52 + Math.random() * 18;
        const h = 42 + Math.min(18, N * 1.1);
        obs = { type, x: cursorX, y: G - h, w, h, hint: "Jump Power" };
      } else if (type === "iron_fence") {
        const w = 36 + Math.random() * 20;
        const h = 50 + Math.min(22, N * 1.4);
        obs = { type, x: cursorX, y: G - h, w, h, hint: "Jump Power" };
      } else if (type === "street_lamp") {
        // Tall jump obstacle — requires double jump & Jump/Air upgrades on higher levels
        const w = 28;
        const h = m.tallHeight;
        obs = { type, x: cursorX, y: G - h, w, h, hint: "Air Jump or Jump Power" };
      } else if (type === "overhead_beam") {
        // Standard crouch-slide clearance (~32px above ground)
        const w = 95 + Math.random() * 45;
        const clearance = 33;
        obs = { type, x: cursorX, y: G - clearance - 90, w, h: 90, hint: "Swipe Down to Slide" };
      } else if (type === "low_vent") {
        // Ultra-low long vent (~22px clearance) — requires Double-Down Power Slide
        const w = m.ventLength;
        const clearance = 22;
        obs = { type, x: cursorX, y: G - clearance - 110, w, h: 110, hint: "Power Slide" };
      }

      obstacles.push(obs);
      lastType = type;

      // Spacing: tighter on combos, but always >= mathematically safe landing buffer
      const isCombo = Math.random() < m.comboChance;
      const extraGap = isCombo
        ? m.minSafeGap * (0.08 + Math.random() * 0.18)
        : m.minSafeGap * (0.35 + Math.random() * 0.75);
      cursorX += obs.w + m.minSafeGap + extraGap;
    }

    // Distribute exact finite coin quota along fun jump arcs & slide paths
    for (let i = 0; i < m.coinQuota; i++) {
      const targetX = 480 + ((finishX - 680) * (i + 0.5)) / m.coinQuota;
      const nearby = obstacles.find((o) => targetX >= o.x - 40 && targetX <= o.x + o.w + 40);
      let cy = G - 38;
      if (nearby) {
        if (nearby.type === "overhead_beam" || nearby.type === "low_vent") {
          cy = G - 15; // Reward sliding under beams/vents
        } else {
          cy = nearby.y - 36; // Reward clean arc over jumps
        }
      }
      coins.push({ x: targetX, y: cy, r: 9, collected: false });
    }

    return { metrics: m, obstacles, coins, finishX };
  }
};