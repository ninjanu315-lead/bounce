window.Bounce = window.Bounce || {};

Bounce.SoftBall = class SoftBall {
  constructor(startX, groundY, upgrades) {
    this.R = 22;
    this.N = 18;
    this.groundY = groundY;
    this.upgrades = upgrades;

    // Core center state
    this.cx = startX;
    this.cy = groundY - this.R;
    this.vx = 0;
    this.vy = 0;
    this.angle = 0;
    this.grounded = true;
    this.jumpsUsed = 0;

    // Slide states: 0 = normal, 1 = single crouch-slide, 2 = double-down power slide
    this.slideMode = 0;
    this.slideTimer = 0;

    // v2.0: Spring-Slam (Stored Kinetic Energy) state
    this.isSlamming = false;
    this.storedEnergy = 0;     // 0.0 to 1.0
    this.chargeTimer = 0;      // Window on ground to release stored energy
    this.slamCombo = 0;        // Chains up to 3
    this.superBounceTimer = 0; // Active visual window after kinetic launch
    // v2.5: Juice (Trail, Dust/Sparks, Shake, Hitstop)
    this.trail = [];
    this.particles = [];
    this.shake = 0;
    this.hitstop = 0;
    // Rupture state
    this.burst = false;
    this.ruptureIdx = -1;
    this.hitHint = "";
    this.droplets = [];

    // Verlet ring nodes
    this.nodes = [];
    for (let i = 0; i < this.N; i++) {
      const a = (i / this.N) * Math.PI * 2;
      const nx = this.cx + Math.cos(a) * this.R;
      const ny = this.cy + Math.sin(a) * this.R;
      this.nodes.push({ x: nx, y: ny, ox: nx, oy: ny, baseAngle: a });
    }
  }

  getStats() {
    const u = this.upgrades;
    return {
      jumpVel: 540 + (u.jumpPower - 1) * 42,
      airJumpVel: 495 + (u.airBoost - 1) * 45,
      powerSlideDur: 0.82 + (u.powerSlide - 1) * 0.14,
      powerSlideBoost: 115 + (u.powerSlide - 1) * 28,
      fastDropVel: 780 + (u.fastDrop - 1) * 95
    };
  }

  jump() {
    if (this.burst) return false;
    const s = this.getStats();

    if (this.grounded) {
      this.slideMode = 0;
      this.slideTimer = 0;
      this.grounded = false;
      this.jumpsUsed = 1;
      this.isSlamming = false;

      // Release Stored Kinetic Energy if primed!
      if (this.storedEnergy > 0.05) {
        const energy = this.storedEnergy;
        const boostMult = 1 + 0.35 * energy;
        this.vy = -s.jumpVel * boostMult;
        this.vx += 85 + 75 * energy;
        this.superBounceTimer = 0.42;

        // Strong vertical stretch impulse on the Verlet ring
        this.applyImpulseToRing(0, -s.jumpVel * boostMult * 0.02);

        this.storedEnergy = 0;
        this.chargeTimer = 0;
        return "kinetic";
      }

      this.vy = -s.jumpVel;
      this.applyImpulseToRing(0, -s.jumpVel * 0.015);
      return true;
    } else if (this.jumpsUsed < 2) {
      this.jumpsUsed = 2;
      this.isSlamming = false;
      this.vy = -s.airJumpVel;
      this.applyImpulseToRing(0, -s.airJumpVel * 0.014);
      return true;
    }
    return false;
  }

  slide(isDoubleDown) {
    if (this.burst) return false;
    const s = this.getStats();

    // Mid-air down = Fast-Drop Spring-Slam!
    if (!this.grounded) {
      this.isSlamming = true;
      this.vy = Math.max(this.vy, s.fastDropVel);
      this.slideMode = isDoubleDown ? 2 : 1;
      this.slideTimer = isDoubleDown ? s.powerSlideDur : 0.76;
      return true;
    }

    if (isDoubleDown) {
      this.slideMode = 2;
      this.slideTimer = s.powerSlideDur;
      this.vx += s.powerSlideBoost;
      return true;
    } else {
      this.slideMode = 1;
      this.slideTimer = 0.76;
      return true;
    }
  }

  applyImpulseToRing(ix, iy) {
    for (const n of this.nodes) {
      n.ox -= ix;
      n.oy -= iy;
    }
  }
  spawnParticles(x, y, count, color, spreadY = -140) {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 240 - this.vx * 0.25,
        vy: spreadY * (0.4 + Math.random() * 0.8),
        r: 1.8 + Math.random() * 2.8,
        life: 0.32 + Math.random() * 0.25,
        maxLife: 0.55,
        color
      });
    }
  }

  // Trigger realistic directional balloon rupture right at the obstacle contact point
  triggerRupture(contactNodeIdx, hitX, hitY, hint) {
    this.shake = 12;
    this.hitstop = 0.045;
    this.burst = true;
    this.ruptureIdx = contactNodeIdx;
    this.hitHint = hint || "";
    this.storedEnergy = 0;
    this.slamCombo = 0;

    const dx = this.cx - hitX;
    const dy = this.cy - hitY;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = dx / dist;
    const ny = dy / dist;

    // Shred the rubber skin outward away from the pierced corner
    for (let i = 0; i < this.N; i++) {
      const n = this.nodes[i];
      const angDist = Math.min(Math.abs(i - contactNodeIdx), this.N - Math.abs(i - contactNodeIdx));
      const whip = angDist <= 2 ? 11.5 : 5.5;
      const rx = (n.x - hitX) / (Math.hypot(n.x - hitX, n.y - hitY) || 1);
      const ry = (n.y - hitY) / (Math.hypot(n.x - hitX, n.y - hitY) || 1);
      n.ox = n.x - (rx * whip + (Math.random() - 0.5) * 4);
      n.oy = n.y - (ry * whip - 2.5 + (Math.random() - 0.5) * 4);
    }

    // Blast internal liquid droplets outward from the exact point of impact
    for (let i = 0; i < 30; i++) {
      const spread = (Math.random() - 0.5) * 1.9;
      const baseAngle = Math.atan2(ny, nx) + spread;
      const spd = 160 + Math.random() * 420;
      this.droplets.push({
        x: hitX + nx * 6,
        y: hitY + ny * 6,
        vx: Math.cos(baseAngle) * spd + this.vx * 0.25,
        vy: Math.sin(baseAngle) * spd - 90,
        r: 2.2 + Math.random() * 4.5,
        stuck: false
      });
    }

    if (navigator.vibrate) navigator.vibrate([45, 30, 95]);
  }

  update(dt, targetSpeed, obstacles, coins) {
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 32);
    if (this.hitstop > 0) {
      this.hitstop -= dt;
      return { hit: false, collectedCoin: false, slammed: false };
    }
    const gravity = 1580;


    // Animate rotating Badland-style hazards every frame
    for (const o of obstacles) {
      if (o.type === "saw_gear") {
        o.angle += o.rotSpeed * dt;
      } else if (o.type === "pendulum_bar") {
        o.phase += o.swingSpeed * dt;
        o.angle = Math.sin(o.phase) * o.maxAngle;
      }
    }

    if (this.burst) {
      // Simulate shredded rubber ring + bouncing liquid droplets
      for (const n of this.nodes) {
        const vx = (n.x - n.ox) * 0.96;
        const vy = (n.y - n.oy) * 0.96 + gravity * dt * dt * 0.65;
        n.ox = n.x;
        n.oy = n.y;
        n.x += vx;
        n.y += vy;
        if (n.y > this.groundY) {
          n.y = this.groundY;
          n.ox = n.x - vx * 0.55;
        }
      }
      for (let iter = 0; iter < 3; iter++) {
        for (let i = 0; i < this.N; i++) {
          if (i === this.ruptureIdx) continue;
          const a = this.nodes[i];
          const b = this.nodes[(i + 1) % this.N];
          const dx = b.x - a.x, dy = b.y - a.y;
          const d = Math.hypot(dx, dy) || 1;
          const rest = (2 * Math.PI * this.R) / this.N * 0.72;
          const diff = (d - rest) / d * 0.35;
          a.x += dx * diff; a.y += dy * diff;
          b.x -= dx * diff; b.y -= dy * diff;
        }
      }
      for (const p of this.droplets) {
        if (p.stuck) continue;
        p.vy += gravity * dt * 0.85;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.y > this.groundY - p.r) {
          p.y = this.groundY - p.r;
          p.vy *= -0.32;
          p.vx *= 0.65;
          if (Math.abs(p.vy) < 35) p.stuck = true;
        }
      }
      return { hit: true, collectedCoin: false, slammed: false };
    }

    // Slide & kinetic timers decay
    if (this.slideTimer > 0) {
      this.slideTimer -= dt;
      if (this.slideTimer <= 0) {
        this.slideMode = 0;
      }
    }
    if (this.superBounceTimer > 0) {
      this.superBounceTimer = Math.max(0, this.superBounceTimer - dt);
    }
    if (this.chargeTimer > 0) {
      this.chargeTimer -= dt;
      if (this.chargeTimer <= 0) {
        this.storedEnergy = 0;
        this.slamCombo = 0;
      }
    }

    // Target ellipse radii (conserves area when squashing!)
    let targetRx = this.R;
    let targetRy = this.R;
    if (this.slideMode === 1) {
      targetRx = this.R * 1.32;
      targetRy = this.R * 0.60;
    } else if (this.slideMode === 2) {
      targetRx = this.R * 1.62;
      targetRy = this.R * 0.38;
    } else if (this.storedEnergy > 0.05 && this.grounded) {
      // Coiled-spring compression while kinetic energy is primed
      targetRx = this.R * (1 + 0.22 * this.storedEnergy);
      targetRy = this.R * (1 - 0.18 * this.storedEnergy);
    }

    // Core center motion
    this.vx += (targetSpeed - this.vx) * Math.min(1, 5.5 * dt);
    this.vy += gravity * dt;
    this.cx += this.vx * dt;
    this.cy += this.vy * dt;
    this.angle += (this.vx * dt) / this.R;

    // Ground collision with realistic squash impact & Spring-Slam charging
    let slammed = false;
    if (this.cy + targetRy >= this.groundY) {
      if (!this.grounded && this.vy > 220) {
        const impact = Math.min(18, this.vy * 0.02);
        for (const n of this.nodes) {
          if (n.y < this.cy) n.y += impact;
          else n.x += (n.x - this.cx) * 0.1;
        }

        // Convert Fast-Drop Slam into Stored Kinetic Energy
        if (this.isSlamming || this.vy > 680) {
          this.slamCombo = Math.min(3, this.slamCombo + 1);
          const baseCharge = Math.min(1, (this.vy - 450) / 550);
          this.storedEnergy = Math.min(1, Math.max(0.55, baseCharge) + (this.slamCombo - 1) * 0.15);
          this.chargeTimer = 0.65; // 0.65s window to jump and unleash
          slammed = true;
          this.shake = 6.5 + this.slamCombo * 1.5;
          this.hitstop = 0.028;
          this.spawnParticles(this.cx, this.groundY - 2, 10, "#39FF88", -170);
          if (navigator.vibrate) navigator.vibrate(24);
        } else {
          if (navigator.vibrate) navigator.vibrate(10);
        }
      }
      this.cy = this.groundY - targetRy;
      this.vy = 0;
      this.grounded = true;
      this.jumpsUsed = 0;
      this.isSlamming = false;
    } else {
      this.grounded = false;
    }

    // Update Verlet soft-body ring around center with internal pressure springs
    const stiffness = this.slideMode > 0 ? 0.34 : 0.24;
    for (const n of this.nodes) {
      const vx = (n.x - n.ox) * 0.84;
      const vy = (n.y - n.oy) * 0.84;
      n.ox = n.x;
      n.oy = n.y;
      n.x += vx;
      n.y += vy;

      const rotA = n.baseAngle + this.angle;
      const tx = this.cx + Math.cos(rotA) * targetRx;
      const ty = this.cy + Math.sin(rotA) * targetRy;

      n.x += (tx - n.x) * stiffness;
      n.y += (ty - n.y) * stiffness;

      if (n.y > this.groundY) n.y = this.groundY;
    }

    // Ring neighbor spring constraints for cohesive jelly feel
    const restSeg = (2 * Math.PI * this.R) / this.N;
    for (let iter = 0; iter < 3; iter++) {
      for (let i = 0; i < this.N; i++) {
        const a = this.nodes[i];
        const b = this.nodes[(i + 1) % this.N];
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 1;
        const diff = (d - restSeg) / d * 0.28;
        a.x += dx * diff; a.y += dy * diff;
        b.x -= dx * diff; b.y -= dy * diff;
        if (a.y > this.groundY) a.y = this.groundY;
        if (b.y > this.groundY) b.y = this.groundY;
      }
    }
    // Kinetic Ribbon Trail (active during Power Slide or Super-Bounce)
    if (this.superBounceTimer > 0 || this.slideMode === 2 || this.isSlamming) {
      this.trail.push({ x: this.cx, y: this.cy, r: targetRy, life: 0.24, maxLife: 0.24 });
      if (this.slideMode === 2 && this.grounded && Math.random() < 0.45) {
        this.spawnParticles(this.cx - this.R * 0.6, this.groundY - 2, 1, "rgba(255,255,255,0.75)", -65);
      }
    }
    for (let i = this.trail.length - 1; i >= 0; i--) {
      this.trail[i].life -= dt;
      if (this.trail[i].life <= 0) this.trail.splice(i, 1);
    }

    // Update impact dust & sparks
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += 680 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.y > this.groundY - p.r) {
        p.y = this.groundY - p.r;
        p.vy *= -0.35;
      }
    }
    // Coin pickup check
    let collectedCoin = false;
    for (const c of coins) {
      if (!c.collected && Math.hypot(this.cx - c.x, this.cy - c.y) < targetRx + c.r + 4) {
        c.collected = true;
        collectedCoin = true;
        if (navigator.vibrate) navigator.vibrate(14);
      }
    }

    // Precise node-vs-obstacle collision for directional rupture
    for (const o of obstacles) {
      if (o.x > this.cx + 120 || o.x + o.w < this.cx - 120) continue;

      if (o.type === "saw_gear") {
        for (let i = 0; i < this.N; i++) {
          const n = this.nodes[i];
          const dx = n.x - o.cx, dy = n.y - o.cy;
          if (dx * dx + dy * dy < (o.r - 2) * (o.r - 2)) {
            this.triggerRupture(i, n.x, n.y, o.hint);
            return { hit: true, collectedCoin, slammed };
          }
        }
        continue;
      }

      if (o.type === "pendulum_bar") {
        const bx = o.pivotX + Math.sin(o.angle) * o.length;
        const by = o.pivotY + Math.cos(o.angle) * o.length;
        for (let i = 0; i < this.N; i++) {
          const n = this.nodes[i];
          const dx = n.x - bx, dy = n.y - by;
          if (dx * dx + dy * dy < (o.bobR - 2) * (o.bobR - 2)) {
            this.triggerRupture(i, n.x, n.y, o.hint);
            return { hit: true, collectedCoin, slammed };
          }
        }
        continue;
      }

      // Standard rectangular obstacles
      const ox1 = o.x + 3, oy1 = o.y + 3, ox2 = o.x + o.w - 3, oy2 = o.y + o.h - 3;
      for (let i = 0; i < this.N; i++) {
        const n = this.nodes[i];
        if (n.x >= ox1 && n.x <= ox2 && n.y >= oy1 && n.y <= oy2) {
          const hitX = Math.max(o.x, Math.min(n.x, o.x + o.w));
          const hitY = Math.max(o.y, Math.min(n.y, o.y + o.h));
          this.triggerRupture(i, hitX, hitY, o.hint);
          return { hit: true, collectedCoin, slammed };
        }
      }
    }

    return { hit: false, collectedCoin, slammed };
  }
};