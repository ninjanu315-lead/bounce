window.Bounce = window.Bounce || {};

Bounce.Renderer = {
  // Brighter, high-contrast breathing fog so #000000 silhouettes pop clearly
  drawAtmosphericFog(ctx, W, H, time, combo = 0) {
    const hue1 = (145 + Math.sin(time * 0.045) * 65 + 360) % 360;
    const hue2 = (hue1 + 42 + Math.cos(time * 0.03) * 28) % 360;
    const hue3 = (hue1 + 95) % 360;
    const boost = Math.min(12, combo * 4);

    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, `hsl(${hue1}, ${24 + boost}%, ${26 + boost * 0.4}%)`);
    sky.addColorStop(0.5, `hsl(${hue2}, ${28 + boost}%, ${46 + boost * 0.4}%)`);
    sky.addColorStop(0.85, `hsl(${hue3}, ${26 + boost}%, ${68 + boost * 0.3}%)`);
    sky.addColorStop(1, `hsl(${hue3}, 20%, 58%)`);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    for (let i = 0; i < 4; i++) {
      const fx = ((Math.sin(time * (0.06 + i * 0.015) + i * 2.1) * 0.5 + 0.5) * W);
      const fy = H * (0.3 + i * 0.14) + Math.cos(time * 0.08 + i) * 28;
      const rad = Math.max(W, H) * (0.35 + i * 0.06);
      const fog = ctx.createRadialGradient(fx, fy, 10, fx, fy, rad);
      const h = (hue2 + i * 26) % 360;
      fog.addColorStop(0, `hsla(${h}, ${35 + boost}%, 78%, 0.24)`);
      fog.addColorStop(1, `hsla(${h}, 35%, 78%, 0)`);
      ctx.fillStyle = fog;
      ctx.fillRect(0, 0, W, H);
    }
  },

  // Softer, hazier parallax skyline so it never blends with foreground obstacles
  drawParallaxSkyline(ctx, camX, groundY, viewW) {
    const layers = [
      { speed: 0.12, color: "rgba(0, 0, 0, 0.12)", minH: 90, maxH: 210, step: 95 },
      { speed: 0.28, color: "rgba(0, 0, 0, 0.22)", minH: 55, maxH: 145, step: 72 }
    ];

    layers.forEach((layer, lIdx) => {
      ctx.fillStyle = layer.color;
      const startIdx = Math.floor((camX * layer.speed) / layer.step) - 2;
      const count = Math.ceil(viewW / layer.step) + 5;

      for (let i = startIdx; i < startIdx + count; i++) {
        const seed = Math.abs(Math.sin(i * 12.9898 + lIdx * 78.233) * 43758.5453) % 1;
        const bh = layer.minH + seed * (layer.maxH - layer.minH);
        const bw = layer.step * (0.72 + (seed * 0.35));
        const bx = i * layer.step - camX * layer.speed;
        ctx.fillRect(bx, groundY - bh, bw, bh + 40);

        if (seed > 0.78) {
          ctx.fillRect(bx + bw * 0.5 - 1.5, groundY - bh - 34, 3, 34);
        }
      }
    });
  },

  // Real-world urban silhouette objects (#000000) + rotating Badland-style hazards
  drawObstacle(ctx, o, groundY) {
    ctx.fillStyle = "#000000";
    ctx.strokeStyle = "rgba(255, 255, 255, 0.32)";
    ctx.lineWidth = 1.6;

    if (o.type === "ac_unit") {
      ctx.fillRect(o.x, o.y, o.w, o.h);
      ctx.strokeRect(o.x, o.y, o.w, o.h);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
      ctx.beginPath();
      ctx.arc(o.x + o.w * 0.36, o.y + o.h * 0.5, o.h * 0.24, 0, Math.PI * 2);
      ctx.stroke();
    } else if (o.type === "iron_fence") {
      const posts = Math.max(3, Math.floor(o.w / 9));
      const step = o.w / posts;
      ctx.fillRect(o.x, o.y + 10, o.w, 4);
      ctx.fillRect(o.x, groundY - 8, o.w, 4);
      for (let i = 0; i <= posts; i++) {
        const px = o.x + i * step;
        ctx.fillRect(px - 2, o.y + 7, 4, o.h - 7);
        ctx.beginPath();
        ctx.moveTo(px - 4, o.y + 8);
        ctx.lineTo(px, o.y);
        ctx.lineTo(px + 4, o.y + 8);
        ctx.fill();
      }
      ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
      ctx.beginPath();
      ctx.moveTo(o.x, o.y + 10);
      ctx.lineTo(o.x + o.w, o.y + 10);
      ctx.stroke();
    } else if (o.type === "street_lamp") {
      const px = o.x + o.w * 0.5;
      ctx.fillRect(px - 4, o.y + 10, 8, o.h - 10);
      ctx.fillRect(px - 9, groundY - 12, 18, 12);
      ctx.beginPath();
      ctx.moveTo(px - 4, o.y + 12);
      ctx.lineTo(px - 18, o.y + 2);
      ctx.lineTo(px + 12, o.y + 2);
      ctx.lineTo(px + 12, o.y + 12);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
      ctx.beginPath();
      ctx.moveTo(px - 16, o.y + 2);
      ctx.lineTo(px + 12, o.y + 2);
      ctx.stroke();
    } else if (o.type === "overhead_beam") {
      ctx.fillRect(o.x, o.y - 260, 6, 260);
      ctx.fillRect(o.x + o.w - 6, o.y - 260, 6, 260);
      ctx.fillRect(o.x, o.y, o.w, o.h);
      ctx.fillRect(o.x - 4, o.y + o.h - 8, o.w + 8, 8);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
      ctx.beginPath();
      ctx.moveTo(o.x - 4, o.y + o.h);
      ctx.lineTo(o.x + o.w + 4, o.y + o.h);
      ctx.stroke();
    } else if (o.type === "low_vent") {
      ctx.fillRect(o.x + 8, o.y - 260, 10, 260);
      ctx.fillRect(o.x + o.w - 18, o.y - 260, 10, 260);
      ctx.fillRect(o.x, o.y, o.w, o.h);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
      for (let x = o.x + 36; x < o.x + o.w - 10; x += 36) {
        ctx.beginPath();
        ctx.moveTo(x, o.y);
        ctx.lineTo(x, o.y + o.h);
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(57, 255, 136, 0.55)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(o.x, o.y + o.h);
      ctx.lineTo(o.x + o.w, o.y + o.h);
      ctx.stroke();
    } else if (o.type === "saw_gear") {
      ctx.save();
      ctx.translate(o.cx, o.cy);
      ctx.rotate(o.angle);

      const teeth = 10;
      const outerR = o.r + 4;
      const innerR = o.r - 5;

      ctx.beginPath();
      for (let i = 0; i < teeth * 2; i++) {
        const rad = i % 2 === 0 ? outerR : innerR;
        const a = (i / (teeth * 2)) * Math.PI * 2;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = "#000000";
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Center mechanical hub
      ctx.beginPath();
      ctx.arc(0, 0, o.r * 0.28, 0, Math.PI * 2);
      ctx.fillStyle = "#39FF88";
      ctx.fill();
      ctx.restore();
    } else if (o.type === "pendulum_bar") {
      const bx = o.pivotX + Math.sin(o.angle) * o.length;
      const by = o.pivotY + Math.cos(o.angle) * o.length;

      ctx.save();
      // Subtle dotted swing arc guide
      ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.arc(o.pivotX, o.pivotY, o.length, Math.PI / 2 - o.maxAngle, Math.PI / 2 + o.maxAngle);
      ctx.stroke();
      ctx.setLineDash([]);

      // Heavy rod from ceiling pivot
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(o.pivotX, o.pivotY - 120);
      ctx.lineTo(o.pivotX, o.pivotY);
      ctx.lineTo(bx, by);
      ctx.stroke();

      // Pivot bolt
      ctx.fillStyle = "#000000";
      ctx.beginPath();
      ctx.arc(o.pivotX, o.pivotY, 6, 0, Math.PI * 2);
      ctx.fill();

      // Spiked swinging bob
      ctx.translate(bx, by);
      ctx.rotate(-o.angle * 2);
      const spikes = 8;
      ctx.beginPath();
      for (let i = 0; i < spikes * 2; i++) {
        const rad = i % 2 === 0 ? o.bobR + 4 : o.bobR - 3;
        const a = (i / (spikes * 2)) * Math.PI * 2;
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fillStyle = "#000000";
      ctx.fill();
      ctx.strokeStyle = "rgba(57, 255, 136, 0.65)";
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.restore();
    }
  },

  drawSoftBall(ctx, ball) {
    const nodes = ball.nodes;
    ctx.save();

    if (!ball.burst) {
      ctx.beginPath();
      const firstMidX = (nodes[0].x + nodes[nodes.length - 1].x) * 0.5;
      const firstMidY = (nodes[0].y + nodes[nodes.length - 1].y) * 0.5;
      ctx.moveTo(firstMidX, firstMidY);
      for (let i = 0; i < nodes.length; i++) {
        const curr = nodes[i];
        const next = nodes[(i + 1) % nodes.length];
        ctx.quadraticCurveTo(curr.x, curr.y, (curr.x + next.x) * 0.5, (curr.y + next.y) * 0.5);
      }
      ctx.closePath();
      ctx.fillStyle = "#000000";
      ctx.fill();

      // Rim outline glows emerald on Power Slide or Kinetic Charge
      const isCharged = ball.storedEnergy > 0.05 || ball.superBounceTimer > 0;
      ctx.strokeStyle = (ball.slideMode === 2 || isCharged) ? "#39FF88" : "rgba(255, 255, 255, 0.55)";
      ctx.lineWidth = (ball.slideMode === 2 || isCharged) ? 2.8 : 1.8;
      ctx.stroke();
    } else {
      ctx.beginPath();
      const start = (ball.ruptureIdx + 1) % nodes.length;
      ctx.moveTo(nodes[start].x, nodes[start].y);
      for (let step = 1; step < nodes.length; step++) {
        const idx = (start + step) % nodes.length;
        ctx.lineTo(nodes[idx].x, nodes[idx].y);
      }
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.stroke();

      ctx.fillStyle = "#000000";
      for (const p of ball.droplets) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  },

  drawKineticFX(ctx, ball, t) {
    if (ball.burst) return;

    ctx.save();

    // 1. Mid-air Slam Streaks (Fast-Drop indicator)
    if (ball.isSlamming && !ball.grounded) {
      ctx.strokeStyle = "rgba(57, 255, 136, 0.55)";
      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      for (let i = -1; i <= 1; i++) {
        const ox = ball.cx + i * 11;
        const oy = ball.cy - ball.R - 6 - Math.abs(i) * 5;
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(ox, oy - 24);
        ctx.stroke();
      }
    }

    // 2. Primed Kinetic Charge (Coiled Glow + Shrinking Countdown Arc)
    if (ball.storedEnergy > 0.05 && ball.chargeTimer > 0) {
      const pct = Math.max(0, Math.min(1, ball.chargeTimer / 0.65));
      const pulse = 1 + Math.sin(t * 28) * 0.08;

      // Soft emerald radial aura
      const grad = ctx.createRadialGradient(
        ball.cx, ball.cy, ball.R * 0.4,
        ball.cx, ball.cy, ball.R * 2.1 * pulse
      );
      grad.addColorStop(0, `rgba(57, 255, 136, ${0.42 * ball.storedEnergy})`);
      grad.addColorStop(1, "rgba(57, 255, 136, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(ball.cx, ball.cy, ball.R * 2.1 * pulse, 0, Math.PI * 2);
      ctx.fill();

      // Shrinking countdown ring (shows exact window left to jump)
      ctx.strokeStyle = "#39FF88";
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(
        ball.cx,
        ball.cy,
        ball.R + 10,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * pct
      );
      ctx.stroke();

      // Ground impact ripple
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.55 * pct})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(ball.cx, ball.groundY, ball.R * (1.4 + (1 - pct) * 0.9), 4, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Combo badge (2x / 3x)
      if (ball.slamCombo >= 2) {
        ctx.fillStyle = "#FFFFFF";
        ctx.font = "800 13px -apple-system, Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(`${ball.slamCombo}x CHARGE`, ball.cx, ball.cy - ball.R - 18);
      }
    }

    // 3. Super-Bounce Launch Burst (Expanding Shockwave Ring)
    if (ball.superBounceTimer > 0) {
      const p = 1 - ball.superBounceTimer / 0.42; // 0 -> 1
      ctx.strokeStyle = `rgba(57, 255, 136, ${(1 - p) * 0.9})`;
      ctx.lineWidth = 3.5 * (1 - p);
      ctx.beginPath();
      ctx.arc(ball.cx, ball.cy, ball.R + p * 36, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  },
  drawTrailAndParticles(ctx, ball) {
    ctx.save();

    // Kinetic Ribbon Trail
    if (ball.trail && ball.trail.length > 1) {
      for (let i = 0; i < ball.trail.length; i++) {
        const pt = ball.trail[i];
        const a = Math.max(0, pt.life / pt.maxLife);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r * (0.55 + a * 0.45), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(57, 255, 136, ${a * 0.28})`;
        ctx.fill();
      }
    }

    // Impact Dust & Slide Sparks
    if (ball.particles && ball.particles.length > 0) {
      for (const p of ball.particles) {
        const a = Math.max(0, p.life / p.maxLife);
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  },

  drawGhost(ctx, ghostPos) {
    if (!ghostPos) return;
    ctx.save();
    ctx.beginPath();
    ctx.arc(ghostPos.x, ghostPos.y, 20, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
    ctx.fill();
    ctx.strokeStyle = "rgba(57, 255, 136, 0.45)";
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
    ctx.font = "700 9px -apple-system, Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("PB", ghostPos.x, ghostPos.y - 26);
    ctx.restore();
  },
  render(ctx, W, H, state, time) {
  const isPortrait = H > W;
    const baseScale = isPortrait ? Math.min(H / 620, W / 460) : H / 520;

    // Dynamic Look-Ahead Zoom (pulls back smoothly on high speed / Super-Bounce)
    const speedRatio = Math.max(0, Math.min(1, (state.ball.vx - 320) / 360));
    const zoomTarget = 1 - speedRatio * 0.07 - (state.ball.superBounceTimer > 0 ? 0.05 : 0);
    this._smoothZoom = (this._smoothZoom || 1) + (zoomTarget - (this._smoothZoom || 1)) * 0.08;
    const scale = baseScale * this._smoothZoom;

    const viewW = W / scale;
    const viewH = H / scale;
    const groundY = Bounce.Engine.GROUND_Y;

    // 1. Combo-reactive breathing atmospheric fog
    this.drawAtmosphericFog(ctx, W, H, time, state.ball.slamCombo || 0);

    ctx.save();
    // Apply damped micro screen shake
    if (state.ball.shake > 0.2) {
      const sx = (Math.random() - 0.5) * state.ball.shake;
      const sy = (Math.random() - 0.5) * state.ball.shake;
      ctx.translate(sx, sy);
    }
    ctx.scale(scale, scale);

    const yOffset = viewH - groundY - (isPortrait ? 120 : 85);
    ctx.translate(0, yOffset);

    const anchorX = viewW * (state.ball.superBounceTimer > 0 ? 0.21 : 0.24);
    const camX = state.ball.cx - anchorX;
    // 2. Hazy parallax skyline
    this.drawParallaxSkyline(ctx, camX, groundY, viewW);

    // 3. World space
    ctx.save();
    ctx.translate(-camX, 0);

    // Pitch-black rooftop ground + crisp top edge line
    ctx.fillStyle = "#000000";
    ctx.fillRect(camX - 50, groundY, viewW + 100, 400);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(camX - 50, groundY);
    ctx.lineTo(camX + viewW + 50, groundY);
    ctx.stroke();

    // Finish line gate
    const fx = state.level.finishX;
    if (fx > camX - 40 && fx < camX + viewW + 60) {
      ctx.strokeStyle = "#39FF88";
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.moveTo(fx, groundY - 220);
      ctx.lineTo(fx, groundY);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Silhouette obstacles
    for (const o of state.level.obstacles) {
      if (o.x + o.w < camX - 40 || o.x > camX + viewW + 60) continue;
      this.drawObstacle(ctx, o, groundY);
    }

    // Finite coins
    for (const c of state.level.coins) {
      if (c.collected || c.x < camX - 20 || c.x > camX + viewW + 20) continue;
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
      ctx.fillStyle = "#000000";
      ctx.fill();
      ctx.lineWidth = 2.8;
      ctx.strokeStyle = "#39FF88";
      ctx.stroke();
    }
    // v2.5: Personal Best Ghost + Kinetic Trail & Dust/Sparks
    this.drawGhost(ctx, state.ghostPos);
    this.drawTrailAndParticles(ctx, state.ball);
    // v2.0: Kinetic Spring-Slam FX (drawn behind the ball)
    this.drawKineticFX(ctx, state.ball, time);

    // Soft-body ball
    this.drawSoftBall(ctx, state.ball);

    ctx.restore();
    ctx.restore();
  }
};