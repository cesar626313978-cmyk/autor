import React, { useEffect, useRef } from 'react';
import { MonoStreamAudioEngine } from '../services/audioEngine';

interface SpectrumVisualizerProps {
  engine: MonoStreamAudioEngine | null;
  accentColor?: string;
  isPlaying: boolean;
  isDark?: boolean;
  className?: string;
  barCount?: number;
}

/**
 * AudioCar Dual-Tone Capsule Spectrum Visualizer (#3B82F6 Blue & #EF4444 Red)
 * Renders rounded capsule bars at 60fps synchronized with the Web Audio AnalyserNode.
 */
export const SpectrumVisualizer: React.FC<SpectrumVisualizerProps> = ({
  engine,
  isPlaying,
  isDark = true,
  className = 'w-full h-11',
  barCount = 32,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;

    const renderFrame = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      if (
        canvas.width !== Math.floor(rect.width * dpr) ||
        canvas.height !== Math.floor(rect.height * dpr)
      ) {
        canvas.width = Math.floor(rect.width * dpr);
        canvas.height = Math.floor(rect.height * dpr);
      }

      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

      const data = engine ? engine.getSpectrumData(barCount) : new Uint8Array(barCount);
      const gap = 3.5 * dpr;
      const totalGap = (barCount - 1) * gap;
      const barWidth = Math.max(2.5 * dpr, (width - totalGap) / barCount);
      const radius = barWidth / 2;

      for (let i = 0; i < barCount; i++) {
        const value = isPlaying ? data[i] : 14;
        const normalized = Math.max(0.12, value / 255);
        const barHeight = Math.max(barWidth, normalized * (height - 4 * dpr));

        const x = i * (barWidth + gap);
        const y = (height - barHeight) / 2; // Centered symmetric wave capsule like AudioCar Radio & Drive

        if (isPlaying) {
          // Bicolor capsule wave: alternating/high-energy red (#EF4444) and signature blue (#3B82F6)
          const isRedPeak = value > 178 || i % 4 === 3;
          ctx.fillStyle = isRedPeak ? '#EF4444' : '#3B82F6';
        } else {
          ctx.fillStyle = isDark ? '#2A2D34' : '#CBD5E1';
        }

        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, radius);
        ctx.fill();
      }

      animationFrameId = window.requestAnimationFrame(renderFrame);
    };

    animationFrameId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(animationFrameId);
    };
  }, [engine, isPlaying, isDark, barCount]);

  return (
    <canvas
      ref={canvasRef}
      className={`block rounded-lg ${className}`}
      aria-label="Visualizador de espectro bicolor AudioCar a 60fps"
    />
  );
};
