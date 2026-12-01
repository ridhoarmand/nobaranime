import { useState, useEffect, useRef, useCallback } from 'react';
import { Stream } from '../../types/anime';
import { AlertCircle, ExternalLink, Maximize, Minimize, ShieldAlert, ShieldCheck } from 'lucide-react';
import { StreamQualityDropdown } from './StreamQualityDropdown';

interface AnimePlayerProps {
  streams: Stream[];
  title: string;
  estimatedDurationMinutes?: number;
  onPlaybackConfirmed?: () => void;
  onWatchProgress?: (payload: {
    elapsedSeconds: number;
    inferredPercent: number;
    completed: boolean;
  }) => void;
}

const WATCH_COMPLETE_THRESHOLD = 80;
const DEFAULT_EPISODE_DURATION_MINUTES = 24;

const hasPlayableUrl = (stream: Stream) => Boolean(stream.url || stream.direct_url);

const pickInitialStream = (streams: Stream[], failedIds: number[] = []): Stream | null => {
  const playable = streams.filter(hasPlayableUrl);
  if (playable.length === 0) return null;

  const available = playable.filter((stream) => !failedIds.includes(stream.id));
  const direct = available.filter((stream) => Boolean(stream.direct_url));

  return (
    direct.find((stream) => stream.is_default === 1) ||
    direct[0] ||
    available.find((stream) => stream.is_default === 1) ||
    available[0] ||
    null
  );
};

const toAbsoluteUrl = (url?: string | null) => {
  if (!url) return '';
  return url.startsWith('//') ? `https:${url}` : url;
};

export function AnimePlayer({ streams, title, estimatedDurationMinutes, onPlaybackConfirmed, onWatchProgress }: AnimePlayerProps) {
  const [currentStream, setCurrentStream] = useState<Stream | null>(null);
  const [showLandscapeHint, setShowLandscapeHint] = useState(false);
  const [hasStartedWatching, setHasStartedWatching] = useState(false);
  const [watchSeconds, setWatchSeconds] = useState(0);
  const [isPlaybackConfirmed, setIsPlaybackConfirmed] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [failedStreamIds, setFailedStreamIds] = useState<number[]>([]);
  const [playbackNotice, setPlaybackNotice] = useState<string | null>(null);
  const playerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const watchSecondsRef = useRef(0);
  const emitIntervalRef = useRef(0);
  const watchIntervalRef = useRef<number | null>(null);
  const hasConfirmedRef = useRef(false);

  const effectiveDurationMinutes = estimatedDurationMinutes && estimatedDurationMinutes > 0
    ? estimatedDurationMinutes
    : DEFAULT_EPISODE_DURATION_MINUTES;
  const estimatedDurationSeconds = Math.round(effectiveDurationMinutes * 60);
  const durationRef = useRef(estimatedDurationSeconds);
  const [displayDuration, setDisplayDuration] = useState(estimatedDurationSeconds);
  const directUrl = currentStream?.direct_url ? toAbsoluteUrl(currentStream.direct_url) : '';
  const streamUrl = toAbsoluteUrl(currentStream?.url);
  const isDirectPlayback = Boolean(directUrl);
  const inferredPercent = Math.min(
    100,
    Math.round((watchSeconds / Math.max(1, displayDuration)) * 100),
  );

  const emitProgress = useCallback((elapsedSeconds: number) => {
    const duration = durationRef.current || estimatedDurationSeconds;
    const nextPercent = Math.min(100, Math.round((elapsedSeconds / Math.max(1, duration)) * 100));
    const completed = nextPercent >= WATCH_COMPLETE_THRESHOLD;
    onWatchProgress?.({
      elapsedSeconds,
      inferredPercent: nextPercent,
      completed,
    });
  }, [estimatedDurationSeconds, onWatchProgress]);

  const confirmPlayback = useCallback(() => {
    if (hasConfirmedRef.current) return;
    hasConfirmedRef.current = true;

    setIsPlaybackConfirmed(true);
    onPlaybackConfirmed?.();
  }, [onPlaybackConfirmed]);

  const handlePlayerInteraction = useCallback(() => {
    if (hasStartedWatching) return;
    setHasStartedWatching(true);
    emitProgress(watchSecondsRef.current);
  }, [hasStartedWatching, emitProgress]);

  // Unlock orientation
  const unlockOrientation = useCallback(() => {
    try {
      if (typeof screen !== 'undefined' && (screen as unknown as { orientation?: { unlock?: () => void } }).orientation) {
        (screen as unknown as { orientation?: { unlock?: () => void } }).orientation?.unlock?.();
      }
    } catch {
      // Ignore errors - orientation API not supported
    }
  }, []);

  // Lock orientation to landscape - works on mobile
  const lockOrientation = useCallback(async () => {
    try {
      if (typeof screen !== 'undefined' && (screen as unknown as { orientation?: { lock?: (type: string) => Promise<void> } }).orientation) {
        await (screen as unknown as { orientation?: { lock?: (type: string) => Promise<void> } }).orientation?.lock?.('landscape');
      }
    } catch {
      // Orientation lock not supported or failed - show hint
      setShowLandscapeHint(true);
    }
  }, []);

  // Toggle fullscreen - exposed for double-click on player
  const handleFullscreen = useCallback(async () => {
    try {
      // Try HTML5 fullscreen first (works in PWA)
      if (playerRef.current) {
        if (document.fullscreenElement) {
          await document.exitFullscreen();
          setIsFullscreen(false);
          unlockOrientation();
          return;
        }
        await playerRef.current.requestFullscreen();
        setIsFullscreen(true);
        await lockOrientation();
      }
    } catch {
      // Fallback: just lock orientation without fullscreen (PWA mode)
      setIsFullscreen(false);
      await lockOrientation();
    }
  }, [unlockOrientation, lockOrientation]);

  useEffect(() => {
    return () => {
      if (watchIntervalRef.current !== null) {
        window.clearInterval(watchIntervalRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!hasStartedWatching || isDirectPlayback) return;

    watchIntervalRef.current = window.setInterval(() => {
      if (document.hidden || !document.hasFocus()) return;

      watchSecondsRef.current += 1;
      const elapsed = watchSecondsRef.current;
      setWatchSeconds(elapsed);

      if (elapsed - emitIntervalRef.current >= 5) {
        emitIntervalRef.current = elapsed;
        emitProgress(elapsed);
      }

      const duration = durationRef.current || estimatedDurationSeconds;
      const percent = Math.min(100, Math.round((elapsed / Math.max(1, duration)) * 100));
      if (!hasConfirmedRef.current && percent >= WATCH_COMPLETE_THRESHOLD) {
        emitProgress(elapsed);
        confirmPlayback();
      }
    }, 1000);

    return () => {
      if (watchIntervalRef.current !== null) {
        window.clearInterval(watchIntervalRef.current);
        watchIntervalRef.current = null;
      }
    };
  }, [confirmPlayback, emitProgress, estimatedDurationSeconds, hasStartedWatching, isDirectPlayback]);

  useEffect(() => {
    if (streams && streams.length > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCurrentStream(pickInitialStream(streams));
    }
  }, [streams]);

  useEffect(() => {
    const handleFullscreenChange = async () => {
      const inFullscreen = Boolean(document.fullscreenElement);
      setIsFullscreen(inFullscreen);
      if (!inFullscreen) {
        setShowLandscapeHint(false);
        unlockOrientation();
        return;
      }
      await lockOrientation();
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      unlockOrientation();
    };
  }, [unlockOrientation, lockOrientation]);

  const handleSelectStream = useCallback((stream: Stream) => {
    setCurrentStream(stream);
    setFailedStreamIds([]);
    setPlaybackNotice(null);
  }, []);

  const handleNativePlay = useCallback(() => {
    setHasStartedWatching(true);

    const video = videoRef.current;
    const elapsed = Math.max(watchSecondsRef.current, Math.floor(video?.currentTime || 0));
    watchSecondsRef.current = elapsed;
    setWatchSeconds(elapsed);
    emitProgress(elapsed);
  }, [emitProgress]);

  const handleNativeTimeUpdate = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;

    const elapsed = Math.floor(video.currentTime || 0);
    if (elapsed <= watchSecondsRef.current) return;

    watchSecondsRef.current = elapsed;
    setWatchSeconds(elapsed);

    if (elapsed - emitIntervalRef.current >= 5) {
      emitIntervalRef.current = elapsed;
      emitProgress(elapsed);
    }

    const duration = durationRef.current || estimatedDurationSeconds;
    const percent = Math.min(100, Math.round((elapsed / Math.max(1, duration)) * 100));
    if (!hasConfirmedRef.current && percent >= WATCH_COMPLETE_THRESHOLD) {
      emitProgress(elapsed);
      confirmPlayback();
    }
  }, [confirmPlayback, emitProgress, estimatedDurationSeconds]);

  const handleNativeLoadedMetadata = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;

    if (video.duration && Number.isFinite(video.duration) && video.duration > 0) {
      durationRef.current = video.duration;
      setDisplayDuration(video.duration);
    }

    if (watchSecondsRef.current > 0 && watchSecondsRef.current < (video.duration || Infinity)) {
      video.currentTime = watchSecondsRef.current;
    }
  }, []);

  const handleNativeEnded = useCallback(() => {
    emitProgress(durationRef.current || estimatedDurationSeconds);
    confirmPlayback();
  }, [confirmPlayback, emitProgress, estimatedDurationSeconds]);

  const handleNativeError = useCallback(() => {
    if (!currentStream) return;

    const failed = failedStreamIds.includes(currentStream.id)
      ? failedStreamIds
      : [...failedStreamIds, currentStream.id];
    setFailedStreamIds(failed);

    const next = pickInitialStream(streams, failed);
    if (next && next.id !== currentStream.id) {
      setCurrentStream(next);
      setPlaybackNotice(
        next.direct_url
          ? 'Server direct tadi gagal. Dialihkan otomatis ke server lain.'
          : 'Server direct tadi gagal. Dialihkan ke mirror iframe.',
      );
      return;
    }

    setPlaybackNotice('Video direct ini tidak bisa diputar. Pilih server lain atau buka mirror di tab baru.');
  }, [currentStream, failedStreamIds, streams]);

  if (!streams || streams.length === 0) {
    return (
      <div className="aspect-video w-full bg-black flex flex-col items-center justify-center text-gray-500 rounded-xl border border-zinc-800">
        <AlertCircle className="w-12 h-12 mb-2" />
        <p>No streams available</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="relative aspect-video w-full bg-black rounded-xl overflow-hidden shadow-2xl ring-1 ring-white/10 group" onClick={handlePlayerInteraction} ref={playerRef} onDoubleClick={isDirectPlayback ? undefined : handleFullscreen}>
        {currentStream && (directUrl || streamUrl) ? (
          isDirectPlayback ? (
            <video
              key={`direct-${currentStream.id}`}
              ref={videoRef}
              src={directUrl}
              title={title}
              className="w-full h-full object-contain bg-black"
              controls
              playsInline
              preload="metadata"
              onLoadedMetadata={handleNativeLoadedMetadata}
              onPlay={handleNativePlay}
              onTimeUpdate={handleNativeTimeUpdate}
              onEnded={handleNativeEnded}
              onError={handleNativeError}
            />
          ) : (
            <iframe
              key={`embed-${currentStream.id}`}
              src={streamUrl}
              title={title}
              className="w-full h-full border-0 absolute inset-0"
              allowFullScreen
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            />
          )
        ) : (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="w-12 h-12 border-4 border-red-600 border-t-transparent rounded-full animate-spin" />
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-zinc-900/60 px-3 py-2 text-xs text-zinc-300">
        <span>
          {isPlaybackConfirmed
            ? 'Episode otomatis ditandai ditonton (>=80% durasi).'
            : hasStartedWatching
              ? `Progress terdeteksi: ${inferredPercent}% (${Math.floor(watchSeconds / 60)}m ${watchSeconds % 60}s).`
              : isDirectPlayback
                ? 'Tekan play pada video. Progress tersimpan otomatis.'
                : 'Klik player untuk mulai nonton. Progress akan ditangkap otomatis.'}
        </span>
        {isFullscreen && (
          <span className="text-green-400">Fullscreen</span>
        )}
      </div>

      {playbackNotice && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
          {playbackNotice}
        </div>
      )}

      {showLandscapeHint && (
        <div className="rounded-lg border border-yellow-500/30 bg-yellow-500/10 px-3 py-2 text-xs text-yellow-300">
          Fullscreen aktif, tapi browser tidak bisa mengunci orientasi otomatis. Aktifkan auto-rotate untuk landscape.
        </div>
      )}

      <div className="rounded-lg border border-blue-500/30 bg-blue-500/10 px-3 py-2 text-xs text-blue-300 flex items-center justify-between">
        <span>Tips: server <b>Direct</b> diputar sebagai video langsung tanpa iklan. Jika video error, pilih server lain atau buka mirror di tab baru.</span>
      </div>

      {/* Controls below player - doesn't overlap iframe */}
      {currentStream && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className={`flex items-center gap-2 backdrop-blur-sm px-3 py-2 rounded-lg text-xs border ${
            isDirectPlayback
              ? 'bg-emerald-950/40 border-emerald-500/20 text-emerald-300'
              : 'bg-zinc-900/80 border-white/10 text-zinc-300'
          }`}>
            {isDirectPlayback ? <ShieldCheck className="w-4 h-4" /> : <ShieldAlert className="w-4 h-4" />}
            <span>{isDirectPlayback ? 'Direct video · bebas iklan' : 'Mirror iframe · iklan pihak ketiga'}</span>
          </div>

          <div className="flex items-center gap-2">
            {!isDirectPlayback && streamUrl && (
              <a
                href={streamUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white px-3 py-2 rounded-lg transition-colors flex items-center gap-1.5 text-xs font-semibold"
              >
                <ExternalLink className="w-4 h-4" />
                <span className="hidden sm:inline">Buka Mirror</span>
              </a>
            )}

            <button
              type="button"
              onClick={handleFullscreen}
              className="bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white px-3 py-2 rounded-lg transition-colors flex items-center gap-1.5 text-xs font-semibold"
              title={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}
            >
              {isFullscreen ? <Minimize className="w-4 h-4 text-green-400" /> : <Maximize className="w-4 h-4" />}
              <span className="hidden sm:inline">{isFullscreen ? 'Kecilkan' : 'Layar Penuh'}</span>
            </button>
          </div>
        </div>
      )}

      <StreamQualityDropdown streams={streams} currentStream={currentStream} onStreamSelect={handleSelectStream} />
    </div>
  );
}
