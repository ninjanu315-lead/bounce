const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

// UI Elements
const zoneSubtitle = document.getElementById("zoneSubtitle");
const zoneTitle = document.getElementById("zoneTitle");
const levelBadge = document.getElementById("levelBadge");
const speedBar = document.getElementById("speedBar");
const distanceText = document.getElementById("distanceText");
const arrowBtn = document.getElementById("arrowBtn");
const arrowNameEl = document.getElementById("arrowName");
const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlayTitle");
const overlayDesc = document.getElementById("overlayDesc");
const startBtn = document.getElementById("startBtn");

// Resize canvas cleanly
let W = 0, H = 0;
function resize() {
  const rect = canvas.parentElement.getBoundingClientRect();
  W = canvas.width = rect.width;
  H = canvas.height = rect.height;
}
window.addEventListener("resize", resize);
resize();

// --- ARROW PRESETS ---
const ARROWS = [
  { name: "Starter", baseSpeed: 290, maxSpeed: 520, steer: 1350, wallDrag: 230, color: "#ff7a29" },
  { name: "Glider",  baseSpeed: 275, maxSpeed: 490, steer: 1200, wallDrag: 75,  color: "#ffb347" }, // Low wall drag
  { name: "Needle",  baseSpeed: 340, maxSpeed: 600, steer: 1750, wallDrag: 300, color: "#ff3b1f" }  // Fast & twitchy
];
let currentArrowIdx = 0;

// --- CONSTANTS & STATE ---
const SLICE_H = 12;          // Pixels per road slice
const LEVEL_SLICES = 450;    // ~1 level length
const MIN_SPEED = 85;        // Below this = stall out

let running = false;
let lastTime = 0;
let distancePx = 0;
let level = 1;
let slicesGenerated = 0;

// --- HAPTICS ---
let lastVibeTime = 0;
function vibrate(pattern, cooldownMs = 0) {
  if (!navigator.vibrate) return;
  const now = performance.now();
  if (now - lastVibeTime < cooldownMs) return;
  navigator.vibrate(pattern);
  lastVibeTime = now;
}

// Player physics
let player = {
  x: 0,
  vx: 0,
  speed: 280,
  boostTimer: 0,
  scraping: 0 // -1 left, 1 right, 0 none
};

// Controls (-1 to 1)
let keyLeft = false, keyRight = false;
let gyroTilt = 0;
let usingGyro = false;

// Procedural Road & Particles
let slices = [];
let sparks = [];
let roadCenter = 0;
let roadTarget = 0;
let curveTimer = 0;
let levelDeck = []; // Shuffled zones for the current level

// --- SHUFFLED LEVEL DECK GENERATOR ---
function buildLevelDeck(lvl) {
  // Fixed hazard counts per level, randomized order & placement
  const gravityCount = Math.min(1 + Math.floor(lvl * 0.7), 5);
  const slipperyCount = Math.min(2 + Math.floor(lvl * 0.5), 5);
  const steepCount = lvl === 1 ? 0 : Math.min(lvl - 1, 4);

  const hazards = [];
  for (let i = 0; i < gravityCount; i++) {
    hazards.push(Math.random() < 0.5 ? "GRAVITY_L" : "GRAVITY_R");
  }
  for (let i = 0; i < slipperyCount; i++) hazards.push("SLIPPERY");
  for (let i = 0; i < steepCount; i++) hazards.push("STEEP");

  // Fisher-Yates shuffle
  for (let i = hazards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [hazards[i], hazards[j]] = [hazards[j], hazards[i]];
  }

  // Spread hazards across the level with normal road buffers
  const deck = new Array(LEVEL_SLICES).fill("NORMAL");
  const slotSize = Math.floor((LEVEL_SLICES - 60) / Math.max(hazards.length, 1));

  hazards.forEach((zone, idx) => {
    const zoneLen = zone === "STEEP" ? 36 : 55;
    const start = 40 + idx * slotSize + Math.floor(Math.random() * Math.max(1, slotSize - zoneLen));
    for (let s = start; s < start + zoneLen && s < LEVEL_SLICES; s++) {
      deck[s] = zone;
    }
  });
  return deck;
}

function createNextSlice() {
  const indexInLevel = slicesGenerated % LEVEL_SLICES;
  if (indexInLevel === 0) {
    level = Math.floor(slicesGenerated / LEVEL_SLICES) + 1;
    levelDeck = buildLevelDeck(level);
  }

  const zone = levelDeck[indexInLevel] || "NORMAL";

  // Smooth random curve target
  curveTimer--;
  if (curveTimer <= 0) {
    const margin = Math.min(W * 0.28, 120);
    roadTarget = W / 2 + (Math.random() * 2 - 1) * margin;
    curveTimer = 25 + Math.floor(Math.random() * 45);
  }
  const curveEase = 0.035 + Math.min(level * 0.005, 0.03);
  roadCenter += (roadTarget - roadCenter) * curveEase;

  // Road width narrows slightly as levels increase
  let width = Math.max(125, 195 - level * 8);
  if (zone === "STEEP") width -= 22; // Tighter steep choke

  // Spawn bonus boost orb occasionally (especially before steep climbs)
  let orb = null;
  if (Math.random() < 0.035) {
    orb = {
      offset: (Math.random() * 2 - 1) * (width * 0.32),
      collected: false
    };
  }

  slicesGenerated++;
  return { centerX: roadCenter, width, zone, orb };
}

function resetGame() {
  slices = [];
  sparks = [];
  distancePx = 0;
  slicesGenerated = 0;
  level = 1;
  roadCenter = W / 2;
  roadTarget = W / 2;
  curveTimer = 30;

  const neededSlices = Math.ceil(H / SLICE_H) + 35;
  for (let i = 0; i < neededSlices; i++) {
    // First 25 slices are always calm normal road
    if (i < 25) {
      slices.push({ centerX: W / 2, width: 195, zone: "NORMAL", orb: null });
    } else {
      slices.push(createNextSlice());
    }
  }

  const arrow = ARROWS[currentArrowIdx];
  player = { x: W / 2, vx: 0, speed: arrow.baseSpeed, boostTimer: 0, scraping: 0 };
  running = true;
  overlay.classList.add("hidden");
  lastTime = performance.now();
  requestAnimationFrame(loop);
}

// --- CONTROLS ---
window.addEventListener("keydown", (e) => {
  if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keyLeft = true;
  if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keyRight = true;
});
window.addEventListener("keyup", (e) => {
  if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keyLeft = false;
  if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keyRight = false;
});

function enableGyro() {
  const attach = () => {
    window.addEventListener("deviceorientation", (e) => {
      if (e.gamma !== null) {
        usingGyro = true;
        // Clamp comfortable tilt (-25° to +25°) to -1..1
        gyroTilt = Math.max(-1, Math.min(1, e.gamma / 25));
      }
    });
  };
  if (typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function") {
    DeviceOrientationEvent.requestPermission().then((res) => {
      if (res === "granted") attach();
    }).catch(() => {});
  } else {
    attach();
  }
}

startBtn.addEventListener("click", () => {
  vibrate(15);
  enableGyro();
  resetGame();
});

arrowBtn.addEventListener("click", () => {
  vibrate(12);
  currentArrowIdx = (currentArrowIdx + 1) % ARROWS.length;
  arrowNameEl.textContent = ARROWS[currentArrowIdx].name;
});

// --- ZONE LABELS ---
const ZONE_INFO = {
  NORMAL:    { sub: "CRUISE MODE",     title: "Open Road" },
  GRAVITY_L: { sub: "WARNING • PULL",  title: "Gravity Left" },
  GRAVITY_R: { sub: "WARNING • PULL",  title: "Gravity Right" },
  SLIPPERY:  { sub: "LOW TRACTION",    title: "Slippery Surface" },
  STEEP:     { sub: "FULL SPEED",      title: "Steep Choke" }
};

// --- UPDATE PHYSICS ---
function update(dt) {
  const arrow = ARROWS[currentArrowIdx];
  const arrowY = H * 0.68;

  // Advance road
  const prevIndex = Math.floor(distancePx / SLICE_H);
  distancePx += player.speed * dt;
  const newIndex = Math.floor(distancePx / SLICE_H);
  const diff = newIndex - prevIndex;

  for (let i = 0; i < diff; i++) {
    slices.shift();
    slices.push(createNextSlice());
  }

  const sliceOffset = distancePx % SLICE_H;
  const playerSliceIdx = Math.min(
    slices.length - 1,
    Math.max(0, Math.floor((H - arrowY + sliceOffset) / SLICE_H))
  );
  const currentSlice = slices[playerSliceIdx];

  // Zone physics modifiers
  let grip = 8.0;       // Higher = stops sliding faster
  let sideGravity = 0;  // Sideways pull
  let forwardDrag = 0;  // Resistance on steep climbs

  if (currentSlice.zone === "GRAVITY_L") sideGravity = -620;
  if (currentSlice.zone === "GRAVITY_R") sideGravity = 620;
  if (currentSlice.zone === "SLIPPERY")  grip = 1.6;
  if (currentSlice.zone === "STEEP")     forwardDrag = 145;

  // Steering input
  let input = 0;
  if (keyLeft) input -= 1;
  if (keyRight) input += 1;
  if (input === 0 && usingGyro) input = gyroTilt;

  // Apply lateral physics
  player.vx += (input * arrow.steer + sideGravity) * dt;
  player.vx -= player.vx * grip * dt;
  player.x += player.vx * dt;

  // Boost & natural speed recovery
  if (player.boostTimer > 0) {
    player.boostTimer -= dt;
    player.speed += 220 * dt;
  } else if (forwardDrag > 0) {
    player.speed -= forwardDrag * dt;
  } else {
    const target = arrow.baseSpeed + (level - 1) * 18;
    player.speed += (target - player.speed) * 1.4 * dt;
  }

  // Wall collision & drag
  const halfW = currentSlice.width / 2;
  const leftWall = currentSlice.centerX - halfW + 14;
  const rightWall = currentSlice.centerX + halfW - 14;
  player.scraping = 0;

  // Zero glide assist inside Steep Choke
  const activeWallDrag = currentSlice.zone === "STEEP" ? 310 : arrow.wallDrag;

  if (player.x < leftWall) {
    player.x = leftWall;
    player.vx = Math.max(0, player.vx * -0.2);
    player.speed -= activeWallDrag * dt;
    player.scraping = -1;
    spawnSparks(player.x - 10, arrowY, 1);
    vibrate(15, 75);
  } else if (player.x > rightWall) {
    player.x = rightWall;
    player.vx = Math.min(0, player.vx * -0.2);
    player.speed -= activeWallDrag * dt;
    player.scraping = 1;
    spawnSparks(player.x + 10, arrowY, -1);
    vibrate(15, 75);
  }

  player.speed = Math.min(arrow.maxSpeed, Math.max(0, player.speed));

  // Check boost orb pickup
  for (let i = Math.max(0, playerSliceIdx - 2); i <= Math.min(slices.length - 1, playerSliceIdx + 2); i++) {
    const s = slices[i];
    if (s.orb && !s.orb.collected) {
      const orbX = s.centerX + s.orb.offset;
      if (Math.abs(player.x - orbX) < 28) {
        s.orb.collected = true;
        player.boostTimer = 0.7;
        player.speed = Math.min(arrow.maxSpeed, player.speed + 110);
        vibrate([20, 30, 35]);
      }
    }
  }

  // Update sparks
  for (let i = sparks.length - 1; i >= 0; i--) {
    const p = sparks[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) sparks.splice(i, 1);
  }

  // Update HUD (look ahead ~25 slices for upcoming hazard warning)
  const lookAheadIdx = Math.min(slices.length - 1, playerSliceIdx + 25);
  const displayZone = currentSlice.zone !== "NORMAL" ? currentSlice.zone : slices[lookAheadIdx].zone;
  const info = ZONE_INFO[displayZone];
  zoneSubtitle.textContent = currentSlice.zone !== "NORMAL" ? info.sub : (displayZone !== "NORMAL" ? "UPCOMING" : info.sub);
  zoneTitle.textContent = info.title;
  levelBadge.textContent = `LVL ${level}`;
  distanceText.textContent = `${Math.floor(distancePx / 15)} m`;

  const speedPct = Math.max(0, Math.min(100, ((player.speed - MIN_SPEED) / (arrow.maxSpeed - MIN_SPEED)) * 100));
  speedBar.style.width = `${speedPct}%`;

  // Stall-out game over
  if (player.speed < MIN_SPEED) {
    running = false;
    vibrate([60, 40, 120]);
    overlayTitle.textContent = "STALLED OUT";
    overlayDesc.innerHTML = `Reached <b>${Math.floor(distancePx / 15)} m</b> • Level ${level}<br>Tap below for a fresh random track.`;
    startBtn.textContent = "TRY AGAIN";
    overlay.classList.remove("hidden");
  }
}

function spawnSparks(x, y, dir) {
  for (let i = 0; i < 2; i++) {
    sparks.push({
      x,
      y,
      vx: dir * (40 + Math.random() * 90),
      vy: 120 + Math.random() * 140,
      life: 0.2 + Math.random() * 0.2
    });
  }
}

// --- RENDER ---
function draw() {
  const arrow = ARROWS[currentArrowIdx];
  const arrowY = H * 0.68;
  const sliceOffset = distancePx % SLICE_H;

  // Dark base + warm amber bottom underglow
  ctx.fillStyle = "#0b0b0e";
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(W / 2, H + 40, 20, W / 2, H, H * 0.55);
  glow.addColorStop(0, "rgba(255, 110, 35, 0.45)");
  glow.addColorStop(0.5, "rgba(255, 75, 15, 0.12)");
  glow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Draw road zones, center amber strip, and boundaries
  for (let i = 0; i < slices.length - 1; i++) {
    const s1 = slices[i];
    const s2 = slices[i + 1];
    const y1 = H - i * SLICE_H + sliceOffset;
    const y2 = H - (i + 1) * SLICE_H + sliceOffset;
    if (y2 > H || y1 < 0) continue;

    // Subtle zone floor tint
    if (s1.zone !== "NORMAL") {
      ctx.beginPath();
      ctx.moveTo(s1.centerX - s1.width / 2, y1);
      ctx.lineTo(s1.centerX + s1.width / 2, y1);
      ctx.lineTo(s2.centerX + s2.width / 2, y2);
      ctx.lineTo(s2.centerX - s2.width / 2, y2);
      ctx.closePath();

      if (s1.zone === "SLIPPERY") ctx.fillStyle = "rgba(80, 190, 255, 0.12)";
      else if (s1.zone === "STEEP") ctx.fillStyle = "rgba(255, 50, 30, 0.16)";
      else ctx.fillStyle = "rgba(255, 165, 40, 0.13)"; // Gravity pull
      ctx.fill();
    }

    // Glowing center guidance line
    ctx.strokeStyle = player.boostTimer > 0 ? "rgba(255, 200, 90, 0.9)" : "rgba(255, 95, 20, 0.55)";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(s1.centerX, y1);
    ctx.lineTo(s2.centerX, y2);
    ctx.stroke();

    // Left & Right boundary rails
    ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(s1.centerX - s1.width / 2, y1);
    ctx.lineTo(s2.centerX - s2.width / 2, y2);
    ctx.moveTo(s1.centerX + s1.width / 2, y1);
    ctx.lineTo(s2.centerX + s2.width / 2, y2);
    ctx.stroke();

    // Bonus speed orb
    if (s1.orb && !s1.orb.collected) {
      const ox = s1.centerX + s1.orb.offset;
      ctx.save();
      ctx.shadowColor = "#ffaa33";
      ctx.shadowBlur = 16;
      ctx.fillStyle = "#fff4d6";
      ctx.beginPath();
      ctx.arc(ox, y1, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // Draw wall-scrape sparks
  ctx.fillStyle = "#ffb84d";
  for (const p of sparks) {
    ctx.globalAlpha = Math.max(0, p.life * 2.5);
    ctx.fillRect(p.x, p.y, 3, 3);
  }
  ctx.globalAlpha = 1;

  // Draw glowing white-rimmed navigation arrow
  ctx.save();
  ctx.translate(player.x, arrowY);
  const tiltAngle = Math.max(-0.45, Math.min(0.45, player.vx / 480));
  ctx.rotate(tiltAngle);

  ctx.shadowColor = arrow.color;
  ctx.shadowBlur = player.boostTimer > 0 ? 30 : 18;

  ctx.beginPath();
  ctx.moveTo(0, -22);
  ctx.lineTo(18, 16);
  ctx.lineTo(0, 8);
  ctx.lineTo(-18, 16);
  ctx.closePath();

  const grad = ctx.createLinearGradient(0, -22, 0, 16);
  grad.addColorStop(0, "#ffffff");
  grad.addColorStop(1, arrow.color);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.lineWidth = 3.5;
  ctx.strokeStyle = "#ffffff";
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.restore();
}

function loop(now) {
  if (!running) return;
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}