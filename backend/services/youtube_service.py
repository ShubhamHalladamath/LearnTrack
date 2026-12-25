import re
from urllib.parse import parse_qs, urlparse
import requests

ALLOWED_YOUTUBE_HOSTS = {
    "youtube.com",
    "www.youtube.com",
    "m.youtube.com",
    "music.youtube.com",
    "youtu.be",
}

PLAYLIST_ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]{2,128}$")
ISO_DURATION_PATTERN = re.compile(
    r"^P(?:(?P<days>\d+)D)?(?:T(?:(?P<hours>\d+)H)?(?:(?P<minutes>\d+)M)?(?:(?P<seconds>\d+)S)?)?$"
)

UNAVAILABLE_TITLES = {"private video", "deleted video"}


class YouTubeServiceError(Exception):
    def __init__(self, message, status_code=400, error_code="youtube_error"):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.error_code = error_code


def extract_playlist_id(url: str) -> str:
    """Validate a YouTube playlist URL and extract its `list` playlist ID."""
    if not url or not isinstance(url, str):
        raise YouTubeServiceError(
            "Please provide a YouTube playlist URL.",
            status_code=400,
            error_code="invalid_url",
        )

    cleaned = url.strip()
    if len(cleaned) > 2048:
        raise YouTubeServiceError(
            "The provided URL is too long.",
            status_code=400,
            error_code="invalid_url",
        )

    # Support users pasting a URL without scheme (e.g. www.youtube.com/playlist?list=...)
    if not re.match(r"^https?://", cleaned, re.IGNORECASE):
        if cleaned.startswith(("youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be")):
            cleaned = "https://" + cleaned
        else:
            raise YouTubeServiceError(
                "Invalid YouTube playlist URL. Expected a URL like https://www.youtube.com/playlist?list=PL...",
                status_code=400,
                error_code="invalid_url",
            )

    try:
        parsed = urlparse(cleaned)
    except Exception:
        raise YouTubeServiceError(
            "Could not parse the provided URL.",
            status_code=400,
            error_code="invalid_url",
        )

    host = (parsed.hostname or "").lower()
    if parsed.scheme.lower() not in ("http", "https") or host not in ALLOWED_YOUTUBE_HOSTS:
        raise YouTubeServiceError(
            "URL must be a valid YouTube link containing a playlist parameter (?list=...).",
            status_code=400,
            error_code="invalid_url",
        )

    query_params = parse_qs(parsed.query)
    playlist_ids = query_params.get("list")
    if not playlist_ids or not playlist_ids[0].strip():
        raise YouTubeServiceError(
            "No playlist ID found in the URL. Make sure the URL includes ?list=...",
            status_code=400,
            error_code="missing_playlist_id",
        )

    playlist_id = playlist_ids[0].strip()
    if not PLAYLIST_ID_PATTERN.match(playlist_id):
        raise YouTubeServiceError(
            "The playlist ID in the URL is not in a valid format.",
            status_code=400,
            error_code="invalid_playlist_id",
        )

    return playlist_id


def parse_iso8601_duration(duration_str: str) -> int:
    """Convert an ISO 8601 YouTube duration string (e.g., PT1H2M30S) into seconds."""
    if not duration_str or not isinstance(duration_str, str):
        return 0
    match = ISO_DURATION_PATTERN.match(duration_str.strip())
    if not match:
        return 0
    days = int(match.group("days") or 0)
    hours = int(match.group("hours") or 0)
    minutes = int(match.group("minutes") or 0)
    seconds = int(match.group("seconds") or 0)
    return days * 86400 + hours * 3600 + minutes * 60 + seconds


def pick_best_thumbnail(thumbnails: dict) -> str:
    if not isinstance(thumbnails, dict):
        return ""
    for key in ("maxres", "standard", "high", "medium", "default"):
        entry = thumbnails.get(key)
        if isinstance(entry, dict) and entry.get("url"):
            return str(entry["url"])
    return ""


class YouTubeService:
    def __init__(self, api_key: str, base_url: str = "https://www.googleapis.com/youtube/v3", timeout: int = 15):
        self.api_key = (api_key or "").strip()
        self.base_url = base_url.rstrip("/")
        self.timeout = timeout

    def _ensure_api_key(self):
        if not self.api_key:
            raise YouTubeServiceError(
                "YouTube API key is not configured on the server. Set YOUTUBE_API_KEY in your .env file and restart the backend.",
                status_code=503,
                error_code="missing_api_key",
            )

    def _request_json(self, endpoint: str, params: dict) -> dict:
        self._ensure_api_key()
        full_params = dict(params)
        full_params["key"] = self.api_key
        url = f"{self.base_url}/{endpoint.lstrip('/')}"

        try:
            response = requests.get(url, params=full_params, timeout=self.timeout)
        except requests.Timeout:
            raise YouTubeServiceError(
                "The request to YouTube Data API timed out. Please try again.",
                status_code=504,
                error_code="youtube_timeout",
            )
        except requests.RequestException:
            raise YouTubeServiceError(
                "Unable to reach the YouTube Data API. Check your internet connection and try again.",
                status_code=502,
                error_code="youtube_network_error",
            )

        try:
            data = response.json()
        except ValueError:
            data = {}

        if response.status_code >= 400:
            self._raise_for_api_error(response.status_code, data, endpoint)

        return data

    def _raise_for_api_error(self, status_code: int, payload: dict, endpoint: str):
        err = payload.get("error") if isinstance(payload, dict) else {}
        err = err if isinstance(err, dict) else {}
        errors = err.get("errors") if isinstance(err.get("errors"), list) else []
        reasons = {str(item.get("reason", "")) for item in errors if isinstance(item, dict)}
        message = str(err.get("message") or "").strip()

        if reasons & {"quotaExceeded", "dailyLimitExceeded", "rateLimitExceeded"}:
            raise YouTubeServiceError(
                "YouTube API quota exceeded. Please wait until the quota resets and try again.",
                status_code=429,
                error_code="quota_exceeded",
            )

        if reasons & {"keyInvalid", "accessNotConfigured", "ipRefererBlocked", "keyExpired"}:
            raise YouTubeServiceError(
                "The configured YouTube API key is invalid or YouTube Data API v3 is not enabled for it.",
                status_code=403,
                error_code="invalid_api_key",
            )

        if "playlistItemsNotAccessible" in reasons or "forbidden" in reasons or status_code == 403:
            if endpoint == "playlistItems" or endpoint == "playlists":
                raise YouTubeServiceError(
                    "This playlist is private or restricted and cannot be accessed.",
                    status_code=403,
                    error_code="playlist_private",
                )
            raise YouTubeServiceError(
                message or "YouTube API refused this request.",
                status_code=403,
                error_code="youtube_forbidden",
            )

        if "playlistNotFound" in reasons or status_code == 404:
            raise YouTubeServiceError(
                "Playlist not found. Check the URL and ensure the playlist is public or unlisted.",
                status_code=404,
                error_code="playlist_not_found",
            )

        raise YouTubeServiceError(
            message or f"YouTube API error (HTTP {status_code}).",
            status_code=502 if status_code >= 500 else 400,
            error_code="youtube_api_error",
        )

    def fetch_playlist_data(self, playlist_id: str) -> dict:
        """Fetch playlist metadata, paginated items, and batched video details."""
        meta_data = self._request_json(
            "playlists",
            {
                "part": "snippet,status,contentDetails",
                "id": playlist_id,
                "maxResults": 1,
            },
        )
        items = meta_data.get("items") or []
        if not items:
            raise YouTubeServiceError(
                "Playlist not found. It may have been deleted or set to private.",
                status_code=404,
                error_code="playlist_not_found",
            )

        playlist_item = items[0]
        privacy_status = ((playlist_item.get("status") or {}).get("privacyStatus") or "").lower()
        if privacy_status == "private":
            raise YouTubeServiceError(
                "This playlist is private and cannot be imported. Change its visibility to Unlisted or Public on YouTube.",
                status_code=403,
                error_code="playlist_private",
            )

        snippet = playlist_item.get("snippet") or {}
        playlist_info = {
            "youtube_playlist_id": playlist_id,
            "title": (snippet.get("title") or "Untitled Playlist").strip(),
            "description": (snippet.get("description") or "").strip(),
            "thumbnail_url": pick_best_thumbnail(snippet.get("thumbnails") or {}),
        }

        # Paginate through playlistItems while preserving order and deduplicating
        raw_entries = []
        seen_video_ids = set()
        page_token = None
        max_pages = 100  # Safety guard: up to 5,000 videos

        for _ in range(max_pages):
            params = {
                "part": "snippet,contentDetails,status",
                "playlistId": playlist_id,
                "maxResults": 50,
            }
            if page_token:
                params["pageToken"] = page_token

            page_data = self._request_json("playlistItems", params)
            for item in page_data.get("items") or []:
                item_snippet = item.get("snippet") or {}
                item_details = item.get("contentDetails") or {}
                resource = item_snippet.get("resourceId") or {}
                video_id = (item_details.get("videoId") or resource.get("videoId") or "").strip()
                if not video_id or video_id in seen_video_ids:
                    continue
                seen_video_ids.add(video_id)

                item_title = (item_snippet.get("title") or "").strip()
                item_privacy = ((item.get("status") or {}).get("privacyStatus") or "").lower()
                item_position = item_snippet.get("position")

                raw_entries.append({
                    "youtube_video_id": video_id,
                    "title": item_title or "Untitled Video",
                    "description": (item_snippet.get("description") or "").strip(),
                    "thumbnail_url": pick_best_thumbnail(item_snippet.get("thumbnails") or {}),
                    "item_position": item_position if isinstance(item_position, int) else len(raw_entries),
                    "item_unavailable": (
                        item_privacy == "private"
                        or item_title.lower() in UNAVAILABLE_TITLES
                    ),
                })

            page_token = page_data.get("nextPageToken")
            if not page_token:
                break

        # Sort by YouTube's reported position while preserving stable order
        raw_entries.sort(key=lambda entry: entry["item_position"])

        # Batch fetch video details (durations, full descriptions, availability) in chunks of 50
        video_ids = [entry["youtube_video_id"] for entry in raw_entries]
        video_details_map = {}
        for i in range(0, len(video_ids), 50):
            batch_ids = video_ids[i : i + 50]
            details_data = self._request_json(
                "videos",
                {
                    "part": "snippet,contentDetails,status",
                    "id": ",".join(batch_ids),
                    "maxResults": 50,
                },
            )
            for v_item in details_data.get("items") or []:
                vid = (v_item.get("id") or "").strip()
                if vid:
                    video_details_map[vid] = v_item

        videos = []
        for idx, entry in enumerate(raw_entries, start=1):
            vid = entry["youtube_video_id"]
            detail = video_details_map.get(vid)

            if detail is None or entry["item_unavailable"]:
                videos.append({
                    "youtube_video_id": vid,
                    "title": entry["title"],
                    "description": entry["description"],
                    "thumbnail_url": entry["thumbnail_url"],
                    "duration_seconds": 0,
                    "position": idx,
                    "is_available": False,
                })
                continue

            v_snippet = detail.get("snippet") or {}
            v_content = detail.get("contentDetails") or {}
            v_status = detail.get("status") or {}
            v_privacy = (v_status.get("privacyStatus") or "").lower()
            is_available = v_privacy != "private" and (v_snippet.get("title") or "").strip().lower() not in UNAVAILABLE_TITLES

            videos.append({
                "youtube_video_id": vid,
                "title": (v_snippet.get("title") or entry["title"] or "Untitled Video").strip(),
                "description": (v_snippet.get("description") or entry["description"] or "").strip(),
                "thumbnail_url": pick_best_thumbnail(v_snippet.get("thumbnails") or {}) or entry["thumbnail_url"],
                "duration_seconds": parse_iso8601_duration(v_content.get("duration") or ""),
                "position": idx,
                "is_available": is_available,
            })

        # Fallback thumbnail from first available video if playlist thumbnail missing
        if not playlist_info["thumbnail_url"]:
            for v in videos:
                if v["thumbnail_url"]:
                    playlist_info["thumbnail_url"] = v["thumbnail_url"]
                    break

        return {
            "playlist": playlist_info,
            "videos": videos,
        }
