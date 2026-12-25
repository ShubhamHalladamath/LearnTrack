from .auth import auth_bp
from .playlists import playlists_bp
from .videos import videos_bp
from .notes import notes_bp
from .system import system_bp

__all__ = ["auth_bp", "playlists_bp", "videos_bp", "notes_bp", "system_bp"]
