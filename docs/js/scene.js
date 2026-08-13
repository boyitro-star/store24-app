/**
 * ฉากร้านแบบไอโซเมตริก และการแตะเลือกช่องบนกริด
 *
 * ใช้ภาพเรนเดอร์สำเร็จจากชุด Furniture Kit และ Car Kit ของ Kenney (CC0)
 * จึงได้ภาพสามมิติโดยไม่ต้องใช้ไลบรารี 3D
 *
 * หน้าที่สำคัญที่สุดของไฟล์นี้คือแปลงพิกัดสองทาง
 *   กริด -> จอ  ใช้วาดของให้อยู่ถูกช่อง
 *   จอ -> กริด  ใช้รู้ว่าผู้เล่นแตะโดนช่องไหน
 */

/** ขนาดผืนวาด พิกัดข้างในทั้งหมดอ้างอิงระบบนี้ ไม่ใช่พิกเซลจริงบนจอ */
const SCENE_W = 520;
const SCENE_H = 420;

/** จำนวนแถวของลานจอดรถและถนนที่วาดใต้ตัวร้าน */
const PARK_ROWS = 2;
const ROAD_ROWS = 2;

/** เว้นหนึ่งแถวระหว่างตัวร้านกับลานจอด ให้ดูเป็นหน้าร้าน */
const YARD_GAP = 1;

/** ภาพที่ต้องโหลด ชื่อ -> ไฟล์ */
const SPRITES = {
  fridge: 'fridge.png',
  shelf: 'shelf.png',
  shelfTall: 'shelf-tall.png',
  counter: 'counter.png',
  warmer: 'warmer.png',
  box: 'box.png',
  carRed: 'car-red.png',
  carGreen: 'car-green.png',
  carYellow: 'car-yellow.png',
  carWhite: 'car-white.png',
  carSport: 'car-sport.png',
};

const CAR_KEYS = ['carRed', 'carGreen', 'carYellow', 'carWhite', 'carSport'];

const scene = {
  ready: false,
  images: {},
  canvas: null,
  ctx: null,

  /** ขนาดช่องและจุดกำเนิด คำนวณใหม่ทุกครั้งที่ร้านขยาย */
  isoW: 56,
  isoH: 28,
  originX: 0,
  originY: 0,

  /** ช่องที่ผู้เล่นเลือกอยู่ คือ null เมื่อไม่ได้เลือกอะไร */
  selected: null,

  cars: [],
  nextCarAt: 0,
  flashUntil: 0,

  /** จำขนาดร้านที่คำนวณผังไว้ล่าสุด ถ้าเปลี่ยนต้องคำนวณใหม่ */
  laidOutFor: '',

  init(container) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'scene-canvas';
    this.canvas.width = SCENE_W;
    this.canvas.height = SCENE_H;
    container.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');

    let pending = Object.keys(SPRITES).length;
    const done = () => { if (--pending === 0) this.ready = true; };

    for (const [key, file] of Object.entries(SPRITES)) {
      const img = new Image();
      img.onload = done;
      img.onerror = () => {
        console.error('โหลดภาพฉากไม่สำเร็จ:', file);
        done();
      };
      img.src = 'img/iso/' + file;
      this.images[key] = img;
    }
  },

  /* ================= ผังและการแปลงพิกัด ================= */

  /**
   * คำนวณขนาดช่องและจุดกำเนิดให้ผังทั้งหมดพอดีผืนวาด
   * ร้านยิ่งใหญ่ช่องยิ่งเล็กลง เพื่อให้เห็นทั้งร้านโดยไม่ต้องเลื่อนจอ
   */
  layout() {
    const cols = game.gridCols();
    const rows = Math.max(game.gridRows(), PARK_ROWS + ROAD_ROWS);
    const key = cols + 'x' + game.gridRows();
    if (key === this.laidOutFor) return;
    this.laidOutFor = key;

    // ผังเป็นรูปข้าวหลามตัด ความกว้างเป็นช่องคือผลรวมคอลัมน์กับแถว
    const span = cols + rows;
    const fitW = (SCENE_W - 24) / span * 2;

    // ความสูงต้องเผื่อทั้งตัวร้านและบล็อกข้างนอกที่วางต่อลงมา
    const heightSpan = span + (PARK_ROWS + ROAD_ROWS + YARD_GAP + 1) * 2;
    const fitH = (SCENE_H - 60) / heightSpan * 4;

    this.isoW = Math.min(60, fitW, fitH);
    this.isoH = this.isoW / 2;

    // จัดให้อยู่กลางจอ ผังที่แถวมากกว่าคอลัมน์จะเอียงซ้าย จึงต้องชดเชย
    this.originX = SCENE_W / 2 + (rows - cols) * this.isoW / 4;
    this.originY = 40;
  },

  isoX(col, row) { return this.originX + (col - row) * (this.isoW / 2); },
  isoY(col, row, yShift = 0) { return this.originY + (col + row) * (this.isoH / 2) + yShift; },

  /**
   * ระยะที่ต้องเลื่อนลงเพื่อวางลานจอดใต้ตัวร้านพอดี
   * ถ้าใช้เลขแถวต่อจากร้านตรงๆ ลานจอดจะเยื้องไปทางซ้าย
   * เพราะในมุมไอโซเมตริกแถวที่เพิ่มขึ้นหมายถึงเลื่อนลงและซ้ายพร้อมกัน
   */
  outsideShift() {
    return (game.gridCols() - 1 + game.gridRows() - 1) * (this.isoH / 2)
      + this.isoH * (1 + YARD_GAP);
  },

  /**
   * แปลงพิกัดนิ้วที่แตะบนจอ กลับเป็นช่องบนกริด
   * @returns {{col:number, row:number}} อาจอยู่นอกขอบร้าน ผู้เรียกต้องตรวจเอง
   */
  pickTile(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    // จอจริงถูกย่อขยายด้วย CSS ต้องแปลงกลับเป็นพิกัดในผืนวาดก่อน
    const px = (clientX - rect.left) * (this.canvas.width / rect.width);
    const py = (clientY - rect.top) * (this.canvas.height / rect.height);

    // ย้อนสมการ isoX/isoY โดยเทียบกับจุดกึ่งกลางช่อง
    const a = (px - this.originX) / (this.isoW / 2);
    const b = (py - this.originY - this.isoH / 2) / (this.isoH / 2);

    return {
      col: Math.round((a + b) / 2),
      row: Math.round((b - a) / 2),
    };
  },

  /** วาดพื้นหนึ่งช่องเป็นรูปข้าวหลามตัด */
  drawTile(col, row, fill, stroke, lineWidth = 1, yShift = 0) {
    const ctx = this.ctx;
    const x = this.isoX(col, row);
    const y = this.isoY(col, row, yShift);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + this.isoW / 2, y + this.isoH / 2);
    ctx.lineTo(x, y + this.isoH);
    ctx.lineTo(x - this.isoW / 2, y + this.isoH / 2);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
  },

  /** วางภาพลงช่อง ให้ฐานภาพนั่งกลางช่องพอดี */
  drawSprite(key, col, row, scale, yShift = 0) {
    const img = this.images[key];
    if (!img || !img.complete || !img.naturalWidth) return;

    // ภาพต้นฉบับสูง 96 พิกเซล ปรับให้สัมพันธ์กับขนาดช่องที่คำนวณได้
    const h = img.naturalHeight * (this.isoW / 96) * scale;
    const w = img.naturalWidth * (this.isoW / 96) * scale;
    const x = this.isoX(col, row) - w / 2;
    const y = this.isoY(col, row, yShift) + this.isoH / 2 - h + this.isoH * 0.18;
    this.ctx.drawImage(img, x, y, w, h);
  },

  /** พนักงานยืนหลังเคาน์เตอร์ วาดด้วย canvas เพราะชุดภาพไม่มีตัวละคร */
  drawStaff(col, row) {
    const ctx = this.ctx;
    const s = this.isoW / 56;
    const green = getComputedStyle(document.documentElement)
      .getPropertyValue('--green').trim() || '#35d07f';

    const x = this.isoX(col, row);
    const y = this.isoY(col, row) + this.isoH / 2 - 5 * s;

    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(x, y, 7 * s, 3.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = green;
    ctx.beginPath();
    ctx.roundRect(x - 6 * s, y - 20 * s, 12 * s, 17 * s, 4.5 * s);
    ctx.fill();

    ctx.fillStyle = '#f2c9a0';
    ctx.beginPath();
    ctx.arc(x, y - 24 * s, 5.5 * s, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#3a2b21';
    ctx.beginPath();
    ctx.arc(x, y - 26 * s, 5.5 * s, Math.PI, Math.PI * 2);
    ctx.fill();
  },

  /* ================= การวาดฉาก ================= */

  render(deltaSeconds) {
    if (!this.ready) return;
    this.layout();

    const ctx = this.ctx;
    ctx.clearRect(0, 0, SCENE_W, SCENE_H);

    this.drawGround();
    this.drawStoreFloor();
    this.drawOutside(deltaSeconds);
    this.drawFixtures();
    this.drawSelection();
    this.drawSign();

    if (performance.now() < this.flashUntil) {
      ctx.fillStyle = 'rgba(255,255,255,0.13)';
      ctx.fillRect(0, 0, SCENE_W, SCENE_H);
    }
  },

  drawGround() {
    // เว้นว่างไว้ ให้พื้นหลังของการ์ดโปร่งผ่านมา ฉากจึงกลืนกับธีม
  },

  /** พื้นร้าน ช่องว่างจะมีเส้นประบอกว่าวางของได้ */
  drawStoreFloor() {
    const cols = game.gridCols();
    const rows = game.gridRows();

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const light = (c + r) % 2 === 0;
        const empty = !game.fixtureAt(c, r);
        this.drawTile(c, r,
          light ? '#f6f0e6' : '#e8dfcf',
          empty ? 'rgba(53,208,127,0.45)' : 'rgba(0,0,0,0.07)',
          empty ? 1.4 : 1);
      }
    }
  },

  /** ลานจอดรถ ถนน และรถที่วิ่งผ่าน */
  drawOutside(deltaSeconds) {
    const cols = game.gridCols();
    const shift = this.outsideShift();

    for (let r = 0; r < PARK_ROWS; r++) {
      for (let c = 0; c < cols; c++) {
        this.drawTile(c, r, '#8f949c', 'rgba(255,255,255,0.16)', 1, shift);
      }
    }
    for (let r = PARK_ROWS; r < PARK_ROWS + ROAD_ROWS; r++) {
      for (let c = 0; c < cols; c++) {
        this.drawTile(c, r, r === PARK_ROWS ? '#3d4048' : '#34373e', null, 1, shift);
      }
    }

    // รถจอด จำนวนสะท้อนรายได้ ให้เห็นความคืบหน้าโดยไม่ต้องอ่านตัวเลข
    const parked = Math.min(Math.floor(Math.log10(1 + game.income()) * 1.5), cols * PARK_ROWS);
    for (let i = 0; i < parked; i++) {
      this.drawSprite(CAR_KEYS[i % CAR_KEYS.length],
        i % cols, Math.floor(i / cols), 0.8, shift);
    }

    this.updateCars(deltaSeconds, cols, shift);
  },

  updateCars(deltaSeconds, cols, shift) {
    const roadTop = PARK_ROWS;
    const now = performance.now();
    if (now >= this.nextCarAt) {
      const income = game.income();
      const gap = income <= 0 ? 5200 : Math.max(900, 4000 / (1 + Math.log10(1 + income)));
      this.nextCarAt = now + gap * (0.6 + Math.random() * 0.8);

      if (this.cars.length <= 5) {
        this.cars.push({
          key: CAR_KEYS[Math.floor(Math.random() * CAR_KEYS.length)],
          col: -2,
          row: roadTop + (Math.random() < 0.5 ? 0 : 1),
          speed: 0.45 + Math.random() * 0.3,
        });
      }
    }

    for (const car of this.cars) car.col += car.speed * deltaSeconds;
    this.cars = this.cars.filter((c) => c.col < cols + 2.5);

    for (const car of [...this.cars].sort((a, b) => (a.col + a.row) - (b.col + b.row))) {
      this.drawSprite(car.key, car.col, car.row, 0.8, shift);
    }
  },

  /** ของในร้าน วาดจากหลังไปหน้าเพื่อให้บังกันถูกต้อง */
  drawFixtures() {
    const sorted = [...game.state.fixtures].sort((a, b) => (a.col + a.row) - (b.col + b.row));

    for (const f of sorted) {
      const type = game.fixtureType(f.type);
      if (!type) continue;

      this.drawSprite(type.sprite, f.col, f.row, 0.6);
      if (type.role === 'checkout') this.drawStaff(f.col, f.row);
      if (f.level > 1) this.drawLevelPip(f);
    }
  },

  /** จุดบอกระดับอัปเกรดเหนือของแต่ละชิ้น */
  drawLevelPip(fixture) {
    const ctx = this.ctx;
    const s = this.isoW / 56;
    const x = this.isoX(fixture.col, fixture.row);
    const y = this.isoY(fixture.col, fixture.row) - 4 * s;

    const w = 15 * s, h = 11 * s;
    ctx.fillStyle = 'rgba(12,16,24,0.85)';
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - h, w, h, 3 * s);
    ctx.fill();

    ctx.fillStyle = getComputedStyle(document.documentElement)
      .getPropertyValue('--green').trim() || '#35d07f';
    ctx.font = `bold ${8 * s}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('L' + fixture.level, x, y - h / 2);
  },

  /** กรอบไฮไลต์ช่องที่เลือกอยู่ */
  drawSelection() {
    if (!this.selected) return;
    const { col, row } = this.selected;
    if (col < 0 || row < 0 || col >= game.gridCols() || row >= game.gridRows()) return;

    const green = getComputedStyle(document.documentElement)
      .getPropertyValue('--green').trim() || '#35d07f';
    this.drawTile(col, row, 'rgba(53,208,127,0.28)', green, 2.5);
  },

  /** ป้ายร้านลอยเหนือหลังคา */
  drawSign() {
    const ctx = this.ctx;
    const green = getComputedStyle(document.documentElement)
      .getPropertyValue('--green').trim() || '#35d07f';

    const w = 150, h = 26, x = (SCENE_W - w) / 2, y = 4;
    ctx.fillStyle = 'rgba(10,14,22,0.93)';
    ctx.strokeStyle = green;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = green;
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('24 STORE', SCENE_W / 2, y + h / 2 + 1);
  },

  /** กะพริบทั้งฉากตอนกดช่วยคิดเงิน */
  flash() {
    this.flashUntil = performance.now() + 90;
  },
};
