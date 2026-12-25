import os
import sqlite3
import tempfile
from datetime import datetime, timezone
from flask import Blueprint, current_app, jsonify, request, send_file
from sqlalchemy import text
from models import db, Playlist, Video, VideoProgress, VideoNote
from services.auth_service import get_current_user, login_required
from services.progress_service import compute_playlist_metrics

system_bp = Blueprint("system", __name__, url_prefix="/api")

REQUIRED_TABLES = {"playlists", "videos", "video_progress", "video_notes"}


def _get_sqlite_file_path():
    uri = current_app.config.get("SQLALCHEMY_DATABASE_URI", "")
    if not uri.startswith("sqlite:///") or uri == "sqlite:///:memory:":
        return None
    return uri[len("sqlite:///"):]


@system_bp.route("/health", methods=["GET"])
def health():
    try:
        db.session.execute(text("SELECT 1"))
        return jsonify({"status": "ok", "database": "ok"})
    except Exception:
        current_app.logger.exception("Health check database failure")
        return jsonify({"status": "error", "database": "unreachable"}), 503


@system_bp.route("/dashboard/stats", methods=["GET"])
@login_required
def dashboard_stats():
    user = get_current_user()
    playlists = Playlist.query.filter_by(user_id=user.id).order_by(
        Playlist.last_accessed_at.desc().nullslast(),
        Playlist.created_at.desc(),
    ).all()

    total_playlists = len(playlists)
    total_videos = 0
    completed_videos = 0
    total_duration_seconds = 0
    total_watched_seconds = 0
    playlist_metrics = []

    for pl in playlists:
        metrics = compute_playlist_metrics(pl)
        playlist_metrics.append(metrics)
        total_videos += metrics["total_videos"]
        completed_videos += metrics["completed_videos"]
        total_duration_seconds += metrics["total_duration_seconds"]
        total_watched_seconds += metrics["watched_duration_seconds"]

    remaining_videos = max(total_videos - completed_videos, 0)
    overall_completion_percentage = (
        round((completed_videos / total_videos) * 100.0, 1) if total_videos > 0 else 0.0
    )

    total_notes = sum(
        1 for n in (
            VideoNote.query
            .join(Video, VideoNote.video_id == Video.id)
            .join(Playlist, Video.playlist_id == Playlist.id)
            .filter(Playlist.user_id == user.id, VideoNote.markdown_content != "")
            .all()
        )
        if (n.markdown_content or "").strip()
    )

    # Continue Learning: most recently accessed incomplete playlist, fallback to most recent
    continue_learning = None
    for m in playlist_metrics:
        if m["total_videos"] > 0 and m["completion_percentage"] < 100.0:
            continue_learning = m
            break
    if continue_learning is None and playlist_metrics:
        continue_learning = playlist_metrics[0]

    recent_progress_rows = (
        VideoProgress.query
        .join(Video, VideoProgress.video_id == Video.id)
        .join(Playlist, Video.playlist_id == Playlist.id)
        .filter(Playlist.user_id == user.id, VideoProgress.last_watched_at.isnot(None))
        .order_by(VideoProgress.last_watched_at.desc())
        .limit(8)
        .all()
    )
    recently_watched = []
    for row in recent_progress_rows:
        video = row.video
        if not video or not video.playlist:
            continue
        recently_watched.append({
            "video_id": video.id,
            "youtube_video_id": video.youtube_video_id,
            "title": video.title,
            "thumbnail_url": video.thumbnail_url or "",
            "position": video.position,
            "duration_seconds": video.duration_seconds or 0,
            "playlist_id": video.playlist_id,
            "playlist_title": video.playlist.title,
            "playback_position_seconds": round(float(row.playback_position_seconds or 0.0), 2),
            "is_completed": bool(row.is_completed),
            "last_watched_at": row.last_watched_at.isoformat() if row.last_watched_at else None,
        })

    return jsonify({
        "stats": {
            "total_playlists": total_playlists,
            "total_videos": total_videos,
            "completed_videos": completed_videos,
            "remaining_videos": remaining_videos,
            "total_duration_seconds": total_duration_seconds,
            "total_watched_seconds": total_watched_seconds,
            "overall_completion_percentage": overall_completion_percentage,
            "total_notes": total_notes,
        },
        "continue_learning": continue_learning,
        "recently_watched": recently_watched,
    })


@system_bp.route("/system/backup", methods=["GET"])
@login_required
def backup_database():
    db_path = _get_sqlite_file_path()
    if not db_path or not os.path.exists(db_path):
        return jsonify({
            "error": "Database backup is only available for file-backed SQLite databases.",
            "code": "backup_unavailable",
        }), 400

    fd, temp_path = tempfile.mkstemp(prefix="learntrack-backup-", suffix=".db")
    os.close(fd)
    try:
        src = sqlite3.connect(db_path)
        dst = sqlite3.connect(temp_path)
        try:
            with dst:
                src.backup(dst)
        finally:
            dst.close()
            src.close()

        timestamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
        with open(temp_path, "rb") as f:
            import io
            buf = io.BytesIO(f.read())
        buf.seek(0)
        return send_file(
            buf,
            mimetype="application/octet-stream",
            as_attachment=True,
            download_name=f"learntrack-backup-{timestamp}.db",
        )
    except Exception:
        current_app.logger.exception("Database backup failed")
        return jsonify({"error": "Failed to create database backup.", "code": "backup_error"}), 500
    finally:
        if os.path.exists(temp_path):
            try:
                os.unlink(temp_path)
            except OSError:
                pass


@system_bp.route("/system/restore", methods=["POST"])
@login_required
def restore_database():
    db_path = _get_sqlite_file_path()
    if not db_path:
        return jsonify({
            "error": "Database restore is only available for file-backed SQLite databases.",
            "code": "restore_unavailable",
        }), 400

    uploaded = request.files.get("file")
    if uploaded is None or not (uploaded.filename or "").strip():
        return jsonify({"error": "Please upload a SQLite .db backup file.", "code": "validation_error"}), 400

    fd, temp_path = tempfile.mkstemp(prefix="learntrack-restore-", suffix=".db")
    os.close(fd)
    try:
        uploaded.save(temp_path)

        # Verify SQLite header magic bytes
        with open(temp_path, "rb") as f:
            header = f.read(16)
        if header != b"SQLite format 3\x00":
            return jsonify({"error": "Uploaded file is not a valid SQLite database.", "code": "invalid_database"}), 400

        # Run integrity check and verify LearnTrack schema tables exist
        src = sqlite3.connect(temp_path)
        try:
            check = src.execute("PRAGMA integrity_check").fetchone()
            if not check or check[0] != "ok":
                return jsonify({"error": "Backup file failed SQLite integrity check.", "code": "corrupt_database"}), 400
            tables = {
                row[0]
                for row in src.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()
            }
            missing = REQUIRED_TABLES - tables
            if missing:
                return jsonify({
                    "error": f"Backup file is missing required tables: {', '.join(sorted(missing))}.",
                    "code": "invalid_schema",
                }), 400

            # Dispose existing SQLAlchemy pooled connections before backup restore
            db.session.remove()
            db.engine.dispose()

            dst = sqlite3.connect(db_path)
            try:
                dst.execute("PRAGMA foreign_keys = OFF")
                with dst:
                    src.backup(dst)
                dst.execute("PRAGMA journal_mode = WAL")
                dst.execute("PRAGMA foreign_keys = ON")
            finally:
                dst.close()
        finally:
            src.close()

        return jsonify({"restored": True, "message": "Database restored successfully."})
    except sqlite3.DatabaseError:
        return jsonify({"error": "Uploaded file could not be read as a SQLite database.", "code": "invalid_database"}), 400
    except Exception:
        current_app.logger.exception("Database restore failed")
        return jsonify({"error": "Failed to restore database.", "code": "restore_error"}), 500
    finally:
        if os.path.exists(temp_path):
            try:
                os.unlink(temp_path)
            except OSError:
                pass
