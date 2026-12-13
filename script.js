document.addEventListener("DOMContentLoaded", function () {

  /* =================================
     01. 首頁開啟喜帖
  ================================= */

  const openButton = document.getElementById("openInvitation");
  const heroSection = document.getElementById("home");
  const invitationContent = document.getElementById("invitationContent");

  if (openButton && heroSection && invitationContent) {
    openButton.addEventListener("click", function () {

      if (openButton.disabled) return;

      openButton.disabled = true;
      openButton.classList.add("is-open");          // 拆信封動畫（約 1.5 秒）
      if (window.v2Petals) {
        const r = openButton.getBoundingClientRect();
        window.v2Petals(r.left + r.width / 2, r.top + r.height / 2, 22);
      }
      setTimeout(function () { heroSection.classList.add("is-closing"); }, 1500);

      // 答錯時：回到還沒拆的信封，讓賓客再看一次封面
      function resetEnvelope() {

        heroSection.style.display = "";
        heroSection.classList.remove("is-closing");
        openButton.classList.remove("is-open");
        openButton.disabled = false;

        window.scrollTo({ top: 0, behavior: "instant" });
      }

      function revealContent() {

        invitationContent.style.display = "block";

        requestAnimationFrame(function () {
          invitationContent.classList.add("active");

          window.scrollTo({
            top: 0,
            behavior: "instant"
          });
        });
      }

      setTimeout(function () {

        heroSection.style.display = "none";

        // 先過問答關卡：答對才顯示喜帖，答錯回到信封（可按「直接進入」略過）
        if (window.weddingQuiz) {
          window.weddingQuiz(revealContent, resetEnvelope);
        } else {
          revealContent();
        }

      }, 2200);

    });
  }


  // 沒有「開啟喜帖」按鈕時：封面與內容連續呈現，直接顯示內容
  if (!openButton && heroSection && invitationContent) {
    invitationContent.style.display = "block";
    requestAnimationFrame(function () { invitationContent.classList.add("active"); });
  }


  /* =================================
     02. 婚禮倒數
  ================================= */

  const weddingDate = new Date(2027, 10, 11, 12, 0, 0).getTime();

  const daysElement = document.getElementById("days");
  const hoursElement = document.getElementById("hours");
  const minutesElement = document.getElementById("minutes");
  const secondsElement = document.getElementById("seconds");

  function updateCountdown() {

    if (
      !daysElement ||
      !hoursElement ||
      !minutesElement ||
      !secondsElement
    ) return;

    const now = new Date().getTime();
    const difference = weddingDate - now;

    if (difference <= 0) {
      daysElement.textContent = "000";
      hoursElement.textContent = "00";
      minutesElement.textContent = "00";
      secondsElement.textContent = "00";
      return;
    }

    const days = Math.floor(
      difference / (1000 * 60 * 60 * 24)
    );

    const hours = Math.floor(
      (difference % (1000 * 60 * 60 * 24)) /
      (1000 * 60 * 60)
    );

    const minutes = Math.floor(
      (difference % (1000 * 60 * 60)) /
      (1000 * 60)
    );

    const seconds = Math.floor(
      (difference % (1000 * 60)) / 1000
    );

    daysElement.textContent = String(days).padStart(2, "0");
    hoursElement.textContent = String(hours).padStart(2, "0");
    minutesElement.textContent = String(minutes).padStart(2, "0");
    secondsElement.textContent = String(seconds).padStart(2, "0");
  }

  if (
    daysElement &&
    hoursElement &&
    minutesElement &&
    secondsElement
  ) {
    updateCountdown();
    setInterval(updateCountdown, 1000);
  }


  /* =================================
     03. 翻書相本
  ================================= */

  const book = document.getElementById("book");
  const bookStage = document.getElementById("bookStage");
  const leaves = book ? Array.from(book.querySelectorAll(".leaf")) : [];
  const photos = book ? Array.from(book.querySelectorAll("img.photo")) : [];
  const albumPrev = document.getElementById("albumPrev");
  const albumNext = document.getElementById("albumNext");
  const albumCounter = document.getElementById("albumCounter");
  const albumProgress = document.getElementById("albumProgress");
  const total = leaves.length;
  let state = 0;

  function renderBook() {
    if (!book) return;
    leaves.forEach(function (leaf, i) {
      const flipped = i < state;
      leaf.classList.toggle("flipped", flipped);
      leaf.style.zIndex = flipped ? i + 1 : total - i;
    });
    book.classList.toggle("is-start", state === 0);
    book.classList.toggle("is-end", state === total);
    if (albumCounter) {
      albumCounter.textContent =
       
        String(state).padStart(2, "0") + " / " + String(total - 1).padStart(2, "0");
    }
    if (albumProgress) albumProgress.style.width = (state / total * 100) + "%";
  }
  // 初始化：一載入就先設定每一頁的層級，否則最後一頁會蓋在封面上面
  renderBook();

  function turnNext() { if (state < total) { state++; renderBook(); } }
  function turnPrev() { if (state > 0) { state--; renderBook(); } }

  if (albumNext) albumNext.addEventListener("click", turnNext);
  if (albumPrev) albumPrev.addEventListener("click", turnPrev);

  // 滑動 / 拖曳翻頁（手機與滑鼠）
  let dragStartX = null;
  let dragged = false;
  if (bookStage) {
    bookStage.addEventListener("pointerdown", function (e) {
      dragStartX = e.clientX; dragged = false;
    });
    bookStage.addEventListener("pointerup", function (e) {
      if (dragStartX === null) return;
      const dx = e.clientX - dragStartX;
      dragStartX = null;
      if (Math.abs(dx) > 40) {
        dragged = true;
        if (dx < 0) turnNext(); else turnPrev();
      }
    });
    bookStage.addEventListener("pointercancel", function () { dragStartX = null; });

        // 點擊：封面翻開、結尾頁回封面、頁面兩側翻頁（電腦）、點照片放大
    bookStage.addEventListener("click", function (e) {
      if (dragged) { dragged = false; return; }
      if (e.target.closest(".cover")) { turnNext(); return; }
      if (e.target.closest(".end-page")) { state = 0; renderBook(); return; }
      const zone = e.target.closest(".turn-zone");
      if (zone) {
        // 以點擊位置判斷方向：點書的左半邊往前翻，右半邊往後翻
        const r = book.getBoundingClientRect();
        if (e.clientX < r.left + r.width / 2) turnPrev(); else turnNext();
        return;
      }
      const photo = e.target.closest("img.photo");
      if (photo) openViewer(photos.indexOf(photo));
    });
  }

  // 電腦版：每頁外側加一條可點擊翻頁的區域
  if (book) {
    book.querySelectorAll(".face.page").forEach(function (face) {
      const zone = document.createElement("span");
      zone.className = "turn-zone";
      zone.setAttribute("aria-hidden", "true");
      face.appendChild(zone);
    });
  }

  // 電腦版：鍵盤左右鍵翻頁（放大視窗開著時不處理）
  document.addEventListener("keydown", function (e) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const viewer = document.getElementById("albumViewer");
    if (viewer && viewer.classList.contains("open")) return;
    if (!bookStage) return;
    const r = bookStage.getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight) return;      // 相本不在畫面內就不翻
    if (/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || "")) return;
    if (e.key === "ArrowRight") turnNext(); else turnPrev();
  });


  /* =================================
     04. 全螢幕照片檢視
  ================================= */

  const albumViewer = document.getElementById("albumViewer");
  const viewerImage = document.getElementById("viewerImage");
  const viewerCounter = document.getElementById("viewerCounter");
  let viewerIndex = 0;

  function showViewer() {
    if (!viewerImage || photos.length === 0) return;
    viewerImage.src = photos[viewerIndex].src;
    if (viewerCounter) {
      viewerCounter.textContent =
        String(viewerIndex + 1).padStart(2, "0") + " / " + String(photos.length).padStart(2, "0");
    }
  }
  function openViewer(i) {
    if (!albumViewer || i < 0) return;
    viewerIndex = i; showViewer();
    albumViewer.classList.add("open");
    document.body.style.overflow = "hidden";
  }
  function closeViewer() {
    if (!albumViewer) return;
    albumViewer.classList.remove("open");
    document.body.style.overflow = "";
  }
  function viewerStep(d) {
    viewerIndex = (viewerIndex + d + photos.length) % photos.length;
    showViewer();
  }

  const vClose = document.getElementById("viewerClose");
  const vPrev = document.getElementById("viewerPrev");
  const vNext = document.getElementById("viewerNext");
  if (vClose) vClose.addEventListener("click", closeViewer);
  if (vPrev) vPrev.addEventListener("click", function () { viewerStep(-1); });
  if (vNext) vNext.addEventListener("click", function () { viewerStep(1); });
  if (albumViewer) {
    albumViewer.addEventListener("click", function (e) { if (e.target === albumViewer) closeViewer(); });
    let vx = 0;
    albumViewer.addEventListener("touchstart", function (e) { vx = e.changedTouches[0].screenX; }, { passive: true });
    albumViewer.addEventListener("touchend", function (e) {
      const d = e.changedTouches[0].screenX - vx;
      if (Math.abs(d) < 50) return;
      viewerStep(d < 0 ? 1 : -1);
    }, { passive: true });
  }
  document.addEventListener("keydown", function (e) {
    if (!albumViewer || !albumViewer.classList.contains("open")) return;
    if (e.key === "Escape") closeViewer();
    else if (e.key === "ArrowRight") viewerStep(1);
    else if (e.key === "ArrowLeft") viewerStep(-1);
  });


  /* =================================
     05. RSVP 出席互動
     固定畫面 Modal 版本
  ================================= */

  const attendButton = document.getElementById("attendButton");
  const declineButton = document.getElementById("declineButton");

  const directDeclineButton = document.getElementById("directDeclineButton");
  const rsvpButtonArea = document.getElementById("rsvpButtonArea");
  const rsvpMessage = document.getElementById("rsvpMessage");

  const attendFormWrapper = document.getElementById("attendFormWrapper");
  const declineFormWrapper = document.getElementById("declineFormWrapper");
  const declineModal = document.getElementById("declineModal");

  const reconsiderButton = document.getElementById("reconsiderButton");
  const confirmDeclineButton = document.getElementById("confirmDeclineButton");

  const attendForm = document.getElementById("attendForm");
  const declineForm = document.getElementById("declineForm");

  const closeButtons = document.querySelectorAll("[data-close]");

  // 開啟視窗
  function openModal(modal) {

    if (!modal) return;

    modal.classList.add("show");
  }

  // 關閉視窗
  function closeModal(modal) {

    if (!modal) return;

    modal.classList.remove("show");
  }

  // 關閉叉叉
  closeButtons.forEach(function (button) {

    button.addEventListener("click", function () {

      const modal = document.getElementById(button.dataset.close);
      closeModal(modal);

    });

  });

  // 點擊黑色背景關閉
  [attendFormWrapper, declineModal, declineFormWrapper]
    .forEach(function (modal) {

      if (!modal) return;

      modal.addEventListener("click", function (event) {

        if (event.target === modal) {
          closeModal(modal);
        }

      });

    });

  // 欣然赴約
  if (attendButton) {

    attendButton.addEventListener("click", function () {

      if (rsvpMessage) {
        rsvpMessage.textContent = "";
      }

      openModal(attendFormWrapper);

    });

  }
  // 直接回覆不克參加
if (directDeclineButton) {

  directDeclineButton.addEventListener("click", function () {

    if (rsvpMessage) {
      rsvpMessage.textContent = "";
    }

    openModal(declineFormWrapper);

  });

}

  // 不克參加：提示文字
  let dodgeCount = 0;

  const messages = [
    "等等！你是不是按錯了？！😱",
    "什麼？！你真的要拒絕我們嗎！😭",
    "這可是我們人生的大日子欸！！🥺",
    "不行！我不能接受這個事實！！💔",
    "好吧……看來我們必須面對現實了……🥀"
  ];

  // 按鈕躲避
  function moveDeclineButton() {

    if (!declineButton || !rsvpButtonArea) return;

    const section = rsvpButtonArea.parentElement;

    if (!section) return;

    const sectionRect = section.getBoundingClientRect();
    const buttonRect = declineButton.getBoundingClientRect();

    const padding = 10;

    const minX = -rsvpButtonArea.offsetLeft + padding;

    const maxX =
      sectionRect.width -
      rsvpButtonArea.offsetLeft -
      buttonRect.width -
      padding;

    const minY = -rsvpButtonArea.offsetTop + padding;

    const maxY =
      sectionRect.height -
      rsvpButtonArea.offsetTop -
      buttonRect.height -
      padding;

    const randomX =
      minX + Math.random() * Math.max(0, maxX - minX);

    const randomY =
      minY + Math.random() * Math.max(0, maxY - minY);

    declineButton.style.position = "absolute";
    declineButton.style.left = randomX + "px";
    declineButton.style.top = randomY + "px";
  }

  // 點擊不克參加
  if (declineButton) {

    declineButton.addEventListener("click", function () {

      if (dodgeCount >= 5) { openModal(declineModal); return; }

      dodgeCount++;
      if (dodgeCount >= 2 && directDeclineButton) {
  directDeclineButton.style.display = "block";
}

      if (dodgeCount < 5) {

        if (rsvpMessage) {
          rsvpMessage.textContent = messages[dodgeCount - 1];
        }

        moveDeclineButton();

      } else {

        if (rsvpMessage) {
          rsvpMessage.textContent = "";
        }

        declineButton.style.position = "static";
        declineButton.style.left = "";
        declineButton.style.top = "";

        // 直接在目前畫面顯示提示
        openModal(declineModal);
      }

    });

  }

  // 再考慮一下
  if (reconsiderButton) {

    reconsiderButton.addEventListener("click", function () {

      closeModal(declineModal);

      dodgeCount = 0;
      if (directDeclineButton) {
  directDeclineButton.style.display = "none";
}

      if (declineButton) {
        declineButton.textContent = "不克參加";
        declineButton.style.position = "static";
        declineButton.style.left = "";
        declineButton.style.top = "";
      }

      if (rsvpMessage) {
        rsvpMessage.textContent = "感謝你願意再考慮一下 ♡";
      }

    });

  }

  // 確定不克參加
  if (confirmDeclineButton) {

    confirmDeclineButton.addEventListener("click", function () {

      closeModal(declineModal);
      openModal(declineFormWrapper);

    });

  }



// ===== RSVP：Supabase 資料庫連線 =====

let supabaseClient = null;

if (
  window.supabase &&
  window.SUPABASE_URL &&
  window.SUPABASE_ANON_KEY
) {
  supabaseClient = window.supabase.createClient(
    window.SUPABASE_URL,
    window.SUPABASE_ANON_KEY
  );

  console.log("Supabase 連線設定完成");
} else {
  console.error("Supabase 套件或連線資訊尚未載入");
}


  function clean(value) {
    return String(value || "").replace(/\s+/g, " ").trim().slice(0, 500);
  }

  function setFormStatus(form, text) {
    let el = form.querySelector(".form-status");
    if (!el) {
      el = document.createElement("p");
      el.className = "form-status";
      el.setAttribute("aria-live", "polite");
      form.appendChild(el);
    }
    el.textContent = text;
  }



  // ===== RSVP：傳送資料到 Supabase =====

  async function sendRsvp(form, status, successText) {

    if (!supabaseClient) {
      setFormStatus(form, "系統連線異常，請稍後再試。");
      return;
    }

    const submitBtn = form.querySelector('button[type="submit"]');
    const data = new FormData(form);

    let guestCount = clean(data.get("count"));

    if (status === "出席" && guestCount === "custom") {
      guestCount = clean(document.getElementById("customCount").value);
    }

    let meatCount = null;
    let vegetarianCount = null;

    if (status === "出席") {

      const meatDisplay = document.getElementById("meatCount");
      const vegetarianDisplay = document.getElementById("vegetarianCount");

      if (!meatDisplay || !vegetarianDisplay) {
        setFormStatus(form, "餐點資料讀取失敗，請重新整理頁面。");
        return;
      }

      meatCount = Number(meatDisplay.textContent);
      vegetarianCount = Number(vegetarianDisplay.textContent);
    }

    const payload = {
      status: status,
      name: clean(data.get("name")),
      count: guestCount,
      meat_count: meatCount,
      vegetarian_count: vegetarianCount,
      note: clean(data.get("note")),
      website: clean(data.get("website"))
    };

    // 檢查姓名
    if (!payload.name) {
      setFormStatus(form, "請填寫姓名");
      return;
    }

    // 檢查出席人數及餐點分配
    if (status === "出席") {

      const number = Number(payload.count);

      if (!Number.isInteger(number) || number < 1) {
        setFormStatus(form, "請選擇或輸入正確的出席人數");
        return;
      }

      if (
        !Number.isInteger(payload.meat_count) ||
        !Number.isInteger(payload.vegetarian_count) ||
        payload.meat_count < 0 ||
        payload.vegetarian_count < 0 ||
        payload.meat_count + payload.vegetarian_count !== number
      ) {
        setFormStatus(form, "請確認葷食與素食人數是否正確");
        return;
      }
    }

    // 防機器人
    if (payload.website) {
      finishRsvp(form, successText);
      return;
    }

    // 送出按鈕狀態
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.dataset.label = submitBtn.textContent;
      submitBtn.textContent = "送出中…";
    }

    setFormStatus(form, "");

    try {

      const { error } = await supabaseClient
        .from("rsvp_responses")
        .insert({
          name: payload.name,
          status: payload.status,
          count: status === "出席" ? Number(payload.count) : null,
          meat_count: payload.meat_count,
          vegetarian_count: payload.vegetarian_count,
          note: payload.note
        });

      if (error) {
        throw error;
      }

      finishRsvp(form, successText);

    } catch (err) {

      console.error("[RSVP] Supabase 錯誤：", err);

      alert(
        "錯誤訊息：" + (err.message || JSON.stringify(err))
      );

      setFormStatus(
        form,
        "送出失敗，請檢查網路或稍後再試。"
      );

    } finally {

      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent =
          submitBtn.dataset.label || "送出回覆";
      }

    }
  }


  // ===== RSVP：送出成功後的處理 =====

  function finishRsvp(form, message) {

    form.reset();
    setFormStatus(form, "");

    closeModal(attendFormWrapper);
    closeModal(declineFormWrapper);

    if (rsvpMessage) {
      rsvpMessage.textContent = message;
      rsvpMessage.style.display = "block";
      rsvpMessage.style.visibility = "visible";
    }
  }


  /*
  // ===== 舊版 RSVP：出席表單送出 =====

  if (attendForm) {

    attendForm.addEventListener("submit", function (event) {

      event.preventDefault();

      console.log("已觸發出席表單送出");

      sendRsvp(
        attendForm,
        "出席",
        "已收到你的回覆，我們等你來！♡"
      );

    });

  }
*/


  // ===== RSVP：婉拒表單送出 =====

  /*if (declineForm) {

    declineForm.addEventListener("submit", function (event) {

      event.preventDefault();

      sendRsvp(
        declineForm,
        "不克出席",
        "謝謝你的回覆，我們會想念你 ♡"
      );

    });

  }*/


  /* =================================
     06. 婚禮資訊滑動動畫
  ================================= */

  const detailsSection = document.querySelector(".wedding-details");

  if (
    detailsSection &&
    "IntersectionObserver" in window
  ) {

    const observer = new IntersectionObserver(
      function (entries) {

        entries.forEach(function (entry) {

          if (entry.isIntersecting) {

            detailsSection.classList.add("show-animation");

            observer.unobserve(detailsSection);
          }

        });

      },
      {
        threshold: 0.15
      }
    );

    observer.observe(detailsSection);
  }

});


/* 07. 全頁捲動淡入 */
document.addEventListener("DOMContentLoaded", function () {
  const items = document.querySelectorAll(".reveal");
  if (!("IntersectionObserver" in window)) {
    items.forEach(function (el) { el.classList.add("in"); });
    return;
  }
  const io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
    });
  }, { threshold: 0.15 });
  items.forEach(function (el) { io.observe(el); });
});


/* 08. 背景音樂 + 加入行事曆 */
document.addEventListener("DOMContentLoaded", function () {
  const bgm = document.getElementById("bgm");
  const toggle = document.getElementById("musicToggle");
  const openBtn = document.getElementById("openInvitation");

  function setPlaying(on) {
    if (!toggle) return;
    toggle.classList.toggle("playing", on);
  }
  if (bgm && toggle) {
    bgm.volume = 0.35;   // 預設小聲一點，賓客在公共場所打開才不會尷尬
    bgm.addEventListener("error", function () { toggle.hidden = true; });   // 沒有音樂檔就不顯示按鈕
    if (!openBtn) {
      // 沒有開啟按鈕：賓客第一次點擊／觸碰畫面時開始播放（瀏覽器規定需要使用者操作）
      toggle.hidden = false;
      const startOnGesture = function () {
        bgm.play().then(function () { setPlaying(true); }).catch(function () { setPlaying(false); });
        ["click", "touchend", "keydown"].forEach(function (t) { document.removeEventListener(t, startOnGesture); });
      };
      ["click", "touchend", "keydown"].forEach(function (t) { document.addEventListener(t, startOnGesture); });
    }
    if (openBtn) {
      openBtn.addEventListener("click", function () {
        toggle.hidden = false;
        // 使用者剛點擊，瀏覽器允許播放
        bgm.play().then(function () { setPlaying(true); }).catch(function () { setPlaying(false); });
      });
    }
    // 離開頁面（切到別的 App、鎖螢幕、切換分頁、關閉）就暫停音樂，回來時自動接著播
    let resumeAfterReturn = false;

    function pauseForLeave() {
      if (!bgm.paused) resumeAfterReturn = true;
      bgm.pause();
      setPlaying(false);
    }
    function resumeOnReturn() {
      if (!resumeAfterReturn) return;
      resumeAfterReturn = false;
      bgm.play().then(function () { setPlaying(true); }).catch(function () {});
    }

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) pauseForLeave(); else resumeOnReturn();
    });
    window.addEventListener("pagehide", pauseForLeave);
    window.addEventListener("pageshow", function (e) { if (e.persisted) resumeOnReturn(); });
    document.addEventListener("freeze", pauseForLeave);

    // 保險：有些瀏覽器（含 LINE）不會可靠地發出事件，改用定時檢查
    setInterval(function () {
      if (document.visibilityState === "hidden" && !bgm.paused) pauseForLeave();
    }, 500);

    toggle.addEventListener("click", function () {
      if (bgm.paused) {
        bgm.play().then(function () { setPlaying(true); }).catch(function () {});
      } else {
        bgm.pause(); setPlaying(false);
      }
    });
  }

  // 偵測 LINE 內建瀏覽器：無法下載檔案，提示賓客改用預設瀏覽器
  const lineHint = document.getElementById("lineHint");
  if (lineHint && /Line\//i.test(navigator.userAgent)) lineHint.hidden = false;

  const calBtn = document.getElementById("addCalendar");
  if (calBtn) {
    const d = calBtn.dataset;
    // 台灣時間 (+08:00) 轉成 UTC，格式 20271111T033000Z，各種行事曆都能正確讀取
    const toUtc = function (s) {
      return new Date(s + ":00+08:00").toISOString().replace(/[-:]|\.\d{3}/g, "");
    };

    // 備案：Google 日曆連結（LINE 內建瀏覽器無法下載檔案時使用）
    const gcal = document.getElementById("addGoogleCalendar");
    if (gcal) {
      gcal.href = "https://calendar.google.com/calendar/render?action=TEMPLATE" +
        "&text=" + encodeURIComponent(d.title) +
        "&dates=" + toUtc(d.start) + "/" + toUtc(d.end) +
        "&location=" + encodeURIComponent(d.location);
    }

    calBtn.addEventListener("click", function () {
      const ics = [
        "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Wedding Invitation//ZH",
        "BEGIN:VEVENT",
        "UID:wedding-" + toUtc(d.start) + "@invitation",
        "DTSTAMP:" + new Date().toISOString().replace(/[-:]|\.\d{3}/g, ""),
        "DTSTART:" + toUtc(d.start),
        "DTEND:" + toUtc(d.end),
        "SUMMARY:" + d.title,
        "LOCATION:" + d.location,
        "BEGIN:VALARM", "TRIGGER:-P1D", "ACTION:DISPLAY", "DESCRIPTION:明天是婚禮喜宴", "END:VALARM",
        "END:VEVENT", "END:VCALENDAR"
      ].join("\r\n");
      const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url; a.download = "wedding.ics";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    });
  }
});
/* =================================
   10. 信封：翻蓋打開、照片升起
================================= */
document.addEventListener("DOMContentLoaded", function () {
  const scene = document.querySelector(".envelope-scene");
  if (!scene) return;

  scene.classList.add("env-ready");   // 有 JS 才進入「先隱藏、再動畫」的狀態

  if (!("IntersectionObserver" in window)) {
    scene.classList.add("is-in");
    return;
  }
  const io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) { scene.classList.add("is-in"); io.disconnect(); }
    });
  }, { threshold: 0.35 });
  io.observe(scene);
});


/* =========================================================
   視覺改版互動：花瓣、滑動揭示
========================================================= */
(function () {
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const colors = ["#8c3a3a", "#a84d4d", "#c0675d", "#e4cfb4", "#f3e6d3", "#d9bb7e"];

  // 花瓣從 (x, y) 往四周飄散
  window.v2Petals = function (x, y, n) {
    if (reduce) return;
    n = n || 14;
    for (let i = 0; i < n; i++) {
      const p = document.createElement("span");
      p.className = "petal";
      const ang = Math.random() * Math.PI * 2, dist = 70 + Math.random() * 130;
      p.style.left = x + "px";
      p.style.top = y + "px";
      p.style.background = colors[i % colors.length];
      p.style.setProperty("--dx", Math.cos(ang) * dist + "px");
      p.style.setProperty("--dy", Math.sin(ang) * dist * 0.7 + 60 + Math.random() * 80 + "px");
      p.style.setProperty("--rot", (Math.random() * 540 - 270) + "deg");
      p.style.setProperty("--t", (1.4 + Math.random() * 0.9) + "s");
      document.body.appendChild(p);
      setTimeout(function () { p.remove(); }, 2600);
    }
  };

  document.addEventListener("DOMContentLoaded", function () {
    // 點囍字、點「欣然赴約」撒花
    document.addEventListener("click", function (e) {
      const t = e.target.closest(".footer-xi, .invite-parents i, .xi-hint, #attendButton");
      if (t) window.v2Petals(e.clientX, e.clientY, 16);
    });

    // 滑動揭示：捲動到才依序淡入
    const sel = ".couple-photo-heading,.envelope-scene,.invite-parents,.details-heading,.detail-card,.schedule-actions,.countdown-heading,.countdown,.album-heading,.rsvp-heading,.rsvp-choice";
    const items = Array.prototype.slice.call(document.querySelectorAll(sel));

    // 邀請文：一行一行浮現
    const lineEls = [];
    const it = document.querySelector(".invite-text");
    if (it) {
      const lines = it.innerHTML.split(/<br\s*\/?>/i).map(function (t) { return t.trim(); }).filter(Boolean);
      it.innerHTML = lines.map(function (t) { return '<span class="v2-line">' + t + "</span>"; }).join("");
      it.querySelectorAll(".v2-line").forEach(function (el) { lineEls.push(el); });
    }

    // 倒數：秒、分數字變動時跳一下
    ["seconds", "minutes", "hours"].forEach(function (id) {
      const el = document.getElementById(id);
      if (!el || reduce) return;
      let last = el.textContent;
      new MutationObserver(function () {
        if (el.textContent === last) return;
        last = el.textContent;
        el.classList.remove("tick"); void el.offsetWidth; el.classList.add("tick");
      }).observe(el, { childList: true, characterData: true, subtree: true });
    });

    if (!("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("v2-in"); io.unobserve(en.target); }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
    items.forEach(function (el, i) {
      el.classList.add("v2-rev");
      el.style.transitionDelay = (i % 3) * 0.12 + "s";
      io.observe(el);
    });
    lineEls.forEach(function (el, i) {
      el.classList.add("v2-rev");
      el.style.transitionDelay = i * 0.3 + "s";
      io.observe(el);
    });
  });
})();


/* =========================================================
   新互動：彩蛋（連點囍字三次）、倒數歸零、相本愛心
========================================================= */
(function () {
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---- 愛心從 (x, y) 飄起 ----
  function hearts(x, y, n) {
    if (reduce) return;
    for (let i = 0; i < n; i++) {
      const h = document.createElement("span");
      h.className = "heart";
      h.textContent = "♥";
      h.style.left = x + (Math.random() * 30 - 15) + "px";
      h.style.top = y + "px";
      h.style.fontSize = 16 + Math.random() * 14 + "px";
      h.style.color = ["#c0575a", "#d9787a", "#a84d4d", "#e8a0a0"][i % 4];
      h.style.setProperty("--dx", Math.random() * 90 - 45 + "px");
      h.style.setProperty("--dy", -(90 + Math.random() * 110) + "px");
      h.style.setProperty("--rot", Math.random() * 60 - 30 + "deg");
      h.style.setProperty("--t", 1.2 + Math.random() * 0.8 + "s");
      document.body.appendChild(h);
      setTimeout(function () { h.remove(); }, 2300);
    }
  }

  window.v2Hearts = hearts;

  // ---- 花瓣雨（從畫面上方落下）----
  function rain(times) {
    if (reduce || !window.v2Petals) return;
    const colors = ["#8c3a3a", "#a84d4d", "#c0675d", "#e4cfb4", "#d9bb7e"];
    let k = 0;
    const timer = setInterval(function () {
      for (let i = 0; i < 6; i++) {
        const p = document.createElement("span");
        p.className = "petal fall";
        p.style.left = Math.random() * 100 + "vw";
        p.style.background = colors[(k + i) % colors.length];
        p.style.setProperty("--dx", Math.random() * 120 - 60 + "px");
        p.style.setProperty("--rot", Math.random() * 720 - 360 + "deg");
        p.style.setProperty("--t", 3.5 + Math.random() * 2 + "s");
        document.body.appendChild(p);
        setTimeout(function () { p.remove(); }, 6000);
      }
      if (++k >= times) clearInterval(timer);
    }, 260);
  }

  document.addEventListener("DOMContentLoaded", function () {

    // ---- 相本：點照片飄愛心（滑動翻頁時不觸發）----
    let downX = 0, downY = 0;
    document.addEventListener("pointerdown", function (e) { downX = e.clientX; downY = e.clientY; }, true);
    document.addEventListener("click", function (e) {
      if (!e.target.closest || !e.target.closest("#book img.photo")) return;
      if (Math.abs(e.clientX - downX) > 10 || Math.abs(e.clientY - downY) > 10) return;
      hearts(e.clientX, e.clientY, 7);
    }, true);
    // 放大檢視時：連點兩下送一大串愛心
    const vImg = document.getElementById("viewerImage");
    if (vImg) vImg.addEventListener("dblclick", function (e) { hearts(e.clientX, e.clientY, 14); });

    // ---- 彩蛋：連點囍字三次（含提示鈕進度）----
    let taps = [];
    const xiBtn = document.getElementById("xiHint");
    const xiTxt = xiBtn && xiBtn.querySelector(".xi-hint-text");
    const xiDots = xiBtn ? xiBtn.querySelectorAll(".xi-dots i") : [];
    const xiEl = document.querySelector(".footer-xi");
    const xiDefault = xiTxt ? xiTxt.textContent : "";
    let xiTimer = 0;
    function xiUpdate(n) {
      if (!xiBtn) return;
      xiBtn.setAttribute("data-n", n);
      xiDots.forEach(function (d, i) { d.classList.toggle("on", i < n); });
      xiTxt.textContent = n === 1 ? "再按 2 下" : n === 2 ? "再 1 下就好！" : n === 3 ? "彩蛋解鎖 ♡" : xiDefault;
      clearTimeout(xiTimer);
      if (n > 0) xiTimer = setTimeout(function () { xiUpdate(0); }, n === 3 ? 2600 : 1300);
    }
    document.addEventListener("click", function (e) {
      if (!e.target.closest || !e.target.closest(".footer-xi, .invite-parents i, .xi-hint")) return;
      const now = Date.now();
      taps = taps.filter(function (t) { return now - t < 1200; });
      taps.push(now);
      if (xiEl && e.target.closest(".footer-xi, .xi-hint")) {
        xiEl.classList.remove("xi-bump"); void xiEl.offsetWidth; xiEl.classList.add("xi-bump");
        xiUpdate(Math.min(taps.length, 3));
      }
      if (navigator.vibrate) navigator.vibrate(taps.length >= 3 ? [30, 40, 60] : 12);
      if (taps.length < 3) return;
      taps = [];
      if (document.querySelector(".egg")) return;
      const d = document.createElement("div");
      d.className = "egg";
      d.innerHTML = '<div class="egg-card"><em>囍</em><p>被你發現了！</p><span>謝謝你把喜帖看到這裡<br>願你也被滿滿的幸福包圍 ♡</span></div>';
      d.addEventListener("click", function () { d.remove(); });
      document.body.appendChild(d);
      if (window.v2Petals) window.v2Petals(window.innerWidth / 2, window.innerHeight / 2, 30);
      rain(10);
      setTimeout(function () { d.remove(); }, 5000);
    });

    // ---- 倒數歸零：婚禮當天變成慶祝畫面 ----
    const section = document.getElementById("countdown");
    const heading = section && section.querySelector(".countdown-heading");
    if (section && heading) {
      const target = new Date(2027, 10, 11, 12, 0, 0).getTime();
      let state = "";
      let rained = false;
      const note = document.createElement("p");
      note.className = "countdown-note";
      section.appendChild(note);

      const io = "IntersectionObserver" in window ? new IntersectionObserver(function (en) {
        if (en[0].isIntersecting && state === "day" && !rained) { rained = true; rain(16); }
      }, { threshold: 0.3 }) : null;
      if (io) io.observe(section);

      function check() {
        const now = Date.now();
        const st = now < target ? "before" : (now < target + 864e5 ? "day" : "after");
        if (st === state) return;
        state = st;
        if (st === "before") return;
        section.classList.add("is-day");
        if (st === "day") {
          heading.innerHTML = "就是今天<br><span>Today Is The Day</span>";
          note.textContent = "今天，我們結婚了 ♡ 期待與你相見";
        } else {
          heading.innerHTML = "感謝你的祝福<br><span>Thank You For Celebrating</span>";
          note.textContent = "婚禮圓滿完成，謝謝你一路的陪伴 ♡";
        }
      }
      check();
      setInterval(check, 1000);
    }
  });
})();


/* =========================================================
   v5 互動：首頁信封 3D 傾斜、內頁信封點擊、分享愛心、閱讀進度線
========================================================= */
(function () {
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };

  document.addEventListener("DOMContentLoaded", function () {

    // ---- 首頁信封：滑鼠／手指／手機傾斜時，信封跟著轉動 ----
    const env = document.getElementById("openInvitation");
    const hero = document.getElementById("home");
    if (env && hero && !reduce) {
      let raf = 0, lastPtr = 0;
      const setTilt = function (nx, ny) {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(function () {
          env.style.setProperty("--rx", (-ny * 9).toFixed(2) + "deg");
          env.style.setProperty("--ry", (nx * 12).toFixed(2) + "deg");
          env.style.setProperty("--sx", (-nx * 14).toFixed(1) + "px");
        });
      };
      const fromPointer = function (e) {
        if (env.classList.contains("is-open")) return;
        lastPtr = Date.now();
        const r = hero.getBoundingClientRect();
        setTilt(clamp(((e.clientX - r.left) / r.width - 0.5) * 2, -1, 1),
                clamp(((e.clientY - r.top) / r.height - 0.5) * 2, -1, 1));
      };
      hero.addEventListener("pointermove", fromPointer);
      hero.addEventListener("pointerdown", fromPointer);
      hero.addEventListener("pointerleave", function () { setTilt(0, 0); });
      hero.addEventListener("pointerup", function (e) {
        if (e.pointerType === "touch") setTimeout(function () { setTilt(0, 0); }, 500);
      });
      // 手機傾斜感應（iOS 需授權的就略過，不跳出詢問）
      if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission !== "function") {
        window.addEventListener("deviceorientation", function (e) {
          if (e.gamma == null || e.beta == null) return;
          if (env.classList.contains("is-open") || Date.now() - lastPtr < 1500) return;
          setTilt(clamp(e.gamma / 25, -1, 1), clamp((e.beta - 45) / 25, -1, 1));
        });
      }
    }

    // ---- 內頁信封：點照片或封泥 → 彈一下＋飄愛心 ----
    const scene = document.querySelector(".envelope-scene");
    if (scene) {
      scene.addEventListener("click", function (e) {
        const photo = e.target.closest(".couple-photo");
        const seal = e.target.closest(".envelope-seal");
        const t = photo || seal;
        if (!t) return;
        t.classList.remove("pop"); void t.offsetWidth; t.classList.add("pop");
        if (window.v2Hearts) window.v2Hearts(e.clientX, e.clientY, photo ? 8 : 12);
        if (navigator.vibrate) navigator.vibrate(10);
      });
    }

    // ---- 頁面頂端閱讀進度金線（只在喜帖內頁出現）----
    const content = document.getElementById("invitationContent");
    if (content) {
      const bar = document.createElement("div");
      bar.className = "scroll-progress";
      bar.setAttribute("aria-hidden", "true");
      document.body.appendChild(bar);
      let ticking = false;
      const update = function () {
        ticking = false;
        const shown = getComputedStyle(content).display !== "none";
        const max = document.documentElement.scrollHeight - window.innerHeight;
        if (!shown || max <= 0) { bar.classList.remove("on"); return; }
        bar.style.setProperty("--p", clamp(window.scrollY / max, 0, 1).toFixed(4));
        bar.classList.add("on");
      };
      window.addEventListener("scroll", function () {
        if (!ticking) { ticking = true; requestAnimationFrame(update); }
      }, { passive: true });
      window.addEventListener("resize", update);
    }
  });
})();

 

/* =========================================
   RSVP：出席人數與餐點分配
========================================= */

/*document.addEventListener("DOMContentLoaded", function () {

  const attendCount = document.getElementById("attendCount");
  const customCount = document.getElementById("customCount");

  const meatMinus = document.getElementById("meatMinus");
  const meatPlus = document.getElementById("meatPlus");
  const vegetarianMinus = document.getElementById("vegetarianMinus");
  const vegetarianPlus = document.getElementById("vegetarianPlus");

  const meatCountDisplay = document.getElementById("meatCount");
  const vegetarianCountDisplay = document.getElementById("vegetarianCount");
  const dietTotal = document.getElementById("dietTotal");
  const requiredDietTotal = document.getElementById("requiredDietTotal");
  const dietMessage = document.getElementById("dietMessage");

  // 確認必要元素存在
  if (
    !attendCount || !customCount ||
    !meatMinus || !meatPlus ||
    !vegetarianMinus || !vegetarianPlus ||
    !meatCountDisplay || !vegetarianCountDisplay ||
    !dietTotal || !requiredDietTotal || !dietMessage
  ) {
    console.error("RSVP 餐點分配所需的 HTML 元素不完整");
    return;
  }

  let meatValue = 0;
  let vegetarianValue = 0;


  // 取得實際出席人數
  function getRequiredCount() {

    if (attendCount.value === "custom") {

      const number = Number(customCount.value);

      if (!Number.isInteger(number) || number < 4) {
        return 0;
      }

      return number;
    }

    return Number(attendCount.value) || 0;
  }


  // 更新餐點畫面
  function updateDietCounters() {

    const required = getRequiredCount();
    const total = meatValue + vegetarianValue;

    meatCountDisplay.textContent = meatValue;
    vegetarianCountDisplay.textContent = vegetarianValue;

    dietTotal.textContent = total;
    requiredDietTotal.textContent = required;

    if (required === 0) {

      dietMessage.textContent = "請先選擇正確的出席人數。";
      dietMessage.style.color = "#a87955";

    } else {

      dietMessage.textContent = "餐點人數分配完成！";
      dietMessage.style.color = "#66836b";

    }

    // 依照可轉換的人數控制按鈕
    meatPlus.disabled = vegetarianValue <= 0;
    meatMinus.disabled = meatValue <= 0;

    vegetarianPlus.disabled = meatValue <= 0;
    vegetarianMinus.disabled = vegetarianValue <= 0;
  }


  // 出席人數改變時，保留合理的素食人數
  function resetDietAllocation() {

    const required = getRequiredCount();

    vegetarianValue = Math.min(vegetarianValue, required);
    meatValue = required - vegetarianValue;

    updateDietCounters();
  }


  // 葷食增加：一位素食轉成葷食
  meatPlus.addEventListener("click", function () {

    if (vegetarianValue > 0) {
      meatValue++;
      vegetarianValue--;
      updateDietCounters();
    }

  });


  // 葷食減少：一位葷食轉成素食
  meatMinus.addEventListener("click", function () {

    if (meatValue > 0) {
      meatValue--;
      vegetarianValue++;
      updateDietCounters();
    }

  });


  // 素食增加：一位葷食轉成素食
  vegetarianPlus.addEventListener("click", function () {

    if (meatValue > 0) {
      meatValue--;
      vegetarianValue++;
      updateDietCounters();
    }

  });


  // 素食減少：一位素食轉成葷食
  vegetarianMinus.addEventListener("click", function () {

    if (vegetarianValue > 0) {
      vegetarianValue--;
      meatValue++;
      updateDietCounters();
    }

  });


  // 選擇出席人數
  attendCount.addEventListener("change", function () {

    if (attendCount.value === "custom") {

      customCount.style.display = "block";
      customCount.required = true;

    } else {

      customCount.style.display = "none";
      customCount.required = false;
      customCount.value = "";

    }

    resetDietAllocation();

  });


  // 自行輸入人數時同步更新
  customCount.addEventListener("input", function () {
    resetDietAllocation();
  });


  // 初始顯示
  resetDietAllocation();

});*/


/* =================================
   11. 飄落花瓣（背景裝飾）
================================= */
document.addEventListener("DOMContentLoaded", function () {

  const box = document.getElementById("petals");
  if (!box) return;

  const count = window.innerWidth < 600 ? 9 : 16;

  for (let i = 0; i < count; i++) {

    const petal = document.createElement("i");
    petal.className = "bgp";

    petal.style.left = (Math.random() * 100).toFixed(1) + "%";
    petal.style.setProperty("--s", (8 + Math.random() * 9).toFixed(1) + "px");
    petal.style.setProperty("--d", (14 + Math.random() * 12).toFixed(1) + "s");
    petal.style.setProperty("--delay", (-Math.random() * 24).toFixed(1) + "s");
    petal.style.setProperty("--x", (Math.random() * 120 - 60).toFixed(0) + "px");

    box.appendChild(petal);
  }
});


/* =================================
   12. 開帖小問答（確認賓客有看過信封）
   兩題都答對才進入喜帖；答錯會回到信封，可再看一次。
   題目只能出在「信封封面看得到」的內容（姓名、日期）。
   想改題目，改下面的 QUIZ 即可：
   q＝題目、right＝正確答案、wrong＝錯誤答案
================================= */
(function () {

  const QUIZ = [
    {
      q: "婚禮是幾月幾號呢？",
      right: "11 月 11 日",
      wrong: "12 月 11 日"
    },
    {
      q: "新郎與新娘分別姓什麼？",
      right: "新郎姓王\n新娘姓徐",
      wrong: "新郎姓李\n新娘姓陳"
    }
  ];

  const MSG_RIGHT = "答對了 ♡";
  const MSG_WRONG = "好像不太對喔，再回信封上看看吧 ♡";

  const STORE_KEY = "weddingQuizDone";

  function alreadyDone() {
    try {
      if (/[?&]quiz=1/.test(location.search)) return false;   // 網址加 ?quiz=1 可重玩
      return localStorage.getItem(STORE_KEY) === "1";
    } catch (e) { return false; }
  }

  function markDone() {
    try { localStorage.setItem(STORE_KEY, "1"); } catch (e) { /* 忽略 */ }
  }

  window.weddingQuiz = function (done, retry) {

    if (alreadyDone() || !QUIZ.length) { done(); return; }

    const box = document.createElement("div");
    box.className = "quiz";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    document.body.appendChild(box);

    let index = 0;

    function close(next) {
      box.classList.add("leaving");
      setTimeout(function () { box.remove(); next(); }, 450);
    }

    function pass() {
      markDone();
      close(done);
    }

    function skipLink() {
      const a = document.createElement("button");
      a.type = "button";
      a.className = "quiz-skip";
      a.textContent = "直接進入喜帖 →";
      a.addEventListener("click", pass);
      return a;
    }

    function showQuestion() {

      const item = QUIZ[index];
      const options = [
        { text: item.right, ok: true },
        { text: item.wrong, ok: false }
      ];
      if (Math.random() < 0.5) options.reverse();

      box.replaceChildren();

      const card = document.createElement("div");
      card.className = "quiz-card";
      card.innerHTML =
        '<p class="quiz-eyebrow">SMALL QUIZ · ' + (index + 1) + ' / ' + QUIZ.length + '</p>' +
        '<h2 class="quiz-q"></h2>' +
        '<div class="quiz-options"></div>' +
        '<p class="quiz-feedback" aria-live="polite"></p>';
      card.querySelector(".quiz-q").textContent = item.q;

      const list = card.querySelector(".quiz-options");
      const feedback = card.querySelector(".quiz-feedback");
      let answered = false;

      options.forEach(function (opt) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "quiz-option";
        b.textContent = opt.text;

        b.addEventListener("click", function () {

          if (answered) return;
          answered = true;

          list.querySelectorAll(".quiz-option").forEach(function (el) {
            el.disabled = true;
          });
          b.classList.add(opt.ok ? "is-right" : "is-wrong", "is-picked");
          feedback.textContent = opt.ok ? MSG_RIGHT : MSG_WRONG;

          if (opt.ok) {

            if (window.v2Petals) {
              const r = b.getBoundingClientRect();
              window.v2Petals(r.left + r.width / 2, r.top + r.height / 2, 10);
            }

            setTimeout(function () {
              index++;
              if (index < QUIZ.length) showQuestion(); else pass();
            }, 1100);

          } else {

            // 答錯：回到原本的信封
            setTimeout(function () { close(retry || done); }, 1800);
          }
        });

        list.appendChild(b);
      });

      box.appendChild(card);
      box.appendChild(skipLink());
    }

    showQuestion();
  };

})();
