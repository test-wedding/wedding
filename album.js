
document.addEventListener("DOMContentLoaded", function () {

  const SUPABASE_URL = (window.SUPABASE_URL || "").replace(/\/+$/, "");
  const SUPABASE_KEY = window.SUPABASE_ANON_KEY || "";

  const params = new URLSearchParams(window.location.search);
  const weddingId = params.get("wedding_id");

  const loading = document.getElementById("albumLoading");
  const errorBox = document.getElementById("albumError");
  const empty = document.getElementById("albumEmpty");
  const grid = document.getElementById("albumPhotoGrid");
  const count = document.getElementById("albumPhotoCount");

  const lightbox = document.getElementById("albumLightbox");
  const lightboxImage = document.getElementById("albumLightboxImage");
  const lightboxClose = document.getElementById("albumLightboxClose");

  async function loadAlbum() {

    if (!SUPABASE_URL || !SUPABASE_KEY || !weddingId) {
      loading.hidden = true;
      errorBox.hidden = false;
      errorBox.textContent = "相簿連結不完整，請確認網址是否正確。";
      return;
    }

    try {

      const response = await fetch(
        `${SUPABASE_URL}/functions/v1/album-gallery?wedding_id=${encodeURIComponent(weddingId)}`,
        {
          method: "GET",
          headers: {
            apikey: SUPABASE_KEY
          }
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "相簿載入失敗");
      }

      loading.hidden = true;

      const photos = result.photos || [];

      if (photos.length === 0) {
        empty.hidden = false;
        count.textContent = "目前共有 0 張照片";
        return;
      }

      grid.innerHTML = photos.map(function (photo) {

        return `
          <div class="album-photo-card">
            <img
              src="${photo.image_url}"
              alt="婚禮分享照片"
              loading="lazy"
              data-image-url="${photo.image_url}"
            >
          </div>
        `;

      }).join("");

      count.textContent = `目前共有 ${photos.length} 張照片`;

    } catch (error) {

      console.error("[婚禮相簿]", error);

      loading.hidden = true;
      errorBox.hidden = false;
      errorBox.textContent =
        "目前無法載入相簿，請稍後再試。";

    }

  }

  grid.addEventListener("click", function (event) {

    const image = event.target.closest("img");

    if (!image) return;

    lightboxImage.src = image.dataset.imageUrl;
    lightbox.hidden = false;

  });

  function closeLightbox() {
    lightbox.hidden = true;
    lightboxImage.src = "";
  }

  lightboxClose.addEventListener("click", closeLightbox);

  lightbox.addEventListener("click", function (event) {
    if (event.target === lightbox) {
      closeLightbox();
    }
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") {
      closeLightbox();
    }
  });

  loadAlbum();

});
