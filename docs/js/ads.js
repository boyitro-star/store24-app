/**
 * โฆษณาแบบ "ดูแล้วได้รางวัล" (rewarded ad)
 * ผู้เล่นเลือกดูเองเสมอ ไม่มีโฆษณาเด้งขึ้นมาขัดจังหวะ
 *
 * ตอนนี้ใช้รหัสช่องโฆษณาทดสอบอย่างเป็นทางการของ Google
 * ซึ่งแสดงโฆษณาปลอมได้จริงโดยไม่ต้องมีบัญชีและไม่ผิดกฎ
 * เมื่อยืนยันตัวตนกับ AdMob เสร็จแล้วให้แก้ REWARDED_AD_ID เป็นรหัสจริง
 * และแก้ APPLICATION_ID ใน android/app/src/main/AndroidManifest.xml ด้วย
 */

const REWARDED_AD_ID = 'ca-app-pub-3940256099942544/5224354917';

/** true = บอกปลั๊กอินว่ากำลังทดสอบ ต้องเปลี่ยนเป็น false เมื่อใช้รหัสจริง */
const AD_IS_TESTING = true;

const ads = {
  /** ปลั๊กอินพร้อมใช้หรือยัง (เป็น false เสมอเมื่อเปิดในเบราว์เซอร์) */
  ready: false,

  /** กำลังแสดงโฆษณาอยู่หรือไม่ กันกดซ้ำซ้อน */
  busy: false,

  plugin() {
    return window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AdMob;
  },

  /** มีโฆษณาให้ดูไหม ใช้ตัดสินใจว่าจะโชว์ปุ่มดูโฆษณาหรือเปล่า */
  isAvailable() {
    return this.ready && !this.busy;
  },

  async init() {
    const plugin = this.plugin();
    if (!plugin) {
      console.info('ไม่มีปลั๊กอินโฆษณา (กำลังเปิดในเบราว์เซอร์) ปุ่มดูโฆษณาจะถูกซ่อน');
      return;
    }

    try {
      await plugin.initialize({ initializeForTesting: AD_IS_TESTING });
      this.ready = true;
      this.preload();
    } catch (err) {
      console.error('เริ่มระบบโฆษณาไม่สำเร็จ', err);
    }
  },

  /** โหลดโฆษณาไว้ล่วงหน้า เพื่อให้กดแล้วขึ้นทันทีไม่ต้องรอ */
  async preload() {
    const plugin = this.plugin();
    if (!plugin) return;

    try {
      await plugin.prepareRewardVideoAd({ adId: REWARDED_AD_ID, isTesting: AD_IS_TESTING });
    } catch (err) {
      console.warn('โหลดโฆษณาล่วงหน้าไม่สำเร็จ จะลองใหม่ตอนกดดู', err);
    }
  },

  /**
   * แสดงโฆษณาและรอจนจบ
   * @returns {Promise<boolean>} true เมื่อผู้เล่นดูจนจบและควรได้รางวัล
   */
  async watch() {
    const plugin = this.plugin();
    if (!plugin || this.busy) return false;

    this.busy = true;
    try {
      // เผื่อกรณีโหลดล่วงหน้าไม่สำเร็จ ให้โหลดอีกครั้งก่อนแสดง
      await plugin.prepareRewardVideoAd({ adId: REWARDED_AD_ID, isTesting: AD_IS_TESTING })
        .catch(() => {});

      const reward = await plugin.showRewardVideoAd();

      // ปลั๊กอินคืนข้อมูลรางวัลเมื่อดูจนจบ ถ้าปิดกลางคันจะโยน error ออกมา
      console.info('ดูโฆษณาจบ ได้รางวัล', reward);
      return true;
    } catch (err) {
      console.info('ไม่ได้รางวัลจากโฆษณา (ปิดกลางคันหรือโหลดไม่ได้)', err);
      return false;
    } finally {
      this.busy = false;
      this.preload();
    }
  },
};
