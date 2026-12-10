import base64
import json
import os
from datetime import datetime, timezone
from pathlib import Path
from flask import Flask, jsonify, request
import requests

app = Flask(__name__)

# Simpan API Key di environment variable (jangan hardcode di file publik)
ZERNIO_API_KEY = os.environ.get("ZERNIO_API_KEY", "YOUR_ZERNIO_API_KEY")
ZERNIO_BASE_URL = "https://zernio.com/api/v1"

# Isi ID profil/akun Zernio untuk YouTube & Instagram setelah cek /api/v1/profiles
YOUTUBE_PROFILE_ID = os.environ.get("ZERNIO_YOUTUBE_PROFILE_ID", "YOUR_YOUTUBE_PROFILE_ID")
INSTAGRAM_PROFILE_ID = os.environ.get("ZERNIO_INSTAGRAM_PROFILE_ID", "YOUR_INSTAGRAM_PROFILE_ID")

STORAGE_DIR = Path("./joy_zernio_data")
MEDIA_DIR = STORAGE_DIR / "media"
QUEUE_FILE = STORAGE_DIR / "queue_approved.json"
WEBHOOK_LOG_FILE = STORAGE_DIR / "webhook_events.json"

STORAGE_DIR.mkdir(parents=True, exist_ok=True)
MEDIA_DIR.mkdir(parents=True, exist_ok=True)


def load_json(path: Path, default):
    if not path.exists():
        return default
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


def save_json(path: Path, data):
    with path.open("w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)


def save_base64_file(data_uri: str, out_path: Path):
    if not data_uri or "," not in data_uri:
        return None
    _, b64_data = data_uri.split(",", 1)
    raw = base64.b64decode(b64_data)
    out_path.write_bytes(raw)
    return str(out_path)


def zernio_headers():
    return {
        "Authorization": f"Bearer {ZERNIO_API_KEY}",
        "Content-Type": "application/json",
    }


@app.get("/api/zernio/profiles")
def get_profiles():
    resp = requests.get(f"{ZERNIO_BASE_URL}/profiles", headers=zernio_headers(), timeout=30)
    return jsonify({"status_code": resp.status_code, "data": resp.json() if resp.content else None}), resp.status_code


@app.post("/api/approve-post")
def receive_approved_post():
    body = request.get_json(silent=True) or {}
    if body.get("status") != "APPROVED":
        return jsonify({"ok": False, "error": "Hanya paket berstatus APPROVED yang diterima."}), 400

    content = body.get("content", {})
    item_id = content.get("id") or f"vid_{int(datetime.now().timestamp())}"

    saved_video_path = None
    saved_thumb_path = None

    if content.get("video_base64"):
        saved_video_path = save_base64_file(content["video_base64"], MEDIA_DIR / f"{item_id}.mp4")

    if content.get("thumbnail_base64"):
        saved_thumb_path = save_base64_file(content["thumbnail_base64"], MEDIA_DIR / f"{item_id}.png")

    targets = body.get("target_platforms") or ["youtube", "instagram"]
    profile_map = {}
    if "youtube" in targets and YOUTUBE_PROFILE_ID != "YOUR_YOUTUBE_PROFILE_ID":
        profile_map["youtube"] = YOUTUBE_PROFILE_ID
    if "instagram" in targets and INSTAGRAM_PROFILE_ID != "YOUR_INSTAGRAM_PROFILE_ID":
        profile_map["instagram"] = INSTAGRAM_PROFILE_ID

    scheduled_for = body.get("scheduled_for")  # ISO string atau None (artinya masuk antrean manual)
    queue_item = {
        "id": item_id,
        "approved_at": body.get("approved_at") or datetime.now(timezone.utc).isoformat(),
        "scheduled_for": scheduled_for,
        "publish_mode": "scheduled" if scheduled_for else "manual_queue",
        "dispatch_status": "queued",
        "target_platforms": targets,
        "profile_map": profile_map,
        "title": content.get("title", ""),
        "description": content.get("description", ""),
        "caption": content.get("caption", ""),
        "visual_style": content.get("visual_style", ""),
        "video_path": saved_video_path,
        "thumbnail_path": saved_thumb_path,
    }

    queue = load_json(QUEUE_FILE, [])
    queue.append(queue_item)
    save_json(QUEUE_FILE, queue)

    return jsonify({"ok": True, "queued_item": queue_item}), 201


@app.post("/api/dispatch-next")
def dispatch_next_approved():
    """
    Dipanggil saat kamu siap memicu kirim item berikutnya ke Zernio sesuai waktu/kontrolmu.
    Sesuaikan endpoint & payload /posts dengan dokumentasi API Zernio akunmu.
    """
    queue = load_json(QUEUE_FILE, [])
    target_item = next((x for x in queue if x.get("dispatch_status") == "queued"), None)
    if not target_item:
        return jsonify({"ok": False, "message": "Tidak ada item antrean berstatus queued."}), 404

    payload = {
        "title": target_item["title"],
        "description": target_item["description"],
        "caption": target_item["caption"],
        "platforms": target_item["target_platforms"],
        "profile_ids": target_item["profile_map"],
        "scheduled_for": target_item["scheduled_for"],
        "video_path": target_item["video_path"],
        "thumbnail_path": target_item["thumbnail_path"],
    }

    # Contoh pemanggilan endpoint posting di Zernio (sesuaikan field jika API Zernio meminta format tertentu)
    resp = requests.post(f"{ZERNIO_BASE_URL}/posts", headers=zernio_headers(), json=payload, timeout=60)
    resp_json = resp.json() if resp.content else {}

    target_item["dispatch_status"] = "sent_to_zernio" if resp.ok else "dispatch_error"
    target_item["zernio_response"] = resp_json
    target_item["dispatched_at"] = datetime.now(timezone.utc).isoformat()
    save_json(QUEUE_FILE, queue)

    return jsonify({"ok": resp.ok, "item": target_item, "zernio_status": resp.status_code}), (200 if resp.ok else resp.status_code)


@app.post("/webhook/zernio")
def zernio_webhook():
    event_data = request.get_json(silent=True) or {}
    logs = load_json(WEBHOOK_LOG_FILE, [])
    logs.append({
        "received_at": datetime.now(timezone.utc).isoformat(),
        "signature": request.headers.get("X-Zernio-Signature"),
        "payload": event_data,
    })
    save_json(WEBHOOK_LOG_FILE, logs)
    return jsonify({"received": True}), 200


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=8080)
