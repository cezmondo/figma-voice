import React, { useRef } from "react";
import { useAudioRecorder } from "../hooks/useAudioRecorder";
import type { RecordingError } from "../hooks/useAudioRecorder";

interface RecorderProps {
  onSave: (audioData: string, durationSeconds: number) => void;
  onCancel: () => void;
  disabled?: boolean;
}

function formatTime(seconds: number): string {
  if (!seconds || seconds <= 0) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function errorMessage(err: RecordingError): string {
  switch (err) {
    case "not-supported":
      return "Supabase is not configured. Please set up Supabase or use file upload.";
    case "file-invalid":
      return "Invalid audio file. Please use MP3, WAV, M4A, WebM, or OGG (max 10MB).";
    case "unknown":
      return "Something went wrong. Please try again.";
  }
}

export default function Recorder({ onSave, onCancel, disabled }: RecorderProps) {
  const {
    isRecording,
    audioData,
    durationSeconds,
    recordingError,
    startRecording,
    cancelRecording,
    clearRecording,
    handleFileChange,
  } = useAudioRecorder();

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSave = () => {
    if (audioData) {
      onSave(audioData, durationSeconds);
    }
  };

  const triggerFileSelect = () => {
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
      fileInputRef.current.click();
    }
  };

  return (
    <div style={styles.container} role="region" aria-label="Voice comment recorder">
      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*"
        onChange={handleFileChange}
        style={{ display: "none" }}
        aria-hidden="true"
      />

      <div style={styles.header}>
        <span style={styles.title}>
          {audioData ? "Voice Comment Ready" : isRecording ? "Recording..." : "Record Voice Comment"}
        </span>
        <button onClick={isRecording ? cancelRecording : onCancel} style={styles.closeBtn} aria-label="Cancel">
          &times;
        </button>
      </div>

      <div style={styles.body}>
        {/* Error */}
        {recordingError && (
          <div style={styles.errorMsg} role="alert">
            {errorMessage(recordingError)}
          </div>
        )}

        {/* --- State: Waiting for external recorder --- */}
        {isRecording && (
          <>
            <div style={styles.waitingIcon}>
              <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
                <circle cx="24" cy="24" r="22" stroke="#6c5ce7" strokeWidth="2" strokeDasharray="6 4" fill="#6c5ce708">
                  <animateTransform attributeName="transform" type="rotate" from="0 24 24" to="360 24 24" dur="3s" repeatCount="indefinite"/>
                </circle>
                <path d="M24 14a4 4 0 00-4 4v5a4 4 0 008 0v-5a4 4 0 00-4-4z" stroke="#6c5ce7" strokeWidth="2" fill="none" />
                <path d="M18 21v.5a6 6 0 0012 0V21" stroke="#6c5ce7" strokeWidth="2" strokeLinecap="round" />
                <path d="M24 27.5v3" stroke="#6c5ce7" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </div>
            <div style={styles.waitingTitle}>Recording in your browser</div>
            <div style={styles.waitingHint}>
              A recorder page opened in your browser. Record your voice comment there, then come back here.
            </div>
            <button onClick={cancelRecording} style={styles.secondaryBtn}>
              Cancel
            </button>
          </>
        )}

        {/* --- State: Audio ready --- */}
        {!isRecording && audioData && (
          <>
            <div style={styles.preview}>
              <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
                <circle cx="16" cy="16" r="15" fill="#6c5ce7" />
                <path d="M13 11l10 5-10 5V11z" fill="#fff" />
              </svg>
              <div>
                <div style={styles.previewLabel}>Audio ready</div>
                <div style={styles.previewDuration}>{formatTime(durationSeconds)}</div>
              </div>
            </div>
            <div style={styles.controls}>
              <button onClick={clearRecording} style={styles.secondaryBtn}>
                Discard
              </button>
              <button
                onClick={handleSave}
                style={{
                  ...styles.primaryBtn,
                  ...(disabled ? { opacity: 0.5, pointerEvents: "none" as const } : {}),
                }}
                disabled={disabled}
              >
                {disabled ? "Saving..." : "Save Comment"}
              </button>
            </div>
          </>
        )}

        {/* --- State: Initial / idle --- */}
        {!isRecording && !audioData && (
          <>
            <button onClick={startRecording} style={styles.recordBtn} aria-label="Start recording">
              <div style={styles.recordDot} />
              Record
            </button>
            <div style={styles.hint}>Opens recorder in your browser (max 2 min)</div>

            <div style={styles.divider}>
              <div style={styles.dividerLine} />
              <span style={styles.dividerText}>or</span>
              <div style={styles.dividerLine} />
            </div>

            <button onClick={triggerFileSelect} style={styles.uploadBtn} aria-label="Upload audio file">
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M7 1v9M3.5 4.5L7 1l3.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M1 10v2a1 1 0 001 1h10a1 1 0 001-1v-2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              Upload Audio File
            </button>
            <div style={styles.formats}>MP3, WAV, M4A, WebM, OGG</div>
          </>
        )}
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: { display: "flex", flexDirection: "column" },
  header: {
    display: "flex", justifyContent: "space-between", alignItems: "center",
    padding: "12px 16px",
    borderBottom: "1px solid var(--figma-color-border, #e5e5e5)",
  },
  title: { fontWeight: 600, fontSize: 13 },
  closeBtn: {
    background: "none", border: "none", fontSize: 18, cursor: "pointer",
    color: "var(--figma-color-text-secondary, #999)", padding: "0 4px",
  },
  body: {
    display: "flex", flexDirection: "column", alignItems: "center",
    gap: 12, padding: "20px 16px",
  },
  errorMsg: {
    padding: "8px 12px", borderRadius: 6, background: "#e74c3c12",
    color: "#e74c3c", fontSize: 11, lineHeight: "1.5",
    textAlign: "center" as const, width: "100%",
  },
  waitingIcon: { marginBottom: 4 },
  waitingTitle: { fontWeight: 600, fontSize: 14, color: "#6c5ce7" },
  waitingHint: {
    fontSize: 12, color: "var(--figma-color-text-secondary, #888)",
    textAlign: "center" as const, lineHeight: "1.5", maxWidth: 280,
  },
  preview: {
    display: "flex", alignItems: "center", gap: 12, padding: "16px",
    borderRadius: 10, background: "#6c5ce710", width: "100%",
  },
  previewLabel: { fontWeight: 600, fontSize: 13, color: "var(--figma-color-text, #333)" },
  previewDuration: {
    fontSize: 12, color: "var(--figma-color-text-secondary, #666)",
    fontVariantNumeric: "tabular-nums",
  },
  controls: { display: "flex", gap: 12, alignItems: "center" },
  recordBtn: {
    display: "flex", alignItems: "center", gap: 8,
    padding: "12px 32px", borderRadius: 8, background: "#e74c3c",
    color: "#fff", fontWeight: 600, fontSize: 14, border: "none", cursor: "pointer",
  },
  recordDot: { width: 10, height: 10, borderRadius: "50%", background: "#fff" },
  hint: { fontSize: 11, color: "var(--figma-color-text-secondary, #999)" },
  divider: {
    display: "flex", alignItems: "center", gap: 12, width: "100%", margin: "4px 0",
  },
  dividerLine: { flex: 1, height: 1, background: "var(--figma-color-border, #e0e0e0)" },
  dividerText: { fontSize: 11, color: "var(--figma-color-text-secondary, #999)" },
  uploadBtn: {
    display: "flex", alignItems: "center", gap: 8,
    padding: "10px 24px", borderRadius: 8,
    background: "var(--figma-color-bg-secondary, #f0f0f0)",
    color: "var(--figma-color-text, #333)",
    fontWeight: 600, fontSize: 13, border: "none", cursor: "pointer",
  },
  formats: { fontSize: 10, color: "var(--figma-color-text-tertiary, #bbb)" },
  primaryBtn: {
    padding: "10px 24px", borderRadius: 8, background: "#6c5ce7",
    color: "#fff", fontWeight: 600, fontSize: 13, border: "none", cursor: "pointer",
  },
  secondaryBtn: {
    padding: "10px 24px", borderRadius: 8,
    background: "var(--figma-color-bg-secondary, #f0f0f0)",
    color: "var(--figma-color-text, #333)",
    fontWeight: 600, fontSize: 13, border: "none", cursor: "pointer",
  },
};
