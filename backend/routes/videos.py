import io
from flask import Blueprint, current_app, jsonify, request, send_file
from models import db, Video, VideoProgress, VideoNote, Playlist
from services.auth_service import get_current_user, login_required
from services.progress_service import get_or_create_progress, update_video_progress, set_video_completion
from services.notes_service import get_or_create_note, save_note_content, get_video_note_filename

videos_bp = Blueprint("videos", __name__, url_prefix="/api/videos")


def _get_video_or_404(video_id: int):
    user = get_current_user()
    video = (
        Video.query
        .join(Playlist, Video.playlist_id == Playlist.id)
        .filter(Video.id == video_id, Playlist.user_id == user.id)
        .first()
    )
    if video is None:
        return None, (jsonify({"error": "Video not found.", "code": "not_found"}), 404)
    return video, None


@videos_bp.route("/<int:video_id>/progress", methods=["GET"])
@login_required
def get_progress(video_id: int):
    video, err = _get_video_or_404(video_id)
    if err:
        return err

    progress = VideoProgress.query.filter_by(video_id=video.id).first()
    if progress is None:
        return jsonify({
            "progress": {
                "video_id": video.id,
                "playback_position_seconds": 0.0,
                "watched_duration_seconds": 0.0,
                "is_completed": False,
                "manual_completion_override": None,
                "completed_at": None,
                "last_watched_at": None,
                "updated_at": None,
            }
        })
    return jsonify({"progress": progress.to_dict()})


@videos_bp.route("/<int:video_id>/progress", methods=["PUT"])
@login_required
def put_progress(video_id: int):
    video, err = _get_video_or_404(video_id)
    if err:
        return err

    payload = request.get_json(silent=True) or {}
    if "playback_position_seconds" not in payload:
        return jsonify({
            "error": "playback_position_seconds is required.",
            "code": "validation_error",
        }), 400

    try:
        progress = update_video_progress(
            video=video,
            playback_position_seconds=payload.get("playback_position_seconds"),
            watched_delta_seconds=payload.get("watched_delta_seconds", 0.0),
            duration_seconds=payload.get("duration_seconds"),
            ended=bool(payload.get("ended", False)),
        )
    except ValueError as exc:
        return jsonify({"error": str(exc), "code": "validation_error"}), 400
    except Exception:
        db.session.rollback()
        current_app.logger.exception("Failed to save progress for video %s", video_id)
        return jsonify({"error": "Failed to save video progress.", "code": "db_error"}), 500

    return jsonify({"progress": progress.to_dict()})


@videos_bp.route("/<int:video_id>/complete", methods=["PATCH"])
@login_required
def patch_complete(video_id: int):
    video, err = _get_video_or_404(video_id)
    if err:
        return err

    payload = request.get_json(silent=True) or {}
    if "is_completed" not in payload or not isinstance(payload["is_completed"], bool):
        return jsonify({
            "error": "is_completed (boolean) is required.",
            "code": "validation_error",
        }), 400

    try:
        progress = set_video_completion(video, payload["is_completed"])
    except Exception:
        db.session.rollback()
        current_app.logger.exception("Failed to update completion for video %s", video_id)
        return jsonify({"error": "Failed to update completion status.", "code": "db_error"}), 500

    return jsonify({"progress": progress.to_dict()})


@videos_bp.route("/<int:video_id>/notes", methods=["GET"])
@login_required
def get_note(video_id: int):
    video, err = _get_video_or_404(video_id)
    if err:
        return err

    note = VideoNote.query.filter_by(video_id=video.id).first()
    if note is None:
        return jsonify({
            "note": {
                "video_id": video.id,
                "markdown_content": "",
                "created_at": None,
                "updated_at": None,
            }
        })
    return jsonify({"note": note.to_dict(include_context=False)})


@videos_bp.route("/<int:video_id>/notes", methods=["PUT"])
@login_required
def put_note(video_id: int):
    video, err = _get_video_or_404(video_id)
    if err:
        return err

    payload = request.get_json(silent=True)
    if not isinstance(payload, dict) or "markdown_content" not in payload:
        return jsonify({
            "error": "markdown_content is required.",
            "code": "validation_error",
        }), 400

    max_size = current_app.config.get("MAX_NOTE_SIZE_BYTES", 2 * 1024 * 1024)
    try:
        note = save_note_content(video, payload["markdown_content"], max_size_bytes=max_size)
    except ValueError as exc:
        return jsonify({"error": str(exc), "code": "validation_error"}), 400
    except OverflowError as exc:
        return jsonify({"error": str(exc), "code": "payload_too_large"}), 413
    except Exception:
        db.session.rollback()
        current_app.logger.exception("Failed to save note for video %s", video_id)
        return jsonify({"error": "Failed to save note.", "code": "db_error"}), 500

    return jsonify({"note": note.to_dict(include_context=False)})


@videos_bp.route("/<int:video_id>/notes/import", methods=["POST"])
@login_required
def import_note(video_id: int):
    video, err = _get_video_or_404(video_id)
    if err:
        return err

    max_size = current_app.config.get("MAX_NOTE_SIZE_BYTES", 2 * 1024 * 1024)
    allowed_extensions = (".md", ".markdown", ".txt")

    if "file" in request.files:
        uploaded = request.files["file"]
        filename = (uploaded.filename or "").strip()
        if not filename:
            return jsonify({"error": "No file selected.", "code": "validation_error"}), 400
        if not filename.lower().endswith(allowed_extensions):
            return jsonify({
                "error": "Only .md, .markdown, or .txt files are allowed.",
                "code": "invalid_file_type",
            }), 400

        raw_bytes = uploaded.read(max_size + 1)
        if len(raw_bytes) > max_size:
            limit_mb = round(max_size / (1024 * 1024), 2)
            return jsonify({
                "error": f"Imported file exceeds the {limit_mb} MB size limit.",
                "code": "payload_too_large",
            }), 413

        try:
            content = raw_bytes.decode("utf-8-sig")
        except UnicodeDecodeError:
            return jsonify({
                "error": "The file must be valid UTF-8 text.",
                "code": "invalid_encoding",
            }), 400
    else:
        payload = request.get_json(silent=True) or {}
        if "markdown_content" not in payload:
            return jsonify({
                "error": "Provide a Markdown file or markdown_content field.",
                "code": "validation_error",
            }), 400
        content = payload["markdown_content"]

    try:
        note = save_note_content(video, content, max_size_bytes=max_size)
    except ValueError as exc:
        return jsonify({"error": str(exc), "code": "validation_error"}), 400
    except OverflowError as exc:
        return jsonify({"error": str(exc), "code": "payload_too_large"}), 413
    except Exception:
        db.session.rollback()
        current_app.logger.exception("Failed to import note for video %s", video_id)
        return jsonify({"error": "Failed to import note.", "code": "db_error"}), 500

    return jsonify({"note": note.to_dict(include_context=False)})


@videos_bp.route("/<int:video_id>/notes/export", methods=["GET"])
@login_required
def export_note(video_id: int):
    video, err = _get_video_or_404(video_id)
    if err:
        return err

    note = VideoNote.query.filter_by(video_id=video.id).first()
    content = (note.markdown_content if note else "") or ""
    if not content:
        content = f"# {video.title}\n\n"

    total_videos = Video.query.filter_by(playlist_id=video.playlist_id).count()
    filename = get_video_note_filename(video, total_videos=total_videos)
    buffer = io.BytesIO(content.encode("utf-8"))
    buffer.seek(0)

    return send_file(
        buffer,
        mimetype="text/markdown; charset=utf-8",
        as_attachment=True,
        download_name=filename,
    )
