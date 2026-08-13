/**
 * เซฟและโหลดเกม พร้อมคำนวณเงินช่วงที่ผู้เล่นปิดเกมไป
 *
 * เวอร์ชัน 10 เปลี่ยนโครงสร้างข้อมูลใหม่ทั้งหมด (จากนับจำนวนเป็นของที่มีพิกัด)
 * เซฟเก่าตั้งแต่เวอร์ชัน 1-9 จึงแปลงมาไม่ได้และจะถูกทิ้ง
 */

const SAVE_KEY = 'store24_save';
const SAVE_VERSION = 10;

/** เวอร์ชันแรกที่ใช้โครงสร้างกริด เซฟที่เก่ากว่านี้อ่านไม่ได้ */
const FIRST_GRID_VERSION = 10;

const save = {
  /** เขียนสถานะปัจจุบันลงเครื่อง */
  write() {
    game.state.lastSeen = Date.now();
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        version: SAVE_VERSION,
        state: game.state,
      }));
      return true;
    } catch (err) {
      console.error('เซฟไม่สำเร็จ', err);
      return false;
    }
  },

  /**
   * โหลดเซฟถ้ามี
   * @returns {{loaded:boolean, offlineSeconds:number, offlineEarned:number, wiped:boolean}}
   *   wiped เป็น true เมื่อเจอเซฟเก่าจากเกมก่อนระบบกริดแล้วต้องทิ้ง
   */
  read() {
    const empty = { loaded: false, offlineSeconds: 0, offlineEarned: 0, wiped: false };

    let payload;
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return empty;
      payload = JSON.parse(raw);
    } catch (err) {
      console.error('เซฟเสียหาย เริ่มเกมใหม่', err);
      localStorage.removeItem(SAVE_KEY);
      return empty;
    }

    if (!payload || !payload.state) return empty;

    // เซฟจากเกมเวอร์ชันก่อนหน้าใช้โครงสร้างคนละแบบ แปลงมาไม่ได้จริงๆ
    if ((payload.version || 1) < FIRST_GRID_VERSION) {
      console.info('พบเซฟจากเกมเวอร์ชันเก่า โครงสร้างเปลี่ยนแล้วจึงเริ่มใหม่');
      localStorage.removeItem(SAVE_KEY);
      return { ...empty, wiped: true };
    }

    // ทับลงบนสถานะเริ่มต้นใหม่เสมอ ค่าที่เซฟไม่มีจะได้ค่าตั้งต้นที่ถูกต้อง
    game.state = Object.assign(createState(), payload.state);
    this.repair();

    const offline = this.applyOfflineEarnings();
    return { loaded: true, wiped: false, ...offline };
  },

  /** ซ่อมค่าที่หายหรือผิดรูป กันเซฟที่ถูกแก้มือแล้วทำเกมพัง */
  repair() {
    const s = game.state;

    s.fixtures = Array.isArray(s.fixtures) ? s.fixtures : [];
    s.shopItems = Array.isArray(s.shopItems) ? s.shopItems : [];
    s.achievements = Array.isArray(s.achievements) ? s.achievements : [];
    s.themes = Array.isArray(s.themes) && s.themes.length ? s.themes : ['night'];
    s.theme = s.theme || 'night';
    s.sizeLevel = Math.min(Math.max(s.sizeLevel || 0, 0), STORE_SIZES.length - 1);

    // ทิ้งของที่ชนิดไม่รู้จักหรือหลุดออกนอกขอบร้าน
    const cols = game.gridCols();
    const rows = game.gridRows();
    s.fixtures = s.fixtures.filter((f) =>
      f && game.fixtureType(f.type) &&
      Number.isInteger(f.col) && Number.isInteger(f.row) &&
      f.col >= 0 && f.row >= 0 && f.col < cols && f.row < rows
    );

    // ของสองชิ้นห้ามซ้อนช่องเดียวกัน เก็บชิ้นแรกไว้
    const taken = new Set();
    s.fixtures = s.fixtures.filter((f) => {
      const key = f.col + ',' + f.row;
      if (taken.has(key)) return false;
      taken.add(key);
      return true;
    });

    s.nextFixtureId = Math.max(1, s.nextFixtureId || 1);
    for (const f of s.fixtures) {
      f.level = Math.min(Math.max(f.level || 1, 1), MAX_LEVEL);
      f.invested = Math.max(0, f.invested || 0);
      if (!f.id) f.id = s.nextFixtureId++;
      s.nextFixtureId = Math.max(s.nextFixtureId, f.id + 1);
    }

    s.queue = Math.max(0, s.queue || 0);
    s.money = Math.max(0, s.money || 0);
    s.gems = Math.max(0, s.gems || 0);
    s.totalClicks = Math.max(0, s.totalClicks || 0);
    s.lifetimeEarned = Math.max(0, s.lifetimeEarned || 0);
    s.questIndex = Math.min(Math.max(s.questIndex || 0, 0), QUESTS.length);

    // ปลดล็อกความสำเร็จย้อนหลังโดยไม่เด้งแจ้งเตือนรัวตอนเปิดเกม
    game.checkAchievements();
    game.pendingAchievements = [];
    game.pendingGems = 0;
  },

  /**
   * คำนวณเงินช่วงที่ปิดเกม
   *
   * ไม่จำลองการเล่นย้อนหลังจริง เพราะทำไม่ไหวและไม่จำเป็น
   * ใช้รายได้ต่อวินาทีคูณเวลาที่หายไป แล้วหักลดด้วย OFFLINE_RATE
   * เพราะตอนไม่มีคนเล่นก็ไม่มีใครกดช่วยคิดเงินตอนคิวแน่น
   */
  applyOfflineEarnings() {
    const lastSeen = game.state.lastSeen || Date.now();
    const elapsed = Math.max(0, (Date.now() - lastSeen) / 1000);

    // ต่ำกว่าหนึ่งนาทีถือว่าแค่รีเฟรชหน้า ไม่ต้องเด้งหน้าต่างบอก
    if (elapsed < 60) return { offlineSeconds: 0, offlineEarned: 0 };

    const capped = Math.min(elapsed, OFFLINE_CAP_HOURS * 3600);
    const earned = game.income() * capped * OFFLINE_RATE;

    if (earned <= 0) return { offlineSeconds: 0, offlineEarned: 0 };

    game.earn(earned);
    return { offlineSeconds: capped, offlineEarned: earned };
  },

  /** ลบเซฟทิ้ง ใช้กับปุ่มเริ่มเกมใหม่ */
  clear() {
    localStorage.removeItem(SAVE_KEY);
  },
};
