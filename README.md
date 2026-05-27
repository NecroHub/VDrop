# VDROP — Video Downloader

A fast, clean video downloader with a dark UI. Downloads from YouTube, Twitter/X, TikTok, Instagram, Facebook, Vimeo, and 1000+ more sites via **yt-dlp**.

---

## Files

| File | Description |
|---|---|
| `index.html` | Frontend UI (open in browser) |
| `server.js` | Node.js/Express backend API |
| `package.json` | Node dependencies |

---

## Quick Start

### 1. Install system dependencies

```bash
# yt-dlp (required)
pip install yt-dlp

# ffmpeg (required for merging video+audio and MP3 export)
brew install ffmpeg        # macOS
sudo apt install ffmpeg    # Ubuntu/Debian
```

### 2. Install Node dependencies

```bash
npm install
```

### 3. Run the server

```bash
node server.js
# → http://localhost:3000
```

Open **http://localhost:3000** in your browser. The frontend is served automatically.

---

## API Endpoints

### `POST /api/info`
Fetch video metadata.

**Body:** `{ "url": "https://youtube.com/watch?v=..." }`

**Returns:** `{ title, duration, uploader, thumbnail, extractor }`

---

### `POST /api/download`
Download and stream a video file.

**Body:**
```json
{
  "url": "https://youtube.com/watch?v=...",
  "format": "mp4",      // mp4 | mp3 | webm
  "quality": "1080"     // 360 | 480 | 720 | 1080 | 2160
}
```

**Returns:** Binary file stream with appropriate `Content-Type`.

---

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | Server port |
| `YTDLP_PATH` | `yt-dlp` | Path to yt-dlp binary |

---

## Notes

- For personal/private use only. Respect each platform's Terms of Service.
- Keep `yt-dlp` updated regularly: `pip install -U yt-dlp`
- Temp files are written to your OS temp directory and deleted after streaming.
