import React from 'react';
import { Link } from 'react-router-dom';
import { Play, Trash2, CheckCircle2, Clock, Film, Download } from 'lucide-react';
import ProgressBar from './ProgressBar';
import { formatRelativeDate, formatHumanDuration } from '../utils/format';

export default function PlaylistCard({ playlist, onDelete, onExportNotes }) {
  const continueHref = playlist.last_watched_video
    ? `/playlists/${playlist.id}/videos/${playlist.last_watched_video.id}`
    : `/playlists/${playlist.id}`;

  return (
    <article className="lt-card flex flex-col overflow-hidden transition-colors hover:border-primary/60">
      <Link to={continueHref} className="relative block aspect-video bg-sage/60 overflow-hidden border-b border-sage-border group">
        {playlist.thumbnail_url ? (
          <img
            src={playlist.thumbnail_url}
            alt={playlist.title}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-botanical-soft">
            <Film className="w-10 h-10" />
          </div>
        )}
        <span className="absolute bottom-2 right-2 rounded bg-overlay/85 text-overlay-fg text-xs px-2 py-0.5 font-mono">
          {playlist.total_videos} {playlist.total_videos === 1 ? 'video' : 'videos'}
        </span>
      </Link>

      <div className="p-4 flex flex-col flex-1 gap-3">
        <div className="space-y-1">
          <Link to={continueHref} className="block">
            <h3 className="font-heading text-xl font-bold text-botanical-heading leading-snug line-clamp-2 hover:text-botanical-deep">
              {playlist.title}
            </h3>
          </Link>
          <p className="text-xs text-botanical-soft">
            Last accessed {formatRelativeDate(playlist.last_accessed_at)}
          </p>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-botanical-body">
            <span className="font-medium">
              {playlist.completed_videos} / {playlist.total_videos} completed
            </span>
            <span className="font-mono font-medium text-botanical-heading">
              {Math.round(playlist.completion_percentage)}%
            </span>
          </div>
          <ProgressBar value={playlist.completion_percentage} label={`${playlist.title} progress`} />
          <div className="flex items-center justify-between text-xs text-botanical-soft">
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-botanical-body" />
              {playlist.remaining_videos} remaining
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              {formatHumanDuration(playlist.total_duration_seconds)}
            </span>
          </div>
        </div>

        {playlist.last_watched_video && (
          <div className="rounded-control bg-cream border border-sage-border/80 px-3 py-2 text-xs">
            <span className="text-botanical-soft block mb-0.5">Last watched</span>
            <span className="text-botanical-deep font-medium line-clamp-1">
              #{playlist.last_watched_video.position} · {playlist.last_watched_video.title}
            </span>
          </div>
        )}

        <div className="mt-auto pt-1 flex items-center gap-2">
          <Link to={continueHref} className="lt-btn-primary flex-1 text-sm py-2">
            <Play className="w-3.5 h-3.5 fill-current" />
            Continue Learning
          </Link>
          {onExportNotes && (
            <button
              type="button"
              onClick={() => onExportNotes(playlist)}
              className="lt-btn-secondary p-2"
              title="Export playlist notes as ZIP"
              aria-label={`Export notes for ${playlist.title}`}
            >
              <Download className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onDelete(playlist)}
            className="lt-btn-secondary p-2 text-rust hover:bg-rust-soft hover:border-rust-border"
            title="Delete playlist"
            aria-label={`Delete ${playlist.title}`}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </article>
  );
}
