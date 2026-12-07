/* =========================================
   01. Supabase 基本設定
========================================= */

const SUPABASE_URL = "https://nibekqzvfatdstrdfvrf.supabase.co/";

// 請填入你目前使用的 Supabase Publishable Key
const SUPABASE_KEY = "sb_publishable_8SzmSfZHVUI-oboe1XOXpA_NHIMLDUg";
// 目前登入者所管理的婚禮 ID
let currentWeddingId = null;
let isLoadingWeddingList = false;
const supabaseClient = supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);


/* =========================================
   02. 取得 HTML 元素
========================================= */

const loginSection = document.getElementById("loginSection");
const dashboardSection = document.getElementById("dashboardSection");
// 婚禮列表
const weddingPickerSection =
  document.getElementById("weddingPickerSection");

const weddingList =
  document.getElementById("weddingList");

const weddingWorkspace =
  document.getElementById("weddingWorkspace");

const selectedWeddingBar =
  document.getElementById("selectedWeddingBar");

const selectedWeddingName =
  document.getElementById("selectedWeddingName");

const addWeddingButton =
  document.getElementById("addWeddingButton");

const switchWeddingButton =
  document.getElementById("switchWeddingButton");

// 新增婚禮表單
const createWeddingForm =
  document.getElementById("createWeddingForm");

const newWeddingName =
  document.getElementById("newWeddingName");

const newWeddingDate =
  document.getElementById("newWeddingDate");

const newWeddingCapacity =
  document.getElementById("newWeddingCapacity");

const createWeddingMessage =
  document.getElementById("createWeddingMessage");

const cancelCreateWeddingButton =
  document.getElementById("cancelCreateWeddingButton");

const saveWeddingButton =
  document.getElementById("saveWeddingButton");

const loginForm = document.getElementById("loginForm");
const loginMessage = document.getElementById("loginMessage");
const loginButton = document.getElementById("loginButton");

const logoutButton = document.getElementById("logoutButton");
const userEmail = document.getElementById("userEmail");

const refreshButton = document.getElementById("refreshButton");

const exportButton = document.getElementById("exportButton");
const exportCsvButton = document.getElementById("exportCsvButton");
const clearFilterButton = document.getElementById("clearFilterButton");

const searchInput = document.getElementById("guestSearch");
const statusFilter = document.getElementById("statusFilter");
const dietFilter = document.getElementById("dietFilter");

// 新增：兒童椅與紙本喜帖篩選
const childChairFilter =
  document.getElementById("childChairFilter");

const paperFilter =
  document.getElementById("paperFilter");

const sortFilter = document.getElementById("sortFilter");

const guestTableBody = document.getElementById("guestTableBody");
const resultCount = document.getElementById("resultCount");

/* RSVP 編輯視窗 */

const rsvpEditModal = document.getElementById("rsvpEditModal");
const rsvpEditForm = document.getElementById("rsvpEditForm");

const closeRsvpEditButton =
  document.getElementById("closeRsvpEditButton");

const cancelRsvpEditButton =
  document.getElementById("cancelRsvpEditButton");

const editRsvpId = document.getElementById("editRsvpId");
const editRsvpName = document.getElementById("editRsvpName");
const editRsvpStatus = document.getElementById("editRsvpStatus");

const editRsvpDietFields =
  document.getElementById("editRsvpDietFields");

const editRsvpCount = document.getElementById("editRsvpCount");
const editRsvpMeat = document.getElementById("editRsvpMeat");

const editRsvpVegetarian =
  document.getElementById("editRsvpVegetarian");

const editRsvpDietMessage =
  document.getElementById("editRsvpDietMessage");
  
// 編輯 RSVP：新增欄位
const editRsvpAttendingFields =
  document.getElementById("editRsvpAttendingFields");

const editRsvpGuestSide =
  document.getElementById("editRsvpGuestSide");

const editRsvpChildChairCount =
  document.getElementById("editRsvpChildChairCount");

const editRsvpSpecialNeedsNote =
  document.getElementById("editRsvpSpecialNeedsNote");

const editRsvpPaperInvitation =
  document.getElementById("editRsvpPaperInvitation");

const editRsvpPaperDeliveryFields =
  document.getElementById("editRsvpPaperDeliveryFields");

const editRsvpPaperDelivery =
  document.getElementById("editRsvpPaperDelivery");

const editRsvpMailingAddressField =
  document.getElementById("editRsvpMailingAddressField");

const editRsvpMailingAddress =
  document.getElementById("editRsvpMailingAddress");


const editRsvpNote = document.getElementById("editRsvpNote");
const editRsvpMessage = document.getElementById("editRsvpMessage");

const saveRsvpEditButton =
  document.getElementById("saveRsvpEditButton");


/* =========================================
   03. 資料暫存
========================================= */

// 儲存所有賓客資料
let allGuestData = [];

// 儲存目前篩選後的資料
let filteredGuestData = [];
// =========================================
// 婚禮相簿審核資料暫存
// =========================================

// 儲存目前婚禮的所有照片
let allAlbumPhotos = [];

// 目前顯示的照片分類
let currentAlbumStatus = "pending";

// 儲存目前勾選的照片 ID
let selectedAlbumPhotoIds = [];

// 記錄目前登入的使用者
let currentUserId = null;

// 目前帳號擁有的婚禮
let allWeddings = [];

// 目前選取的婚禮名稱
let currentWeddingName = "";
/* =========================================
   自動取得目前登入者的婚禮 ID
========================================= */

/* =========================================
   取得目前登入者的所有婚禮
========================================= */

async function loadWeddingList(user) {

  const { data, error } = await supabaseClient
    .from("weddings")
    .select("id, owner_id, wedding_name, wedding_date, default_table_capacity, created_at")
    .eq("owner_id", user.id)
    .order("created_at", { ascending: true });

  if (error) {
    console.error("婚禮列表讀取失敗：", error);
    alert("無法讀取婚禮列表：" + error.message);
    return false;
  }

  allWeddings = data || [];

  // 顯示婚禮列表
  renderWeddingList();

  // 不自動進入上次選擇的婚禮
  currentWeddingId = null;
  currentWeddingName = "";

  weddingWorkspace.hidden = true;
  selectedWeddingBar.hidden = true;
  weddingPickerSection.hidden = false;

  return true;
}



/* =========================================
   顯示婚禮列表
========================================= */

function renderWeddingList() {

  weddingList.innerHTML = "";

  if (allWeddings.length === 0) {

    weddingList.innerHTML = `
      <p class="wedding-empty">
        目前還沒有婚禮，請建立第一場婚禮。
      </p>
    `;

    return;
  }

  allWeddings.forEach(function (wedding) {

    const card = document.createElement("div");
    card.className = "wedding-card";

    const info = document.createElement("div");
    info.className = "wedding-card-info";

    const name = document.createElement("h3");
    name.textContent = wedding.wedding_name || "未命名婚禮";

    const date = document.createElement("p");
    date.textContent = wedding.wedding_date
      ? new Date(wedding.wedding_date + "T00:00:00")
          .toLocaleDateString("zh-TW")
      : "尚未設定日期";

    info.appendChild(name);
    info.appendChild(date);

    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "進入管理";

    button.addEventListener("click", function () {
      selectWedding(wedding);
    });

    card.appendChild(info);
    card.appendChild(button);

    weddingList.appendChild(card);

  });

}
/* =========================================
   選擇婚禮
========================================= */

async function selectWedding(wedding) {

  // 確認婚禮存在
  if (!wedding || !wedding.id) return;

  // 確認這場婚禮屬於目前登入者
  const isOwner = allWeddings.some(function (item) {
    return item.id === wedding.id &&
           item.owner_id === currentUserId;
  });

  if (!isOwner) {
    alert("無法進入這場婚禮，請重新選擇。");
    return;
  }

  currentWeddingId = wedding.id;
  currentWeddingName = wedding.wedding_name || "未命名婚禮";
  restoreAlbumToken();
  localStorage.setItem("selectedWeddingId", wedding.id);
  localStorage.setItem("selectedWeddingName", currentWeddingName);

  selectedWeddingName.textContent = currentWeddingName;

  allGuestData = [];
  filteredGuestData = [];

  updateStats([]);

  weddingPickerSection.hidden = true;
  weddingWorkspace.hidden = false;
  selectedWeddingBar.hidden = false;

   await loadGuestData();
  await loadAlbumPhotos();
}
/* =========================================
   返回婚禮列表
========================================= */

/* =========================================
   返回婚禮列表
========================================= */

switchWeddingButton.addEventListener("click", function () {

  // 清除目前選取的婚禮
  currentWeddingId = null;
  currentWeddingName = "";

  localStorage.removeItem("selectedWeddingId");
  localStorage.removeItem("selectedWeddingName");

  // 清除上一場婚禮的資料
  allGuestData = [];
  filteredGuestData = [];

  // 隱藏管理畫面
  weddingWorkspace.hidden = true;
  selectedWeddingBar.hidden = true;

  // 顯示婚禮列表
weddingPickerSection.hidden = false;

// 確保婚禮卡片已更新
renderWeddingList();

});

/* =========================================
   開啟新增婚禮表單
========================================= */

addWeddingButton.addEventListener("click", function () {

  createWeddingForm.hidden = false;
  createWeddingMessage.textContent = "";

  newWeddingName.focus();

});


/* =========================================
   取消新增婚禮
========================================= */

cancelCreateWeddingButton.addEventListener("click", function () {

  createWeddingForm.reset();

  newWeddingCapacity.value = 10;

  createWeddingForm.hidden = true;

  createWeddingMessage.textContent = "";

});


/* =========================================
   建立新婚禮
========================================= */

createWeddingForm.addEventListener("submit", async function (event) {

  event.preventDefault();

  const weddingName = newWeddingName.value.trim();
  const weddingDate = newWeddingDate.value;
  const capacity = Number(newWeddingCapacity.value);

  if (!weddingName || !weddingDate) {
    createWeddingMessage.textContent = "請填寫婚禮名稱及日期。";
    return;
  }

  if (
    !Number.isInteger(capacity) ||
    capacity < 1 ||
    capacity > 30
  ) {
    createWeddingMessage.textContent = "每桌容納人數請填寫 1 至 30。";
    return;
  }

  saveWeddingButton.disabled = true;
  saveWeddingButton.textContent = "建立中...";

  createWeddingMessage.textContent = "";

  try {

    const { data, error } = await supabaseClient
      .from("weddings")
      .insert({
        owner_id: currentUserId,
        wedding_name: weddingName,
        wedding_date: weddingDate,
        default_table_capacity: capacity
      })
      .select("id, owner_id, wedding_name, wedding_date, default_table_capacity, created_at")
      .single();

    if (error) throw error;

    allWeddings.push(data);

    renderWeddingList();

    createWeddingForm.reset();
    newWeddingCapacity.value = 10;

    createWeddingForm.hidden = true;

    alert("婚禮建立成功！");

    // 建立後直接進入新婚禮
    await selectWedding(data);

  } catch (error) {

    console.error("建立婚禮失敗：", error);

    createWeddingMessage.textContent =
      "建立失敗：" + error.message;

  } finally {

    saveWeddingButton.disabled = false;
    saveWeddingButton.textContent = "建立婚禮";

  }

});


/* =========================================
   04. 切換登入與管理畫面
========================================= */
async function showDashboard(user) {

  if (!user) return;

  const alreadyVisible =
    !dashboardSection.hidden &&
    currentUserId === user.id;

  loginSection.hidden = true;
  dashboardSection.hidden = false;

  userEmail.textContent = user.email || "";

  currentUserId = user.id;

  const weddingListIsEmpty =
    !weddingPickerSection.hidden &&
    weddingList.children.length === 0;

  if (
    (!alreadyVisible || weddingListIsEmpty) &&
    !isLoadingWeddingList
  ) {
    isLoadingWeddingList = true;

    try {
      await loadWeddingList(user);
    } finally {
      isLoadingWeddingList = false;
    }
  }

}
/* =========================================
   顯示登入畫面
========================================= */

function showLogin() {

  loginSection.hidden = false;
  dashboardSection.hidden = true;

  weddingWorkspace.hidden = true;
  selectedWeddingBar.hidden = true;
  weddingPickerSection.hidden = true;

  currentUserId = null;
  currentWeddingId = null;
  currentWeddingName = "";

  allWeddings = [];
  allGuestData = [];
  filteredGuestData = [];

  localStorage.removeItem("selectedWeddingId");
  localStorage.removeItem("selectedWeddingName");

}
/* =========================================
   05. Email / Password 登入
========================================= */

loginForm.addEventListener("submit", async function (event) {

  event.preventDefault();

  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value;

  loginButton.disabled = true;
  loginButton.textContent = "登入中...";

  loginMessage.textContent = "";

  try {

    const { data, error } =
      await supabaseClient.auth.signInWithPassword({
        email: email,
        password: password
      });

    if (error) {
      throw error;
    }

    showDashboard(data.user);

    loginForm.reset();

  } catch (error) {

    loginMessage.textContent =
      "登入失敗：" + error.message;

  } finally {

    loginButton.disabled = false;
    loginButton.textContent = "登入管理後台";

  }

});


/* =========================================
   06. 登出功能
========================================= */

logoutButton.addEventListener("click", async function () {

  logoutButton.disabled = true;

  try {

    const { error } = await supabaseClient.auth.signOut();

    if (error) {
      throw error;
    }

    showLogin();

  } catch (error) {

    alert("登出失敗：" + error.message);

  } finally {

    logoutButton.disabled = false;

  }

});


/* =========================================
   07. 檢查登入狀態
========================================= */

async function checkLoginStatus() {

  const { data, error } =
    await supabaseClient.auth.getSession();

  if (error) {

    showLogin();

    loginMessage.textContent =
      "無法確認登入狀態，請重新登入。";

    return;

  }

  if (data.session) {

    showDashboard(data.session.user);

  } else {

    showLogin();

  }

}

checkLoginStatus();
supabaseClient.auth.onAuthStateChange(
  function (event, session) {

    setTimeout(function () {

      if (session) {
        showDashboard(session.user);
      } else {
        showLogin();
      }

    }, 0);

  }
);

/* =========================================
   08. 人數格式處理
========================================= */

function getGuestCount(value) {

  // 支援數字、文字數字及「1 位」等格式
  const match = String(value ?? "").match(/\d+/);

  return match ? Number(match[0]) : 0;

}


/* =========================================
   09. 統計 RSVP 資料
========================================= */


function updateStats(data) {

  const attending = data.filter(function (guest) {
    return guest.status === "出席";
  });

  const declined = data.filter(function (guest) {
    return guest.status === "不克出席";
  });

  const attendingCount = attending.reduce(function (total, guest) {
    return total + getGuestCount(guest.count);
  }, 0);

  const meatCount = attending.reduce(function (total, guest) {
    return total + getGuestCount(guest.meat_count);
  }, 0);

  const vegetarianCount = attending.reduce(function (total, guest) {
    return total + getGuestCount(guest.vegetarian_count);
  }, 0);

  const childChairTotal = attending.reduce(function (total, guest) {
    return total + getGuestCount(guest.child_chair_count);
  }, 0);

  const paperMail = attending.filter(function (guest) {
    return guest.paper_invitation === "需要" && guest.paper_delivery === "郵寄";
  }).length;

  const paperHand = attending.filter(function (guest) {
    return guest.paper_invitation === "需要" && guest.paper_delivery === "親送";
  }).length;

  // 檢查統計卡片是否存在
  const statElements = {
    attendingCount: document.getElementById("attendingCount"),
    declinedCount: document.getElementById("declinedCount"),
    meatCount: document.getElementById("meatCount"),
    vegetarianCount: document.getElementById("vegetarianCount"),
    totalResponseCount: document.getElementById("totalResponseCount"),
    childChairTotal: document.getElementById("childChairTotal"),
    paperTotal: document.getElementById("paperTotal")
  };

  for (const id in statElements) {

    if (!statElements[id]) {
      throw new Error("找不到統計卡片 HTML 元素：" + id);
    }

  }

  // 更新統計數字
  statElements.attendingCount.textContent = attendingCount;
  statElements.declinedCount.textContent = declined.length;
  statElements.meatCount.textContent = meatCount;
  statElements.vegetarianCount.textContent = vegetarianCount;
  statElements.totalResponseCount.textContent = data.length;
  statElements.childChairTotal.textContent = childChairTotal;
  statElements.paperTotal.textContent = paperMail + " / " + paperHand;

}


/* =========================================
   10. 讀取 RSVP 賓客資料
========================================= */

async function loadGuestData() {
   if (!currentWeddingId) {
    alert("尚未取得婚禮資料，請重新登入。");
    return;
  }

  guestTableBody.innerHTML = `
    <tr>
      <td colspan="11" class="table-message">
        資料載入中...
      </td>
    </tr>
  `;

  if (resultCount) {
    resultCount.textContent = "正在載入資料...";
  }

  try {

    const baseColumns = "id, wedding_id, name, status, count, meat_count, vegetarian_count, guest_side, note, created_at";
    const newColumns = ", child_chair_count, special_needs_note, paper_invitation, paper_delivery, mailing_address";

    let { data, error } = await supabaseClient
      .from("rsvp_responses")
      .select(baseColumns + newColumns)
      .eq("wedding_id", currentWeddingId)
      .order("created_at", { ascending: false });

    // 資料表還沒新增欄位時，退回舊欄位，後台仍可正常使用
    if (error) {

      console.warn("新欄位讀取失敗，改用舊欄位：", error.message);

      ({ data, error } = await supabaseClient
        .from("rsvp_responses")
        .select(baseColumns)
        .eq("wedding_id", currentWeddingId)
        .order("created_at", { ascending: false }));
    }

    if (error) {
      throw error;
    }

    // 保存完整資料
    allGuestData = data || [];

    // 更新統計
    updateStats(allGuestData);

    // 重新套用目前的搜尋與篩選條件
    filterGuestData();

    } catch (error) {

    console.error("讀取 RSVP 失敗：", error);

    const errorMessage = error.message || "未知錯誤";

    guestTableBody.innerHTML = `
      <tr>
        <td colspan="11" class="table-message">
          資料讀取失敗：${errorMessage}
        </td>
      </tr>
    `;

    if (resultCount) {
      resultCount.textContent = "資料讀取失敗：" + errorMessage;
    }

  }

}
/* =========================================
   11. 讀取婚禮相簿照片
========================================= */

async function loadAlbumPhotos() {

  if (!currentWeddingId) {
    return;
  }

  const albumGrid = document.getElementById("albumReviewGrid");

  if (!albumGrid) {
    return;
  }

 albumGrid.innerHTML = "<p>① 已進入相簿載入函式</p>";

  try {

    const { data, error } = await supabaseClient
      .from("wedding_photos")
      .select("*")
      .eq("wedding_id", currentWeddingId)
      .order("created_at", { ascending: false });

    if (error) {
  throw error;
}

albumGrid.innerHTML = `
  <p>查詢成功，取得照片數量：${data?.length ?? 0}</p>
`;

allAlbumPhotos = data || [];
    console.log("相簿資料讀取成功：", data);
    // 更新各分類數量
    document.getElementById("pendingPhotoCount").textContent =
      allAlbumPhotos.filter(photo => photo.status === "pending").length;

    document.getElementById("approvedPhotoCount").textContent =
      allAlbumPhotos.filter(photo => photo.status === "approved").length;

    document.getElementById("rejectedPhotoCount").textContent =
      allAlbumPhotos.filter(photo => photo.status === "rejected").length;

    // 顯示目前分類
    renderAlbumPhotos();
    

  } catch (error) {

    console.error("讀取相簿照片失敗：", error);

    albumGrid.innerHTML =
      `<p>照片載入失敗：${error.message}</p>`;

  }

}
/* =========================================
   13. 相簿分類切換
========================================= */

document.querySelectorAll(".album-tab").forEach(function (tab) {

  tab.addEventListener("click", function () {

    currentAlbumStatus = tab.dataset.status;

    // 更新目前選取的分類樣式
    document.querySelectorAll(".album-tab").forEach(function (item) {
      item.classList.remove("active");
    });

    tab.classList.add("active");

    // 清空全選狀態
    const selectAll = document.getElementById("selectAllAlbumPhotos");

    if (selectAll) {
      selectAll.checked = false;
    }

    // 重新顯示照片
    renderAlbumPhotos();

  });

});
/* =========================================
   14. 單張照片審核
========================================= */

async function updateAlbumPhotoStatus(photoId, newStatus) {

  if (!currentWeddingId) return;

  const message = document.getElementById("albumReviewMessage");

  try {

    const { error } = await supabaseClient
      .from("wedding_photos")
      .update({
        status: newStatus,
        reviewed_at: new Date().toISOString(),
        reviewed_by: currentUserId
      })
      .eq("id", photoId)
      .eq("wedding_id", currentWeddingId);

    if (error) {
      throw error;
    }

    message.textContent =
      newStatus === "approved"
        ? "照片已通過審核。"
        : "照片已拒絕。";

    // 重新讀取照片及分類數量
    await loadAlbumPhotos();

  } catch (error) {

    console.error("照片審核失敗：", error);

    message.textContent =
      "審核失敗：" + error.message;

  }

}


// 使用事件代理處理通過與拒絕按鈕
document.getElementById("albumReviewGrid")
  .addEventListener("click", function (event) {

    const approveButton = event.target.closest(".approve-photo-btn");
    const rejectButton = event.target.closest(".reject-photo-btn");

    if (approveButton) {
      updateAlbumPhotoStatus(
        approveButton.dataset.id,
        "approved"
      );
    }

    if (rejectButton) {
      updateAlbumPhotoStatus(
        rejectButton.dataset.id,
        "rejected"
      );
    }

  });
  /* =========================================
   15. 相簿照片勾選
========================================= */

// 勾選單張照片
document.getElementById("albumReviewGrid")
  .addEventListener("change", function (event) {

    if (!event.target.classList.contains("album-photo-checkbox")) {
      return;
    }

    const photoId = event.target.value;

    if (event.target.checked) {

      if (!selectedAlbumPhotoIds.includes(photoId)) {
        selectedAlbumPhotoIds.push(photoId);
      }

    } else {

      selectedAlbumPhotoIds =
        selectedAlbumPhotoIds.filter(id => id !== photoId);

    }

    updateAlbumSelectionCount();

  });


// 全選目前分類的照片
document.getElementById("selectAllAlbumPhotos")
  .addEventListener("change", function () {

    const checkboxes = document.querySelectorAll(
      ".album-photo-checkbox"
    );

    selectedAlbumPhotoIds = [];

    checkboxes.forEach(function (checkbox) {

      checkbox.checked = this.checked;

      if (this.checked) {
        selectedAlbumPhotoIds.push(checkbox.value);
      }

    }, this);

    updateAlbumSelectionCount();

  });


// 更新已選取數量
function updateAlbumSelectionCount() {

  const count = selectedAlbumPhotoIds.length;

  document.getElementById("selectedAlbumPhotoCount").textContent =
    `已選取 ${count} 張`;

}

/* =========================================
   16. 相簿照片批次審核
========================================= */

async function bulkUpdateAlbumPhotos(newStatus) {

  if (!currentWeddingId) return;

  if (selectedAlbumPhotoIds.length === 0) {
    alert("請先勾選要處理的照片。");
    return;
  }

  const actionName =
    newStatus === "approved" ? "通過" : "拒絕";

  const confirmed = confirm(
    `確定要將選取的 ${selectedAlbumPhotoIds.length} 張照片全部${actionName}嗎？`
  );

  if (!confirmed) return;

  const message = document.getElementById("albumReviewMessage");

  try {

    const { error } = await supabaseClient
      .from("wedding_photos")
      .update({
        status: newStatus,
        reviewed_at: new Date().toISOString(),
        reviewed_by: currentUserId
      })
      .eq("wedding_id", currentWeddingId)
      .in("id", selectedAlbumPhotoIds);

    if (error) {
      throw error;
    }

    message.textContent =
      `已成功${actionName} ${selectedAlbumPhotoIds.length} 張照片。`;

    selectedAlbumPhotoIds = [];

    document.getElementById("selectAllAlbumPhotos").checked = false;

    await loadAlbumPhotos();

  } catch (error) {

    console.error("批次審核失敗：", error);

    message.textContent =
      "批次審核失敗：" + error.message;

  }

}


// 批次通過
document.getElementById("bulkApprovePhotos")
  .addEventListener("click", function () {
    bulkUpdateAlbumPhotos("approved");
  });


// 批次拒絕
document.getElementById("bulkRejectPhotos")
  .addEventListener("click", function () {
    bulkUpdateAlbumPhotos("rejected");
  });

/* =========================================
   12. 顯示相簿照片
========================================= */

async function renderAlbumPhotos() {

  const albumGrid = document.getElementById("albumReviewGrid");

  if (!albumGrid) return;

  const photos = allAlbumPhotos.filter(function (photo) {
    return photo.status === currentAlbumStatus;
  });

  selectedAlbumPhotoIds = [];

  document.getElementById("selectedAlbumPhotoCount").textContent =
    "已選取 0 張";

  if (photos.length === 0) {
    albumGrid.innerHTML = "<p>目前沒有這個分類的照片。</p>";
    return;
  }

  albumGrid.innerHTML = "<p>正在準備照片...</p>";

  try {

    const photoCards = await Promise.all(
      photos.map(async function (photo) {

        const { data, error } = await supabaseClient
          .storage
          .from("wedding-albums")
          .createSignedUrl(photo.storage_path, 3600);

        if (error) {
          console.error("照片網址產生失敗：", error.message);

          return `
            <div class="album-photo-card">
              <p>照片無法顯示</p>
            </div>
          `;
        }

        return `
          <div class="album-photo-card">

            <label class="album-photo-select">
              <input
                type="checkbox"
                class="album-photo-checkbox"
                value="${photo.id}"
              >
              選取照片
            </label>

            <div class="album-photo-image">
              <img
                src="${data.signedUrl}"
                alt="賓客分享的婚禮照片"
                loading="lazy"
              >
            </div>

            <p class="album-photo-date">
              上傳時間：
              ${new Date(photo.created_at).toLocaleString("zh-TW")}
            </p>

            <div class="album-photo-actions">

              ${
                currentAlbumStatus !== "approved"
                  ? `<button type="button" class="approve-photo-btn" data-id="${photo.id}">通過</button>`
                  : ""
              }

              ${
                currentAlbumStatus !== "rejected"
                  ? `<button type="button" class="reject-photo-btn" data-id="${photo.id}">拒絕</button>`
                  : ""
              }

            </div>

          </div>
        `;

      })
    );

    albumGrid.innerHTML = photoCards.join("");

  } catch (error) {

    console.error("顯示照片失敗：", error);

    albumGrid.innerHTML =
      `<p>照片顯示失敗：${error.message}</p>`;

  }

}

/* =========================================
   11. 搜尋、篩選與排序
========================================= */

function filterGuestData() {
  const keyword = searchInput.value.trim().toLowerCase();
  const selectedStatus = statusFilter.value;
  const selectedDiet = dietFilter.value;
  const selectedChair = childChairFilter.value;
  const selectedPaper = paperFilter.value;
  const selectedSort = sortFilter.value;

  filteredGuestData = allGuestData.filter(function (guest) {

    // 搜尋姓名或郵寄地址
const searchableText = [
  guest.name || "",
  guest.mailing_address || ""
].join(" ").toLowerCase();

const matchName = searchableText.includes(keyword);

    // 出席狀態
    const matchStatus =
      selectedStatus === "all" ||
      guest.status === selectedStatus;

    // 葷食、素食
    const meatCount = Number(guest.meat_count) || 0;
    const vegetarianCount = Number(guest.vegetarian_count) || 0;

    const matchDiet =
      selectedDiet === "all" ||
      (
        guest.status === "出席" &&
        (
          (selectedDiet === "meat" && meatCount > 0) ||
          (selectedDiet === "vegetarian" && vegetarianCount > 0)
        )
      );

    // 兒童椅：只篩選有需求的人
    const chairCount = Number(guest.child_chair_count) || 0;

    const matchChair =
      selectedChair === "all" ||
      (
        guest.status === "出席" &&
        chairCount > 0
      );

    // 紙本喜帖：依郵寄或親送篩選
    const needsPaper = guest.paper_invitation === "需要";
    const delivery = guest.paper_delivery || "";

    const matchPaper =
      selectedPaper === "all" ||
      (
        guest.status === "出席" &&
        needsPaper &&
        delivery === selectedPaper
      );

    return (
      matchName &&
      matchStatus &&
      matchDiet &&
      matchChair &&
      matchPaper
    );
  });

  // 排序
  filteredGuestData.sort(function (a, b) {
    const timeA = new Date(a.created_at).getTime() || 0;
    const timeB = new Date(b.created_at).getTime() || 0;

    if (selectedSort === "oldest") {
      return timeA - timeB;
    }

    return timeB - timeA;
  });

  renderGuestTable(filteredGuestData);
}
// =========================================
// 搜尋與篩選事件綁定
// =========================================

searchInput.addEventListener("input", filterGuestData);

statusFilter.addEventListener("change", filterGuestData);

dietFilter.addEventListener("change", filterGuestData);

childChairFilter.addEventListener("change", filterGuestData);

paperFilter.addEventListener("change", filterGuestData);

sortFilter.addEventListener("change", filterGuestData);
/* =========================================
   12. 清除篩選
========================================= */

clearFilterButton.addEventListener("click", function () {

  searchInput.value = "";

  statusFilter.value = "all";

  dietFilter.value = "all";

  childChairFilter.value = "all";

  paperFilter.value = "all";

  sortFilter.value = "newest";

  filterGuestData();

});

/* =========================================
   13. 重新整理資料
========================================= */

refreshButton.addEventListener("click", async function () {

  refreshButton.disabled = true;
  refreshButton.textContent = "載入中...";

  try {

    await loadGuestData();
    await loadAlbumPhotos();

  } finally {

    refreshButton.disabled = false;
    refreshButton.textContent = "重新整理";

  }

});

/* =========================================
   14. 日期格式處理
========================================= */

function formatDate(value) {

  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return date.toLocaleString("zh-TW");

}


/* =========================================
   15. 顯示賓客資料
========================================= */

function renderGuestTable(data) {

  guestTableBody.innerHTML = "";

  // 更新目前顯示筆數
  if (resultCount) {
    resultCount.textContent =
      `目前顯示 ${data.length} 筆資料，共 ${allGuestData.length} 筆回覆`;
  }

  // 沒有符合條件的資料
  if (data.length === 0) {

    guestTableBody.innerHTML = `
      <tr>
        <td colspan="11" class="table-message">
          找不到符合條件的賓客資料
        </td>
      </tr>
    `;

    return;

  }

  data.forEach(function (guest) {

    const row = document.createElement("tr");

    // 姓名
    const nameCell = document.createElement("td");
    nameCell.textContent = guest.name || "—";
    row.appendChild(nameCell);


    // 出席狀態
    const statusCell = document.createElement("td");
    const statusBadge = document.createElement("span");

    statusBadge.classList.add("status-badge");

    if (guest.status === "出席") {

      statusBadge.classList.add("status-attending");

    } else {

      statusBadge.classList.add("status-declined");

    }

    statusBadge.textContent = guest.status || "—";

    statusCell.appendChild(statusBadge);
    row.appendChild(statusCell);


    // 人數
    const countCell = document.createElement("td");
    countCell.textContent = guest.count ?? "—";
    row.appendChild(countCell);


    // 餐點
    
    // 餐點分配
    
    // 餐點分配
    const dietCell = document.createElement("td");
    dietCell.classList.add("diet-cell");

    if (guest.status === "出席") {

      const meatCount = Number(guest.meat_count) || 0;
      const vegetarianCount = Number(guest.vegetarian_count) || 0;

      if (meatCount > 0) {
        const meatBadge = document.createElement("span");
        meatBadge.classList.add("diet-badge", "diet-meat");
        meatBadge.textContent = `葷食 ${meatCount}`;
        dietCell.appendChild(meatBadge);
      }

      if (vegetarianCount > 0) {
        const vegetarianBadge = document.createElement("span");
        vegetarianBadge.classList.add("diet-badge", "diet-vegetarian");
        vegetarianBadge.textContent = `素食 ${vegetarianCount}`;
        dietCell.appendChild(vegetarianBadge);
      }

      if (meatCount === 0 && vegetarianCount === 0) {
        dietCell.textContent = "—";
      }

    } else {

      dietCell.textContent = "—";

    }

    row.appendChild(dietCell);

    // 兒童椅
const chairCell = document.createElement("td");
const chairCount = Number(guest.child_chair_count) || 0;

if (guest.status === "出席" && chairCount > 0) {
  chairCell.textContent = chairCount;
}

row.appendChild(chairCell);
    // 紙本喜帖
const paperCell = document.createElement("td");

if (guest.status !== "出席") {

  paperCell.textContent = "—";

} else if (guest.paper_invitation === "需要") {

  paperCell.textContent = guest.paper_delivery || "尚未設定";

} else {

  paperCell.textContent = "不需要";

}

row.appendChild(paperCell);
// 郵寄地址
const addressCell = document.createElement("td");

if (
  guest.status === "出席" &&
  guest.paper_invitation === "需要" &&
  guest.paper_delivery === "郵寄"
) {
  addressCell.textContent = guest.mailing_address || "尚未填寫";
} else {
  addressCell.textContent = "";
}

row.appendChild(addressCell);
    // 其他協助
    const helpCell = document.createElement("td");
    helpCell.textContent = guest.special_needs_note || "—";
    row.appendChild(helpCell);



    // 留言
    const noteCell = document.createElement("td");
    noteCell.classList.add("note-cell");

    const noteText = document.createElement("div");
    noteText.classList.add("note-content");

    noteText.textContent = guest.note || "—";

    noteCell.appendChild(noteText);

    if (guest.note && guest.note.length > 60) {

      const toggleButton = document.createElement("button");

      toggleButton.type = "button";
      toggleButton.textContent = "展開留言";
      toggleButton.classList.add("note-toggle");

      toggleButton.addEventListener("click", function () {

        const expanded =
          noteText.classList.toggle("expanded");

        toggleButton.textContent =
          expanded ? "收合留言" : "展開留言";

      });

      noteCell.appendChild(toggleButton);

    }

    row.appendChild(noteCell);


    // 上傳時間
    const timeCell = document.createElement("td");

    timeCell.classList.add("time-cell");

    timeCell.textContent = formatDate(guest.created_at);

    row.appendChild(timeCell);
    // 編輯 RSVP
const actionCell = document.createElement("td");

const editButton = document.createElement("button");

editButton.type = "button";
editButton.textContent = "編輯";
editButton.classList.add("rsvp-edit-button");

editButton.addEventListener("click", function () {
  openRsvpEditModal(guest);
});

actionCell.appendChild(editButton);
row.appendChild(actionCell);

    guestTableBody.appendChild(row);

  });

}

/* =========================================
   16. 匯出 Excel
========================================= */

function buildExportData() {

  return filteredGuestData.map(function (guest) {

    const attending = guest.status === "出席";

    return {
      "姓名": guest.name || "",
      "出席狀態": guest.status || "",
      "親友分類": attending ? (guest.guest_side || "") : "",
      "人數": guest.count ?? "",
      "葷食人數": attending ? (guest.meat_count ?? 0) : "",
      "素食人數": attending ? (guest.vegetarian_count ?? 0) : "",
      "兒童椅張數": attending ? (guest.child_chair_count ?? 0) : "",
      "其他協助": guest.special_needs_note || "",
      "紙本喜帖": attending ? (guest.paper_invitation || "") : "",
      "收取方式": attending ? (guest.paper_delivery || "") : "",
      "郵寄地址": attending ? (guest.mailing_address || "") : "",
      "留言": guest.note || "",
      "上傳時間": formatDate(guest.created_at)
    };

  });
}

function exportDateText() {

  const now = new Date();

  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0")
  ].join("-");
}

// 匯出 CSV（加 BOM，Excel 開啟中文才不會亂碼）
if (exportCsvButton) {

  exportCsvButton.addEventListener("click", function () {

    if (filteredGuestData.length === 0) {
      alert("目前沒有可以匯出的賓客資料。");
      return;
    }

    const rows = buildExportData();
    const headers = Object.keys(rows[0]);

    function cell(value) {
      let text = String(value ?? "");
      // 避免 Excel 把開頭為 = + - @ 的內容當成公式
      if (/^[=+\-@]/.test(text)) text = "'" + text;
      return '"' + text.replace(/"/g, '""') + '"';
    }

    const lines = [headers.map(cell).join(",")].concat(
      rows.map(function (row) {
        return headers.map(function (key) { return cell(row[key]); }).join(",");
      })
    );

    const blob = new Blob(["\ufeff" + lines.join("\r\n")], {
      type: "text/csv;charset=utf-8;"
    });

    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `婚禮賓客資料_${exportDateText()}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(link.href);
  });
}

exportButton.addEventListener("click", function () {

  if (filteredGuestData.length === 0) {
    alert("目前沒有可以匯出的賓客資料。");
    return;
  }

  if (typeof XLSX === "undefined") {
    alert("Excel 匯出套件載入失敗，請重新整理網頁後再試。");
    return;
  }

  const exportData = buildExportData();

  // 建立 Excel 工作表
  const worksheet = XLSX.utils.json_to_sheet(exportData);

  // 設定欄寬
  worksheet["!cols"] = [
    { wch: 16 }, { wch: 12 }, { wch: 14 }, { wch: 8 }, { wch: 10 }, { wch: 10 },
    { wch: 10 }, { wch: 28 }, { wch: 10 }, { wch: 10 }, { wch: 36 }, { wch: 40 }, { wch: 22 }
  ];

  // 建立活頁簿
  const workbook = XLSX.utils.book_new();

  XLSX.utils.book_append_sheet(
    workbook,
    worksheet,
    "賓客回覆"
  );

  XLSX.writeFile(
    workbook,
    `婚禮賓客資料_${exportDateText()}.xlsx`
  );

});


/* =========================================
   17. RSVP 編輯功能
========================================= */

// 紙本喜帖欄位切換
function updateRsvpPaperFields() {

  const isAttending =
    editRsvpStatus.value === "出席";

  const needsPaper =
    isAttending &&
    editRsvpPaperInvitation.value === "需要";

  editRsvpPaperDeliveryFields.hidden = !needsPaper;

  editRsvpPaperDelivery.disabled = !needsPaper;
  editRsvpPaperDelivery.required = needsPaper;

  const needsAddress =
    needsPaper &&
    editRsvpPaperDelivery.value === "郵寄";

  editRsvpMailingAddressField.hidden = !needsAddress;

  editRsvpMailingAddress.disabled = !needsAddress;
  editRsvpMailingAddress.required = needsAddress;
}


// 出席欄位切換
function updateRsvpDietFields() {

  const isAttending =
    editRsvpStatus.value === "出席";

  editRsvpAttendingFields.hidden = !isAttending;

  editRsvpAttendingFields
    .querySelectorAll("input, select, textarea")
    .forEach(function (field) {

      field.disabled = !isAttending;

    });

  editRsvpCount.required = isAttending;
  editRsvpMeat.required = isAttending;
  editRsvpVegetarian.required = isAttending;
  editRsvpGuestSide.required = isAttending;

  editRsvpChildChairCount.required = isAttending;
  editRsvpPaperInvitation.required = isAttending;

  editRsvpDietMessage.textContent = isAttending
    ? "葷食與素食人數加總必須等於出席總人數。"
    : "不克出席時，系統會保留回覆紀錄並移除對應的個別賓客。";

  if (isAttending) {
    updateRsvpPaperFields();
  }

}


// 開啟編輯視窗
function openRsvpEditModal(guest) {

  if (!rsvpEditModal || !guest) return;

  editRsvpId.value = guest.id;
  editRsvpName.value = guest.name || "";
  editRsvpStatus.value = guest.status || "出席";

  editRsvpGuestSide.value =
    guest.guest_side || "";

  editRsvpCount.value =
    getGuestCount(guest.count) || 1;

  editRsvpMeat.value =
    Number(guest.meat_count) || 0;

  editRsvpVegetarian.value =
    Number(guest.vegetarian_count) || 0;

  editRsvpChildChairCount.value =
    Number(guest.child_chair_count) || 0;

  editRsvpSpecialNeedsNote.value =
    guest.special_needs_note || "";

  editRsvpPaperInvitation.value =
    guest.paper_invitation || "不需要";

  editRsvpPaperDelivery.value =
    guest.paper_delivery || "";

  editRsvpMailingAddress.value =
    guest.mailing_address || "";

  editRsvpNote.value =
    guest.note || "";

  editRsvpMessage.textContent = "";

  updateRsvpDietFields();

  rsvpEditModal.hidden = false;

  document.body.style.overflow = "hidden";

  editRsvpName.focus();

}


// 關閉編輯視窗
function closeRsvpEditModal() {

  if (!rsvpEditModal) return;

  rsvpEditModal.hidden = true;

  document.body.style.overflow = "";

  rsvpEditForm.reset();

  editRsvpMessage.textContent = "";
  editRsvpDietMessage.textContent = "";

}


// 出席狀態改變
if (editRsvpStatus) {

  editRsvpStatus.addEventListener(
    "change",
    updateRsvpDietFields
  );

}


// 紙本喜帖需求改變
if (editRsvpPaperInvitation) {

  editRsvpPaperInvitation.addEventListener(
    "change",
    updateRsvpPaperFields
  );

}


// 收取方式改變
if (editRsvpPaperDelivery) {

  editRsvpPaperDelivery.addEventListener(
    "change",
    updateRsvpPaperFields
  );

}


// 關閉按鈕
if (closeRsvpEditButton) {

  closeRsvpEditButton.addEventListener(
    "click",
    closeRsvpEditModal
  );

}

if (cancelRsvpEditButton) {

  cancelRsvpEditButton.addEventListener(
    "click",
    closeRsvpEditModal
  );

}


// 點擊背景關閉
if (rsvpEditModal) {

  rsvpEditModal.addEventListener("click", function (event) {

    if (event.target === rsvpEditModal) {
      closeRsvpEditModal();
    }

  });

}


// 按 ESC 關閉
document.addEventListener("keydown", function (event) {

  if (
    event.key === "Escape" &&
    rsvpEditModal &&
    !rsvpEditModal.hidden
  ) {
    closeRsvpEditModal();
  }

});


// 儲存修改
if (rsvpEditForm) {

  rsvpEditForm.addEventListener("submit", async function (event) {

    event.preventDefault();

    const name = editRsvpName.value.trim();
    const status = editRsvpStatus.value;
    const note = editRsvpNote.value.trim();

    if (!name) {
      editRsvpMessage.textContent = "請填寫聯絡人姓名。";
      editRsvpName.focus();
      return;
    }

    let count = null;
    let meatCount = null;
    let vegetarianCount = null;

    let guestSide = null;
    let childChairCount = null;
    let specialNeedsNote = null;

    let paperInvitation = null;
    let paperDelivery = null;
    let mailingAddress = null;

    if (status === "出席") {

      count = Number(editRsvpCount.value);
      meatCount = Number(editRsvpMeat.value);
      vegetarianCount = Number(editRsvpVegetarian.value);

      guestSide = editRsvpGuestSide.value;

      childChairCount =
        Number(editRsvpChildChairCount.value);

      specialNeedsNote =
        editRsvpSpecialNeedsNote.value.trim() || null;

      paperInvitation =
        editRsvpPaperInvitation.value;

      if (
        !Number.isInteger(count) ||
        count < 1 ||
        count > 100
      ) {
        editRsvpMessage.textContent =
          "出席總人數請填寫 1 至 100 的整數。";
        return;
      }

      if (
        !Number.isInteger(meatCount) ||
        meatCount < 0 ||
        !Number.isInteger(vegetarianCount) ||
        vegetarianCount < 0 ||
        meatCount + vegetarianCount !== count
      ) {
        editRsvpMessage.textContent =
          "葷食與素食人數加總必須等於出席總人數。";
        return;
      }

      if (
        !["男方親友", "女方親友", "雙方共同朋友"].includes(guestSide)
      ) {
        editRsvpMessage.textContent =
          "請選擇親友分類。";
        return;
      }

      if (
        !Number.isInteger(childChairCount) ||
        childChairCount < 0 ||
        childChairCount > Math.min(5, count)
      ) {
        editRsvpMessage.textContent =
          "兒童椅數量不可超過 5 張或出席人數。";
        return;
      }

      if (!["需要", "不需要"].includes(paperInvitation)) {
        editRsvpMessage.textContent =
          "請選擇紙本喜帖需求。";
        return;
      }

      if (paperInvitation === "需要") {

        paperDelivery = editRsvpPaperDelivery.value;

        if (!["郵寄", "親送"].includes(paperDelivery)) {
          editRsvpMessage.textContent =
            "請選擇紙本喜帖收取方式。";
          return;
        }

        if (paperDelivery === "郵寄") {

          mailingAddress =
            editRsvpMailingAddress.value.trim();

          if (!mailingAddress) {
            editRsvpMessage.textContent =
              "請填寫郵寄地址。";
            editRsvpMailingAddress.focus();
            return;
          }

        }

      }

    }

    saveRsvpEditButton.disabled = true;
    saveRsvpEditButton.textContent = "儲存中...";
    editRsvpMessage.textContent = "正在儲存修改...";

    try {

      const { data, error } = await supabaseClient.rpc(
        "admin_update_rsvp",
        {
          p_rsvp_id: editRsvpId.value,
          p_wedding_id: currentWeddingId,
          p_name: name,
          p_status: status,
          p_count: count,
          p_meat_count: meatCount,
          p_vegetarian_count: vegetarianCount,
          p_guest_side: guestSide,
          p_child_chair_count: childChairCount,
          p_special_needs_note: specialNeedsNote,
          p_paper_invitation: paperInvitation,
          p_paper_delivery: paperDelivery,
          p_mailing_address: mailingAddress,
          p_note: note || null
        }
      );

      if (error) throw error;

      if (!data || data.success !== true) {
        throw new Error(
          data?.message || "資料沒有成功更新。"
        );
      }

      closeRsvpEditModal();

      await loadGuestData();

      alert("RSVP 修改成功！賓客名單與統計已更新。");

    } catch (error) {

      console.error("修改 RSVP 失敗：", error);

      editRsvpMessage.textContent =
        "修改失敗：" + error.message;

    } finally {

      saveRsvpEditButton.disabled = false;
      saveRsvpEditButton.textContent = "儲存修改";

    }

  });

}

/* =========================================
   婚禮相簿：產生專屬上傳識別碼
========================================= */

const generateAlbumTokenButton = document.getElementById(
  "generateAlbumTokenButton"
);

const albumTokenResult = document.getElementById(
  "albumTokenResult"
);

const albumUploadToken = document.getElementById(
  "albumUploadToken"
);

const copyAlbumTokenButton = document.getElementById(
  "copyAlbumTokenButton"
);

const albumSettingsMessage = document.getElementById(
  "albumSettingsMessage"
);
const albumUploadLink = document.getElementById("albumUploadLink");
const copyAlbumLinkButton = document.getElementById("copyAlbumLinkButton");
const albumQRCode = document.getElementById("albumQRCode");
// 還原已保存的上傳識別碼、網址及 QR Code
function restoreAlbumToken() {

  if (!currentWeddingId) return;

  const savedToken = localStorage.getItem(
    `albumToken_${currentWeddingId}`
  );

  if (!savedToken) {
    albumTokenResult.hidden = true;
    albumUploadToken.value = "";
    albumUploadLink.value = "";
    albumQRCode.innerHTML = "";
    return;
  }

  albumUploadToken.value = savedToken;
  albumTokenResult.hidden = false;

  const uploadUrl = new URL(
    "album-upload.html",
    document.baseURI
  );

  uploadUrl.hash = new URLSearchParams({
    wedding_id: currentWeddingId,
    token: savedToken
  }).toString();

  albumUploadLink.value = uploadUrl.href;

  albumQRCode.innerHTML = "";

  if (typeof QRCode !== "undefined") {
    new QRCode(albumQRCode, {
      text: uploadUrl.href,
      width: 220,
      height: 220,
      colorDark: "#482F2B",
      colorLight: "#FFFFFF",
      correctLevel: QRCode.CorrectLevel.M
    });
  }
}

// 產生上傳識別碼
if (generateAlbumTokenButton) {

  generateAlbumTokenButton.addEventListener("click", async function () {

    if (!currentWeddingId) {
      albumSettingsMessage.textContent = "請先選擇要管理的婚禮。";
      return;
    }

    // 如果目前已顯示識別碼，代表使用者想重新設定
    let resetToken = false;

    if (albumUploadToken.value) {
      resetToken = confirm(
        "重新設定後，原本的識別碼及舊上傳連結將立即失效。確定繼續嗎？"
      );

      if (!resetToken) return;
    }

    generateAlbumTokenButton.disabled = true;
    generateAlbumTokenButton.textContent = "處理中...";
    albumSettingsMessage.textContent = "";

    try {

      // 取得目前登入者的 Session
      const {
        data: { session },
        error: sessionError
      } = await supabaseClient.auth.getSession();

      if (sessionError) throw sessionError;

      if (!session) {
        throw new Error("登入狀態已失效，請重新登入。");
      }

      // 呼叫 Edge Function
      async function configureToken(reset) {
        return await fetch(
          `${SUPABASE_URL.replace(/\/+$/, "")}/functions/v1/album-upload?action=configure`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "apikey": SUPABASE_KEY,
              "Authorization": `Bearer ${session.access_token}`
            },
            body: JSON.stringify({
              wedding_id: currentWeddingId,
              reset_token: reset
            })
          }
        );
      }

      let response = await configureToken(resetToken);
      let result = await response.json();

      // 偵測到資料庫已有識別碼，但目前後台沒有顯示
      if (
        response.status === 409 &&
        result.code === "TOKEN_ALREADY_EXISTS" &&
        !resetToken
      ) {

        const confirmed = confirm(
          "這場婚禮已經有上傳識別碼。\n\n" +
          "如果重新設定，之前的賓客上傳連結將立即失效。\n\n" +
          "確定要重新設定嗎？"
        );

        if (!confirmed) {
          albumSettingsMessage.textContent =
            "已保留原本的上傳識別碼，沒有進行變更。";
          return;
        }

        // 使用者確認後，重新產生識別碼
        response = await configureToken(true);
        result = await response.json();
      }

      if (!response.ok || !result.success) {
        throw new Error(
          result.detail ||
          result.error ||
          result.message ||
          "識別碼產生失敗"
        );
      }

      // 顯示新識別碼
      albumUploadToken.value = result.upload_token;
      // 保存目前婚禮的識別碼，方便下次進入後台還原
localStorage.setItem(
  `albumToken_${currentWeddingId}`,
  result.upload_token
);
      albumTokenResult.hidden = false;

      // 建立賓客專屬上傳網址
      const uploadUrl = new URL(
        "album-upload.html",
        document.baseURI
      );

      uploadUrl.hash = new URLSearchParams({
        wedding_id: currentWeddingId,
        token: result.upload_token
      }).toString();

      albumUploadLink.value = uploadUrl.href;

      // 產生 QR Code
      albumQRCode.innerHTML = "";

      if (typeof QRCode !== "undefined") {

        new QRCode(albumQRCode, {
          text: uploadUrl.href,
          width: 220,
          height: 220,
          colorDark: "#482F2B",
          colorLight: "#FFFFFF",
          correctLevel: QRCode.CorrectLevel.M
        });

      } else {

        albumQRCode.textContent =
          "QR Code 工具載入失敗，請重新整理頁面。";

      }

      albumSettingsMessage.textContent =
        "上傳識別碼、專屬連結及 QR Code 已建立。請保存新的連結。";

    } catch (error) {

      console.error("[相簿] 產生識別碼失敗：", error);

      albumSettingsMessage.textContent =
        "產生失敗：" + error.message;

    } finally {

      generateAlbumTokenButton.disabled = false;
      generateAlbumTokenButton.textContent = "產生上傳識別碼";

    }

  });

}
// 複製文字：支援一般瀏覽器及本機測試環境
async function copyAlbumText(value) {

  if (!value) {
    throw new Error("目前沒有可複製的內容。");
  }

  // 優先使用瀏覽器剪貼簿功能
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(value);
    return;
  }

  // 備用複製方式
  const textarea = document.createElement("textarea");

  textarea.value = value;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";

  document.body.appendChild(textarea);
  textarea.select();

  const success = document.execCommand("copy");

  textarea.remove();

  if (!success) {
    throw new Error("複製失敗，請手動選取文字複製。");
  }
}


// 複製識別碼
if (copyAlbumTokenButton) {

  copyAlbumTokenButton.addEventListener("click", async function () {

    try {
      await copyAlbumText(albumUploadToken.value);
      albumSettingsMessage.textContent = "識別碼已複製。";
    } catch (error) {
      albumSettingsMessage.textContent = error.message;
    }

  });

}


// 複製賓客上傳網址
if (copyAlbumLinkButton) {

  copyAlbumLinkButton.addEventListener("click", async function () {

    try {
      await copyAlbumText(albumUploadLink.value);
      albumSettingsMessage.textContent = "賓客上傳網址已複製。";
    } catch (error) {
      albumSettingsMessage.textContent = error.message;
    }

  });

}
// =========================================
// 恢復原本的相簿上傳連結與 QR Code
// =========================================
// =========================================
// 自動恢復已保存的相簿上傳連結
// =========================================

function restoreAlbumToken() {

  if (!currentWeddingId) return;

  const savedUrl = localStorage.getItem(
    "albumUploadUrl_" + currentWeddingId
  );

  if (!savedUrl) return;

  try {
    const originalUrl = new URL(savedUrl);

    const params = new URLSearchParams(
      originalUrl.hash.replace(/^#/, "")
    );

    const weddingId =
      params.get("wedding_id") ||
      originalUrl.searchParams.get("wedding_id");

    const token =
      params.get("token") ||
      originalUrl.searchParams.get("token");

    if (!token || weddingId !== currentWeddingId) return;

    albumUploadToken.value = token;
    albumUploadLink.value = originalUrl.href;
    albumTokenResult.hidden = false;

    albumQRCode.innerHTML = "";

    if (typeof QRCode !== "undefined") {
      new QRCode(albumQRCode, {
        text: originalUrl.href,
        width: 220,
        height: 220,
        colorDark: "#482F2B",
        colorLight: "#FFFFFF",
        correctLevel: QRCode.CorrectLevel.M
      });
    }

    albumSettingsMessage.textContent =
      "已自動恢復原本的上傳連結與 QR Code。";

  } catch (error) {
    console.error("自動恢復相簿連結失敗：", error);
  }
}
