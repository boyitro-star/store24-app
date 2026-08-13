/**
 * จุดเริ่มเกม โหลดเซฟ เดินลูป และเซฟอัตโนมัติ
 */

const AUTOSAVE_INTERVAL_MS = 15000;

/** กันเวลากระโดดยาวตอนสลับกลับจากแอปอื่น ให้ลูปเดินทีละไม่เกินหนึ่งวินาที */
const MAX_FRAME_SECONDS = 1;

let lastFrameTime = performance.now();

function loop(now) {
  const delta = Math.min((now - lastFrameTime) / 1000, MAX_FRAME_SECONDS);
  lastFrameTime = now;

  game.advance(delta);

  const autoClicks = game.runAutoClick(delta);
  if (autoClicks > 0) ui.showAutoClickEffect();

  ui.render();
  scene.render(delta);

  requestAnimationFrame(loop);
}

/**
 * ปุ่มย้อนกลับของ Android
 * ปิดแผงที่เปิดอยู่ก่อน ถ้าไม่มีอะไรเปิดต้องกดซ้ำใน 2 วินาทีถึงจะออก
 */
function setupBackButton() {
  const capApp = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
  if (!capApp) return;

  let armedUntil = 0;

  capApp.addListener('backButton', () => {
    const openModal = document.querySelector('.modal.show');
    if (openModal) {
      openModal.classList.remove('show');
      return;
    }
    if (ui.sheetTile) {
      ui.closeSheet();
      return;
    }

    if (Date.now() < armedUntil) {
      save.write();
      capApp.exitApp();
      return;
    }

    armedUntil = Date.now() + 2000;
    ui.toast('👋', 'กดย้อนกลับอีกครั้งเพื่อออกจากเกม');
  });
}

function start() {
  feedback.init();
  ads.init();
  ui.init();

  const result = save.read();
  ui.applyTheme();

  if (result.wiped) {
    ui.toast('🆕', 'เกมเปลี่ยนระบบใหม่ทั้งหมด จึงเริ่มต้นใหม่');
  }
  if (result.loaded && result.offlineEarned > 0) {
    ui.showOfflineEarnings(result.offlineSeconds, result.offlineEarned);
  }

  setupBackButton();
  ui.render();
  requestAnimationFrame(loop);

  setInterval(() => save.write(), AUTOSAVE_INTERVAL_MS);

  // มือถือมักไม่ยิง unload ตอนสลับแอป ต้องดักตอนหน้าจอถูกซ่อนแทน
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') save.write();
  });
  window.addEventListener('pagehide', () => save.write());
}

document.addEventListener('DOMContentLoaded', start);
