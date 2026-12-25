from . import db, utcnow


class VideoProgress(db.Model):
    __tablename__ = "video_progress"

    id = db.Column(db.Integer, primary_key=True)
    video_id = db.Column(
        db.Integer,
        db.ForeignKey("videos.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
        index=True,
    )
    playback_position_seconds = db.Column(db.Float, nullable=False, default=0.0)
    watched_duration_seconds = db.Column(db.Float, nullable=False, default=0.0)
    is_completed = db.Column(db.Boolean, nullable=False, default=False)
    manual_completion_override = db.Column(db.Boolean, nullable=True, default=None)
    completed_at = db.Column(db.DateTime(timezone=True), nullable=True)
    last_watched_at = db.Column(db.DateTime(timezone=True), nullable=True, index=True)
    updated_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    video = db.relationship("Video", back_populates="progress")

    def to_dict(self):
        return {
            "id": self.id,
            "video_id": self.video_id,
            "playback_position_seconds": round(float(self.playback_position_seconds or 0.0), 2),
            "watched_duration_seconds": round(float(self.watched_duration_seconds or 0.0), 2),
            "is_completed": bool(self.is_completed),
            "manual_completion_override": self.manual_completion_override,
            "completed_at": _iso(self.completed_at),
            "last_watched_at": _iso(self.last_watched_at),
            "updated_at": _iso(self.updated_at),
        }


def _iso(dt):
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.isoformat() + "Z"
    return dt.isoformat()
