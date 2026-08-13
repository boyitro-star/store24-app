/**
 * เนื้อหาและค่าบาลานซ์ทั้งหมดของเกมอยู่ในไฟล์นี้ไฟล์เดียว
 * แก้ตัวเลขที่นี่คือการปรับความยากง่ายของเกม โดยไม่ต้องแตะโค้ดระบบเลย
 *
 * แนวคิดเศรษฐกิจ (ต่างจากเกม idle เดิมโดยสิ้นเชิง)
 * ---------------------------------------------------
 * รายได้ไม่ได้มาจากการคูณตัวเลขไปเรื่อยๆ แต่ถูกจำกัดด้วยของจริงสองอย่าง
 *   1. กำลังผลิต   = ของที่วางในร้านสร้างยอดขายได้กี่บาทต่อวินาที
 *   2. กำลังคิดเงิน = เคาน์เตอร์คิดเงินได้ทันกี่บาทต่อวินาที
 * รายได้จริงคือค่าที่น้อยกว่าของสองอย่างนี้
 *
 * ถ้าของเยอะแต่เคาน์เตอร์น้อย ส่วนที่ล้นจะกองเป็นคิว ผู้เล่นต้องกดช่วยคิดเงินเอง
 * หรือลงทุนเพิ่มเคาน์เตอร์ นี่คือเหตุผลที่เกมนี้เป็นทั้งเกมบริหารและคลิกเกอร์
 */

/* ====================== พื้นที่ร้าน ====================== */

/**
 * ขนาดร้านแต่ละขั้น ยิ่งขยายยิ่งวางของได้มาก
 * พื้นที่คือเพดานรายได้ของเกมนี้ จึงเป็นการอัปเกรดที่แพงที่สุดเสมอ
 */
const STORE_SIZES = [
  { cols: 5, rows: 4, cost: 0 },
  { cols: 6, rows: 5, cost: 25000 },
  { cols: 7, rows: 6, cost: 400000 },
  { cols: 8, rows: 7, cost: 6000000 },
];

/* ====================== ของที่วางในร้าน ====================== */

/**
 * ชนิดของที่วางได้ ทุกชิ้นกินพื้นที่ 1 ช่อง อัปเกรดได้ถึงระดับ MAX_LEVEL
 *
 * role มีสองแบบ
 *   'supply'   สร้างยอดขาย คิดเป็นบาทต่อวินาที
 *   'checkout' คิดเงินได้กี่บาทต่อวินาที เป็นตัวจำกัดรายได้จริง
 *
 * baseCost คือราคาชิ้นแรก ชิ้นถัดไปแพงขึ้นตาม FIXTURE_COST_GROWTH
 * baseRate คือค่าที่ระดับ 1 ระดับถัดไปคูณด้วย LEVEL_RATE_GROWTH
 */
const FIXTURES = [
  {
    id: 'shelf',
    name: 'ชั้นวางสินค้า',
    desc: 'ของกินของใช้ทั่วไป ลงทุนถูกแต่กำไรไม่เยอะ',
    icon: '🧺',
    sprite: 'shelf',
    role: 'supply',
    baseCost: 50,
    baseRate: 0.8,
  },
  {
    id: 'fridge',
    name: 'ตู้แช่เครื่องดื่ม',
    desc: 'น้ำเย็นขายดีตลอดวัน กำไรดีกว่าชั้นวางธรรมดา',
    icon: '🥤',
    sprite: 'fridge',
    role: 'supply',
    baseCost: 220,
    baseRate: 2.6,
  },
  {
    id: 'warmer',
    name: 'เตาอุ่นอาหาร',
    desc: 'ซาลาเปา ไส้กรอก ขายทั้งคืน',
    icon: '🥟',
    sprite: 'warmer',
    role: 'supply',
    baseCost: 1400,
    baseRate: 9,
  },
  {
    id: 'coffee',
    name: 'มุมกาแฟสด',
    desc: 'กำไรต่อแก้วสูงที่สุดในร้าน',
    icon: '☕',
    sprite: 'warmer',
    role: 'supply',
    baseCost: 9000,
    baseRate: 32,
  },
  {
    id: 'counter',
    name: 'เคาน์เตอร์คิดเงิน',
    desc: 'คิดเงินได้เร็วขึ้น ถ้ามีไม่พอลูกค้าจะล้นคิว',
    icon: '🧑‍💼',
    sprite: 'counter',
    role: 'checkout',
    baseCost: 120,
    baseRate: 4,
  },
];

/** ระดับสูงสุดของของแต่ละชิ้น */
const MAX_LEVEL = 5;

/** ซื้อของชนิดเดิมชิ้นถัดไปแพงขึ้นกี่เท่า (นับจากจำนวนที่มีอยู่แล้ว) */
const FIXTURE_COST_GROWTH = 0.35;

/** อัปเกรดขึ้น 1 ระดับ ได้ผลเพิ่มกี่เท่า */
const LEVEL_RATE_GROWTH = 1.9;

/** ค่าอัปเกรดจากระดับ L ไป L+1 คือ baseCost × ค่านี้ยกกำลัง L */
const LEVEL_COST_GROWTH = 3.2;

/** ขายของคืนได้กี่ % ของเงินที่ลงไปทั้งหมด */
const SELL_REFUND = 0.5;

/* ====================== การกดช่วยคิดเงิน ====================== */

/**
 * ผู้เล่นกดที่ร้านเพื่อช่วยคิดเงินตอนลูกค้าแน่น
 *
 * เมื่อกำลังผลิตล้นกำลังคิดเงิน ส่วนที่ล้นจะกองเป็นคิว
 * การกดคือการเคลียร์คิวออกมาเป็นเงินจริง ยิ่งคิวยาวยิ่งกดได้เยอะ
 * จึงคุ้มที่จะกดเฉพาะตอนร้านแน่น ไม่ใช่กดรัวตลอดเวลา
 */

/** กดหนึ่งครั้งเคลียร์คิวได้เท่ากับรายได้กี่วินาที */
const CLICK_QUEUE_SECONDS = 1.5;

/** ถึงไม่มีคิวเลย กดก็ยังได้เงินเท่ากับรายได้กี่วินาที */
const CLICK_MIN_SECONDS = 0.35;

/** คิวสะสมได้สูงสุดเท่ากับรายได้กี่วินาที เกินกว่านี้ลูกค้าเดินหนี */
const QUEUE_CAP_SECONDS = 90;

/* ====================== ตัวช่วยที่เควสและความสำเร็จใช้ร่วมกัน ====================== */

/** นับของชนิดหนึ่งว่ามีกี่ชิ้นในร้าน */
function countType(state, typeId) {
  return state.fixtures.filter((f) => f.type === typeId).length;
}

/** ระดับสูงสุดของของที่มีอยู่ */
function maxLevel(state) {
  return state.fixtures.reduce((max, f) => Math.max(max, f.level), 0);
}

/* ====================== เควส ====================== */

/**
 * เควสทำทีละข้อเรียงกันไป ทำหน้าที่สอนระบบให้ผู้เล่นไปในตัว
 * progress() คืน { current, target } เอาไว้วาดแถบความคืบหน้า
 */
const QUESTS = [
  { id: 'q1', name: 'วางชั้นวางสินค้าชิ้นแรก', reward: 80,
    progress: (s) => ({ current: countType(s, 'shelf'), target: 1 }) },
  { id: 'q2', name: 'วางเคาน์เตอร์คิดเงิน', reward: 200,
    progress: (s) => ({ current: countType(s, 'counter'), target: 1 }) },
  { id: 'q3', name: 'กดช่วยคิดเงิน 25 ครั้ง', reward: 400,
    progress: (s) => ({ current: s.totalClicks, target: 25 }) },
  { id: 'q4', name: 'ติดตู้แช่เครื่องดื่ม 2 ตู้', reward: 1200,
    progress: (s) => ({ current: countType(s, 'fridge'), target: 2 }) },
  { id: 'q5', name: 'อัปเกรดของชิ้นใดก็ได้เป็นระดับ 2', reward: 2500,
    progress: (s) => ({ current: maxLevel(s) >= 2 ? 1 : 0, target: 1 }) },
  { id: 'q6', name: 'วางของให้ครบ 12 ช่อง', reward: 8000,
    progress: (s) => ({ current: s.fixtures.length, target: 12 }) },
  { id: 'q7', name: 'ขยายพื้นที่ร้านครั้งแรก', reward: 30000,
    progress: (s) => ({ current: s.sizeLevel, target: 1 }) },
  { id: 'q8', name: 'ทำรายได้ให้ถึง ฿200 ต่อวินาที', reward: 90000,
    progress: () => ({ current: game.income(), target: 200 }) },
  { id: 'q9', name: 'มีเคาน์เตอร์คิดเงิน 4 จุด', reward: 250000,
    progress: (s) => ({ current: countType(s, 'counter'), target: 4 }) },
  { id: 'q10', name: 'อัปเกรดของชิ้นใดก็ได้จนสุดระดับ 5', reward: 900000,
    progress: (s) => ({ current: maxLevel(s) >= MAX_LEVEL ? 1 : 0, target: 1 }) },
  { id: 'q11', name: 'ขยายพื้นที่ร้านเป็นขั้นสูงสุด', reward: 6000000,
    progress: (s) => ({ current: s.sizeLevel, target: STORE_SIZES.length - 1 }) },
];

/* ====================== ความสำเร็จ ====================== */

/**
 * ความสำเร็จปลดล็อกอัตโนมัติเมื่อ check() เป็นจริง
 * แต่ละอันให้โบนัสรายได้ถาวรและเพชร
 */
const ACHIEVEMENTS = [
  { id: 'first_fixture', name: 'เปิดร้านวันแรก', desc: 'วางของชิ้นแรก', icon: '🎉',
    check: (s) => s.fixtures.length >= 1 },
  { id: 'click_100', name: 'มือคิดเงิน', desc: 'กดช่วยคิดเงิน 100 ครั้ง', icon: '👆',
    check: (s) => s.totalClicks >= 100 },
  { id: 'click_1000', name: 'นิ้วไฟลุก', desc: 'กดช่วยคิดเงิน 1,000 ครั้ง', icon: '🔥',
    check: (s) => s.totalClicks >= 1000 },
  { id: 'fill_10', name: 'ร้านเริ่มแน่น', desc: 'วางของ 10 ชิ้น', icon: '📦',
    check: (s) => s.fixtures.length >= 10 },
  { id: 'fill_all', name: 'ไม่เหลือที่ว่าง', desc: 'วางของเต็มทุกช่อง', icon: '🧩',
    check: (s) => s.fixtures.length >= game.totalSlots() },
  { id: 'all_types', name: 'ครบเครื่องเรื่องร้าน', desc: 'มีของครบทุกชนิด', icon: '🌟',
    check: (s) => FIXTURES.every((f) => countType(s, f.id) > 0) },
  { id: 'level_3', name: 'ของดีมีระดับ', desc: 'อัปเกรดของถึงระดับ 3', icon: '⬆️',
    check: (s) => maxLevel(s) >= 3 },
  { id: 'level_max', name: 'สุดทางแล้ว', desc: 'อัปเกรดของจนสุดระดับ 5', icon: '👑',
    check: (s) => maxLevel(s) >= MAX_LEVEL },
  { id: 'expand_1', name: 'ขยายกิจการ', desc: 'ขยายพื้นที่ร้านครั้งแรก', icon: '🏗️',
    check: (s) => s.sizeLevel >= 1 },
  { id: 'expand_max', name: 'ร้านใหญ่ที่สุด', desc: 'ขยายพื้นที่จนสุด', icon: '🏙️',
    check: (s) => s.sizeLevel >= STORE_SIZES.length - 1 },
  { id: 'earn_100k', name: 'เศรษฐีใหม่', desc: 'หาเงินรวมได้ ฿100K', icon: '💰',
    check: (s) => s.lifetimeEarned >= 1e5 },
  { id: 'earn_10m', name: 'มหาเศรษฐี', desc: 'หาเงินรวมได้ ฿10M', icon: '💎',
    check: (s) => s.lifetimeEarned >= 1e7 },
  { id: 'earn_1b', name: 'ระดับตำนาน', desc: 'หาเงินรวมได้ ฿1B', icon: '🚀',
    check: (s) => s.lifetimeEarned >= 1e9 },
];

/** ความสำเร็จ 1 อย่างเพิ่มรายได้ถาวรกี่ % */
const ACHIEVEMENT_BONUS_EACH = 0.02;

/* ====================== เงินตอนปิดเกม ====================== */

/** คิดเงินออฟไลน์ให้สูงสุดกี่ชั่วโมง */
const OFFLINE_CAP_HOURS = 4;

/**
 * เงินออฟไลน์ได้กี่ % ของรายได้ปกติ
 * ต่ำกว่าตอนเล่นจริงเสมอ เพราะไม่มีคนกดช่วยคิดเงินตอนคิวแน่น
 */
const OFFLINE_RATE = 0.45;

/* ====================== เพชรและร้านค้า ====================== */

const GEMS_PER_ACHIEVEMENT = 2;
const GEMS_PER_QUEST = 3;
const GEMS_PER_AD = 1;
const GEM_AD_COOLDOWN = 600;

/** ธีมสีของเกม id ต้องตรงกับคลาส theme-<id> ใน style.css */
const THEMES = [
  { id: 'night', name: 'กลางคืน', desc: 'ธีมเริ่มต้น ไฟนีออนยามดึก', icon: '🌙', gems: 0 },
  { id: 'day', name: 'กลางวัน', desc: 'สว่างสบายตา', icon: '☀️', gems: 120 },
  { id: 'sakura', name: 'ซากุระ', desc: 'ชมพูอ่อนละมุน', icon: '🌸', gems: 180 },
  { id: 'retro', name: 'เรโทร', desc: 'เขียวจอมอนิเตอร์ยุคเก่า', icon: '🕹️', gems: 180 },
];

/**
 * ของที่ซื้อด้วยเพชร
 * kind: 'permanent' ซื้อครั้งเดียว | 'consumable' ซื้อซ้ำได้
 */
const SHOP_ITEMS = [
  {
    id: 'perm_income_15', kind: 'permanent',
    name: 'ปรับปรุงหน้าร้าน', desc: 'ยอดขายทั้งหมด ×1.5 ถาวร',
    icon: '🏗️', gems: 150, effect: { type: 'income_mult', mult: 1.5 },
  },
  {
    id: 'perm_click_3', kind: 'permanent',
    name: 'ฝึกคิดเงินเร็ว', desc: 'กดช่วยคิดเงินได้ผล ×3 ถาวร',
    icon: '⚡', gems: 200, effect: { type: 'click_mult', mult: 3 },
  },
  {
    id: 'perm_checkout', kind: 'permanent',
    name: 'ระบบ POS อัตโนมัติ', desc: 'กำลังคิดเงินทั้งหมด ×1.6 ถาวร',
    icon: '🖥️', gems: 300, effect: { type: 'checkout_mult', mult: 1.6 },
  },
  {
    id: 'perm_income_2', kind: 'permanent',
    name: 'รีโนเวทครั้งใหญ่', desc: 'ยอดขายทั้งหมด ×2 ถาวร',
    icon: '🌟', gems: 450, effect: { type: 'income_mult', mult: 2 },
  },
  {
    id: 'skip_4h', kind: 'consumable',
    name: 'ข้ามเวลา 4 ชั่วโมง', desc: 'รับเงินเท่ากับเปิดร้านทิ้งไว้ 4 ชม.',
    icon: '⏩', gems: 30, effect: { type: 'time_skip', hours: 4 },
  },
  {
    id: 'skip_12h', kind: 'consumable',
    name: 'ข้ามเวลา 12 ชั่วโมง', desc: 'รับเงินเท่ากับเปิดร้านทิ้งไว้ 12 ชม.',
    icon: '⏭️', gems: 80, effect: { type: 'time_skip', hours: 12 },
  },
  {
    id: 'boost_1h', kind: 'consumable',
    name: 'ชั่วโมงทอง', desc: 'รายได้ ×5 นาน 1 ชั่วโมง',
    icon: '🔥', gems: 25, effect: { type: 'boost', mult: 5, minutes: 60 },
  },
];

/* ====================== รางวัลจากการดูโฆษณา ====================== */

const AD_BOOST_MULTIPLIER = 3;
const AD_BOOST_MINUTES = 60;
const AD_BOOST_MAX_MINUTES = 240;

/** ดูโฆษณาแล้วได้แคชเชียร์ AI กดช่วยกี่นาที และกดให้กี่ครั้งต่อวินาที */
const AUTO_CLICK_MINUTES = 10;
const AUTO_CLICK_RATE = 3;
const AUTO_CLICK_MAX_MINUTES = 120;
const AUTO_CLICK_COOLDOWN = 60;
