import io
import zipfile
from unittest.mock import MagicMock, patch
import pytest
import requests

from models import db, Playlist, Video, VideoProgress, VideoNote
from services.youtube_service import (
    extract_playlist_id,
    parse_iso8601_duration,
    YouTubeService,
    YouTubeServiceError,
)
from services.notes_service import sanitize_filename


def _make_response(status_code=200, json_data=None):
    resp = MagicMock()
    resp.status_code = status_code
    resp.json.return_value = json_data if json_data is not None else {}
    return resp


def _mock_youtube_playlist(playlist_id="PL1234567890", count=55, title="Spring Boot Course", include_removed_note=False):
    """Build a mock requests.get side_effect for a playlist with `count` videos across pages."""
    def fake_get(url, params=None, timeout=15):
        params = params or {}
        if url.endswith("/playlists"):
            return _make_response(200, {
                "items": [{
                    "id": playlist_id,
                    "snippet": {
                        "title": title,
                        "description": "Comprehensive backend course",
                        "thumbnails": {"high": {"url": "https://img.example/pl.jpg"}},
                    },
                    "status": {"privacyStatus": "public"},
                }]
            })

        if url.endswith("/playlistItems"):
            page_token = params.get("pageToken")
            if not page_token:
                start, end = 0, min(50, count)
                next_token = "PAGE2" if count > 50 else None
            else:
                start, end = 50, count
                next_token = None
            items = []
            for idx in range(start, end):
                vid = f"vid{idx + 1:03d}"
                items.append({
                    "snippet": {
                        "title": f"Lecture {idx + 1}: Topic {idx + 1}",
                        "description": f"Desc {idx + 1}",
                        "position": idx,
                        "resourceId": {"videoId": vid},
                        "thumbnails": {"medium": {"url": f"https://img.example/{vid}.jpg"}},
                    },
                    "contentDetails": {"videoId": vid},
                    "status": {"privacyStatus": "public"},
                })
            # Insert a duplicate on page 1 to verify deduplication
            if not page_token and count >= 2:
                items.append(items[0])
            payload = {"items": items}
            if next_token:
                payload["nextPageToken"] = next_token
            return _make_response(200, payload)

        if url.endswith("/videos"):
            ids = [x for x in (params.get("id") or "").split(",") if x]
            assert len(ids) <= 50, "YouTube video details must be batched <= 50"
            items = []
            for vid in ids:
                num = int(vid.replace("vid", ""))
                items.append({
                    "id": vid,
                    "snippet": {
                        "title": f"Lecture {num}: Topic {num}",
                        "description": f"Full description {num}",
                        "thumbnails": {"high": {"url": f"https://img.example/{vid}_hd.jpg"}},
                    },
                    "contentDetails": {"duration": "PT10M0S"},
                    "status": {"privacyStatus": "public"},
                })
            return _make_response(200, {"items": items})

        raise AssertionError(f"Unexpected URL: {url}")

    return fake_get


class TestYouTubeHelpers:
    def test_extract_playlist_id_valid_urls(self):
        assert extract_playlist_id("https://www.youtube.com/playlist?list=PL1234567890abcdef") == "PL1234567890abcdef"
        assert extract_playlist_id("https://youtube.com/watch?v=abc123&list=PL_test-12345") == "PL_test-12345"
        assert extract_playlist_id("https://youtu.be/abc123?list=PLyoutuBe9999") == "PLyoutuBe9999"
        assert extract_playlist_id("www.youtube.com/playlist?list=PLnoScheme123") == "PLnoScheme123"

    @pytest.mark.parametrize("bad_url", [
        "",
        "not a url",
        "https://example.com/playlist?list=PL1234567890",
        "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        "https://www.youtube.com/playlist?list=bad!chars$",
    ])
    def test_extract_playlist_id_invalid_urls(self, bad_url):
        with pytest.raises(YouTubeServiceError):
            extract_playlist_id(bad_url)

    def test_parse_iso8601_duration(self):
        assert parse_iso8601_duration("PT45S") == 45
        assert parse_iso8601_duration("PT15M") == 900
        assert parse_iso8601_duration("PT1H2M3S") == 3723
        assert parse_iso8601_duration("P1DT2H") == 93600
        assert parse_iso8601_duration("") == 0

    def test_youtube_errors(self):
        svc = YouTubeService(api_key="")
        with pytest.raises(YouTubeServiceError) as exc:
            svc.fetch_playlist_data("PL123456")
        assert exc.value.error_code == "missing_api_key"

        svc = YouTubeService(api_key="bad")
        with patch("services.youtube_service.requests.get") as mget:
            mget.return_value = _make_response(403, {
                "error": {"errors": [{"reason": "quotaExceeded"}], "message": "Quota exceeded"}
            })
            with pytest.raises(YouTubeServiceError) as exc:
                svc.fetch_playlist_data("PL123456")
            assert exc.value.status_code == 429

            mget.side_effect = requests.Timeout()
            with pytest.raises(YouTubeServiceError) as exc:
                svc.fetch_playlist_data("PL123456")
            assert exc.value.status_code == 504


class TestFilenameSanitization:
    def test_prevents_path_traversal_and_special_chars(self):
        assert "/" not in sanitize_filename("../../etc/passwd")
        assert "\\" not in sanitize_filename("..\\secret\\file")
        assert ".." not in sanitize_filename("..hidden..name..")
        assert sanitize_filename("   ???   ", fallback="note") == "note"
        assert sanitize_filename("Intro: Spring/Boot *2026*") == "Intro-Spring-Boot-2026"


class TestPlaylistsAndLifecycle:
    def test_health_endpoint(self, client):
        resp = client.get("/api/health")
        assert resp.status_code == 200
        assert resp.get_json()["status"] == "ok"

    def test_import_55_videos_pagination_order_and_duplicate_guard(self, client):
        with patch("services.youtube_service.requests.get", side_effect=_mock_youtube_playlist(count=55)):
            resp = client.post("/api/playlists/import", json={
                "url": "https://www.youtube.com/playlist?list=PL1234567890"
            })
        assert resp.status_code == 201
        data = resp.get_json()["playlist"]
        assert data["total_videos"] == 55
        assert data["completed_videos"] == 0
        assert data["remaining_videos"] == 55
        assert data["total_duration_seconds"] == 55 * 600

        # Check ordering preserved
        videos_resp = client.get(f"/api/playlists/{data['id']}/videos")
        assert videos_resp.status_code == 200
        videos = videos_resp.get_json()["videos"]
        assert len(videos) == 55
        assert [v["position"] for v in videos] == list(range(1, 56))
        assert videos[0]["youtube_video_id"] == "vid001"
        assert videos[54]["youtube_video_id"] == "vid055"

        # Duplicate import returns 409
        dup_resp = client.post("/api/playlists/import", json={
            "url": "https://www.youtube.com/playlist?list=PL1234567890"
        })
        assert dup_resp.status_code == 409

    def test_refresh_preserves_progress_and_notes_and_marks_removed_unavailable(self, client):
        with patch("services.youtube_service.requests.get", side_effect=_mock_youtube_playlist(count=3)):
            pl_id = client.post("/api/playlists/import", json={
                "url": "https://www.youtube.com/playlist?list=PL1234567890"
            }).get_json()["playlist"]["id"]

        videos = client.get(f"/api/playlists/{pl_id}/videos").get_json()["videos"]
        v3_id = videos[2]["id"]
        # Save progress & note on video 3
        client.put(f"/api/videos/{v3_id}/progress", json={
            "playback_position_seconds": 120,
            "watched_delta_seconds": 30,
        })
        client.put(f"/api/videos/{v3_id}/notes", json={"markdown_content": "# Keep this note"})

        # Refresh returns only 2 videos + 1 new video (vid004), so vid003 is gone
        def refreshed_get(url, params=None, timeout=15):
            if url.endswith("/playlists"):
                return _make_response(200, {
                    "items": [{
                        "id": "PL1234567890",
                        "snippet": {"title": "Updated Course", "description": "Updated"},
                        "status": {"privacyStatus": "public"},
                    }]
                })
            if url.endswith("/playlistItems"):
                return _make_response(200, {
                    "items": [
                        {
                            "snippet": {"title": "Lecture 2", "position": 0, "resourceId": {"videoId": "vid002"}},
                            "contentDetails": {"videoId": "vid002"},
                            "status": {"privacyStatus": "public"},
                        },
                        {
                            "snippet": {"title": "Lecture 1", "position": 1, "resourceId": {"videoId": "vid001"}},
                            "contentDetails": {"videoId": "vid001"},
                            "status": {"privacyStatus": "public"},
                        },
                        {
                            "snippet": {"title": "Lecture 4 New", "position": 2, "resourceId": {"videoId": "vid004"}},
                            "contentDetails": {"videoId": "vid004"},
                            "status": {"privacyStatus": "public"},
                        },
                    ]
                })
            if url.endswith("/videos"):
                ids = (params.get("id") or "").split(",")
                return _make_response(200, {
                    "items": [
                        {
                            "id": vid,
                            "snippet": {"title": f"Title {vid}"},
                            "contentDetails": {"duration": "PT5M0S"},
                            "status": {"privacyStatus": "public"},
                        }
                        for vid in ids
                    ]
                })
            raise AssertionError(url)

        with patch("services.youtube_service.requests.get", side_effect=refreshed_get):
            ref_resp = client.post(f"/api/playlists/{pl_id}/refresh")
        assert ref_resp.status_code == 200
        summary = ref_resp.get_json()["summary"]
        assert summary["added"] == 1
        assert summary["marked_unavailable"] == 1

        # Verify vid003 still exists, marked unavailable, with progress & note intact!
        updated_videos = client.get(f"/api/playlists/{pl_id}/videos").get_json()["videos"]
        assert len(updated_videos) == 4
        v3 = next(v for v in updated_videos if v["youtube_video_id"] == "vid003")
        assert v3["is_available"] is False
        assert v3["progress"]["playback_position_seconds"] == 120.0
        note = client.get(f"/api/videos/{v3['id']}/notes").get_json()["note"]
        assert note["markdown_content"] == "# Keep this note"

    def test_delete_playlist_cascades_all_children(self, client, app):
        with patch("services.youtube_service.requests.get", side_effect=_mock_youtube_playlist(count=2)):
            pl_id = client.post("/api/playlists/import", json={
                "url": "https://www.youtube.com/playlist?list=PL1234567890"
            }).get_json()["playlist"]["id"]

        del_resp = client.delete(f"/api/playlists/{pl_id}")
        assert del_resp.status_code == 200
        assert del_resp.get_json()["deleted"] is True

        with app.app_context():
            assert Playlist.query.count() == 0
            assert Video.query.count() == 0
            assert VideoProgress.query.count() == 0
            assert VideoNote.query.count() == 0


class TestProgressTracking:
    def test_progress_tracking_watch_time_and_manual_incomplete_override(self, client):
        with patch("services.youtube_service.requests.get", side_effect=_mock_youtube_playlist(count=2)):
            pl_id = client.post("/api/playlists/import", json={
                "url": "https://www.youtube.com/playlist?list=PL1234567890"
            }).get_json()["playlist"]["id"]

        videos = client.get(f"/api/playlists/{pl_id}/videos").get_json()["videos"]
        v1_id = videos[0]["id"]  # duration 600s

        # Seek ahead to 500s with only 5s actually watched
        resp = client.put(f"/api/videos/{v1_id}/progress", json={
            "playback_position_seconds": 500,
            "watched_delta_seconds": 5,
        })
        assert resp.status_code == 200
        p = resp.get_json()["progress"]
        assert p["playback_position_seconds"] == 500.0
        assert p["watched_duration_seconds"] == 5.0
        assert p["is_completed"] is False

        # Reach >= 95% (570/600) -> auto-completed
        resp = client.put(f"/api/videos/{v1_id}/progress", json={
            "playback_position_seconds": 575,
            "watched_delta_seconds": 5,
        })
        p = resp.get_json()["progress"]
        assert p["is_completed"] is True
        assert p["watched_duration_seconds"] == 10.0

        # Manual Mark as Incomplete
        resp = client.patch(f"/api/videos/{v1_id}/complete", json={"is_completed": False})
        assert resp.status_code == 200
        assert resp.get_json()["progress"]["is_completed"] is False
        assert resp.get_json()["progress"]["manual_completion_override"] is False

        # Next save at 590s must NOT override manual incomplete choice!
        resp = client.put(f"/api/videos/{v1_id}/progress", json={
            "playback_position_seconds": 590,
            "watched_delta_seconds": 5,
        })
        p = resp.get_json()["progress"]
        assert p["is_completed"] is False
        assert p["watched_duration_seconds"] == 15.0

        # Dashboard stats reflect actual watch time & completion
        stats = client.get("/api/dashboard/stats").get_json()
        assert stats["stats"]["total_playlists"] == 1
        assert stats["stats"]["total_videos"] == 2
        assert stats["stats"]["completed_videos"] == 0
        assert stats["stats"]["total_watched_seconds"] == 15
        assert stats["continue_learning"]["id"] == pl_id
        assert len(stats["recently_watched"]) == 1


class TestNotesAndExports:
    def test_notes_crud_import_export_zip_and_search(self, client):
        with patch("services.youtube_service.requests.get", side_effect=_mock_youtube_playlist(count=2, title="Spring Boot Course")):
            pl_id = client.post("/api/playlists/import", json={
                "url": "https://www.youtube.com/playlist?list=PL1234567890"
            }).get_json()["playlist"]["id"]

        videos = client.get(f"/api/playlists/{pl_id}/videos").get_json()["videos"]
        v1_id, v2_id = videos[0]["id"], videos[1]["id"]

        # Save markdown note
        md = "# Security\n\n- [05:20](timestamp:320) Filter chain\n100% covered"
        put_resp = client.put(f"/api/videos/{v1_id}/notes", json={"markdown_content": md})
        assert put_resp.status_code == 200
        assert put_resp.get_json()["note"]["markdown_content"] == md

        # Search finds literal % without wildcard bug
        search_resp = client.get("/api/notes/search?q=100%")
        assert search_resp.status_code == 200
        assert search_resp.get_json()["count"] == 1
        assert search_resp.get_json()["notes"][0]["video_id"] == v1_id

        # Search with non-matching % query returns 0
        assert client.get("/api/notes/search?q=999%").get_json()["count"] == 0

        # Import .md file into video 2
        import_resp = client.post(
            f"/api/videos/{v2_id}/notes/import",
            data={"file": (io.BytesIO(b"# Imported Note\nContent here"), "my-note.md")},
            content_type="multipart/form-data",
        )
        assert import_resp.status_code == 200
        assert "Imported Note" in import_resp.get_json()["note"]["markdown_content"]

        # Reject disallowed file extension
        bad_ext = client.post(
            f"/api/videos/{v2_id}/notes/import",
            data={"file": (io.BytesIO(b"bad"), "script.exe")},
            content_type="multipart/form-data",
        )
        assert bad_ext.status_code == 400

        # Export single note
        single_export = client.get(f"/api/videos/{v1_id}/notes/export")
        assert single_export.status_code == 200
        assert "attachment" in single_export.headers["Content-Disposition"]
        assert b"Filter chain" in single_export.data

        # Export playlist ZIP
        zip_resp = client.get(f"/api/playlists/{pl_id}/notes/export")
        assert zip_resp.status_code == 200
        with zipfile.ZipFile(io.BytesIO(zip_resp.data), "r") as zf:
            names = sorted(zf.namelist())
            assert len(names) == 2
            assert names[0].startswith("Spring-Boot-Course/01-")
            assert names[1].startswith("Spring-Boot-Course/02-")
            assert "Filter chain" in zf.read(names[0]).decode("utf-8")
            assert "Imported Note" in zf.read(names[1]).decode("utf-8")

        # Global notes library
        all_notes = client.get("/api/notes").get_json()
        assert all_notes["count"] == 2

    def test_database_backup_and_restore(self, client):
        with patch("services.youtube_service.requests.get", side_effect=_mock_youtube_playlist(count=1)):
            pl_id = client.post("/api/playlists/import", json={
                "url": "https://www.youtube.com/playlist?list=PL1234567890"
            }).get_json()["playlist"]["id"]

        # Backup
        backup_resp = client.get("/api/system/backup")
        assert backup_resp.status_code == 200
        backup_bytes = backup_resp.data
        assert backup_bytes.startswith(b"SQLite format 3\x00")

        # Delete playlist
        assert client.delete(f"/api/playlists/{pl_id}").status_code == 200
        assert client.get("/api/playlists").get_json()["playlists"] == []

        # Restore backup
        restore_resp = client.post(
            "/api/system/restore",
            data={"file": (io.BytesIO(backup_bytes), "backup.db")},
            content_type="multipart/form-data",
        )
        assert restore_resp.status_code == 200
        assert restore_resp.get_json()["restored"] is True

        # Playlist is back!
        restored = client.get("/api/playlists").get_json()["playlists"]
        assert len(restored) == 1
        assert restored[0]["total_videos"] == 1


class TestAuthAndIsolation:
    def test_protected_routes_require_login(self, anon_client):
        assert anon_client.get("/api/health").status_code == 200
        assert anon_client.get("/api/auth/me").get_json()["authenticated"] is False
        assert anon_client.get("/api/playlists").status_code == 401
        assert anon_client.get("/api/dashboard/stats").status_code == 401
        assert anon_client.get("/api/notes").status_code == 401
        assert anon_client.get("/api/system/backup").status_code == 401

    def test_register_login_logout_and_change_password(self, anon_client):
        me_before = anon_client.get("/api/auth/me").get_json()
        assert me_before["has_users"] is False

        # Register
        reg = anon_client.post("/api/auth/register", json={"username": "shubham", "password": "password123"})
        assert reg.status_code == 201
        assert reg.get_json()["user"]["username"] == "shubham"

        # Duplicate username (case-insensitive) rejected
        dup = anon_client.post("/api/auth/register", json={"username": "Shubham", "password": "password123"})
        assert dup.status_code == 409

        # Authenticated
        me_after = anon_client.get("/api/auth/me").get_json()
        assert me_after["authenticated"] is True
        assert me_after["has_users"] is True

        # Change password
        bad_cp = anon_client.post("/api/auth/change-password", json={
            "current_password": "wrong",
            "new_password": "newpassword456",
        })
        assert bad_cp.status_code == 401
        good_cp = anon_client.post("/api/auth/change-password", json={
            "current_password": "password123",
            "new_password": "newpassword456",
        })
        assert good_cp.status_code == 200

        # Logout
        assert anon_client.post("/api/auth/logout").status_code == 200
        assert anon_client.get("/api/playlists").status_code == 401

        # Old password fails, new password succeeds
        assert anon_client.post("/api/auth/login", json={"username": "shubham", "password": "password123"}).status_code == 401
        ok = anon_client.post("/api/auth/login", json={"username": "shubham", "password": "newpassword456"})
        assert ok.status_code == 200
        assert anon_client.get("/api/playlists").status_code == 200

    def test_user_data_isolation_and_legacy_migration(self, app):
        # Seed a legacy playlist with user_id=None
        with app.app_context():
            legacy = Playlist(
                user_id=None,
                youtube_playlist_id="PLlegacy0001",
                title="Legacy Course",
                video_count=0,
            )
            db.session.add(legacy)
            db.session.commit()
            legacy_id = legacy.id

        # First registered user claims legacy playlist
        c1 = app.test_client()
        assert c1.post("/api/auth/register", json={"username": "alice", "password": "password123"}).status_code == 201
        assert len(c1.get("/api/playlists").get_json()["playlists"]) == 1

        # Second user cannot access Alice's playlist
        c2 = app.test_client()
        assert c2.post("/api/auth/register", json={"username": "bob", "password": "password123"}).status_code == 201
        assert c2.get("/api/playlists").get_json()["playlists"] == []
        assert c2.get(f"/api/playlists/{legacy_id}").status_code == 404
        assert c2.delete(f"/api/playlists/{legacy_id}").status_code == 404
