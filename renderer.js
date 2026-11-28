window.Bounce = window.Bounce || {};

Bounce.Renderer = {
  // Slowly drifting, muted atmospheric fog (no loud neon gradients)
  drawAtmosphericFog(ctx, W, H, time) {
    const hue1 = (145 + Math.sin(time * 0.045) * 65 + 360) % 360;
    const hue2 = (hue1 + 42 + Math.cos(time * 0.03) * 28) % 360;
    const hue3 = (hue1 + 95) % 360;

    // Base deep sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, `hsl(${hue1}, 18%, 12%)`);
    sky.addColorStop(0.55, `hsl(${hue2}, 22%, 22%)`);
    sky.addColorStop(1, `hsl(${hue3}, 16%, 30%)`);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // Subtle drifting fog clouds
    for (let i = 0; i < 4; i++) {
      const fx = ((Math.sin(time * (0.06 + i * 0.015) + i * 2.1) * 0.5 + 0.5) * W);
      const fy = H * (0.28 + i * 0.14) + Math.cos(time * 0.08 + i) * 28;
      const rad = Math.max(W, H) * (0.35 + i * 0.06);
      const fog = ctx.createRadialGradient(fx, fy, 10, fx, fy, rad);
      const h = (hue2 + i * 26) % 360;
      fog.addColorStop(0, `hsla(${h}, 28%, 48%, 0.16)`);
      fog.addColorStop(1, `hsla(${h}, 28%, 48%, 0)`);
      ctx.fillStyle = fog;
      ctx.fillRect(0, 0, W, H);
    }
  },

  // Vector-style layered Ghost Tower parallax city silhouettes
  drawParallaxSkyline(ctx, camX, groundY, viewW) {
    const layers = [
      { speed: 0.12, color: "rgba(0, 0, 0, 0.28)", minH: 90, maxH: 210, step: 95 },
      { speed: 0.28, color: "rgba(0, 0, 0, 0.52)", minH: 55, maxH: 145, step: 72 }
    ];

    layers.forEach((layer, lIdx) => {
      ctx.fillStyle = layer.color;
      const startIdx = Math.floor((camX * layer.speed) / layer.step) - 2;
      const count = Math.ceil(viewW / layer.step) + 5;

      for (let i = startIdx; i < startIdx + count; i++) {
        // Deterministic pseudo-random building height per index
        const seed = Math.abs(Math.sin(i * 12.9898 + lIdx * 78.233) * 43758.5453) % 1;
        const bh = layer.minH + seed * (layer.maxH - layer.minH);
        const bw = layer.step * (0.72 + (seed * 0.35));
        const bx = i * layer.step - camX * layer.speed;
        ctx.fillRect(bx, groundY - bh, bw, bh + 40);

        // Occasional antenna or water tower silhouette
        if (seed > 0.78) {
          ctx.fillRect(bx + bw * 0.5 - 1.5, groundY - bh - 34, 3, 34);
        }
      }
    });
  },

  // Real-world urban silhouette objects (#000000)
  drawObstacle(ctx, o, groundY) {
    ctx.fillStyle = "#000000";
    ctx.strokeStyle = "#000000";

    if (o.type === "ac_unit") {
      ctx.fillRect(o.x, o.y, o.w, o.h);
      // Louver slats cutout silhouette hint
      ctx.strokeStyle = "rgba(255,255,255,0.12)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(o.x + 5, o.y + 6, o.w - 10, o.h - 12);
      ctx.beginPath();
      ctx.arc(o.x + o.w * 0.36, o.y + o.h * 0.5, o.h * 0.24, 0, Math.PI * 2);
      ctx.stroke();
    } else if (o.type === "iron_fence") {
      // Spiked wrought-iron fence pickets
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
    } else if (o.type === "street_lamp") {
      // Tall pole with angled luminaire head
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
    } else if (o.type === "overhead_beam") {
      // Steel I-beam suspended from above
      ctx.fillRect(o.x, o.y - 260, 6, 260);
      ctx.fillRect(o.x + o.w - 6, o.y - 260, 6, 260);
      ctx.fillRect(o.x, o.y, o.w, o.h);
      ctx.fillRect(o.x - 4, o.y + o.h - 8, o.w + 8, 8);
    } else if (o.type === "low_vent") {
      // Long rooftop HVAC duct / ultra-low tunnel
      ctx.fillRect(o.x + 8, o.y - 260, 10, 260);
      ctx.fillRect(o.x + o.w - 18, o.y - 260, 10, 260);
      ctx.fillRect(o.x, o.y, o.w, o.h);
      // Duct panel seams
      ctx.strokeStyle = "rgba(255,255,255,0.12)";
      ctx.lineWidth = 1.5;
      for (let x = o.x + 36; x < o.x + o.w - 10; x += 36) {
        ctx.beginPath();
        ctx.moveTo(x, o.y);
        ctx.lineTo(x, o.y + o.h);
        ctx.stroke();
      }
    }
  },

  drawSoftBall(ctx, ball) {
    const nodes = ball.nodes;
    ctx.save();

    if (!ball.burst) {
      // Smooth closed soft-body silhouette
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

      // Subtle emerald rim during Power Slide for feedback
      if (ball.slideMode === 2) {
        ctx.strokeStyle = "#39FF88";
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }
    } else {
      // Ruptured open balloon skin curling back from the tear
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

      // Liquid splatter droplets
      ctx.fillStyle = "#000000";
      for (const p of ball.droplets) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  },

  render(ctx, W, H, state, time) {
    // Responsive aspect ratio: ensures fair horizontal lookahead on both portrait phones & landscape laptops
    const isPortrait = H > W;
    const scale = isPortrait ? Math.min(H / 620, W / 460) : H / 520;
    const viewW = W / scale;
    const viewH = H / scale;
    const groundY = Bounce.Engine.GROUND_Y;

    // 1. Breathing multicolored atmospheric fog
    this.drawAtmosphericFog(ctx, W, H, time);

    ctx.save();
    ctx.scale(scale, scale);

    // Align ground cleanly in lower third on both laptop & phone
    const yOffset = viewH - groundY - (isPortrait ? 120 : 85);
    ctx.translate(0, yOffset);

    const anchorX = viewW * 0.24;
    const camX = state.ball.cx - anchorX;

    // 2. Parallax Ghost Tower skyline
    this.drawParallaxSkyline(ctx, camX, groundY, viewW);

    // 3. World space
    ctx.save();
    ctx.translate(-camX, 0);

    // Pitch-black rooftop ground
    ctx.fillStyle = "#000000";
    ctx.fillRect(camX - 50, groundY, viewW + 100, 400);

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

    // Finite coins (sharp emerald rings)
    for (const c of state.level.coins) {
      if (c.collected || c.x < camX - 20 || c.x > camX + viewW + 20) continue;
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
      ctx.fillStyle = "#000000";
      ctx.fill();
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = "#39FF88";
      ctx.stroke();
    }

    // Soft-body ball
    this.drawSoftBall(ctx, state.ball);

    ctx.restore();
    ctx.restore();
  }
};