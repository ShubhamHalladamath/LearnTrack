import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  RefreshCw,
  Download,
  PanelRightOpen,
  Keyboard,
  Clock,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import ProgressBar from '../components/ProgressBar';
import YouTubePlayer from '../components/YouTubePlayer';
import PlaylistSidebar from '../components/PlaylistSidebar';
import NoteEditorPanel from '../components/NoteEditorPanel';
import Modal from '../components/Modal';
import { WorkspaceSkeleton } from '../components/LoadingSkeletons';
import { api } from '../services/api';
import { formatHumanDuration } from '../utils/format';
import { useToast } from '../hooks/useToast';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';

export default function WorkspacePage() {
  const { playlistId, videoId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const playerRef = useRef(null);
  const noteEditorRef = useRef(null);

  const [playlist, setPlaylist] = useState(null);
  const [videos, setVideos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [explicitSeek, setExplicitSeek] = useState(null);

  const loadWorkspace = useCallback(async (id) => {
    try {
      setError('');
      const [plRes, vidRes] = await Promise.all([api.getPlaylist(id), api.getPlaylistVideos(id)]);
      setPlaylist(plRes.playlist);
      setVideos(vidRes.videos || []);
    } catch (err) {
      setError(err.message || 'Could not load playlist workspace.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    loadWorkspace(playlistId);
  }, [playlistId, loadWorkspace]);

  // Honor optional ?t=seconds query param (e.g. clicking a timestamp link from Global Notes Library)
  useEffect(() => {
    const tParam = searchParams.get('t');
    if (tParam !== null && /^\d+$/.test(tParam)) {
      setExplicitSeek(Number(tParam));
      // Clear query param so normal switching resumes from saved position
      const next = new URLSearchParams(searchParams);
      next.delete('t');
      setSearchParams(next, { replace: true });
    } else {
      setExplicitSeek(null);
    }
  }, [videoId]);

  const activeIndex = useMemo(() => {
    if (!videos.length) return -1;
    if (videoId) {
      const idx = videos.findIndex((v) => String(v.id) === String(videoId));
      if (idx >= 0) return idx;
    }
    if (playlist?.last_watched_video_id) {
      const idx = videos.findIndex((v) => v.id === playlist.last_watched_video_id);
      if (idx >= 0) return idx;
    }
    return 0;
  }, [videos, videoId, playlist?.last_watched_video_id]);

  const activeVideo = activeIndex >= 0 ? videos[activeIndex] : null;
  const hasPrev = activeIndex > 0;
  const hasNext = activeIndex >= 0 && activeIndex < videos.length - 1;

  // Derived real-time playlist metrics so top bar updates instantly after completion/progress changes
  const liveMetrics = useMemo(() => {
    const total = videos.length;
    let completed = 0;
    let totalDuration = 0;
    let watchedDuration = 0;
    let effectiveRemainingWatched = 0;

    for (const v of videos) {
      const dur = Number(v.duration_seconds || 0);
      totalDuration += dur;
      const p = v.progress || {};
      watchedDuration += Number(p.watched_duration_seconds || 0);
      if (p.is_completed) {
        completed += 1;
        effectiveRemainingWatched += dur;
      } else if (dur > 0) {
        effectiveRemainingWatched += Math.min(Number(p.playback_position_seconds || 0), dur);
      }
    }
    const pct = total > 0 ? Math.round((completed / total) * 1000) / 10 : 0;
    const remainingDuration = Math.max(totalDuration - Math.round(effectiveRemainingWatched), 0);

    return {
      total,
      completed,
      remaining: Math.max(total - completed, 0),
      pct,
      watchedDuration: Math.round(watchedDuration),
      remainingDuration,
    };
  }, [videos]);

  const selectVideo = useCallback(
    (targetVideo) => {
      if (!targetVideo || !playlist) return;
      setExplicitSeek(null);
      noteEditorRef.current?.saveNow?.();
      playerRef.current?.flushProgress?.();
      navigate(`/playlists/${playlist.id}/videos/${targetVideo.id}`);
    },
    [navigate, playlist]
  );

  const handlePrev = useCallback(() => {
    if (hasPrev) selectVideo(videos[activeIndex - 1]);
  }, [hasPrev, videos, activeIndex, selectVideo]);

  const handleNext = useCallback(() => {
    if (hasNext) selectVideo(videos[activeIndex + 1]);
  }, [hasNext, videos, activeIndex, selectVideo]);

  const handleProgressSaved = useCallback((savedVideoId, progress) => {
    setVideos((prev) =>
      prev.map((v) => (v.id === savedVideoId ? { ...v, progress } : v))
    );
  }, []);

  const handleNoteSaved = useCallback((savedVideoId, note) => {
    const hasNote = Boolean((note?.markdown_content || '').trim());
    setVideos((prev) =>
      prev.map((v) =>
        v.id === savedVideoId ? { ...v, has_note: hasNote, note_updated_at: note.updated_at } : v
      )
    );
  }, []);

  const handleToggleComplete = useCallback(
    async (video, nextCompleted) => {
      if (!video) return;
      try {
        const res = await api.setVideoCompletion(video.id, nextCompleted);
        if (res?.progress) {
          handleProgressSaved(video.id, res.progress);
        }
        showToast(
          nextCompleted ? 'Marked video as completed.' : 'Marked video as incomplete.',
          'success',
          2400
        );
      } catch (err) {
        showToast(err.message || 'Could not update completion status.', 'error');
      }
    },
    [handleProgressSaved, showToast]
  );

  const handleRefreshPlaylist = async () => {
    if (!playlist || refreshing) return;
    setRefreshing(true);
    try {
      const res = await api.refreshPlaylist(playlist.id);
      const summary = res.summary || {};
      await loadWorkspace(playlist.id);
      showToast(
        `Playlist refreshed: ${summary.added || 0} added, ${summary.marked_unavailable || 0} marked unavailable.`,
        'success'
      );
    } catch (err) {
      showToast(err.message || 'Failed to refresh playlist.', 'error');
    } finally {
      setRefreshing(false);
    }
  };

  const handleExportZip = async () => {
    if (!playlist) return;
    try {
      noteEditorRef.current?.saveNow?.();
      await api.exportPlaylistNotes(playlist.id, `${playlist.title}-notes.zip`);
      showToast('Exported all playlist notes as ZIP.', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to export notes ZIP.', 'error');
    }
  };

  const handleTimestampClick = useCallback((seconds) => {
    playerRef.current?.seekTo?.(seconds);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const shortcutHandlers = useMemo(
    () => ({
      ' ': (e) => {
        e.preventDefault();
        playerRef.current?.togglePlay?.();
      },
      k: () => playerRef.current?.togglePlay?.(),
      j: () => playerRef.current?.seekBy?.(-5),
      ArrowLeft: () => playerRef.current?.seekBy?.(-5),
      l: () => playerRef.current?.seekBy?.(5),
      ArrowRight: () => playerRef.current?.seekBy?.(5),
      m: () => playerRef.current?.toggleMute?.(),
      n: () => handleNext(),
      ']': () => handleNext(),
      p: () => handlePrev(),
      '[': () => handlePrev(),
      c: () => {
        if (activeVideo) handleToggleComplete(activeVideo, !activeVideo.progress?.is_completed);
      },
      t: (e) => {
        e.preventDefault();
        noteEditorRef.current?.insertCurrentTimestamp?.();
      },
      '?': () => setShortcutsOpen((prev) => !prev),
    }),
    [handleNext, handlePrev, activeVideo, handleToggleComplete]
  );

  useKeyboardShortcuts(shortcutHandlers, Boolean(activeVideo) && !shortcutsOpen);

  if (loading) return <WorkspaceSkeleton />;

  if (error || !playlist) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
        <h1 className="font-heading text-4xl font-bold text-botanical-heading">Playlist unavailable</h1>
        <p className="text-sm text-botanical-body">{error || 'This playlist could not be found.'}</p>
        <Link to="/" className="lt-btn-primary">
          <ArrowLeft className="w-4 h-4" />
          Back to Dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-[1680px] mx-auto px-4 sm:px-6 py-4 sm:py-5 space-y-4">
      {/* Top Workspace Progress Header */}
      <section className="lt-card px-4 sm:px-5 py-3.5 space-y-3 bg-cream-soft">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <Link
              to="/"
              className="lt-btn-secondary py-1.5 px-2.5 text-xs shrink-0"
              title="Back to Dashboard"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Dashboard</span>
            </Link>
            <h1 className="font-heading text-2xl sm:text-3xl font-bold text-botanical-heading truncate">
              {playlist.title}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShortcutsOpen(true)}
              className="lt-btn-ghost text-xs border border-sage-border bg-cream"
              title="Keyboard shortcuts (?)"
            >
              <Keyboard className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Shortcuts</span>
            </button>
            <button
              type="button"
              onClick={handleExportZip}
              className="lt-btn-secondary py-1.5 px-3 text-xs"
              title="Export all notes as ZIP"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Export ZIP</span>
            </button>
            <button
              type="button"
              onClick={handleRefreshPlaylist}
              disabled={refreshing}
              className="lt-btn-secondary py-1.5 px-3 text-xs"
              title="Refresh playlist from YouTube without losing progress or notes"
            >
              {refreshing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">Refresh</span>
            </button>
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="lt-btn-primary py-1.5 px-3 text-xs"
                title="Show playlist sidebar"
              >
                <PanelRightOpen className="w-3.5 h-3.5" />
                Lessons
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex-1 space-y-1">
            <ProgressBar value={liveMetrics.pct} height="h-2" label="Course completion progress" />
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-botanical-body shrink-0">
            <span className="inline-flex items-center gap-1 font-medium text-botanical-heading">
              <CheckCircle2 className="w-3.5 h-3.5 text-botanical-body" />
              {liveMetrics.completed} / {liveMetrics.total} videos ({Math.round(liveMetrics.pct)}%)
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              {formatHumanDuration(liveMetrics.watchedDuration)} watched
            </span>
            <span className="text-botanical-soft">
              {formatHumanDuration(liveMetrics.remainingDuration)} remaining
            </span>
          </div>
        </div>
      </section>

      {/* Main Split Workspace: ~70% Player + Notes / ~30% Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className={`${sidebarOpen ? 'lg:col-span-8 xl:col-span-8' : 'lg:col-span-12'} space-y-5 min-w-0`}>
          {activeVideo ? (
            <>
              <YouTubePlayer
                ref={playerRef}
                video={activeVideo}
                initialSeekSeconds={explicitSeek}
                onProgressSaved={handleProgressSaved}
                onToggleComplete={handleToggleComplete}
                onPrev={handlePrev}
                onNext={handleNext}
                hasPrev={hasPrev}
                hasNext={hasNext}
              />

              <NoteEditorPanel
                ref={noteEditorRef}
                video={activeVideo}
                getCurrentVideoTime={() => playerRef.current?.getCurrentTime?.() ?? 0}
                onTimestampClick={handleTimestampClick}
                onNoteSaved={handleNoteSaved}
                initialMode="split"
              />
            </>
          ) : (
            <div className="lt-card p-10 text-center text-sm text-botanical-soft">
              This playlist currently has no videos. Try clicking Refresh to sync with YouTube.
            </div>
          )}
        </div>

        {sidebarOpen && (
          <div className="lg:col-span-4 xl:col-span-4 min-w-0">
            <PlaylistSidebar
              videos={videos}
              activeVideoId={activeVideo?.id}
              onSelectVideo={selectVideo}
              onPrev={handlePrev}
              onNext={handleNext}
              hasPrev={hasPrev}
              hasNext={hasNext}
              onCollapse={() => setSidebarOpen(false)}
            />
          </div>
        )}
      </div>

      <Modal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
        title="Keyboard Shortcuts"
        subtitle="Video shortcuts pause automatically while typing inside inputs or the notes editor."
        maxWidth="max-w-md"
      >
        <div className="space-y-2 text-sm">
          {[
            ['Space / K', 'Play or pause video'],
            ['J / ←', 'Seek backward 5 seconds'],
            ['L / →', 'Seek forward 5 seconds'],
            ['M', 'Mute or unmute'],
            ['N / ]', 'Next lesson'],
            ['P / [', 'Previous lesson'],
            ['C', 'Toggle lesson completed'],
            ['T', 'Insert current timestamp in notes'],
            ['Ctrl/Cmd + S', 'Save note immediately (in editor)'],
            ['Ctrl/Cmd + Shift + T', 'Insert timestamp (in editor)'],
          ].map(([keys, desc]) => (
            <div
              key={keys}
              className="flex items-center justify-between gap-4 py-1.5 border-b border-sage-border/60 last:border-b-0"
            >
              <span className="text-botanical-body">{desc}</span>
              <kbd className="font-mono text-xs bg-cream border border-sage-border px-2 py-0.5 rounded text-botanical-deep shrink-0">
                {keys}
              </kbd>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}
