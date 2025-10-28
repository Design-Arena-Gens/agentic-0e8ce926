'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

type Scene = {
  title: string;
  lines: string[];
  duration: number;
  palette: [string, string];
  accent: string;
};

const scenes: Scene[] = [
  {
    title: 'The Signal Arrives',
    lines: [
      'At 2:17 a.m., the radios in Eden Hollow awoke by themselves.',
      'A single continuous tone bled through the static, bending with whispers.'
    ],
    duration: 7,
    palette: ['#020202', '#11141f'],
    accent: '#ff3c5f'
  },
  {
    title: 'Transmission: Unknown',
    lines: [
      'Across the valley, porch lights flickered in synchronized panic.',
      'The message kept repeating one name. Yours.'
    ],
    duration: 7,
    palette: ['#090212', '#1a0f1f'],
    accent: '#e436ff'
  },
  {
    title: 'Doorway in the Noise',
    lines: [
      'Every frequency formed a doorframe in the living room air.',
      'Hands pressed from the other side, made of radio snow.'
    ],
    duration: 7,
    palette: ['#050608', '#151e28'],
    accent: '#9af8ff'
  },
  {
    title: 'The Reply',
    lines: [
      'You answered with a whisper, the only greeting the signal allowed.',
      'The static exhaled relief — it had finally found its missing host.'
    ],
    duration: 7,
    palette: ['#0a0303', '#270808'],
    accent: '#ff884d'
  }
];

const totalDuration = scenes.reduce((acc, scene) => acc + scene.duration, 0);

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t);
const easeOut = (t: number) => 1 - (1 - t) * (1 - t);

const drawNoise = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
  const density = Math.floor((width * height) / 3500);
  ctx.save();
  ctx.globalAlpha = 0.07;
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < density; i += 1) {
    const x = Math.random() * width;
    const y = Math.random() * height;
    const w = Math.random() * 2;
    ctx.fillRect(x, y, w, 1);
  }
  ctx.restore();
};

const drawScanlines = (ctx: CanvasRenderingContext2D, width: number, height: number, time: number) => {
  ctx.save();
  ctx.globalAlpha = 0.12 + Math.sin(time * 0.002) * 0.04;
  ctx.fillStyle = 'rgba(0,0,0,0.7)';
  for (let y = 0; y < height; y += 3) {
    ctx.fillRect(0, y, width, 1);
  }
  ctx.restore();
};

const drawVignette = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
  const gradient = ctx.createRadialGradient(
    width / 2,
    height / 1.8,
    width * 0.1,
    width / 2,
    height / 1.8,
    width * 0.8
  );
  gradient.addColorStop(0, 'rgba(0,0,0,0)');
  gradient.addColorStop(1, 'rgba(0,0,0,0.85)');
  ctx.save();
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
};

const HorrorVideoComposer = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const contextRef = useRef<CanvasRenderingContext2D | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const startTimeRef = useRef<number | null>(null);
  const isRecordingRef = useRef(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const stopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [status, setStatus] = useState('Idle');
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [mediaRecorderSupported, setMediaRecorderSupported] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setMediaRecorderSupported('MediaRecorder' in window && !!HTMLCanvasElement.prototype.captureStream);
    }
  }, []);

  const revokeDownloadUrl = useCallback(() => {
    setDownloadUrl((prev) => {
      if (prev) {
        URL.revokeObjectURL(prev);
      }
      return null;
    });
  }, []);

  const resizeCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    const context = canvas.getContext('2d');
    if (context) {
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.scale(dpr, dpr);
      contextRef.current = context;
    }
  }, []);

  useEffect(() => {
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    return () => {
      window.removeEventListener('resize', resizeCanvas);
    };
  }, [resizeCanvas]);

  useEffect(() => {
    return () => {
      if (animationFrameRef.current !== null) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
      if (stopTimerRef.current) {
        clearTimeout(stopTimerRef.current);
        stopTimerRef.current = null;
      }
      revokeDownloadUrl();
    };
  }, [revokeDownloadUrl]);

  const currentScene = useCallback((elapsedSeconds: number) => {
    let accumulated = 0;
    for (let i = 0; i < scenes.length; i += 1) {
      const scene = scenes[i];
      if (elapsedSeconds < accumulated + scene.duration || i === scenes.length - 1) {
        return { scene, index: i, offset: elapsedSeconds - accumulated };
      }
      accumulated += scene.duration;
    }
    return { scene: scenes[scenes.length - 1], index: scenes.length - 1, offset: scenes[scenes.length - 1].duration };
  }, []);

  const drawFrame = useCallback(
    (elapsedMs: number) => {
      const canvas = canvasRef.current;
      const ctx = contextRef.current;
      if (!canvas || !ctx) return;

      const width = canvas.clientWidth;
      const height = canvas.clientHeight;

      ctx.save();
      ctx.clearRect(0, 0, width, height);

      const elapsedSeconds = elapsedMs / 1000;
      const { scene, index, offset } = currentScene(elapsedSeconds);
      const progress = clamp(offset / scene.duration, 0, 1);

      const gradient = ctx.createLinearGradient(0, 0, width, height);
      gradient.addColorStop(0, scene.palette[0]);
      gradient.addColorStop(1, scene.palette[1]);
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);

      const flicker = 0.78 + Math.sin(elapsedSeconds * 18 + index) * 0.08 + (Math.random() - 0.5) * 0.08;
      const overlay = ctx.createRadialGradient(width / 2, height / 2, width * 0.1, width / 2, height / 2, width * 0.8);
      overlay.addColorStop(0, 'rgba(20,14,24,0)');
      overlay.addColorStop(1, `rgba(0,0,0,${clamp(0.8 * flicker, 0.55, 0.85)})`);
      ctx.fillStyle = overlay;
      ctx.fillRect(0, 0, width, height);

      drawNoise(ctx, width, height);
      drawScanlines(ctx, width, height, elapsedMs);
      drawVignette(ctx, width, height);

      ctx.textAlign = 'center';
      ctx.fillStyle = scene.accent;
      ctx.font = `600 ${Math.max(22, width * 0.045)}px 'Cinzel', serif`;
      ctx.globalAlpha = 0.7 + 0.3 * easeOut(Math.sin(progress * Math.PI));
      ctx.fillText(scene.title, width / 2, height * 0.2);

      ctx.font = `400 ${Math.max(18, width * 0.032)}px 'Space Grotesk', sans-serif`;
      ctx.fillStyle = 'rgba(240, 245, 255, 0.92)';

      scene.lines.forEach((line, lineIndex) => {
        const startOffset = lineIndex * 0.22;
        const localProgress = clamp((progress - startOffset) / 0.6, 0, 1);
        const alpha = easeInOut(localProgress);
        ctx.globalAlpha = alpha;
        const jitterX = Math.sin((elapsedSeconds + lineIndex) * 40) * (1 - localProgress) * 4;
        const jitterY = Math.cos((elapsedSeconds - lineIndex) * 15) * (1 - localProgress) * 2;
        ctx.fillText(line, width / 2 + jitterX, height * (0.42 + lineIndex * 0.12) + jitterY);
      });

      ctx.globalAlpha = 0.2;
      ctx.fillStyle = scene.accent;
      for (let i = 0; i < 6; i += 1) {
        const sliceY = Math.random() * height;
        const sliceHeight = Math.random() * 6;
        ctx.fillRect(0, sliceY, width, sliceHeight);
      }

      ctx.globalAlpha = 0.85;
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      const timelineWidth = width * 0.75;
      const timelineX = (width - timelineWidth) / 2;
      const timelineY = height - 40;
      ctx.fillRect(timelineX, timelineY, timelineWidth, 2);
      ctx.fillStyle = scene.accent;
      const globalProgress = clamp(elapsedMs / (totalDuration * 1000), 0, 1);
      ctx.fillRect(timelineX, timelineY, timelineWidth * globalProgress, 2);

      ctx.restore();
    },
    [currentScene]
  );

  const stopAnimation = useCallback(
    (message: string, overrideStatus = true) => {
      if (animationFrameRef.current !== null) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
      if (stopTimerRef.current) {
        clearTimeout(stopTimerRef.current);
        stopTimerRef.current = null;
      }
      setIsPlaying(false);
      startTimeRef.current = null;
      if (overrideStatus) {
        setStatus(message);
      }
    },
    []
  );

  const step = useCallback(
    (timestamp: number) => {
      if (!startTimeRef.current) {
        startTimeRef.current = timestamp;
      }
      const elapsed = timestamp - startTimeRef.current;
      drawFrame(elapsed);
      const totalMs = totalDuration * 1000;
      if (elapsed >= totalMs) {
        drawFrame(totalMs);
        stopAnimation(isRecordingRef.current ? 'Finalizing recording…' : 'Playback complete. Replay the signal whenever you dare.', !isRecordingRef.current);
        if (isRecordingRef.current && recorderRef.current && recorderRef.current.state === 'recording') {
          recorderRef.current.requestData?.();
          recorderRef.current.stop();
        }
        return;
      }
      animationFrameRef.current = requestAnimationFrame(step);
    },
    [drawFrame, stopAnimation]
  );

  const beginPlayback = useCallback(
    (recording: boolean) => {
      if (!canvasRef.current) {
        setStatus('Canvas unavailable. Refresh to try again.');
        return;
      }
      revokeDownloadUrl();
      setIsPlaying(true);
      setStatus(recording ? 'Recording horror short…' : 'Playing horror short…');
      startTimeRef.current = null;
      if (!contextRef.current) {
        resizeCanvas();
      }
      if (animationFrameRef.current !== null) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
      animationFrameRef.current = requestAnimationFrame(step);
    },
    [revokeDownloadUrl, resizeCanvas, step]
  );

  const handlePlay = useCallback(() => {
    if (isPlaying) {
      stopAnimation('Playback interrupted.');
      return;
    }
    if (isRecording) {
      return;
    }
    isRecordingRef.current = false;
    setIsRecording(false);
    beginPlayback(false);
  }, [beginPlayback, isPlaying, isRecording, stopAnimation]);

  const handleRecord = useCallback(() => {
    if (!mediaRecorderSupported) {
      setStatus('MediaRecorder API is not supported in this browser. Try Chrome or Edge.');
      return;
    }
    if (isRecording || isPlaying) {
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) {
      setStatus('Canvas unavailable. Refresh to try again.');
      return;
    }

    const stream = canvas.captureStream(30);
    if (!stream) {
      setStatus('Unable to capture the nightmare stream.');
      return;
    }

    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream, {
        mimeType: 'video/webm;codecs=vp9'
      });
    } catch (error) {
      try {
        recorder = new MediaRecorder(stream, {
          mimeType: 'video/webm;codecs=vp8'
        });
      } catch (fallbackError) {
        try {
          recorder = new MediaRecorder(stream, {
            mimeType: 'video/webm'
          });
        } catch (finalError) {
          setStatus('This browser cannot encode WebM video. Recording aborted.');
          return;
        }
      }
    }

    chunksRef.current = [];
    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        chunksRef.current.push(event.data);
      }
    };
    recorder.onerror = (event) => {
      console.error('Recorder error', event);
      setStatus('An error interrupted the recording.');
      setIsRecording(false);
      isRecordingRef.current = false;
      recorderRef.current = null;
    };
    recorder.onstop = () => {
      isRecordingRef.current = false;
      setIsRecording(false);
      if (chunksRef.current.length === 0) {
        setStatus('Recording ended, but no data was captured.');
        recorderRef.current = null;
        return;
      }
      const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'video/webm' });
      const url = URL.createObjectURL(blob);
      revokeDownloadUrl();
      setDownloadUrl(url);
      setStatus('Recording complete. Download and share the transmission.');
      recorderRef.current = null;
    };

    recorderRef.current = recorder;
    isRecordingRef.current = true;
    setIsRecording(true);
    beginPlayback(true);
    recorder.start();
    const timeout = setTimeout(() => {
      if (recorder.state === 'recording') {
        recorder.requestData?.();
        recorder.stop();
      }
    }, totalDuration * 1000 + 500);
    stopTimerRef.current = timeout;
  }, [beginPlayback, isPlaying, isRecording, mediaRecorderSupported, revokeDownloadUrl]);

  const playbackLabel = useMemo(() => (isPlaying ? 'Stop Playback' : 'Play Horror Short'), [isPlaying]);

  return (
    <section className="composer">
      <div className="composer__canvas-wrapper">
        <canvas ref={canvasRef} className="composer__canvas" />
        <div className="composer__overlay">
          <div className="composer__readout">
            <span>Runtime: {totalDuration}s</span>
            <span>Scenes: {scenes.length}</span>
            <span>Status: {status}</span>
          </div>
        </div>
      </div>
      <div className="composer__controls">
        <button type="button" className="btn" onClick={handlePlay}>
          {playbackLabel}
        </button>
        <button type="button" className="btn btn--danger" onClick={handleRecord} disabled={!mediaRecorderSupported}>
          {isRecording ? 'Recording…' : 'Generate WebM Video'}
        </button>
        {!mediaRecorderSupported && (
          <p className="composer__warning">Recording requires a browser with MediaRecorder support.</p>
        )}
        {downloadUrl && (
          <a className="download-link" href={downloadUrl} download="nightfall-transmission.webm">
            Download Horror Story Video
          </a>
        )}
        <p className="composer__hint">
          Tip: While recording, keep this tab focused for the most vivid distortions. The gathered signal is entirely synthetic and safe to share.
        </p>
      </div>
    </section>
  );
};

export default HorrorVideoComposer;
