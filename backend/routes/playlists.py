from flask import Blueprint, current_app, jsonify, request, send_file
from sqlalchemy.exc import IntegrityError
from models import db, Playlist, Video, VideoProgress, VideoNote, utcnow
from services.auth_service import get_current_user, login_required
from services.youtube_service import YouTubeService, YouTubeServiceError, extract_playlist_id
from services.progress_service import compute_playlist_metrics
from services.notes_service import build_playlist_notes_zip

playlists_bp = Blueprint("playlists", __name__, url_prefix="/api/playlists")


def _get_youtube_service() -> YouTubeService:
    return YouTubeService(
        api_key=current_app.config.get("YOUTUBE_API_KEY", ""),
        base_url=current_app.config.get("YOUTUBE_API_BASE_URL", "https://www.googleapis.com/youtube/v3"),
        timeout=current_app.config.get("YOUTUBE_REQUEST_TIMEOUT", 15),
    )


@playlists_bp.route("/import", methods=["POST"])
@login_required
def import_playlist():
    user = get_current_user()
    payload = request.get_json(silent=True) or {}
    url = payload.get("url", "")

    try:
        youtube_playlist_id = extract_playlist_id(url)
    except YouTubeServiceError as exc:
        return jsonify({"error": exc.message, "code": exc.error_code}), exc.status_code

    existing = Playlist.query.filter_by(user_id=user.id, youtube_playlist_id=youtube_playlist_id).first()
    if existing is not None:
        return jsonify({
            "error": "This playlist has already been imported.",
            "code": "duplicate_playlist",
            "playlist_id": existing.id,
        }), 409

    try:
        fetched = _get_youtube_service().fetch_playlist_data(youtube_playlist_id)
    except YouTubeServiceError as exc:
        return jsonify({"error": exc.message, "code": exc.error_code}), exc.status_code

    p_info = fetched["playlist"]
    v_items = fetched["videos"]

    now = utcnow()
    try:
        playlist = Playlist(
            user_id=user.id,
            youtube_playlist_id=p_info["youtube_playlist_id"],
            title=p_info["title"],
            description=p_info["description"],
            thumbnail_url=p_info["thumbnail_url"],
            video_count=len(v_items),
            created_at=now,
            updated_at=now,
            last_accessed_at=now,
        )
        db.session.add(playlist)
        db.session.flush()

        for item in v_items:
            video = Video(
                playlist_id=playlist.id,
                youtube_video_id=item["youtube_video_id"],
                title=item["title"],
                description=item["description"],
                thumbnail_url=item["thumbnail_url"],
                duration_seconds=item["duration_seconds"],
                position=item["position"],
                is_available=item["is_available"],
                created_at=now,
            )
            db.session.add(video)
            db.session.flush()
            db.session.add(VideoProgress(video_id=video.id))
            db.session.add(VideoNote(video_id=video.id, markdown_content=""))

        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return jsonify({
            "error": "This playlist has already been imported.",
            "code": "duplicate_playlist",
        }), 409
    except Exception:
        db.session.rollback()
        current_app.logger.exception("Failed to store imported playlist")
        return jsonify({"error": "Failed to save playlist to database.", "code": "db_error"}), 500

    return jsonify({"playlist": compute_playlist_metrics(playlist)}), 201


@playlists_bp.route("", methods=["GET"])
@login_required
def list_playlists():
    user = get_current_user()
    search = (request.args.get("search") or "").strip().lower()
    status_filter = (request.args.get("status") or "all").strip().lower()

    playlists = Playlist.query.filter_by(user_id=user.id).order_by(
        Playlist.last_accessed_at.desc().nullslast(),
        Playlist.created_at.desc(),
    ).all()

    results = []
    for pl in playlists:
        metrics = compute_playlist_metrics(pl)
        if search and search not in metrics["title"].lower() and search not in metrics["description"].lower():
            continue
        pct = metrics["completion_percentage"]
        if status_filter == "completed" and (metrics["total_videos"] == 0 or pct < 100.0):
            continue
        elif status_filter == "in_progress" and not (0.0 < pct < 100.0):
            continue
        elif status_filter == "not_started" and pct > 0.0:
            continue
        results.append(metrics)

    return jsonify({"playlists": results})


@playlists_bp.route("/<int:playlist_id>", methods=["GET"])
@login_required
def get_playlist(playlist_id: int):
    user = get_current_user()
    playlist = Playlist.query.filter_by(id=playlist_id, user_id=user.id).first()
    if playlist is None:
        return jsonify({"error": "Playlist not found.", "code": "not_found"}), 404

    videos = (
        Video.query.filter_by(playlist_id=playlist.id)
        .order_by(Video.position.asc())
        .all()
    )
    return jsonify({"playlist": compute_playlist_metrics(playlist, videos=videos)})


@playlists_bp.route("/<int:playlist_id>/videos", methods=["GET"])
@login_required
def get_playlist_videos(playlist_id: int):
    user = get_current_user()
    playlist = Playlist.query.filter_by(id=playlist_id, user_id=user.id).first()
    if playlist is None:
        return jsonify({"error": "Playlist not found.", "code": "not_found"}), 404

    videos = (
        Video.query.filter_by(playlist_id=playlist.id)
        .order_by(Video.position.asc())
        .all()
    )
    return jsonify({
        "playlist_id": playlist.id,
        "videos": [v.to_dict(include_progress=True, include_note_meta=True) for v in videos],
    })


@playlists_bp.route("/<int:playlist_id>/refresh", methods=["POST"])
@login_required
def refresh_playlist(playlist_id: int):
    user = get_current_user()
    playlist = Playlist.query.filter_by(id=playlist_id, user_id=user.id).first()
    if playlist is None:
        return jsonify({"error": "Playlist not found.", "code": "not_found"}), 404

    try:
        fetched = _get_youtube_service().fetch_playlist_data(playlist.youtube_playlist_id)
    except YouTubeServiceError as exc:
        return jsonify({"error": exc.message, "code": exc.error_code}), exc.status_code

    p_info = fetched["playlist"]
    v_items = fetched["videos"]
    now = utcnow()

    added_count = 0
    updated_count = 0
    marked_unavailable_count = 0

    try:
        playlist.title = p_info["title"]
        playlist.description = p_info["description"]
        if p_info["thumbnail_url"]:
            playlist.thumbnail_url = p_info["thumbnail_url"]
        playlist.updated_at = now

        existing_videos = Video.query.filter_by(playlist_id=playlist.id).all()
        existing_map = {v.youtube_video_id: v for v in existing_videos}
        seen_remote_ids = set()

        for item in v_items:
            vid = item["youtube_video_id"]
            seen_remote_ids.add(vid)
            existing = existing_map.get(vid)

            if existing is not None:
                existing.position = item["position"]
                existing.is_available = item["is_available"]
                if item["is_available"]:
                    existing.title = item["title"]
                    existing.description = item["description"]
                    if item["thumbnail_url"]:
                        existing.thumbnail_url = item["thumbnail_url"]
                    if item["duration_seconds"] > 0:
                        existing.duration_seconds = item["duration_seconds"]
                updated_count += 1
            else:
                video = Video(
                    playlist_id=playlist.id,
                    youtube_video_id=vid,
                    title=item["title"],
                    description=item["description"],
                    thumbnail_url=item["thumbnail_url"],
                    duration_seconds=item["duration_seconds"],
                    position=item["position"],
                    is_available=item["is_available"],
                    created_at=now,
                )
                db.session.add(video)
                db.session.flush()
                db.session.add(VideoProgress(video_id=video.id))
                db.session.add(VideoNote(video_id=video.id, markdown_content=""))
                added_count += 1

        # Videos no longer returned by YouTube are marked unavailable, never deleted.
        next_pos = len(v_items) + 1
        for existing in sorted(existing_videos, key=lambda v: v.position):
            if existing.youtube_video_id not in seen_remote_ids:
                if existing.is_available:
                    marked_unavailable_count += 1
                existing.is_available = False
                existing.position = next_pos
                next_pos += 1

        total_videos = Video.query.filter_by(playlist_id=playlist.id).count()
        playlist.video_count = total_videos
        db.session.commit()
    except Exception:
        db.session.rollback()
        current_app.logger.exception("Failed to refresh playlist %s", playlist_id)
        return jsonify({"error": "Failed to update playlist in database.", "code": "db_error"}), 500

    return jsonify({
        "playlist": compute_playlist_metrics(playlist),
        "summary": {
            "added": added_count,
            "updated": updated_count,
            "marked_unavailable": marked_unavailable_count,
        },
    })


@playlists_bp.route("/<int:playlist_id>", methods=["DELETE"])
@login_required
def delete_playlist(playlist_id: int):
    user = get_current_user()
    playlist = Playlist.query.filter_by(id=playlist_id, user_id=user.id).first()
    if playlist is None:
        return jsonify({"error": "Playlist not found.", "code": "not_found"}), 404

    title = playlist.title
    try:
        # Clear circular reference before cascade delete for total safety across SQLite versions
        playlist.last_watched_video_id = None
        db.session.flush()
        db.session.delete(playlist)
        db.session.commit()
    except Exception:
        db.session.rollback()
        current_app.logger.exception("Failed to delete playlist %s", playlist_id)
        return jsonify({"error": "Failed to delete playlist.", "code": "db_error"}), 500

    return jsonify({"deleted": True, "id": playlist_id, "title": title})


@playlists_bp.route("/<int:playlist_id>/notes/export", methods=["GET"])
@login_required
def export_playlist_notes(playlist_id: int):
    user = get_current_user()
    playlist = Playlist.query.filter_by(id=playlist_id, user_id=user.id).first()
    if playlist is None:
        return jsonify({"error": "Playlist not found.", "code": "not_found"}), 404

    zip_buffer, zip_filename = build_playlist_notes_zip(playlist)
    return send_file(
        zip_buffer,
        mimetype="application/zip",
        as_attachment=True,
        download_name=zip_filename,
    )
