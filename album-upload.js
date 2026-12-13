
/* =========================================
   婚禮相簿｜賓客照片上傳
   完整優化版
========================================= */

document.addEventListener("DOMContentLoaded", function () {

  // 01. Supabase 連線設定
  const SUPABASE_URL = (window.SUPABASE_URL || "").replace(/\/+$/, "");
  const SUPABASE_ANON_KEY = window.SUPABASE_ANON_KEY || "";

  // 02. 頁面元素
  const photoInput = document.getElementById("photoInput");
  const photoPreview = document.getElementById("photoPreview");
  const uploadButton = document.getElementById("uploadButton");
  const uploadMessage = document.getElementById("uploadMessage");

  // 03. 讀取婚禮 ID 和上傳識別碼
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

  const UPLOAD_TYPES = [
    "image/jpeg",
    "image/png",
    "image/webp"
  ];

  let selectedFiles = [];
  let isUploading = false;
  let isProcessing = false;

  // 05. 建立上傳進度條
  const progressWrapper = document.createElement("div");
  progressWrapper.className = "upload-progress-wrapper";
  progressWrapper.hidden = true;

  const progressLabel = document.createElement("div");
  progressLabel.className = "upload-progress-label";

  const progressText = document.createElement("span");
  progressText.textContent = "上傳進度";

  const progressPercent = document.createElement("span");
  progressPercent.textContent = "0%";

  progressLabel.appendChild(progressText);
  progressLabel.appendChild(progressPercent);

  const progressBar = document.createElement("progress");
  progressBar.className = "upload-progress-bar";
  progressBar.max = 100;
  progressBar.value = 0;

  progressWrapper.appendChild(progressLabel);
  progressWrapper.appendChild(progressBar);

  photoPreview.insertAdjacentElement("afterend", progressWrapper);

  // 06. 檢查基本設定
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    uploadMessage.textContent =
      "系統連線設定不完整，請稍後再試。";

    uploadButton.disabled = true;
    return;
  }

  if (!weddingId || !uploadToken) {
    uploadMessage.textContent =
      "上傳網址資料不完整，請向新人取得正確的照片分享連結。";

    uploadButton.disabled = true;
    photoInput.disabled = true;
    return;
  }

  // 07. HEIC 格式判斷
  function isHeicFile(file) {
    const name = file.name.toLowerCase();

    return (
      file.type === "image/heic" ||
      file.type === "image/heif" ||
      name.endsWith(".heic") ||
      name.endsWith(".heif")
    );
  }

  // 08. 更新照片數量
  function updatePhotoMessage() {
    if (selectedFiles.length === 0) {
      uploadMessage.textContent =
        "請選擇想分享的婚禮照片。";
      return;
    }

    uploadMessage.textContent =
      `目前已選擇 ${selectedFiles.length} 張照片，可以送出了。`;
  }

  // 09. 重設進度條
  function resetProgress() {
    progressWrapper.hidden = true;
    progressBar.value = 0;
    progressPercent.textContent = "0%";
  }

  // 10. 顯示照片預覽及刪除按鈕
  function renderPhotoPreview() {
    photoPreview.innerHTML = "";

    selectedFiles.forEach(function (file, index) {

      const item = document.createElement("div");
      item.className = "photo-preview-item";

      const image = document.createElement("img");
      const imageUrl = URL.createObjectURL(file);

      image.src = imageUrl;
      image.alt = "婚禮照片預覽";

      image.addEventListener("load", function () {
        URL.revokeObjectURL(imageUrl);
      });

      image.addEventListener("error", function () {
        URL.revokeObjectURL(imageUrl);
      });

      const removeButton = document.createElement("button");
      removeButton.type = "button";
      removeButton.className = "photo-remove-button";
      removeButton.textContent = "×";
      removeButton.setAttribute("aria-label", "移除這張照片");

      removeButton.disabled = isUploading || isProcessing;

      removeButton.addEventListener("click", function () {

        if (isUploading || isProcessing) return;

        selectedFiles.splice(index, 1);

        renderPhotoPreview();
        updatePhotoMessage();
        resetProgress();

      });

      item.appendChild(image);
      item.appendChild(removeButton);

      photoPreview.appendChild(item);

    });
  }

  // 11. 選擇照片及自動轉檔
  photoInput.addEventListener("change", async function () {

    if (isUploading || isProcessing) return;

    const files = Array.from(photoInput.files || []);

    selectedFiles = [];
    photoPreview.innerHTML = "";
    uploadMessage.textContent = "";
    resetProgress();

    if (files.length === 0) return;

    isProcessing = true;
    photoInput.disabled = true;
    uploadButton.disabled = true;

    try {

      for (let i = 0; i < files.length; i++) {

        const file = files[i];

        if (!ALLOWED_TYPES.includes(file.type) && !isHeicFile(file)) {
          throw new Error(
            `「${file.name}」格式不支援，請選擇 JPG、PNG、WEBP 或 HEIC。`
          );
        }

        if (file.size <= 0 || file.size > MAX_FILE_SIZE) {
          throw new Error(
            `「${file.name}」大小不符合限制，每張照片不可超過 10 MB。`
          );
        }

        let uploadFile = file;

        // HEIC / HEIF 自動轉成 JPG
        if (isHeicFile(file)) {

          if (typeof window.heic2any !== "function") {
            throw new Error(
              "照片轉檔工具載入失敗，請重新整理頁面。"
            );
          }

          uploadMessage.textContent =
            `正在轉換照片 ${i + 1} / ${files.length}：${file.name}`;

          const convertedBlob = await window.heic2any({
            blob: file,
            toType: "image/jpeg",
            quality: 0.9
          });

          const jpgBlob = Array.isArray(convertedBlob)
            ? convertedBlob[0]
            : convertedBlob;

          const newName = file.name.replace(
            /\.(heic|heif)$/i,
            ".jpg"
          );

          uploadFile = new File(
            [jpgBlob],
            newName,
            {
              type: "image/jpeg",
              lastModified: Date.now()
            }
          );
        }

        if (!UPLOAD_TYPES.includes(uploadFile.type)) {
          throw new Error(
            `「${file.name}」轉換後格式不支援。`
          );
        }

        if (uploadFile.size > MAX_FILE_SIZE) {
          throw new Error(
            `「${file.name}」轉換後超過 10 MB，請選擇較小的照片。`
          );
        }

        selectedFiles.push(uploadFile);

      }

      photoInput.value = "";

      renderPhotoPreview();
      updatePhotoMessage();

    } catch (error) {

      selectedFiles = [];
      photoInput.value = "";
      photoPreview.innerHTML = "";

      uploadMessage.textContent = error.message;

    } finally {

      isProcessing = false;
      photoInput.disabled = false;
      uploadButton.disabled = false;

    }

  });

  // 12. 上傳照片
  uploadButton.addEventListener("click", async function () {

    if (isUploading || isProcessing) return;

    if (selectedFiles.length === 0) {
      uploadMessage.textContent = "請先選擇要上傳的照片。";
      return;
    }

    isUploading = true;

    const totalFiles = selectedFiles.length;
    const failedFiles = [];
    const failureMessages = [];

    let successCount = 0;

    uploadButton.disabled = true;
    photoInput.disabled = true;

    uploadButton.textContent = "準備上傳中...";

    progressWrapper.hidden = false;
    progressBar.value = 0;
    progressPercent.textContent = "0%";

    try {

      for (let i = 0; i < totalFiles; i++) {

        const file = selectedFiles[i];

        uploadButton.textContent =
          `上傳中 ${i + 1} / ${totalFiles}`;

        uploadMessage.textContent =
          `正在分享第 ${i + 1} 張照片，共 ${totalFiles} 張，請稍候...`;

        try {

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

          let result;

          try {
            result = await response.json();
          } catch {
            throw new Error("伺服器回應格式錯誤。");
          }

          if (!response.ok || !result.success) {

            const errorMessage = [
              result.error,
              result.detail,
              result.code ? `錯誤代碼：${result.code}` : ""
            ].filter(Boolean).join("｜");

            throw new Error(
              errorMessage || "照片上傳失敗。"
            );

          }

          successCount++;

        } catch (error) {

          failedFiles.push(file);

          failureMessages.push(
            `${file.name}：${error.message}`
          );

        }

        // 更新整體進度
        const completed = i + 1;
        const percent = Math.round(
          completed / totalFiles * 100
        );

        progressBar.value = percent;
        progressPercent.textContent = `${percent}%`;

      }

      // 全部成功
      if (failedFiles.length === 0) {

        selectedFiles = [];

        photoInput.value = "";
        photoPreview.innerHTML = "";

        uploadMessage.textContent =
          `✓ 照片分享完成！成功送出 ${successCount} 張照片，謝謝你的分享！`;

        progressBar.value = 100;
        progressPercent.textContent = "100%";

        uploadButton.textContent = "分享完成";

      } else {

        // 保留失敗照片，讓賓客可以重新上傳
        selectedFiles = failedFiles;

        renderPhotoPreview();

        uploadMessage.textContent =
          `已成功送出 ${successCount} 張，另有 ${failedFiles.length} 張未成功。請確認網路後重新送出剩餘照片。\n\n` +
          failureMessages.join("\n");

        uploadButton.textContent = "重新送出失敗照片";

      }

    } catch (error) {

      console.error("[婚禮相簿] 上傳錯誤：", error);

      uploadMessage.textContent =
        "目前無法完成上傳，請檢查網路後再試一次。";

    } finally {

      isUploading = false;

      uploadButton.disabled = false;
      photoInput.disabled = false;

      if (selectedFiles.length === 0) {
        uploadButton.textContent = "送出照片";
      } else if (failedFiles.length > 0) {
        uploadButton.textContent = "重新送出失敗照片";
      } else {
        uploadButton.textContent = "送出照片";
      }

    }

  });

});
