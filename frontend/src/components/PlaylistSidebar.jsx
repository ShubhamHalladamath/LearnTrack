import React, { useEffect, useRef } from 'react';
import {
  Check,
  Circle,
  ChevronLeft,
  ChevronRight,
  PanelRightClose,
  FileText,
  AlertCircle,
} from 'lucide-react';
import { formatDuration } from '../utils/format';

export default function PlaylistSidebar({
  videos,
  activeVideoId,
  onSelectVideo,
  onPrev,
  onNext,
  hasPrev,
  hasNext,
  onCollapse,
}) {
  const activeItemRef = useRef(null);

  useEffect(() => {
    if (activeItemRef.current) {
      activeItemRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [activeVideoId]);

  const completedCount = videos.filter((v) => v.progress?.is_completed).length;

  return (
    <aside
      className="flex flex-col rounded-card border border-sage-border bg-sage overflow-hidden h-full max-h-[680px] lg:max-h-[calc(100vh-11rem)] lg:sticky lg:top-20"
      aria-label="Playlist lessons"
    >
      <div className="px-4 py-3 border-b border-sage-border bg-sage-light flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-heading text-xl font-bold text-botanical-deep leading-tight">Course Lessons</h3>
          <p className="text-xs text-botanical-ink">
            {completedCount} of {videos.length} completed
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onPrev}
            disabled={!hasPrev}
            className="p-1.5 rounded-control text-botanical-deep hover:bg-sage disabled:opacity-35"
            title="Previous video"
            aria-label="Previous video"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onNext}
            disabled={!hasNext}
            className="p-1.5 rounded-control text-botanical-deep hover:bg-sage disabled:opacity-35"
            title="Next video"
            aria-label="Next video"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          {onCollapse && (
            <button
              type="button"
              onClick={onCollapse}
              className="p-1.5 rounded-control text-botanical-deep hover:bg-sage"
              title="Collapse playlist sidebar"
              aria-label="Collapse sidebar"
            >
              <PanelRightClose className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-sage-border/80">
        {videos.map((video) => {
          const isActive = video.id === activeVideoId;
          const isCompleted = Boolean(video.progress?.is_completed);
          const pos = Number(video.progress?.playback_position_seconds || 0);
          const dur = Number(video.duration_seconds || 0);
          const pct = isCompleted ? 100 : dur > 0 ? Math.min(100, Math.round((pos / dur) * 100)) : 0;

          return (
            <button
              key={video.id}
              ref={isActive ? activeItemRef : null}
              type="button"
              onClick={() => onSelectVideo(video)}
              className={`w-full text-left px-3 py-2.5 flex items-start gap-2.5 transition-colors ${
                isActive
                  ? 'bg-surfaceHover border-l-4 border-l-primary'
                  : 'hover:bg-surfaceHover/70 border-l-4 border-l-transparent'
              }`}
            >
              <div className="flex flex-col items-center gap-1 pt-0.5 shrink-0 w-5">
                {isCompleted ? (
                  <span
                    className="w-4 h-4 rounded-full bg-progress-fill text-primary-fg flex items-center justify-center shrink-0"
                    aria-label="Completed"
                  >
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </span>
                ) : (
                  <Circle className={`w-4 h-4 ${isActive ? 'text-primary' : 'text-botanical-muted'}`} />
                )}
                <span
                  className={`text-[11px] font-mono ${
                    isCompleted ? 'text-progress-fill font-semibold' : 'text-botanical-ink/85'
                  }`}
                >
                  {video.position}
                </span>
              </div>

              <div className="relative w-20 aspect-video rounded overflow-hidden bg-sage-dark/40 shrink-0 border border-sage-border">
                {video.thumbnail_url ? (
                  <img
                    src={video.thumbnail_url}
                    alt=""
                    className={`w-full h-full object-cover ${!video.is_available ? 'opacity-45 grayscale' : ''}`}
                    loading="lazy"
                  />
                ) : (
                  <div className="w-full h-full bg-sage-light" />
                )}
                {dur > 0 && (
                  <span className="absolute bottom-0.5 right-0.5 bg-overlay/85 text-overlay-fg text-[10px] font-mono px-1 rounded leading-tight">
                    {formatDuration(dur)}
                  </span>
                )}
                {pct > 0 && (
                  <div className="absolute bottom-0 left-0 right-0 h-1 bg-progress-track">
                    <div className="h-full bg-progress-fill" style={{ width: `${pct}%` }} />
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-1">
                <p
                  className={`text-xs leading-snug line-clamp-2 ${
                    isActive ? 'font-semibold text-botanical-deep' : 'font-medium text-botanical-ink'
                  } ${!video.is_available ? 'italic opacity-75' : ''}`}
                >
                  {video.title}
                </p>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-botanical-ink/80">
                  {pct > 0 && !isCompleted && (
                    <span className="font-mono">{formatDuration(pos)} watched</span>
                  )}
                  {isCompleted && <span className="font-medium text-primary">Done</span>}
                  {video.has_note && (
                    <span className="inline-flex items-center gap-0.5 text-botanical-deep" title="Has note">
                      <FileText className="w-3 h-3" />
                      Note
                    </span>
                  )}
                  {!video.is_available && (
                    <span className="inline-flex items-center gap-0.5 text-rust" title="Unavailable on YouTube">
                      <AlertCircle className="w-3 h-3" />
                      Unavailable
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </aside>
  );
}
