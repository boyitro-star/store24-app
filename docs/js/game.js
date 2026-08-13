/**
 * แกนกลางของเกม — ไม่แตะ DOM เลยแม้แต่บรรทัดเดียว
 * ทำให้ทดสอบได้ด้วยการเรียกฟังก์ชันตรงๆ และเปลี่ยนหน้าตาเกมได้โดยไม่ต้องแก้ตรรกะ
 *
 * โครงสร้างข้อมูลหลักคือ state.fixtures ซึ่งเก็บของทีละชิ้นพร้อมพิกัดบนกริด
 * ต่างจากเกมเวอร์ชันเก่าที่เก็บแค่จำนวนรวม การรู้ตำแหน่งจริงคือเงื่อนไขจำเป็น
 * ของทุกระบบในเฟสถัดไป เช่นลูกค้าเดินไปหยิบของหรือต่อคิวที่เคาน์เตอร์
 */

/** สถานะเริ่มต้นของเกมใหม่ สร้างวัตถุใหม่ทุกครั้งที่เรียก */
function createState() {
  return {
    money: 0,
    /** เงินสะสมตลอดชีพ ใช้กับความสำเร็จ ไม่เคยลด */
    lifetimeEarned: 0,
    /** จำนวนครั้งที่กดช่วยคิดเงิน */
    totalClicks: 0,

    /** ขั้นขนาดร้าน อ้างอิง index ใน STORE_SIZES */
    sizeLevel: 0,
    /** ของที่วางในร้าน แต่ละชิ้นมีพิกัดของตัวเอง */
    fixtures: [],
    /** เลขรันสำหรับตั้ง id ให้ของชิ้นใหม่ */
    nextFixtureId: 1,

    /**
     * คิวที่รอคิดเงิน เก็บเป็นจำนวนเงิน
     * โตขึ้นเมื่อกำลังผลิตมากกว่ากำลังคิดเงิน ลดลงเมื่อผู้เล่นกดช่วย
     */
    queue: 0,

    gems: 0,
    shopItems: [],
    achievements: [],
    questIndex: 0,

    themes: ['night'],
    theme: 'night',

    /** โบนัสจากโฆษณา เก็บลงเซฟเพราะผู้เล่นลงแรงดูมาแล้ว */
    adBoostUntil: 0,
    adBoostMult: 1,
    lastGemAdAt: 0,
    autoClickUntil: 0,
    lastAutoClickAdAt: 0,

    startedAt: Date.now(),
    lastSeen: Date.now(),
  };
}

const game = {
  state: createState(),

  /** ความสำเร็จและเพชรที่เพิ่งได้ รอให้ UI แสดงแล้วเคลียร์ */
  pendingAchievements: [],
  pendingGems: 0,

  /** โบนัสชั่วคราว ไม่เซฟ หมดอายุเมื่อปิดเกม เพื่อกันการโกงด้วยการปิดเปิดแอป */
  buff: { multiplier: 1, endsAt: 0 },

  /** เศษการกดของแคชเชียร์ AI ที่ยกยอดข้ามเฟรม */
  autoClickCarry: 0,

  /* ================= พื้นที่ร้าน ================= */

  /** ข้อมูลขนาดร้านขั้นปัจจุบัน */
  storeSize() {
    return STORE_SIZES[Math.min(this.state.sizeLevel, STORE_SIZES.length - 1)];
  },

  gridCols() { return this.storeSize().cols; },
  gridRows() { return this.storeSize().rows; },
  totalSlots() { return this.gridCols() * this.gridRows(); },

  /** ยังขยายร้านได้อีกไหม */
  canExpandMore() {
    return this.state.sizeLevel < STORE_SIZES.length - 1;
  },

  /** ค่าขยายร้านขั้นถัดไป คืน null ถ้าขยายสุดแล้ว */
  expandCost() {
    if (!this.canExpandMore()) return null;
    return STORE_SIZES[this.state.sizeLevel + 1].cost;
  },

  /** ขยายพื้นที่ร้าน คืน true ถ้าสำเร็จ */
  expand() {
    const cost = this.expandCost();
    if (cost === null || this.state.money < cost) return false;

    this.state.money -= cost;
    this.state.sizeLevel++;
    this.checkAchievements();
    return true;
  },

  /* ================= ของในร้าน ================= */

  /** ข้อมูลชนิดของจาก id */
  fixtureType(typeId) {
    return FIXTURES.find((f) => f.id === typeId);
  },

  /** ของที่วางอยู่ช่องนี้ คืน null ถ้าว่าง */
  fixtureAt(col, row) {
    return this.state.fixtures.find((f) => f.col === col && f.row === row) || null;
  },

  /** ช่องนี้อยู่ในร้านและว่างพอจะวางของได้ไหม */
  canPlaceAt(col, row) {
    if (col < 0 || row < 0 || col >= this.gridCols() || row >= this.gridRows()) return false;
    return this.fixtureAt(col, row) === null;
  },

  /** จำนวนช่องที่ยังว่างอยู่ */
  freeSlots() {
    return this.totalSlots() - this.state.fixtures.length;
  },

  /**
   * ราคาซื้อของชนิดนี้ชิ้นถัดไป
   * แพงขึ้นตามจำนวนที่มีอยู่แล้ว เพื่อไม่ให้ผู้เล่นวางของชนิดเดียวเต็มร้าน
   */
  placeCost(typeId) {
    const type = this.fixtureType(typeId);
    if (!type) return Infinity;
    const owned = countType(this.state, typeId);
    return Math.ceil(type.baseCost * Math.pow(1 + FIXTURE_COST_GROWTH, owned));
  },

  /** ค่าอัปเกรดของชิ้นนี้ไประดับถัดไป คืน null ถ้าสุดระดับแล้ว */
  upgradeCost(fixture) {
    if (!fixture || fixture.level >= MAX_LEVEL) return null;
    const type = this.fixtureType(fixture.type);
    return Math.ceil(type.baseCost * Math.pow(LEVEL_COST_GROWTH, fixture.level));
  },

  /** ขายของชิ้นนี้คืนได้กี่บาท */
  sellValue(fixture) {
    return Math.floor((fixture.invested || 0) * SELL_REFUND);
  },

  /** กำลังของของชิ้นนี้ตามระดับ (บาทต่อวินาที) */
  fixtureRate(fixture) {
    const type = this.fixtureType(fixture.type);
    if (!type) return 0;
    return type.baseRate * Math.pow(LEVEL_RATE_GROWTH, fixture.level - 1);
  },

  /**
   * วางของลงช่อง คืน true ถ้าสำเร็จ
   * ล้มเหลวเมื่อช่องไม่ว่าง อยู่นอกร้าน หรือเงินไม่พอ
   */
  place(typeId, col, row) {
    if (!this.canPlaceAt(col, row)) return false;

    const cost = this.placeCost(typeId);
    if (this.state.money < cost) return false;

    this.state.money -= cost;
    this.state.fixtures.push({
      id: this.state.nextFixtureId++,
      type: typeId,
      col,
      row,
      level: 1,
      invested: cost,
    });
    this.checkAchievements();
    return true;
  },

  /** อัปเกรดของชิ้นนี้ขึ้นหนึ่งระดับ คืน true ถ้าสำเร็จ */
  upgrade(fixtureId) {
    const fixture = this.state.fixtures.find((f) => f.id === fixtureId);
    if (!fixture) return false;

    const cost = this.upgradeCost(fixture);
    if (cost === null || this.state.money < cost) return false;

    this.state.money -= cost;
    fixture.level++;
    fixture.invested += cost;
    this.checkAchievements();
    return true;
  },

  /** ขายของชิ้นนี้คืน คืนจำนวนเงินที่ได้ หรือ 0 ถ้าขายไม่ได้ */
  sell(fixtureId) {
    const index = this.state.fixtures.findIndex((f) => f.id === fixtureId);
    if (index === -1) return 0;

    const refund = this.sellValue(this.state.fixtures[index]);
    this.state.fixtures.splice(index, 1);
    this.state.money += refund;
    return refund;
  },

  /* ================= ตัวคูณ ================= */

  /** ตัวคูณจากของถาวรที่ซื้อด้วยเพชร */
  shopMultiplier(type) {
    let mult = 1;
    for (const id of this.state.shopItems) {
      const item = SHOP_ITEMS.find((i) => i.id === id);
      if (item && item.effect.type === type) mult *= item.effect.mult;
    }
    return mult;
  },

  hasShopItem(itemId) {
    return this.state.shopItems.includes(itemId);
  },

  /** โบนัสถาวรจากความสำเร็จ */
  permanentMultiplier() {
    return 1 + this.state.achievements.length * ACHIEVEMENT_BONUS_EACH;
  },

  buffMultiplier() {
    return Date.now() < this.buff.endsAt ? this.buff.multiplier : 1;
  },

  buffSecondsLeft() {
    return Math.max(0, Math.ceil((this.buff.endsAt - Date.now()) / 1000));
  },

  applyBuff(multiplier, seconds) {
    this.buff = { multiplier, endsAt: Date.now() + seconds * 1000 };
  },

  adBoostMultiplier() {
    return Date.now() < this.state.adBoostUntil ? this.state.adBoostMult : 1;
  },

  adBoostSecondsLeft() {
    return Math.max(0, Math.ceil((this.state.adBoostUntil - Date.now()) / 1000));
  },

  isAdBoostFull() {
    return this.adBoostSecondsLeft() >= AD_BOOST_MAX_MINUTES * 60 - 1;
  },

  /** เริ่มหรือต่อเวลาโบนัสโฆษณา คืนวินาทีที่เพิ่มได้จริง */
  startAdBoost() {
    const capMs = AD_BOOST_MAX_MINUTES * 60 * 1000;
    const now = Date.now();
    const current = Math.max(now, this.state.adBoostUntil);
    const capped = Math.min(current + AD_BOOST_MINUTES * 60 * 1000, now + capMs);

    const added = Math.max(0, Math.round((capped - current) / 1000));
    this.state.adBoostUntil = capped;
    this.state.adBoostMult = AD_BOOST_MULTIPLIER;
    return added;
  },

  /** ตัวคูณรวมที่ใช้กับทั้งยอดขายและกำลังคิดเงิน */
  globalMultiplier() {
    return this.permanentMultiplier() * this.buffMultiplier() * this.adBoostMultiplier();
  },

  /* ================= เศรษฐกิจ ================= */

  /**
   * กำลังผลิต — ของในร้านสร้างยอดขายได้กี่บาทต่อวินาที
   * นี่คือปริมาณลูกค้าที่อยากซื้อของ ยังไม่ใช่เงินที่เข้ากระเป๋าจริง
   */
  supplyRate() {
    let total = 0;
    for (const f of this.state.fixtures) {
      if (this.fixtureType(f.type).role === 'supply') total += this.fixtureRate(f);
    }
    return total * this.shopMultiplier('income_mult') * this.globalMultiplier();
  },

  /**
   * กำลังคิดเงิน — เคาน์เตอร์รับเงินได้ทันกี่บาทต่อวินาที
   * เป็นเพดานของรายได้จริง ส่วนที่ล้นจะไปกองเป็นคิว
   */
  checkoutRate() {
    let total = 0;
    for (const f of this.state.fixtures) {
      if (this.fixtureType(f.type).role === 'checkout') total += this.fixtureRate(f);
    }
    return total * this.shopMultiplier('checkout_mult') * this.globalMultiplier();
  },

  /** รายได้จริงต่อวินาที คือค่าที่น้อยกว่าระหว่างกำลังผลิตกับกำลังคิดเงิน */
  income() {
    return Math.min(this.supplyRate(), this.checkoutRate());
  },

  /** ส่วนที่ผลิตได้แต่คิดเงินไม่ทัน ตกลงคิวต่อวินาที */
  overflowRate() {
    return Math.max(0, this.supplyRate() - this.checkoutRate());
  },

  /** เพดานคิว ถ้าคิวเต็มแล้วลูกค้าที่เกินมาจะเดินหนี */
  queueCap() {
    return this.checkoutRate() * QUEUE_CAP_SECONDS;
  },

  /** คิวเต็มความจุแล้วกี่ส่วน (0–1) ใช้เตือนผู้เล่นว่าต้องรีบกดหรือเพิ่มเคาน์เตอร์ */
  queueFullness() {
    const cap = this.queueCap();
    return cap <= 0 ? 0 : Math.min(this.state.queue / cap, 1);
  },

  /** เพิ่มเงินและนับยอดสะสม */
  earn(amount) {
    if (amount <= 0) return;
    this.state.money += amount;
    this.state.lifetimeEarned += amount;
  },

  /**
   * เดินเวลาไปข้างหน้า
   * รายได้เข้ากระเป๋าตามกำลังคิดเงิน ส่วนที่ล้นไปกองในคิวจนเต็มเพดาน
   */
  advance(seconds) {
    if (seconds <= 0) return 0;

    const earned = this.income() * seconds;
    this.earn(earned);

    const cap = this.queueCap();
    this.state.queue = Math.min(this.state.queue + this.overflowRate() * seconds, cap);

    this.checkAchievements();
    return earned;
  },

  /**
   * เงินที่จะได้ถ้ากดช่วยคิดเงินตอนนี้
   * ยิ่งคิวยาวยิ่งได้เยอะ จึงคุ้มที่จะกดตอนร้านแน่นมากกว่ากดรัวตลอดเวลา
   */
  clickValue() {
    // อิงยอดขายไม่ใช่รายได้จริง เพราะตอนคิวแน่นรายได้ถูกคอขวดกดไว้
    // ถ้าใช้รายได้ การกดจะอ่อนแรงพอดีตอนที่ผู้เล่นต้องการมันมากที่สุด
    const power = this.supplyRate();
    const fromQueue = Math.min(this.state.queue, power * CLICK_QUEUE_SECONDS);
    const floor = power * CLICK_MIN_SECONDS;
    return Math.max(fromQueue, floor) * this.shopMultiplier('click_mult');
  },

  /**
   * ผู้เล่นกดช่วยคิดเงิน ดึงคิวออกมาเป็นเงินจริง
   * @returns {{ amount: number, fromQueue: boolean }}
   */
  click() {
    const amount = this.clickValue();
    const drained = Math.min(this.state.queue, this.supplyRate() * CLICK_QUEUE_SECONDS);

    this.state.queue = Math.max(0, this.state.queue - drained);
    this.earn(amount);
    this.state.totalClicks++;
    this.checkAchievements();

    return { amount, fromQueue: drained > 0 };
  },

  /* ================= แคชเชียร์ AI ================= */

  autoClickSecondsLeft() {
    return Math.max(0, Math.ceil((this.state.autoClickUntil - Date.now()) / 1000));
  },

  isAutoClickActive() { return this.autoClickSecondsLeft() > 0; },

  isAutoClickFull() {
    return this.autoClickSecondsLeft() >= AUTO_CLICK_MAX_MINUTES * 60 - 1;
  },

  autoClickAdCooldownLeft() {
    const passed = (Date.now() - this.state.lastAutoClickAdAt) / 1000;
    return Math.max(0, Math.ceil(AUTO_CLICK_COOLDOWN - passed));
  },

  /** เรียกแคชเชียร์ AI มาช่วยกด คืนวินาทีที่เพิ่มได้จริง */
  startAutoClick() {
    const capMs = AUTO_CLICK_MAX_MINUTES * 60 * 1000;
    const now = Date.now();
    const current = Math.max(now, this.state.autoClickUntil);
    const capped = Math.min(current + AUTO_CLICK_MINUTES * 60 * 1000, now + capMs);

    const added = Math.max(0, Math.round((capped - current) / 1000));
    this.state.autoClickUntil = capped;
    return added;
  },

  /**
   * ให้แคชเชียร์ AI กดแทนผู้เล่นตามเวลาที่ผ่านไป
   * เก็บเศษไว้ใน autoClickCarry เพื่อไม่ให้ปัดทิ้งทุกเฟรม
   */
  runAutoClick(deltaSeconds) {
    if (!this.isAutoClickActive()) {
      this.autoClickCarry = 0;
      return 0;
    }

    this.autoClickCarry += deltaSeconds * AUTO_CLICK_RATE;
    const clicks = Math.floor(this.autoClickCarry);
    if (clicks <= 0) return 0;

    this.autoClickCarry -= clicks;
    for (let i = 0; i < clicks; i++) this.click();
    return clicks;
  },

  /* ================= ความสำเร็จ ================= */

  checkAchievements() {
    for (const achievement of ACHIEVEMENTS) {
      if (this.state.achievements.includes(achievement.id)) continue;
      if (!achievement.check(this.state)) continue;

      this.state.achievements.push(achievement.id);
      this.pendingAchievements.push(achievement);
      this.addGems(GEMS_PER_ACHIEVEMENT);
    }
  },

  isAchievementUnlocked(achievement) {
    return this.state.achievements.includes(achievement.id);
  },

  /* ================= เควส ================= */

  currentQuest() {
    return QUESTS[this.state.questIndex] || null;
  },

  /** ความคืบหน้าเควสปัจจุบัน คืน null ถ้าทำครบแล้ว */
  questProgress() {
    const quest = this.currentQuest();
    if (!quest) return null;

    const { current, target } = quest.progress(this.state);
    return {
      quest,
      current: Math.min(current, target),
      target,
      ratio: Math.min(current / target, 1),
      complete: current >= target,
    };
  },

  /** รับรางวัลเควสที่ทำสำเร็จ คืนจำนวนเงิน หรือ 0 ถ้ายังรับไม่ได้ */
  claimQuest() {
    const progress = this.questProgress();
    if (!progress || !progress.complete) return 0;

    this.earn(progress.quest.reward);
    this.state.questIndex++;
    this.addGems(GEMS_PER_QUEST);
    this.checkAchievements();
    return progress.quest.reward;
  },

  /* ================= เพชรและร้านค้า ================= */

  addGems(amount) {
    if (amount <= 0) return;
    this.state.gems += amount;
    this.pendingGems += amount;
  },

  gemAdCooldownLeft() {
    const passed = (Date.now() - this.state.lastGemAdAt) / 1000;
    return Math.max(0, Math.ceil(GEM_AD_COOLDOWN - passed));
  },

  claimGemFromAd() {
    if (this.gemAdCooldownLeft() > 0) return false;
    this.state.lastGemAdAt = Date.now();
    this.addGems(GEMS_PER_AD);
    return true;
  },

  canBuyShopItem(item) {
    if (item.kind === 'permanent' && this.hasShopItem(item.id)) return false;
    return this.state.gems >= item.gems;
  },

  /** ซื้อของในร้านค้า คืนข้อความบอกผล หรือ null ถ้าซื้อไม่ได้ */
  buyShopItem(itemId) {
    const item = SHOP_ITEMS.find((i) => i.id === itemId);
    if (!item || !this.canBuyShopItem(item)) return null;

    this.state.gems -= item.gems;

    switch (item.effect.type) {
      case 'time_skip': {
        const amount = this.income() * item.effect.hours * 3600;
        this.earn(amount);
        return `รับเงินล่วงหน้า ${formatMoney(amount)}`;
      }
      case 'boost':
        this.applyBuff(item.effect.mult, item.effect.minutes * 60);
        return `รายได้ ×${item.effect.mult} นาน ${item.effect.minutes} นาที`;
      default:
        this.state.shopItems.push(item.id);
        return item.desc;
    }
  },

  hasTheme(themeId) { return this.state.themes.includes(themeId); },

  buyTheme(themeId) {
    const theme = THEMES.find((t) => t.id === themeId);
    if (!theme || this.hasTheme(themeId)) return false;
    if (this.state.gems < theme.gems) return false;

    this.state.gems -= theme.gems;
    this.state.themes.push(themeId);
    this.state.theme = themeId;
    return true;
  },

  setTheme(themeId) {
    if (!this.hasTheme(themeId)) return false;
    this.state.theme = themeId;
    return true;
  },
};
