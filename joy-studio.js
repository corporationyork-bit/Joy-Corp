<!-- Panel Pengaturan Integrasi Zernio Bridge (Simpan di localStorage, tanpa API Key) -->
<div id="zernioBridgeSettings" style="background:#0f2a43;color:#fff;padding:14px;border-radius:10px;border:1px solid rgba(255,255,255,0.14);margin-top:12px;">
  <div style="font-weight:700;margin-bottom:8px;">Integrasi Kirim Paket Saat Approve (YouTube & Instagram)</div>
  
  <label style="display:block;font-size:12px;margin-bottom:4px;">URL Endpoint Perantara (contoh: http://127.0.0.1:8080/api/approve-post atau URL HTTPS)</label>
  <input id="bridgeEndpointUrl" type="url" placeholder="https://domain-atau-tunnel-kamu/api/approve-post"
    style="width:100%;padding:8px;border-radius:6px;border:1px solid #335c81;background:#0b1d3a;color:#fff;margin-bottom:10px;" />

  <label style="display:block;font-size:12px;margin-bottom:4px;">Target Platform Default Saat Approve</label>
  <select id="bridgeTargetPlatform" style="width:100%;padding:8px;border-radius:6px;border:1px solid #335c81;background:#0b1d3a;color:#fff;margin-bottom:10px;">
    <option value="both">YouTube & Instagram</option>
    <option value="youtube">YouTube Saja</option>
    <option value="instagram">Instagram Saja</option>
  </select>

  <label style="display:block;font-size:12px;margin-bottom:4px;">Jadwal / Waktu Posting (Opsional — kosongkan jika diatur di script/antrean)</label>
  <input id="bridgeScheduleAt" type="datetime-local"
    style="width:100%;padding:8px;border-radius:6px;border:1px solid #335c81;background:#0b1d3a;color:#fff;margin-bottom:10px;" />

  <button type="button" onclick="saveZernioBridgeConfig()"
    style="background:#2e9e6b;color:#fff;border:none;padding:8px 14px;border-radius:6px;font-weight:600;cursor:pointer;">
    Simpan Pengaturan Zernio
  </button>
  <span id="bridgeStatusBadge" style="margin-left:10px;font-size:12px;color:#9ee6c4;"></span>
</div>

<script>
const ZERNIO_BRIDGE_CFG_KEY = "joy_studio_zernio_bridge_v1";

function getZernioBridgeConfig() {
  try {
    return JSON.parse(localStorage.getItem(ZERNIO_BRIDGE_CFG_KEY)) || {
      endpointUrl: "",
      targetPlatform: "both",
      scheduleAt: ""
    };
  } catch {
    return { endpointUrl: "", targetPlatform: "both", scheduleAt: "" };
  }
}

function saveZernioBridgeConfig() {
  const cfg = {
    endpointUrl: (document.getElementById("bridgeEndpointUrl")?.value || "").trim(),
    targetPlatform: document.getElementById("bridgeTargetPlatform")?.value || "both",
    scheduleAt: document.getElementById("bridgeScheduleAt")?.value || ""
  };
  localStorage.setItem(ZERNIO_BRIDGE_CFG_KEY, JSON.stringify(cfg));
  const badge = document.getElementById("bridgeStatusBadge");
  if (badge) badge.textContent = "Tersimpan.";
}

function initZernioBridgeConfigUI() {
  const cfg = getZernioBridgeConfig();
  if (document.getElementById("bridgeEndpointUrl")) document.getElementById("bridgeEndpointUrl").value = cfg.endpointUrl;
  if (document.getElementById("bridgeTargetPlatform")) document.getElementById("bridgeTargetPlatform").value = cfg.targetPlatform;
  if (document.getElementById("bridgeScheduleAt")) document.getElementById("bridgeScheduleAt").value = cfg.scheduleAt;
}

async function blobToBase64(blob) {
  if (!blob) return null;
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result); // data:...;base64,xxxx
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

/**
 * Panggil fungsi ini HANYA saat item video berstatus APPROVED / Disetujui.
 * @param {Object} item - Objek video dari JOY Studio
 * @param {Blob|null} videoBlob - Blob video hasil render/upload (opsional)
 * @param {Blob|null} thumbnailBlob - Blob gambar thumbnail (opsional)
 */
async function sendApprovedPackageToBridge(item, videoBlob = null, thumbnailBlob = null) {
  const cfg = getZernioBridgeConfig();
  if (!cfg.endpointUrl) {
    return { ok: false, reason: "URL endpoint perantara belum diisi." };
  }

  const payload = {
    source: "JOY_STUDIO",
    brand: "JOY CORPORATION",
    status: "APPROVED",
    approved_at: new Date().toISOString(),
    target_platforms:
      cfg.targetPlatform === "both" ? ["youtube", "instagram"] : [cfg.targetPlatform],
    scheduled_for: cfg.scheduleAt || null,
    content: {
      id: item?.id || `vid_${Date.now()}`,
      title: item?.title || item?.judul || "Video JOY Studio",
      description: item?.description || item?.deskripsi || "",
      caption: item?.caption || item?.hook || item?.title || "",
      visual_style: item?.style || item?.visualStyle || "",
      bgm_volume: item?.bgmVolume ?? null,
      video_url: item?.videoUrl || null,
      thumbnail_url: item?.thumbnailUrl || null,
      video_base64: videoBlob ? await blobToBase64(videoBlob) : null,
      thumbnail_base64: thumbnailBlob ? await blobToBase64(thumbnailBlob) : null
    }
  };

  try {
    const res = await fetch(cfg.endpointUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    return { ok: false, reason: err?.message || "Gagal menghubungi endpoint perantara." };
  }
}

document.addEventListener("DOMContentLoaded", initZernioBridgeConfigUI);
</script>
