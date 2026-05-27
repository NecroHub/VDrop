/**
 * VDROP — Backend Server v3
 * Node.js + Express + yt-dlp
 */

const express = require('express');
const { exec, spawn } = require('child_process');
const path    = require('path');
const fs      = require('fs');
const os      = require('os');
const cors    = require('cors');

const app  = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));

const TMP = path.join(os.tmpdir(), 'vdrop');
if (!fs.existsSync(TMP)) fs.mkdirSync(TMP, { recursive: true });

function sanitizeURL(url) {
  try { return new URL(url).href; } catch { return null; }
}

function ytDlpPath() {
  return process.env.YTDLP_PATH ||
    'C:\\Users\\formy\\AppData\\Local\\Microsoft\\WinGet\\Packages\\yt-dlp.yt-dlp_Microsoft.Winget.Source_8wekyb3d8bbwe\\yt-dlp.exe';
}

function ffmpegPath() {
  return process.env.FFMPEG_PATH ||
    'C:\\Users\\formy\\AppData\\Local\\Microsoft\\WinGet\\Packages\\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\\ffmpeg-8.1.1-full_build\\bin\\ffmpeg.exe';
}

// ─── /api/info — metadata + available formats ─────────────────────────────────
app.post('/api/info', (req, res) => {
  const { url } = req.body;
  const safeURL = sanitizeURL(url);
  if (!safeURL) return res.status(400).send('Invalid URL');

  const cmd = `"${ytDlpPath()}" --dump-json --no-playlist --no-check-certificates --ffmpeg-location "${ffmpegPath()}" "${safeURL}"`;

  exec(cmd, { timeout: 60000, maxBuffer: 10 * 1024 * 1024 }, (err, stdout, stderr) => {
    if (err) {
      console.error('[info error]', stderr);
      return res.status(500).send('Could not fetch video info. Check the URL and try again.');
    }
    try {
      const info = JSON.parse(stdout);

      // Build a clean list of available video qualities
      const seen = new Set();
      const formats = (info.formats || [])
        .filter(f => f.vcodec && f.vcodec !== 'none' && f.height)
        .sort((a, b) => (b.height - a.height) || (b.tbr || 0) - (a.tbr || 0))
        .filter(f => {
          if (seen.has(f.height)) return false;
          seen.add(f.height);
          return true;
        })
        .map(f => ({
          quality: f.height,
          label:   f.height >= 2160 ? '4K' : f.height >= 1440 ? '2K' : f.height >= 1080 ? 'Full HD' : f.height >= 720 ? 'HD' : 'SD',
          ext:     f.ext || 'mp4',
          fps:     f.fps || null,
          tbr:     Math.round(f.tbr || 0),
        }));

      res.json({
        title:     info.title     || 'Unknown',
        duration:  info.duration  || 0,
        uploader:  info.uploader  || '',
        thumbnail: info.thumbnail || '',
        extractor: info.extractor || '',
        view_count: info.view_count || 0,
        formats,
      });
    } catch (e) {
      console.error(e);
      res.status(500).send('Failed to parse video info.');
    }
  });
});

// ─── /api/download ────────────────────────────────────────────────────────────
app.post('/api/download', (req, res) => {
  const { url, format = 'mp4', quality = 'best' } = req.body;
  const safeURL = sanitizeURL(url);
  if (!safeURL) return res.status(400).send('Invalid URL');

  const tmpFile = path.join(TMP, `vdrop_${Date.now()}`);
  const args    = [];

  if (format === 'mp3') {
    args.push('-x', '--audio-format', 'mp3', '--audio-quality', '0');
  } else {
    let fmt;
    if (quality === 'best') {
      fmt = format === 'webm'
        ? 'bestvideo[ext=webm]+bestaudio[ext=webm]/bestvideo+bestaudio/best'
        : 'bestvideo[ext=mp4]+bestaudio[ext=m4a]/bestvideo+bestaudio/best';
    } else {
      fmt = format === 'webm'
        ? `bestvideo[ext=webm][height<=${quality}]+bestaudio[ext=webm]/bestvideo[height<=${quality}]+bestaudio/best[height<=${quality}]`
        : `bestvideo[ext=mp4][height<=${quality}]+bestaudio[ext=m4a]/bestvideo[height<=${quality}]+bestaudio/best[height<=${quality}]`;
    }
    args.push('-f', fmt, '--merge-output-format', format);
  }

  args.push(
    '--no-playlist',
    '--no-check-certificates',
    '--ffmpeg-location', ffmpegPath(),
    '-o', tmpFile + '.%(ext)s',
    safeURL
  );

  console.log('[yt-dlp]', args.join(' '));

  const ytdlp = spawn(ytDlpPath(), args);
  let stderr = '';

  ytdlp.stderr.on('data', d => { stderr += d.toString(); process.stdout.write(d); });
  ytdlp.stdout.on('data', d => process.stdout.write(d));

  ytdlp.on('close', code => {
    if (code !== 0) {
      cleanup(tmpFile);
      return res.status(500).send('Download failed: ' + (stderr.split('\n').filter(Boolean).pop() || 'Unknown error'));
    }

    const files = fs.readdirSync(TMP).filter(f => f.startsWith(path.basename(tmpFile)));
    if (!files.length) return res.status(500).send('Output file not found.');

    const outFile = path.join(TMP, files[0]);
    const ext     = path.extname(outFile).slice(1);

    res.setHeader('Content-Type', mimeFor(ext));
    res.setHeader('Content-Disposition', `attachment; filename="video.${ext}"`);
    res.setHeader('Content-Length', fs.statSync(outFile).size);

    const stream = fs.createReadStream(outFile);
    stream.pipe(res);
    stream.on('close', () => fs.unlink(outFile, () => {}));
    stream.on('error',  () => res.status(500).send('Stream error'));
  });
});

function mimeFor(ext) {
  return { mp4: 'video/mp4', webm: 'video/webm', mp3: 'audio/mpeg', m4a: 'audio/mp4' }[ext] || 'application/octet-stream';
}

function cleanup(base) {
  try {
    fs.readdirSync(TMP)
      .filter(f => f.startsWith(path.basename(base)))
      .forEach(f => fs.unlinkSync(path.join(TMP, f)));
  } catch {}
}

app.listen(PORT, () => console.log(`\n  VDROP → http://localhost:${PORT}\n`));