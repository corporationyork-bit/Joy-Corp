const ZERNIO_BRIDGE_STORAGE_KEY = "JOY_STUDIO_ZERNIO_BRIDGE_URL";
const DEFAULT_ZERNIO_APPROVE_URL = "http://127.0.0.1:8080/api/approve-post";

function getZernioApproveUrl() {
  const inputEl = document.getElementById("zernio-bridge-url");
  const raw =
    (inputEl && inputEl.value.trim()) ||
    localStorage.getItem(ZERNIO_BRIDGE_STORAGE_KEY) ||
    DEFAULT_ZERNIO_APPROVE_URL;

  const clean = raw.replace(/\/+$/, "");
  localStorage.setItem(ZERNIO_BRIDGE_STORAGE_KEY, clean);
  return clean.endsWith("/api/approve-post") ? clean : `${clean}/api/approve-post`;
}

async function sendApprovedPackageToBridge(pkg) {
  const platforms = Array.isArray(pkg.target_platforms)
    ? pkg.target_platforms
        .map((p) => String(p).toLowerCase())
        .filter((p) => p === "youtube" || p === "instagram")
        .slice(0, 2)
    : ["youtube", "instagram"];

  const payload = {
    source: "JOY_STUDIO",
    brand: "JOY CORPORATION",
    status: "APPROVED",
    publish_mode: pkg.publish_mode || "manual_queue",
    scheduled_for: pkg.scheduled_for || null,
    target_platforms: platforms,
    content: {
      id: pkg.id,
      title: pkg.title || "",
      description: pkg.description || "",
      caption: pkg.caption || "",
      visual_style: pkg.visual_style || "",
      video_path: pkg.video_path || null,
      thumbnail_path: pkg.thumbnail_path || null,
    },
  };

  const endpoint = getZernioApproveUrl();
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) {
    throw new Error(data.message || data.error || `Gagal kirim ke bridge (HTTP ${res.status})`);
  }
  return data;
}

// Event delegation untuk tombol "Setujui" pada item konten JOY Studio
document.addEventListener("click", async (event) => {
  const btn = event.target.closest("[data-action='approve-post'], .btn-approve-post");
  if (!btn) return;

  const card = btn.closest("[data-post-id]");
  const postId = btn.dataset.postId || (card && card.dataset.postId) || `joy_${Date.now()}`;

  const pkg = {
    id: postId,
    title: btn.dataset.title || (card && card.dataset.title) || "Konten JOY Studio",
    description: btn.dataset.description || (card && card.dataset.description) || "",
    caption: btn.dataset.caption || (card && card.dataset.caption) || "",
    visual_style: btn.dataset.visualStyle || (card && card.dataset.visualStyle) || "",
    target_platforms: ["youtube", "instagram"],
    publish_mode: "manual_queue",
    scheduled_for: null,
    video_path: btn.dataset.videoPath || null,
    thumbnail_path: btn.dataset.thumbnailPath || null,
  };

  const originalText = btn.textContent;
  btn.disabled = true;
  btn.textContent = "Mengirim...";

  try {
    await sendApprovedPackageToBridge(pkg);
    btn.textContent = "Disetujui ✓";
  } catch (err) {
    btn.disabled = false;
    btn.textContent = originalText;
    console.error("Zernio Bridge error:", err);
    alert(`Gagal mengirim ke Zernio Bridge: ${err.message}`);
  }
});
