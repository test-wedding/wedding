/* =========================================
   00. Supabase 基本設定
========================================= */

const SUPABASE_URL = "https://nibekqzvfatdstrdfvrf.supabase.co/";
const SUPABASE_KEY = "sb_publishable_8SzmSfZHVUI-oboe1XOXpA_NHIMLDUg";

const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let currentWeddingId = null;

let guestData = [];
let tableData = [];
let floorItems = [];   // 舞台、入口、通道（存在資料庫）

// 目前選取的賓客 ID
let selectedGuestIds = new Set();

// 記錄哪些同行群組目前已展開
let expandedGuestGroupIds = new Set();

// 目前正在拖曳的賓客群組
let draggingGroupId = null;

// 資料庫是否已經準備好儲存位置（沒執行 SQL 時為 false）
let canSaveTablePosition = true;
let canSaveFloorItems = true;
let canSaveRotation = true;
let canSaveTableSize = true;    // 資料庫有 wedding_tables.size 欄位時為 true
let canSaveItemSize = true;     // 資料庫有 wedding_floor_items.height 欄位時為 true
let ruleData = [];              // 「要同桌／不要同桌」規則
let canSaveRules = true;        // 資料庫有 wedding_seat_rules 資料表時為 true
let canSaveGuestCategory = true;   // 資料庫有 wedding_guests.category 欄位時為 true
let rsvpSideMap = {};              // RSVP id -> 賓客在喜帖填的「哪一方親友」

// 賓客與桌子共用的類別（排在前面的先排）
// ※ 想增減類別，只要改這一行（顏色在 seating.css，沒設定的類別會用預設色）
const CATEGORIES = ["主桌", "其他"];

// 桌群組的類別名稱格式：「男方・大學同學」「女方・親戚」「共同・同事」（主桌就叫「主桌」）
// 排桌順序：主桌 → 男方 → 女方 → 共同 → 其他
function categoryRank(category) {

  if (!category) return 99;
  if (category === "主桌") return 0;
  if (category.indexOf("男方・") === 0) return 10;
  if (category.indexOf("女方・") === 0) return 20;
  if (category.indexOf("共同・") === 0) return 30;

  const index = CATEGORIES.indexOf(category);
  return index === -1 ? 90 : 40 + index;

}

// 桌子多一種「素食桌」，專門給吃素的賓客集中用餐
const TABLE_CATEGORIES = CATEGORIES.concat(["素食桌"]);

function categoryOptionsHTML(selected, emptyLabel, list) {

  const options = (list || CATEGORIES.concat(
    Array.from(new Set(
      guestData.map(function(g) { return g.category; })
        .concat(tableData.map(function(t) { return t.category; }))
        .filter(function(c) { return c && !CATEGORIES.includes(c) && c !== "素食桌"; })
    )).sort(function(a, b) { return categoryRank(a) - categoryRank(b) || a.localeCompare(b, "zh-Hant"); })
  )).slice();

  // 舊資料用過、但現在已不在清單裡的類別，仍然顯示出來，避免看起來像「未分類」
  if (selected && !options.includes(selected)) options.push(selected);

  return ['<option value="">' + emptyLabel + '</option>']
    .concat(options.map(function(c) {
      return '<option value="' + escapeHTML(c) + '"' +
        (selected === c ? " selected" : "") + ">" + escapeHTML(c) + "</option>";
    }))
    .join("");

}


/* =========================================
   01. 基本元素
========================================= */

const floorCanvas = document.getElementById("floorCanvas");
const floorViewport = document.getElementById("floorViewport");

const addTableButton = document.getElementById("addTableButton");
const addStageButton = document.getElementById("addStageButton");
const addEntranceButton = document.getElementById("addEntranceButton");
const addAisleButton = document.getElementById("addAisleButton");

const zoomInButton = document.getElementById("zoomIn");
const zoomOutButton = document.getElementById("zoomOut");
const zoomLevel = document.getElementById("zoomLevel");

const undoButton = document.getElementById("undoButton");
const deleteSelectedButton = document.getElementById("deleteSelectedButton");
const saveStatus = document.getElementById("saveStatus");
const inspector = document.getElementById("inspector");
const inspectorTitle = document.getElementById("inspectorTitle");
const inspX = document.getElementById("inspX");
const inspY = document.getElementById("inspY");
const inspW = document.getElementById("inspW");
const inspH = document.getElementById("inspH");
const inspWText = document.getElementById("inspWText");
const inspHLabel = document.getElementById("inspHLabel");
const rotateItemButton = document.getElementById("rotateItemButton");
const resetSizeButton = document.getElementById("resetSizeButton");
const zoomSlider = document.getElementById("zoomSlider");
const zoomResetButton = document.getElementById("zoomReset");

const FLOOR_SELECTOR = ".round-table, .stage-item, .entrance-item, .aisle-item";
const CANVAS_WIDTH = 900;
const BASE_CANVAS_HEIGHT = 1200;
let CANVAS_HEIGHT = BASE_CANVAS_HEIGHT;   // 直式畫布固定 900 × 1200（寬 × 高），整頁往下捲動，不會自動加長
const CANVAS_EXTRA = 0;                   // 畫布固定大小，物件不能拖出畫布
const GRID_SIZE = 10;

const ITEM_LABELS = {
  stage: "婚禮舞台",
  entrance: "入口",
  aisle: "通道"
};

const ITEM_SIZES = {
  stage: { width: 300, height: 85 },
  entrance: { width: 110, height: 55 },
  aisle: { width: 260, height: 28 }
};

let currentZoom = 1;
let selectedElement = null;   // 目前選取的場地物件（DOM）

/* ---------- 場地物件尺寸共用工具 ---------- */

const DEFAULT_TABLE_SIZE = 120;
const MIN_TABLE_SIZE = 30;   // 飯店場地圖的桌子有時很小，所以允許縮到 30
const MAX_TABLE_SIZE = 300;
const MAIN_TABLE_SIZE = 160;   // 大桌（主桌）：只有標準桌／大桌兩種尺寸
const MIN_ITEM_SIZE = 30;
const MIN_AISLE_THICKNESS = 12;

// 圓桌直徑（資料庫沒有 size 欄位時用預設 120）
function getTableSize(table) {
  return clamp(
    Math.round(Number(table.size)) || DEFAULT_TABLE_SIZE,
    MIN_TABLE_SIZE,
    MAX_TABLE_SIZE
  );
}

// 舞台、入口、通道實際顯示的寬高。
// 舊資料的通道只存「長度」在 width（再靠 is_vertical 決定方向），這裡一併相容。
function getItemDims(item) {

  const base = ITEM_SIZES[item.item_type] || ITEM_SIZES.stage;

  if (item.item_type === "aisle" && !item.height) {
    const length = item.width || base.width;
    return item.is_vertical
      ? { w: base.height, h: length }
      : { w: length, h: base.height };
  }

  return {
    w: item.width || base.width,
    h: item.height || base.height
  };

}

function minSizeFor(element) {
  if (element.dataset.tableId) return MIN_TABLE_SIZE;
  return element.classList.contains("aisle-item") ? MIN_AISLE_THICKNESS : MIN_ITEM_SIZE;
}

function elGeom(element) {
  return {
    x: element.offsetLeft,
    y: element.offsetTop,
    w: element.offsetWidth,
    h: element.offsetHeight
  };
}

function sameGeom(a, b) {
  return a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
}

function elIdentity(element) {
  return element.dataset.tableId
    ? { kind: "table", id: element.dataset.tableId }
    : { kind: "item", id: element.dataset.itemId };
}

function applyGeomToElement(element, g) {

  element.style.left = g.x + "px";
  element.style.top = g.y + "px";
  element.style.width = g.w + "px";
  element.style.height = g.h + "px";

  if (element.dataset.tableId) {
    element.style.setProperty("--ts", String(g.w / DEFAULT_TABLE_SIZE));
  }

  if (element.classList.contains("aisle-item")) {
    element.classList.toggle("is-vertical", g.h > g.w);
  }

}

function applyItemGeometry(element, item) {

  const dims = getItemDims(item);

  applyGeomToElement(element, {
    x: clamp(item.pos_x || 0, 0, CANVAS_WIDTH - dims.w),
    y: clamp(item.pos_y || 0, 0, CANVAS_HEIGHT - dims.h),
    w: dims.w,
    h: dims.h
  });

}

// 這個位置／大小會不會壓到其他物件（gap 為允許的最小間距）
// 圓桌用「圓形」判斷，不是用外框方塊：兩張桌子的方框角落重疊、但圓其實沒碰到時，可以靠得很近。
// 舞台、入口、通道仍用方形判斷。isCircle 只在沒有 element（尚未建立的新桌）時使用。
function overlapsOthers(element, g, gap, isCircle) {

  const meCircle = element ? !!element.dataset.tableId : !!isCircle;
  const cx = g.x + g.w / 2;
  const cy = g.y + g.h / 2;
  const r = g.w / 2;

  return Array.from(floorCanvas.querySelectorAll(FLOOR_SELECTOR)).some(function(other) {

    if (other === element) return false;

    const l = other.offsetLeft;
    const t = other.offsetTop;
    const w = other.offsetWidth;
    const h = other.offsetHeight;
    const otherCircle = !!other.dataset.tableId;

    if (meCircle && otherCircle) {
      const dx = cx - (l + w / 2);
      const dy = cy - (t + h / 2);
      return Math.sqrt(dx * dx + dy * dy) < r + w / 2 + gap;
    }

    if (meCircle || otherCircle) {
      // 圓 vs 方：看圓心到方框最近點的距離
      const circle = meCircle
        ? { x: cx, y: cy, r: r }
        : { x: l + w / 2, y: t + h / 2, r: w / 2 };
      const rect = meCircle
        ? { l: l, t: t, r: l + w, b: t + h }
        : { l: g.x, t: g.y, r: g.x + g.w, b: g.y + g.h };
      const nx = clamp(circle.x, rect.l, rect.r);
      const ny = clamp(circle.y, rect.t, rect.b);
      const dx = circle.x - nx;
      const dy = circle.y - ny;
      return Math.sqrt(dx * dx + dy * dy) < circle.r + gap;
    }

    return !(
      g.x + g.w + gap <= l || g.x >= l + w + gap ||
      g.y + g.h + gap <= t || g.y >= t + h + gap
    );

  });

}

// 目前畫面中心在畫布上的座標
function viewportCenterInCanvas() {

  const vr = floorViewport.getBoundingClientRect();
  const cr = floorCanvas.getBoundingClientRect();

  return {
    x: (vr.left + vr.width / 2 - cr.left) / currentZoom,
    y: (vr.top + vr.height / 2 - cr.top) / currentZoom
  };

}

// 依物件實際位置調整畫布高度：桌子多時往下長，不會被壓在同一排
function fitCanvasHeight() {

  // 畫布固定大小，不再依物件位置加長
  CANVAS_HEIGHT = BASE_CANVAS_HEIGHT;
  floorCanvas.style.width = CANVAS_WIDTH + "px";
  floorCanvas.style.height = CANVAS_HEIGHT + "px";

}

// 由近到遠的候選位移（每 10px 一格，最遠約 400px），只算一次
let nearbyOffsets = null;

function getNearbyOffsets() {

  if (nearbyOffsets) return nearbyOffsets;

  const R = 40;
  const list = [];

  for (let dx = -R; dx <= R; dx++) {
    for (let dy = -R; dy <= R; dy++) {
      list.push([dx * GRID_SIZE, dy * GRID_SIZE, dx * dx + dy * dy]);
    }
  }

  list.sort(function(a, b) { return a[2] - b[2]; });
  nearbyOffsets = list;
  return list;

}

// 放開物件時：若壓到其他物件，找最近的空位。回傳 null 代表附近完全沒空位
function findNearestFreeSpot(element, left, top) {

  const w = element.offsetWidth;
  const h = element.offsetHeight;
  const GAP = 6;

  const others = [];

  floorCanvas.querySelectorAll(FLOOR_SELECTOR).forEach(function(el) {

    if (el === element) return;

    others.push({
      l: el.offsetLeft,
      t: el.offsetTop,
      r: el.offsetLeft + el.offsetWidth,
      b: el.offsetTop + el.offsetHeight
    });

  });

  function hit(x, y) {
    return others.some(function(o) {
      return !(x + w + GAP <= o.l || x >= o.r + GAP || y + h + GAP <= o.t || y >= o.b + GAP);
    });
  }

  if (!hit(left, top)) return { left: left, top: top, moved: false };

  const maxX = CANVAS_WIDTH - w;
  const maxY = CANVAS_HEIGHT + CANVAS_EXTRA - h;

  const offsets = getNearbyOffsets();

  for (let i = 0; i < offsets.length; i++) {

    const x = left + offsets[i][0];
    const y = top + offsets[i][1];

    if (x < 0 || y < 0 || x > maxX || y > maxY) continue;
    if (!hit(x, y)) return { left: x, top: y, moved: true };

  }

  return null;

}


/* =========================================
   02. 小工具：提示訊息、HTML 安全轉換
========================================= */

function escapeHTML(value) {

  return String(value ?? "").replace(/[&<>"']/g, function(char) {

    return {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[char];

  });

}

// 畫面下方的短暫提示（取代原本的 alert）
let toastTimer = null;

function showToast(message, type) {

  let toast = document.getElementById("seatingToast");

  if (!toast) {
    toast = document.createElement("div");
    toast.id = "seatingToast";
    toast.setAttribute("role", "status");
    document.body.appendChild(toast);
  }

  toast.textContent = message;
  toast.className = "seating-toast is-visible" +
    (type === "error" ? " is-error" : "");

  clearTimeout(toastTimer);

  toastTimer = setTimeout(function() {
    toast.classList.remove("is-visible");
  }, type === "error" ? 6000 : 2600);

}

function snap(value) {
  return Math.round(value / GRID_SIZE) * GRID_SIZE;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function getTableName(table) {
  return table.table_name || "第" + table.table_number + "桌";
}


/* =========================================
   03. 場地空狀態與桌數統計
========================================= */

function updateEmptyState() {

  const emptyHint = floorCanvas.querySelector(".floor-empty");
  const hasObjects = floorCanvas.querySelector(FLOOR_SELECTOR);

  if (emptyHint) {
    emptyHint.style.display = hasObjects ? "none" : "block";
  }

}

function updateTableCount() {
  document.getElementById("totalTables").textContent = tableData.length;
}


/* =========================================
   04. 復原功能
   每個動作只記錄「怎麼回到上一步」，
   不再複製整個畫面，所以復原後功能不會失效。
========================================= */

const undoStack = [];
const MAX_UNDO = 30;

function pushUndo(action) {

  undoStack.push(action);

  if (undoStack.length > MAX_UNDO) {
    undoStack.shift();
  }

  undoButton.disabled = false;

}

async function undoAction() {

  if (undoStack.length === 0) return;

  const action = undoStack.pop();
  undoButton.disabled = undoStack.length === 0;

  try {

    if (action.type === "move") {

      await savePosition(action.kind, action.id, action.x, action.y);

    } else if (action.type === "geom") {

      await saveGeometry(action.kind, action.id, action.g);

    } else if (action.type === "auto-seat") {

      const { error: undoError } = await supabaseClient
        .from("wedding_guests")
        .update({ table_id: null })
        .in("id", action.ids)
        .eq("wedding_id", currentWeddingId);

      if (undoError) throw undoError;

      for (const d of (action.designated || [])) {

        const { error: catError } = await supabaseClient
          .from("wedding_tables")
          .update({ category: d.prev })
          .eq("id", d.id)
          .eq("wedding_id", currentWeddingId);

        if (catError) throw catError;

      }

      await loadSeatingData();

    } else if (action.type === "add-item") {

      await deleteFloorItemRow(action.id);

    } else if (action.type === "delete-item") {

      await insertFloorItemRow(action.item);

    }

    selectElement(null);
    renderFloor();
    showToast("已復原上一步");

  } catch (error) {

    console.error(error);
    showToast("復原失敗：" + error.message, "error");

  }

}

undoButton.addEventListener("click", undoAction);


/* =========================================
   05. 儲存場地資料到資料庫
========================================= */

async function savePosition(kind, id, x, y) {

  if (kind === "table") {

    const table = tableData.find(t => t.id === id);
    if (table) { table.pos_x = x; table.pos_y = y; }

    if (!canSaveTablePosition) return;

    const { error } = await supabaseClient
      .from("wedding_tables")
      .update({ pos_x: x, pos_y: y })
      .eq("id", id)
      .eq("wedding_id", currentWeddingId);

    if (error) throw error;

  } else {

    const item = floorItems.find(i => i.id === id);
    if (item) { item.pos_x = x; item.pos_y = y; }

    if (!canSaveFloorItems) return;

    const { error } = await supabaseClient
      .from("wedding_floor_items")
      .update({ pos_x: x, pos_y: y })
      .eq("id", id)
      .eq("wedding_id", currentWeddingId);

    if (error) throw error;

  }

}

// 一次儲存位置＋大小（圓桌只存直徑 size，永遠是正圓）
async function saveGeometry(kind, id, g) {

  if (kind === "table") {

    const table = tableData.find(t => t.id === id);
    if (table) { table.pos_x = g.x; table.pos_y = g.y; table.size = g.w; }

    if (!canSaveTablePosition) return;

    const payload = { pos_x: g.x, pos_y: g.y };
    if (canSaveTableSize) payload.size = g.w;

    const { error } = await supabaseClient
      .from("wedding_tables")
      .update(payload)
      .eq("id", id)
      .eq("wedding_id", currentWeddingId);

    if (error) throw error;
    return;

  }

  const item = floorItems.find(i => i.id === id);

  if (item) {
    item.pos_x = g.x;
    item.pos_y = g.y;
    item.width = g.w;
    item.height = g.h;
    if (item.item_type === "aisle") item.is_vertical = g.h > g.w;
  }

  if (!canSaveFloorItems) return;

  const payload = { pos_x: g.x, pos_y: g.y };
  const isAisle = item && item.item_type === "aisle";

  if (canSaveItemSize) {

    payload.width = g.w;
    payload.height = g.h;

  } else if (isAisle) {

    // 舊版欄位：通道只存長度＋方向
    payload.width = Math.max(g.w, g.h);

  }

  if (isAisle && canSaveRotation) payload.is_vertical = g.h > g.w;

  const { error } = await supabaseClient
    .from("wedding_floor_items")
    .update(payload)
    .eq("id", id)
    .eq("wedding_id", currentWeddingId);

  if (error) throw error;

}

async function insertFloorItemRow(item) {

  floorItems.push(item);

  if (!canSaveFloorItems) return;

  const row = {
    id: item.id,
    wedding_id: currentWeddingId,
    item_type: item.item_type,
    label: item.label,
    pos_x: item.pos_x,
    pos_y: item.pos_y,
    width: item.width
  };

  if (canSaveRotation) row.is_vertical = !!item.is_vertical;
  if (canSaveItemSize && item.height) row.height = item.height;

  const { error } = await supabaseClient
    .from("wedding_floor_items")
    .insert(row);

  if (error) throw error;

}

async function deleteFloorItemRow(id) {

  floorItems = floorItems.filter(i => i.id !== id);

  if (!canSaveFloorItems) return;

  const { error } = await supabaseClient
    .from("wedding_floor_items")
    .delete()
    .eq("id", id)
    .eq("wedding_id", currentWeddingId);

  if (error) throw error;

}

function warnIfNotSaved() {

  if (!canSaveTablePosition || !canSaveFloorItems) {
    showToast(
      "尚未啟用場地儲存功能，目前的擺放在重新整理後會消失。請先執行 SQL 設定。",
      "error"
    );
    return;
  }

  if (!canSaveTableSize || !canSaveItemSize) {
    showToast(
      "桌子／物件的大小尚未能儲存，重新整理後會恢復預設大小。請先執行 add_floor_sizes.sql。",
      "error"
    );
  }

}

/* =========================================
   06. 場地物件拖曳
   拖曳結束才儲存一次；單純點一下不會被當成移動。
========================================= */

function makeDraggable(element, kind, id) {

  element.addEventListener("pointerdown", function(event) {

    if (event.button !== 0 && event.pointerType === "mouse") return;

    event.preventDefault();

    selectElement(element);

    const startX = event.clientX;
    const startY = event.clientY;
    const startLeft = element.offsetLeft;
    const startTop = element.offsetTop;

    let moved = false;

    function onMove(moveEvent) {

      const movedX = moveEvent.clientX - startX;
      const movedY = moveEvent.clientY - startY;

      // 移動超過 4px 才算拖曳，避免手抖誤判
      if (!moved && Math.abs(movedX) < 4 && Math.abs(movedY) < 4) return;

      moved = true;
      element.dataset.dragMoved = "true";
      element.classList.add("is-moving");

      const maxLeft = CANVAS_WIDTH - element.offsetWidth;
      const maxTop = CANVAS_HEIGHT + CANVAS_EXTRA - element.offsetHeight;

      element.style.left =
        clamp(startLeft + movedX / currentZoom, 0, maxLeft) + "px";

      element.style.top =
        clamp(startTop + movedY / currentZoom, 0, maxTop) + "px";

      syncSelectionOverlay();

    }

    async function onEnd() {

      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onEnd);
      document.removeEventListener("pointercancel", onEnd);

      element.classList.remove("is-moving");

      if (!moved) return;

      // 吸附到格線
      let newLeft = clamp(
        snap(element.offsetLeft), 0, CANVAS_WIDTH - element.offsetWidth
      );
      let newTop = clamp(
        snap(element.offsetTop), 0, CANVAS_HEIGHT + CANVAS_EXTRA - element.offsetHeight
      );

      // 不准壓到其他桌子／舞台／入口／通道：壓到就移到最近的空位，真的沒位子就放回原位
      const spot = findNearestFreeSpot(element, newLeft, newTop);

      if (!spot) {

        newLeft = startLeft;
        newTop = startTop;
        showToast("這附近太擠了，已放回原位", "error");

      } else {

        newLeft = spot.left;
        newTop = spot.top;

        if (spot.moved) showToast("這裡已有其他物件，已自動移到旁邊的空位");

      }

      element.style.left = newLeft + "px";
      element.style.top = newTop + "px";

      syncSelectionOverlay();
      updateInspector();

      // 放開後稍等一下，避免被誤判成「點擊」
      setTimeout(function() {
        delete element.dataset.dragMoved;
      }, 300);

      fitCanvasHeight();

      // 位置沒變就不必儲存
      if (newLeft === startLeft && newTop === startTop) return;

      try {

        await savePosition(kind, id, newLeft, newTop);

        pushUndo({
          type: "move",
          kind: kind,
          id: id,
          x: startLeft,
          y: startTop
        });

        warnIfNotSaved();

      } catch (error) {

        console.error(error);
        showToast("位置儲存失敗：" + error.message, "error");

      }

    }

    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onEnd);
    document.addEventListener("pointercancel", onEnd);

  });

}


/* =========================================
   07. 選取場地物件與通道控制列
========================================= */

function selectElement(element) {

  if (selectedElement) {
    selectedElement.classList.remove("selected");
  }

  selectedElement = element;

  if (selectedElement) {
    selectedElement.classList.add("selected");
  }

  updateInspector();
  syncSelectionOverlay();

}

/* =========================================
   07-2. 數值面板、縮放控制點、鍵盤與平移
========================================= */

const selectionOverlay = document.createElement("div");
selectionOverlay.id = "selectionOverlay";
selectionOverlay.hidden = true;
floorCanvas.appendChild(selectionOverlay);

const RECT_HANDLES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
const TABLE_HANDLES = [];   // 圓桌不能隨意拖曳縮放：只有「標準桌／大桌」兩種尺寸

function syncSelectionOverlay() {

  const element = selectedElement;

  if (!element || !element.isConnected) {
    selectionOverlay.hidden = true;
    return;
  }

  const isTable = !!element.dataset.tableId;
  const kind = isTable ? "table" : "item";

  if (selectionOverlay.dataset.kind !== kind) {

    selectionOverlay.dataset.kind = kind;
    selectionOverlay.innerHTML =
      (isTable ? TABLE_HANDLES : RECT_HANDLES).map(function(h) {
        return '<i class="sel-handle h-' + h + '" data-handle="' + h + '"></i>';
      }).join("") + '<span class="sel-size"></span>';

  }

  selectionOverlay.hidden = false;
  selectionOverlay.style.left = element.offsetLeft + "px";
  selectionOverlay.style.top = element.offsetTop + "px";
  selectionOverlay.style.width = element.offsetWidth + "px";
  selectionOverlay.style.height = element.offsetHeight + "px";
  selectionOverlay.style.setProperty("--inv", String(1 / currentZoom));

  selectionOverlay.querySelector(".sel-size").textContent = isTable
    ? "Ø " + element.offsetWidth
    : element.offsetWidth + " × " + element.offsetHeight;

}

const sidePanel = document.getElementById("sidePanel");
let sidePanelPinned = false;

document.getElementById("sidePanelClose").addEventListener("click", function() {
  sidePanelPinned = false;
  sidePanel.hidden = true;
});

document.getElementById("checkPanelButton").addEventListener("click", function() {
  sidePanelPinned = sidePanel.hidden;
  sidePanel.hidden = !sidePanel.hidden;
  if (!sidePanel.hidden) renderIssuePanel();
});

function updateInspector() {

  const element = selectedElement;

  if (!element || !element.isConnected) {
    inspector.hidden = true;
    const emptyHint = document.getElementById("inspectorEmpty");
    if (emptyHint) emptyHint.hidden = false;
    return;
  }


  const isTable = !!element.dataset.tableId;
  const ident = elIdentity(element);

  if (isTable) {
    const table = tableData.find(t => t.id === ident.id);
    inspectorTitle.textContent = table ? getTableName(table) : "圓桌";
  } else {
    const item = floorItems.find(i => i.id === ident.id);
    inspectorTitle.textContent =
      (item && item.label) || (item && ITEM_LABELS[item.item_type]) || "物件";
  }

  inspector.hidden = false;

  const values = [
    [inspX, element.offsetLeft],
    [inspY, element.offsetTop],
    [inspW, element.offsetWidth],
    [inspH, element.offsetHeight]
  ];

  values.forEach(function(pair) {
    if (document.activeElement !== pair[0]) pair[0].value = pair[1];
  });

  inspWText.textContent = isTable ? "直徑" : "寬";
  inspW.parentElement.hidden = false;   // 圓桌也要能輸入直徑，才能對齊飯店場地圖
  inspHLabel.hidden = isTable;
  rotateItemButton.hidden = isTable;

  document.getElementById("applySizeAllButton").hidden = !isTable;

  const emptyHint = document.getElementById("inspectorEmpty");
  if (emptyHint) emptyHint.hidden = true;

  inspW.max = isTable ? MAX_TABLE_SIZE : CANVAS_WIDTH;
  inspH.max = CANVAS_HEIGHT;
  inspW.min = minSizeFor(element);
  inspH.min = minSizeFor(element);

}

// 把新的位置／大小存進資料庫，並記錄復原
async function commitGeometry(element, from, to) {

  const ident = elIdentity(element);

  try {

    await saveGeometry(ident.kind, ident.id, to);

    pushUndo({ type: "geom", kind: ident.kind, id: ident.id, g: from });

    warnIfNotSaved();

    if (typeof renderIssuePanel === "function") renderIssuePanel();

  } catch (error) {

    console.error(error);
    showToast("儲存失敗：" + error.message, "error");

  }

}

// 套用新的位置／大小：會壓到其他物件就拒絕
async function tryApplyGeometry(element, g) {

  const from = elGeom(element);

  if (sameGeom(from, g)) {
    updateInspector();
    return false;
  }

  if (overlapsOthers(element, g, 0)) {
    showToast("這個大小／位置會壓到其他物件", "error");
    updateInspector();
    return false;
  }

  applyGeomToElement(element, g);
  syncSelectionOverlay();
  updateInspector();

  await commitGeometry(element, from, g);
  return true;

}

/* ---------- 拖曳控制點縮放 ---------- */

function computeRectResize(start, dir, dx, dy, free, keepRatio, min) {

  const sn = function(v) { return free ? Math.round(v) : snap(v); };

  let l = start.x;
  let t = start.y;
  let r = start.x + start.w;
  let b = start.y + start.h;

  if (dir.includes("w")) l = clamp(sn(l + dx), 0, r - min);
  if (dir.includes("e")) r = clamp(sn(r + dx), l + min, CANVAS_WIDTH);
  if (dir.includes("n")) t = clamp(sn(t + dy), 0, b - min);
  if (dir.includes("s")) b = clamp(sn(b + dy), t + min, CANVAS_HEIGHT);

  // Shift：四個角等比例縮放
  if (keepRatio && dir.length === 2) {

    const maxW = dir.includes("w") ? start.x + start.w : CANVAS_WIDTH - start.x;
    const maxH = dir.includes("n") ? start.y + start.h : CANVAS_HEIGHT - start.y;

    let scale = Math.max((r - l) / start.w, (b - t) / start.h);
    scale = Math.min(scale, maxW / start.w, maxH / start.h);
    scale = Math.max(scale, min / start.w, min / start.h);

    const w = Math.round(start.w * scale);
    const h = Math.round(start.h * scale);

    if (dir.includes("w")) { r = start.x + start.w; l = r - w; } else { l = start.x; r = l + w; }
    if (dir.includes("n")) { b = start.y + start.h; t = b - h; } else { t = start.y; b = t + h; }

  }

  return { x: l, y: t, w: r - l, h: b - t };

}

// 圓桌只存一個直徑：四個角都等比例縮放，永遠保持正圓
function computeTableResize(start, dir, dx, dy, free) {

  const sx = dir.includes("e") ? 1 : -1;
  const sy = dir.includes("s") ? 1 : -1;

  const maxD = Math.min(
    MAX_TABLE_SIZE,
    sx > 0 ? CANVAS_WIDTH - start.x : start.x + start.w,
    sy > 0 ? CANVAS_HEIGHT - start.y : start.y + start.h
  );

  let d = start.w + (sx * dx + sy * dy) / 2;
  d = free ? Math.round(d) : snap(d);
  d = clamp(d, MIN_TABLE_SIZE, Math.max(MIN_TABLE_SIZE, maxD));

  return {
    x: sx > 0 ? start.x : start.x + start.w - d,
    y: sy > 0 ? start.y : start.y + start.h - d,
    w: d,
    h: d
  };

}

function startResize(element, dir, event) {

  const isTable = !!element.dataset.tableId;
  const start = elGeom(element);
  const min = minSizeFor(element);
  const startX = event.clientX;
  const startY = event.clientY;

  let geom = start;
  let changed = false;

  function onMove(e) {

    const dx = (e.clientX - startX) / currentZoom;
    const dy = (e.clientY - startY) / currentZoom;

    geom = isTable
      ? computeTableResize(start, dir, dx, dy, e.altKey)
      : computeRectResize(start, dir, dx, dy, e.altKey, e.shiftKey, min);

    changed = true;

    applyGeomToElement(element, geom);
    selectionOverlay.classList.toggle("is-invalid", overlapsOthers(element, geom, 0));
    syncSelectionOverlay();
    updateInspector();

  }

  async function onEnd() {

    document.removeEventListener("pointermove", onMove);
    document.removeEventListener("pointerup", onEnd);
    document.removeEventListener("pointercancel", onEnd);

    selectionOverlay.classList.remove("is-invalid");

    if (!changed || sameGeom(start, geom)) return;

    if (overlapsOthers(element, geom, 0)) {

      applyGeomToElement(element, start);
      syncSelectionOverlay();
      updateInspector();
      showToast("縮放後會壓到其他物件，已還原", "error");
      return;

    }

    await commitGeometry(element, start, geom);

  }

  document.addEventListener("pointermove", onMove);
  document.addEventListener("pointerup", onEnd);
  document.addEventListener("pointercancel", onEnd);

}

selectionOverlay.addEventListener("pointerdown", function(event) {

  const handle = event.target.closest(".sel-handle");

  if (!handle || !selectedElement) return;
  if (event.button !== 0 && event.pointerType === "mouse") return;

  event.preventDefault();
  event.stopPropagation();

  startResize(selectedElement, handle.dataset.handle, event);

});

/* ---------- 圓桌改大小（圓心不動） ---------- */

// 以圓心不動的方式換直徑
function centeredSize(element, d) {

  const g = elGeom(element);
  const cx = g.x + g.w / 2;
  const cy = g.y + g.h / 2;

  return {
    x: clamp(Math.round(cx - d / 2), 0, CANVAS_WIDTH - d),
    y: clamp(Math.round(cy - d / 2), 0, CANVAS_HEIGHT - d),
    w: d,
    h: d
  };

}


/* ---------- 套用此大小到同類桌 ＋ 點場地放桌 ---------- */

// 記住最近一次用的桌子直徑，點場地放桌時沿用
let lastPlaceSize = DEFAULT_TABLE_SIZE;

function currentPlaceSize() {
  if (selectedElement && selectedElement.dataset.tableId) {
    lastPlaceSize = clamp(selectedElement.offsetWidth, MIN_TABLE_SIZE, MAX_TABLE_SIZE);
  }
  return lastPlaceSize;
}

// 把選取桌子的直徑套到其他「同類」桌子（主桌對主桌、一般桌對一般桌），圓心不動。
// 先縮小再放大；放大會壓到別桌的就略過並提示，不會一桌一桌跳錯誤。
document.getElementById("applySizeAllButton").addEventListener("click", async function() {

  const source = selectedElement;
  if (!source || !source.dataset.tableId) return;

  const sourceTable = tableData.find(function(t) { return t.id === source.dataset.tableId; });
  const sourceIsMain = isMainTable(sourceTable);
  const size = source.offsetWidth;

  const jobs = Array.from(floorCanvas.querySelectorAll(".round-table")).filter(function(el) {
    if (el === source || el.offsetWidth === size) return false;
    const t = tableData.find(function(x) { return x.id === el.dataset.tableId; });
    return isMainTable(t) === sourceIsMain;
  });

  if (jobs.length === 0) {
    showToast("沒有需要調整的" + (sourceIsMain ? "主桌" : "一般桌") + "，大小都已經一樣");
    return;
  }

  jobs.sort(function(a, b) { return (size - a.offsetWidth) - (size - b.offsetWidth); });

  let done = 0;
  let skipped = 0;
  this.disabled = true;

  try {
    for (const el of jobs) {
      const from = elGeom(el);
      const g = centeredSize(el, size);
      if (overlapsOthers(el, g, 0)) { skipped++; continue; }
      applyGeomToElement(el, g);
      await commitGeometry(el, from, g);
      done++;
    }
  } finally {
    this.disabled = false;
  }

  syncSelectionOverlay();
  lastPlaceSize = size;

  showToast("已把 " + size + " 的大小套用到 " + done + " 張" + (sourceIsMain ? "主桌" : "一般桌") +
    (skipped ? "；另有 " + skipped + " 張放大後會壓到旁邊的桌子，請先挪開再按一次" : ""),
    skipped ? "error" : undefined);

});

// 點場地放桌：開啟後，在場地空白處點一下 = 在那裡放一張桌子（圓心對準滑鼠位置）
const placeTableModeButton = document.getElementById("placeTableModeButton");
let placeMode = false;
let placeBusy = false;

const placeGhost = document.createElement("div");
placeGhost.id = "placeGhost";
placeGhost.hidden = true;
floorCanvas.appendChild(placeGhost);

function setPlaceMode(on) {

  placeMode = on;
  placeGhost.hidden = true;
  placeTableModeButton.classList.toggle("is-active", on);
  placeTableModeButton.textContent = on ? "📍 放桌中…（點這裡或按 Esc 結束）" : "📍 點場地放桌";
  floorViewport.classList.toggle("is-place-mode", on);

  if (on) {
    const size = currentPlaceSize();   // 先讀目前選取桌子的大小，再取消選取
    selectElement(null);
    showToast("在場地上點一下就放一張桌子，大小為 " + size + "。要換大小：先關閉、選一張桌子調好直徑再開");
  }

}

function canvasPointFromEvent(event) {
  const cr = floorCanvas.getBoundingClientRect();
  return {
    x: (event.clientX - cr.left) / currentZoom,
    y: (event.clientY - cr.top) / currentZoom
  };
}

function isEmptyCanvasTarget(event) {
  return event.target === floorCanvas ||
         event.target === placeGhost ||
         (event.target.classList && event.target.classList.contains("floor-empty"));
}

placeTableModeButton.addEventListener("click", function() { setPlaceMode(!placeMode); });

document.addEventListener("keydown", function(event) {
  if (event.key === "Escape" && placeMode) setPlaceMode(false);
});

floorCanvas.addEventListener("pointermove", function(event) {

  if (!placeMode || !isEmptyCanvasTarget(event)) {
    placeGhost.hidden = true;
    return;
  }

  const size = currentPlaceSize();
  const p = canvasPointFromEvent(event);
  const g = {
    x: clamp(Math.round(p.x - size / 2), 0, CANVAS_WIDTH - size),
    y: clamp(Math.round(p.y - size / 2), 0, CANVAS_HEIGHT - size),
    w: size,
    h: size
  };

  placeGhost.style.left = g.x + "px";
  placeGhost.style.top = g.y + "px";
  placeGhost.style.width = size + "px";
  placeGhost.style.height = size + "px";
  placeGhost.classList.toggle("is-blocked", overlapsOthers(null, g, 0, true));
  placeGhost.hidden = false;

});

floorCanvas.addEventListener("pointerleave", function() { placeGhost.hidden = true; });

floorCanvas.addEventListener("click", async function(event) {

  if (!placeMode || placeBusy || !currentWeddingId || !isEmptyCanvasTarget(event)) return;

  const size = currentPlaceSize();
  const p = canvasPointFromEvent(event);
  const g = {
    x: clamp(Math.round(p.x - size / 2), 0, CANVAS_WIDTH - size),
    y: clamp(Math.round(p.y - size / 2), 0, CANVAS_HEIGHT - size),
    w: size,
    h: size
  };

  if (overlapsOthers(null, g, 0, true)) {
    showToast("這個位置會壓到其他物件", "error");
    return;
  }

  placeBusy = true;
  placeGhost.hidden = true;

  try {

    const nextNumber = tableData.length > 0
      ? Math.max.apply(null, tableData.map(function(t) { return t.table_number; })) + 1
      : 1;

    const row = {
      wedding_id: currentWeddingId,
      table_number: nextNumber,
      table_name: "第" + nextNumber + "桌",
      category: null,
      capacity: DEFAULT_TABLE_CAPACITY
    };

    if (canSaveTablePosition) { row.pos_x = g.x; row.pos_y = g.y; }
    if (canSaveTablePosition && canSaveTableSize) row.size = g.w;

    const { error } = await supabaseClient.from("wedding_tables").insert(row);
    if (error) throw error;

    await loadSeatingData();
    showToast("已在這裡放了第 " + nextNumber + " 桌");

  } catch (error) {

    console.error(error);
    showToast("放桌失敗：" + error.message, "error");

  } finally {

    placeBusy = false;

  }

});

/* ---------- 數值面板 ---------- */

async function applyInspectorValues() {

  const element = selectedElement;
  if (!element) return;

  const isTable = !!element.dataset.tableId;
  const min = minSizeFor(element);

  const nx = Number(inspX.value);
  const ny = Number(inspY.value);
  const nw = Number(inspW.value);
  const nh = Number(inspH.value);

  if (![nx, ny, nw, nh].every(Number.isFinite)) {
    updateInspector();
    return;
  }

  let w;
  let h;

  if (isTable) {
    w = h = clamp(Math.round(nw), MIN_TABLE_SIZE, MAX_TABLE_SIZE);
  } else {
    w = clamp(Math.round(nw), min, CANVAS_WIDTH);
    h = clamp(Math.round(nh), min, CANVAS_HEIGHT);
  }

  await tryApplyGeometry(element, {
    x: clamp(Math.round(nx), 0, CANVAS_WIDTH - w),
    y: clamp(Math.round(ny), 0, CANVAS_HEIGHT - h),
    w: w,
    h: h
  });

}

[inspX, inspY, inspW, inspH].forEach(function(input) {
  input.addEventListener("change", applyInspectorValues);
});

rotateItemButton.addEventListener("click", async function() {

  const element = selectedElement;
  if (!element || element.dataset.tableId) return;

  const g = elGeom(element);
  const w = Math.min(g.h, CANVAS_WIDTH);
  const h = Math.min(g.w, CANVAS_HEIGHT);

  // 以中心點為基準旋轉
  await tryApplyGeometry(element, {
    x: clamp(snap(g.x + g.w / 2 - w / 2), 0, CANVAS_WIDTH - w),
    y: clamp(snap(g.y + g.h / 2 - h / 2), 0, CANVAS_HEIGHT - h),
    w: w,
    h: h
  });

});

resetSizeButton.addEventListener("click", async function() {

  const element = selectedElement;
  if (!element) return;

  const g = elGeom(element);
  let w;
  let h;

  if (element.dataset.tableId) {

    w = h = DEFAULT_TABLE_SIZE;

  } else {

    const item = floorItems.find(i => i.id === element.dataset.itemId);
    const base = ITEM_SIZES[item ? item.item_type : "stage"];

    // 通道保持目前的橫／直方向
    const vertical = item && item.item_type === "aisle" && g.h > g.w;
    w = vertical ? base.height : base.width;
    h = vertical ? base.width : base.height;

  }

  await tryApplyGeometry(element, {
    x: clamp(g.x, 0, CANVAS_WIDTH - w),
    y: clamp(g.y, 0, CANVAS_HEIGHT - h),
    w: w,
    h: h
  });

});

/* ---------- 鍵盤：方向鍵微調、Delete 刪除、Ctrl+Z 復原 ---------- */

function isTypingTarget(target) {

  const tag = ((target && target.tagName) || "").toLowerCase();

  return tag === "input" || tag === "textarea" || tag === "select" ||
    !!(target && target.isContentEditable);

}

function anyModalOpen() {

  return ["autoSeatModal", "addGuestModal", "seatWizardModal", "rulesModal"]
    .some(function(id) {
      const box = document.getElementById(id);
      return box && !box.hidden;
    });

}

let nudgeTimer = null;
let nudgeStart = null;
let nudgeElement = null;

async function commitNudge() {

  const element = nudgeElement;
  const from = nudgeStart;

  nudgeTimer = null;
  nudgeElement = null;
  nudgeStart = null;

  if (!element || !element.isConnected || !from) return;

  const to = elGeom(element);

  if (sameGeom(from, to)) return;

  if (overlapsOthers(element, to, 0)) {

    applyGeomToElement(element, from);
    syncSelectionOverlay();
    updateInspector();
    showToast("這個位置會壓到其他物件，已還原", "error");
    return;

  }

  await commitGeometry(element, from, to);

}

const ARROW_KEYS = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1]
};

let spaceDown = false;

document.addEventListener("keydown", function(event) {

  if (isTypingTarget(event.target) || anyModalOpen()) return;

  if (event.code === "Space") {
    spaceDown = true;
    floorViewport.classList.add("is-pan-ready");
    event.preventDefault();
    return;
  }

  if ((event.ctrlKey || event.metaKey) && !event.shiftKey &&
      event.key.toLowerCase() === "z") {
    event.preventDefault();
    undoAction();
    return;
  }

  if (!selectedElement) return;

  if (ARROW_KEYS[event.key]) {

    event.preventDefault();

    if (nudgeTimer === null) {
      nudgeElement = selectedElement;
      nudgeStart = elGeom(selectedElement);
    } else {
      clearTimeout(nudgeTimer);
    }

    const step = event.shiftKey ? 10 : 1;
    const g = elGeom(selectedElement);

    g.x = clamp(g.x + ARROW_KEYS[event.key][0] * step, 0, CANVAS_WIDTH - g.w);
    g.y = clamp(g.y + ARROW_KEYS[event.key][1] * step, 0, CANVAS_HEIGHT - g.h);

    applyGeomToElement(selectedElement, g);
    syncSelectionOverlay();
    updateInspector();

    nudgeTimer = setTimeout(commitNudge, 450);
    return;

  }

  if (event.key === "Delete" || event.key === "Backspace") {
    event.preventDefault();
    deleteSelectedButton.click();
  }

});

document.addEventListener("keyup", function(event) {

  if (event.code === "Space") {
    spaceDown = false;
    floorViewport.classList.remove("is-pan-ready");
  }

});

/* ---------- 畫布平移：空白鍵＋拖曳，或按住滑鼠中鍵拖曳 ---------- */

floorViewport.addEventListener("pointerdown", function(event) {

  const wantsPan =
    (event.pointerType === "mouse" && event.button === 1) ||
    (event.button === 0 && spaceDown);

  if (!wantsPan) return;

  event.preventDefault();
  event.stopPropagation();

  const startX = event.clientX;
  const startY = event.clientY;
  const startLeft = floorViewport.scrollLeft;
  const startTop = floorViewport.scrollTop;

  floorViewport.classList.add("is-panning");

  function onMove(e) {
    floorViewport.scrollLeft = startLeft - (e.clientX - startX);
    floorViewport.scrollTop = startTop - (e.clientY - startY);
  }

  function onEnd() {
    document.removeEventListener("pointermove", onMove);
    document.removeEventListener("pointerup", onEnd);
    document.removeEventListener("pointercancel", onEnd);
    floorViewport.classList.remove("is-panning");
  }

  document.addEventListener("pointermove", onMove);
  document.addEventListener("pointerup", onEnd);
  document.addEventListener("pointercancel", onEnd);

}, true);

floorViewport.addEventListener("mousedown", function(event) {
  if (event.button === 1) event.preventDefault();
});

// 點一下空白處取消選取
floorCanvas.addEventListener("pointerdown", function(event) {

  if (event.target === floorCanvas) {
    selectElement(null);
  }

});


/* =========================================
   08. 畫出整個場地（桌子 + 舞台入口通道）
   所有內容都由資料畫出來，位置來自資料庫。
========================================= */

// 每一組同行（group_id）的資訊
function getGroupInfos() {

  const map = new Map();

  guestData.forEach(function(guest) {

    if (!map.has(guest.group_id)) {
      map.set(guest.group_id, { id: guest.group_id, members: [] });
    }

    map.get(guest.group_id).members.push(guest);

  });

  map.forEach(function(info) {

    info.members.sort(function(a, b) {
      return (a.rsvp_guest_number || 1) - (b.rsvp_guest_number || 1);
    });

    info.contact =
      info.members.find(function(m) { return m.rsvp_guest_number === 1; }) || info.members[0];

    info.name = info.contact.name;
    info.size = info.members.length;

  });

  return map;

}

// 某張桌子上，違反「不要同桌」的組合
function getTableConflicts(tableId) {

  const present = new Set(
    guestData
      .filter(function(g) { return g.table_id === tableId; })
      .map(function(g) { return g.group_id; })
  );

  const infos = getGroupInfos();

  return ruleData
    .filter(function(r) {
      return r.rule_type === "apart" && present.has(r.group_a) && present.has(r.group_b);
    })
    .map(function(r) {
      return [
        infos.has(r.group_a) ? infos.get(r.group_a).name : "（已刪除）",
        infos.has(r.group_b) ? infos.get(r.group_b).name : "（已刪除）"
      ];
    });

}

function tableVegCount(tableId) {

  return guestData.filter(function(guest) {
    return guest.table_id === tableId && guest.diet === "vegetarian";
  }).length;

}

function getGuestCountForTable(tableId) {

  return guestData.filter(function(guest) {
    return guest.table_id === tableId;
  }).length;

}

// 尚未存過位置的桌子，依順序排在左上角格子
function getDefaultTablePosition(index) {

  return {
    x: 50 + (index % 5) * 145,
    y: 50 + Math.floor(index / 5) * 145
  };

}

function renderFloor() {

  const keepSelectedKey = selectedElement
    ? (selectedElement.dataset.itemId || selectedElement.dataset.tableId)
    : null;

  floorCanvas.querySelectorAll(FLOOR_SELECTOR).forEach(function(element) {
    element.remove();
  });

  selectedElement = null;

  // 還沒存過位置的桌子：排進空位，避開舞台、入口、通道與已定位的桌子
  const fallbackPositions = computeFallbackPositions();

  // 圓桌
  tableData.forEach(function(table, index) {

    const assigned = getGuestCountForTable(table.id);
    const fallback = fallbackPositions.get(table.id) || getDefaultTablePosition(index);

    const tableSize = getTableSize(table);
    const x = clamp(table.pos_x ?? fallback.x, 0, CANVAS_WIDTH - tableSize);
    const y = clamp(table.pos_y ?? fallback.y, 0, CANVAS_HEIGHT - tableSize);

    const element = document.createElement("div");

    element.className = "round-table";
    element.dataset.tableId = table.id;
    element.dataset.dbTable = "true";
    element.style.setProperty(
      "--fill",
      table.capacity > 0
        ? Math.min(100, Math.round(assigned / table.capacity * 100))
        : 0
    );
    if (table.capacity > 0 && assigned >= table.capacity) {
      element.classList.add("is-full");
    }
    applyGeomToElement(element, { x: x, y: y, w: tableSize, h: tableSize });

    if (table.category) element.dataset.category = table.category;

    element.innerHTML = `
      <div class="round-table-content">
        ${table.category
          ? `<em class="table-category">${escapeHTML(table.category)}</em>`
          : ""}
        <strong>${escapeHTML(getTableName(table))}</strong>
        ${getTableConflicts(table.id).length > 0
          ? '<small class="conflict-badge">⚠ 有人不要同桌</small>'
          : ""}
        <span>${assigned} / ${table.capacity} 人${
          tableVegCount(table.id) > 0 ? "・素" + tableVegCount(table.id) : ""
        }</span>
      </div>
    `;

    // 把賓客群組拖到圓桌上
    element.addEventListener("dragover", function(event) {
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      element.classList.add("drop-target");
    });

    element.addEventListener("dragleave", function(event) {
      if (!element.contains(event.relatedTarget)) {
        element.classList.remove("drop-target");
      }
    });

    element.addEventListener("drop", async function(event) {

      event.preventDefault();
      event.stopPropagation();

      element.classList.remove("drop-target");

      const groupId =
        event.dataTransfer.getData("text/plain") || draggingGroupId;

      if (!groupId) return;

      await assignGroupToTable(groupId, table.id);

    });

    // 點一下圓桌：有選取賓客就安排進去，沒有就只是選取桌子（方便調整大小、位置）
    // 連點兩下：打開這一桌的賓客名單
    let lastAssignAt = 0;

    element.addEventListener("click", async function() {

      if (element.dataset.dragMoved === "true") return;

      if (selectedGuestIds.size === 0) {
        selectElement(element);
        return;
      }

      lastAssignAt = Date.now();
      await assignSelectedGuestsToTable(table.id);

    });

    element.addEventListener("dblclick", function(event) {

      if (element.dataset.dragMoved === "true") return;

      // 剛用連點安排完賓客入座時，不要順便跳出名單
      if (Date.now() - lastAssignAt < 800) return;

      event.preventDefault();
      selectElement(element);
      showTableDetail(table.id);

    });

    floorCanvas.appendChild(element);
    makeDraggable(element, "table", table.id);

  });

  // 舞台、入口、通道
  floorItems.forEach(function(item) {

    const element = document.createElement("div");

    element.className = item.item_type + "-item";
    element.dataset.itemId = item.id;
    element.textContent = item.label || ITEM_LABELS[item.item_type];
    applyItemGeometry(element, item);

    floorCanvas.appendChild(element);
    makeDraggable(element, "item", item.id);

  });

  // 還原重畫前的選取狀態
  if (keepSelectedKey) {

    const again = floorCanvas.querySelector(
      `[data-item-id="${keepSelectedKey}"], [data-table-id="${keepSelectedKey}"]`
    );

    if (again) selectElement(again);

  }

  fitCanvasHeight();
  updateEmptyState();
  updateTableCount();
  updateInspector();
  syncSelectionOverlay();
  updateRoundTableSelectionState();

}

// 舞台、入口、通道在畫布上佔的大小（依資料算，不用等畫出來）
function floorItemRect(item) {

  const dims = getItemDims(item);
  const x = item.pos_x || 0;
  const y = item.pos_y || 0;

  return { l: x, t: y, r: x + dims.w, b: y + dims.h };

}

function computeFallbackPositions() {

  const result = new Map();

  const missing = tableData.filter(function(t) {
    return t.pos_x === null || t.pos_x === undefined;
  });

  if (missing.length === 0) return result;

  const occupied = [];

  tableData.forEach(function(t) {
    if (t.pos_x === null || t.pos_x === undefined) return;
    occupied.push({
      l: t.pos_x, t: t.pos_y || 0,
      r: t.pos_x + getTableSize(t), b: (t.pos_y || 0) + getTableSize(t)
    });
  });

  floorItems.forEach(function(item) { occupied.push(floorItemRect(item)); });

  const slots = layoutSlots(
    missing.map(function(t) { return t.category || null; }),
    occupied,
    false
  );

  missing.forEach(function(t, i) { result.set(t.id, slots[i]); });

  return result;

}

// 保留舊名稱，其他地方呼叫時仍可使用
function renderDatabaseTables() {
  renderFloor();
}


/* =========================================
   09. 尋找空位（避免新增物件互相重疊）
========================================= */

function findAvailablePosition(width, height) {

  const startX = clamp(
    viewportCenterInCanvas().x - width / 2,
    0, CANVAS_WIDTH - width
  );

  const startY = clamp(
    viewportCenterInCanvas().y - height / 2,
    0, CANVAS_HEIGHT - height
  );

  const existing = Array.from(floorCanvas.querySelectorAll(FLOOR_SELECTOR));

  function overlaps(x, y) {

    return existing.some(function(element) {

      const left = element.offsetLeft;
      const top = element.offsetTop;
      const right = left + element.offsetWidth;
      const bottom = top + element.offsetHeight;

      return !(
        x + width + 10 < left ||
        x > right + 10 ||
        y + height + 10 < top ||
        y > bottom + 10
      );

    });

  }

  // 以畫面中心為起點，往外一圈一圈找空位
  const step = 70;

  for (let ring = 0; ring < 14; ring++) {
    for (let dx = -ring; dx <= ring; dx++) {
      for (let dy = -ring; dy <= ring; dy++) {

        if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;

        const x = snap(clamp(startX + dx * step, 0, CANVAS_WIDTH - width));
        const y = snap(clamp(startY + dy * step, 0, CANVAS_HEIGHT - height));

        if (!overlaps(x, y)) return { left: x, top: y };

      }
    }
  }

  return { left: snap(startX), top: snap(startY) };

}


/* =========================================
   10. 新增圓桌（真的寫入資料庫）
========================================= */

async function addTable() {

  if (!currentWeddingId) return;

  const countInput = document.getElementById("addTableCount");
  const count = clamp(parseInt(countInput && countInput.value, 10) || 1, 1, 60);

  addTableButton.disabled = true;

  try {

    // 新增一桌：放在目前畫面中央的空位；一次新增多桌：整齊排進場地空位
    await insertTables(
      new Array(count).fill(null),
      count === 1 ? findAvailablePosition(120, 120) : null
    );

    showToast("已新增 " + count + " 桌（每桌預設 " + DEFAULT_TABLE_CAPACITY + " 人），可再拖曳調整位置");

  } catch (error) {

    console.error(error);
    showToast("新增圓桌失敗：" + error.message, "error");

  } finally {

    addTableButton.disabled = false;

  }

}

addTableButton.addEventListener("click", addTable);


/* =========================================
   11. 新增舞台、入口、通道
========================================= */

async function addFloorItem(type) {

  if (!currentWeddingId) return;

  const size = ITEM_SIZES[type];
  const position = findAvailablePosition(size.width, size.height);

  const item = {
    id: crypto.randomUUID(),
    item_type: type,
    label: ITEM_LABELS[type],
    pos_x: position.left,
    pos_y: position.top,
    width: size.width,
    height: size.height
  };

  try {

    await insertFloorItemRow(item);

    pushUndo({ type: "add-item", id: item.id });

    renderFloor();

    const created = floorCanvas.querySelector(
      `[data-item-id="${item.id}"]`
    );

    selectElement(created);

    warnIfNotSaved();

  } catch (error) {

    console.error(error);
    floorItems = floorItems.filter(i => i.id !== item.id);
    showToast("新增失敗：" + error.message, "error");

  }

}

addStageButton.addEventListener("click", () => addFloorItem("stage"));
addEntranceButton.addEventListener("click", () => addFloorItem("entrance"));
addAisleButton.addEventListener("click", () => addFloorItem("aisle"));


/* =========================================
   12. 刪除場地物件
========================================= */

deleteSelectedButton.addEventListener("click", async function() {

  if (!selectedElement) return;

  // 選取的是圓桌：沒有賓客才能刪
  if (selectedElement.dataset.tableId) {

    const table = tableData.find(t => t.id === selectedElement.dataset.tableId);
    if (!table) return;

    if (getGuestCountForTable(table.id) > 0) {
      showToast("「" + getTableName(table) + "」還有賓客，請先到桌子名單把人移出", "error");
      return;
    }

    if (!window.confirm("確定刪除「" + getTableName(table) + "」？")) return;

    const { error } = await supabaseClient
      .from("wedding_tables")
      .delete()
      .eq("id", table.id)
      .eq("wedding_id", currentWeddingId);

    if (error) {
      showToast("刪除失敗：" + error.message, "error");
      return;
    }

    selectElement(null);
    document.getElementById("tableDetail").hidden = true;
    openedTableId = null;
    await loadSeatingData();
    showToast("已刪除「" + getTableName(table) + "」");
    return;

  }

  if (!selectedElement.dataset.itemId) return;

  const id = selectedElement.dataset.itemId;
  const item = floorItems.find(i => i.id === id);

  if (!item) return;

  try {

    await deleteFloorItemRow(id);

    pushUndo({ type: "delete-item", item: { ...item } });

    selectElement(null);
    renderFloor();

    showToast("已刪除，可按「復原」找回");

  } catch (error) {

    console.error(error);
    showToast("刪除失敗：" + error.message, "error");

  }

});


/* =========================================
   13. 場地縮放
========================================= */

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 3;
const ZOOM_STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 2, 2.5, 3];

// 以 anchor（螢幕座標）為中心縮放；沒給就以畫面中心。縮放時該點在畫布上的位置不會跑掉
function setZoom(next, anchor) {

  next = clamp(Math.round(next * 1000) / 1000, MIN_ZOOM, MAX_ZOOM);

  const vr = floorViewport.getBoundingClientRect();
  const ax = anchor ? anchor.x : vr.left + vr.width / 2;
  const ay = anchor ? anchor.y : vr.top + vr.height / 2;

  const before = floorCanvas.getBoundingClientRect();
  const cx = (ax - before.left) / currentZoom;
  const cy = (ay - before.top) / currentZoom;

  currentZoom = next;
  floorCanvas.style.zoom = next;

  zoomLevel.textContent = Math.round(next * 100) + "%";
  zoomSlider.value = Math.round(next * 100);

  const after = floorCanvas.getBoundingClientRect();

  floorViewport.scrollLeft += (after.left + cx * next) - ax;
  floorViewport.scrollTop += (after.top + cy * next) - ay;

  syncSelectionOverlay();

}

function updateZoom() {
  setZoom(currentZoom);
}

zoomInButton.addEventListener("click", function() {
  const next = ZOOM_STEPS.find(function(z) { return z > currentZoom + 0.001; });
  setZoom(next || MAX_ZOOM);
});

zoomOutButton.addEventListener("click", function() {
  const smaller = ZOOM_STEPS.filter(function(z) { return z < currentZoom - 0.001; });
  setZoom(smaller.length ? smaller[smaller.length - 1] : MIN_ZOOM);
});

zoomSlider.addEventListener("input", function() {
  setZoom(Number(zoomSlider.value) / 100);
});

zoomResetButton.addEventListener("click", function() {
  setZoom(1);
});

// Ctrl（Mac 為 ⌘）＋滾輪，或觸控板雙指縮放：以滑鼠位置為中心
floorViewport.addEventListener("wheel", function(event) {

  if (!(event.ctrlKey || event.metaKey)) return;

  event.preventDefault();

  setZoom(
    currentZoom * Math.exp(-event.deltaY * 0.0015),
    { x: event.clientX, y: event.clientY }
  );

}, { passive: false });

// 直式畫布：依寬度放到最大（最多 140%），高度靠網頁往下捲動，桌子才夠大好拖曳
function fitZoomToViewport() {

  if (floorViewport.clientWidth < 50) return;

  const pad = 24;

  const fit = Math.min((floorViewport.clientWidth - pad) / CANVAS_WIDTH, 1.4);

  setZoom(Math.floor(fit * 100) / 100);

  floorViewport.scrollLeft = 0;
  floorViewport.scrollTop = 0;

}

document.getElementById("zoomFit").addEventListener("click", fitZoomToViewport);


/* =========================================
   14. 初始設定
========================================= */

undoButton.disabled = true;
updateEmptyState();

/* =========================================
   15. Supabase 登入與資料讀取
========================================= */

async function initializeSeatingPage() {

  const loginSection = document.getElementById("loginSection");
  const seatingApp = document.getElementById("seatingApp");

  try {

    const { data, error } =
      await supabaseClient.auth.getSession();

    if (error) throw error;

    // 尚未登入
    if (!data.session) {

      loginSection.hidden = false;
      seatingApp.hidden = true;

      return;
    }

    loginSection.hidden = true;
    seatingApp.hidden = false;

    // 取得目前選擇的婚禮 ID
    const selectedWeddingId =
      localStorage.getItem("selectedWeddingId");

    if (!selectedWeddingId) {
      throw new Error("請先回到管理後台選擇婚禮！");
    }

    // 確認婚禮屬於目前登入者
    const { data: wedding, error: weddingError } =
      await supabaseClient
        .from("weddings")
        .select("id")
        .eq("id", selectedWeddingId)
        .eq("owner_id", data.session.user.id)
        .single();

    if (weddingError) throw weddingError;

    currentWeddingId = wedding.id;

    await loadSeatingData();

    warnIfNotSaved();

  } catch (error) {

    console.error(error);

    showToast(
      "座位安排頁面載入失敗：" + error.message,
      "error"
    );

  }

}

// 讀取賓客、桌次、場地物件
async function loadSeatingData() {

  const guestPromise = supabaseClient
    .from("wedding_guests")
    .select("id, name, diet, table_id, rsvp_id, rsvp_guest_number, group_id, category")
    .eq("wedding_id", currentWeddingId)
    .order("created_at", { ascending: true });

  // 先嘗試連同位置欄位一起讀；若資料庫還沒加欄位，改用舊的讀法
  let tableResult = await supabaseClient
    .from("wedding_tables")
    .select("id, table_number, table_name, category, capacity, pos_x, pos_y, size")
    .eq("wedding_id", currentWeddingId)
    .order("table_number", { ascending: true });

  canSaveTableSize = true;

  if (tableResult.error) {

    // 可能只是還沒加 size 欄位：先試試不含 size 的讀法
    const noSize = await supabaseClient
      .from("wedding_tables")
      .select("id, table_number, table_name, category, capacity, pos_x, pos_y")
      .eq("wedding_id", currentWeddingId)
      .order("table_number", { ascending: true });

    if (!noSize.error) {
      tableResult = noSize;
      canSaveTableSize = false;
    }

  }

  if (tableResult.error) {

    canSaveTablePosition = false;

    tableResult = await supabaseClient
      .from("wedding_tables")
      .select("id, table_number, table_name, category, capacity")
      .eq("wedding_id", currentWeddingId)
      .order("table_number", { ascending: true });

  } else {

    canSaveTablePosition = true;

  }

  let itemResult = await supabaseClient
    .from("wedding_floor_items")
    .select("id, item_type, label, pos_x, pos_y, width, height, is_vertical")
    .eq("wedding_id", currentWeddingId)
    .order("created_at", { ascending: true });

  canSaveItemSize = true;

  // 還沒加 height 欄位時，改用舊的讀法（通道只存長度，舞台／入口大小無法儲存）
  if (itemResult.error) {

    const noHeight = await supabaseClient
      .from("wedding_floor_items")
      .select("id, item_type, label, pos_x, pos_y, width, is_vertical")
      .eq("wedding_id", currentWeddingId)
      .order("created_at", { ascending: true });

    if (!noHeight.error) {
      itemResult = noHeight;
      canSaveItemSize = false;
    }

  }

  // 資料庫還沒加 is_vertical 欄位時，改用舊的讀法（通道只能橫放）
// =========================================
// 場地物件資料讀取結果
// =========================================

if (itemResult.error) {

  canSaveFloorItems = false;
  canSaveRotation = false;
  floorItems = [];

  showToast(
    "場地資料讀取失敗：" + itemResult.error.message,
    "error"
  );

} else {

  canSaveFloorItems = true;
  canSaveRotation = true;
  floorItems = itemResult.data || [];

}

  let guestResult = await guestPromise;

  // 資料庫還沒加 category 欄位時，改用舊的讀法（賓客類別功能暫時不能存）
  if (guestResult.error) {

    canSaveGuestCategory = false;

    guestResult = await supabaseClient
      .from("wedding_guests")
      .select("id, name, diet, table_id, rsvp_id, rsvp_guest_number, group_id")
      .eq("wedding_id", currentWeddingId)
      .order("created_at", { ascending: true });

  } else {

    canSaveGuestCategory = true;

  }

  const ruleResult = await supabaseClient
    .from("wedding_seat_rules")
    .select("id, group_a, group_b, rule_type")
    .eq("wedding_id", currentWeddingId);

  if (ruleResult.error) {
    canSaveRules = false;
    ruleData = [];
  } else {
    canSaveRules = true;
    ruleData = ruleResult.data || [];
  }

  if (guestResult.error) throw guestResult.error;
  if (tableResult.error) throw tableResult.error;

  guestData = guestResult.data || [];
  tableData = tableResult.data || [];

  // 讀取每筆 RSVP 的「哪一方親友」（男方親友／女方親友／雙方共同朋友），用來快速分類
  rsvpSideMap = {};

  try {

    const rsvpResult = await supabaseClient
      .from("rsvp_responses")
      .select("id, guest_side")
      .eq("wedding_id", currentWeddingId);

    if (!rsvpResult.error) {
      (rsvpResult.data || []).forEach(function(r) {
        if (r.guest_side) rsvpSideMap[r.id] = r.guest_side;
      });
    }

  } catch (rsvpError) {
    console.warn("RSVP 親友分類讀取失敗：", rsvpError);
  }

  guestData.forEach(function(guest) {
    guest.rsvp_side = rsvpSideMap[guest.rsvp_id] || null;
  });

  renderSeatingGuests();
  renderFloor();
  updateSeatingStats();

  if (openedTableId && typeof showTableDetail === "function") {
    showTableDetail(openedTableId);
  }

}


function renderSeatingGuests() {

  const guestList = document.getElementById("guestList");
  const guestSearch = document.getElementById("guestSearch");
  const dietFilter = document.getElementById("dietFilter");

  if (!guestList) return;

  const keyword = guestSearch.value.trim().toLowerCase();
  const diet = dietFilter.value;
  const categoryFilterEl = document.getElementById("categoryFilter");

  if (categoryFilterEl) {

    const legacy = Array.from(new Set(
      guestData.map(function(g) { return g.category; })
        .filter(function(c) { return c && !CATEGORIES.includes(c); })
    ));

    const have = Array.from(categoryFilterEl.options).map(function(o) { return o.value; });

    legacy.forEach(function(c) {
      if (have.includes(c)) return;
      const option = document.createElement("option");
      option.value = c;
      option.textContent = c;
      categoryFilterEl.appendChild(option);
    });

  }

  const categoryFilter = categoryFilterEl ? categoryFilterEl.value : "all";

  // 清除已不存在的賓客選取
  const currentIds = new Set(guestData.map(guest => guest.id));

  selectedGuestIds.forEach(function(id) {
    if (!currentIds.has(id)) {
      selectedGuestIds.delete(id);
    }
  });

  // 依同行群組整理
  const guestGroups = {};

  guestData.forEach(function(guest) {

    const groupId = guest.group_id;

    if (!guestGroups[groupId]) {
      guestGroups[groupId] = [];
    }

    guestGroups[groupId].push(guest);

  });

  const groups = Object.values(guestGroups)
    .map(function(group) {

      group.sort(function(a, b) {
        return (a.rsvp_guest_number || 1) -
               (b.rsvp_guest_number || 1);
      });

      const contact = group.find(function(guest) {
        return guest.rsvp_guest_number === 1;
      }) || group[0];

      const unassigned = group.filter(function(guest) {
        return !guest.table_id;
      });

      const meatCount = unassigned.filter(function(guest) {
        return guest.diet === "meat";
      }).length;

      const vegetarianCount = unassigned.filter(function(guest) {
        return guest.diet === "vegetarian";
      }).length;

      const category =
        (group.find(function(guest) { return guest.category; }) || {}).category || null;

      const rsvpSide =
        (group.find(function(guest) { return guest.rsvp_side; }) || {}).rsvp_side || null;

      return {
        group: group,
        contact: contact,
        category: category,
        rsvpSide: rsvpSide,
        unassigned: unassigned,
        meatCount: meatCount,
        vegetarianCount: vegetarianCount
      };

    })
    .filter(function(item) {

      if (categoryFilter === "all") return true;
      if (categoryFilter === "none") return !item.category;
      return item.category === categoryFilter;

    })
    .filter(function(item) {

      // 全員都已入座的群組，不再顯示在左側
      return item.unassigned.some(function(guest) {

        const matchName =
          guest.name.toLowerCase().includes(keyword);

        const matchDiet =
          diet === "all" || guest.diet === diet;

        return matchName && matchDiet;

      });

    });

  if (groups.length === 0) {

    const allSeated = guestData.length > 0 &&
      guestData.every(guest => guest.table_id);

    guestList.innerHTML = `
      <p class="guest-empty">
        ${allSeated
          ? "🎉 所有賓客都已安排入座"
          : "目前沒有符合條件的賓客"}
      </p>
    `;

    return;

  }

  guestList.innerHTML = groups.map(function(item) {

    const groupId = item.group[0].group_id;
    const total = item.group.length;
    const pendingCount = item.unassigned.length;

    const allSelected = item.unassigned.every(function(guest) {
      return selectedGuestIds.has(guest.id);
    });

    const isExpanded = expandedGuestGroupIds.has(groupId);

    const membersHTML = item.unassigned.map(function(guest) {

      const dietLabel =
        guest.diet === "meat" ? "葷食" :
        guest.diet === "vegetarian" ? "素食" : "未設定";

      const assigned = !!guest.table_id;
      const isSelected = selectedGuestIds.has(guest.id);

      return `
        <div class="guest-group-member">

          <div class="guest-member-info">
            <span class="guest-member-name">
              ${escapeHTML(guest.name)}
            </span>

            <span class="guest-member-diet">
              ${dietLabel}
              ・待安排
            </span>
          </div>

          <button
            type="button"
            class="guest-member-select ${isSelected ? "is-selected" : ""}"
            data-guest-id="${escapeHTML(guest.id)}"
          >
            ${isSelected ? "已選取" : "選取此位"}
          </button>

        </div>
      `;

    }).join("");

    return `
      <div class="guest-group-card
                  ${allSelected ? "is-selected" : ""}
                  ${isExpanded ? "is-expanded" : ""}"
           draggable="true"
           data-group-id="${escapeHTML(groupId)}">

        <div class="guest-group-top">

          <button
            type="button"
            class="guest-group-toggle"
            aria-expanded="${isExpanded}"
          >

            <div class="guest-group-main">
              <strong class="guest-group-contact">
                ${escapeHTML(item.contact.name)}
              </strong>

              <span class="guest-group-count">
                ${pendingCount} 人${pendingCount < total ? "（已入座 " + (total - pendingCount) + "）" : ""}
              </span>
            </div>

            <span class="guest-group-arrow">⌄</span>

          </button>

          <button
            type="button"
            class="guest-group-select ${allSelected ? "is-selected" : ""}"
            data-group-id="${escapeHTML(groupId)}"
          >
            ${allSelected ? "已選取整組" : "選取整組"}
          </button>

        </div>

        <div class="guest-group-meta">

          ${item.rsvpSide
            ? `<span class="rsvp-side-badge" title="賓客在 RSVP 填的分類">RSVP・${escapeHTML(item.rsvpSide)}</span>`
            : ""}

          <select class="guest-category-select"
                  data-group-id="${escapeHTML(groupId)}"
                  title="賓客類別">
            ${categoryOptionsHTML(item.category, "未分類")}
          </select>

          ${item.meatCount > 0
            ? `<span>葷${item.meatCount}</span>`
            : ""}

          ${item.vegetarianCount > 0
            ? `<span>素${item.vegetarianCount}</span>`
            : ""}

        </div>

        <div class="guest-group-details" ${isExpanded ? "" : "hidden"}>
          ${membersHTML}
        </div>

      </div>
    `;

  }).join("");

  // 設定整組賓客的類別
  guestList.querySelectorAll(".guest-category-select")
    .forEach(function(select) {

      select.addEventListener("click", function(event) {
        event.stopPropagation();
      });

      select.addEventListener("change", async function() {
        await setGroupCategory(select.dataset.groupId, select.value || null);
      });

    });

  // 選取整組
  guestList.querySelectorAll(".guest-group-select")
    .forEach(function(button) {

      button.addEventListener("click", function() {

        const groupId = button.dataset.groupId;

        const group = guestData.filter(function(guest) {
          return guest.group_id === groupId && !guest.table_id;
        });

        const alreadySelected = group.every(function(guest) {
          return selectedGuestIds.has(guest.id);
        });

        selectedGuestIds.clear();

        if (!alreadySelected) {
          group.forEach(function(guest) {
            selectedGuestIds.add(guest.id);
          });
        }

        renderSeatingGuests();
        updateRoundTableSelectionState();

      });

    });

  // 展開或收合同行群組
  guestList.querySelectorAll(".guest-group-toggle")
    .forEach(function(button) {

      button.addEventListener("click", function() {

        const card = button.closest(".guest-group-card");
        const groupId = card.dataset.groupId;

        if (expandedGuestGroupIds.has(groupId)) {
          expandedGuestGroupIds.delete(groupId);
        } else {
          expandedGuestGroupIds.add(groupId);
        }

        renderSeatingGuests();

      });

    });

  // 單獨選取賓客
  guestList.querySelectorAll(".guest-member-select")
    .forEach(function(button) {

      button.addEventListener("click", function() {

        const guestId = button.dataset.guestId;

        const alreadySelected =
          selectedGuestIds.has(guestId);

        selectedGuestIds.clear();

        if (!alreadySelected) {
          selectedGuestIds.add(guestId);
        }

        renderSeatingGuests();
        updateRoundTableSelectionState();

      });

    });

  // 保留原本拖曳整組功能
  guestList.querySelectorAll(".guest-group-card")
    .forEach(function(card) {

      card.addEventListener("dragstart", function(event) {

        draggingGroupId = card.dataset.groupId;

        event.dataTransfer.setData(
          "text/plain",
          draggingGroupId
        );

        event.dataTransfer.effectAllowed = "move";

        card.classList.add("is-dragging");

      });

      card.addEventListener("dragend", function() {

        card.classList.remove("is-dragging");

        draggingGroupId = null;

      });

    });

}


/* =========================================
   17. 點選圓桌或拖曳群組來安排座位
========================================= */

// 更新圓桌是否可以接收賓客；類別相同的桌子會特別標示
function updateRoundTableSelectionState() {

  const hasSelectedGuests = selectedGuestIds.size > 0;

  const categories = new Set(
    guestData
      .filter(function(guest) { return selectedGuestIds.has(guest.id); })
      .map(function(guest) { return guest.category || null; })
  );

  const selectedCategory =
    categories.size === 1 ? Array.from(categories)[0] : null;

  floorCanvas.querySelectorAll(".round-table[data-db-table='true']")
    .forEach(function(element) {

      const table = tableData.find(function(t) {
        return t.id === element.dataset.tableId;
      });

      element.classList.toggle("can-assign", hasSelectedGuests);

      element.classList.toggle(
        "category-match",
        hasSelectedGuests && !!selectedCategory &&
          !!table && table.category === selectedCategory
      );

    });

}

// 設定整組賓客的類別
async function setGroupCategory(groupId, category) {

  if (!canSaveGuestCategory) {
    showToast("尚未啟用賓客類別功能，請先執行 SQL 設定。", "error");
    await loadSeatingData();
    return;
  }

  const { error } = await supabaseClient
    .from("wedding_guests")
    .update({ category: category })
    .eq("group_id", groupId)
    .eq("wedding_id", currentWeddingId);

  if (error) {
    showToast("儲存失敗：" + error.message, "error");
    return;
  }

  await loadSeatingData();

}

// 執行賓客分桌
async function assignGuestsToTable(guests, tableId) {

  if (!guests || guests.length === 0 || !tableId) return;

  const targetTable = tableData.find(function(table) {
    return table.id === tableId;
  });

  if (!targetTable) return;

  const guestIds = guests.map(guest => guest.id);

  // 計算目標桌目前人數，不重複計算這次要移動的賓客
  const assignedCount = guestData.filter(function(guest) {
    return guest.table_id === tableId && !guestIds.includes(guest.id);
  }).length;

  const remainingSeats = targetTable.capacity - assignedCount;
  const tableName = getTableName(targetTable);

  if (guests.length > remainingSeats) {

    showToast(
      tableName + " 只剩 " + Math.max(0, remainingSeats) +
      " 個位子，但您選了 " + guests.length + " 位，請換一桌。",
      "error"
    );

    return;

  }

  const { data, error } = await supabaseClient
    .from("wedding_guests")
    .update({ table_id: tableId })
    .in("id", guestIds)
    .eq("wedding_id", currentWeddingId)
    .select("id, table_id");

  if (error) {
    showToast("安排失敗：" + error.message, "error");
    return;
  }

  if (!data || data.length !== guestIds.length) {

    showToast("有部分賓客沒有更新成功，已重新讀取最新資料。", "error");
    selectedGuestIds.clear();
    await loadSeatingData();
    return;

  }

  selectedGuestIds.clear();

  try {

    await loadSeatingData();

    const conflicts = getTableConflicts(tableId);

    if (conflicts.length > 0) {
      showToast(
        "已安排，但注意：「" + conflicts[0][0] + "」與「" + conflicts[0][1] +
        "」設定為不要同桌。",
        "error"
      );
    } else {
      showToast("已安排到「" + tableName + "」");
    }

  } catch (reloadError) {

    showToast("已安排，但重新讀取失敗，請重新整理頁面。", "error");

  }

}

// 點選圓桌安排目前選取的賓客
async function assignSelectedGuestsToTable(tableId) {

  if (selectedGuestIds.size === 0) return;

  const selectedGuests = guestData.filter(function(guest) {
    return selectedGuestIds.has(guest.id);
  });

  await assignGuestsToTable(selectedGuests, tableId);

}

// 拖曳整組賓客到圓桌
async function assignGroupToTable(groupId, tableId) {

  const groupGuests = guestData.filter(function(guest) {
    return guest.group_id === groupId && !guest.table_id;
  });

  await assignGuestsToTable(groupGuests, tableId);

}


/* =========================================
   17-2. 點桌子查看名單，把人移回左側
========================================= */

let openedTableId = null;

document.addEventListener("keydown", function(event) {
  if (event.key === "Escape") {
    if (!autoSeatModal.hidden) closeAutoSeatModal();
    if (!rulesModal.hidden) closeRulesModal();
    const box = document.getElementById("tableDetail");
    if (box && !box.hidden) {
      box.hidden = true;
      openedTableId = null;
    }
  }
});

function showTableDetail(tableId) {

  openedTableId = tableId;

  const box = document.getElementById("tableDetail");
  if (!box) return;

  const table = tableData.find(t => t.id === tableId);

  if (!table) {
    box.hidden = true;
    return;
  }

  const guests = guestData.filter(g => g.table_id === tableId);

  box.hidden = false;

  box.innerHTML = `
    <div class="table-detail-card">
      <div class="table-detail-head">
        <strong>${escapeHTML(getTableName(table))}</strong>
        <span>${guests.length} / ${table.capacity} 人${
          tableVegCount(tableId) > 0 ? "・素食 " + tableVegCount(tableId) : ""
        }</span>
        <button type="button" id="closeTableDetail">✕</button>
      </div>
      ${getTableConflicts(tableId).map(function(pair) {
        return '<p class="conflict-note">⚠ 「' + escapeHTML(pair[0]) + '」與「' +
          escapeHTML(pair[1]) + '」設定為不要同桌</p>';
      }).join("")}

      <div class="table-edit-row">
        <input type="text" id="tableNameInput" value="${escapeHTML(getTableName(table))}" placeholder="桌名">
        <input type="number" id="tableCapacityInput" min="1" value="${table.capacity}" title="容納人數">
        <button type="button" id="saveTableInfoButton">儲存</button>
      </div>
      <select id="tableCategorySelect" class="table-category-select">
        ${categoryOptionsHTML(table.category || "", "桌次分類（未設定）", TABLE_CATEGORIES)}
      </select>
      ${guests.length === 0
        ? '<p class="table-detail-empty">尚無賓客</p>'
        : guests.map(g => `
          <div class="table-detail-row">
            <span>${escapeHTML(g.name)}・${g.diet === "meat" ? "葷" : g.diet === "vegetarian" ? "素" : "未設定"}</span>
            <button type="button" class="unseat-button" data-guest-id="${escapeHTML(g.id)}">
              移出
            </button>
          </div>`).join("")}
      <button type="button" id="deleteTableButton" class="delete-table-button"
        ${guests.length > 0 ? "disabled" : ""}>
        ${guests.length > 0 ? "請先移出所有賓客才能刪除此桌" : "刪除這桌"}
      </button>
    </div>
  `;

  function closeDetail() {
    box.hidden = true;
    openedTableId = null;
  }

  box.querySelector("#tableCategorySelect").addEventListener("change", async function(event) {

    const value = event.target.value || null;

    const { error } = await supabaseClient
      .from("wedding_tables")
      .update({ category: value })
      .eq("id", tableId)
      .eq("wedding_id", currentWeddingId);

    if (error) {
      showToast("更新分類失敗：" + error.message, "error");
      return;
    }

    await loadSeatingData();
    showToast("已更新桌次分類");

  });

  box.querySelector("#saveTableInfoButton").addEventListener("click", async function() {

    const name = box.querySelector("#tableNameInput").value.trim();
    const capacity = parseInt(box.querySelector("#tableCapacityInput").value, 10);

    if (!name || !(capacity >= 1)) {
      showToast("桌名不能空白，人數至少 1 人", "error");
      return;
    }

    if (capacity < guests.length) {
      showToast("這桌已有 " + guests.length + " 人，人數不能少於此數", "error");
      return;
    }

    const { error } = await supabaseClient
      .from("wedding_tables")
      .update({ table_name: name, capacity: capacity })
      .eq("id", tableId)
      .eq("wedding_id", currentWeddingId);

    if (error) {
      showToast("儲存失敗：" + error.message, "error");
      return;
    }

    await loadSeatingData();
    showToast("已儲存");

  });

  box.querySelector("#deleteTableButton").addEventListener("click", async function() {

    if (guests.length > 0) return;

    if (!window.confirm("確定刪除「" + getTableName(table) + "」？")) return;

    const { error } = await supabaseClient
      .from("wedding_tables")
      .delete()
      .eq("id", tableId)
      .eq("wedding_id", currentWeddingId);

    if (error) {
      showToast("刪除失敗：" + error.message, "error");
      return;
    }

    box.hidden = true;
    openedTableId = null;
    await loadSeatingData();
    showToast("已刪除");

  });

  box.querySelector("#closeTableDetail").addEventListener("click", closeDetail);

  // 點彈窗外面的空白處也可以關閉
  box.addEventListener("click", function(event) {
    if (event.target === box) closeDetail();
  });

  box.querySelectorAll(".unseat-button").forEach(function(btn) {
    btn.addEventListener("click", async function() {

      const guest = guestData.find(g => g.id === btn.dataset.guestId);
      if (!guest) return;

      const { error } = await supabaseClient
        .from("wedding_guests")
        .update({ table_id: null })
        .eq("id", guest.id)
        .eq("wedding_id", currentWeddingId);

      if (error) {
        showToast("移出失敗：" + error.message, "error");
        return;
      }

      await loadSeatingData();
      showTableDetail(tableId);
      showToast("已移回待安排");

    });
  });

}


/* =========================================
   18. 統計數字、搜尋、登出、啟動
========================================= */

// 依目前進度，告訴新人「下一步按哪裡」
function updateGuide() {

  const bar = document.getElementById("guideBar");
  if (!bar) return;

  const buttons = {
    addTable: document.getElementById("addTableButton"),
    quick: document.getElementById("seatWizardButton"),
    print: document.getElementById("printButton")
  };

  Object.values(buttons).forEach(function(b) { if (b) b.classList.remove("is-next"); });

  const total = guestData.length;
  const pending = guestData.filter(function(g) { return !g.table_id; });
  const totalSeats = tableData.reduce(function(n, t) { return n + t.capacity; }, 0);
  const freeSeats = totalSeats - (total - pending.length);

  let step = "";
  let text = "";
  let next = null;

  if (total === 0) {

    step = "!";
    text = "目前還沒有賓客。賓客在喜帖回覆「出席」後，會自動出現在左側。";

  } else if (tableData.length === 0) {

    step = "1";
    text = "先排場地：在「新增圓桌」旁填入桌數（賓客 " + total + " 位，約需 " +
      Math.ceil(total / DEFAULT_TABLE_CAPACITY) + " 桌）一次加好，再加入舞台、入口，拖曳微調位置。";
    next = buttons.addTable;

  } else if (pending.length > 0) {

    step = "2";

    const sidePending = { "男方親友": 0, "女方親友": 0, "雙方共同朋友": 0 };
    pending.forEach(function(g) { if (sidePending[g.rsvp_side] !== undefined) sidePending[g.rsvp_side]++; });

    text = "場地有 " + tableData.length + " 桌、剩 " + freeSeats + " 個座位。按「② 依親友分桌」：選男方／女方 → 勾選賓客 → 選朋友・同事・長輩 → 指定第幾桌。" +
      "待安排：男方 " + sidePending["男方親友"] + "、女方 " + sidePending["女方親友"] +
      "、共同 " + sidePending["雙方共同朋友"] + " 位。" +
      (freeSeats < pending.length ? "⚠ 座位不足 " + (pending.length - freeSeats) + " 位，請補開圓桌。" : "");

    next = buttons.quick;

  } else if (floorItems.length === 0) {

    step = "3";
    text = "賓客都分好桌了！記得加上舞台、入口，拖曳微調後按「🖨 列印／PDF」。";
    next = buttons.addTable;

  } else {

    step = "✓";
    text = "全部排好了！點圓桌可以檢查或調整，滿意後按「🖨 列印／PDF」或「⬇ 匯出名單」。";
    next = buttons.print;

  }

  bar.innerHTML =
    '<span class="guide-step">' + step + '</span><span>' + text + '</span>';

  if (next) next.classList.add("is-next");

  // 沒手動點過步驟列時，自動跳到目前該做的步驟
  if (!stepPinned) {
    setStep(step === "1" || step === "!" ? 1 : step === "2" ? 2 : 3);
  }

  renderIssuePanel();

}

/* =========================================
   步驟列（① 排場地 → ② 排人 → ③ 輸出）與右側檢查清單
========================================= */

let activeStep = 1;
let stepPinned = false;

function setStep(n) {

  activeStep = n;

  document.querySelectorAll(".step-tab").forEach(function(b) {
    b.classList.toggle("is-active", Number(b.dataset.step) === n);
  });

  document.querySelectorAll(".floor-actions .action-group").forEach(function(g) {
    g.hidden = Number(g.dataset.step) !== n;
  });

}

document.querySelectorAll(".step-tab").forEach(function(b) {
  b.addEventListener("click", function() {
    stepPinned = true;
    setStep(Number(b.dataset.step));
  });
});

function renderIssuePanel() {

  const box = document.getElementById("issuePanel");
  if (!box) return;

  let issues = [];

  try {
    issues = checkSeatingIssues();
  } catch (error) {
    console.error(error);
  }

  box.innerHTML = issues.length === 0
    ? '<p class="issue-ok">✓ 目前沒有發現問題</p>'
    : '<ul>' + issues.map(function(t) { return '<li>' + escapeHTML(t) + '</li>'; }).join("") + '</ul>';

}

function updateSeatingStats() {

  const assignedCount = guestData.filter(guest => guest.table_id).length;

  document.getElementById("totalGuests").textContent = guestData.length;
  document.getElementById("assignedGuests").textContent = assignedCount;
  document.getElementById("unassignedGuests").textContent =
    guestData.length - assignedCount;
  document.getElementById("totalTables").textContent = tableData.length;

  updateGuide();

}

document.getElementById("guestSearch")
  .addEventListener("input", renderSeatingGuests);

document.getElementById("dietFilter")
  .addEventListener("change", renderSeatingGuests);

document.getElementById("categoryFilter")
  .addEventListener("change", renderSeatingGuests);

// 類別篩選的選項由 CATEGORIES 產生，不用另外在 HTML 維護
CATEGORIES.forEach(function(category) {

  const option = document.createElement("option");
  option.value = category;
  option.textContent = category;

  document.getElementById("categoryFilter").appendChild(option);

});

document.getElementById("logoutButton")
  .addEventListener("click", async function() {

    const { error } = await supabaseClient.auth.signOut();

    if (error) {
      showToast("登出失敗：" + error.message, "error");
      return;
    }

    window.location.href = "./admin.html";

  });

initializeSeatingPage();

/* =========================================
   19. 自動排桌建議（先預覽，確認後才套用）
========================================= */

const autoSeatModal = document.getElementById("autoSeatModal");

function dietLabel(diet) {
  return diet === "meat" ? "葷" : diet === "vegetarian" ? "素" : "?";
}

// 依類別、同行群組、桌子容量，算出一份排桌草稿（不會寫入資料庫）
function buildAutoSeatPlan(vegCluster) {

  const tables = tableData.slice().sort(function(a, b) {
    return a.table_number - b.table_number;
  });

  const remaining = new Map();
  const tableCategory = new Map();
  const tableVeg = new Map();

  tables.forEach(function(table) {

    const seated = guestData.filter(function(g) {
      return g.table_id === table.id;
    });

    remaining.set(table.id, table.capacity - seated.length);

    tableVeg.set(table.id, seated.filter(function(g) {
      return g.diet === "vegetarian";
    }).length);

    const seatedCategory =
      (seated.find(function(g) { return g.category; }) || {}).category || null;

    tableCategory.set(table.id, table.category || seatedCategory);

  });

  // 整理成同行群組
  const byGroup = {};

  guestData.forEach(function(guest) {
    (byGroup[guest.group_id] = byGroup[guest.group_id] || []).push(guest);
  });

  const apartMap = new Map();

  ruleData.filter(function(r) { return r.rule_type === "apart"; }).forEach(function(r) {
    if (!apartMap.has(r.group_a)) apartMap.set(r.group_a, new Set());
    if (!apartMap.has(r.group_b)) apartMap.set(r.group_b, new Set());
    apartMap.get(r.group_a).add(r.group_b);
    apartMap.get(r.group_b).add(r.group_a);
  });

  const seatedTablesOf = {};

  guestData.forEach(function(g) {
    if (!g.table_id) return;
    (seatedTablesOf[g.group_id] = seatedTablesOf[g.group_id] || []).push(g.table_id);
  });

  let groups = Object.values(byGroup)
    .map(function(members) {

      members.sort(function(a, b) {
        return (a.rsvp_guest_number || 1) - (b.rsvp_guest_number || 1);
      });

      return {
        groupIds: [members[0].group_id],
        apart: new Set(apartMap.get(members[0].group_id) || []),
        members: null,
        pending: members.filter(function(g) { return !g.table_id; }),
        seatedTableIds: Array.from(new Set(
          members.filter(function(g) { return g.table_id; })
                 .map(function(g) { return g.table_id; })
        )),
        category:
          (members.find(function(g) { return g.category; }) || {}).category || null,
        contact:
          members.find(function(g) { return g.rsvp_guest_number === 1; }) || members[0]
      };

    })
    .filter(function(group) { return group.pending.length > 0; })
    .filter(function(group) { return !autoSeatScope || autoSeatScope(group); });

  // 同桌規則的準備：每桌目前有哪些同行、每組不能同桌的對象
  const tableGroups = new Map();

  tables.forEach(function(t) {
    tableGroups.set(t.id, new Set(
      guestData.filter(function(g) { return g.table_id === t.id; })
               .map(function(g) { return g.group_id; })
    ));
  });

  function hasConflict(group, tableId) {
    const present = tableGroups.get(tableId);
    return Array.from(group.apart).some(function(id) { return present.has(id); });
  }

  const plan = new Map();      // tableId -> [{ group, guests }]
  const unplaced = [];
  const designated = [];       // 這次新設為「素食桌」的桌子
  const vegTableIds = new Set();

  // 素食者集中：把所有素食者先排進素食桌，其餘的人再照一般規則排
  if (vegCluster) {

    const vegEntries = [];

    groups.forEach(function(group) {

      const veg = group.pending.filter(function(g) { return g.diet === "vegetarian"; });

      if (veg.length === 0) return;

      vegEntries.push({
        group: group,
        guests: veg,
        vegPull: true,
        mixed: veg.length < group.pending.length
      });

      group.pending = group.pending.filter(function(g) { return g.diet !== "vegetarian"; });

    });

    if (vegEntries.length > 0) {

      const vegTables = tables.filter(function(t) { return t.category === "素食桌"; });

      const needSeats = vegEntries.reduce(function(n, e) { return n + e.guests.length; }, 0);

      let freeSeats = vegTables.reduce(function(n, t) { return n + remaining.get(t.id); }, 0);

      // 素食桌不夠時，拿「還沒有人坐、也沒設分類」的空桌來當素食桌
      tables.forEach(function(t) {

        if (freeSeats >= needSeats) return;
        if (t.category && t.category !== "其他") return;
        if (remaining.get(t.id) !== t.capacity) return;

        vegTables.push(t);
        designated.push({ id: t.id, prev: t.category || null });
        freeSeats += remaining.get(t.id);

      });

      vegTables.forEach(function(t) { vegTableIds.add(t.id); });

      vegEntries
        .sort(function(a, b) { return b.guests.length - a.guests.length; })
        .forEach(function(entry) {

          const need = entry.guests.length;

          const target = vegTables
            .filter(function(t) {
              return remaining.get(t.id) >= need && !hasConflict(entry.group, t.id);
            })
            .sort(function(a, b) {
              return (remaining.get(a.id) - need) - (remaining.get(b.id) - need) ||
                     a.table_number - b.table_number;
            })[0];

          if (!target) {
            unplaced.push({
              contact: entry.group.contact,
              pending: entry.guests,
              category: "素食"
            });
            return;
          }

          remaining.set(target.id, remaining.get(target.id) - need);
          tableVeg.set(target.id, (tableVeg.get(target.id) || 0) + need);
          entry.group.groupIds.forEach(function(id) { tableGroups.get(target.id).add(id); });

          if (!plan.has(target.id)) plan.set(target.id, []);
          plan.get(target.id).push(entry);

        });

    }

    groups = groups.filter(function(group) { return group.pending.length > 0; });

  }

  // 「要同桌」的群組，合併成一個整體一起排
  const togetherRules = ruleData.filter(function(r) { return r.rule_type === "together"; });

  if (togetherRules.length > 0) {

    const byId = new Map();
    const parent = new Map();

    groups.forEach(function(g) {
      byId.set(g.groupIds[0], g);
      parent.set(g.groupIds[0], g.groupIds[0]);
    });

    function find(x) {
      while (parent.get(x) !== x) {
        parent.set(x, parent.get(parent.get(x)));
        x = parent.get(x);
      }
      return x;
    }

    togetherRules.forEach(function(r) {

      const hasA = byId.has(r.group_a);
      const hasB = byId.has(r.group_b);

      if (hasA && hasB) {
        parent.set(find(r.group_a), find(r.group_b));
      } else if (hasA || hasB) {
        // 對方已經全部入座：這組優先去對方所在的桌子
        const mine = byId.get(hasA ? r.group_a : r.group_b);
        (seatedTablesOf[hasA ? r.group_b : r.group_a] || []).forEach(function(t) {
          if (!mine.seatedTableIds.includes(t)) mine.seatedTableIds.push(t);
        });
      }

    });

    const clusters = new Map();

    groups.forEach(function(g) {
      const root = find(g.groupIds[0]);
      if (!clusters.has(root)) clusters.set(root, []);
      clusters.get(root).push(g);
    });

    groups = Array.from(clusters.values()).map(function(list) {

      if (list.length === 1) return list[0];

      return {
        groupIds: list.reduce(function(a, g) { return a.concat(g.groupIds); }, []),
        apart: new Set(list.reduce(function(a, g) { return a.concat(Array.from(g.apart)); }, [])),
        members: list,
        pending: list.reduce(function(a, g) { return a.concat(g.pending); }, []),
        seatedTableIds: Array.from(new Set(
          list.reduce(function(a, g) { return a.concat(g.seatedTableIds); }, [])
        )),
        category: (list.find(function(g) { return g.category; }) || {}).category || null,
        contact: { name: list.map(function(g) { return g.contact.name; }).join("＋") }
      };

    });

  }

  // 主桌先排，再依類別順序；同類別人數多的先排
  function rank(group) {
    return categoryRank(group.category);
  }

  groups.sort(function(a, b) {
    return rank(a) - rank(b) || b.pending.length - a.pending.length;
  });

  // 有素食的同行，優先放進「已經有素食」的桌子，讓素食集中、餐廳好備餐
  function bestFit(candidates, need, hasVeg) {

    function vegRank(table) {
      return hasVeg && tableVeg.get(table.id) > 0 ? 0 : 1;
    }

    return candidates.slice().sort(function(a, b) {
      return vegRank(a) - vegRank(b) ||
             (remaining.get(a.id) - need) - (remaining.get(b.id) - need) ||
             a.table_number - b.table_number;
    })[0] || null;

  }

  // 排不進去的「要同桌」組合，會拆回原本的各組再試一次
  const queue = groups.slice();
  const brokenTogether = [];

  for (let qi = 0; qi < queue.length; qi++) { (function(group) {

    const need = group.pending.length;

    const vegInGroup = group.pending.filter(function(g) {
      return g.diet === "vegetarian";
    }).length;

    function fits(table) {
      return remaining.get(table.id) >= need && !hasConflict(group, table.id);
    }

    // 1. 同行已有人入座的桌子
    let target = tables.find(function(t) {
      return group.seatedTableIds.includes(t.id) && fits(t);
    }) || null;

    // 2. 類別相同的桌子
    if (!target && group.category) {
      target = bestFit(tables.filter(function(t) {
        return t.category === group.category && fits(t);
      }), need, vegInGroup > 0);
    }

    // 3. 沒有指定類別的桌子（不混不同類別、不佔用主桌）
    if (!target && group.category !== "主桌") {
      target = bestFit(tables.filter(function(t) {

        if (!fits(t)) return false;
        if (t.category === "主桌") return false;
        if (t.category && t.category !== "其他") return false;
        if (vegTableIds.has(t.id)) return false;

        const current = tableCategory.get(t.id);
        return !current || !group.category || current === group.category;

      }), need, vegInGroup > 0);
    }

    if (!target) {

      if (group.members) {
        brokenTogether.push(group.contact.name);
        group.members.forEach(function(m) { queue.push(m); });
      } else {
        unplaced.push(group);
      }

      return;

    }

    remaining.set(target.id, remaining.get(target.id) - need);
    tableVeg.set(target.id, (tableVeg.get(target.id) || 0) + vegInGroup);
    group.groupIds.forEach(function(id) { tableGroups.get(target.id).add(id); });

    if (!tableCategory.get(target.id) && group.category) {
      tableCategory.set(target.id, group.category);
    }

    if (!plan.has(target.id)) plan.set(target.id, []);
    plan.get(target.id).push({ group: group, guests: group.pending });

  })(queue[qi]); }

  return {
    plan: plan,
    unplaced: unplaced,
    tables: tables,
    designated: designated,
    brokenTogether: brokenTogether
  };

}

let pendingAutoSeatPlan = null;
let autoSeatScope = null;   // 設定後，自動排桌只處理符合條件的賓客組（依親友分桌用）

function closeAutoSeatModal() {
  autoSeatModal.hidden = true;
  pendingAutoSeatPlan = null;
  autoSeatScope = null;
}

// 排不進去的賓客，各類型還需要補開哪幾桌（每個項目 = 一張新桌的類型）
function missingTableCategories(result) {

  const byCategory = new Map();

  result.unplaced.forEach(function(g) {

    // 單組人數比一桌還多的，要手動拆桌，不在這裡補
    if (g.pending.length > DEFAULT_TABLE_CAPACITY) return;

    const category = g.category === "素食" ? "素食桌" : (g.category || null);
    if (!byCategory.has(category)) byCategory.set(category, []);
    byCategory.get(category).push(g.pending.length);

  });

  const list = [];

  byCategory.forEach(function(sizes, category) {
    const need = countNewTables(sizes, [], DEFAULT_TABLE_CAPACITY);
    for (let i = 0; i < need; i++) list.push(category);
  });

  return list;

}

function openAutoSeatPreview(vegCluster) {

  if (vegCluster === undefined || typeof vegCluster !== "boolean") {
    vegCluster = true;   // 預設：素食者集中
  }

  if (tableData.length === 0) {
    showToast("請先新增圓桌", "error");
    return;
  }

  const result = buildAutoSeatPlan(vegCluster);
  result.vegCluster = vegCluster;
  pendingAutoSeatPlan = result;

  const placedCount = Array.from(result.plan.values())
    .reduce(function(sum, entries) {
      return sum + entries.reduce(function(n, e) { return n + e.guests.length; }, 0);
    }, 0);

  const unplacedCount = result.unplaced
    .reduce(function(n, g) { return n + g.pending.length; }, 0);

  if (placedCount === 0 && unplacedCount === 0) {
    showToast("沒有待安排的賓客");
    return;
  }

  const hasAnyCategory = guestData.some(function(g) { return g.category; });

  // 有多少素食者被迫與同行的家人分開
  const splitCount = Array.from(result.plan.values()).reduce(function(n, entries) {
    return n + entries.reduce(function(m, e) {
      return m + (e.vegPull && e.mixed ? e.guests.length : 0);
    }, 0);
  }, 0);

  const tablesHTML = result.tables
    .filter(function(table) { return result.plan.has(table.id); })
    .map(function(table) {

      const entries = result.plan.get(table.id);
      const added = entries.reduce(function(n, e) { return n + e.guests.length; }, 0);
      const current = guestData.filter(function(g) { return g.table_id === table.id; }).length;

      const vegTotal = tableVegCount(table.id) + entries.reduce(function(n, e) {
        return n + e.guests.filter(function(g) { return g.diet === "vegetarian"; }).length;
      }, 0);

      return `
        <div class="auto-seat-table">
          <div class="auto-seat-table-head">
            <strong>${escapeHTML(getTableName(table))}</strong>
            ${table.category
              ? `<em class="table-category">${escapeHTML(table.category)}</em>`
              : result.designated.some(function(d) { return d.id === table.id; })
                ? '<em class="table-category">素食桌（新設）</em>'
                : ""}
            <span>＋${added} 人（${current + added} / ${table.capacity}）${vegTotal > 0 ? "・素食 " + vegTotal : ""}</span>
          </div>
          ${entries.map(function(e) {

            if (e.vegPull) {
              return `<div class="auto-seat-row">
                ${e.guests.map(function(g) { return escapeHTML(g.name); }).join("、")}
                <small>素食${e.mixed ? "・與「" + escapeHTML(e.group.contact.name) + "」同行分開" : ""}</small>
              </div>`;
            }

            return `<div class="auto-seat-row">
              ${escapeHTML(e.group.contact.name)}${e.guests.length > 1 ? " 等 " + e.guests.length + " 人" : ""}
              ${e.group.category ? `<small>${escapeHTML(e.group.category)}</small>` : ""}
            </div>`;

          }).join("")}
        </div>`;

    }).join("");

  const unplacedHTML = unplacedCount === 0 ? "" : `
    <div class="auto-seat-unplaced">
      <strong>以下 ${unplacedCount} 人排不進去，請手動處理或新增圓桌：</strong>
      ${result.unplaced.map(function(g) {

        const maxCapacity = Math.max.apply(null, tableData.map(function(t) { return t.capacity; }));

        const reason =
          g.pending.length > maxCapacity ? "人數超過單桌容量，需手動拆桌"
          : g.category && !tableData.some(function(t) { return t.category === g.category; })
            ? "沒有「" + g.category + "」類別的桌子"
            : g.apart && g.apart.size > 0
              ? "空位不足，或受「不要同桌」限制"
              : "空位不足";

        return `<div class="auto-seat-row">${escapeHTML(g.contact.name)}
          ${g.pending.length > 1 ? "等 " + g.pending.length + " 人" : ""}
          <small>${escapeHTML(reason)}</small></div>`;

      }).join("")}
      ${missingTableCategories(result).length > 0
        ? '<button type="button" id="addMissingTables" class="auto-seat-add">＋ 補開 ' +
          missingTableCategories(result).length + ' 桌後重新安排</button>'
        : ""}
    </div>`;

  autoSeatModal.hidden = false;

  autoSeatModal.innerHTML = `
    <div class="table-detail-card auto-seat-card">
      <div class="table-detail-head">
        <strong>自動排桌建議</strong>
        <span>可安排 ${placedCount} 人</span>
        <button type="button" id="closeAutoSeat">✕</button>
      </div>
      <label class="auto-seat-option">
        <input type="checkbox" id="vegClusterOption" ${vegCluster ? "checked" : ""}>
        素食者集中到素食桌（推薦）
      </label>
      ${vegCluster && splitCount > 0
        ? '<p class="auto-seat-note">有 ' + splitCount + ' 位素食者會與同行家人分開坐；不想分開請取消勾選。</p>'
        : ""}
      ${result.brokenTogether.length > 0
        ? '<p class="auto-seat-note">⚠ 這些「要同桌」放不進同一桌，已分開安排：' +
          result.brokenTogether.map(escapeHTML).join("；") + '</p>'
        : ""}
      ${hasAnyCategory ? "" : '<p class="table-detail-empty">賓客尚未設定類別，會依人數把桌子排滿。</p>'}
      ${tablesHTML || '<p class="table-detail-empty">沒有可以安排的桌子</p>'}
      ${unplacedHTML}
      <div class="auto-seat-actions">
        <button type="button" id="cancelAutoSeat">取消</button>
        <button type="button" id="applyAutoSeat" ${placedCount === 0 ? "disabled" : ""}>
          套用建議
        </button>
      </div>
    </div>
  `;

  autoSeatModal.querySelector("#vegClusterOption").addEventListener("change", function(event) {
    openAutoSeatPreview(event.target.checked);
  });

  const addMissing = autoSeatModal.querySelector("#addMissingTables");

  if (addMissing) {
    addMissing.addEventListener("click", async function() {

      const categories = missingTableCategories(result);

      if (!window.confirm("要補開 " + categories.length + " 桌嗎？新桌會排在場地的空位。")) return;

      addMissing.disabled = true;

      try {
        await insertTables(categories);
        openAutoSeatPreview(vegCluster);
      } catch (error) {
        console.error(error);
        showToast("補開桌子失敗：" + error.message, "error");
        addMissing.disabled = false;
      }

    });
  }

  autoSeatModal.querySelector("#closeAutoSeat").addEventListener("click", closeAutoSeatModal);
  autoSeatModal.querySelector("#cancelAutoSeat").addEventListener("click", closeAutoSeatModal);
  autoSeatModal.querySelector("#applyAutoSeat").addEventListener("click", applyAutoSeatPlan);

}

autoSeatModal.addEventListener("click", function(event) {
  if (event.target === autoSeatModal) closeAutoSeatModal();
});

async function applyAutoSeatPlan() {

  if (!pendingAutoSeatPlan) return;

  const applyButton = autoSeatModal.querySelector("#applyAutoSeat");
  applyButton.disabled = true;

  const allIds = [];
  const designated = pendingAutoSeatPlan.designated || [];
  const designatedDone = [];

  try {

    // 還沒分類的桌子，依坐進去的賓客類型自動標上類型（例如「男方・朋友」）
    for (const [tableId, entries] of pendingAutoSeatPlan.plan) {

      const table = tableData.find(function(t) { return t.id === tableId; });

      if (!table || table.category || designated.some(function(d) { return d.id === tableId; })) continue;

      const label = (entries.find(function(e) {
        return !e.vegPull && e.group.category;
      }) || {}).group;

      if (label && label.category) designated.push({ id: tableId, prev: null, to: label.category });

    }

    for (const d of designated) {

      const { error } = await supabaseClient
        .from("wedding_tables")
        .update({ category: d.to || "素食桌" })
        .eq("id", d.id)
        .eq("wedding_id", currentWeddingId);

      if (error) throw error;

      designatedDone.push(d);

    }

    for (const [tableId, entries] of pendingAutoSeatPlan.plan) {

      const ids = entries.flatMap(function(e) {
        return e.guests.map(function(g) { return g.id; });
      });

      const { error } = await supabaseClient
        .from("wedding_guests")
        .update({ table_id: tableId })
        .in("id", ids)
        .eq("wedding_id", currentWeddingId);

      if (error) throw error;

      allIds.push(...ids);

    }

    pushUndo({ type: "auto-seat", ids: allIds, designated: designated });

    closeAutoSeatModal();
    await loadSeatingData();
    showToast("已安排 " + allIds.length + " 位賓客，不滿意可按「復原」");

  } catch (error) {

    console.error(error);
    showToast("套用失敗：" + error.message, "error");

    // 失敗時把已寫入的部分還原，避免只排一半
    for (const d of designatedDone) {
      await supabaseClient
        .from("wedding_tables")
        .update({ category: d.prev })
        .eq("id", d.id)
        .eq("wedding_id", currentWeddingId);
    }

    if (allIds.length > 0) {
      await supabaseClient
        .from("wedding_guests")
        .update({ table_id: null })
        .in("id", allIds)
        .eq("wedding_id", currentWeddingId);
    }

    closeAutoSeatModal();
    await loadSeatingData();

  }

}



/* =========================================
   20. 列印／匯出 PDF 與餐廳名單
========================================= */

function getSeatedGuestsByTable() {

  return tableData
    .slice()
    .sort(function(a, b) { return a.table_number - b.table_number; })
    .map(function(table) {

      return {
        table: table,
        guests: guestData.filter(function(g) { return g.table_id === table.id; })
      };

    });

}

/* =========================================
   輸出前的座位建議檢查（參考婚宴座位安排常見錯誤）
   - 還沒入座的賓客、超過桌容量
   - 同行的人被拆到不同桌
   - 「不要同桌」的規則被違反、「要同桌」的規則沒做到
   - 主家席（類別為「主桌」）沒有設、或離舞台太遠
========================================= */

function isMainTable(table) {
  return !!table && String(table.category || "").indexOf("主桌") !== -1;
}

function checkSeatingIssues() {

  const issues = [];

  const unseated = guestData.filter(function(g) { return !g.table_id; });
  if (unseated.length > 0) {
    issues.push("還有 " + unseated.length + " 位賓客沒有安排桌次");
  }

  tableData.forEach(function(table) {
    const count = guestData.filter(function(g) { return g.table_id === table.id; }).length;
    if (table.capacity > 0 && count > table.capacity) {
      issues.push(getTableName(table) + " 超過桌容量（" + count + " / " + table.capacity + " 人）");
    }
  });

  // 同行群組：名字用群組裡的第一位
  const byGroup = {};
  guestData.forEach(function(g) {
    (byGroup[g.group_id] = byGroup[g.group_id] || []).push(g);
  });

  function groupName(id) {
    const members = byGroup[id] || [];
    return members.length ? members[0].name + (members.length > 1 ? "等" + members.length + "人" : "") : "（未知）";
  }

  function tablesOf(id) {
    return new Set((byGroup[id] || []).filter(function(g) { return g.table_id; })
      .map(function(g) { return g.table_id; }));
  }

  Object.keys(byGroup).forEach(function(id) {
    if (byGroup[id].length < 2) return;
    if (tablesOf(id).size > 1) {
      issues.push("同行的 " + groupName(id) + " 被分到不同桌");
    }
  });

  ruleData.forEach(function(r) {
    const ta = tablesOf(r.group_a);
    const tb = tablesOf(r.group_b);
    if (ta.size === 0 || tb.size === 0) return;

    const shared = Array.from(ta).some(function(t) { return tb.has(t); });

    if (r.rule_type === "apart" && shared) {
      issues.push(groupName(r.group_a) + " 和 " + groupName(r.group_b) + " 設定「不要同桌」，但被排在同一桌");
    }
    if (r.rule_type === "together" && !shared) {
      issues.push(groupName(r.group_a) + " 和 " + groupName(r.group_b) + " 設定「要同桌」，但不在同一桌");
    }
  });

  // 主家席：要有，且在最靠近舞台的幾桌之內
  const mainTables = tableData.filter(isMainTable);

  if (tableData.length > 0 && mainTables.length === 0) {
    issues.push("沒有任何桌子的類別是「主桌」（主家席），圖上無法標示");
  } else {

    const stageEl = floorCanvas.querySelector(".stage-item");

    if (stageEl && mainTables.length > 0) {

      const sx = stageEl.offsetLeft + stageEl.offsetWidth / 2;
      const sy = stageEl.offsetTop + stageEl.offsetHeight / 2;

      const ranked = Array.from(floorCanvas.querySelectorAll(".round-table"))
        .map(function(el) {
          return {
            id: el.dataset.tableId,
            d: Math.hypot(el.offsetLeft + el.offsetWidth / 2 - sx, el.offsetTop + el.offsetHeight / 2 - sy)
          };
        })
        .sort(function(a, b) { return a.d - b.d; });

      const nearest = new Set(ranked.slice(0, Math.max(2, mainTables.length + 1)).map(function(r) { return r.id; }));

      mainTables.forEach(function(table) {
        if (ranked.some(function(r) { return r.id === table.id; }) && !nearest.has(table.id)) {
          issues.push(getTableName(table) + "（主家席）離舞台偏遠，通常主家席會靠近舞台");
        }
      });

    }

  }

  return issues;

}

// 有提醒事項就列出來問要不要繼續輸出；回傳 true 表示繼續
function confirmSeatingIssues() {

  const issues = checkSeatingIssues();

  if (issues.length === 0) return true;

  const shown = issues.slice(0, 10).map(function(t) { return "・" + t; }).join("\n");
  const more = issues.length > 10 ? "\n…還有 " + (issues.length - 10) + " 項" : "";

  return window.confirm("輸出前提醒（共 " + issues.length + " 項）：\n\n" + shown + more + "\n\n仍要繼續輸出嗎？");

}

/* =========================================
   賓客名單（展示版）：只有桌號與姓名
   不含葷素、類別、人數統計、未入座名單等內部資訊
========================================= */

function printGuestDisplay() {

  if (!confirmSeatingIssues()) return;

  const rows = getSeatedGuestsByTable().filter(function(row) { return row.guests.length > 0; });

  if (rows.length === 0) {
    showToast("還沒有任何賓客入座", "error");
    return;
  }

  const cards = rows.map(function(row) {
    return '<div class="print-table-card"><div class="print-table-head"><strong>' +
      escapeHTML(getTableName(row.table)) + '</strong></div><ul>' +
      row.guests.map(function(g) { return '<li>' + escapeHTML(g.name) + '</li>'; }).join("") +
      '</ul></div>';
  }).join("");

  const area = document.createElement("div");
  area.id = "printArea";
  area.className = "guest-display-print";
  area.innerHTML = '<section class="print-page print-last"><h1>婚宴座位表</h1>' +
    '<div class="print-table-grid">' + cards + '</div></section>';

  document.body.appendChild(area);

  function cleanup() {
    area.remove();
    window.removeEventListener("afterprint", cleanup);
  }

  window.addEventListener("afterprint", cleanup);

  setTimeout(function() { window.print(); }, 150);

}

document.getElementById("printGuestDisplayButton")
  .addEventListener("click", printGuestDisplay);

function printSeatingChart() {

  if (!confirmSeatingIssues()) return;

  const elements = Array.from(floorCanvas.querySelectorAll(FLOOR_SELECTOR));

  if (elements.length === 0) {
    showToast("場地上還沒有任何物件", "error");
    return;
  }

  // 計算場地內容的範圍，只印有東西的區域
  let minX = Infinity, minY = Infinity, maxX = 0, maxY = 0;

  elements.forEach(function(el) {
    minX = Math.min(minX, el.offsetLeft);
    minY = Math.min(minY, el.offsetTop);
    maxX = Math.max(maxX, el.offsetLeft + el.offsetWidth);
    maxY = Math.max(maxY, el.offsetTop + el.offsetHeight);
  });

  // 四周只留 16px（讓場地圖盡量放大，仍避免入口、通道貼到列印邊界）
  minX = Math.max(0, minX - 16);
  minY = Math.max(0, minY - 16);
  maxX += 16;
  maxY += 16;

  const boxWidth = maxX - minX;
  const boxHeight = maxY - minY;

  // 場地圖固定印在第 1 頁：A4 橫式、直式各算一次放大倍率，挑放得比較大的。
  // 桌子少 → 圖放大；桌子多（畫面變高）→ 自動縮小或改直式，整張圖保證留在同一頁內
  const PRINT_MARGIN_MM = 8;
  const printTitleBlock = 22 * 1.3 + 8 + 12;   // 標題字級 + 下方間距 + 安全空間

  function printRegion(landscape) {
    const pw = ((landscape ? 297 : 210) - PRINT_MARGIN_MM * 2) * MM_TO_PX;
    const ph = ((landscape ? 210 : 297) - PRINT_MARGIN_MM * 2) * MM_TO_PX;
    return {
      pageH: Math.floor(ph) - 8,                 // 第 1 頁整頁高（留 8px 避免誤差多出空白頁）
      w: pw - 8,
      h: ph - printTitleBlock - 12
    };
  }

  const landRegion = printRegion(true);
  const portRegion = printRegion(false);
  const landScale = Math.min(landRegion.w / boxWidth, landRegion.h / boxHeight);
  const portScale = Math.min(portRegion.w / boxWidth, portRegion.h / boxHeight);
  const landscape = landScale >= portScale;
  const printReg = landscape ? landRegion : portRegion;
  const scale = landscape ? landScale : portScale;

  const inner = document.createElement("div");
  inner.className = "print-chart-inner";
  inner.style.width = CANVAS_WIDTH + "px";
  inner.style.height = CANVAS_HEIGHT + "px";
  inner.style.transform =
    "scale(" + scale + ") translate(" + (-minX) + "px, " + (-minY) + "px)";

  elements.forEach(function(el) {
    const clone = el.cloneNode(true);
    clone.classList.remove("selected", "can-assign", "category-match", "is-moving");
    inner.appendChild(clone);
  });

  const wrap = document.createElement("div");
  wrap.className = "print-chart-wrap";
  wrap.style.width = Math.floor(boxWidth * scale) + "px";
  wrap.style.height = Math.floor(boxHeight * scale) + "px";
  wrap.style.overflow = "hidden";   // 超出範圍的空白畫布不可以溢到下一頁
  // 整張圖當成「不可切開的一塊」：否則瀏覽器會用縮放前的版面高度，把下排的桌子在分頁處切開
  wrap.style.display = "inline-block";
  wrap.style.verticalAlign = "top";
  wrap.style.breakInside = "avoid";
  wrap.appendChild(inner);

  const rows = getSeatedGuestsByTable();

  const tableCards = rows.map(function(row) {

    const meat = row.guests.filter(function(g) { return g.diet === "meat"; }).length;
    const veg = row.guests.filter(function(g) { return g.diet === "vegetarian"; }).length;

    return `
      <div class="print-table-card">
        <div class="print-table-head">
          <strong>${escapeHTML(getTableName(row.table))}</strong>
          ${row.table.category ? `<em>${escapeHTML(row.table.category)}</em>` : ""}
          <span>${row.guests.length} / ${row.table.capacity} 人</span>
        </div>
        <ol>
          ${row.guests.map(function(g) {
            return `<li>${escapeHTML(g.name)}${g.diet === "vegetarian" ? " <small>（素）</small>" : ""}</li>`;
          }).join("") || "<li class='print-empty'>尚無賓客</li>"}
        </ol>
        <p class="print-diet">葷 ${meat}　素 ${veg}</p>
      </div>`;

  }).join("");

  const totalMeat = guestData.filter(function(g) { return g.table_id && g.diet === "meat"; }).length;
  const totalVeg = guestData.filter(function(g) { return g.table_id && g.diet === "vegetarian"; }).length;
  const unseated = guestData.filter(function(g) { return !g.table_id; });

  const summaryRows = rows.map(function(row) {

    const meat = row.guests.filter(function(g) { return g.diet === "meat"; }).length;
    const veg = row.guests.filter(function(g) { return g.diet === "vegetarian"; }).length;

    return `<tr>
      <td>${escapeHTML(getTableName(row.table))}</td>
      <td>${escapeHTML(row.table.category || "")}</td>
      <td>${row.guests.length}</td><td>${meat}</td><td>${veg}</td>
    </tr>`;

  }).join("");

  const area = document.createElement("div");
  area.id = "printArea";

  area.innerHTML = `
    <section class="print-page print-chart-page" style="height:${printReg.pageH}px;overflow:hidden;text-align:center">
      <h1>婚宴座位圖（內部版）</h1>
    </section>
    <section class="print-page">
      <h2>各桌名單（內部版・含葷素）</h2>
      <div class="print-table-grid">${tableCards}</div>
      ${unseated.length > 0
        ? `<p class="print-unseated">尚未安排（${unseated.length} 人）：${unseated.map(function(g) { return escapeHTML(g.name); }).join("、")}</p>`
        : ""}
    </section>
    <section class="print-page print-last">
      <h2>餐廳用人數統計</h2>
      <table class="print-summary">
        <thead><tr><th>桌次</th><th>分類</th><th>人數</th><th>葷</th><th>素</th></tr></thead>
        <tbody>${summaryRows}</tbody>
        <tfoot><tr><td colspan="2">合計</td>
          <td>${totalMeat + totalVeg}</td><td>${totalMeat}</td><td>${totalVeg}</td></tr></tfoot>
      </table>
    </section>
  `;

  area.querySelector("h1").insertAdjacentElement("afterend", wrap);

  const internalPageStyle = document.createElement("style");
  internalPageStyle.textContent =
    "@page { size: A4 " + (landscape ? "landscape" : "portrait") +
    "; margin: " + PRINT_MARGIN_MM + "mm; }";

  document.head.appendChild(internalPageStyle);
  document.body.appendChild(area);

  function cleanup() {
    area.remove();
    internalPageStyle.remove();
    window.removeEventListener("afterprint", cleanup);
  }

  window.addEventListener("afterprint", cleanup);

  // 等版面算好再開啟列印視窗
  setTimeout(function() { window.print(); }, 150);

}

/* =========================================
   賓客地圖列印：固定 A4、大字、向量（SVG）輸出
   - 自動在 A4 橫式／直式中挑放得比較大的
   - 用 SVG 縮放到頁面內，即使列印視窗改了方向或邊界，也不會被切掉
   - 桌子保留類別文字（男方、朋友…），字級依圓桌大小自動算到放得下的最大值
========================================= */

const MM_TO_PX = 96 / 25.4;

// 粗估文字寬度（以「字」為單位）：中文一個字算 1，英數字約 0.58
function estimateEm(text) {

  let em = 0;

  for (const ch of String(text)) {
    em += ch.charCodeAt(0) > 255 ? 1 : 0.58;
  }

  return Math.max(em, 1);

}

// 圓桌內的文字排版：桌號在上，類別（每個「・」換一行）在下，字級盡量大但必須放得進圓內
function layoutTableText(numberText, catLines, innerRadius, targetU) {

  let result = null;

  for (let f1 = targetU; f1 >= 6; f1 -= 0.5) {

    const f2 = catLines.length ? Math.min(f1 * 0.42, targetU * 0.5) : 0;
    const gap = catLines.length ? f1 * 0.12 : 0;
    const lineH = f2 * 1.2;
    const total = f1 + gap + catLines.length * lineH;
    const top = -total / 2;

    const lines = [{ text: numberText, f: f1, yc: top + f1 / 2, isNumber: true }];

    catLines.forEach(function(text, i) {
      lines.push({ text: text, f: f2, yc: top + f1 + gap + lineH * (i + 0.5), isNumber: false });
    });

    const ok = lines.every(function(line) {

      const yMax = Math.abs(line.yc) + line.f * 0.55;
      if (yMax >= innerRadius) return false;

      const available = 2 * Math.sqrt(innerRadius * innerRadius - yMax * yMax) * 0.96;
      return estimateEm(line.text) * line.f <= available;

    });

    result = { lines: lines, f1: f1, f2: f2 };

    if (ok) return result;

  }

  return result;

}

function printGuestMap() {

  if (!confirmSeatingIssues()) return;

  const elements = Array.from(floorCanvas.querySelectorAll(FLOOR_SELECTOR));

  if (elements.length === 0) {
    showToast("場地上還沒有任何物件", "error");
    return;
  }

  // 場地內容範圍（四周留 16px，讓地圖盡量放大）
  let minX = Infinity, minY = Infinity, maxX = 0, maxY = 0;

  elements.forEach(function(el) {
    minX = Math.min(minX, el.offsetLeft);
    minY = Math.min(minY, el.offsetTop);
    maxX = Math.max(maxX, el.offsetLeft + el.offsetWidth);
    maxY = Math.max(maxY, el.offsetTop + el.offsetHeight);
  });

  minX = Math.max(0, minX - 16);
  minY = Math.max(0, minY - 16);
  maxX = Math.min(CANVAS_WIDTH, maxX + 16);
  maxY = Math.min(CANVAS_HEIGHT, maxY + 16);

  const boxWidth = maxX - minX;
  const boxHeight = maxY - minY;

  // A4：橫式與直式各算一次放大倍率，挑放得比較大的
  const MARGIN_MM = 8;
  const titleFont = 26;
  const titleBlock = Math.round(titleFont * 1.3) + 16;

  function regionFor(landscape) {
    const w = (landscape ? 297 : 210) - MARGIN_MM * 2;
    const h = (landscape ? 210 : 297) - MARGIN_MM * 2;
    return { w: w * MM_TO_PX - 6, h: h * MM_TO_PX - titleBlock - 16 };
  }

  const landRegion = regionFor(true);
  const portRegion = regionFor(false);
  const landScale = Math.min(landRegion.w / boxWidth, landRegion.h / boxHeight);
  const portScale = Math.min(portRegion.w / boxWidth, portRegion.h / boxHeight);

  const landscape = landScale >= portScale;
  const region = landscape ? landRegion : portRegion;
  const scale = landscape ? landScale : portScale;

  // 以下的字級計算都用「場地座標」（再乘 scale 才是紙上的像素）
  // 沒有最小字級：桌號一律放到圓桌放得下的最大字級，全部桌子統一大小
  const parts = [];
  let hiddenAisleLabels = 0;
  let hasMainTable = false;

  function textTag(x, y, size, fill, text, extra) {
    return '<text x="' + x + '" y="' + y + '" font-size="' + size +
      '" fill="' + fill + '" text-anchor="middle"' + (extra || "") + '>' +
      escapeHTML(text) + '</text>';
  }

  // 賓客地圖只顯示桌號（有自訂桌名就用桌名），不印類別文字
  function tableLabel(table) {
    return table.table_name || String(table.table_number);
  }

  // 第一輪：算每張桌子桌號放得下的最大字級，取最小值讓所有桌號一樣大
  let tableFont = Infinity;

  elements.forEach(function(el) {

    if (!el.classList.contains("round-table")) return;

    const table = tableData.find(function(t) { return t.id === el.dataset.tableId; });
    if (!table) return;

    const innerRadius = el.offsetWidth / 2 - 7;
    const laid = layoutTableText(tableLabel(table), [], innerRadius, Math.max(innerRadius * 1.3, 6));
    tableFont = Math.min(tableFont, laid.f1);

  });

  if (!isFinite(tableFont)) tableFont = 40;

  elements.forEach(function(el) {

    const x = el.offsetLeft;
    const y = el.offsetTop;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const cx = x + w / 2;
    const cy = y + h / 2;

    // ---------- 圓桌：只印桌號 ----------
    if (el.classList.contains("round-table")) {

      const table = tableData.find(function(t) { return t.id === el.dataset.tableId; });
      if (!table) return;

      const ring = getComputedStyle(el).getPropertyValue("--ring").trim() || "#c9a98a";

      // 主家席（類別為「主桌」）：金色粗框＋淡金底，圖上有圖例說明
      const isMain = isMainTable(table);
      if (isMain) hasMainTable = true;

      parts.push(
        '<circle cx="' + cx + '" cy="' + cy + '" r="' + (w / 2 - 3.5) +
        '" fill="' + (isMain ? "#fff1cc" : "#fffdf9") + '" stroke="' + (isMain ? "#b8862e" : ring) +
        '" stroke-width="' + (isMain ? 11 : 7) + '"/>'
      );

      parts.push(textTag(cx, cy + tableFont * 0.36, tableFont, "#6f5a45", tableLabel(table),
        ' font-weight="600" font-family="\'Noto Serif TC\', serif"'));

      return;

    }

    // ---------- 舞台、入口、通道 ----------
    const item = floorItems.find(function(i) { return i.id === el.dataset.itemId; });
    const type = item ? item.item_type : "stage";
    const label = (item && item.label) || ITEM_LABELS[type] || "";

    const vertical = type === "aisle" && h > w;
    const along = vertical ? h : w;
    const across = vertical ? w : h;
    const em = estimateEm(label);
    const fitMax = Math.min((along - 10) / em, (across - 4) / 1.25);

    let rectAttrs;
    let color;

    if (type === "stage") {
      rectAttrs = ' rx="8" fill="#e9d9c8" stroke="#b99b83" stroke-width="2"';
      color = "#755d48";
    } else if (type === "entrance") {
      rectAttrs = ' rx="6" fill="#fffaf3" stroke="#b99b83" stroke-width="2" stroke-dasharray="8 5"';
      color = "#8b745e";
    } else {
      rectAttrs = ' rx="5" fill="#dcd0bf" fill-opacity="0.55" stroke="#c5b39e" stroke-width="1.5" stroke-dasharray="5 4"';
      color = "#8b7865";
    }

    // 內縮半個線寬，讓邊框完整落在物件範圍內，不會被切到
    parts.push(
      '<rect x="' + (x + 1) + '" y="' + (y + 1) + '" width="' + (w - 2) +
      '" height="' + (h - 2) + '"' + rectAttrs + '/>'
    );

    // 字級：盡量大，但不超過桌號字級，且要放得進物件裡
    const f = Math.min(tableFont, fitMax);

    // 通道太細長放不下可讀的字時只印色塊
    if (f < 8) {
      hiddenAisleLabels++;
      return;
    }

    parts.push(textTag(
      cx, cy + f * 0.36, f, color, label,
      ' font-weight="600"' +
      (vertical ? ' transform="rotate(90 ' + cx + ' ' + cy + ')"' : "")
    ));

  });

  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' +
    [minX, minY, boxWidth, boxHeight].join(" ") +
    '" preserveAspectRatio="xMidYMid meet" style="display:block;margin:0 auto;width:100%;height:auto;max-height:' +
    Math.floor(region.h) + 'px">' + parts.join("") + '</svg>';

  const area = document.createElement("div");
  area.id = "printArea";
  area.className = "guest-map-print";
  area.innerHTML =
    '<h1 style="font-size:' + titleFont + 'px">婚宴座位圖' +
    (hasMainTable
      ? '<span style="margin-left:18px;font-size:16px;font-weight:500;color:#9a7424">◎ 金色粗框圓桌＝主家席</span>'
      : "") +
    '</h1>' + svg;

  const pageStyle = document.createElement("style");
  pageStyle.textContent =
    "@page { size: A4 " + (landscape ? "landscape" : "portrait") +
    "; margin: " + MARGIN_MM + "mm; }";

  document.head.appendChild(pageStyle);
  document.body.appendChild(area);

  function cleanup() {
    area.remove();
    pageStyle.remove();
    window.removeEventListener("afterprint", cleanup);
  }

  window.addEventListener("afterprint", cleanup);

  const notes = [];

  notes.push("A4" + (landscape ? "橫式" : "直式") + "：只印桌號、舞台、入口、通道。");

  if (hiddenAisleLabels > 0) {
    notes.push("有通道太細放不下字，已只印色塊（可在畫布上把通道加粗）。");
  }

  notes.push("請在列印視窗選「另存為 PDF」並勾選「背景圖形」。");

  showToast(notes.join(" "));

  setTimeout(function() { window.print(); }, 400);

}

document.getElementById("printGuestMapButton")
  .addEventListener("click", printGuestMap);

function exportGuestCsv() {

  if (guestData.length === 0) {
    showToast("目前沒有賓客資料", "error");
    return;
  }

  const tableById = new Map(tableData.map(function(t) { return [t.id, t]; }));

  function cell(value) {
    return '"' + String(value == null ? "" : value).replace(/"/g, '""') + '"';
  }

  const contactByGroup = {};
  guestData.forEach(function(g) {
    if (g.rsvp_guest_number === 1 || !contactByGroup[g.group_id]) {
      contactByGroup[g.group_id] = g.name;
    }
  });

  const rows = guestData
    .slice()
    .sort(function(a, b) {

      const ta = tableById.get(a.table_id);
      const tb = tableById.get(b.table_id);

      return (ta ? ta.table_number : 9999) - (tb ? tb.table_number : 9999);

    })
    .map(function(g) {

      const table = tableById.get(g.table_id);

      return [
        table ? getTableName(table) : "尚未安排",
        table ? (table.category || "") : "",
        g.name,
        g.diet === "meat" ? "葷食" : g.diet === "vegetarian" ? "素食" : "未設定",
        g.category || "",
        contactByGroup[g.group_id] || ""
      ].map(cell).join(",");

    });

  const header = ["桌次", "桌次分類", "姓名", "餐點", "賓客類別", "同行聯絡人"]
    .map(cell).join(",");

  // 加上 BOM，Excel 開啟中文才不會亂碼
  const blob = new Blob(
    ["﻿" + [header].concat(rows).join("\r\n")],
    { type: "text/csv;charset=utf-8" }
  );

  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "婚宴座位名單.csv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(link.href);

}

document.getElementById("printButton")
  .addEventListener("click", printSeatingChart);

document.getElementById("exportCsvButton")
  .addEventListener("click", exportGuestCsv);


/* =========================================
   21. 同桌／分開設定（要同桌、不要同桌）
========================================= */

const rulesModal = document.getElementById("rulesModal");

function closeRulesModal() {
  rulesModal.hidden = true;
}

function ruleStatusText(rule, infos) {

  const a = infos.get(rule.group_a);
  const b = infos.get(rule.group_b);

  if (!a || !b) return "賓客資料已不存在";

  const members = a.members.concat(b.members);
  const seated = members.filter(function(m) { return m.table_id; });
  const tableIds = new Set(seated.map(function(m) { return m.table_id; }));

  if (rule.rule_type === "together") {

    if (tableIds.size > 1) return "⚠ 目前分在不同桌";
    if (seated.length === members.length) return "✓ 已同桌";
    return "待安排";

  }

  const aTables = new Set(a.members.filter(function(m) { return m.table_id; })
    .map(function(m) { return m.table_id; }));

  const sameTable = b.members.some(function(m) {
    return m.table_id && aTables.has(m.table_id);
  });

  if (sameTable) return "⚠ 目前同桌";
  if (seated.length === members.length) return "✓ 已分開";
  return "待安排";

}

function openRulesModal() {

  if (!canSaveRules) {
    showToast("尚未啟用同桌設定，請先執行 SQL（add_seat_rules.sql）。", "error");
    return;
  }

  const infos = getGroupInfos();

  const groups = Array.from(infos.values()).sort(function(a, b) {
    return a.name.localeCompare(b.name, "zh-Hant");
  });

  const options = groups.map(function(info) {
    return '<option value="' + escapeHTML(info.id) + '">' +
      escapeHTML(info.name) + "（" + info.size + " 人）</option>";
  }).join("");

  const rulesHTML = ruleData.length === 0
    ? '<p class="table-detail-empty">還沒有任何設定</p>'
    : ruleData.map(function(rule) {

        const a = infos.get(rule.group_a);
        const b = infos.get(rule.group_b);
        const status = ruleStatusText(rule, infos);

        return `
          <div class="rule-row">
            <span>
              ${escapeHTML(a ? a.name : "（已刪除）")}
              ⟷
              ${escapeHTML(b ? b.name : "（已刪除）")}
              <em class="rule-type ${rule.rule_type}">
                ${rule.rule_type === "together" ? "要同桌" : "不要同桌"}
              </em>
              <small class="${status.startsWith("⚠") ? "rule-warn" : ""}">${escapeHTML(status)}</small>
            </span>
            <button type="button" class="rule-delete" data-rule-id="${escapeHTML(rule.id)}">刪除</button>
          </div>`;

      }).join("");

  rulesModal.hidden = false;

  rulesModal.innerHTML = `
    <div class="table-detail-card auto-seat-card">
      <div class="table-detail-head">
        <strong>同桌／分開設定</strong>
        <button type="button" id="closeRules">✕</button>
      </div>

      ${groups.length < 2
        ? '<p class="table-detail-empty">賓客至少要有兩組，才能設定。</p>'
        : `
        <div class="rule-form">
          <select id="ruleGroupA">${options}</select>
          <select id="ruleType">
            <option value="together">要同桌</option>
            <option value="apart">不要同桌</option>
          </select>
          <select id="ruleGroupB">${options}</select>
          <button type="button" id="addRuleButton">新增</button>
        </div>`}

      <div class="rule-list">${rulesHTML}</div>
    </div>
  `;

  rulesModal.querySelector("#closeRules").addEventListener("click", closeRulesModal);

  const addButton = rulesModal.querySelector("#addRuleButton");

  if (addButton) {

    // 預設讓第二個下拉選到不同的人，少按一次
    rulesModal.querySelector("#ruleGroupB").selectedIndex = 1;

    addButton.addEventListener("click", async function() {

      const a = rulesModal.querySelector("#ruleGroupA").value;
      const b = rulesModal.querySelector("#ruleGroupB").value;
      const type = rulesModal.querySelector("#ruleType").value;

      if (a === b) {
        showToast("請選兩組不同的賓客", "error");
        return;
      }

      const exists = ruleData.some(function(r) {
        return (r.group_a === a && r.group_b === b) || (r.group_a === b && r.group_b === a);
      });

      if (exists) {
        showToast("這兩組已經有設定了，請先刪除原本的。", "error");
        return;
      }

      const { error } = await supabaseClient
        .from("wedding_seat_rules")
        .insert({
          wedding_id: currentWeddingId,
          group_a: a,
          group_b: b,
          rule_type: type
        });

      if (error) {
        showToast("新增失敗：" + error.message, "error");
        return;
      }

      await loadSeatingData();
      openRulesModal();

    });

  }

  rulesModal.querySelectorAll(".rule-delete").forEach(function(button) {

    button.addEventListener("click", async function() {

      const { error } = await supabaseClient
        .from("wedding_seat_rules")
        .delete()
        .eq("id", button.dataset.ruleId)
        .eq("wedding_id", currentWeddingId);

      if (error) {
        showToast("刪除失敗：" + error.message, "error");
        return;
      }

      await loadSeatingData();
      openRulesModal();

    });

  });

}

rulesModal.addEventListener("click", function(event) {
  if (event.target === rulesModal) closeRulesModal();
});



/* =========================================
   21. 先分桌、後排場地（依 RSVP 親友分類）
   流程：① 一鍵分桌（自動開桌 + 預覽草稿）→ ② 整齊排列桌次、佈置場地 → ③ 輸出
========================================= */


const DEFAULT_TABLE_CAPACITY = 10;
const TABLE_SIZE = 120;
const TABLE_STEP = 140;
const TABLE_COLS = 8;

// 以格子排列圓桌的位置，會避開已存在的物件。breakByCategory 為 true 時，不同類別換行排
function layoutSlots(categories, occupiedRects, breakByCategory) {

  const slots = [];
  let row = 0;
  let col = 0;
  let lastCategory;

  function overlaps(x, y) {
    return occupiedRects.some(function(r) {
      return !(
        x + TABLE_SIZE + 10 < r.l ||
        x > r.r + 10 ||
        y + TABLE_SIZE + 10 < r.t ||
        y > r.b + 10
      );
    });
  }

  categories.forEach(function(category, index) {

    if (breakByCategory && index > 0 && category !== lastCategory && col !== 0) {
      row++;
      col = 0;
    }

    lastCategory = category;

    let x = 0;
    let y = 0;

    for (let guard = 0; guard < 400; guard++) {

      x = 40 + col * TABLE_STEP;
      y = 40 + row * TABLE_STEP;

      col++;
      if (col >= TABLE_COLS) { col = 0; row++; }

      if (!overlaps(x, y)) break;

    }

    slots.push({
      x: snap(clamp(x, 0, CANVAS_WIDTH - TABLE_SIZE)),
      y: snap(clamp(y, 0, CANVAS_HEIGHT - TABLE_SIZE))   // 畫布固定大小：排不下的桌子會擠在最底下一排，請縮小桌子或手動調整
    });

  });

  return slots;

}

function floorRects(selector) {

  return Array.from(floorCanvas.querySelectorAll(selector)).map(function(el) {
    return {
      l: el.offsetLeft,
      t: el.offsetTop,
      r: el.offsetLeft + el.offsetWidth,
      b: el.offsetTop + el.offsetHeight
    };
  });

}

// 估算某類別還需要補開幾桌（整組同行不拆開，所以用「先排大組」的方式模擬）
function countNewTables(sizes, freeSeatsList, capacity) {

  const bins = freeSeatsList.slice();
  let added = 0;

  sizes.slice().sort(function(a, b) { return b - a; }).forEach(function(size) {

    const index = bins.findIndex(function(free) { return free >= size; });

    if (index === -1) {
      bins.push(Math.max(0, capacity - size));
      added++;
    } else {
      bins[index] -= size;
    }

  });

  return added;

}

// 一次把多張桌子的位置寫進資料庫（一個請求）；失敗時改成少量並行逐桌儲存
async function saveTablePositionsBatch(list) {

  list.forEach(function(item) {
    item.table.pos_x = item.x;
    item.table.pos_y = item.y;
  });

  if (!canSaveTablePosition) return;

  const rows = list.map(function(item) {
    return {
      id: item.table.id,
      wedding_id: currentWeddingId,
      table_number: item.table.table_number,
      table_name: item.table.table_name,
      category: item.table.category,
      capacity: item.table.capacity,
      pos_x: item.x,
      pos_y: item.y
    };
  });

  const { error } = await supabaseClient
    .from("wedding_tables")
    .upsert(rows, { onConflict: "id" });

  if (!error) return;

  console.warn("批次儲存失敗，改成逐桌儲存：", error);

  const queue = list.slice();

  async function worker() {

    while (queue.length > 0) {

      const item = queue.shift();

      const { error: updateError } = await supabaseClient
        .from("wedding_tables")
        .update({ pos_x: item.x, pos_y: item.y })
        .eq("id", item.table.id)
        .eq("wedding_id", currentWeddingId);

      if (updateError) throw updateError;

    }

  }

  await Promise.all([worker(), worker(), worker(), worker()]);

}

/* =========================================
   22. 新增賓客（給不經電子喜帖的人：主桌、父母的朋友…）
   透過 Supabase 函式 admin_add_manual_rsvp 建立一筆 RSVP 並同步進賓客名單
   （SQL 在 add_manual_guest.sql，要先在 Supabase 執行一次）
========================================= */

const addGuestButton = document.getElementById("addGuestButton");
const addGuestModal = document.getElementById("addGuestModal");

function closeAddGuestModal() {
  addGuestModal.hidden = true;
  addGuestModal.innerHTML = "";
}

function openAddGuestModal() {

  addGuestModal.hidden = false;

  addGuestModal.innerHTML = `
    <div class="table-detail-card auto-seat-card">
      <div class="table-detail-head">
        <strong>新增賓客（不經喜帖）</strong>
        <button type="button" id="closeAddGuest">✕</button>
      </div>

      <form id="addGuestForm" class="guest-form">

        <label>聯絡人姓名
          <input type="text" id="newGuestName" required maxlength="40" placeholder="例如：王伯伯">
        </label>

        <label>哪一方
          <select id="newGuestSide" required>
            <option value="" disabled selected>請選擇</option>
            <option value="男方親友">男方親友</option>
            <option value="女方親友">女方親友</option>
            <option value="雙方共同朋友">雙方共同朋友</option>
          </select>
        </label>

        <div class="guest-form-row">
          <label>出席人數
            <input type="number" id="newGuestCount" min="1" max="20" value="1" required>
          </label>
          <label>其中素食
            <input type="number" id="newGuestVeg" min="0" max="20" value="0">
          </label>
        </div>

        <label class="guest-form-check">
          <input type="checkbox" id="newGuestMainTable"> 安排在主桌
        </label>

        <label>備註（選填）
          <input type="text" id="newGuestNote" maxlength="100" placeholder="例如：爸爸的大學同學">
        </label>

        <p class="guest-form-hint">同行的人會算同一組，一起安排；加完會直接出現在左側待安排名單。</p>

        <div class="guest-form-actions">
          <button type="button" id="cancelAddGuest">取消</button>
          <button type="submit" id="submitAddGuest">新增</button>
        </div>

      </form>
    </div>
  `;

  addGuestModal.querySelector("#closeAddGuest").addEventListener("click", closeAddGuestModal);
  addGuestModal.querySelector("#cancelAddGuest").addEventListener("click", closeAddGuestModal);
  addGuestModal.querySelector("#newGuestName").focus();

  addGuestModal.querySelector("#addGuestForm").addEventListener("submit", submitAddGuest);

}

async function submitAddGuest(event) {

  event.preventDefault();

  const name = addGuestModal.querySelector("#newGuestName").value.trim();
  const side = addGuestModal.querySelector("#newGuestSide").value;
  const count = parseInt(addGuestModal.querySelector("#newGuestCount").value, 10);
  const veg = parseInt(addGuestModal.querySelector("#newGuestVeg").value || "0", 10);
  const mainTable = addGuestModal.querySelector("#newGuestMainTable").checked;
  const note = addGuestModal.querySelector("#newGuestNote").value.trim();

  if (!name || !side) {
    showToast("請填姓名並選擇哪一方", "error");
    return;
  }

  if (!(count >= 1) || !(veg >= 0) || veg > count) {
    showToast("人數不正確：素食人數不能超過出席人數", "error");
    return;
  }

  const submitButton = addGuestModal.querySelector("#submitAddGuest");
  submitButton.disabled = true;
  submitButton.textContent = "新增中...";

  try {

    const { data: rsvpId, error } = await supabaseClient.rpc("admin_add_manual_rsvp", {
      p_wedding_id: currentWeddingId,
      p_name: name,
      p_count: count,
      p_vegetarian_count: veg,
      p_guest_side: side,
      p_note: note || null
    });

    if (error) {

      const missing = /function|schema cache|does not exist|404/i.test(error.message || "");

      throw new Error(missing
        ? "尚未啟用「新增賓客」，請先在 Supabase 執行 add_manual_guest.sql。"
        : error.message);

    }

    await loadSeatingData();

    const added = guestData.filter(function(g) { return g.rsvp_id === rsvpId; });

    if (added.length === 0) {
      closeAddGuestModal();
      showToast("已建立 RSVP，但賓客名單沒有出現，請到後台按「同步 RSVP 賓客」。", "error");
      return;
    }

    // 勾選主桌才設類別；其他賓客依「哪一方」出現在「依親友分桌」裡
    if (mainTable && canSaveGuestCategory) {

      const { error: categoryError } = await supabaseClient
        .from("wedding_guests")
        .update({ category: "主桌" })
        .eq("rsvp_id", rsvpId)
        .eq("wedding_id", currentWeddingId);

      if (categoryError) throw categoryError;

      await loadSeatingData();

    }

    closeAddGuestModal();
    showToast("已新增「" + name + "」共 " + added.length + " 位" +
      (mainTable ? "，已放入主桌" : "，可到「① 依親友分桌」放進桌群組"));

  } catch (error) {

    console.error(error);
    showToast("新增失敗：" + error.message, "error");
    submitButton.disabled = false;
    submitButton.textContent = "新增";

  }

}

addGuestButton.addEventListener("click", openAddGuestModal);

addGuestModal.addEventListener("click", function(event) {
  if (event.target === addGuestModal) closeAddGuestModal();
});


/* =========================================
   23. 依親友分桌（場地優先版）
   流程：先把場地（圓桌、舞台、入口）排好 → 選男方／女方 → 勾選賓客
        → 選類型（長輩／親戚／朋友／同學／同事…）→ 指定第幾桌入座。
   這裡「不會自動新增桌子」；桌子不夠時，會提示並讓你自己決定要不要補開。
   桌群組 = 賓客的類別（例如「男方・朋友」），同類型的人會盡量坐在同一批桌子
========================================= */

const seatWizardButton = document.getElementById("seatWizardButton");
const seatWizardModal = document.getElementById("seatWizardModal");

const SIDE_TABS = [
  { key: "男方親友", prefix: "男方", label: "男方親友" },
  { key: "女方親友", prefix: "女方", label: "女方親友" },
  { key: "雙方共同朋友", prefix: "共同", label: "雙方共同朋友" },
  { key: "", prefix: "其他", label: "未填分類" }
];

// 常用類型（想增減，改這一行就好）
const CIRCLE_PRESETS = ["長輩", "親戚", "朋友", "同學", "同事"];

let wizardSideKey = "男方親友";
let wizardSelected = new Set();
let wizardType = "";          // 目前選的類型，例如「朋友」
let wizardTableId = "auto";   // "auto" 或指定的桌子 id
let wizardSearch = "";
let wizardBusy = false;

function isInCircle(category, prefix) {
  return !!category && (category === "主桌" || category.indexOf(prefix + "・") === 0);
}

function circleLabel(category, prefix) {
  return category === "主桌" ? "主桌" : category.slice(prefix.length + 1);
}

function wizardCategoryFor(prefix, type) {
  if (!type) return null;
  return type === "主桌" ? "主桌" : prefix + "・" + type;
}

function tableFreeSeats(table) {
  return table.capacity - getGuestCountForTable(table.id);
}

// 各方「還有人沒入座」的賓客組
function wizardGroupsBySide() {

  const bySide = {};
  SIDE_TABS.forEach(function(tab) { bySide[tab.key] = []; });

  getGroupInfos().forEach(function(info) {

    const pending = info.members.filter(function(m) { return !m.table_id; });
    if (pending.length === 0) return;

    const side = (info.members.find(function(m) { return m.rsvp_side; }) || {}).rsvp_side || "";

    bySide[bySide[side] ? side : ""].push({
      id: info.id,
      name: info.name,
      size: pending.length,
      category: (info.members.find(function(m) { return m.category; }) || {}).category || null
    });

  });

  Object.keys(bySide).forEach(function(key) {
    bySide[key].sort(function(a, b) { return a.name.localeCompare(b.name, "zh-Hant"); });
  });

  return bySide;

}

// 「桌次」下拉選單：同類型的桌 → 尚未分類的桌 → 其他類型的桌（放不下的會反灰）
function wizardTableOptionsHTML(category, need) {

  const tables = tableData.slice().sort(function(a, b) { return a.table_number - b.table_number; });

  function option(table, showCategory) {

    const free = tableFreeSeats(table);
    const tooFull = need > 0 && free < need;

    const label = getTableName(table) + "　" + getGuestCountForTable(table.id) + "/" + table.capacity +
      " 人・剩 " + free + " 位" +
      (showCategory && table.category ? "・" + table.category : "") +
      (tooFull ? "（放不下）" : "");

    return '<option value="' + escapeHTML(table.id) + '"' +
      (tooFull ? " disabled" : "") +
      (wizardTableId === table.id ? " selected" : "") + ">" + escapeHTML(label) + "</option>";

  }

  const same = tables.filter(function(t) { return category && t.category === category; });
  const plain = tables.filter(function(t) { return !t.category; });
  const other = tables.filter(function(t) { return t.category && t.category !== category; });

  let html = '<option value="auto"' + (wizardTableId === "auto" ? " selected" : "") +
    ">自動挑桌（同類型優先，其次尚未分類的桌）</option>";

  if (same.length) html += '<optgroup label="同類型的桌">' + same.map(function(t) { return option(t, false); }).join("") + "</optgroup>";
  if (plain.length) html += '<optgroup label="尚未分類的桌">' + plain.map(function(t) { return option(t, false); }).join("") + "</optgroup>";
  if (other.length) html += '<optgroup label="其他類型的桌（放入前會確認）">' + other.map(function(t) { return option(t, true); }).join("") + "</optgroup>";

  return html;

}

function closeSeatWizard() {
  seatWizardModal.hidden = true;
  seatWizardModal.innerHTML = "";
}

function openSeatWizard() {

  if (guestData.length === 0) {
    showToast("目前還沒有賓客", "error");
    return;
  }

  if (tableData.length === 0) {
    showToast("請先排場地：在「新增圓桌」填入桌數並新增，再回來安排賓客", "error");
    return;
  }

  seatWizardModal.hidden = false;
  renderSeatWizard();

}

function renderSeatWizard() {

  const bySide = wizardGroupsBySide();
  const total = function(list) { return list.reduce(function(n, g) { return n + g.size; }, 0); };

  const tabs = SIDE_TABS.filter(function(tab) {
    return tab.key !== "" || bySide[""].length > 0;
  });

  if (!tabs.some(function(t) { return t.key === wizardSideKey; })) wizardSideKey = tabs[0].key;

  const tab = SIDE_TABS.find(function(t) { return t.key === wizardSideKey; });
  const groups = bySide[tab.key];

  const validIds = new Set(groups.map(function(g) { return g.id; }));
  wizardSelected.forEach(function(id) { if (!validIds.has(id)) wizardSelected.delete(id); });

  if (wizardTableId !== "auto" && !tableData.some(function(t) { return t.id === wizardTableId; })) {
    wizardTableId = "auto";
  }

  // 場地容量總覽
  const totalSeats = tableData.reduce(function(n, t) { return n + t.capacity; }, 0);
  const seatedCount = guestData.filter(function(g) { return g.table_id; }).length;
  const freeSeats = totalSeats - seatedCount;
  const pendingAll = guestData.length - seatedCount;
  const shortBy = Math.max(0, pendingAll - freeSeats);
  const tablesToAdd = Math.ceil(shortBy / DEFAULT_TABLE_CAPACITY);

  // 這一方已有哪些桌群組（含已排好的桌子）
  const circles = new Map();

  groups.forEach(function(g) {
    if (!isInCircle(g.category, tab.prefix)) return;
    if (!circles.has(g.category)) circles.set(g.category, { ids: [], people: 0 });
    const c = circles.get(g.category);
    c.ids.push(g.id);
    c.people += g.size;
  });

  tableData.forEach(function(t) {
    if (isInCircle(t.category, tab.prefix) && !circles.has(t.category)) {
      circles.set(t.category, { ids: [], people: 0 });
    }
  });

  const ungrouped = groups.filter(function(g) { return !isInCircle(g.category, tab.prefix); });

  const circleNames = Array.from(circles.keys())
    .sort(function(a, b) { return categoryRank(a) - categoryRank(b) || a.localeCompare(b, "zh-Hant"); });

  const typeList = CIRCLE_PRESETS.concat(
    circleNames.map(function(c) { return circleLabel(c, tab.prefix); }), ["主桌"]
  ).filter(function(v, i, arr) { return arr.indexOf(v) === i; });

  const keyword = wizardSearch.trim().toLowerCase();

  seatWizardModal.innerHTML = `
    <div class="table-detail-card wizard-card">

      <div class="table-detail-head">
        <strong>依親友分桌</strong>
        <span class="wizard-head-actions">
          <button type="button" class="wizard-link" id="wizardRules">進階：同桌／分開設定</button>
          <button type="button" id="closeWizard">✕</button>
        </span>
      </div>

      <div class="wizard-capacity${shortBy > 0 ? " is-warn" : ""}">
        <span>
          場地 <strong>${tableData.length}</strong> 桌・共 <strong>${totalSeats}</strong> 位　|　
          已入座 <strong>${seatedCount}</strong>・待安排 <strong>${pendingAll}</strong>・剩餘座位 <strong>${freeSeats}</strong>
        </span>
        ${shortBy > 0
          ? '<span class="wizard-capacity-warn">座位不足 ' + shortBy + ' 位 <button type="button" class="wizard-link" id="wizardAddTables">＋ 補開 ' + tablesToAdd + ' 桌</button></span>'
          : '<span class="wizard-capacity-ok">座位足夠</span>'}
      </div>

      <div class="wizard-tabs">
        ${tabs.map(function(t) {
          return '<button type="button" class="wizard-tab' + (t.key === tab.key ? " is-active" : "") +
            '" data-side="' + escapeHTML(t.key) + '">' + escapeHTML(t.label) +
            '<small>' + total(bySide[t.key]) + ' 位待安排</small></button>';
        }).join("")}
      </div>

      ${groups.length === 0
        ? '<p class="table-detail-empty">這一方沒有待安排的賓客了 🎉 可以切換到其他分頁。</p>'
        : `
      <div class="wizard-body">

        <section class="wizard-col">
          <div class="wizard-col-head">
            <strong>① 勾選賓客</strong>
            <span>
              <button type="button" class="wizard-link" id="wizardSelectUngrouped">全選未分類</button>
              <button type="button" class="wizard-link" id="wizardClear">清除</button>
            </span>
          </div>

          <input type="search" id="wizardSearch" class="wizard-search" placeholder="搜尋姓名…" value="${escapeHTML(wizardSearch)}">

          <div class="wizard-guest-list">
            ${groups.map(function(g) {
              const inCircle = isInCircle(g.category, tab.prefix);
              const hidden = keyword && g.name.toLowerCase().indexOf(keyword) === -1;
              return '<label class="wizard-guest"' + (hidden ? " hidden" : "") + ' data-name="' + escapeHTML(g.name.toLowerCase()) + '">' +
                '<input type="checkbox" class="wizard-check" value="' + escapeHTML(g.id) + '"' +
                (wizardSelected.has(g.id) ? " checked" : "") + '> ' +
                '<span>' + escapeHTML(g.name) + '（' + g.size + ' 人）</span>' +
                '<em class="' + (inCircle ? "is-grouped" : "") + '">' +
                (inCircle ? escapeHTML(circleLabel(g.category, tab.prefix)) : "未分類") + '</em></label>';
            }).join("")}
          </div>
        </section>

        <section class="wizard-col">

          <div class="wizard-col-head"><strong>② 他們是…</strong></div>

          <div class="wizard-chips">
            ${typeList.map(function(v) {
              return '<button type="button" class="wizard-chip' + (wizardType === v ? " is-active" : "") +
                '" data-name="' + escapeHTML(v) + '">' + escapeHTML(v) + '</button>';
            }).join("")}
          </div>

          <input type="text" id="wizardCircleName" class="wizard-input" maxlength="12"
                 placeholder="或自訂類型，例如：大學同學" value="${escapeHTML(wizardType)}">

          <div class="wizard-col-head wizard-step"><strong>③ 坐哪一桌</strong></div>

          <select id="wizardTableSelect" class="wizard-select"></select>

          <p class="wizard-selected" id="wizardSelectedText"></p>

          <button type="button" id="wizardSeat" class="wizard-primary">安排入座</button>

          <div class="wizard-circles">
            ${circleNames.length === 0
              ? '<p class="table-detail-empty">尚無桌群組。選好類型並安排入座後，這裡會列出每個類型坐在哪幾桌。</p>'
              : circleNames.map(function(name) {
                  const c = circles.get(name);
                  const used = tableData
                    .filter(function(t) { return t.category === name; })
                    .sort(function(a, b) { return a.table_number - b.table_number; })
                    .map(function(t) { return t.table_number; });
                  return '<div class="wizard-circle-row"><span><strong>' +
                    escapeHTML(circleLabel(name, tab.prefix)) + '</strong>' +
                    '<small>' + (c.people > 0 ? "待安排 " + c.ids.length + " 組・" + c.people + " 人" : "已全數入座") +
                    '・' + (used.length ? "第 " + used.join("、") + " 桌" : "尚未指定桌") + '</small></span>' +
                    (c.ids.length > 0
                      ? '<button type="button" class="wizard-link wizard-dissolve" data-circle="' +
                        escapeHTML(name) + '">取消類型</button>'
                      : '') + '</div>';
                }).join("")}
          </div>
        </section>

      </div>

      <div class="wizard-foot">
        <span>${ungrouped.length > 0
          ? "還有 " + ungrouped.length + " 組（" + total(ungrouped) + " 人）未分類，自動安排時會歸入「" + tab.prefix + "・其他」"
          : "這一方的賓客都已分類"}</span>
        <button type="button" id="wizardRun" class="wizard-secondary">⚡ 自動安排其餘${escapeHTML(tab.label)}（不新增桌）</button>
      </div>`}

    </div>
  `;

  seatWizardModal.querySelector("#closeWizard").addEventListener("click", closeSeatWizard);
  seatWizardModal.querySelector("#wizardRules").addEventListener("click", openRulesModal);

  const addTablesButton = seatWizardModal.querySelector("#wizardAddTables");

  if (addTablesButton) {
    addTablesButton.addEventListener("click", async function() {
      if (!window.confirm("要補開 " + tablesToAdd + " 桌（每桌 " + DEFAULT_TABLE_CAPACITY + " 位）嗎？新桌會排在場地的空位。")) return;
      addTablesButton.disabled = true;
      try {
        await insertTables(new Array(tablesToAdd).fill(null));
        showToast("已補開 " + tablesToAdd + " 桌");
      } catch (error) {
        console.error(error);
        showToast("補開桌子失敗：" + error.message, "error");
      }
      renderSeatWizard();
    });
  }

  seatWizardModal.querySelectorAll(".wizard-tab").forEach(function(button) {
    button.addEventListener("click", function() {
      wizardSideKey = button.dataset.side;
      wizardSelected.clear();
      wizardType = "";
      wizardTableId = "auto";
      wizardSearch = "";
      renderSeatWizard();
    });
  });

  if (groups.length === 0) return;

  const selectedText = seatWizardModal.querySelector("#wizardSelectedText");
  const tableSelect = seatWizardModal.querySelector("#wizardTableSelect");
  const typeInput = seatWizardModal.querySelector("#wizardCircleName");

  function selectedNeed() {
    return groups
      .filter(function(g) { return wizardSelected.has(g.id); })
      .reduce(function(n, g) { return n + g.size; }, 0);
  }

  function refreshTableSelect() {
    tableSelect.innerHTML = wizardTableOptionsHTML(wizardCategoryFor(tab.prefix, wizardType), selectedNeed());
    wizardTableId = tableSelect.value;
  }

  function updateSelectedText() {

    const people = selectedNeed();

    selectedText.textContent = wizardSelected.size === 0
      ? "請先在左邊勾選賓客"
      : "已勾選 " + wizardSelected.size + " 組・" + people + " 人" +
        (wizardType ? "　→ 「" + wizardCategoryFor(tab.prefix, wizardType) + "」" : "");

    refreshTableSelect();

  }

  updateSelectedText();

  seatWizardModal.querySelectorAll(".wizard-check").forEach(function(box) {
    box.addEventListener("change", function() {
      if (box.checked) wizardSelected.add(box.value); else wizardSelected.delete(box.value);
      updateSelectedText();
    });
  });

  seatWizardModal.querySelector("#wizardSearch").addEventListener("input", function(event) {

    wizardSearch = event.target.value;
    const word = wizardSearch.trim().toLowerCase();

    seatWizardModal.querySelectorAll(".wizard-guest").forEach(function(row) {
      row.hidden = !!word && row.dataset.name.indexOf(word) === -1;
    });

  });

  seatWizardModal.querySelector("#wizardSelectUngrouped").addEventListener("click", function() {
    ungrouped.forEach(function(g) { wizardSelected.add(g.id); });
    renderSeatWizard();
  });

  seatWizardModal.querySelector("#wizardClear").addEventListener("click", function() {
    wizardSelected.clear();
    renderSeatWizard();
  });

  function setType(value) {
    wizardType = value.replace(/[・]/g, "").trim();
    seatWizardModal.querySelectorAll(".wizard-chip").forEach(function(chip) {
      chip.classList.toggle("is-active", chip.dataset.name === wizardType);
    });
    updateSelectedText();
  }

  seatWizardModal.querySelectorAll(".wizard-chip").forEach(function(chip) {
    chip.addEventListener("click", function() {
      typeInput.value = chip.dataset.name;
      setType(chip.dataset.name);
    });
  });

  typeInput.addEventListener("input", function() { setType(typeInput.value); });

  tableSelect.addEventListener("change", function() {

    wizardTableId = tableSelect.value;

    // 選了某桌，且這桌已有同一方的類型、你還沒選類型時，直接帶入
    const table = tableData.find(function(t) { return t.id === wizardTableId; });

    if (table && !wizardType && isInCircle(table.category, tab.prefix)) {
      typeInput.value = circleLabel(table.category, tab.prefix);
      setType(typeInput.value);
    }

  });

  seatWizardModal.querySelector("#wizardSeat").addEventListener("click", function() {
    wizardSeat(tab, groups);
  });

  seatWizardModal.querySelectorAll(".wizard-dissolve").forEach(function(button) {
    button.addEventListener("click", async function() {
      await wizardAssign(circles.get(button.dataset.circle).ids, null);
      renderSeatWizard();
    });
  });

  seatWizardModal.querySelector("#wizardRun").addEventListener("click", function() {
    wizardRun(tab, groups);
  });

}

async function wizardAssign(groupIds, category) {

  if (!canSaveGuestCategory) {
    showToast("尚未啟用賓客類別功能，請先執行 SQL 設定。", "error");
    return false;
  }

  const { error } = await supabaseClient
    .from("wedding_guests")
    .update({ category: category })
    .in("group_id", groupIds)
    .eq("wedding_id", currentWeddingId);

  if (error) {
    showToast("儲存失敗：" + error.message, "error");
    return false;
  }

  await loadSeatingData();
  return true;

}

// 算出「勾選的賓客組」要坐哪些桌（只算，不寫入）。回傳 { assignments: Map(tableId → groups[]), failed: groups[] }
function wizardPlanSeats(selected, category, tableChoice) {

  const free = new Map();
  const virtualCategory = new Map();

  tableData.forEach(function(t) {
    free.set(t.id, tableFreeSeats(t));
    virtualCategory.set(t.id, t.category || null);
  });

  const assignments = new Map();
  const failed = [];

  function put(tableId, group) {
    free.set(tableId, free.get(tableId) - group.size);
    if (!virtualCategory.get(tableId)) virtualCategory.set(tableId, category);
    if (!assignments.has(tableId)) assignments.set(tableId, []);
    assignments.get(tableId).push(group);
  }

  // 指定某一桌：全部都要放得下
  if (tableChoice !== "auto") {

    const need = selected.reduce(function(n, g) { return n + g.size; }, 0);

    if (free.get(tableChoice) >= need) {
      selected.forEach(function(g) { put(tableChoice, g); });
    } else {
      failed.push.apply(failed, selected);
    }

    return { assignments: assignments, failed: failed };

  }

  // 自動挑桌：大組先排；先找同類型有空位的桌，再找尚未分類的桌（優先用這次已經用到的桌）
  const tables = tableData.slice().sort(function(a, b) { return a.table_number - b.table_number; });

  selected.slice().sort(function(a, b) { return b.size - a.size; }).forEach(function(group) {

    function pick(list) {
      return list
        .filter(function(t) { return free.get(t.id) >= group.size; })
        .sort(function(a, b) {
          const usedA = assignments.has(a.id) ? 0 : 1;
          const usedB = assignments.has(b.id) ? 0 : 1;
          return usedA - usedB ||
                 (free.get(a.id) - group.size) - (free.get(b.id) - group.size) ||
                 a.table_number - b.table_number;
        })[0] || null;
    }

    const target =
      pick(tables.filter(function(t) { return virtualCategory.get(t.id) === category; })) ||
      pick(tables.filter(function(t) { return !virtualCategory.get(t.id); }));

    if (target) put(target.id, group); else failed.push(group);

  });

  return { assignments: assignments, failed: failed };

}

// 按「安排入座」：設定類型 → 放進指定（或自動挑的）桌子
async function wizardSeat(tab, groups) {

  if (wizardBusy) return;

  const selected = groups.filter(function(g) { return wizardSelected.has(g.id); });

  if (selected.length === 0) {
    showToast("請先勾選要安排的賓客", "error");
    return;
  }

  if (!wizardType) {
    showToast("請先選擇類型（長輩、朋友、同事…）", "error");
    return;
  }

  if (!canSaveGuestCategory) {
    showToast("尚未啟用賓客類別功能，請先執行 SQL 設定。", "error");
    return;
  }

  const category = wizardCategoryFor(tab.prefix, wizardType);
  const choice = wizardTableId;
  const plan = wizardPlanSeats(selected, category, choice);

  if (plan.failed.length > 0) {

    const need = plan.failed.reduce(function(n, g) { return n + g.size; }, 0);

    if (choice !== "auto") {
      const table = tableData.find(function(t) { return t.id === choice; });
      showToast(getTableName(table) + " 只剩 " + tableFreeSeats(table) + " 位，放不下 " + need + " 人，請換一桌或少選幾組。", "error");
    } else {
      showToast("場地沒有足夠的空位放下「" + plan.failed[0].name + "」" +
        (plan.failed.length > 1 ? "等 " + plan.failed.length + " 組" : "") +
        "。請先到場地新增圓桌，或手動指定其他桌。", "error");
    }

    return;

  }

  // 放進不同類型的桌子前先確認
  const mismatched = Array.from(plan.assignments.keys())
    .map(function(id) { return tableData.find(function(t) { return t.id === id; }); })
    .filter(function(t) { return t.category && t.category !== category; });

  if (mismatched.length > 0) {

    const t = mismatched[0];

    if (!window.confirm(getTableName(t) + " 目前是「" + t.category + "」的桌，確定要放入「" + category + "」的賓客嗎？")) return;

  }

  wizardBusy = true;
  const seatButton = seatWizardModal.querySelector("#wizardSeat");
  if (seatButton) seatButton.disabled = true;

  const doneTableIds = [];

  try {

    // 1. 設定類型
    const { error: categoryError } = await supabaseClient
      .from("wedding_guests")
      .update({ category: category })
      .in("group_id", selected.map(function(g) { return g.id; }))
      .eq("wedding_id", currentWeddingId);

    if (categoryError) throw categoryError;

    // 2. 入座，順便幫還沒分類的桌子標上類型
    let seated = 0;

    for (const [tableId, list] of plan.assignments) {

      const ids = guestData
        .filter(function(g) {
          return !g.table_id && list.some(function(item) { return item.id === g.group_id; });
        })
        .map(function(g) { return g.id; });

      const { error } = await supabaseClient
        .from("wedding_guests")
        .update({ table_id: tableId })
        .in("id", ids)
        .eq("wedding_id", currentWeddingId);

      if (error) throw error;

      doneTableIds.push({ tableId: tableId, ids: ids });
      seated += ids.length;

      const table = tableData.find(function(t) { return t.id === tableId; });

      if (table && !table.category) {

        const { error: tableError } = await supabaseClient
          .from("wedding_tables")
          .update({ category: category })
          .eq("id", tableId)
          .eq("wedding_id", currentWeddingId);

        if (tableError) throw tableError;

      }

    }

    wizardSelected.clear();
    wizardTableId = "auto";

    await loadSeatingData();

    const names = Array.from(plan.assignments.keys())
      .map(function(id) { return tableData.find(function(t) { return t.id === id; }); })
      .filter(Boolean)
      .sort(function(a, b) { return a.table_number - b.table_number; })
      .map(function(t) { return getTableName(t); });

    const conflict = Array.from(plan.assignments.keys())
      .map(function(id) { return getTableConflicts(id)[0]; })
      .filter(Boolean)[0];

    if (conflict) {
      showToast("已安排，但注意：「" + conflict[0] + "」與「" + conflict[1] + "」設定為不要同桌。", "error");
    } else {
      showToast("已安排 " + seated + " 位到 " + names.join("、"));
    }

  } catch (error) {

    console.error(error);
    showToast("安排失敗：" + error.message, "error");

    // 失敗時把已寫入的入座還原，避免只排一半
    for (const done of doneTableIds) {
      await supabaseClient
        .from("wedding_guests")
        .update({ table_id: null })
        .in("id", done.ids)
        .eq("wedding_id", currentWeddingId);
    }

    await loadSeatingData();

  } finally {

    wizardBusy = false;
    renderSeatWizard();

  }

}

// 在場地上新增圓桌（可一次多張，也可以指定類型）。這是唯一會「開新桌」的地方，而且一定是你主動按的
async function insertTables(categories, singlePosition) {

  if (!currentWeddingId || categories.length === 0) return;

  let nextNumber = tableData.length > 0
    ? Math.max.apply(null, tableData.map(function(t) { return t.table_number; })) + 1
    : 1;

  const slots = singlePosition
    ? [{ x: singlePosition.left, y: singlePosition.top }]
    : layoutSlots(categories, floorRects(FLOOR_SELECTOR), false);

  const rows = categories.map(function(category, index) {

    const row = {
      wedding_id: currentWeddingId,
      table_number: nextNumber,
      table_name: "第" + nextNumber + "桌",
      category: category || null,
      capacity: DEFAULT_TABLE_CAPACITY
    };

    if (canSaveTablePosition) {
      row.pos_x = slots[index].x;
      row.pos_y = slots[index].y;
    }

    nextNumber++;
    return row;

  });

  const { error } = await supabaseClient.from("wedding_tables").insert(rows);
  if (error) throw error;

  await loadSeatingData();

}

// 自動安排：只用場地上現有的桌子，絕不新增。排不下的人會在草稿視窗列出，由你決定要不要補開
async function wizardRun(tab, groups) {

  if (wizardBusy) return;
  wizardBusy = true;

  const runButton = seatWizardModal.querySelector("#wizardRun");
  if (runButton) runButton.disabled = true;

  try {

    if (!canSaveGuestCategory) throw new Error("尚未啟用賓客類別功能，請先執行 SQL 設定。");

    const ungrouped = groups
      .filter(function(g) { return !isInCircle(g.category, tab.prefix); })
      .map(function(g) { return g.id; });

    if (ungrouped.length > 0) {
      const ok = await wizardAssign(ungrouped, tab.prefix + "・其他");
      if (!ok) return;
    }

    const inScope = function(category) { return isInCircle(category, tab.prefix); };

    const hasPending = guestData.some(function(g) {
      return !g.table_id && inScope(g.category);
    });

    if (!hasPending) {
      showToast("這一方沒有待安排的賓客");
      return;
    }

    // 只排這一方（含主桌），素食集中預設關閉，可在草稿視窗勾選
    autoSeatScope = function(group) { return inScope(group.category); };

    closeSeatWizard();

    openAutoSeatPreview(false);

  } catch (error) {

    console.error(error);
    showToast("自動安排失敗：" + error.message, "error");

  } finally {

    wizardBusy = false;
    const button = seatWizardModal.querySelector("#wizardRun");
    if (button) button.disabled = false;

  }

}

seatWizardButton.addEventListener("click", openSeatWizard);

seatWizardModal.addEventListener("click", function(event) {
  if (event.target === seatWizardModal) closeSeatWizard();
});

document.addEventListener("keydown", function(event) {
  if (event.key !== "Escape") return;
  if (!seatWizardModal.hidden) closeSeatWizard();
  if (!addGuestModal.hidden) closeAddGuestModal();
});
/* =========================================
   25. 場地圖底圖（上傳 / 網址 / 透明度與位置微調 / 同步資料庫）
========================================= */

const floorBgImage = document.getElementById("floorBgImage");
const bgMapToggleButton = document.getElementById("bgMapToggleButton");
const bgMapBar = document.getElementById("bgMapBar");
const bgMapFileInput = document.getElementById("bgMapFileInput");
const bgMapUploadBtn = document.getElementById("bgMapUploadBtn");
const bgMapUrlInput = document.getElementById("bgMapUrlInput");
const bgMapOpacity = document.getElementById("bgMapOpacity");
const bgMapScale = document.getElementById("bgMapScale");
const bgMapX = document.getElementById("bgMapX");
const bgMapY = document.getElementById("bgMapY");
const bgMapSaveBtn = document.getElementById("bgMapSaveBtn");
const bgMapClearBtn = document.getElementById("bgMapClearBtn");

let floorBgState = {
  url: "",
  opacity: 45,
  scale: 100,
  x: 0,
  y: 0
};

function renderFloorBg() {
  if (!floorBgImage) return;
  if (!floorBgState.url) {
    floorBgImage.hidden = true;
    floorBgImage.removeAttribute("src");
    return;
  }
  floorBgImage.hidden = false;
  if (floorBgImage.src !== floorBgState.url) {
    floorBgImage.src = floorBgState.url;
  }
  floorBgImage.style.opacity = String((Number(floorBgState.opacity) || 45) / 100);
  const s = (Number(floorBgState.scale) || 100) / 100;
  const x = Number(floorBgState.x) || 0;
  const y = Number(floorBgState.y) || 0;
  floorBgImage.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
}

function syncBgInputsFromState() {
  if (!bgMapUrlInput) return;
  bgMapUrlInput.value = floorBgState.url || "";
  bgMapOpacity.value = floorBgState.opacity ?? 45;
  bgMapScale.value = floorBgState.scale ?? 100;
  bgMapX.value = floorBgState.x ?? 0;
  bgMapY.value = floorBgState.y ?? 0;
}

async function loadFloorBgFromWedding() {
  if (!currentWeddingId) return;
  const { data, error } = await supabaseClient
    .from("weddings")
    .select("floor_bg")
    .eq("id", currentWeddingId)
    .single();

  if (error) {
    console.warn("[底圖] 讀取 weddings.floor_bg 失敗（請先執行 add_floor_bg.sql）：", error.message);
    return;
  }

  if (data && data.floor_bg) {
    floorBgState = Object.assign({ url: "", opacity: 45, scale: 100, x: 0, y: 0 }, data.floor_bg);
    syncBgInputsFromState();
    renderFloorBg();
  }
}

async function saveFloorBgToWedding() {
  if (!currentWeddingId) return;
  const { error } = await supabaseClient
    .from("weddings")
    .update({ floor_bg: floorBgState })
    .eq("id", currentWeddingId);

  if (error) {
    showToast("底圖儲存失敗（請確認已執行 floor_bg SQL）：" + error.message, "error");
    return;
  }
  showToast("✓ 場地圖底圖設定已儲存");
}

if (bgMapToggleButton && bgMapBar) {
  bgMapToggleButton.addEventListener("click", () => {
    bgMapBar.hidden = !bgMapBar.hidden;
  });

  bgMapUploadBtn.addEventListener("click", () => bgMapFileInput.click());

  bgMapFileInput.addEventListener("change", async (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file || !currentWeddingId) return;

    const ext = (file.name.split(".").pop() || "png").toLowerCase();
    const path = `${currentWeddingId}/floor-map-${Date.now()}.${ext}`;

    showToast("正在上傳場地圖...");
    const { error: uploadError } = await supabaseClient.storage
      .from("floor-maps")
      .upload(path, file, { upsert: true });

    if (uploadError) {
      // 若尚未建 Storage Bucket，退回本地 DataURL 預覽
      const reader = new FileReader();
      reader.onload = () => {
        floorBgState.url = reader.result;
        syncBgInputsFromState();
        renderFloorBg();
        console.warn("[底圖] 上傳 floor-maps 失敗：", uploadError.message);
        showToast("上傳失敗（" + uploadError.message + "），目前只是本機預覽；請先執行 add_floor_bg.sql 建立 floor-maps bucket", "error");
      };
      reader.readAsDataURL(file);
      return;
    }

    const { data: pub } = supabaseClient.storage.from("floor-maps").getPublicUrl(path);
    floorBgState.url = pub.publicUrl;
    syncBgInputsFromState();
    renderFloorBg();
    await saveFloorBgToWedding();
  });

  [bgMapUrlInput, bgMapOpacity, bgMapScale, bgMapX, bgMapY].forEach((el) => {
    el.addEventListener("input", () => {
      floorBgState.url = bgMapUrlInput.value.trim();
      floorBgState.opacity = Number(bgMapOpacity.value) || 45;
      floorBgState.scale = Number(bgMapScale.value) || 100;
      floorBgState.x = Number(bgMapX.value) || 0;
      floorBgState.y = Number(bgMapY.value) || 0;
      renderFloorBg();
    });
  });

  bgMapSaveBtn.addEventListener("click", saveFloorBgToWedding);

  bgMapClearBtn.addEventListener("click", async () => {
    floorBgState = { url: "", opacity: 45, scale: 100, x: 0, y: 0 };
    syncBgInputsFromState();
    renderFloorBg();
    await saveFloorBgToWedding();
  });
}

// 掛載在原本載入流程後讀取底圖
const _origLoadSeatingData = loadSeatingData;
loadSeatingData = async function () {
  await _origLoadSeatingData();
  await loadFloorBgFromWedding();
};

// 綁定「一鍵智慧排桌（預覽草稿）」按鈕
const autoSeatAllButton = document.getElementById("autoSeatAllButton");
if (autoSeatAllButton) {
  autoSeatAllButton.addEventListener("click", () => {
    autoSeatScope = null; // 排全部未分桌賓客
    openAutoSeatPreview(false);
  });
}

/* =========================================
   開啟頁面時預設縮到 60%，一眼看到大部分場地
========================================= */
fitZoomToViewport();
window.addEventListener("resize", function() {
  if (currentZoom <= 1) fitZoomToViewport();
});