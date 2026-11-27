import React, { useEffect, useRef } from 'react';
import { MonoStreamAudioEngine } from '../services/audioEngine';

interface SpectrumVisualizerProps {
  engine: MonoStreamAudioEngine | null;
  accentColor: string;
  isPlaying: boolean;
  className?: string;
  barCount?: number;
}

export const SpectrumVisualizer: React.FC<SpectrumVisualizerProps> = ({
  engine,
  accentColor,
  isPlaying,
  className = 'w-full h-12',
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
      if (canvas.width !== Math.floor(rect.width * dpr) || canvas.height !== Math.floor(rect.height * dpr)) {
        canvas.width = Math.floor(rect.width * dpr);
        canvas.height = Math.floor(rect.height * dpr);
      }

      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

      const data = engine ? engine.getSpectrumData(barCount) : new Uint8Array(barCount);
      const totalGap = (barCount - 1) * (3 * dpr);
      const barWidth = Math.max(2 * dpr, (width - totalGap) / barCount);

      for (let i = 0; i < barCount; i++) {
        const value = isPlaying ? data[i] : 10;
        const normalized = Math.max(0.08, value / 255);
        const barHeight = Math.max(4 * dpr, normalized * (height - 4 * dpr));

        const x = i * (barWidth + 3 * dpr);
        const y = height - barHeight;

        const grad = ctx.createLinearGradient(0, y, 0, height);
        if (isPlaying) {
          grad.addColorStop(0, '#ffffff');
          grad.addColorStop(0.35, accentColor);
          grad.addColorStop(1, `${accentColor}44`);
        } else {
          grad.addColorStop(0, 'rgba(148, 163, 184, 0.35)');
          grad.addColorStop(1, 'rgba(148, 163, 184, 0.12)');
        }

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, 2 * dpr);
        ctx.fill();
      }

      animationFrameId = window.requestAnimationFrame(renderFrame);
    };

    animationFrameId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(animationFrameId);
    };
  }, [engine, accentColor, isPlaying, barCount]);

  return (
    <canvas
      ref={canvasRef}
      className={`block rounded-lg ${className}`}
      aria-label="Visualizador de espectro de audio en tiempo real a 60fps"
    />
  );
};
