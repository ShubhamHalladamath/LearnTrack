import io
import os
import re
import unicodedata
import zipfile
from models import db, Video, VideoNote, Playlist, utcnow

INVALID_FILENAME_CHARS = re.compile(r'[<>:"/\\|?*\x00-\x1f]')
MULTISPACE_OR_DASH = re.compile(r"[\s_\-]+")


def sanitize_filename(name: str, fallback: str = "untitled", max_length: int = 80) -> str:
    """Produce a safe cross-platform filename component without path traversal risk."""
    if not name or not isinstance(name, str):
        return fallback

    # Replace traversal sequences and path separators without dropping title prefixes like "CI/CD"
    cleaned = unicodedata.normalize("NFKC", name.strip())
    cleaned = cleaned.replace("..", " ")
    cleaned = cleaned.replace("/", " ").replace("\\", " ").replace("\0", "")
    cleaned = INVALID_FILENAME_CHARS.sub(" ", cleaned)
    cleaned = MULTISPACE_OR_DASH.sub("-", cleaned).strip(" .-_")

    if not cleaned:
        return fallback

    # Avoid Windows reserved device names just in case ZIP is opened there
    reserved = {"CON", "PRN", "AUX", "NUL", *(f"COM{i}" for i in range(1, 10)), *(f"LPT{i}" for i in range(1, 10))}
    if cleaned.upper() in reserved:
        cleaned = f"{fallback}-{cleaned}"

    return cleaned[:max_length].rstrip(" .-_") or fallback


def get_video_note_filename(video: Video, total_videos: int = 1) -> str:
    pad = max(2, len(str(max(total_videos, video.position, 1))))
    safe_title = sanitize_filename(video.title, fallback="video")
    return f"{video.position:0{pad}d}-{safe_title}.md"


def get_or_create_note(video: Video) -> VideoNote:
    note = VideoNote.query.filter_by(video_id=video.id).first()
    if note is None:
        note = VideoNote(video_id=video.id, markdown_content="")
        db.session.add(note)
        db.session.flush()
    return note


def save_note_content(video: Video, markdown_content: str, max_size_bytes: int) -> VideoNote:
    if markdown_content is None or not isinstance(markdown_content, str):
        raise ValueError("markdown_content must be a string.")

    # Normalize null bytes to keep text clean
    sanitized = markdown_content.replace("\x00", "")
    encoded_size = len(sanitized.encode("utf-8"))
    if encoded_size > max_size_bytes:
        limit_mb = round(max_size_bytes / (1024 * 1024), 2)
        raise OverflowError(f"Note content exceeds the {limit_mb} MB size limit.")

    note = get_or_create_note(video)
    now = utcnow()
    note.markdown_content = sanitized
    note.updated_at = now
    db.session.commit()
    return note


def build_playlist_notes_zip(playlist: Playlist) -> tuple[io.BytesIO, str]:
    """Create an in-memory ZIP archive containing every video note in playlist order."""
    videos = (
        Video.query.filter_by(playlist_id=playlist.id)
        .order_by(Video.position.asc())
        .all()
    )
    video_ids = [v.id for v in videos]
    notes_map = {}
    if video_ids:
        notes = VideoNote.query.filter(VideoNote.video_id.in_(video_ids)).all()
        notes_map = {n.video_id: n for n in notes}

    folder_name = sanitize_filename(playlist.title, fallback=f"playlist-{playlist.id}")
    total_videos = len(videos)
    used_names = set()

    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
        for video in videos:
            note = notes_map.get(video.id)
            content = (note.markdown_content if note else "") or ""

            base_filename = get_video_note_filename(video, total_videos=total_videos)
            arc_name = f"{folder_name}/{base_filename}"

            # Ensure unique member filenames within the archive
            counter = 2
            while arc_name.lower() in used_names:
                stem, ext = os.path.splitext(base_filename)
                arc_name = f"{folder_name}/{stem}-{counter}{ext}"
                counter += 1
            used_names.add(arc_name.lower())

            if not content:
                content = f"# {video.title}\n\n"
            zf.writestr(arc_name, content.encode("utf-8"))

    buffer.seek(0)
    return buffer, f"{folder_name}.zip"


def escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
