import { useState, useRef, useCallback, useEffect } from "react";

interface UseAudioPlayerReturn {
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  playbackRate: number;
  play: (audioData: string) => void;
  pause: () => void;
  seek: (time: number) => void;
  setRate: (rate: number) => void;
  stop: () => void;
}

export function useAudioPlayer(): UseAudioPlayerReturn {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioSrcRef = useRef<string>("");
  const animFrameRef = useRef<number>(0);

  const updateTime = useCallback(() => {
    if (audioRef.current) {
      setCurrentTime(audioRef.current.currentTime);
      if (!audioRef.current.paused) {
        animFrameRef.current = requestAnimationFrame(updateTime);
      }
    }
  }, []);

  const play = useCallback(
    (audioData: string) => {
      // Resume if same source and not at end
      if (
        audioRef.current &&
        audioSrcRef.current === audioData &&
        audioRef.current.currentTime > 0 &&
        audioRef.current.currentTime < audioRef.current.duration
      ) {
        audioRef.current.playbackRate = playbackRate;
        audioRef.current.play();
        setIsPlaying(true);
        animFrameRef.current = requestAnimationFrame(updateTime);
        return;
      }

      if (audioRef.current) {
        audioRef.current.pause();
        cancelAnimationFrame(animFrameRef.current);
      }

      const audio = new Audio(audioData);
      audioRef.current = audio;
      audioSrcRef.current = audioData;
      audio.playbackRate = playbackRate;

      audio.onloadedmetadata = () => {
        setDuration(audio.duration);
      };

      audio.onended = () => {
        setIsPlaying(false);
        setCurrentTime(0);
        cancelAnimationFrame(animFrameRef.current);
      };

      audio.play();
      setIsPlaying(true);
      animFrameRef.current = requestAnimationFrame(updateTime);
    },
    [playbackRate, updateTime]
  );

  const pause = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      setIsPlaying(false);
      cancelAnimationFrame(animFrameRef.current);
    }
  }, []);

  const seek = useCallback((time: number) => {
    if (audioRef.current) {
      audioRef.current.currentTime = time;
      setCurrentTime(time);
    }
  }, []);

  const setRate = useCallback((rate: number) => {
    setPlaybackRate(rate);
    if (audioRef.current) {
      audioRef.current.playbackRate = rate;
    }
  }, []);

  const stop = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      cancelAnimationFrame(animFrameRef.current);
    }
    setIsPlaying(false);
    setCurrentTime(0);
  }, []);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      cancelAnimationFrame(animFrameRef.current);
    };
  }, []);

  return { isPlaying, currentTime, duration, playbackRate, play, pause, seek, setRate, stop };
}
