import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  CheckCircle2,
  Circle,
  ExternalLink,
  AlertTriangle,
  Volume2,
  VolumeX,
  Maximize2,
} from 'lucide-react';
import { api } from '../services/api';
import { formatDuration } from '../utils/format';

let ytApiPromise = null;

function loadYouTubeIframeAPI() {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise((resolve, reject) => {
    const existingScript = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
    const previousReady = window.onYouTubeIframeAPIReady;

    window.onYouTubeIframeAPIReady = () => {
      if (typeof previousReady === 'function') previousReady();
      resolve(window.YT);
    };

    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        ytApiPromise = null;
        reject(new Error('Failed to load YouTube IFrame API script.'));
      };
      document.head.appendChild(script);
    }

    setTimeout(() => {
      if (!window.YT || !window.YT.Player) {
        ytApiPromise = null;
        reject(new Error('Timed out loading YouTube player.'));
      }
    }, 15000);
  });

  return ytApiPromise;
}

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

const YouTubePlayer = forwardRef(function YouTubePlayer(
  {
    video,
    initialSeekSeconds = null,
    onProgressSaved,
    onToggleComplete,
    onPrev,
    onNext,
    hasPrev,
    hasNext,
  },
  ref
) {
  const containerRef = useRef(null);
  const playerMountRef = useRef(null);
  const playerRef = useRef(null);
  const activeVideoRef = useRef(video);
  const playingStartWallRef = useRef(null);
  const accumulatedWatchRef = useRef(0);
  const lastSavedPosRef = useRef(0);
  const pendingSeekRef = useRef(null);
  const saveTimerRef = useRef(null);
  const uiTimerRef = useRef(null);
  const mountedRef = useRef(true);
  const onProgressSavedRef = useRef(onProgressSaved);

  const [isReady, setIsReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(video?.duration_seconds || 0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [volume, setVolume] = useState(100);
  const [embedError, setEmbedError] = useState(null);
  const [apiError, setApiError] = useState(null);

  useEffect(() => {
    onProgressSavedRef.current = onProgressSaved;
  }, [onProgressSaved]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const accumulateWatchTime = () => {
    if (playingStartWallRef.current !== null) {
      const now = Date.now();
      const elapsedSec = (now - playingStartWallRef.current) / 1000;
      playingStartWallRef.current = now;
      // Only count realistic forward playback wall time
      if (elapsedSec > 0 && elapsedSec < 30) {
        const rate = playerRef.current?.getPlaybackRate?.() || 1;
        accumulatedWatchRef.current += elapsedSec * rate;
      }
    }
  };

  const stopWatchClock = () => {
    accumulateWatchTime();
    playingStartWallRef.current = null;
  };

  const flushProgress = (options = {}) => {
    const targetVideo = options.video || activeVideoRef.current;
    if (!targetVideo || !targetVideo.id) return;

    if (!options.skipClockAccumulate) {
      accumulateWatchTime();
    }

    let position = options.position;
    let vidDuration = options.duration;

    if (position === undefined) {
      try {
        position = playerRef.current?.getCurrentTime?.() ?? lastSavedPosRef.current ?? 0;
      } catch {
        position = lastSavedPosRef.current ?? 0;
      }
    }
    if (vidDuration === undefined) {
      try {
        vidDuration = playerRef.current?.getDuration?.() || targetVideo.duration_seconds || 0;
      } catch {
        vidDuration = targetVideo.duration_seconds || 0;
      }
    }

    const delta = accumulatedWatchRef.current;
    accumulatedWatchRef.current = 0;

    if (!Number.isFinite(position) || position < 0) position = 0;
    lastSavedPosRef.current = position;

    const payload = {
      playback_position_seconds: Math.round(position * 10) / 10,
      watched_delta_seconds: Math.round(delta * 10) / 10,
      duration_seconds: vidDuration > 0 ? Math.round(vidDuration) : undefined,
      ended: Boolean(options.ended),
    };

    api
      .saveVideoProgress(targetVideo.id, payload, { keepalive: Boolean(options.keepalive) })
      .then((res) => {
        if (mountedRef.current && res?.progress && onProgressSavedRef.current) {
          onProgressSavedRef.current(targetVideo.id, res.progress);
        }
      })
      .catch(() => {
        // Restore unsaved watch delta so next tick can retry
        accumulatedWatchRef.current += delta;
      });
  };

  useImperativeHandle(ref, () => ({
    seekTo(seconds) {
      const target = Math.max(0, Number(seconds) || 0);
      setCurrentTime(target);
      // Reset watch timer so seeking does not inflate watch time
      playingStartWallRef.current = isPlaying ? Date.now() : null;
      if (playerRef.current && typeof playerRef.current.seekTo === 'function') {
        try {
          playerRef.current.seekTo(target, true);
          lastSavedPosRef.current = target;
          return true;
        } catch {
          pendingSeekRef.current = target;
          return false;
        }
      }
      pendingSeekRef.current = target;
      return false;
    },
    getCurrentTime() {
      try {
        if (playerRef.current && typeof playerRef.current.getCurrentTime === 'function') {
          return Number(playerRef.current.getCurrentTime()) || 0;
        }
      } catch {
        // fallback below
      }
      return currentTime || 0;
    },
    getDuration() {
      try {
        if (playerRef.current && typeof playerRef.current.getDuration === 'function') {
          return Number(playerRef.current.getDuration()) || video?.duration_seconds || 0;
        }
      } catch {
        // fallback below
      }
      return duration || video?.duration_seconds || 0;
    },
    togglePlay() {
      if (!playerRef.current || !isReady) return;
      try {
        const state = playerRef.current.getPlayerState?.();
        if (state === window.YT?.PlayerState?.PLAYING) {
          playerRef.current.pauseVideo();
        } else {
          playerRef.current.playVideo();
        }
      } catch {
        // ignore
      }
    },
    toggleMute() {
      if (!playerRef.current || !isReady) return;
      try {
        if (playerRef.current.isMuted()) {
          playerRef.current.unMute();
          setIsMuted(false);
        } else {
          playerRef.current.mute();
          setIsMuted(true);
        }
      } catch {
        // ignore
      }
    },
    seekBy(deltaSeconds) {
      if (!playerRef.current || !isReady) return;
      try {
        const cur = Number(playerRef.current.getCurrentTime?.()) || 0;
        const dur = Number(playerRef.current.getDuration?.()) || duration || 0;
        const next = dur > 0 ? Math.min(dur, Math.max(0, cur + deltaSeconds)) : Math.max(0, cur + deltaSeconds);
        playerRef.current.seekTo(next, true);
        setCurrentTime(next);
        lastSavedPosRef.current = next;
      } catch {
        // ignore
      }
    },
    flushProgress() {
      flushProgress();
    },
  }));

  // Save on visibility change / page hide / unload
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        stopWatchClock();
        flushProgress({ keepalive: true, skipClockAccumulate: true });
      }
    };
    const handlePageHide = () => {
      stopWatchClock();
      flushProgress({ keepalive: true, skipClockAccumulate: true });
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, []);

  // Poll UI time and save progress every 5 seconds while playing
  useEffect(() => {
    if (isPlaying) {
      uiTimerRef.current = setInterval(() => {
        try {
          const cur = playerRef.current?.getCurrentTime?.();
          const dur = playerRef.current?.getDuration?.();
          if (Number.isFinite(cur)) setCurrentTime(cur);
          if (Number.isFinite(dur) && dur > 0) setDuration(dur);
        } catch {
          // ignore
        }
      }, 500);

      saveTimerRef.current = setInterval(() => {
        flushProgress();
      }, 5000);
    }

    return () => {
      if (uiTimerRef.current) clearInterval(uiTimerRef.current);
      if (saveTimerRef.current) clearInterval(saveTimerRef.current);
    };
  }, [isPlaying]);

  // Mount or update YouTube player when video changes
  useEffect(() => {
    if (!video) return undefined;

    // Flush progress of previous video before switching
    const prevVideo = activeVideoRef.current;
    if (prevVideo && prevVideo.id !== video.id) {
      stopWatchClock();
      flushProgress({ video: prevVideo, keepalive: true, skipClockAccumulate: true });
    }

    activeVideoRef.current = video;
    const startAt =
      initialSeekSeconds !== null && initialSeekSeconds !== undefined
        ? Math.max(0, Number(initialSeekSeconds))
        : Math.max(0, Number(video.progress?.playback_position_seconds || 0));

    // Avoid starting past the final second if already at the very end
    const effectiveStart =
      video.duration_seconds > 0 && startAt >= video.duration_seconds - 1
        ? 0
        : startAt;

    lastSavedPosRef.current = startAt;
    pendingSeekRef.current = effectiveStart > 0 ? effectiveStart : null;
    accumulatedWatchRef.current = 0;
    playingStartWallRef.current = null;
    setCurrentTime(effectiveStart);
    setDuration(video.duration_seconds || 0);
    setIsPlaying(false);
    setEmbedError(null);
    setApiError(null);

    if (!video.is_available) {
      setEmbedError('This video is no longer available on YouTube. You can still review your notes or mark it complete manually.');
      return undefined;
    }

    let cancelled = false;

    loadYouTubeIframeAPI()
      .then((YT) => {
        if (cancelled || !playerMountRef.current) return;

        // If player already exists, switch video seamlessly
        if (playerRef.current && typeof playerRef.current.loadVideoById === 'function') {
          try {
            playerRef.current.cueVideoById({
              videoId: video.youtube_video_id,
              startSeconds: Math.floor(effectiveStart),
            });
            setIsReady(true);
            return;
          } catch {
            try {
              playerRef.current.destroy();
            } catch {
              // ignore
            }
            playerRef.current = null;
          }
        }

        // Fresh mount element inside playerMountRef
        playerMountRef.current.innerHTML = '';
        const targetEl = document.createElement('div');
        targetEl.className = 'w-full h-full';
        playerMountRef.current.appendChild(targetEl);

        playerRef.current = new YT.Player(targetEl, {
          width: '100%',
          height: '100%',
          videoId: video.youtube_video_id,
          playerVars: {
            origin: window.location.origin,
            enablejsapi: 1,
            rel: 0,
            modestbranding: 1,
            playsinline: 1,
            start: Math.floor(effectiveStart),
          },
          events: {
            onReady: (event) => {
              if (cancelled) return;
              // Explicitly preserve referrer policy on created iframe
              const iframe = event.target.getIframe?.();
              if (iframe) {
                iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
                iframe.setAttribute('allowfullscreen', 'true');
                iframe.className = 'w-full h-full';
              }
              setIsReady(true);
              const d = event.target.getDuration?.();
              if (Number.isFinite(d) && d > 0) setDuration(d);
              const v = event.target.getVolume?.();
              if (Number.isFinite(v)) setVolume(v);
              setIsMuted(Boolean(event.target.isMuted?.()));
              if (pendingSeekRef.current && pendingSeekRef.current > 0) {
                try {
                  event.target.seekTo(pendingSeekRef.current, true);
                  setCurrentTime(pendingSeekRef.current);
                } catch {
                  // ignore
                }
                pendingSeekRef.current = null;
              }
            },
            onStateChange: (event) => {
              if (cancelled) return;
              const PS = YT.PlayerState;
              if (event.data === PS.PLAYING) {
                playingStartWallRef.current = Date.now();
                setIsPlaying(true);
                const d = event.target.getDuration?.();
                if (Number.isFinite(d) && d > 0) setDuration(d);
                if (pendingSeekRef.current && pendingSeekRef.current > 0) {
                  try {
                    event.target.seekTo(pendingSeekRef.current, true);
                  } catch {
                    // ignore
                  }
                  pendingSeekRef.current = null;
                }
              } else if (event.data === PS.PAUSED) {
                stopWatchClock();
                setIsPlaying(false);
                flushProgress({ skipClockAccumulate: true });
              } else if (event.data === PS.ENDED) {
                stopWatchClock();
                setIsPlaying(false);
                const endDur = event.target.getDuration?.() || activeVideoRef.current?.duration_seconds || 0;
                setCurrentTime(endDur);
                flushProgress({ position: endDur, duration: endDur, ended: true, skipClockAccumulate: true });
              } else if (event.data === PS.BUFFERING) {
                stopWatchClock();
              }
            },
            onPlaybackRateChange: (event) => {
              if (!cancelled && Number.isFinite(event.data)) {
                setPlaybackRate(event.data);
              }
            },
            onError: (event) => {
              if (cancelled) return;
              stopWatchClock();
              setIsPlaying(false);
              const code = event.data;
              if (code === 101 || code === 150) {
                setEmbedError(
                  'The video owner has disabled embedding on external websites. Open it on YouTube and mark it complete here when finished.'
                );
              } else if (code === 100) {
                setEmbedError(
                  'This video was removed or marked private on YouTube. You can still access your notes and update completion manually.'
                );
              } else {
                setEmbedError(
                  `YouTube could not play this video inline (error code ${code}). Try opening it directly on YouTube.`
                );
              }
            },
          },
        });
      })
      .catch((err) => {
        if (!cancelled) {
          setApiError(err.message || 'Unable to load YouTube player.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [video?.id, video?.youtube_video_id, video?.is_available, initialSeekSeconds]);

  // Destroy player on unmount
  useEffect(() => {
    return () => {
      stopWatchClock();
      flushProgress({ keepalive: true, skipClockAccumulate: true });
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore
        }
        playerRef.current = null;
      }
    };
  }, []);

  if (!video) return null;

  const isCompleted = Boolean(video.progress?.is_completed);
  const youtubeUrl = `https://www.youtube.com/watch?v=${video.youtube_video_id}`;

  const handleSpeedChange = (e) => {
    const rate = Number(e.target.value);
    setPlaybackRate(rate);
    try {
      playerRef.current?.setPlaybackRate?.(rate);
    } catch {
      // ignore
    }
  };

  const handleVolumeChange = (e) => {
    const val = Number(e.target.value);
    setVolume(val);
    try {
      playerRef.current?.setVolume?.(val);
      if (val === 0) {
        playerRef.current?.mute?.();
        setIsMuted(true);
      } else if (isMuted) {
        playerRef.current?.unMute?.();
        setIsMuted(false);
      }
    } catch {
      // ignore
    }
  };

  const handleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen?.();
    } else {
      el.requestFullscreen?.();
    }
  };

  return (
    <section className="lt-card overflow-hidden">
      <div
        ref={containerRef}
        className="relative aspect-video bg-overlay w-full overflow-hidden border-b border-sage-border"
      >
        <div
          ref={playerMountRef}
          className={`w-full h-full ${embedError || apiError ? 'opacity-0 pointer-events-none' : ''}`}
        />

        {(embedError || apiError) && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-cream-deep text-botanical-heading space-y-4">
            <div className="w-12 h-12 rounded-full bg-sage flex items-center justify-center border border-sage-border">
              <AlertTriangle className="w-6 h-6 text-botanical-heading" />
            </div>
            <div className="max-w-md space-y-1.5">
              <h3 className="font-heading text-2xl font-bold text-botanical-heading">
                {video.is_available ? 'Playback unavailable inline' : 'Video unavailable'}
              </h3>
              <p className="text-sm text-botanical-body leading-relaxed">{embedError || apiError}</p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <a
                href={youtubeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="lt-btn-primary"
              >
                <ExternalLink className="w-4 h-4" />
                Open on YouTube
              </a>
              <button
                type="button"
                onClick={() => onToggleComplete(video, !isCompleted)}
                className="lt-btn-secondary"
              >
                {isCompleted ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-botanical-body" />
                    Mark as Incomplete
                  </>
                ) : (
                  <>
                    <Circle className="w-4 h-4" />
                    Mark as Completed
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Controls & Video Metadata Bar */}
      <div className="p-4 bg-cream-soft space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-2 text-xs text-botanical-soft">
              <span className="font-mono bg-sage-light border border-sage-border px-1.5 py-0.5 rounded text-botanical-deep">
                Lesson #{video.position}
              </span>
              {!video.is_available && (
                <span className="bg-rust-soft border border-rust-border text-rust px-1.5 py-0.5 rounded">
                  Removed from playlist
                </span>
              )}
              <span className="font-mono">
                {formatDuration(currentTime)} / {formatDuration(duration)}
              </span>
            </div>
            <h2 className="font-heading text-2xl font-bold text-botanical-heading leading-snug">
              {video.title}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={youtubeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="lt-btn-ghost text-xs border border-sage-border bg-cream"
              title="Open video on YouTube"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              YouTube
            </a>
            <button
              type="button"
              onClick={() => onToggleComplete(video, !isCompleted)}
              className={isCompleted ? 'lt-btn-primary text-xs sm:text-sm py-1.5' : 'lt-btn-secondary text-xs sm:text-sm py-1.5'}
            >
              {isCompleted ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  Completed
                </>
              ) : (
                <>
                  <Circle className="w-4 h-4" />
                  Mark Complete
                </>
              )}
            </button>
          </div>
        </div>

        {/* Transport bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-sage-border/70">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onPrev}
              disabled={!hasPrev}
              className="lt-btn-secondary py-1.5 px-2.5 text-xs"
              title="Previous video (p)"
            >
              <SkipBack className="w-3.5 h-3.5" />
              Prev
            </button>
            <button
              type="button"
              onClick={() => {
                if (!playerRef.current || !isReady) return;
                if (isPlaying) playerRef.current.pauseVideo();
                else playerRef.current.playVideo();
              }}
              disabled={!isReady || Boolean(embedError)}
              className="lt-btn-primary py-1.5 px-3 text-xs"
              title="Play / Pause (Space or k)"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
              {isPlaying ? 'Pause' : 'Play'}
            </button>
            <button
              type="button"
              onClick={onNext}
              disabled={!hasNext}
              className="lt-btn-secondary py-1.5 px-2.5 text-xs"
              title="Next video (n)"
            >
              Next
              <SkipForward className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-botanical-body">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (!playerRef.current || !isReady) return;
                  if (isMuted) {
                    playerRef.current.unMute();
                    setIsMuted(false);
                  } else {
                    playerRef.current.mute();
                    setIsMuted(true);
                  }
                }}
                disabled={!isReady || Boolean(embedError)}
                className="lt-btn-ghost p-1"
                title="Mute / Unmute (m)"
                aria-label="Toggle mute"
              >
                {isMuted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <input
                type="range"
                min="0"
                max="100"
                value={isMuted ? 0 : volume}
                onChange={handleVolumeChange}
                disabled={!isReady || Boolean(embedError)}
                className="w-16 sm:w-20 accent-botanical-body"
                aria-label="Volume"
              />
            </div>

            <label className="flex items-center gap-1.5">
              <span className="text-botanical-soft hidden sm:inline">Speed</span>
              <select
                value={playbackRate}
                onChange={handleSpeedChange}
                disabled={!isReady || Boolean(embedError)}
                className="rounded-control bg-cream border border-sage-border px-1.5 py-1 text-xs font-mono text-botanical-deep focus:outline-none focus:border-botanical-body"
                aria-label="Playback speed"
              >
                {SPEED_OPTIONS.map((rate) => (
                  <option key={rate} value={rate}>
                    {rate}×
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={handleFullscreen}
              disabled={Boolean(embedError)}
              className="lt-btn-ghost p-1"
              title="Fullscreen"
              aria-label="Toggle fullscreen"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
});

export default YouTubePlayer;
