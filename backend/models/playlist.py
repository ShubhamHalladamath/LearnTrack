from . import db, utcnow


class Playlist(db.Model):
    __tablename__ = "playlists"
    __table_args__ = (
        db.UniqueConstraint("user_id", "youtube_playlist_id", name="uq_user_youtube_playlist"),
    )

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    youtube_playlist_id = db.Column(db.String(128), nullable=False, index=True)
    title = db.Column(db.String(500), nullable=False)
    description = db.Column(db.Text, nullable=False, default="")
    thumbnail_url = db.Column(db.String(1000), nullable=False, default="")
    video_count = db.Column(db.Integer, nullable=False, default=0)
    last_watched_video_id = db.Column(
        db.Integer,
        db.ForeignKey("videos.id", ondelete="SET NULL"),
        nullable=True,
    )
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)
    last_accessed_at = db.Column(db.DateTime(timezone=True), nullable=True, index=True)

    owner = db.relationship("User", back_populates="playlists")

    videos = db.relationship(
        "Video",
        back_populates="playlist",
        foreign_keys="Video.playlist_id",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="Video.position.asc()",
    )

    last_watched_video = db.relationship(
        "Video",
        foreign_keys=[last_watched_video_id],
        post_update=True,
    )

    def to_summary_dict(self):
        return {
            "id": self.id,
            "user_id": self.user_id,
            "youtube_playlist_id": self.youtube_playlist_id,
            "title": self.title,
            "description": self.description or "",
            "thumbnail_url": self.thumbnail_url or "",
            "video_count": self.video_count,
            "last_watched_video_id": self.last_watched_video_id,
            "created_at": _iso(self.created_at),
            "updated_at": _iso(self.updated_at),
            "last_accessed_at": _iso(self.last_accessed_at),
        }


def _iso(dt):
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.isoformat() + "Z"
    return dt.isoformat()
