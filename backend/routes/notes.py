from flask import Blueprint, jsonify, request
from sqlalchemy import or_
from models import VideoNote, Video, Playlist
from services.auth_service import get_current_user, login_required
from services.notes_service import escape_like

notes_bp = Blueprint("notes", __name__, url_prefix="/api/notes")


def _query_notes(user_id: int, search_term: str = "", playlist_id=None, sort: str = "updated_desc", include_empty: bool = False):
    query = (
        VideoNote.query
        .join(Video, VideoNote.video_id == Video.id)
        .join(Playlist, Video.playlist_id == Playlist.id)
        .filter(Playlist.user_id == user_id)
    )

    if not include_empty:
        query = query.filter(VideoNote.markdown_content != "")

    if playlist_id is not None:
        query = query.filter(Playlist.id == playlist_id)

    if search_term:
        pattern = f"%{escape_like(search_term)}%"
        query = query.filter(
            or_(
                VideoNote.markdown_content.ilike(pattern, escape="\\"),
                Video.title.ilike(pattern, escape="\\"),
                Playlist.title.ilike(pattern, escape="\\"),
            )
        )

    if sort == "updated_asc":
        query = query.order_by(VideoNote.updated_at.asc())
    elif sort == "title_asc":
        query = query.order_by(Video.title.asc())
    elif sort == "playlist":
        query = query.order_by(Playlist.title.asc(), Video.position.asc())
    else:
        query = query.order_by(VideoNote.updated_at.desc())

    notes = query.all()
    if not include_empty:
        notes = [n for n in notes if (n.markdown_content or "").strip()]
    return [n.to_dict(include_context=True) for n in notes]


@notes_bp.route("", methods=["GET"])
@login_required
def list_notes():
    user = get_current_user()
    playlist_id_raw = request.args.get("playlist_id")
    playlist_id = None
    if playlist_id_raw:
        try:
            playlist_id = int(playlist_id_raw)
        except ValueError:
            return jsonify({"error": "playlist_id must be an integer.", "code": "validation_error"}), 400

    sort = (request.args.get("sort") or "updated_desc").strip().lower()
    include_empty = request.args.get("include_empty", "false").lower() == "true"

    notes = _query_notes(user_id=user.id, playlist_id=playlist_id, sort=sort, include_empty=include_empty)
    return jsonify({"notes": notes, "count": len(notes)})


@notes_bp.route("/search", methods=["GET"])
@login_required
def search_notes():
    user = get_current_user()
    q = (request.args.get("q") or "").strip()
    playlist_id_raw = request.args.get("playlist_id")
    playlist_id = None
    if playlist_id_raw:
        try:
            playlist_id = int(playlist_id_raw)
        except ValueError:
            return jsonify({"error": "playlist_id must be an integer.", "code": "validation_error"}), 400

    sort = (request.args.get("sort") or "updated_desc").strip().lower()
    notes = _query_notes(user_id=user.id, search_term=q, playlist_id=playlist_id, sort=sort, include_empty=False)
    return jsonify({"query": q, "notes": notes, "count": len(notes)})
