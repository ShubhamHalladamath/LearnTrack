# LearnTrack — Personal Learning Workspace

LearnTrack is a personal, single-user study workspace that combines **YouTube playlist management**, **course progress tracking**, **inline video playback**, and an **Obsidian-style Markdown note-taking system** — styled in a calm vintage academic cream-and-sage aesthetic.

Everything runs locally on your Ubuntu machine with Docker Compose and SQLite. Monaco Editor, KaTeX styles/fonts, and all typography (Playfair Display, Cormorant Garamond, Lora, JetBrains Mono) are bundled directly into the frontend with no CDN dependencies.

---

## Features

- **Dashboard:** Course statistics (total playlists, completed/remaining videos, actual learning time, overall progress), **Continue Learning** banner, search & status filtering, recently watched strip, and quick playlist import.
- **YouTube Playlist Import & Refresh:** Validates URLs, paginates playlists of any length (50+ videos), batches video detail lookups to save API quota, preserves original order, deduplicates entries, and supports **Refresh** without losing progress or notes (removed videos are marked unavailable, never deleted).
- **Learning Workspace:** ~70% video player + ~30% collapsible sage playlist sidebar (stacks cleanly on mobile/tablet), top progress summary bar, previous/next lesson navigation, and automatic scroll to the current video.
- **Accurate Progress Tracking:** Saves playback position every 5 seconds while playing, plus on pause, video switch, playback end, and tab hide/close (`fetch` with `keepalive`). Tracks **actual watch time separately** from playback position so seeking never inflates statistics. Auto-completes at **≥95%**, and manual **Mark as Incomplete** is never overridden by subsequent auto-saves.
- **Obsidian-Style Markdown Notes:** Edit, Split, and Preview modes powered by Monaco Editor (custom vintage theme) and React Markdown with GFM tables/checklists, syntax-highlighted code blocks, KaTeX math equations, and raw HTML disabled.
- **Clickable Timestamp Links:** Write `[05:20](timestamp:320)` or click **Timestamp** in the toolbar to jump straight to that moment in the video.
- **Import, Export & Global Notes Library:** Download individual `.md` notes, import `.md` files with confirmation & size limits, export an entire playlist as a numbered folder ZIP, and search/filter/edit all notes from the **Notes Library** page.
- **Keyboard Shortcuts:** Space/`k` play/pause, `j`/`←` and `l`/`→` seek ±5s, `m` mute, `n`/`]` next, `p`/`[` previous, `c` toggle complete, `t` insert timestamp, `Ctrl/Cmd+S` save note immediately. Video shortcuts pause automatically while typing.
- **Database Backup & Restore:** Built-in UI dialog and CLI commands powered by SQLite's online backup API (safe with WAL mode).

---

## Quick Start (Ubuntu + Docker Compose)

### 1. Prerequisites

- Ubuntu Linux (or any OS with Docker Engine & Docker Compose v2)
- A **YouTube Data API v3** key (instructions below)

### 2. Configure Environment

```bash
cp .env.example .env
```

Edit `.env` and add your YouTube Data API v3 key:

```env
YOUTUBE_API_KEY=AIzaSy...your_actual_key...
FRONTEND_PORT=3000
FRONTEND_ORIGIN=http://localhost:3000
DATABASE_URL=sqlite:////data/learntrack.db
```

> **Security:** Never commit `.env` to Git. The YouTube API key is used **only** inside the Flask backend container and is never exposed to the browser or built into the frontend image.

### 3. Build & Start

```bash
docker compose up --build -d
```

Check that both containers report healthy:

```bash
docker compose ps
```

Open **http://localhost:3000** in your browser. The app binds strictly to `127.0.0.1:3000` so it stays accessible only from your local machine.

> **Data Warning:** Your SQLite database lives in the named Docker volume `learntrack_data` (mounted at `/data`). It survives `docker compose restart`, `docker compose down`, and rebuilds. **Never run `docker compose down -v`** unless you intend to permanently erase all playlists, progress, and notes.

---

## Getting a YouTube Data API v3 Key

1. Open the [Google Cloud Console](https://console.cloud.google.com/).
2. Create a new project (e.g., `LearnTrack`).
3. Go to **APIs & Services → Library**, search for **YouTube Data API v3**, and click **Enable**.
4. Go to **APIs & Services → Credentials → Create Credentials → API key**.
5. *(Recommended)* Click the new key → **API restrictions** → restrict it to **YouTube Data API v3**.
6. Copy the key into `YOUTUBE_API_KEY` in your root `.env` file and restart the backend:
   ```bash
   docker compose up -d backend
   ```

---

## Local Development (Without Docker)

### Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
pytest tests -v
python app.py
```

Flask runs on `http://127.0.0.1:5000` and auto-initializes `backend/data/learntrack.db` (or `DATABASE_URL` from `.env`).

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Vite runs on `http://localhost:3000` and proxies `/api` requests to `http://127.0.0.1:5000`.

---

## Database Backup & Restore

### Option A: In-App UI

Click **Backup** in the top navigation bar to download a consistent `.db` snapshot or restore from a previously exported `.db` file.

### Option B: CLI Commands (SQLite Online Backup API — WAL-safe)

**Create a backup** (safe while LearnTrack is running):

```bash
docker compose exec -T backend python -c "
import sqlite3
src = sqlite3.connect('/data/learntrack.db')
dst = sqlite3.connect('/tmp/learntrack-backup.db')
with dst:
    src.backup(dst)
dst.close()
src.close()
" && docker compose cp backend:/tmp/learntrack-backup.db ./learntrack-backup.db \
  && docker compose exec -T backend rm -f /tmp/learntrack-backup.db
```

**Restore a backup** (stops backend first so WAL files stay consistent):

```bash
docker compose stop backend
docker compose run --rm --no-deps -v "$(pwd)/learntrack-backup.db:/restore/backup.db:ro" backend python -c "
import sqlite3
src = sqlite3.connect('/restore/backup.db')
dst = sqlite3.connect('/data/learntrack.db')
with dst:
    dst.execute('PRAGMA foreign_keys = OFF')
    src.backup(dst)
    dst.execute('PRAGMA journal_mode = WAL')
    dst.execute('PRAGMA foreign_keys = ON')
dst.close()
src.close()
print('Restore complete.')
"
docker compose start backend
```

*(Note: verify the restored database by opening http://localhost:3000 or checking `GET /api/playlists`.)*

---

## Project Structure

```text
Learning_tracker/
├── backend/
│   ├── app.py
│   ├── config.py
│   ├── models/          # SQLAlchemy models (Playlist, Video, VideoProgress, VideoNote)
│   ├── routes/          # REST API blueprints
│   ├── services/        # youtube_service, progress_service, notes_service
│   ├── tests/           # pytest suite with mocked YouTube API
│   ├── requirements.txt
│   ├── Dockerfile
│   └── .dockerignore
├── frontend/
│   ├── src/
│   │   ├── components/  # Player, Sidebar, NoteEditor, MarkdownPreview, Modals
│   │   ├── pages/       # DashboardPage, WorkspacePage, NotesLibraryPage
│   │   ├── services/    # REST API client
│   │   ├── hooks/       # Toast notifications & keyboard shortcuts
│   │   ├── utils/       # Formatting & local Monaco configuration
│   │   ├── styles/      # Tailwind + vintage academic Markdown/highlight.js theme
│   │   └── App.jsx
│   ├── package.json
│   ├── vite.config.js
│   ├── tailwind.config.js
│   ├── postcss.config.js
│   ├── nginx.conf
│   ├── Dockerfile
│   └── .dockerignore
├── docker-compose.yml
├── .env.example
├── .gitignore
└── README.md
```

---

## REST API Reference

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/playlists/import` | Import a playlist from `{ "url": "..." }` |
| `GET` | `/api/playlists` | List all playlists with computed progress stats |
| `GET` | `/api/playlists/<id>` | Get playlist metadata & metrics |
| `GET` | `/api/playlists/<id>/videos` | List ordered videos with progress & note metadata |
| `POST` | `/api/playlists/<id>/refresh` | Sync new videos & order; mark removed videos unavailable |
| `DELETE` | `/api/playlists/<id>` | Delete playlist, videos, progress, and notes |
| `GET` | `/api/videos/<id>/progress` | Fetch saved video progress |
| `PUT` | `/api/videos/<id>/progress` | Save playback position & watch duration delta |
| `PATCH` | `/api/videos/<id>/complete` | Manually mark completed/incomplete |
| `GET` | `/api/videos/<id>/notes` | Fetch video Markdown note |
| `PUT` | `/api/videos/<id>/notes` | Save video Markdown note (2 MB limit) |
| `POST` | `/api/videos/<id>/notes/import` | Import `.md` file into video note |
| `GET` | `/api/videos/<id>/notes/export` | Download individual `.md` note |
| `GET` | `/api/playlists/<id>/notes/export` | Download all playlist notes as a ZIP |
| `GET` | `/api/notes` | List notes (supports `playlist_id`, `sort`) |
| `GET` | `/api/notes/search?q=keyword` | Search note content, video title, and playlist title |
| `GET` | `/api/dashboard/stats` | Overall dashboard stats, continue learning, recent videos |
| `GET` | `/api/system/backup` | Download consistent SQLite backup |
| `POST` | `/api/system/restore` | Restore from uploaded SQLite `.db` backup |
| `GET` | `/api/health` | Service & database health check |

---

## Troubleshooting

- **"YouTube API key is not configured"** — Ensure `.env` exists in the project root with a valid `YOUTUBE_API_KEY`, then run `docker compose up -d backend`.
- **"This playlist is private or restricted"** — Only **Public** and **Unlisted** YouTube playlists can be imported via the API.
- **Video shows "Playback unavailable inline"** — The creator disabled embedding on external websites. Use the **Open on YouTube** button and click **Mark Complete** once finished.
- **API quota exceeded** — YouTube Data API v3 gives a daily quota that resets at midnight Pacific Time. Refreshing playlists batches up to 50 video IDs per request to minimize quota use.
- **Port 3000 already in use** — Change `FRONTEND_PORT` and `FRONTEND_ORIGIN` in `.env` (e.g., `3001` and `http://localhost:3001`) and run `docker compose up -d`.
- **Inspect container logs** — Run `docker compose logs -f backend` or `docker compose logs -f frontend`.
# LearnTrack
# LearnTrack
