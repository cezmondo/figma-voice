import { useState, useRef, useCallback } from "react";
import {
  createRecordingSession,
  getRecordingSession,
  deleteRecordingSession,
  getSupabaseConfig,
  isSupabaseConfigured,
} from "../lib/api";

export type RecordingError = "not-supported" | "unknown" | "file-invalid";

// The hosted recorder page URL — update this to your deployed URL
const RECORDER_PAGE_URL = "https://cezcorpus.github.io/figma-voice-recorder/recorder.html";

interface UseAudioRecorderReturn {
  isRecording: boolean;
  audioData: string | null;   // public URL from Supabase Storage (or data URL for local)
  durationSeconds: number;
  recordingError: RecordingError | null;
  startRecording: () => void;
  cancelRecording: () => void;
  clearRecording: () => void;
  // File upload fallback
  handleFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

function generateSessionId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

function getAudioDuration(src: string): Promise<number> {
  return new Promise((resolve) => {
    const audio = new Audio(src);
    audio.addEventListener("loadedmetadata", () => {
      if (audio.duration === Infinity || isNaN(audio.duration)) {
        audio.currentTime = 1e10;
        audio.addEventListener("timeupdate", function handler() {
          audio.removeEventListener("timeupdate", handler);
          resolve(Math.round(audio.duration));
          audio.currentTime = 0;
        });
      } else {
        resolve(Math.round(audio.duration));
      }
    });
    audio.addEventListener("error", () => resolve(0));
  });
}

export function useAudioRecorder(): UseAudioRecorderReturn {
  const [isRecording, setIsRecording] = useState(false);
  const [audioData, setAudioData] = useState<string | null>(null);
  const [durationSeconds, setDurationSeconds] = useState(0);
  const [recordingError, setRecordingError] = useState<RecordingError | null>(null);

  const sessionIdRef = useRef<string | null>(null);
  const pollRef = useRef<number>(0);

  const startRecording = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setRecordingError("not-supported");
      return;
    }

    setRecordingError(null);
    setAudioData(null);
    setDurationSeconds(0);

    const sid = generateSessionId();
    sessionIdRef.current = sid;

    try {
      // Create session row in Supabase
      await createRecordingSession(sid);
    } catch (err) {
      console.error("Failed to create session:", err);
      setRecordingError("unknown");
      return;
    }

    // Build the external recorder URL with params
    const config = getSupabaseConfig();
    const recorderUrl = RECORDER_PAGE_URL
      + "?session=" + encodeURIComponent(sid)
      + "&sb_url=" + encodeURIComponent(config.url)
      + "&sb_key=" + encodeURIComponent(config.key);

    // Ask sandbox to open external URL
    parent.postMessage(
      { pluginMessage: { type: "open-external", url: recorderUrl } },
      "*"
    );

    setIsRecording(true);

    // Poll for session completion
    pollRef.current = window.setInterval(async () => {
      if (sessionIdRef.current !== sid) {
        clearInterval(pollRef.current);
        return;
      }

      try {
        const session = await getRecordingSession(sid);
        if (!session) return;

        if (session.status === "done" && session.audio_url) {
          clearInterval(pollRef.current);
          setAudioData(session.audio_url);
          setDurationSeconds(session.duration_seconds || 0);
          setIsRecording(false);
          // Clean up session row
          deleteRecordingSession(sid).catch(() => {});
          sessionIdRef.current = null;
        } else if (session.status === "error") {
          clearInterval(pollRef.current);
          setRecordingError("unknown");
          setIsRecording(false);
          deleteRecordingSession(sid).catch(() => {});
          sessionIdRef.current = null;
        }
      } catch {
        // Network hiccup, keep polling
      }
    }, 2000);
  }, []);

  const cancelRecording = useCallback(() => {
    clearInterval(pollRef.current);
    if (sessionIdRef.current) {
      deleteRecordingSession(sessionIdRef.current).catch(() => {});
      sessionIdRef.current = null;
    }
    setIsRecording(false);
    setRecordingError(null);
  }, []);

  const clearRecording = useCallback(() => {
    cancelRecording();
    setAudioData(null);
    setDurationSeconds(0);
    setRecordingError(null);
  }, [cancelRecording]);

  // File upload fallback (for local mode or if external recorder isn't set up)
  const handleFileChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("audio/")) {
      setRecordingError("file-invalid");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setRecordingError("file-invalid");
      return;
    }

    const reader = new FileReader();
    reader.onloadend = async () => {
      const dataUrl = reader.result as string;
      setAudioData(dataUrl);
      const duration = await getAudioDuration(dataUrl);
      setDurationSeconds(duration);
      setRecordingError(null);
    };
    reader.onerror = () => setRecordingError("unknown");
    reader.readAsDataURL(file);
  }, []);

  return {
    isRecording,
    audioData,
    durationSeconds,
    recordingError,
    startRecording,
    cancelRecording,
    clearRecording,
    handleFileChange,
  };
}
