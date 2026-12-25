# Master Prompt — LearnTrack: Personal Learning Workspace

Final specification: application features and Docker deployment

## 1. Objective

Build a fully functional personal learning website called **LearnTrack**, combining YouTube playlist management, course progress tracking, video playback and an Obsidian-style Markdown note-taking system.

I must be able to import educational YouTube playlists, watch videos inside the website, automatically resume where I stopped, and keep an editable Markdown note for every video. This is primarily a single-user personal application, and the whole stack must run with Docker Compose on my Ubuntu laptop.

## 2. Technology Stack

**Frontend:** React with Vite, Tailwind CSS, Lucide React, Monaco Editor, React Markdown, remark-gfm, remark-math, rehype-katex, KaTeX and rehype-highlight.

**Backend:** Python Flask, Flask-SQLAlchemy, Flask-CORS, Gunicorn, SQLite, python-dotenv and REST APIs.

**Deployment:** Docker, Docker Compose and Nginx.

**External APIs:** YouTube Data API v3 for playlist and video metadata, and the YouTube IFrame Player API for playback and progress tracking.

Do not use unnecessary microservices, paid services or complex infrastructure. Pin dependency and base image versions. Bundle Monaco, KaTeX styles and fonts with the frontend rather than loading them from a CDN.

## 3. UI Design and Theme

Create a premium, minimal, vintage academic interface inspired by traditional books, botanical journals and elegant study workspaces.

| Use | Color |
| --- | --- |
| Main background | `#FFF3D5` |
| Secondary background | `#FAF0D7` |
| Primary headings | `#31543C` |
| General text and buttons | `#48734C` |
| Sidebar background | `#D5D8CF` |
| Borders | `#C6CCB3` |
| Progress bars | `#48734C` |

Typography: Playfair Display italic for the logo, Cormorant Garamond for main headings, Lora for body text and JetBrains Mono for code.

- Never use pure white as the primary background.
- Use green typography throughout, with soft cream and muted sage backgrounds.
- Use subtle borders, moderate rounded corners and generous spacing.
- Avoid excessive gradients, shadows, animations, bright colors and generic corporate dashboard styling.
- Apply the theme consistently to pages, dialogs, Markdown previews and editors, including a custom Monaco theme.
- Keep text contrast readable, especially on the sage sidebar.
- Be responsive on desktop, tablet and mobile.

## 4. Dashboard

Show all imported playlists as cards, each with: thumbnail, title, total, completed and remaining videos, completion percentage, progress bar, last watched video, last accessed date, **Continue Learning** button and delete option.

Also include:

- A prominent **Import Playlist** button with a YouTube playlist URL field.
- Statistics: total playlists, completed videos, remaining videos, total learning time and overall progress.
- Playlist search and filtering.
- A Continue Learning section and recently watched videos.

## 5. Playlist Import

1. Validate the URL and extract the playlist ID.
2. Fetch playlist metadata with YouTube Data API v3.
3. Fetch all videos using pagination.
4. Fetch durations, thumbnails, titles and descriptions, batching video IDs to save quota.
5. Preserve the original playlist order and store everything in SQLite in one transaction.
6. Show the playlist on the dashboard.

Prevent duplicate playlist imports, and store a video only once per playlist. Handle invalid URLs, private playlists, unavailable videos, network failures, a missing or invalid API key and quota errors gracefully.

Provide **Refresh playlist** to add new videos and update order without deleting progress or notes. Videos that have left the playlist are marked unavailable, never deleted.

## 6. Learning Workspace

**Top section:** playlist title, completed out of total videos, completion percentage, progress bar, watched duration, remaining duration and a back to dashboard button.

**Desktop layout:** video player at about 70% width, scrollable and collapsible playlist sidebar at about 30%, and the notes workspace below the player. Stack these vertically on small screens.

**Sidebar items:** video number, thumbnail, title, duration, completion indicator and individual playback progress. Use green checkmarks for completed videos, highlight the current video and scroll to it automatically. Provide previous and next buttons.

## 7. YouTube Video Player

Embed videos with the official IFrame Player API, supporting play and pause, seeking, volume, playback speed, fullscreen, current position, duration and previous or next navigation.

Never download or rehost YouTube content. For videos that block embedding, offer an **Open on YouTube** button and manual completion tracking.

Pass the correct `origin` to the player and do not suppress the referrer. Nginx should send `Referrer-Policy: strict-origin-when-cross-origin`.

## 8. Automatic Progress Tracking

Save the playback position about every five seconds while playing, and also on pause, on video switch, on playback end and when the page is hidden or closed (use `fetch` with `keepalive`).

When a playlist is reopened, select the last watched video and restore its timestamp.

- Mark a video completed when at least 95% of its duration has actually been reached during playback.
- Provide manual Mark as Completed and Mark as Incomplete. A manual choice to mark incomplete must not be immediately overridden by the next save.
- Completion percentage = completed videos / total videos × 100.
- Track actual watch time separately from the playback position, so that seeking does not inflate statistics.
- Update playlist and dashboard indicators automatically.

## 9. Markdown Note-Taking System

Every video has its own Markdown document, with an editing experience like Obsidian or GitHub in LearnTrack’s visual style.

**Modes:** Edit (raw source), Preview (rendered) and Split (side by side).

**Markdown support:** headings, paragraphs, bold, italic, ordered and unordered lists, checklists, tables, blockquotes, links, images by URL, inline code, highlighted code blocks, LaTeX equations and horizontal dividers.

**Toolbar:** headings, bold, italic, lists, checklists, tables, code blocks, links, images, insert current video timestamp, copy Markdown and download Markdown.

**Auto-save:** save after a short debounce and show `Saving...`, `All changes saved` or `Save failed — retry`. Never lose notes when switching videos or closing the page, and never let a late response from one video overwrite another video’s note.

**Timestamp notes:** example note content:

````markdown
# Spring Security

## Important Concepts

- SecurityFilterChain
- JWT authentication
- Role-based authorization

## Video References

- [05:20](timestamp:320) — Filter configuration
- [12:35](timestamp:755) — JWT authentication flow

## Revision Checklist

- [x] Understand authentication
- [ ] Implement JWT validation

## Code Example

```java
@Bean
public SecurityFilterChain filterChain(HttpSecurity http) {
    return http.build();
}
```
````

Clicking a timestamp in the preview seeks that note’s video. React Markdown strips unknown URL schemes by default, so use a custom URL transform that allows only `timestamp:` followed by digits, keeping default sanitizing for everything else.

## 10. Markdown File Management

Store notes in SQLite and support real `.md` files:

- Download an individual note.
- Import an existing `.md` file into a video’s note, confirming before replacing existing content and enforcing a size limit.
- Export all notes of a playlist as a ZIP, named by video order and title:

```text
Spring-Boot-Course/
    01-Introduction.md
    02-Dependency-Injection.md
    03-REST-APIs.md
```

Sanitize filenames and prevent path traversal.

## 11. Global Notes Library

A separate Notes page listing notes from all playlists, with search over titles and content, filter by playlist, sort by last modified, view and edit, open the associated video and download.

## 12. Database Design

| Table | Columns |
| --- | --- |
| Playlists | id, youtube\_playlist\_id, title, description, thumbnail\_url, video\_count, last\_watched\_video\_id, created\_at, updated\_at, last\_accessed\_at |
| Videos | id, playlist\_id, youtube\_video\_id, title, description, thumbnail\_url, duration\_seconds, position, is\_available, created\_at |
| VideoProgress | id, video\_id, playback\_position\_seconds, watched\_duration\_seconds, is\_completed, completed\_at, last\_watched\_at, updated\_at |
| VideoNotes | id, video\_id, markdown\_content, created\_at, updated\_at |

Define foreign keys, indexes, relationships and uniqueness constraints (playlist YouTube ID; playlist plus video ID; one progress row and one note per video). Enable SQLite foreign keys and WAL mode, and use transactions where needed. Deleting a playlist removes its videos, progress and notes, so the confirmation dialog must say so and offer a notes export first.

## 13. REST API Endpoints

```text
POST   /api/playlists/import
GET    /api/playlists
GET    /api/playlists/<id>
GET    /api/playlists/<id>/videos
POST   /api/playlists/<id>/refresh
DELETE /api/playlists/<id>

GET    /api/videos/<id>/progress
PUT    /api/videos/<id>/progress
PATCH  /api/videos/<id>/complete

GET    /api/videos/<id>/notes
PUT    /api/videos/<id>/notes
POST   /api/videos/<id>/notes/import
GET    /api/videos/<id>/notes/export
GET    /api/playlists/<id>/notes/export
GET    /api/notes
GET    /api/notes/search?q=keyword

GET    /api/dashboard/stats
GET    /api/health
```

Use consistent JSON responses (file downloads excepted), correct status codes, request validation and meaningful error messages.

## 14. Additional Features

- Keyboard shortcuts for video navigation and note editing, which must not fire video actions while typing.
- Confirmation dialogs, empty states, toast notifications and loading skeletons.
- Database backup and restore.

## 15. Security and Configuration

- Keep the YouTube API key only on the backend. Never put it in frontend code, build arguments or image layers.
- Store secrets in a single root `.env` file and never commit it. Provide `.env.example` with `YOUTUBE_API_KEY`, `FRONTEND_PORT=3000`, `FRONTEND_ORIGIN=http://localhost:3000` and `DATABASE_URL=sqlite:////data/learntrack.db`.
- Validate all requests and restrict CORS to the configured origin.
- Disable raw HTML in Markdown and sanitize imported content and filenames.
- No authentication is required initially, so the application must stay reachable from this machine only.

## 16. Docker Setup

The entire application must start with:

```bash
cp .env.example .env   # then add the YouTube API key
docker compose up --build -d
```

It must then be available at `http://localhost:3000`.

- Separate Dockerfiles for frontend and backend, each with a `.dockerignore`.
- Multi-stage React build, with the production files served by Nginx.
- Nginx falls back to `index.html` for client-side routes, reverse-proxies `/api` to the backend without stripping the prefix, and allows uploads up to the import size limit.
- Flask runs under Gunicorn, bound to `0.0.0.0` inside the container. Use one worker with several threads to limit SQLite lock contention.
- The services communicate over the Compose network. Only the frontend publishes a port, bound as `127.0.0.1:${FRONTEND_PORT:-3000}:80`.
- A named volume mounted at `/data` holds the SQLite database. If the backend runs as a non-root user, that user must be able to write there.
- The database initializes automatically at backend start, without erasing existing data.
- Both services have health checks and `restart: unless-stopped`. The frontend waits for a healthy backend. Any tool used by a health check must exist in the image.
- Data must survive container restarts and rebuilds. The README must warn that `docker compose down -v` deletes it.
- The README must give tested backup and restore commands that use SQLite’s backup API (or stop the backend first), so that WAL data is not lost.

## 17. Project Structure

```text
LearnTrack/
├── backend/
│   ├── app.py
│   ├── config.py
│   ├── models/
│   ├── routes/
│   ├── services/
│   │   ├── youtube_service.py
│   │   ├── progress_service.py
│   │   └── notes_service.py
│   ├── tests/
│   ├── requirements.txt
│   ├── Dockerfile
│   └── .dockerignore
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── hooks/
│   │   ├── styles/
│   │   └── App.jsx
│   ├── package.json
│   ├── vite.config.js
│   ├── nginx.conf
│   ├── Dockerfile
│   └── .dockerignore
├── docker-compose.yml
├── .env.example
├── .gitignore
└── README.md
```

The frontend calls relative `/api` paths. For development outside Docker, configure a Vite proxy to Flask.

## 18. Development Instructions

Build the complete working application, not a static prototype. Use real REST APIs, real SQLite persistence and the official YouTube APIs, with no hardcoded sample data standing in for functionality. Organize code into reusable components and services, with error handling and loading states.

Work in this order, verifying each stage before the next:

1. Project skeleton, database models and Docker Compose.
2. Playlist import, refresh and dashboard.
3. Learning workspace, player and progress tracking.
4. Notes editor, auto-save and timestamps.
5. Notes library, import and export.
6. Theme polish, responsiveness, README and final checks.

## 19. Acceptance Checks

- Backend tests pass (with the YouTube API mocked) and the frontend production build succeeds.
- `docker compose up --build -d` starts both services and both report healthy.
- `http://localhost:3000` loads, and `/api/health` responds through Nginx.
- Refreshing a deep link such as a playlist page does not return 404.
- A real playlist with more than 50 videos imports in the correct order.
- Playback resumes at the saved position, and timestamp links seek correctly.
- Notes survive rapid video switching.
- Markdown and ZIP exports open correctly.
- Playlists, notes and progress remain after `docker compose restart`, and after `docker compose down` followed by `docker compose up --build -d`.
- A database backup can be restored.

Fix all errors before calling the project complete. If a check cannot be run (for example, no Docker daemon or API key is available), say so clearly and give me the exact command or steps to run it myself. Do not report it as passed.

## 20. Final Deliverables

1. Complete React frontend and Flask backend.
2. SQLite models and initialization.
3. YouTube API integration and persistent progress tracking.
4. Markdown editor with import and export.
5. Responsive vintage academic theme.
6. Automated tests for core backend functionality.
7. Dockerfiles, Nginx configuration and Docker Compose file.
8. `.env.example` and a README with Ubuntu setup, API key creation, usage, backup, restore and troubleshooting.

Prioritize functionality, clean architecture, reliability and the cream-and-green aesthetic.

**The final product should feel like a personal digital study room, combining YouTube learning, Markdown note-taking and course progress tracking into one seamless experience.**
