/**
 * demo-tour.js
 * 電子喜帖單頁自動等速展示模式（支援 ?demo=1 自動啟動，或點擊右下角按鈕播放）
 */
(function () {
  const CONFIG = {
    scrollSpeed: 1.4,        // 捲動速度（數字越小越優雅，建議 1.2 ~ 1.8）
    startDelay: 1200,        // 進場後停留 1.2 秒再開始滑動，讓封面主視覺先被看到
    sampleName: '陳雅婷',     // 滑到 RSVP 表單時自動填入的示範姓名
    fillRsvpDemo: true,      // 是否在滑到底部時示範填寫 RSVP 欄位（設 false 則純滑動瀏覽）
  };

  const params = new URLSearchParams(window.location.search);
  const autoStart = params.get('demo') === '1';

  let rafId = null;
  let isPlaying = false;
  let userInterrupted = false;

  // 建立右下角極簡控制膠囊
  function createControlPill() {
    const pill = document.createElement('div');
    pill.id = 'invitation-demo-pill';
    Object.assign(pill.style, {
      position: 'fixed',
      bottom: '20px',
      right: '20px',
      zIndex: '99999',
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      background: 'rgba(32, 30, 28, 0.88)',
      backdropFilter: 'blur(8px)',
      color: '#fff',
      padding: '8px 14px',
      borderRadius: '999px',
      boxShadow: '0 8px 24px rgba(0,0,0,0.18)',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Noto Sans TC", sans-serif',
      fontSize: '13px',
    });

    pill.innerHTML = `
      <button id="demo-toggle-btn" style="
        background: #fff;
        color: #201e1c;
        border: none;
        padding: 6px 12px;
        border-radius: 999px;
        font-weight: 600;
        font-size: 12px;
        cursor: pointer;
      ">▶ 自動瀏覽喜帖</button>
      <span id="demo-hint-text" style="color:#d6d3d1; font-size:12px;">免手動演示</span>
    `;

    document.body.appendChild(pill);

    const btn = document.getElementById('demo-toggle-btn');
    btn.addEventListener('click', () => {
      if (isPlaying) {
        stopDemo('已暫停');
      } else {
        startDemo();
      }
    });

    // 偵測使用者手動操作，立刻禮貌讓出控制權
    ['wheel', 'touchstart', 'keydown'].forEach((evt) => {
      window.addEventListener(evt, () => {
        if (isPlaying) stopDemo('自行瀏覽中');
      }, { passive: true });
    });
  }

  function updateUI(btnText, hintText) {
    const btn = document.getElementById('demo-toggle-btn');
    const hint = document.getElementById('demo-hint-text');
    if (btn) btn.textContent = btnText;
    if (hint) hint.textContent = hintText;
  }

  function stopDemo(reason = '已暫停') {
    isPlaying = false;
    userInterrupted = true;
    if (rafId) cancelAnimationFrame(rafId);
    updateUI('▶ 重新自動瀏覽', reason);
  }

  // 等速平滑往下捲動
  function smoothScrollToBottom() {
    return new Promise((resolve) => {
      function step() {
        if (!isPlaying) return resolve(false);
        window.scrollBy(0, CONFIG.scrollSpeed);
        const atBottom = window.innerHeight + window.scrollY >= document.body.offsetHeight - 2;
        if (atBottom) {
          resolve(true);
        } else {
          rafId = requestAnimationFrame(step);
        }
      }
      rafId = requestAnimationFrame(step);
    });
  }

  // 模擬逐字填入 RSVP 姓名（僅做視覺展示，不主動送出以免產生多餘測試資料）
  function simulateRsvpPreview() {
    return new Promise((resolve) => {
      if (!CONFIG.fillRsvpDemo) return resolve();
      const nameInput = document.querySelector('#rsvp-form input[type="text"], form input[type="text"]');
      if (!nameInput || nameInput.value) return resolve();

      nameInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
      let i = 0;
      const timer = setInterval(() => {
        if (!isPlaying) {
          clearInterval(timer);
          return resolve();
        }
        nameInput.value += CONFIG.sampleName[i];
        nameInput.dispatchEvent(new Event('input', { bubbles: true }));
        i++;
        if (i >= CONFIG.sampleName.length) {
          clearInterval(timer);
          resolve();
        }
      }, 180);
    });
  }

  async function startDemo() {
    if (isPlaying) return;
    isPlaying = true;
    userInterrupted = false;
    updateUI('❚❚ 暫停展示', '自動播放中…');

    // 若已在頁面最下方，先平滑回到頂部再開始
    if (window.innerHeight + window.scrollY >= document.body.offsetHeight - 10) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      await new Promise((r) => setTimeout(r, 800));
    }

    // 進場停留，讓封面動畫與排版完整呈現
    await new Promise((r) => setTimeout(r, CONFIG.startDelay));
    if (!isPlaying) return;

    // 一路等速往下滑完電子喜帖
    const finishedScroll = await smoothScrollToBottom();
    if (!finishedScroll || !isPlaying) return;

    // 滑到底部後示範填入 RSVP 欄位
    await new Promise((r) => setTimeout(r, 500));
    await simulateRsvpPreview();

    if (isPlaying) {
      isPlaying = false;
      updateUI('↺ 再看一次', '喜帖瀏覽完成');
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    createControlPill();
    if (autoStart) {
      startDemo();
    }
  });
})();