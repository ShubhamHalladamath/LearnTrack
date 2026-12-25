from . import db, utcnow


class Video(db.Model):
    __tablename__ = "videos"
    __table_args__ = (
        db.UniqueConstraint("playlist_id", "youtube_video_id", name="uq_playlist_video"),
        db.Index("ix_videos_playlist_position", "playlist_id", "position"),
    )

    id = db.Column(db.Integer, primary_key=True)
    playlist_id = db.Column(
        db.Integer,
        db.ForeignKey("playlists.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    youtube_video_id = db.Column(db.String(64), nullable=False, index=True)
    title = db.Column(db.String(500), nullable=False)
    description = db.Column(db.Text, nullable=False, default="")
    thumbnail_url = db.Column(db.String(1000), nullable=False, default="")
    duration_seconds = db.Column(db.Integer, nullable=False, default=0)
    position = db.Column(db.Integer, nullable=False, default=0)
    is_available = db.Column(db.Boolean, nullable=False, default=True)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    playlist = db.relationship(
        "Playlist",
        back_populates="videos",
        foreign_keys=[playlist_id],
    )
    progress = db.relationship(
        "VideoProgress",
        back_populates="video",
        uselist=False,
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    note = db.relationship(
        "VideoNote",
        back_populates="video",
        uselist=False,
        cascade="all, delete-orphan",
        passive_deletes=True,
    )

    def to_dict(self, include_progress=True, include_note_meta=True):
        data = {
            "id": self.id,
            "playlist_id": self.playlist_id,
            "youtube_video_id": self.youtube_video_id,
            "title": self.title,
            "description": self.description or "",
            "thumbnail_url": self.thumbnail_url or "",
            "duration_seconds": self.duration_seconds or 0,
            "position": self.position,
            "is_available": bool(self.is_available),
            "created_at": _iso(self.created_at),
        }
        if include_progress:
            data["progress"] = self.progress.to_dict() if self.progress else {
                "video_id": self.id,
                "playback_position_seconds": 0.0,
                "watched_duration_seconds": 0.0,
                "is_completed": False,
                "manual_completion_override": None,
                "completed_at": None,
                "last_watched_at": None,
                "updated_at": None,
            }
        if include_note_meta:
            has_note = bool(self.note and (self.note.markdown_content or "").strip())
            data["has_note"] = has_note
            data["note_updated_at"] = _iso(self.note.updated_at) if self.note else None
        return data


def _iso(dt):
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.isoformat() + "Z"
    return dt.isoformat()
