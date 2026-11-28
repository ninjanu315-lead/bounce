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
      powerSlideDur: 0.48 + (u.powerSlide - 1) * 0.14,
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
      this.vy = -s.jumpVel;
      this.applyImpulseToRing(0, -s.jumpVel * 0.015);
      return true;
    } else if (this.jumpsUsed < 2) {
      this.jumpsUsed = 2;
      this.vy = -s.airJumpVel;
      this.applyImpulseToRing(0, -s.airJumpVel * 0.014);
      return true;
    }
    return false;
  }

  slide(isDoubleDown) {
    if (this.burst) return false;
    const s = this.getStats();

    // Mid-air down = Fast-Drop straight into slide
    if (!this.grounded) {
      this.vy = Math.max(this.vy, s.fastDropVel);
      this.slideMode = isDoubleDown ? 2 : 1;
      this.slideTimer = isDoubleDown ? s.powerSlideDur : 0.42;
      return true;
    }

    if (isDoubleDown) {
      this.slideMode = 2;
      this.slideTimer = s.powerSlideDur;
      this.vx += s.powerSlideBoost;
      return true;
    } else {
      this.slideMode = 1;
      this.slideTimer = 0.42;
      return true;
    }
  }

  applyImpulseToRing(ix, iy) {
    for (const n of this.nodes) {
      n.ox -= ix;
      n.oy -= iy;
    }
  }

  // Trigger realistic directional balloon rupture right at the obstacle contact point
  triggerRupture(contactNodeIdx, hitX, hitY, hint) {
    this.burst = true;
    this.ruptureIdx = contactNodeIdx;
    this.hitHint = hint || "";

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
    const gravity = 1580;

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
      // Keep non-ruptured segments loosely tethered so skin curls back like a popped balloon
      for (let iter = 0; iter < 3; iter++) {
        for (let i = 0; i < this.N; i++) {
          if (i === this.ruptureIdx) continue; // Open tear!
          const a = this.nodes[i];
          const b = this.nodes[(i + 1) % this.N];
          const dx = b.x - a.x, dy = b.y - a.y;
          const d = Math.hypot(dx, dy) || 1;
          const rest = (2 * Math.PI * this.R) / this.N * 0.72; // Rubber contracts when popped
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
      return { hit: true, collectedCoin: false };
    }

    // Slide timer decay
    if (this.slideTimer > 0) {
      this.slideTimer -= dt;
      if (this.slideTimer <= 0) {
        this.slideMode = 0;
      }
    }

    // Target ellipse radii (conserves area when squashing!)
    let targetRx = this.R;
    let targetRy = this.R;
    if (this.slideMode === 1) {
      targetRx = this.R * 1.32;
      targetRy = this.R * 0.60; // ~26px tall -> clears 33px beam
    } else if (this.slideMode === 2) {
      targetRx = this.R * 1.62;
      targetRy = this.R * 0.38; // ~17px tall -> clears 22px low vent
    }

    // Core center motion
    this.vx += (targetSpeed - this.vx) * Math.min(1, 5.5 * dt);
    this.vy += gravity * dt;
    this.cx += this.vx * dt;
    this.cy += this.vy * dt;
    this.angle += (this.vx * dt) / this.R;

    // Ground collision with realistic squash impact
    if (this.cy + targetRy >= this.groundY) {
      if (!this.grounded && this.vy > 220) {
        // Real landing compression impulse on top nodes
        const impact = Math.min(14, this.vy * 0.018);
        for (const n of this.nodes) {
          if (n.y < this.cy) n.y += impact;
          else n.x += (n.x - this.cx) * 0.08;
        }
        if (navigator.vibrate) navigator.vibrate(10);
      }
      this.cy = this.groundY - targetRy;
      this.vy = 0;
      this.grounded = true;
      this.jumpsUsed = 0;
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

      // Clamp bottom points cleanly to rooftop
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
      if (o.x > this.cx + 80 || o.x + o.w < this.cx - 80) continue;
      // Slightly forgiving inner margin (3px) so grazing feels fair
      const ox1 = o.x + 3, oy1 = o.y + 3, ox2 = o.x + o.w - 3, oy2 = o.y + o.h - 3;

      for (let i = 0; i < this.N; i++) {
        const n = this.nodes[i];
        if (n.x >= ox1 && n.x <= ox2 && n.y >= oy1 && n.y <= oy2) {
          // Find exact edge/corner contact point
          const hitX = Math.max(o.x, Math.min(n.x, o.x + o.w));
          const hitY = Math.max(o.y, Math.min(n.y, o.y + o.h));
          this.triggerRupture(i, hitX, hitY, o.hint);
          return { hit: true, collectedCoin };
        }
      }
    }

    return { hit: false, collectedCoin };
  }
};