/**
 * demo-tour.js
 * 企業展示專用：自動等速導覽 + 跨頁面展示（支援網址參數 ?demo=1 自動啟動）
 */
(function () {
  // 頁面導覽順序設定（可依你的實際檔名與想展示的重點調整）
  const TOUR_PAGES = [
    {
      file: 'index.html',
      title: '1/5 電子喜帖主視覺與賓客報名（RSVP）',
      desc: '支援 RWD 響應式版面、活動資訊與線上 RSVP 填寫，資料即時寫入 Supabase。',
      scrollSpeed: 1.6,
      holdAfterScroll: 1800,
    },
    {
      file: 'seat-lookup.html',
      title: '2/5 賓客自助桌次查詢',
      desc: '現場賓客輸入姓名或電話即可快速查詢所屬桌次，減少招待人力負擔。',
      sampleInput: '王小明', // 會自動模擬打字填入頁面第一個文字輸入框
      scrollSpeed: 1.4,
      holdAfterScroll: 2200,
    },
    {
      file: 'seating.html',
      title: '3/5 視覺化場地排桌系統',
      desc: '支援自訂場地平面圖底圖與尺寸比例，直覺拖拉配置桌位與賓客名單。',
      scrollSpeed: 1.4,
      holdAfterScroll: 2500,
    },
    {
      file: 'album.html',
      title: '4/5 活動現場即時相簿',
      desc: '串接 Supabase Storage，賓客可即時上傳與瀏覽婚宴現場照片。',
      scrollSpeed: 1.5,
      holdAfterScroll: 2000,
    },
    {
      file: 'admin.html',
      title: '5/5 後台名單管理與現場補登',
      desc: '集中統計出席人數、餐點需求，並支援現場臨時手動補登賓客功能。',
      scrollSpeed: 1.4,
      holdAfterScroll: 2500,
    },
  ];

  const params = new URLSearchParams(window.location.search);
  const isDemoRunning = params.get('demo') === '1';
  const currentFile = window.location.pathname.split('/').pop() || 'index.html';
  const currentIndex = TOUR_PAGES.findIndex((p) => p.file === currentFile);
  const pageConfig = currentIndex >= 0 ? TOUR_PAGES[currentIndex] : TOUR_PAGES[0];

  let rafId = null;
  let stopped = false;

  // 建立浮動導覽列 UI
  function createTourUI() {
    const bar = document.createElement('div');
    bar.id = 'enterprise-demo-bar';
    Object.assign(bar.style, {
      position: 'fixed',
      bottom: '20px',
      right: '20px',
      left: '20px',
      maxWidth: '520px',
      margin: '0 auto',
      background: 'rgba(28, 28, 30, 0.92)',
      backdropFilter: 'blur(10px)',
      color: '#fff',
      padding: '14px 18px',
      borderRadius: '14px',
      boxShadow: '0 10px 30px rgba(0,0,0,0.22)',
      zIndex: '99999',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Noto Sans TC", sans-serif',
      fontSize: '14px',
      lineHeight: '1.5',
      display: 'flex',
      flexDirection: 'column',
      gap: '10px',
    });

    if (!isDemoRunning) {
      // 未啟動狀態：顯示精緻的啟動按鈕
      Object.assign(bar.style, {
        left: 'auto',
        maxWidth: 'none',
        padding: '10px 16px',
        flexDirection: 'row',
        alignItems: 'center',
      });
      bar.innerHTML = `
        <button id="demo-start-btn" style="
          background: #ffffff;
          color: #1c1c1e;
          border: none;
          padding: 8px 14px;
          border-radius: 999px;
          font-weight: 600;
          font-size: 13px;
          cursor: pointer;
          display: flex;
          align-items: center;
          gap: 6px;
        ">▶ 自動導覽展示（企業模式）</button>
      `;
      document.body.appendChild(bar);
      document.getElementById('demo-start-btn').addEventListener('click', () => {
        goToPage(TOUR_PAGES[0].file, true);
      });
      return;
    }

    // 導覽進行中狀態：顯示目前步驟說明與控制鈕
    const nextPage = TOUR_PAGES[(currentIndex + 1) % TOUR_PAGES.length];
    const isLast = currentIndex === TOUR_PAGES.length - 1;

    bar.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
        <span style="font-weight:700; color:#f5d08a; font-size:13px;">${pageConfig.title}</span>
        <span id="demo-status-badge" style="font-size:12px; color:#a1a1aa;">自動播放中…</span>
      </div>
      <div style="font-size:13px; color:#e4e4e7;">${pageConfig.desc}</div>
      <div style="display:flex; justify-content:flex-end; gap:8px; margin-top:2px;">
        <button id="demo-stop-btn" style="
          background: rgba(255,255,255,0.14);
          color: #fff;
          border: none;
          padding: 6px 12px;
          border-radius: 8px;
          font-size: 12px;
          cursor: pointer;
        ">暫停 / 自行操作</button>
        <button id="demo-next-btn" style="
          background: #ffffff;
          color: #1c1c1e;
          border: none;
          padding: 6px 12px;
          border-radius: 8px;
          font-weight: 600;
          font-size: 12px;
          cursor: pointer;
        ">${isLast ? '重新播放 ↺' : '下一頁 →'}</button>
      </div>
    `;
    document.body.appendChild(bar);

    document.getElementById('demo-stop-btn').addEventListener('click', stopTour);
    document.getElementById('demo-next-btn').addEventListener('click', () => {
      goToPage(nextPage.file, true);
    });

    // 若使用者手動滾動滑輪或觸控，自動暫停以免搶控制權
    window.addEventListener('wheel', stopTour, { once: true });
    window.addEventListener('touchstart', stopTour, { once: true });
  }

  function stopTour() {
    stopped = true;
    if (rafId) cancelAnimationFrame(rafId);
    const badge = document.getElementById('demo-status-badge');
    if (badge) badge.textContent = '已暫停（可自由點擊）';
  }

  function goToPage(file, keepDemo) {
    const url = new URL(file, window.location.href);
    if (keepDemo) url.searchParams.set('demo', '1');
    window.location.href = url.toString();
  }

  // 模擬逐字打字效果（用於查詢頁或表單）
  function simulateTyping(text) {
    return new Promise((resolve) => {
      const input = document.querySelector('input[type="text"], input[type="search"], input:not([type])');
      if (!input || !text) return resolve();

      input.focus();
      input.value = '';
      let i = 0;
      const timer = setInterval(() => {
        if (stopped) {
          clearInterval(timer);
          return resolve();
        }
        input.value += text[i];
        input.dispatchEvent(new Event('input', { bubbles: true }));
        i++;
        if (i >= text.length) {
          clearInterval(timer);
          // 嘗試自動點擊送出/查詢按鈕
          setTimeout(() => {
            const btn = document.querySelector('button[type="submit"], button');
            if (btn && !stopped) btn.click();
            resolve();
          }, 400);
        }
      }, 160);
    });
  }

  // 等速平滑往下捲動
  function smoothAutoScroll(speed) {
    return new Promise((resolve) => {
      function step() {
        if (stopped) return resolve();
        window.scrollBy(0, speed);
        const reachedBottom = window.innerHeight + window.scrollY >= document.body.offsetHeight - 2;
        if (reachedBottom) {
          resolve();
        } else {
          rafId = requestAnimationFrame(step);
        }
      }
      rafId = requestAnimationFrame(step);
    });
  }

  async function runSequence() {
    if (!isDemoRunning) return;
    window.scrollTo(0, 0);

    // 停留 1 秒讓畫面穩定
    await new Promise((r) => setTimeout(r, 1000));
    if (stopped) return;

    // 若該頁有設定模擬輸入（例如查桌次），先自動打字
    if (pageConfig.sampleInput) {
      await simulateTyping(pageConfig.sampleInput);
      await new Promise((r) => setTimeout(r, 1000));
    }

    // 等速滑動瀏覽整頁
    await smoothAutoScroll(pageConfig.scrollSpeed || 1.5);
    if (stopped) return;

    // 到底部後停留幾秒，再自動切換到下一頁
    await new Promise((r) => setTimeout(r, pageConfig.holdAfterScroll || 2000));
    if (stopped) return;

    const nextIndex = (currentIndex + 1) % TOUR_PAGES.length;
    if (nextIndex === 0) {
      // 全部 5 頁演完後停在最後一頁並提示完成
      const badge = document.getElementById('demo-status-badge');
      if (badge) badge.textContent = '導覽完成 ✓';
      return;
    }
    goToPage(TOUR_PAGES[nextIndex].file, true);
  }

  window.addEventListener('DOMContentLoaded', () => {
    createTourUI();
    runSequence();
  });
})();