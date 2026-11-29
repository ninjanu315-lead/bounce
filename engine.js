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
    const pool = ["ac_unit", "iron_fence", "overhead_beam", "saw_gear"];
    if (N >= 2) pool.push("street_lamp", "pendulum_bar");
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
      } else if (type === "saw_gear") {
        // Badland-style spinning industrial gear (ground or hovering mid-air)
        const r = 26 + Math.min(10, N * 0.8);
        const elevated = Math.random() < 0.5;
        const cx = cursorX + r + 10;
        const cy = elevated ? G - 70 : G - r + 4;
        const rotSpeed = (2.8 + Math.min(2.2, N * 0.12)) * (Math.random() < 0.5 ? 1 : -1);
        obs = {
          type,
          cx, cy, r,
          angle: Math.random() * Math.PI * 2,
          rotSpeed,
          x: cx - r, y: cy - r, w: r * 2, h: r * 2,
          hint: elevated ? "Slide Under or Spring-Slam Over" : "Jump Over the Saw"
        };
      } else if (type === "pendulum_bar") {
        // Swinging overhead pendulum mace
        const pivotX = cursorX + 70;
        const pivotY = G - 235;
        const length = 172;
        const bobR = 20;
        obs = {
          type,
          pivotX, pivotY, length, bobR,
          maxAngle: 0.72,
          swingSpeed: 2.0 + Math.min(1.1, N * 0.08),
          phase: Math.random() * Math.PI * 2,
          angle: 0,
          x: pivotX - 120, y: pivotY, w: 240, h: 235,
          hint: "Time the Swing or Slide Under"
        };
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
  },

  // Hand-crafted training track teaching all 4 moves at a comfortable pace
  generateTutorial() {
    const G = this.GROUND_Y;
    const baseSpeed = 285;
    const finishX = 3250;

    const obstacles = [
      { type: "ac_unit",       x: 780,  y: G - 44,      w: 54,  h: 44,  hint: "Single Jump" },
      { type: "street_lamp",   x: 1380, y: G - 96,      w: 28,  h: 96,  hint: "Double Jump" },
      { type: "overhead_beam", x: 2020, y: G - 33 - 90, w: 110, h: 90,  hint: "Single Slide" },
      { type: "low_vent",      x: 2660, y: G - 22 - 110, w: 125, h: 110, hint: "Double-Down Power Slide" }
    ];

    const coins = [
      { x: 807,  y: G - 82,  r: 9, collected: false },
      { x: 1394, y: G - 134, r: 9, collected: false },
      { x: 2075, y: G - 15,  r: 9, collected: false },
      { x: 2722, y: G - 14,  r: 9, collected: false }
    ];

    const prompts = [
      { xStart: 200,  xEnd: 880,  touch: "1/4 • SWIPE ↑ TO JUMP OVER THE AC UNIT",        key: "1/4 • PRESS ↑ OR SPACE TO JUMP" },
      { xStart: 940,  xEnd: 1480, touch: "2/4 • SWIPE ↑ TWICE FOR A HIGH DOUBLE JUMP",    key: "2/4 • PRESS ↑ TWICE FOR A DOUBLE JUMP" },
      { xStart: 1540, xEnd: 2180, touch: "3/4 • SWIPE ↓ TO CROUCH-SLIDE UNDER THE BEAM",  key: "3/4 • PRESS ↓ TO CROUCH-SLIDE" },
      { xStart: 2240, xEnd: 2860, touch: "4/4 • SWIPE ↓ TWICE FAST FOR A POWER SLIDE",    key: "4/4 • PRESS ↓ TWICE FAST FOR A POWER SLIDE" },
      { xStart: 2900, xEnd: 3300, touch: "NICE! CROSS THE EMERALD FINISH LINE",           key: "NICE! CROSS THE EMERALD FINISH LINE" }
    ];

    return {
      isTutorial: true,
      metrics: {
        N: 0,
        baseSpeed,
        lengthM: Math.round(finishX / this.PX_PER_M),
        lengthPx: finishX,
        parTime: 12.0,
        coinQuota: coins.length
      },
      obstacles,
      coins,
      prompts,
      finishX
    };
  }
};