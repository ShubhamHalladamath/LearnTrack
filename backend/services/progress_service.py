from models import db, Video, VideoProgress, Playlist, utcnow

COMPLETION_THRESHOLD = 0.95
MAX_WATCH_DELTA_PER_SAVE = 60.0


def get_or_create_progress(video: Video) -> VideoProgress:
    progress = VideoProgress.query.filter_by(video_id=video.id).first()
    if progress is None:
        progress = VideoProgress(
            video_id=video.id,
            playback_position_seconds=0.0,
            watched_duration_seconds=0.0,
            is_completed=False,
            manual_completion_override=None,
        )
        db.session.add(progress)
        db.session.flush()
    return progress


def update_video_progress(
    video: Video,
    playback_position_seconds: float,
    watched_delta_seconds: float = 0.0,
    duration_seconds: float = None,
    ended: bool = False,
) -> VideoProgress:
    """Update playback position and actual watched duration safely without seeking inflation."""
    progress = get_or_create_progress(video)
    now = utcnow()

    effective_duration = float(video.duration_seconds or 0)
    if effective_duration <= 0 and duration_seconds and duration_seconds > 0:
        effective_duration = float(duration_seconds)
        video.duration_seconds = int(round(effective_duration))

    try:
        position = float(playback_position_seconds)
    except (TypeError, ValueError):
        raise ValueError("playback_position_seconds must be a number.")

    if position < 0:
        position = 0.0
    if effective_duration > 0 and position > effective_duration:
        position = effective_duration

    try:
        delta = float(watched_delta_seconds or 0.0)
    except (TypeError, ValueError):
        raise ValueError("watched_delta_seconds must be a number.")

    if delta < 0:
        delta = 0.0
    if delta > MAX_WATCH_DELTA_PER_SAVE:
        delta = MAX_WATCH_DELTA_PER_SAVE

    progress.playback_position_seconds = position
    progress.watched_duration_seconds = float(progress.watched_duration_seconds or 0.0) + delta
    progress.last_watched_at = now
    progress.updated_at = now

    # Auto-complete when >= 95% of duration is reached, unless user explicitly marked incomplete.
    if progress.manual_completion_override is not False and effective_duration > 0:
        reached_ratio = position / effective_duration
        if (ended or reached_ratio >= COMPLETION_THRESHOLD) and not progress.is_completed:
            progress.is_completed = True
            progress.completed_at = now
    elif progress.manual_completion_override is not False and ended and not progress.is_completed:
        progress.is_completed = True
        progress.completed_at = now

    playlist = db.session.get(Playlist, video.playlist_id)
    if playlist is not None:
        playlist.last_watched_video_id = video.id
        playlist.last_accessed_at = now
        playlist.updated_at = now

    db.session.commit()
    return progress


def set_video_completion(video: Video, is_completed: bool) -> VideoProgress:
    """Explicitly mark a video completed or incomplete with manual override protection."""
    progress = get_or_create_progress(video)
    now = utcnow()

    completed = bool(is_completed)
    progress.is_completed = completed
    progress.manual_completion_override = completed
    progress.completed_at = now if completed else None
    progress.updated_at = now

    playlist = db.session.get(Playlist, video.playlist_id)
    if playlist is not None:
        playlist.last_accessed_at = now
        playlist.updated_at = now

    db.session.commit()
    return progress


def compute_playlist_metrics(playlist: Playlist, videos=None) -> dict:
    if videos is None:
        videos = (
            Video.query.filter_by(playlist_id=playlist.id)
            .order_by(Video.position.asc())
            .all()
        )
    video_ids = [v.id for v in videos]
    progress_map = {}
    if video_ids:
        rows = VideoProgress.query.filter(VideoProgress.video_id.in_(video_ids)).all()
        progress_map = {r.video_id: r for r in rows}

    total_videos = len(videos)
    available_videos = sum(1 for v in videos if v.is_available)
    unavailable_videos = total_videos - available_videos
    completed_videos = 0
    total_duration_seconds = 0
    watched_duration_seconds = 0.0
    effective_watched_for_remaining = 0.0

    for v in videos:
        dur = int(v.duration_seconds or 0)
        total_duration_seconds += dur
        p = progress_map.get(v.id)
        if p:
            watched_duration_seconds += float(p.watched_duration_seconds or 0.0)
            if p.is_completed:
                completed_videos += 1
                effective_watched_for_remaining += dur
            elif dur > 0:
                effective_watched_for_remaining += min(float(p.playback_position_seconds or 0.0), float(dur))

    remaining_videos = max(total_videos - completed_videos, 0)
    completion_percentage = round((completed_videos / total_videos) * 100.0, 1) if total_videos > 0 else 0.0
    remaining_duration_seconds = max(total_duration_seconds - int(round(effective_watched_for_remaining)), 0)

    last_video = None
    if playlist.last_watched_video_id:
        for v in videos:
            if v.id == playlist.last_watched_video_id:
                last_video = {
                    "id": v.id,
                    "title": v.title,
                    "position": v.position,
                    "thumbnail_url": v.thumbnail_url or "",
                    "duration_seconds": v.duration_seconds or 0,
                    "youtube_video_id": v.youtube_video_id,
                    "playback_position_seconds": round(float(progress_map[v.id].playback_position_seconds), 2)
                    if v.id in progress_map else 0.0,
                    "is_completed": bool(progress_map[v.id].is_completed) if v.id in progress_map else False,
                }
                break
    elif videos:
        first = videos[0]
        last_video = {
            "id": first.id,
            "title": first.title,
            "position": first.position,
            "thumbnail_url": first.thumbnail_url or "",
            "duration_seconds": first.duration_seconds or 0,
            "youtube_video_id": first.youtube_video_id,
            "playback_position_seconds": round(float(progress_map[first.id].playback_position_seconds), 2)
            if first.id in progress_map else 0.0,
            "is_completed": bool(progress_map[first.id].is_completed) if first.id in progress_map else False,
        }

    return {
        **playlist.to_summary_dict(),
        "video_count": total_videos,
        "total_videos": total_videos,
        "available_videos": available_videos,
        "unavailable_videos": unavailable_videos,
        "completed_videos": completed_videos,
        "remaining_videos": remaining_videos,
        "completion_percentage": completion_percentage,
        "total_duration_seconds": total_duration_seconds,
        "watched_duration_seconds": int(round(watched_duration_seconds)),
        "remaining_duration_seconds": remaining_duration_seconds,
        "last_watched_video": last_video,
    }
