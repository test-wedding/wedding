
/* =========================================
   01. Supabase 基本設定
========================================= */

// 請沿用你目前 rsvp.js 裡的 Supabase 設定
const SUPABASE_URL = "https://nibekqzvfatdstrdfvrf.supabase.co/";
const SUPABASE_KEY = "sb_publishable_8SzmSfZHVUI-oboe1XOXpA_NHIMLDUg";

// 從網址取得目前婚禮 ID
const urlParams = new URLSearchParams(window.location.search);
const WEDDING_ID = urlParams.get("wedding_id");


/* =========================================
   02. 頁面元素
========================================= */

const guestNameInput = document.getElementById("guestName");
const lookupButton = document.getElementById("lookupButton");
const lookupMessage = document.getElementById("lookupMessage");

const lookupResult = document.getElementById("lookupResult");
const groupGuestList = document.getElementById("groupGuestList");

const floorViewport = document.getElementById("floorViewport");
const floorCanvas = document.getElementById("floorCanvas");

const focusMyTableButton = document.getElementById("focusMyTableButton");
const zoomInButton = document.getElementById("zoomInButton");
const zoomOutButton = document.getElementById("zoomOutButton");
const resetMapButton = document.getElementById("resetMapButton");
const zoomLabel = document.getElementById("zoomLabel");


/* =========================================
   03. 查詢資料與地圖狀態
========================================= */

let lookupData = null;
let myTableIds = [];
let companionTableIds = [];

let mapScale = 1;
let mapX = 0;
let mapY = 0;

let isDraggingMap = false;
let dragStartX = 0;
let dragStartY = 0;
let startMapX = 0;
let startMapY = 0;

let activePointers = new Map();
let pinchStartDistance = 0;
let pinchStartScale = 1;


/* =========================================
   04. 共用工具
========================================= */

function showMessage(message, type = "error") {
  lookupMessage.textContent = message;

  lookupMessage.style.color =
    type === "success" ? "#66836B" : "#873E3D";
}

function getTableLabel(guest, tables) {

  if (!guest.table_id) {
    return "尚未安排";
  }

  const matchedTable = (tables || []).find(function(table) {
    return table.id === guest.table_id;
  });

  if (!matchedTable) {
    return "尚未安排";
  }

  if (matchedTable.table_name) {
    return matchedTable.table_name;
  }

  return `第 ${matchedTable.table_number} 桌`;
}



/* =========================================
   05. 呼叫 Edge Function 查詢
========================================= */

async function lookupSeats() {

  const guestName = guestNameInput.value.trim();

  if (!guestName) {
    showMessage("請先輸入您的姓名");
    guestNameInput.focus();
    return;
  }

  if (!WEDDING_ID) {
    showMessage("查詢連結缺少婚禮資料，請聯絡新人");
    return;
  }

  if (
    SUPABASE_URL.includes("請填入") ||
    SUPABASE_KEY.includes("請填入")
  ) {
    showMessage("請先完成 Supabase 設定");
    return;
  }

  lookupButton.disabled = true;
  lookupButton.textContent = "查詢中...";

  lookupResult.hidden = true;
  showMessage("");

  try {

    const response = await fetch(
      `${SUPABASE_URL.replace(/\/+$/, "")}/functions/v1/seat-lookup`,
      {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
          "apikey": SUPABASE_KEY,
          "Authorization": `Bearer ${SUPABASE_KEY}`
        },

        body: JSON.stringify({
          wedding_id: WEDDING_ID,
          name: guestName
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.message || "目前無法查詢座位，請稍後再試"
      );
    }

    if (data.status === "not_found") {
      showMessage("查無此姓名，請確認姓名是否正確");
      return;
    }

    if (data.status === "ambiguous") {
      showMessage("這個姓名有重複資料，請聯絡新人協助確認");
      return;
    }

    if (data.status !== "success") {
      showMessage(data.message || "查詢失敗，請稍後再試");
      return;
    }

    lookupData = data;

    renderGroupGuests(
  data.guests || [],
  data.tables || []
);

renderFloorMap(
  data.tables || [],
  data.floor_items || []
);

    lookupResult.hidden = false;

    resetMapView();

    showMessage("已找到您的座位資料", "success");

    lookupResult.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

  } catch (error) {

    console.error("座位查詢錯誤：", error);

    showMessage(
      error.message || "查詢服務暫時無法使用，請稍後再試"
    );

  } finally {

    lookupButton.disabled = false;
    lookupButton.textContent = "查詢我的座位";

  }
}


/* =========================================
   06. 顯示同行親友
========================================= */

function renderGroupGuests(guests, tables) {

  groupGuestList.innerHTML = "";
  myTableIds = [];
  companionTableIds = [];

  if (!guests.length) {
    groupGuestList.textContent = "目前沒有同行親友資料";
    return;
  }

  const searchedName = guestNameInput.value.trim().toLowerCase();
  const myself = guests.find(guest =>
    String(guest.name || "").trim().toLowerCase() === searchedName
  );

  guests.forEach(guest => {

    const card = document.createElement("div");
    const isMyself = guest === myself;

    card.className = isMyself
      ? "group-guest-card myself"
      : "group-guest-card";

    const name = document.createElement("span");
    name.className = "group-guest-name";
    name.textContent = guest.name || "未命名";

    if (isMyself) {
      const label = document.createElement("span");
      label.className = "group-guest-label";
      label.textContent = "您本人";
      name.appendChild(label);
    }

    const table = document.createElement("span");
    table.className = "group-guest-table";
    table.textContent = getTableLabel(guest, tables);

    card.appendChild(name);
    card.appendChild(table);
    groupGuestList.appendChild(card);

    if (guest.table_id) {
      const target = isMyself ? myTableIds : companionTableIds;
      if (!target.includes(guest.table_id)) target.push(guest.table_id);
    }

  });

  // 若查詢名稱無法在回傳清單中精確對應，仍可使用同行親友桌位作為地圖定位備援。
  if (!myTableIds.length && companionTableIds.length) {
    myTableIds = [...companionTableIds];
    companionTableIds = [];
  }

}


/* =========================================
   07. 繪製婚宴場地圖
========================================= */

function renderFloorMap(tables, floorItems) {

  floorCanvas.innerHTML = "";
  if (lookupData && lookupData.floor_bg && lookupData.floor_bg.url) {
    const bg = document.createElement("img");
    bg.src = lookupData.floor_bg.url;
    bg.alt = "婚宴場地底圖";
    bg.style.position = "absolute";
    bg.style.top = "0";
    bg.style.left = "0";
    bg.style.transformOrigin = "top left";
    bg.style.pointerEvents = "none";
    bg.style.zIndex = "0";
    bg.style.opacity = String((Number(lookupData.floor_bg.opacity) || 45) / 100);
    const s = (Number(lookupData.floor_bg.scale) || 100) / 100;
    const x = Number(lookupData.floor_bg.x) || 0;
    const y = Number(lookupData.floor_bg.y) || 0;
    bg.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
    floorCanvas.appendChild(bg);
  }

  // 重設畫布高度，避免沿用上次查詢的高度
  floorCanvas.style.height = "900px";

  // =========================================
  // 1. 繪製所有桌位
  // =========================================

  tables.forEach(table => {

    const tableElement = document.createElement("div");

    const isMyTable = myTableIds.includes(table.id);
    const isCompanionTable = companionTableIds.includes(table.id);

    tableElement.className = "map-table";
    if (isMyTable) tableElement.classList.add("my-table");
    else if (isCompanionTable) tableElement.classList.add("companion-table");

    const tableSize = Math.min(300, Math.max(60, Math.round(Number(table.size)) || 120));

    tableElement.style.left = `${Number(table.pos_x) || 0}px`;
    tableElement.style.top = `${Number(table.pos_y) || 0}px`;
    tableElement.style.width = `${tableSize}px`;
    tableElement.style.height = `${tableSize}px`;
    tableElement.style.fontSize = `${tableSize / 120}em`;

    const number = document.createElement("span");
    number.className = "map-table-number";

    number.textContent =
      table.table_name ||
      (
        table.table_number !== null &&
        table.table_number !== undefined
          ? `第 ${table.table_number} 桌`
          : "桌位"
      );

    const name = document.createElement("span");
    name.className = "map-table-name";
    name.textContent = "";

    tableElement.appendChild(number);
    tableElement.appendChild(name);

    floorCanvas.appendChild(tableElement);

  });


  // =========================================
  // 2. 繪製舞台、入口、通道
  // =========================================

  floorItems.forEach(item => {

    const element = document.createElement("div");

    element.style.left = `${Number(item.pos_x) || 0}px`;
    element.style.top = `${Number(item.pos_y) || 0}px`;

    if (item.item_type === "stage") {

      element.className = "map-stage";
      element.style.width = `${Number(item.width) || 300}px`;
      element.style.height = `${Number(item.height) || 85}px`;
      element.textContent = item.label || "婚禮舞台";

    } else if (item.item_type === "entrance") {

      element.className = "map-entrance";
      element.style.width = `${Number(item.width) || 110}px`;
      element.style.height = `${Number(item.height) || 55}px`;
      element.textContent = item.label || "入口";

    } else if (item.item_type === "aisle") {

      element.className = "map-aisle";

      const aisleLength = Number(item.width) || 260;
      const isVertical = item.is_vertical === true;

      element.textContent = item.label || "通道";

      element.classList.toggle("is-vertical", isVertical);

      if (Number(item.height) > 0) {

        // 新資料：width／height 就是實際顯示的寬高
        const w = Number(item.width) || aisleLength;
        const h = Number(item.height);

        element.classList.toggle("is-vertical", h > w);
        element.style.width = `${w}px`;
        element.style.height = `${h}px`;

      } else {

        element.style.width = isVertical
          ? "28px"
          : `${aisleLength}px`;

        element.style.height = isVertical
          ? `${aisleLength}px`
          : "28px";

      }

    } else {

      return;

    }

    floorCanvas.appendChild(element);

  });


  // =========================================
  // 3. 依照所有物件位置自動延伸畫布
  // =========================================

  let bottom = 0;

  floorCanvas.querySelectorAll(
    ".map-table, .map-stage, .map-entrance, .map-aisle"
  ).forEach(function(element) {

    bottom = Math.max(
      bottom,
      element.offsetTop + element.offsetHeight
    );

  });

  const contentHeight = Math.ceil(
    (bottom + 80) / 10
  ) * 10;

  const canvasHeight = Math.max(900, contentHeight);

  floorCanvas.style.height = canvasHeight + "px";

}


/* =========================================
   08. 更新地圖位置與縮放
========================================= */

function updateMapTransform() {

  floorCanvas.style.transform =
    `translate(${mapX}px, ${mapY}px) scale(${mapScale})`;

  zoomLabel.textContent =
    `${Math.round(mapScale * 100)}%`;

}


function setMapScale(newScale) {

  const oldScale = mapScale;

  mapScale = Math.min(2, Math.max(0.35, newScale));

  const centerX = floorViewport.clientWidth / 2;
  const centerY = floorViewport.clientHeight / 2;

  mapX = centerX - (centerX - mapX) * (mapScale / oldScale);
  mapY = centerY - (centerY - mapY) * (mapScale / oldScale);

  updateMapTransform();

}


function resetMapView() {

  const viewportWidth = floorViewport.clientWidth;
  const viewportHeight = floorViewport.clientHeight;

  const canvasWidth = 1200;
  const canvasHeight = floorCanvas.offsetHeight || 900;

  const fitScale = Math.min(
    viewportWidth / canvasWidth,
    viewportHeight / canvasHeight,
    1
  );

  mapScale = Math.max(0.35, fitScale);

  mapX = (viewportWidth - canvasWidth * mapScale) / 2;
  mapY = (viewportHeight - canvasHeight * mapScale) / 2;

  updateMapTransform();

}


/* =========================================
   09. 前往同行親友桌位
========================================= */

function focusMyTable() {

  if (!myTableIds.length) {
    showMessage("目前同行親友尚未安排桌位");
    return;
  }

  const targetTable = lookupData.tables.find(table =>
    table.id === myTableIds[0]
  );

  if (!targetTable) {
    showMessage("找不到桌位資料");
    return;
  }

  const targetHalf = (Math.round(Number(targetTable.size)) || 120) / 2;
  const tableCenterX = (Number(targetTable.pos_x) || 0) + targetHalf;
  const tableCenterY = (Number(targetTable.pos_y) || 0) + targetHalf;

  mapScale = Math.max(mapScale, 0.8);

  mapX = floorViewport.clientWidth / 2 - tableCenterX * mapScale;
  mapY = floorViewport.clientHeight / 2 - tableCenterY * mapScale;

  updateMapTransform();

}


/* =========================================
   10. 滑鼠拖曳地圖
========================================= */

floorViewport.addEventListener("pointerdown", event => {

  activePointers.set(event.pointerId, {
    x: event.clientX,
    y: event.clientY
  });

  floorViewport.setPointerCapture(event.pointerId);

  if (activePointers.size === 1) {

    isDraggingMap = true;

    dragStartX = event.clientX;
    dragStartY = event.clientY;

    startMapX = mapX;
    startMapY = mapY;

  } else if (activePointers.size === 2) {

    const points = [...activePointers.values()];

    pinchStartDistance = Math.hypot(
      points[0].x - points[1].x,
      points[0].y - points[1].y
    );

    pinchStartScale = mapScale;

    isDraggingMap = false;

  }

});


floorViewport.addEventListener("pointermove", event => {

  if (!activePointers.has(event.pointerId)) return;

  activePointers.set(event.pointerId, {
    x: event.clientX,
    y: event.clientY
  });

  if (activePointers.size === 2) {

    const points = [...activePointers.values()];

    const distance = Math.hypot(
      points[0].x - points[1].x,
      points[0].y - points[1].y
    );

    if (pinchStartDistance > 0) {
      setMapScale(
        pinchStartScale * distance / pinchStartDistance
      );
    }

    return;

  }

  if (!isDraggingMap) return;

  mapX = startMapX + event.clientX - dragStartX;
  mapY = startMapY + event.clientY - dragStartY;

  updateMapTransform();

});


function endMapPointer(event) {

  activePointers.delete(event.pointerId);

  if (activePointers.size === 0) {
    isDraggingMap = false;
    pinchStartDistance = 0;
  }

}


floorViewport.addEventListener("pointerup", endMapPointer);
floorViewport.addEventListener("pointercancel", endMapPointer);


/* =========================================
   11. 滑鼠滾輪縮放
========================================= */

floorViewport.addEventListener("wheel", event => {

  event.preventDefault();

  const direction = event.deltaY < 0 ? 1 : -1;

  setMapScale(mapScale + direction * 0.1);

}, { passive: false });


/* =========================================
   12. 按鈕事件
========================================= */

lookupButton.addEventListener("click", lookupSeats);

guestNameInput.addEventListener("keydown", event => {

  if (event.key === "Enter") {
    lookupSeats();
  }

});

zoomInButton.addEventListener("click", () => {
  setMapScale(mapScale + 0.15);
});

zoomOutButton.addEventListener("click", () => {
  setMapScale(mapScale - 0.15);
});

resetMapButton.addEventListener("click", resetMapView);

focusMyTableButton.addEventListener("click", focusMyTable);


/* =========================================
   13. 初始檢查
========================================= */

if (!WEDDING_ID) {
  showMessage("目前查詢連結尚未設定婚禮資料");
}
