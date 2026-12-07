
/* =========================================
   婚禮相簿｜賓客照片上傳
========================================= */

document.addEventListener("DOMContentLoaded", function () {

  // 01. Supabase 連線設定
  const SUPABASE_URL = (window.SUPABASE_URL || "").replace(/\/+$/, "");
  const SUPABASE_ANON_KEY = window.SUPABASE_ANON_KEY || "";

  // 02. 取得頁面元素
  const photoInput = document.getElementById("photoInput");
  const photoPreview = document.getElementById("photoPreview");
  const uploadButton = document.getElementById("uploadButton");
  const uploadMessage = document.getElementById("uploadMessage");

  // 03. 從專屬網址取得婚禮 ID 和識別碼
  const hashParams = new URLSearchParams(
  window.location.hash.slice(1)
);

const weddingId = hashParams.get("wedding_id");
const uploadToken = hashParams.get("token");

  // 04. 基本設定
  const MAX_FILE_SIZE = 10 * 1024 * 1024;

 const ALLOWED_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif"
];
  let selectedFiles = [];

  // 05. 檢查基本設定
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    uploadMessage.textContent = "系統連線設定不完整，請稍後再試。";
    uploadButton.disabled = true;
    return;
  }

  if (!weddingId || !uploadToken) {

  uploadMessage.textContent =
    `網址資料檢查：婚禮 ID ${weddingId ? "已讀取" : "未讀取"}；識別碼 ${uploadToken ? "已讀取" : "未讀取"}。`;

  uploadButton.disabled = true;
  return;
}
  
// 06. 判斷是否為 HEIC 照片
function isHeicFile(file) {
  const name = file.name.toLowerCase();

  return (
    file.type === "image/heic" ||
    file.type === "image/heif" ||
    name.endsWith(".heic") ||
    name.endsWith(".heif")
  );
}

// 07. 選擇照片及自動轉檔
photoInput.addEventListener("change", async function () {

  const files = Array.from(photoInput.files || []);

  selectedFiles = [];
  photoPreview.innerHTML = "";
  uploadMessage.textContent = "";

  if (files.length === 0) return;

  uploadButton.disabled = true;
  uploadMessage.textContent = "正在檢查照片格式...";

  try {

    for (const file of files) {

      if (file.size <= 0 || file.size > MAX_FILE_SIZE) {
        throw new Error("每張照片必須大於 0，且不可超過 10 MB。");
      }

      let uploadFile = file;

      // 如果是 HEIC / HEIF，自動轉成 JPG
      if (isHeicFile(file)) {

        if (typeof window.heic2any !== "function") {
          throw new Error("照片轉檔工具載入失敗，請重新整理頁面。");
        }

        uploadMessage.textContent =
          `正在轉換照片：${file.name}`;

        const convertedBlob = await window.heic2any({
          blob: file,
          toType: "image/jpeg",
          quality: 0.9
        });

        const jpgBlob = Array.isArray(convertedBlob)
          ? convertedBlob[0]
          : convertedBlob;

        const newName = file.name.replace(/\.(heic|heif)$/i, ".jpg");

        uploadFile = new File(
          [jpgBlob],
          newName,
          {
            type: "image/jpeg",
            lastModified: Date.now()
          }
        );
      }

      if (!["image/jpeg", "image/png", "image/webp"].includes(uploadFile.type)) {
        throw new Error("照片格式不支援，請選擇 JPG、PNG 或 WEBP。");
      }

      if (uploadFile.size > MAX_FILE_SIZE) {
        throw new Error("轉換後的照片超過 10 MB，請選擇較小的照片。");
      }

      selectedFiles.push(uploadFile);
    }

   // 顯示照片預覽及刪除按鈕
function renderPhotoPreview() {
  photoPreview.innerHTML = "";

  selectedFiles.forEach(function (file, index) {
    const item = document.createElement("div");
    item.className = "photo-preview-item";

    const image = document.createElement("img");
    const imageUrl = URL.createObjectURL(file);

    image.src = imageUrl;
    image.alt = "照片預覽";

    image.addEventListener("load", function () {
      URL.revokeObjectURL(imageUrl);
    });

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "photo-remove-button";
    removeButton.textContent = "×";
    removeButton.setAttribute("aria-label", "移除這張照片");

    removeButton.addEventListener("click", function () {
      selectedFiles.splice(index, 1);

      renderPhotoPreview();

      uploadMessage.textContent = selectedFiles.length > 0
        ? `目前選擇 ${selectedFiles.length} 張照片。`
        : "已移除所有照片，請重新選擇。";
    });

    item.appendChild(image);
    item.appendChild(removeButton);

    photoPreview.appendChild(item);
  });
}

renderPhotoPreview();

photoInput.value = "";

    uploadMessage.textContent =
      `已準備好 ${selectedFiles.length} 張照片，可以送出了。`;

  } catch (error) {

    selectedFiles = [];
    photoInput.value = "";
    photoPreview.innerHTML = "";

    uploadMessage.textContent = error.message;

  } finally {

    uploadButton.disabled = false;

  }

});


  // 07. 上傳照片
  uploadButton.addEventListener("click", async function () {

    if (selectedFiles.length === 0) {
      uploadMessage.textContent = "請先選擇要上傳的照片。";
      return;
    }

    uploadButton.disabled = true;

    let successCount = 0;
let failedCount = 0;
let failureMessages = [];

    try {

      for (let i = 0; i < selectedFiles.length; i++) {

        const file = selectedFiles[i];

        uploadButton.textContent =
          `上傳中 ${i + 1} / ${selectedFiles.length}`;

        const formData = new FormData();

        formData.append("wedding_id", weddingId);
        formData.append("upload_token", uploadToken);
        formData.append("photo", file);

        const response = await fetch(
          `${SUPABASE_URL}/functions/v1/album-upload?action=upload`,
          {
            method: "POST",
            headers: {
              "apikey": SUPABASE_ANON_KEY
            },
            body: formData
          }
        );

        const result = await response.json();

  if (!response.ok || !result.success) {
failureMessages.push(
  [
    result.error,
    result.detail,
    result.code ? `錯誤代碼：${result.code}` : ""
  ].filter(Boolean).join("｜") || JSON.stringify(result)
);
  failedCount++;
  continue;
}

        successCount++;

      }

      if (failedCount === 0) {

        uploadMessage.textContent =
          `成功送出 ${successCount} 張照片，謝謝你的分享！`;

        selectedFiles = [];
        photoInput.value = "";
        photoPreview.innerHTML = "";

      } else {

       uploadMessage.textContent =
  `成功 ${successCount} 張，失敗 ${failedCount} 張。\n` +
  failureMessages.join("\n");

        selectedFiles = [];
        photoInput.value = "";
        photoPreview.innerHTML = "";

      }

    } catch (error) {

      console.error("[婚禮相簿] 上傳錯誤：", error);

      uploadMessage.textContent =
        "目前無法完成上傳，請檢查網路後再試一次。";

    } finally {

      uploadButton.disabled = false;
      uploadButton.textContent = "送出照片";

    }

  });

});
