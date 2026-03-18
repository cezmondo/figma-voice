import React, { useState } from "react";
import { useAudioPlayer } from "../hooks/useAudioPlayer";

interface PlayerProps {
  audioUrl: string;
  durationSeconds: number;
  compact?: boolean;
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

const RATES = [1, 1.5, 2];
const WAVEFORM_BARS = 32;

// Generate pseudo-random but deterministic waveform from audioUrl hash
function generateStaticWaveform(audioUrl: string, bars: number): number[] {
  let hash = 0;
  for (let i = 0; i < audioUrl.length; i++) {
    hash = (hash * 31 + audioUrl.charCodeAt(i)) | 0;
  }
  const result: number[] = [];
  for (let i = 0; i < bars; i++) {
    hash = (hash * 1103515245 + 12345) | 0;
    const val = ((hash >>> 16) & 0x7fff) / 0x7fff;
    // Shape: higher in the middle, lower at edges
    const pos = i / bars;
    const envelope = 0.4 + 0.6 * Math.sin(pos * Math.PI);
    result.push(0.15 + val * 0.85 * envelope);
  }
  return result;
}

function PlaybackWaveform({
  waveform,
  progress,
  onSeek,
}: {
  waveform: number[];
  progress: number;
  onSeek: (ratio: number) => void;
}) {
  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeek(ratio);
  };

  return (
    <div
      style={waveStyles.container}
      onClick={handleClick}
      role="slider"
      aria-label="Audio playback position"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress * 100)}
      tabIndex={0}
    >
      {waveform.map((level, i) => {
        const barProgress = i / waveform.length;
        const isPlayed = barProgress < progress;
        return (
          <div
            key={i}
            style={{
              ...waveStyles.bar,
              height: `${Math.max(3, level * 20)}px`,
              background: isPlayed ? "#6c5ce7" : "var(--figma-color-border, #d5d5d5)",
            }}
          />
        );
      })}
    </div>
  );
}

const waveStyles: Record<string, React.CSSProperties> = {
  container: {
    display: "flex",
    alignItems: "center",
    gap: 1.5,
    flex: 1,
    cursor: "pointer",
    padding: "4px 0",
    height: 24,
  },
  bar: {
    flex: 1,
    borderRadius: 1,
    transition: "background 0.1s ease",
    minWidth: 2,
  },
};

export default function Player({ audioUrl, durationSeconds, compact }: PlayerProps) {
  const { isPlaying, currentTime, duration, playbackRate, play, pause, seek, setRate } =
    useAudioPlayer();

  const [waveform] = useState(() => generateStaticWaveform(audioUrl, WAVEFORM_BARS));
  const totalDuration = duration || durationSeconds;

  const handlePlayPause = () => {
    if (isPlaying) {
      pause();
    } else {
      play(audioUrl);
    }
  };

  const handleSeek = (ratio: number) => {
    seek(ratio * totalDuration);
  };

  const cycleRate = () => {
    const idx = RATES.indexOf(playbackRate);
    setRate(RATES[(idx + 1) % RATES.length]);
  };

  const progress = totalDuration > 0 ? currentTime / totalDuration : 0;

  return (
    <div
      style={{ ...styles.container, ...(compact ? styles.compact : {}) }}
      role="region"
      aria-label="Audio player"
    >
      <button
        onClick={handlePlayPause}
        style={styles.playBtn}
        aria-label={isPlaying ? "Pause" : "Play"}
      >
        {isPlaying ? (
          <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor">
            <rect x="2" y="1" width="3.5" height="12" rx="1" />
            <rect x="8.5" y="1" width="3.5" height="12" rx="1" />
          </svg>
        ) : (
          <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor">
            <path d="M3 1.5v11l9-5.5z" />
          </svg>
        )}
      </button>

      <PlaybackWaveform
        waveform={waveform}
        progress={progress}
        onSeek={handleSeek}
      />

      <span style={styles.time}>
        {formatTime(currentTime)} / {formatTime(totalDuration)}
      </span>

      <button
        onClick={cycleRate}
        style={styles.rateBtn}
        aria-label={`Playback speed: ${playbackRate}x`}
      >
        {playbackRate}x
      </button>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    padding: "8px 0",
  },
  compact: {
    gap: 6,
  },
  playBtn: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    width: 32,
    height: 32,
    borderRadius: "50%",
    background: "#6c5ce7",
    color: "#fff",
    flexShrink: 0,
  },
  time: {
    fontSize: 10,
    fontVariantNumeric: "tabular-nums",
    color: "var(--figma-color-text-secondary, #999)",
    whiteSpace: "nowrap",
    flexShrink: 0,
  },
  rateBtn: {
    fontSize: 10,
    fontWeight: 600,
    padding: "2px 6px",
    borderRadius: 4,
    background: "var(--figma-color-bg-secondary, #f0f0f0)",
    color: "var(--figma-color-text, #333)",
    flexShrink: 0,
  },
};
