/**
 * เสียงและการสั่น
 * เสียงทั้งหมดสังเคราะห์ด้วย Web Audio ไม่ต้องโหลดไฟล์เสียงเลย
 * ทำให้ขนาดแอปเล็กและไม่มีดีเลย์ตอนกด
 */

const feedback = {
  ctx: null,
  soundOn: true,
  hapticsOn: true,

  /** เบราว์เซอร์ห้ามเล่นเสียงและสั่นจนกว่าผู้ใช้จะแตะจอจริงอย่างน้อยหนึ่งครั้ง */
  userHasTapped: false,

  init() {
    const settings = this.loadSettings();
    this.soundOn = settings.soundOn;
    this.hapticsOn = settings.hapticsOn;

    const unlock = () => {
      this.userHasTapped = true;
      this.ensureContext();
      document.removeEventListener('pointerdown', unlock);
    };
    document.addEventListener('pointerdown', unlock);
  },

  ensureContext() {
    if (!this.ctx) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return null;
      this.ctx = new AudioCtor();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  },

  /* ---------- เสียง ---------- */

  /**
   * เล่นโน้ตเดียว
   * @param {number} freq ความถี่เริ่มต้น (Hz)
   * @param {number} duration ความยาว (วินาที)
   * @param {object} options type ชนิดคลื่น, endFreq ความถี่ปลาย, volume, delay
   */
  tone(freq, duration, options = {}) {
    if (!this.soundOn) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const start = ctx.currentTime + (options.delay || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = options.type || 'sine';
    osc.frequency.setValueAtTime(freq, start);
    if (options.endFreq) {
      osc.frequency.exponentialRampToValueAtTime(options.endFreq, start + duration);
    }

    const volume = options.volume !== undefined ? options.volume : 0.18;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  },

  /** เสียงกดคิดเงิน — สั้นและเบา เพราะกดถี่มาก */
  playTap() {
    this.tone(660, 0.07, { type: 'triangle', endFreq: 440, volume: 0.11 });
    this.vibrate('light');
  },

  /** กดได้คริติคอล — สูงและสว่างกว่า ให้รู้สึกว่าได้ของดี */
  playCrit() {
    this.tone(880, 0.09, { type: 'square', endFreq: 1320, volume: 0.13 });
    this.tone(1320, 0.12, { type: 'triangle', endFreq: 1760, volume: 0.1, delay: 0.05 });
    this.vibrate('medium');
  },

  /** ซื้อของสำเร็จ — สองโน้ตไล่ขึ้น */
  playBuy() {
    this.tone(523, 0.09, { type: 'triangle', volume: 0.14 });
    this.tone(784, 0.13, { type: 'triangle', volume: 0.14, delay: 0.07 });
    this.vibrate('light');
  },

  /** ปลดล็อกความสำเร็จ — อาร์เพจจิโอ 3 โน้ต */
  playAchievement() {
    [523, 659, 988].forEach((freq, i) => {
      this.tone(freq, 0.22, { type: 'triangle', volume: 0.15, delay: i * 0.09 });
    });
    this.vibrate('medium');
  },

  /** รับรางวัลเควส */
  playQuest() {
    [659, 784, 1047, 1319].forEach((freq, i) => {
      this.tone(freq, 0.2, { type: 'triangle', volume: 0.14, delay: i * 0.07 });
    });
    this.vibrate('medium');
  },

  /** ลูกค้าพิเศษโผล่ — เสียงกริ๊งเรียกให้หันมามอง */
  playGoldenAppear() {
    this.tone(1047, 0.16, { type: 'sine', volume: 0.13 });
    this.tone(1568, 0.22, { type: 'sine', volume: 0.11, delay: 0.1 });
  },

  /** เก็บลูกค้าพิเศษได้ */
  playGoldenCollect() {
    [784, 1047, 1319, 1568, 2093].forEach((freq, i) => {
      this.tone(freq, 0.26, { type: 'triangle', volume: 0.15, delay: i * 0.055 });
    });
    this.vibrate('heavy');
  },

  /** ขายกิจการ — เสียงหนักแน่นบอกว่าเป็นเรื่องใหญ่ */
  playPrestige() {
    [392, 523, 659, 784, 1047].forEach((freq, i) => {
      this.tone(freq, 0.5, { type: 'triangle', volume: 0.16, delay: i * 0.11 });
    });
    this.vibrate('heavy');
  },

  /* ---------- การสั่น ---------- */

  /**
   * สั่นเครื่อง ใช้ปลั๊กอินของ Capacitor ตอนอยู่ในแอป
   * ถ้าเปิดในเบราว์เซอร์จะถอยไปใช้ navigator.vibrate แทน
   */
  vibrate(strength) {
    if (!this.hapticsOn) return;

    const haptics = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Haptics;
    if (haptics) {
      const style = { light: 'LIGHT', medium: 'MEDIUM', heavy: 'HEAVY' }[strength] || 'LIGHT';
      haptics.impact({ style }).catch(() => {});
      return;
    }

    // เรียกก่อนผู้ใช้แตะจอ เบราว์เซอร์จะบล็อกและพ่น error ลง console
    if (navigator.vibrate && this.userHasTapped) {
      navigator.vibrate({ light: 8, medium: 18, heavy: 35 }[strength] || 8);
    }
  },

  /* ---------- ตั้งค่า ---------- */

  loadSettings() {
    try {
      const raw = localStorage.getItem('store24_settings');
      if (raw) return Object.assign({ soundOn: true, hapticsOn: true }, JSON.parse(raw));
    } catch (err) {
      console.error('อ่านการตั้งค่าไม่ได้', err);
    }
    return { soundOn: true, hapticsOn: true };
  },

  saveSettings() {
    try {
      localStorage.setItem(
        'store24_settings',
        JSON.stringify({ soundOn: this.soundOn, hapticsOn: this.hapticsOn })
      );
    } catch (err) {
      console.error('บันทึกการตั้งค่าไม่ได้', err);
    }
  },

  setSound(on) {
    this.soundOn = on;
    this.saveSettings();
    if (on) this.playTap();
  },

  setHaptics(on) {
    this.hapticsOn = on;
    this.saveSettings();
    if (on) this.vibrate('medium');
  },
};
