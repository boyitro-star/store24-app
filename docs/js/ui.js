/**
 * ทุกอย่างที่แตะ DOM อยู่ในไฟล์นี้
 *
 * หน้าจอมีสองโหมดการเล่นที่ทำงานคู่กัน
 *   แตะบนฉาก   = โหมดบริหาร เลือกช่องเพื่อวางของ อัปเกรด หรือขายคืน
 *   แตะปุ่มล่าง = โหมดคลิกเกอร์ ช่วยคิดเงินตอนลูกค้าแน่นคิว
 */

const SUFFIXES = ['', 'K', 'M', 'B', 'T', 'aa', 'ab', 'ac', 'ad', 'ae', 'af'];

/** แปลงตัวเลขให้อ่านง่าย เช่น 1234567 -> 1.23M */
function formatNumber(value) {
  if (!isFinite(value)) return '∞';
  if (value < 0) return '-' + formatNumber(-value);
  if (value < 1000) {
    return value < 10 && value % 1 !== 0 ? value.toFixed(1) : Math.floor(value).toString();
  }
  const tier = Math.min(Math.floor(Math.log10(value) / 3), SUFFIXES.length - 1);
  const scaled = value / Math.pow(1000, tier);
  const digits = scaled < 10 ? 2 : scaled < 100 ? 1 : 0;
  return scaled.toFixed(digits) + SUFFIXES[tier];
}

function formatMoney(value) {
  return '฿' + formatNumber(value);
}

/** วินาที -> "2 ชม. 15 นาที" ใช้กับช่วงเวลายาว */
function formatDuration(seconds) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (hours > 0) return `${hours} ชม. ${minutes} นาที`;
  return `${minutes} นาที`;
}

/** วินาที -> "1:23:45" ใช้กับตัวนับถอยหลังที่ต้องเห็นวินาที */
function formatCountdown(seconds) {
  const pad = (n) => String(n).padStart(2, '0');
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  if (hours > 0) return `${hours}:${pad(minutes)}:${pad(secs)}`;
  return `${minutes}:${pad(secs)}`;
}

const ui = {
  el: {},

  /** จำสิ่งที่วาดไว้แล้ว เพื่อไม่สร้าง DOM ใหม่ทุกเฟรม */
  cache: { quest: '', questsDone: '', achievements: '', catalog: '' },

  /** ช่องที่แผงคำสั่งกำลังเปิดค้างอยู่ */
  sheetTile: null,

  /** เงินออฟไลน์ที่รอให้ผู้เล่นดูโฆษณาเพื่อรับสองเท่า */
  pendingOfflineAmount: 0,

  init() {
    const id = (name) => document.getElementById(name);
    this.el = {
      money: id('money'),
      rateIncome: id('rate-income'),
      rateDetail: id('rate-detail'),
      bonusBar: id('bonus-bar'),
      buffBar: id('buff-bar'),
      adBoostBar: id('adboost-bar'),
      autoClickBar: id('autoclick-bar'),
      gemBadgeCount: id('gem-badge-count'),

      queueFill: id('queue-fill'),
      queueLabel: id('queue-label'),
      checkoutButton: id('checkout-button'),
      checkoutValue: id('checkout-value'),

      boosts: id('boosts'),
      boostIncome: id('boost-income'),
      boostIncomeSub: id('boost-income-sub'),
      boostAuto: id('boost-auto'),
      boostAutoSub: id('boost-auto-sub'),

      tabs: document.querySelectorAll('.tab'),
      panels: document.querySelectorAll('.panel'),
      questCurrent: id('quest-current'),
      questDone: id('quest-done'),
      questBadge: id('quest-badge'),

      expandSize: id('expand-size'),
      expandUsage: id('expand-usage'),
      expandButton: id('expand-button'),
      expandHint: id('expand-hint'),
      expandBadge: id('expand-badge'),
      catalogList: id('catalog-list'),

      achievementList: id('achievement-list'),
      achievementCount: id('achievement-count'),

      gemCount: id('gem-count'),
      gemAd: id('gem-ad'),
      shopPermanent: id('shop-permanent'),
      shopConsumable: id('shop-consumable'),
      themeList: id('theme-list'),
      shopBadge: id('shop-badge'),

      toasts: id('toasts'),
      sheet: id('sheet'),
      sheetBackdrop: id('sheet-backdrop'),
      sheetTitle: id('sheet-title'),
      sheetBody: id('sheet-body'),
      sheetClose: id('sheet-close'),

      offlineModal: id('offline-modal'),
      offlineText: id('offline-text'),
      offlineClose: id('offline-close'),
      offlineDouble: id('offline-double'),

      settingsButton: id('settings-button'),
      settingsModal: id('settings-modal'),
      settingsClose: id('settings-close'),
      settingSound: id('setting-sound'),
      settingHaptics: id('setting-haptics'),
      settingStats: id('setting-stats'),
      resetButton: id('reset-button'),
      resetModal: id('reset-modal'),
      resetConfirm: id('reset-confirm'),
      resetCancel: id('reset-cancel'),
    };

    scene.init(id('scene'));
    scene.canvas.addEventListener('click', (event) => this.onSceneTap(event));

    this.el.checkoutButton.addEventListener('click', (event) => {
      const result = game.click();
      scene.flash();
      this.spawnFloater(formatMoney(result.amount), event, result.fromQueue);
      if (result.fromQueue) feedback.playCrit();
      else feedback.playTap();
    });

    this.el.tabs.forEach((tab) => {
      tab.addEventListener('click', () => this.switchTab(tab.dataset.tab));
    });

    this.el.sheetClose.addEventListener('click', () => this.closeSheet());
    this.el.sheetBackdrop.addEventListener('click', () => this.closeSheet());

    this.el.expandButton.addEventListener('click', () => {
      if (!game.expand()) return;
      feedback.playAchievement();
      this.toast('🏗️', `ขยายร้านเป็น ${game.gridCols()} × ${game.gridRows()} ช่องแล้ว`);
      save.write();
    });

    this.el.offlineClose.addEventListener('click', () => {
      this.el.offlineModal.classList.remove('show');
    });

    this.initBoosts();
    this.initShop();
    this.initSettings();
  },

  /* ================= การแตะบนฉาก ================= */

  /**
   * ผู้เล่นแตะฉาก แปลงพิกัดเป็นช่องกริดแล้วเปิดแผงคำสั่ง
   * แตะช่องว่างได้เมนูวางของ แตะช่องที่มีของได้เมนูอัปเกรดกับขาย
   */
  onSceneTap(event) {
    const { col, row } = scene.pickTile(event.clientX, event.clientY);

    if (col < 0 || row < 0 || col >= game.gridCols() || row >= game.gridRows()) {
      this.closeSheet();
      return;
    }

    scene.selected = { col, row };
    this.sheetTile = { col, row };
    feedback.vibrate('light');
    this.openSheet();
  },

  openSheet() {
    this.renderSheet();
    this.el.sheet.hidden = false;
    this.el.sheetBackdrop.hidden = false;
    requestAnimationFrame(() => this.el.sheet.classList.add('show'));
  },

  closeSheet() {
    this.el.sheet.classList.remove('show');
    this.el.sheetBackdrop.hidden = true;
    this.sheetTile = null;
    scene.selected = null;
    setTimeout(() => { if (!this.sheetTile) this.el.sheet.hidden = true; }, 220);
  },

  /** วาดเนื้อหาในแผงคำสั่งใหม่ตามช่องที่เลือกอยู่ */
  renderSheet() {
    if (!this.sheetTile) return;
    const { col, row } = this.sheetTile;
    const fixture = game.fixtureAt(col, row);

    this.el.sheetBody.innerHTML = '';
    this.el.sheetTitle.textContent = fixture
      ? game.fixtureType(fixture.type).name
      : `ช่องว่าง (${col + 1}, ${row + 1})`;

    if (fixture) this.renderFixtureActions(fixture);
    else this.renderBuildMenu(col, row);
  },

  /** เมนูวางของใหม่ลงช่องว่าง */
  renderBuildMenu(col, row) {
    for (const type of FIXTURES) {
      const cost = game.placeCost(type.id);
      const card = document.createElement('button');
      card.className = 'card' + (game.state.money >= cost ? '' : ' locked');
      card.dataset.type = type.id;
      card.innerHTML = `
        <div class="card-icon">${type.icon}</div>
        <div class="card-body">
          <div class="card-title">${type.name}</div>
          <div class="card-desc">${type.desc}</div>
          <div class="card-yield">${type.role === 'checkout'
            ? `คิดเงินได้ +${formatMoney(type.baseRate)} / วินาที`
            : `ยอดขาย +${formatMoney(type.baseRate)} / วินาที`}</div>
        </div>
        <div class="card-cost">${formatMoney(cost)}</div>`;
      card.addEventListener('click', () => {
        if (!game.place(type.id, col, row)) {
          this.toast('💸', 'เงินไม่พอ');
          return;
        }
        feedback.playBuy();
        this.toast(type.icon, `วาง${type.name}แล้ว`);
        save.write();
        this.renderSheet();
      });
      this.el.sheetBody.appendChild(card);
    }
  },

  /** เมนูอัปเกรดและขายของที่วางอยู่แล้ว */
  renderFixtureActions(fixture) {
    const type = game.fixtureType(fixture.type);
    const rate = game.fixtureRate(fixture);
    const upgradeCost = game.upgradeCost(fixture);

    const info = document.createElement('div');
    info.className = 'sheet-info';
    info.innerHTML = `
      <div class="sheet-info-icon">${type.icon}</div>
      <div>
        <div class="sheet-level">ระดับ ${fixture.level} / ${MAX_LEVEL}</div>
        <div class="sheet-rate">${type.role === 'checkout' ? 'คิดเงินได้' : 'ยอดขาย'}
          ${formatMoney(rate)} / วินาที</div>
      </div>`;
    this.el.sheetBody.appendChild(info);

    const up = document.createElement('button');
    if (upgradeCost === null) {
      up.className = 'sheet-action locked';
      up.innerHTML = `<span>⬆️ อัปเกรดสุดแล้ว</span><span>ระดับ ${MAX_LEVEL}</span>`;
    } else {
      const nextRate = type.baseRate * Math.pow(LEVEL_RATE_GROWTH, fixture.level);
      up.className = 'sheet-action' + (game.state.money >= upgradeCost ? '' : ' locked');
      up.innerHTML = `
        <span>⬆️ อัปเกรดเป็นระดับ ${fixture.level + 1}
          <small>${formatMoney(rate)} → ${formatMoney(nextRate)} / วินาที</small></span>
        <span>${formatMoney(upgradeCost)}</span>`;
      up.addEventListener('click', () => {
        if (!game.upgrade(fixture.id)) {
          this.toast('💸', 'เงินไม่พอ');
          return;
        }
        feedback.playBuy();
        this.toast('⬆️', `อัปเกรดเป็นระดับ ${fixture.level}`);
        save.write();
        this.renderSheet();
      });
    }
    this.el.sheetBody.appendChild(up);

    const sell = document.createElement('button');
    sell.className = 'sheet-action danger';
    sell.innerHTML = `
      <span>🗑️ ขายคืน <small>ได้คืน ${Math.round(SELL_REFUND * 100)}% ของที่ลงทุนไป</small></span>
      <span>${formatMoney(game.sellValue(fixture))}</span>`;
    sell.addEventListener('click', () => {
      const refund = game.sell(fixture.id);
      feedback.playTap();
      this.toast('🗑️', `ขายคืนได้ ${formatMoney(refund)}`);
      save.write();
      this.renderSheet();
    });
    this.el.sheetBody.appendChild(sell);
  },

  /* ================= ปุ่มโฆษณา ================= */

  initBoosts() {
    this.el.boostIncome.addEventListener('click', async () => {
      if (game.isAdBoostFull()) return;
      if (!(await this.playAd(this.el.boostIncome))) return;
      const added = game.startAdBoost();
      feedback.playGoldenCollect();
      this.toast('⚡', `ยอดขาย ×${AD_BOOST_MULTIPLIER} เพิ่มอีก ${formatDuration(added)}`);
      save.write();
    });

    this.el.boostAuto.addEventListener('click', async () => {
      if (game.isAutoClickFull() || game.autoClickAdCooldownLeft() > 0) return;
      if (!(await this.playAd(this.el.boostAuto))) return;
      const added = game.startAutoClick();
      game.state.lastAutoClickAdAt = Date.now();
      feedback.playGoldenCollect();
      this.toast('🤖', `แคชเชียร์ AI ช่วยกดอีก ${formatDuration(added)}`);
      save.write();
    });

    this.el.offlineDouble.addEventListener('click', async () => {
      if (!(await this.playAd(this.el.offlineDouble))) return;
      game.earn(this.pendingOfflineAmount);
      feedback.playGoldenCollect();
      this.toast('💰', `รับเพิ่มอีก ${formatMoney(this.pendingOfflineAmount)}`);
      this.el.offlineDouble.hidden = true;
      save.write();
    });
  },

  /**
   * แสดงโฆษณาและล็อกปุ่มระหว่างรอ
   * ใช้คลาสแทนการเขียนทับ innerHTML เพราะการสร้าง DOM ใหม่
   * ทำให้ตัวอ้างอิงที่เก็บไว้ใน this.el ชี้ไปโหนดที่หลุดจากหน้าจอ
   */
  async playAd(button) {
    if (!ads.isAvailable()) return false;

    button.disabled = true;
    button.classList.add('is-loading');
    const rewarded = await ads.watch();
    button.classList.remove('is-loading');
    button.disabled = false;

    if (!rewarded) this.toast('📺', 'ต้องดูโฆษณาจนจบถึงจะได้รางวัล');
    return rewarded;
  },

  /* ================= ร้านค้าและธีม ================= */

  initShop() {
    this.applyTheme();
    this.el.gemAd.addEventListener('click', async () => {
      if (game.gemAdCooldownLeft() > 0) return;
      if (!(await this.playAd(this.el.gemAd))) return;
      if (game.claimGemFromAd()) {
        feedback.playBuy();
        save.write();
      }
    });
  },

  /** ใส่คลาสธีมที่ตัว html เพื่อสลับชุดสีทั้งเกม */
  applyTheme() {
    const root = document.documentElement;
    for (const theme of THEMES) root.classList.remove(`theme-${theme.id}`);
    root.classList.add(`theme-${game.state.theme}`);
  },

  /* ================= ตั้งค่า ================= */

  initSettings() {
    this.el.settingSound.checked = feedback.soundOn;
    this.el.settingHaptics.checked = feedback.hapticsOn;

    this.el.settingsButton.addEventListener('click', () => {
      this.renderStats();
      this.el.settingsModal.classList.add('show');
    });
    this.el.settingsClose.addEventListener('click', () => {
      this.el.settingsModal.classList.remove('show');
    });
    this.el.settingSound.addEventListener('change', (e) => feedback.setSound(e.target.checked));
    this.el.settingHaptics.addEventListener('change', (e) => feedback.setHaptics(e.target.checked));

    this.el.resetButton.addEventListener('click', () => {
      this.el.settingsModal.classList.remove('show');
      this.el.resetModal.classList.add('show');
    });
    this.el.resetCancel.addEventListener('click', () => {
      this.el.resetModal.classList.remove('show');
    });
    this.el.resetConfirm.addEventListener('click', () => {
      save.clear();
      game.state = createState();
      game.buff = { multiplier: 1, endsAt: 0 };
      game.pendingAchievements = [];
      game.pendingGems = 0;
      this.cache = { quest: '', questsDone: '', achievements: '', catalog: '' };
      this.closeSheet();
      this.applyTheme();
      scene.laidOutFor = '';
      this.el.resetModal.classList.remove('show');
      this.switchTab('quests');
      this.render();
      this.toast('🆕', 'เริ่มเกมใหม่แล้ว');
    });
  },

  renderStats() {
    const s = game.state;
    const days = Math.floor((Date.now() - s.startedAt) / 86400000);
    const hours = Math.floor(((Date.now() - s.startedAt) % 86400000) / 3600000);
    const rows = [
      ['เงินสะสมตลอดชีพ', formatMoney(s.lifetimeEarned)],
      ['กดช่วยคิดเงิน', `${formatNumber(s.totalClicks)} ครั้ง`],
      ['ของในร้าน', `${s.fixtures.length} จาก ${game.totalSlots()} ช่อง`],
      ['ขนาดร้าน', `${game.gridCols()} × ${game.gridRows()}`],
      ['เล่นมานาน', days > 0 ? `${days} วัน ${hours} ชม.` : `${hours} ชม.`],
    ];
    this.el.settingStats.innerHTML = rows
      .map(([k, v]) => `<div class="stat-row"><span>${k}</span><span>${v}</span></div>`)
      .join('');
  },

  /* ================= เอฟเฟกต์ ================= */

  switchTab(name) {
    this.el.tabs.forEach((t) => t.classList.toggle('active', t.dataset.tab === name));
    this.el.panels.forEach((p) => p.classList.toggle('active', p.id === `panel-${name}`));
  },

  /** ตัวเลขเงินลอยขึ้นตอนกดช่วยคิดเงิน */
  spawnFloater(text, event, big) {
    const floater = document.createElement('div');
    floater.className = big ? 'floater crit' : 'floater';
    floater.textContent = '+' + text;

    const rect = this.el.checkoutButton.getBoundingClientRect();
    floater.style.left = `${event.clientX || rect.left + rect.width / 2}px`;
    floater.style.top = `${(event.clientY || rect.top) - 12}px`;

    this.el.toasts.appendChild(floater);
    setTimeout(() => floater.remove(), 900);
  },

  /** เอฟเฟกต์ตอนแคชเชียร์ AI กดแทน */
  showAutoClickEffect() {
    this.el.checkoutButton.classList.add('auto-pulse');
    setTimeout(() => this.el.checkoutButton.classList.remove('auto-pulse'), 110);
  },

  toast(icon, text) {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.innerHTML = `<span class="toast-icon">${icon}</span><span>${text}</span>`;
    this.el.toasts.appendChild(toast);
    setTimeout(() => toast.remove(), 3200);
  },

  showOfflineEarnings(seconds, earned) {
    this.pendingOfflineAmount = earned;
    this.el.offlineText.innerHTML =
      `ร้านคุณขายต่อไประหว่างที่คุณไม่อยู่ <strong>${formatDuration(seconds)}</strong><br>` +
      `ได้เงินมา <strong>${formatMoney(earned)}</strong>`;
    this.el.offlineDouble.hidden = !ads.isAvailable();
    this.el.offlineModal.classList.add('show');
  },

  /* ================= วาดหน้าจอ ================= */

  render() {
    this.renderTopBar();
    this.renderCheckout();
    this.renderBoosts();
    this.renderQuests();
    this.renderExpand();
    this.renderAchievements();
    this.renderShop();
    this.flushToasts();

    if (this.sheetTile) this.refreshSheetPrices();
  },

  renderTopBar() {
    const supply = game.supplyRate();
    const checkout = game.checkoutRate();

    this.el.money.textContent = formatMoney(game.state.money);
    this.el.rateIncome.textContent = formatMoney(game.income()) + ' / วินาที';
    this.el.gemBadgeCount.textContent = formatNumber(game.state.gems);

    // บอกให้ชัดว่าตอนนี้อะไรเป็นคอขวด ผู้เล่นจะได้รู้ว่าควรลงทุนอะไรต่อ
    if (game.state.fixtures.length === 0) {
      this.el.rateDetail.textContent = 'แตะพื้นร้านเพื่อวางของ';
      this.el.rateDetail.className = 'rate';
    } else if (checkout <= 0) {
      this.el.rateDetail.textContent = 'ยังไม่มีเคาน์เตอร์คิดเงิน';
      this.el.rateDetail.className = 'rate warn';
    } else if (supply > checkout * 1.05) {
      this.el.rateDetail.textContent = 'คิดเงินไม่ทัน ลูกค้าล้นคิว';
      this.el.rateDetail.className = 'rate warn';
    } else {
      this.el.rateDetail.textContent = 'คิดเงินทันทุกคน';
      this.el.rateDetail.className = 'rate ok';
    }

    const bonus = Math.round((game.permanentMultiplier() - 1) * 100);
    this.el.bonusBar.textContent = bonus > 0 ? `⭐ โบนัสถาวร +${bonus}%` : '';

    const buffLeft = game.buffSecondsLeft();
    this.el.buffBar.textContent = buffLeft > 0
      ? `⚡ รายได้ ×${formatNumber(game.buffMultiplier())} · เหลือ ${formatCountdown(buffLeft)}` : '';
    this.el.buffBar.classList.toggle('show', buffLeft > 0);

    const adLeft = game.adBoostSecondsLeft();
    this.el.adBoostBar.textContent = adLeft > 0
      ? `🎬 โบนัสโฆษณา ×${game.adBoostMultiplier()} · เหลือ ${formatCountdown(adLeft)}` : '';
    this.el.adBoostBar.classList.toggle('show', adLeft > 0);

    const autoLeft = game.autoClickSecondsLeft();
    this.el.autoClickBar.textContent = autoLeft > 0
      ? `🤖 แคชเชียร์ AI กดให้ · เหลือ ${formatCountdown(autoLeft)}` : '';
    this.el.autoClickBar.classList.toggle('show', autoLeft > 0);
  },

  /** แถบคิวและปุ่มช่วยคิดเงิน */
  renderCheckout() {
    const fullness = game.queueFullness();
    this.el.queueFill.style.width = `${fullness * 100}%`;
    this.el.queueFill.classList.toggle('hot', fullness > 0.6);

    this.el.queueLabel.textContent = game.state.queue <= 0
      ? 'ยังไม่มีลูกค้ารอคิว'
      : `คิวรอคิดเงิน ${formatMoney(game.state.queue)}` + (fullness >= 1 ? ' · คิวเต็ม!' : '');

    this.el.checkoutValue.textContent = '+' + formatMoney(game.clickValue());
    this.el.checkoutButton.classList.toggle('hot', fullness > 0.6);
  },

  renderBoosts() {
    if (!ads.isAvailable()) {
      this.el.boosts.hidden = true;
      return;
    }
    this.el.boosts.hidden = false;

    const full = game.isAdBoostFull();
    this.el.boostIncome.disabled = full;
    this.el.boostIncomeSub.textContent = full
      ? `เต็มเพดาน ${AD_BOOST_MAX_MINUTES / 60} ชม.`
      : `ดูโฆษณา · +${AD_BOOST_MINUTES / 60} ชม.`;

    const autoFull = game.isAutoClickFull();
    const cooldown = game.autoClickAdCooldownLeft();
    this.el.boostAuto.disabled = autoFull || cooldown > 0;
    this.el.boostAutoSub.textContent = autoFull
      ? `เต็มเพดาน ${AUTO_CLICK_MAX_MINUTES / 60} ชม.`
      : cooldown > 0 ? `รออีก ${formatCountdown(cooldown)}`
      : `ดูโฆษณา · กดให้ ${AUTO_CLICK_MINUTES} นาที`;
  },

  renderQuests() {
    const progress = game.questProgress();

    if (!progress) {
      if (this.cache.quest !== 'done') {
        this.cache.quest = 'done';
        this.el.questCurrent.innerHTML =
          '<p class="empty">ทำเควสครบทุกข้อแล้ว เก่งมาก! 🎉</p>';
      }
      this.setBadge(this.el.questBadge, 0);
      this.renderDoneQuests();
      return;
    }

    if (this.cache.quest !== progress.quest.id) {
      this.cache.quest = progress.quest.id;
      this.el.questCurrent.innerHTML = `
        <div class="quest-card">
          <div class="quest-label">เควสปัจจุบัน</div>
          <div class="quest-name">${progress.quest.name}</div>
          <div class="quest-bar"><div class="quest-fill"></div></div>
          <div class="quest-meta">
            <span class="quest-progress"></span>
            <span class="quest-reward">รางวัล ${formatMoney(progress.quest.reward)}</span>
          </div>
          <button class="quest-claim">รับรางวัล</button>
        </div>`;
      this.el.questCurrent.querySelector('.quest-claim').addEventListener('click', () => {
        const reward = game.claimQuest();
        if (reward > 0) {
          feedback.playQuest();
          this.toast('✅', `รับรางวัล ${formatMoney(reward)}`);
          save.write();
        }
      });
      this.renderDoneQuests();
    }

    this.el.questCurrent.querySelector('.quest-fill').style.width = `${progress.ratio * 100}%`;
    this.el.questCurrent.querySelector('.quest-progress').textContent =
      `${formatNumber(progress.current)} / ${formatNumber(progress.target)}`;

    const claim = this.el.questCurrent.querySelector('.quest-claim');
    claim.disabled = !progress.complete;
    claim.textContent = progress.complete ? 'รับรางวัล' : 'ยังทำไม่เสร็จ';
    this.setBadge(this.el.questBadge, progress.complete ? 1 : 0);
  },

  renderDoneQuests() {
    const done = QUESTS.slice(0, game.state.questIndex);
    const key = String(done.length);
    if (key === this.cache.questsDone) return;
    this.cache.questsDone = key;

    this.el.questDone.innerHTML = done.length === 0
      ? '<p class="empty">ยังไม่มี</p>'
      : done.map((q) =>
          `<div class="quest-done-row"><span>✅ ${q.name}</span><span>${formatMoney(q.reward)}</span></div>`
        ).join('');
  },

  renderExpand() {
    const used = game.state.fixtures.length;
    const total = game.totalSlots();

    this.el.expandSize.textContent = `${game.gridCols()} × ${game.gridRows()} ช่อง`;
    this.el.expandUsage.textContent = `ใช้ไป ${used} จาก ${total} ช่อง`;

    const cost = game.expandCost();
    if (cost === null) {
      this.el.expandButton.disabled = true;
      this.el.expandButton.textContent = 'ขยายสุดแล้ว';
      this.el.expandHint.textContent = 'ร้านของคุณใหญ่ที่สุดแล้ว';
      this.setBadge(this.el.expandBadge, 0);
    } else {
      const next = STORE_SIZES[game.state.sizeLevel + 1];
      const affordable = game.state.money >= cost;
      this.el.expandButton.disabled = !affordable;
      this.el.expandButton.textContent =
        `ขยายเป็น ${next.cols} × ${next.rows} · ${formatMoney(cost)}`;
      this.el.expandHint.textContent = affordable
        ? `จะได้เพิ่มอีก ${next.cols * next.rows - total} ช่อง`
        : `ต้องมีเงิน ${formatMoney(cost)} ก่อน`;
      this.setBadge(this.el.expandBadge, affordable ? 1 : 0);
    }

    this.renderCatalog();
  },

  /** รายการของที่วางได้พร้อมราคาปัจจุบัน ใช้ดูอย่างเดียว วางจริงต้องแตะบนฉาก */
  renderCatalog() {
    const key = FIXTURES.map((t) => game.placeCost(t.id)).join(',');
    if (key === this.cache.catalog) return;
    this.cache.catalog = key;

    this.el.catalogList.innerHTML = FIXTURES.map((type) => {
      const count = countType(game.state, type.id);
      return `
        <div class="card">
          <div class="card-icon">${type.icon}</div>
          <div class="card-body">
            <div class="card-title">${type.name} ${count > 0 ? `<span class="owned">×${count}</span>` : ''}</div>
            <div class="card-desc">${type.desc}</div>
            <div class="card-yield">${type.role === 'checkout'
              ? `คิดเงิน +${formatMoney(type.baseRate)} / วินาที`
              : `ยอดขาย +${formatMoney(type.baseRate)} / วินาที`}</div>
          </div>
          <div class="card-cost">${formatMoney(game.placeCost(type.id))}</div>
        </div>`;
    }).join('');
  },

  renderAchievements() {
    const key = String(game.state.achievements.length);
    this.el.achievementCount.textContent =
      `${game.state.achievements.length}/${ACHIEVEMENTS.length}`;
    if (key === this.cache.achievements) return;
    this.cache.achievements = key;

    this.el.achievementList.innerHTML = ACHIEVEMENTS.map((a) => {
      const got = game.isAchievementUnlocked(a);
      return `
        <div class="achievement${got ? ' unlocked' : ''}">
          <div class="achievement-icon">${got ? a.icon : '🔒'}</div>
          <div class="achievement-name">${a.name}</div>
          <div class="achievement-desc">${a.desc}</div>
        </div>`;
    }).join('');
  },

  renderShop() {
    this.el.gemCount.textContent = formatNumber(game.state.gems);

    const cooldown = game.gemAdCooldownLeft();
    this.el.gemAd.hidden = !ads.isAvailable();
    this.el.gemAd.disabled = cooldown > 0;
    this.el.gemAd.textContent = cooldown > 0
      ? `รออีก ${formatCountdown(cooldown)}`
      : `🎬 ดูโฆษณา รับ 💎${GEMS_PER_AD}`;

    this.renderShopSection(this.el.shopPermanent, SHOP_ITEMS.filter((i) => i.kind === 'permanent'));
    this.renderShopSection(this.el.shopConsumable, SHOP_ITEMS.filter((i) => i.kind === 'consumable'));
    this.renderThemes();

    const affordable = SHOP_ITEMS.filter((i) => game.canBuyShopItem(i)).length
      + THEMES.filter((t) => !game.hasTheme(t.id) && game.state.gems >= t.gems).length;
    this.setBadge(this.el.shopBadge, affordable);
  },

  renderShopSection(container, items) {
    if (container.children.length !== items.length) {
      container.innerHTML = '';
      for (const item of items) {
        const row = document.createElement('button');
        row.className = 'card';
        row.dataset.id = item.id;
        row.innerHTML = `
          <div class="card-icon">${item.icon}</div>
          <div class="card-body">
            <div class="card-title">${item.name}</div>
            <div class="card-desc">${item.desc}</div>
          </div>
          <div class="card-cost gem"></div>`;
        row.addEventListener('click', () => {
          const message = game.buyShopItem(item.id);
          if (!message) return;
          feedback.playGoldenCollect();
          this.toast(item.icon, message);
          save.write();
        });
        container.appendChild(row);
      }
    }

    for (const row of container.children) {
      const item = SHOP_ITEMS.find((i) => i.id === row.dataset.id);
      const owned = item.kind === 'permanent' && game.hasShopItem(item.id);
      row.classList.toggle('locked', !game.canBuyShopItem(item));
      row.classList.toggle('owned', owned);
      row.querySelector('.card-cost').textContent =
        owned ? 'ซื้อแล้ว' : `💎${formatNumber(item.gems)}`;
    }
  },

  renderThemes() {
    if (this.el.themeList.children.length !== THEMES.length) {
      this.el.themeList.innerHTML = '';
      for (const theme of THEMES) {
        const cell = document.createElement('button');
        cell.className = 'theme-cell';
        cell.dataset.id = theme.id;
        cell.innerHTML = `
          <div class="theme-icon">${theme.icon}</div>
          <div class="theme-name">${theme.name}</div>
          <div class="theme-price"></div>`;
        cell.addEventListener('click', () => {
          if (game.hasTheme(theme.id)) game.setTheme(theme.id);
          else if (!game.buyTheme(theme.id)) return;
          this.applyTheme();
          feedback.playBuy();
          save.write();
        });
        this.el.themeList.appendChild(cell);
      }
    }

    for (const cell of this.el.themeList.children) {
      const theme = THEMES.find((t) => t.id === cell.dataset.id);
      const owned = game.hasTheme(theme.id);
      const active = game.state.theme === theme.id;
      cell.classList.toggle('owned', owned);
      cell.classList.toggle('active', active);
      cell.classList.toggle('locked', !owned && game.state.gems < theme.gems);
      cell.querySelector('.theme-price').textContent =
        active ? 'ใช้อยู่' : owned ? 'แตะเพื่อใช้' : `💎${theme.gems}`;
    }
  },

  /** ราคาที่โชว์ในแผงคำสั่งต้องจางลงเมื่อเงินไม่พอ */
  refreshSheetPrices() {
    for (const card of this.el.sheetBody.querySelectorAll('.card[data-type]')) {
      const cost = game.placeCost(card.dataset.type);
      card.classList.toggle('locked', game.state.money < cost);
    }
  },

  flushToasts() {
    while (game.pendingAchievements.length > 0) {
      const a = game.pendingAchievements.shift();
      this.toast(a.icon, `ปลดล็อก: ${a.name}`);
      feedback.playAchievement();
    }
    if (game.pendingGems > 0) {
      const amount = game.pendingGems;
      game.pendingGems = 0;
      this.toast('💎', `ได้เพชร ${amount} เม็ด`);
    }
  },

  setBadge(element, count) {
    element.textContent = count > 0 ? count : '';
    element.classList.toggle('show', count > 0);
  },
};
