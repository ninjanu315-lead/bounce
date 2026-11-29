(() => {
  const { Audio, Economy, Engine, SoftBall, Renderer, UPGRADE_DEFS } = Bounce;
  Audio.init();
  Economy.load();

  // --- PERSONAL BEST GHOST SYSTEM ---
  const GhostSystem = {
    key(lvl) { return `bounce_ghost_v2_${lvl}`; },
    load(lvl) {
      try { return JSON.parse(localStorage.getItem(this.key(lvl))) || null; }
      catch { return null; }
    },
    saveIfBest(lvl, elapsed, samples) {
      const prev = this.load(lvl);
      if (!prev || elapsed < prev.time) {
        try {
          localStorage.setItem(this.key(lvl), JSON.stringify({ time: elapsed, samples }));
        } catch {}
      }
    },
    sampleAt(ghost, t) {
      if (!ghost || !ghost.samples || ghost.samples.length === 0) return null;
      const idx = Math.floor(t * 10);
      if (idx >= ghost.samples.length - 1) return ghost.samples[ghost.samples.length - 1];
      const a = ghost.samples[idx], b = ghost.samples[idx + 1];
      const f = (t * 10) - idx;
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
    }
  };

  // DOM
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const splashScreen = document.getElementById("splashScreen");
  const splashSub = document.getElementById("splashSub");
  const mapScreen = document.getElementById("mapScreen");
  const garageScreen = document.getElementById("garageScreen");
  const gameHud = document.getElementById("gameHud");
  const controlHint = document.getElementById("controlHint");
  const tutorialBanner = document.getElementById("tutorialBanner");
  const touchControls = document.getElementById("touchControls");
  const pauseOverlay = document.getElementById("pauseOverlay");
  const creditsOverlay = document.getElementById("creditsOverlay");
  const resultOverlay = document.getElementById("resultOverlay");

  const mapControlToggle = document.getElementById("mapControlToggle");
  const pauseControlToggle = document.getElementById("pauseControlToggle");
  const pauseMuteToggle = document.getElementById("pauseMuteToggle");
  function syncMuteUI() {
    pauseMuteToggle.textContent = Audio.muted ? "SOUND: OFF" : "SOUND: ON";
  }
  pauseMuteToggle.addEventListener("click", () => {
    Audio.toggleMute();
    syncMuteUI();
  });
  syncMuteUI();

  const mapViewport = document.getElementById("mapViewport");
  const mapSpacer = document.getElementById("mapSpacer");
  const mapPathSvg = document.getElementById("mapPathSvg");
  const mapNodesLayer = document.getElementById("mapNodesLayer");
  const engineStatus = document.getElementById("engineStatus");

  let W = 0, H = 0, DPR = 1;
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = W * DPR;
    canvas.height = H * DPR;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  window.addEventListener("resize", resize);
  resize();

  // --- CONTROL MODE SYNC (SWIPE vs BUTTONS) ---
  function syncControlModeUI() {
    const isButtons = Economy.data.controlMode === "buttons";
    mapControlToggle.textContent = isButtons ? "CTRL: BTNS" : "CTRL: SWIPE";
    pauseControlToggle.textContent = isButtons ? "MOBILE CONTROLS: BUTTONS" : "MOBILE CONTROLS: SWIPE";

    const showButtons = isButtons && runState && !runState.ended && !runState.paused;
    touchControls.classList.toggle("hidden", !showButtons);
  }

  function handleToggleControlMode() {
    Economy.toggleControlMode();
    if (navigator.vibrate) navigator.vibrate(12);
    syncControlModeUI();
  }

  mapControlToggle.addEventListener("click", handleToggleControlMode);
  pauseControlToggle.addEventListener("click", handleToggleControlMode);

  // --- 1. TWO-STAGE STARTUP (FIGARAZ Studios -> Animated bounce Logo) ---
  function playSplashAnimation() {
    const studioBumper = document.getElementById("studioBumper");
    const bounceBumper = document.getElementById("bounceBumper");

    setTimeout(() => {
      studioBumper.style.opacity = "0";
      setTimeout(() => {
        studioBumper.classList.add("hidden");
        bounceBumper.classList.remove("hidden");
        playBounceLogo();
      }, 380);
    }, 2350);
  }

  function playBounceLogo() {
    const trail = document.getElementById("trailPath");
    const bouncingO = document.getElementById("bouncingO");
    const totalLen = trail.getTotalLength();
    trail.style.strokeDasharray = `${totalLen}`;
    trail.style.strokeDashoffset = `${totalLen}`;

    const duration = 1250;
    const start = performance.now();

    function step(now) {
      const t = Math.min(1, (now - start) / duration);
      const ease = 1 - Math.pow(1 - t, 2.4);
      const pt = trail.getPointAtLength(ease * totalLen);

      const bounceDist = Math.abs(ease - 0.44);
      const squash = bounceDist < 0.08 ? (1 - bounceDist / 0.08) * 0.28 : 0;
      const sx = 1 + squash;
      const sy = 1 - squash;

      bouncingO.setAttribute("transform", `translate(${pt.x.toFixed(1)}, ${pt.y.toFixed(1)}) scale(${sx.toFixed(2)}, ${sy.toFixed(2)})`);
      trail.style.strokeDashoffset = `${(1 - ease) * totalLen}`;

      if (t < 1) {
        requestAnimationFrame(step);
      } else {
        trail.style.strokeDasharray = "10 12";
        trail.style.strokeDashoffset = "0";
        splashSub.style.opacity = "1";
        setTimeout(() => {
          splashScreen.style.opacity = "0";
          setTimeout(() => {
            splashScreen.classList.add("hidden");
            if (!Economy.data.tutorialDone) {
              startTutorial();
            } else {
              openMap();
            }
          }, 420);
        }, 700);
      }
    }
    requestAnimationFrame(step);
  }

  // --- 2. VIRTUALIZED INFINITE LEVEL MAP ---
  const ROW_H = 112;
  let maxRenderedLimit = 140;

  function nodePos(levelId, width) {
    const x = width * 0.5 + Math.sin(levelId * 0.78) * Math.min(130, width * 0.28);
    const y = 70 + (levelId - 1) * ROW_H;
    return { x, y };
  }

  function renderVisibleMapNodes() {
    const scrollTop = mapViewport.scrollTop;

    const orbs = document.querySelectorAll("#mapAmbient .ambient-orb");
    if (orbs.length === 3) {
      orbs[0].style.translate = `${Math.sin(scrollTop * 0.0025) * 45}px ${Math.cos(scrollTop * 0.0018) * 35}px`;
      orbs[1].style.translate = `${Math.cos(scrollTop * 0.0022) * -50}px ${Math.sin(scrollTop * 0.002) * 40}px`;
      orbs[2].style.translate = `${Math.sin(scrollTop * 0.003) * 35}px ${Math.cos(scrollTop * 0.0025) * -30}px`;
    }

    const viewH = mapViewport.clientHeight || window.innerHeight;
    const width = mapSpacer.clientWidth || Math.min(window.innerWidth, 520);

    const bottomLevelVisible = Math.ceil((scrollTop + viewH) / ROW_H) + 8;
    if (bottomLevelVisible > maxRenderedLimit - 25) {
      maxRenderedLimit = bottomLevelVisible + 60;
    }
    mapSpacer.style.height = `${maxRenderedLimit * ROW_H + 140}px`;

    const firstLvl = Math.max(1, Math.floor(scrollTop / ROW_H) - 3);
    const lastLvl = Math.min(maxRenderedLimit, bottomLevelVisible);

    if (lastLvl >= 1051) {
      engineStatus.textContent = `LVL ${firstLvl}–${lastLvl}+ • INFINITE`;
    } else {
      engineStatus.textContent = `LVL ${firstLvl}–${lastLvl}`;
    }

    const svgTop = (firstLvl - 1) * ROW_H;
    const svgH = (lastLvl - firstLvl + 2) * ROW_H;
    mapPathSvg.style.top = `${svgTop}px`;
    mapPathSvg.setAttribute("height", svgH);
    mapPathSvg.setAttribute("viewBox", `0 ${svgTop} ${width} ${svgH}`);

    let d = "";
    for (let lvl = firstLvl; lvl <= lastLvl; lvl++) {
      const p = nodePos(lvl, width);
      d += (lvl === firstLvl ? `M ${p.x} ${p.y}` : ` L ${p.x} ${p.y}`);
    }
    mapPathSvg.innerHTML = `<path d="${d}" fill="none" stroke="#6B8F63" stroke-width="2" stroke-dasharray="6 8" opacity="0.55" />`;

    const frag = document.createDocumentFragment();
    const nextPlayable = Economy.getNextPlayableLevel();
    const totalStars = Economy.getTotalStars();

    for (let lvl = firstLvl; lvl <= lastLvl; lvl++) {
      const p = nodePos(lvl, width);

      if (lvl > 1 && (lvl - 1) % 5 === 0) {
        const req = Economy.getGateRequirement(lvl);
        const gate = document.createElement("div");
        const met = totalStars >= req;
        gate.className = "gate-banner" + (met ? " unlocked" : "");
        gate.style.top = `${p.y - ROW_H * 0.5}px`;
        gate.textContent = met
          ? `SECTOR GATE OPEN • ${req}★ REACHED`
          : `LOCKED SECTOR • NEED ${req}★ (${totalStars}/${req})`;
        frag.appendChild(gate);
      }

      if (lvl === 1051) {
        const ms = document.createElement("div");
        ms.className = "milestone-banner";
        ms.style.top = `${p.y - ROW_H * 0.52}px`;
        ms.textContent = "1,051+ LEVELS • THE BOUNCE ENGINE CONTINUES FOREVER";
        frag.appendChild(ms);
      }

      const unlocked = Economy.isLevelUnlocked(lvl);
      const stars = Economy.data.stars[lvl] || 0;
      const bestCoins = Economy.data.bestCoins[lvl] || 0;
      const quota = Engine.getMetrics(lvl).coinQuota;

      const btn = document.createElement("button");
      btn.className = "level-node" + (lvl === nextPlayable ? " current" : "") + (!unlocked ? " locked" : "");
      btn.style.left = `${p.x}px`;
      btn.style.top = `${p.y}px`;
      btn.innerHTML = `
        <div class="node-num">${unlocked ? lvl : "×"}</div>
        <div class="node-stars">${unlocked ? "★".repeat(stars) + "☆".repeat(3 - stars) : "LOCK"}</div>
        <div class="node-coins">${unlocked ? `${bestCoins}/${quota}◉` : ""}</div>
      `;
      if (unlocked) {
        btn.addEventListener("click", () => startLevel(lvl));
      }
      frag.appendChild(btn);
    }

    mapNodesLayer.innerHTML = "";
    mapNodesLayer.appendChild(frag);
  }

  mapViewport.addEventListener("scroll", renderVisibleMapNodes, { passive: true });

  function openMap() {
    runState = null;
    gameHud.classList.add("hidden");
    controlHint.classList.add("hidden");
    tutorialBanner.classList.add("hidden");
    touchControls.classList.add("hidden");
    pauseOverlay.classList.add("hidden");
    creditsOverlay.classList.add("hidden");
    resultOverlay.classList.add("hidden");
    garageScreen.classList.add("hidden");
    mapScreen.classList.remove("hidden");

    const nextLvl = Economy.getNextPlayableLevel();
    document.getElementById("mapStars").textContent = Economy.getTotalStars();
    document.getElementById("mapCoins").textContent = Economy.getAvailableCoins();
    document.getElementById("quickPlayBtn").textContent = `PLAY LEVEL ${nextLvl}`;
    document.getElementById("quickPlayBtn").onclick = () => startLevel(nextLvl);

    syncControlModeUI();
    renderVisibleMapNodes();
  }

  // --- 3. UPGRADE GARAGE & CREDITS ---
  function openGarage() {
    mapScreen.classList.add("hidden");
    resultOverlay.classList.add("hidden");
    pauseOverlay.classList.add("hidden");
    creditsOverlay.classList.add("hidden");
    garageScreen.classList.remove("hidden");
    renderGarage();
  }

  function renderGarage() {
    const coins = Economy.getAvailableCoins();
    document.getElementById("garageCoins").textContent = coins;
    const list = document.getElementById("upgradeList");
    list.innerHTML = "";

    UPGRADE_DEFS.forEach((u) => {
      const tier = Economy.data.upgrades[u.id];
      const maxed = tier >= u.maxTier;
      const cost = maxed ? 0 : u.costs[tier];

      let pips = "";
      for (let i = 1; i <= u.maxTier; i++) {
        pips += `<span class="pip ${i <= tier ? "filled" : ""}"></span>`;
      }

      const card = document.createElement("div");
      card.className = "upgrade-card";
      card.innerHTML = `
        <div>
          <div class="upg-name">${u.name} <span class="emerald">T${tier}</span></div>
          <div class="upg-desc">${u.desc}</div>
          <div class="upg-pips">${pips}</div>
        </div>
        <button class="btn-outline liquid-btn" ${maxed || coins < cost ? "disabled" : ""}>
          ${maxed ? "MAX" : `${cost} ◉`}
        </button>
      `;
      const btn = card.querySelector("button");
      if (!maxed) {
        btn.addEventListener("click", () => {
          if (Economy.buyUpgrade(u.id)) {
            if (navigator.vibrate) navigator.vibrate(16);
            renderGarage();
          }
        });
      }
      list.appendChild(card);
    });
  }

  document.getElementById("openGarageBtn").addEventListener("click", openGarage);
  document.getElementById("closeGarageBtn").addEventListener("click", openMap);
  document.getElementById("respecBtn").addEventListener("click", () => {
    Economy.respecAll();
    renderGarage();
  });

  document.getElementById("openCreditsBtn").addEventListener("click", () => {
    creditsOverlay.classList.remove("hidden");
  });
  document.getElementById("closeCreditsBtn").addEventListener("click", () => {
    creditsOverlay.classList.add("hidden");
  });

  // --- 4. GAMEPLAY LOOP & PAUSE ---
  let runState = null;
  let lastFrameTime = 0;

  function pauseGame() {
    if (!runState || runState.ended || runState.paused) return;
    runState.paused = true;
    document.getElementById("pauseLevelTitle").textContent = runState.isTutorial
      ? "TUTORIAL"
      : `LEVEL ${runState.levelId}`;
    pauseOverlay.classList.remove("hidden");
    syncControlModeUI();
  }

  function resumeGame() {
    if (!runState || !runState.paused) return;
    runState.paused = false;
    pauseOverlay.classList.add("hidden");
    lastFrameTime = performance.now();
    syncControlModeUI();
  }

  document.getElementById("pauseRunBtn").addEventListener("click", pauseGame);
  document.getElementById("pauseResumeBtn").addEventListener("click", resumeGame);
  document.getElementById("pauseRestartBtn").addEventListener("click", () => {
    if (!runState) return;
    if (runState.isTutorial) startTutorial();
    else startLevel(runState.levelId);
  });
  document.getElementById("pauseMapBtn").addEventListener("click", () => {
    if (runState && runState.isTutorial) Economy.markTutorialDone();
    openMap();
  });

  // Auto-pause on tab/app switch or window focus loss
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && runState && !runState.ended && !runState.paused) {
      pauseGame();
    }
  });
  window.addEventListener("blur", () => {
    if (runState && !runState.ended && !runState.paused) {
      pauseGame();
    }
  });

  function startLevel(levelId) {
    Audio.ensureContext();
    const level = Engine.generateLevel(levelId);
    const ball = new SoftBall(160, Engine.GROUND_Y, { ...Economy.data.upgrades });

    runState = {
      levelId,
      isTutorial: false,
      level,
      ball,
      elapsed: 0,
      coinsGrabbed: 0,
      burstTimer: 0,
      paused: false,
      ended: false,
      ghostRecord: [],
      ghostLastT: 0,
      pbGhost: GhostSystem.load(levelId),
      ghostPos: null
    };

    mapScreen.classList.add("hidden");
    garageScreen.classList.add("hidden");
    pauseOverlay.classList.add("hidden");
    creditsOverlay.classList.add("hidden");
    resultOverlay.classList.add("hidden");
    tutorialBanner.classList.add("hidden");
    gameHud.classList.remove("hidden");

    document.getElementById("hudLevel").textContent = `LVL ${levelId}`;
    document.getElementById("hudPar").textContent = `PAR ${level.metrics.parTime}s`;

    const isTouch = "ontouchstart" in window || navigator.maxTouchPoints > 0;
    const isButtons = Economy.data.controlMode === "buttons";
    controlHint.textContent = isButtons
      ? "TAP ↑ JUMP / ↑↑ DOUBLE • TAP ↓ SLIDE / ↓↓ POWER SLIDE"
      : isTouch
        ? "SWIPE ↑ JUMP / ↑↑ DOUBLE • SWIPE ↓ SLIDE / ↓↓ POWER SLIDE"
        : "↑ JUMP / ↑↑ DOUBLE • ↓ SLIDE / ↓↓ POWER SLIDE • ESC PAUSE";
    controlHint.classList.remove("hidden");
    setTimeout(() => controlHint.classList.add("hidden"), 3200);

    syncControlModeUI();
    lastFrameTime = performance.now();
  }

  function startTutorial() {
    const level = Engine.generateTutorial();
    const ball = new SoftBall(160, Engine.GROUND_Y, { jumpPower: 1, airBoost: 1, powerSlide: 1, fastDrop: 1 });

    runState = {
      levelId: 0,
      isTutorial: true,
      level,
      ball,
      elapsed: 0,
      coinsGrabbed: 0,
      burstTimer: 0,
      paused: false,
      ended: false,
      ghostRecord: [],
      ghostLastT: 0,
      pbGhost: null,
      ghostPos: null
    };

    mapScreen.classList.add("hidden");
    garageScreen.classList.add("hidden");
    pauseOverlay.classList.add("hidden");
    creditsOverlay.classList.add("hidden");
    resultOverlay.classList.add("hidden");
    controlHint.classList.add("hidden");
    gameHud.classList.remove("hidden");

    document.getElementById("hudLevel").textContent = "TUTORIAL";
    document.getElementById("hudPar").textContent = "TRAINING";
    syncControlModeUI();
    lastFrameTime = performance.now();
  }

  document.getElementById("openTutorialBtn").addEventListener("click", startTutorial);

  function showResult(won) {
    tutorialBanner.classList.add("hidden");
    touchControls.classList.add("hidden");
    pauseOverlay.classList.add("hidden");

    if (runState.isTutorial) {
      Economy.markTutorialDone();
      gameHud.classList.add("hidden");
      resultOverlay.classList.remove("hidden");
      document.getElementById("resultStars").textContent = won ? "★★★" : "☆☆☆";
      document.getElementById("resultTitle").textContent = won ? "TRAINING COMPLETE" : "TRY AGAIN";
      document.getElementById("resultStats").innerHTML = won
        ? "You're ready for <b>The Bounce Engine</b>.<br>Replay the tutorial anytime from the map."
        : `Missed the <b>${runState.ball.hitHint}</b>.<br>Give it another quick run.`;
      document.getElementById("resultTip").classList.add("hidden");

      const primaryBtn = document.getElementById("resultPrimaryBtn");
      if (won) {
        primaryBtn.textContent = "PLAY LEVEL 1";
        primaryBtn.onclick = () => startLevel(1);
      } else {
        primaryBtn.textContent = "RETRY TUTORIAL";
        primaryBtn.onclick = startTutorial;
      }
      return;
    }

    const { levelId, level, elapsed, coinsGrabbed, ball } = runState;
    const m = level.metrics;
    const beatPar = elapsed <= m.parTime;
    const beatCoins = coinsGrabbed >= Math.ceil(m.coinQuota * 0.7);

    let stars = 0;
    if (won) {
      stars = 1 + (beatPar ? 1 : 0) + (beatCoins ? 1 : 0);
    }

    const newCoins = Economy.recordRun(levelId, won, stars, coinsGrabbed);

    gameHud.classList.add("hidden");
    resultOverlay.classList.remove("hidden");

    document.getElementById("resultStars").textContent = "★".repeat(stars) + "☆".repeat(3 - stars);
    document.getElementById("resultTitle").textContent = won ? `LEVEL ${levelId} CLEAR` : "RUPTURED";
    document.getElementById("resultStats").innerHTML = `
      TIME: <b>${elapsed.toFixed(1)}s</b> (PAR ${m.parTime}s)<br>
      COINS: <b>${coinsGrabbed}/${m.coinQuota}</b> ${newCoins > 0 ? `<span class="emerald">(+${newCoins} NEW)</span>` : "(QUOTA BANKED)"}
    `;

    const tipEl = document.getElementById("resultTip");
    if (!won && ball.hitHint) {
      tipEl.textContent = `Physics Hint: Try upgrading ${ball.hitHint} or timing your double-action.`;
      tipEl.classList.remove("hidden");
    } else if (won && !Economy.isLevelUnlocked(levelId + 1)) {
      const req = Economy.getGateRequirement(levelId + 1);
      tipEl.textContent = `Sector Gate ahead! Earn ${req}★ total from earlier levels to unlock Level ${levelId + 1}.`;
      tipEl.classList.remove("hidden");
    } else {
      tipEl.classList.add("hidden");
    }

    const primaryBtn = document.getElementById("resultPrimaryBtn");
    if (won && Economy.isLevelUnlocked(levelId + 1)) {
      primaryBtn.textContent = `NEXT: LEVEL ${levelId + 1}`;
      primaryBtn.onclick = () => startLevel(levelId + 1);
    } else {
      primaryBtn.textContent = "RETRY LEVEL";
      primaryBtn.onclick = () => startLevel(levelId);
    }
  }

  document.getElementById("resultGarageBtn").addEventListener("click", openGarage);
  document.getElementById("resultMapBtn").addEventListener("click", openMap);

  // --- 5. CONTROLS (Keyboard + Swipe Mode + On-Screen Button Mode) ---
  let lastDownTime = 0;

  function triggerJump() {
    if (!runState || runState.ended || runState.paused) return;
    const wasInAir = !runState.ball.grounded;
    const res = runState.ball.jump();
    if (res === "kinetic") {
      if (Audio.kineticLaunch) Audio.kineticLaunch(runState.ball.slamCombo || 1);
      else Audio.jump(true);
    } else if (res) {
      Audio.jump(wasInAir);
    }
  }

  function triggerDown() {
    if (!runState || runState.ended || runState.paused) return;
    const now = performance.now();
    const isDoubleDown = now - lastDownTime < 280;
    lastDownTime = now;
    runState.ball.slide(isDoubleDown);
    Audio.slide(isDoubleDown);
  }

  // Laptop Keyboard (including Esc / P to Pause)
  window.addEventListener("keydown", (e) => {
    if (!runState || runState.ended) return;
    if (e.repeat) return;
    if (e.key === "Escape" || e.key === "p" || e.key === "P") {
      e.preventDefault();
      if (runState.paused) resumeGame();
      else pauseGame();
      return;
    }
    if (runState.paused) return;
    if (e.key === "ArrowUp" || e.key === "w" || e.key === "W" || e.key === " ") {
      e.preventDefault();
      triggerJump();
    } else if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") {
      e.preventDefault();
      triggerDown();
    }
  });

  // On-Screen Buttons (Instant touchstart + mouse fallback)
  const btnJump = document.getElementById("btnJump");
  const btnSlide = document.getElementById("btnSlide");

  btnJump.addEventListener("touchstart", (e) => { e.preventDefault(); triggerJump(); }, { passive: false });
  btnJump.addEventListener("mousedown", (e) => { e.preventDefault(); triggerJump(); });

  btnSlide.addEventListener("touchstart", (e) => { e.preventDefault(); triggerDown(); }, { passive: false });
  btnSlide.addEventListener("mousedown", (e) => { e.preventDefault(); triggerDown(); });

  // Mobile Pure Swipe Engine (Active only in Swipe Mode)
  let touchStartY = 0;
  let swipeConsumed = false;

  canvas.addEventListener("touchstart", (e) => {
    if (!runState || runState.ended || runState.paused || Economy.data.controlMode === "buttons") return;
    touchStartY = e.touches[0].clientY;
    swipeConsumed = false;
  }, { passive: true });

  canvas.addEventListener("touchmove", (e) => {
    if (!runState || runState.ended || runState.paused || swipeConsumed || Economy.data.controlMode === "buttons") return;
    const dy = e.touches[0].clientY - touchStartY;
    if (dy < -24) {
      swipeConsumed = true;
      triggerJump();
    } else if (dy > 24) {
      swipeConsumed = true;
      triggerDown();
    }
  }, { passive: true });

  // --- MAIN RENDER & PHYSICS LOOP ---
  function tick(now) {
    const dt = Math.min(0.033, (now - lastFrameTime) / 1000 || 0.016);
    lastFrameTime = now;

    if (runState) {
      const { level, ball } = runState;

      if (!runState.paused) {
        const res = ball.update(dt, level.metrics.baseSpeed, level.obstacles, level.coins);

        if (res.slammed && Audio.slam) {
          Audio.slam(ball.slamCombo || 1);
        }

        if (res.collectedCoin) {
          runState.coinsGrabbed++;
          Audio.coin();
        }

        if (!ball.burst && !runState.ended) {
          runState.elapsed += dt;

          // Record & sample Personal Best Ghost
          if (runState.elapsed - runState.ghostLastT >= 0.1) {
            runState.ghostLastT = runState.elapsed;
            runState.ghostRecord.push({ x: Math.round(ball.cx), y: Math.round(ball.cy) });
          }
          runState.ghostPos = GhostSystem.sampleAt(runState.pbGhost, runState.elapsed);

          const pct = Math.min(100, Math.max(0, ((ball.cx - 160) / (level.finishX - 160)) * 100));
          const remM = Math.max(0, Math.ceil((level.finishX - ball.cx) / Engine.PX_PER_M));
          document.getElementById("hudProgressFill").style.width = `${pct}%`;
          document.getElementById("hudDist").textContent = `${remM} m`;
          document.getElementById("hudTimer").textContent = `${runState.elapsed.toFixed(1)}s`;
          document.getElementById("hudCoins").textContent = `${runState.coinsGrabbed}/${level.metrics.coinQuota}`;

          if (runState.isTutorial) {
            const isTouch = "ontouchstart" in window || navigator.maxTouchPoints > 0;
            const isButtons = Economy.data.controlMode === "buttons";
            const active = level.prompts.find((p) => ball.cx >= p.xStart && ball.cx <= p.xEnd);
            if (active) {
              let msg = isTouch ? active.touch : active.key;
              if (isButtons) msg = msg.replace(/SWIPE/g, "TAP");
              tutorialBanner.textContent = msg;
              tutorialBanner.classList.remove("hidden");
            } else {
              tutorialBanner.classList.add("hidden");
            }
          }

          if (ball.cx >= level.finishX) {
            runState.ended = true;
            if (!runState.isTutorial) {
              GhostSystem.saveIfBest(runState.levelId, runState.elapsed, runState.ghostRecord);
            }
            if (navigator.vibrate) navigator.vibrate([25, 35, 65]);
            showResult(true);
            Audio.win();
          }
        } else if (ball.burst && !runState.ended) {
          if (runState.burstTimer === 0) {
            Audio.rupture();
          }
          runState.burstTimer += dt;
          if (runState.burstTimer > 0.85) {
            runState.ended = true;
            showResult(false);
          }
        }
      }

      Renderer.render(ctx, W, H, runState, now / 1000);
    }

    requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);
  playSplashAnimation();
})();

/* =========================================================
   LIQUID GLASS GYROSCOPE, TILT REFLECTION & TAP RIPPLE
   ========================================================= */
(function initLiquidGlassTilt() {
  let targetX = 0, targetY = 0;
  let currX = 0, currY = 0;
  let gyroEnabled = false;

  function handleOrientation(e) {
    if (e.gamma === null || e.beta === null) return;
    gyroEnabled = true;
    targetX = Math.max(-1, Math.min(1, e.gamma / 35));
    targetY = Math.max(-1, Math.min(1, (e.beta - 45) / 35));
  }

  function enableGyro() {
    if (typeof DeviceOrientationEvent !== "undefined" &&
        typeof DeviceOrientationEvent.requestPermission === "function") {
      DeviceOrientationEvent.requestPermission()
        .then((res) => {
          if (res === "granted") window.addEventListener("deviceorientation", handleOrientation, true);
        })
        .catch(() => {});
    } else {
      window.addEventListener("deviceorientation", handleOrientation, true);
    }
  }

  window.addEventListener("pointerdown", enableGyro, { once: true });
  enableGyro();

  // Touch-Origin Light Ripple on Liquid Glass Buttons
  document.addEventListener("pointerdown", (e) => {
    const btn = e.target.closest(".liquid-btn");
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    btn.style.setProperty("--tap-x", `${((e.clientX - rect.left) / rect.width) * 100}%`);
    btn.style.setProperty("--tap-y", `${((e.clientY - rect.top) / rect.height) * 100}%`);
  }, { passive: true });

  // Desktop Mouse Fallback
  window.addEventListener("pointermove", (e) => {
    if (gyroEnabled) return;
    targetX = (e.clientX / window.innerWidth) * 2 - 1;
    targetY = (e.clientY / window.innerHeight) * 2 - 1;
  }, { passive: true });

  function updateGlassLight() {
    currX += (targetX - currX) * 0.12;
    currY += (targetY - currY) * 0.12;

    const angle = 135 + currX * 48 - currY * 28;
    const root = document.documentElement.style;
    root.setProperty("--tilt-x", currX.toFixed(3));
    root.setProperty("--tilt-y", currY.toFixed(3));
    root.setProperty("--glare-angle", `${angle.toFixed(1)}deg`);

    requestAnimationFrame(updateGlassLight);
  }
  requestAnimationFrame(updateGlassLight);
})();