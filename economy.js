window.Bounce = window.Bounce || {};

Bounce.UPGRADE_DEFS = [
  {
    id: "jumpPower",
    name: "JUMP POWER",
    desc: "Higher vertical launch to clear tall fences & street lamps.",
    maxTier: 5,
    costs: [0, 8, 16, 26, 38]
  },
  {
    id: "airBoost",
    name: "AIR JUMP",
    desc: "Stronger mid-air double jump for wide gaps & tall poles.",
    maxTier: 5,
    costs: [0, 10, 18, 28, 40]
  },
  {
    id: "powerSlide",
    name: "POWER SLIDE",
    desc: "Flatter squeeze & longer burst to clear ultra-low vents.",
    maxTier: 5,
    costs: [0, 10, 18, 28, 40]
  },
  {
    id: "fastDrop",
    name: "FAST-DROP & GRIP",
    desc: "Faster mid-air slam & recovery for tight high-level combos.",
    maxTier: 5,
    costs: [0, 8, 16, 24, 36]
  }
];

Bounce.Economy = {
  STORAGE_KEY: "bounce_engine_save_v1",
  data: null,

  load() {
    try {
      this.data = JSON.parse(localStorage.getItem(this.STORAGE_KEY));
    } catch (_) {
      this.data = null;
    }
    if (!this.data) {
      this.data = {
        highestCleared: 0,
        stars: {},       // levelId -> 1..3
        bestCoins: {},   // levelId -> finite collected quota
        spentCoins: 0,
        upgrades: { jumpPower: 1, airBoost: 1, powerSlide: 1, fastDrop: 1 },
        tutorialDone: false,
        controlMode: "swipe"
      };
      this.save();
    } else {
      if (this.data.tutorialDone === undefined) this.data.tutorialDone = true;
      if (!this.data.controlMode) this.data.controlMode = "swipe";
      this.save();
    }
  },

  save() {
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.data));
  },

  markTutorialDone() {
    this.data.tutorialDone = true;
    this.save();
  },

  toggleControlMode() {
    this.data.controlMode = this.data.controlMode === "buttons" ? "swipe" : "buttons";
    this.save();
    return this.data.controlMode;
  },

  getTotalStars() {
    return Object.values(this.data.stars).reduce((a, b) => a + b, 0);
  },

  getTotalEarnedCoins() {
    return Object.values(this.data.bestCoins).reduce((a, b) => a + b, 0);
  },

  getAvailableCoins() {
    return Math.max(0, this.getTotalEarnedCoins() - this.data.spentCoins);
  },

  // Star Gate every 5 levels: Lvl 6 needs 8★, Lvl 11 needs 17★, etc.
  getGateRequirement(levelId) {
    if (levelId <= 5) return 0;
    const sector = Math.floor((levelId - 1) / 5);
    return Math.floor(sector * 5 * 1.7);
  },

  isLevelUnlocked(levelId) {
    if (levelId === 1) return true;
    const prevCleared = levelId <= this.data.highestCleared + 1;
    const gateMet = this.getTotalStars() >= this.getGateRequirement(levelId);
    return prevCleared && gateMet;
  },

  getNextPlayableLevel() {
    const candidate = this.data.highestCleared + 1;
    return this.isLevelUnlocked(candidate) ? candidate : Math.max(1, this.data.highestCleared);
  },

  // Finite Coin Bank: only rewards delta above previous best on this level
  recordRun(levelId, won, starsEarned, coinsGrabbed) {
    const prevCoins = this.data.bestCoins[levelId] || 0;
    const newCoins = Math.max(0, coinsGrabbed - prevCoins);
    if (newCoins > 0) {
      this.data.bestCoins[levelId] = coinsGrabbed;
    }
    if (won) {
      this.data.stars[levelId] = Math.max(this.data.stars[levelId] || 0, starsEarned);
      this.data.highestCleared = Math.max(this.data.highestCleared, levelId);
    }
    this.save();
    return newCoins;
  },

  buyUpgrade(id) {
    const def = Bounce.UPGRADE_DEFS.find((u) => u.id === id);
    if (!def) return false;
    const tier = this.data.upgrades[id];
    if (tier >= def.maxTier) return false;
    const cost = def.costs[tier];
    if (this.getAvailableCoins() < cost) return false;
    this.data.upgrades[id] = tier + 1;
    this.data.spentCoins += cost;
    this.save();
    return true;
  },

  // Free Respec so finite coins can never softlock a player
  respecAll() {
    this.data.upgrades = { jumpPower: 1, airBoost: 1, powerSlide: 1, fastDrop: 1 };
    this.data.spentCoins = 0;
    this.save();
  }
};