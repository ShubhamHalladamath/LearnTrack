from . import db, utcnow


class VideoNote(db.Model):
    __tablename__ = "video_notes"

    id = db.Column(db.Integer, primary_key=True)
    video_id = db.Column(
        db.Integer,
        db.ForeignKey("videos.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
        index=True,
    )
    markdown_content = db.Column(db.Text, nullable=False, default="")
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow, index=True)

    video = db.relationship("Video", back_populates="note")

    def to_dict(self, include_context=False):
        data = {
            "id": self.id,
            "video_id": self.video_id,
            "markdown_content": self.markdown_content or "",
            "created_at": _iso(self.created_at),
            "updated_at": _iso(self.updated_at),
        }
        if include_context and self.video:
            content = self.markdown_content or ""
            snippet = " ".join(content.strip().split())[:240]
            data.update({
                "video_title": self.video.title,
                "video_position": self.video.position,
                "youtube_video_id": self.video.youtube_video_id,
                "video_thumbnail_url": self.video.thumbnail_url or "",
                "video_duration_seconds": self.video.duration_seconds or 0,
                "playlist_id": self.video.playlist_id,
                "playlist_title": self.video.playlist.title if self.video.playlist else "",
                "snippet": snippet,
                "word_count": len(content.split()) if content.strip() else 0,
            })
        return data


def _iso(dt):
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.isoformat() + "Z"
    return dt.isoformat()
