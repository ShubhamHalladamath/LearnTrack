import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookMarked,
  CheckCircle2,
  Clock,
  Layers,
  Play,
  Plus,
  Search,
  Download,
  TrendingUp,
  History,
  Library,
} from 'lucide-react';
import PlaylistCard from '../components/PlaylistCard';
import ProgressBar from '../components/ProgressBar';
import ConfirmDialog from '../components/ConfirmDialog';
import ImportPlaylistModal from '../components/ImportPlaylistModal';
import { DashboardSkeleton } from '../components/LoadingSkeletons';
import { api } from '../services/api';
import { formatHumanDuration, formatRelativeDate, formatDuration } from '../utils/format';
import { useToast } from '../hooks/useToast';

const STATUS_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'in_progress', label: 'In Progress' },
  { id: 'not_started', label: 'Not Started' },
  { id: 'completed', label: 'Completed' },
];

export default function DashboardPage({ refreshSignal }) {
  const { showToast } = useToast();
  const [playlists, setPlaylists] = useState([]);
  const [stats, setStats] = useState(null);
  const [continueLearning, setContinueLearning] = useState(null);
  const [recentlyWatched, setRecentlyWatched] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [importOpen, setImportOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setError('');
      const [plRes, statsRes] = await Promise.all([api.listPlaylists(), api.getDashboardStats()]);
      setPlaylists(plRes.playlists || []);
      setStats(statsRes.stats || null);
      setContinueLearning(statsRes.continue_learning || null);
      setRecentlyWatched(statsRes.recently_watched || []);
    } catch (err) {
      setError(err.message || 'Failed to load your dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData, refreshSignal]);

  const filteredPlaylists = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return playlists.filter((pl) => {
      if (q && !pl.title.toLowerCase().includes(q) && !(pl.description || '').toLowerCase().includes(q)) {
        return false;
      }
      const pct = Number(pl.completion_percentage || 0);
      if (statusFilter === 'completed') return pl.total_videos > 0 && pct >= 100;
      if (statusFilter === 'in_progress') return pct > 0 && pct < 100;
      if (statusFilter === 'not_started') return pct <= 0;
      return true;
    });
  }, [playlists, searchQuery, statusFilter]);

  const handleExportNotes = async (playlist) => {
    try {
      await api.exportPlaylistNotes(playlist.id, `${playlist.title}-notes.zip`);
      showToast(`Exported notes ZIP for "${playlist.title}".`, 'success');
    } catch (err) {
      showToast(err.message || 'Failed to export playlist notes.', 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deletePlaylist(deleteTarget.id);
      showToast(`Deleted "${deleteTarget.title}".`, 'success');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      showToast(err.message || 'Failed to delete playlist.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  if (loading) return <DashboardSkeleton />;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Page Title & Quick Import */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.14em] text-botanical-soft font-medium">
            Personal Study Desk
          </p>
          <h1 className="font-heading text-4xl sm:text-5xl font-bold text-botanical-heading leading-tight mt-0.5">
            Your Learning Archive
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setImportOpen(true)}
          className="lt-btn-primary px-5 py-2.5 text-sm shrink-0"
        >
          <Plus className="w-4 h-4" />
          Import Playlist
        </button>
      </section>

      {error && (
        <div className="rounded-card border border-rust-border bg-rust-soft px-4 py-3 text-sm text-rust flex items-center justify-between gap-4">
          <span>{error}</span>
          <button type="button" onClick={loadData} className="underline font-medium shrink-0">
            Retry
          </button>
        </div>
      )}

      {/* Statistics Strip */}
      {stats && (
        <section aria-label="Learning statistics" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <div className="lt-card p-4 space-y-1">
            <div className="flex items-center gap-1.5 text-xs text-botanical-soft">
              <Layers className="w-3.5 h-3.5" />
              Playlists
            </div>
            <p className="font-heading text-3xl font-bold text-botanical-heading leading-none">
              {stats.total_playlists}
            </p>
          </div>
          <div className="lt-card p-4 space-y-1">
            <div className="flex items-center gap-1.5 text-xs text-botanical-soft">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Completed
            </div>
            <p className="font-heading text-3xl font-bold text-botanical-heading leading-none">
              {stats.completed_videos}
            </p>
          </div>
          <div className="lt-card p-4 space-y-1">
            <div className="flex items-center gap-1.5 text-xs text-botanical-soft">
              <BookMarked className="w-3.5 h-3.5" />
              Remaining
            </div>
            <p className="font-heading text-3xl font-bold text-botanical-heading leading-none">
              {stats.remaining_videos}
            </p>
          </div>
          <div className="lt-card p-4 space-y-1">
            <div className="flex items-center gap-1.5 text-xs text-botanical-soft">
              <Clock className="w-3.5 h-3.5" />
              Learning Time
            </div>
            <p className="font-heading text-3xl font-bold text-botanical-heading leading-none">
              {formatHumanDuration(stats.total_watched_seconds)}
            </p>
          </div>
          <div className="lt-card p-4 space-y-1 col-span-2 sm:col-span-1">
            <div className="flex items-center gap-1.5 text-xs text-botanical-soft">
              <TrendingUp className="w-3.5 h-3.5" />
              Overall Progress
            </div>
            <p className="font-heading text-3xl font-bold text-botanical-heading leading-none">
              {Math.round(stats.overall_completion_percentage)}%
            </p>
          </div>
        </section>
      )}

      {/* Continue Learning Feature Banner */}
      {continueLearning && (
        <section className="lt-card overflow-hidden bg-cream-soft">
          <div className="grid grid-cols-1 md:grid-cols-12">
            <div className="md:col-span-4 lg:col-span-3 bg-sage/60 border-b md:border-b-0 md:border-r border-sage-border aspect-video md:aspect-auto">
              {continueLearning.last_watched_video?.thumbnail_url || continueLearning.thumbnail_url ? (
                <img
                  src={continueLearning.last_watched_video?.thumbnail_url || continueLearning.thumbnail_url}
                  alt={continueLearning.title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-botanical-soft min-h-[140px]">
                  <Library className="w-10 h-10" />
                </div>
              )}
            </div>
            <div className="md:col-span-8 lg:col-span-9 p-5 sm:p-6 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <span className="inline-block text-xs uppercase tracking-[0.12em] text-botanical-body bg-sage/60 border border-sage-border rounded px-2 py-0.5 font-medium">
                  Continue Learning
                </span>
                <h2 className="font-heading text-2xl sm:text-3xl font-bold text-botanical-heading leading-tight">
                  {continueLearning.title}
                </h2>
                {continueLearning.last_watched_video && (
                  <p className="text-sm text-botanical-body">
                    Next up: <span className="font-medium text-botanical-deep">#{continueLearning.last_watched_video.position} · {continueLearning.last_watched_video.title}</span>
                    {continueLearning.last_watched_video.playback_position_seconds > 0 && (
                      <span className="font-mono text-xs text-botanical-soft ml-2">
                        (resumes at {formatDuration(continueLearning.last_watched_video.playback_position_seconds)})
                      </span>
                    )}
                  </p>
                )}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="flex-1 space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span>
                      {continueLearning.completed_videos} of {continueLearning.total_videos} completed
                    </span>
                    <span className="font-mono text-botanical-heading font-medium">
                      {Math.round(continueLearning.completion_percentage)}%
                    </span>
                  </div>
                  <ProgressBar value={continueLearning.completion_percentage} height="h-2.5" />
                </div>
                <Link
                  to={
                    continueLearning.last_watched_video
                      ? `/playlists/${continueLearning.id}/videos/${continueLearning.last_watched_video.id}`
                      : `/playlists/${continueLearning.id}`
                  }
                  className="lt-btn-primary px-5 py-2.5 shrink-0"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Resume Lesson
                </Link>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Search & Filter + Playlist Grid */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-botanical-soft absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search playlists..."
              className="lt-input pl-9"
              aria-label="Search playlists"
            />
          </div>

          <div className="inline-flex flex-wrap rounded-control border border-sage-border bg-cream-soft p-0.5 self-start">
            {STATUS_FILTERS.map((filter) => (
              <button
                key={filter.id}
                type="button"
                onClick={() => setStatusFilter(filter.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                  statusFilter === filter.id
                    ? 'bg-primary text-primary-fg'
                    : 'text-botanical-body hover:text-botanical-deep'
                }`}
              >
                {filter.label}
              </button>
            ))}
          </div>
        </div>

        {playlists.length === 0 ? (
          <div className="lt-card p-10 text-center space-y-4 bg-cream-soft">
            <div className="w-14 h-14 mx-auto rounded-full bg-sage border border-sage-border flex items-center justify-center">
              <Library className="w-7 h-7 text-botanical-heading" />
            </div>
            <div className="max-w-md mx-auto space-y-1.5">
              <h2 className="font-heading text-3xl font-bold text-botanical-heading">
                Your study shelf is empty
              </h2>
              <p className="text-sm text-botanical-body leading-relaxed">
                Import your first YouTube playlist to track lesson progress, resume right where you paused, and keep structured Markdown study notes for every video.
              </p>
            </div>
            <button type="button" onClick={() => setImportOpen(true)} className="lt-btn-primary px-5 py-2.5">
              <Plus className="w-4 h-4" />
              Import Your First Playlist
            </button>
          </div>
        ) : filteredPlaylists.length === 0 ? (
          <div className="lt-card p-8 text-center space-y-2 bg-cream-soft">
            <p className="font-heading text-2xl font-bold text-botanical-heading">No matching playlists</p>
            <p className="text-sm text-botanical-soft">Try clearing your search term or switching the status filter.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredPlaylists.map((playlist) => (
              <PlaylistCard
                key={playlist.id}
                playlist={playlist}
                onDelete={(pl) => setDeleteTarget(pl)}
                onExportNotes={handleExportNotes}
              />
            ))}
          </div>
        )}
      </section>

      {/* Recently Watched Videos */}
      {recentlyWatched.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-botanical-heading" />
            <h2 className="font-heading text-2xl font-bold text-botanical-heading">Recently Watched</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {recentlyWatched.map((item) => (
              <Link
                key={item.video_id}
                to={`/playlists/${item.playlist_id}/videos/${item.video_id}`}
                className="lt-card p-2.5 flex items-center gap-3 hover:border-botanical-soft transition-colors"
              >
                <div className="relative w-20 aspect-video rounded overflow-hidden bg-sage shrink-0 border border-sage-border">
                  {item.thumbnail_url && (
                    <img src={item.thumbnail_url} alt="" className="w-full h-full object-cover" loading="lazy" />
                  )}
                  {item.duration_seconds > 0 && (
                    <span className="absolute bottom-0.5 right-0.5 bg-overlay/85 text-overlay-fg text-[10px] font-mono px-1 rounded">
                      {formatDuration(item.duration_seconds)}
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-xs font-semibold text-botanical-deep line-clamp-2 leading-snug">
                    {item.title}
                  </p>
                  <p className="text-[11px] text-botanical-soft truncate">{item.playlist_title}</p>
                  <p className="text-[11px] font-mono text-botanical-body">
                    {item.is_completed ? 'Completed' : `${formatDuration(item.playback_position_seconds)} · ${formatRelativeDate(item.last_watched_at)}`}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <ImportPlaylistModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={() => {
          setImportOpen(false);
          loadData();
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        variant="danger"
        title="Delete playlist?"
        message={
          deleteTarget
            ? `Deleting "${deleteTarget.title}" permanently removes all ${deleteTarget.total_videos} videos, playback progress, and Markdown notes associated with it.`
            : ''
        }
        confirmLabel="Delete Playlist"
        extraAction={
          deleteTarget && (
            <button
              type="button"
              onClick={() => handleExportNotes(deleteTarget)}
              className="lt-btn-secondary w-full justify-center"
            >
              <Download className="w-4 h-4" />
              Export Notes as ZIP First
            </button>
          )
        }
      />
    </div>
  );
}
