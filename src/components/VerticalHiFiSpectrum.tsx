import React, { useEffect, useRef } from 'react';
import { MonoStreamAudioEngine } from '../services/audioEngine';

interface VerticalHiFiSpectrumProps {
  engine: MonoStreamAudioEngine | null;
  isPlaying: boolean;
  isDark?: boolean;
  className?: string;
  barCount?: number;
}

/**
 * VerticalHiFiSpectrum
 * Classic Hi-Fi Vertical Spectrum Analyzer with fixed bottom base and dynamic gradient crests.
 * 48 vertical bars growing exclusively upwards.
 * Vertical gradient: Cyan/Blue (0-55%) -> Emerald/Yellow (55-82%) -> Orange/Red peaks (82-100%).
 * Includes peak hold indicators with smooth gravity fall.
 */
export const VerticalHiFiSpectrum: React.FC<VerticalHiFiSpectrumProps> = ({
  engine,
  isPlaying,
  isDark = true,
  className = 'w-full h-32',
  barCount = 48,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const peaksRef = useRef<number[]>([]);

  useEffect(() => {
    if (peaksRef.current.length !== barCount) {
      peaksRef.current = new Array(barCount).fill(0);
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;

    const renderFrame = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const targetWidth = Math.floor(rect.width * dpr);
      const targetHeight = Math.floor(rect.height * dpr);

      if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
        canvas.width = targetWidth;
        canvas.height = targetHeight;
      }

      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

      const data = engine ? engine.getSpectrumData(barCount) : new Uint8Array(barCount);
      const gap = 2.5 * dpr;
      const totalGap = (barCount - 1) * gap;
      const barWidth = Math.max(2 * dpr, (width - totalGap) / barCount);
      const radius = 2 * dpr;

      // Create vertical gradient spanning the entire container height
      const grad = ctx.createLinearGradient(0, height, 0, 0);
      grad.addColorStop(0.0, '#38BDF8'); // Cyan base
      grad.addColorStop(0.35, '#3B82F6'); // Blue
      grad.addColorStop(0.60, '#10B981'); // Emerald
      grad.addColorStop(0.80, '#FACC15'); // Yellow
      grad.addColorStop(0.92, '#F97316'); // Orange
      grad.addColorStop(1.0, '#EF4444');  // Red peak

      for (let i = 0; i < barCount; i++) {
        const rawVal = isPlaying ? data[i] || 0 : 8;
        const normalized = Math.max(0.05, rawVal / 255);
        const barHeight = Math.max(4 * dpr, normalized * (height - 8 * dpr));

        const x = i * (barWidth + gap);
        const y = height - barHeight;

        // Draw vertical bar growing upwards from bottom base
        ctx.fillStyle = grad;
        ctx.beginPath();
        if (ctx.roundRect) {
          ctx.roundRect(x, y, barWidth, barHeight, [radius, radius, 0, 0]);
        } else {
          ctx.rect(x, y, barWidth, barHeight);
        }
        ctx.fill();

        // Peak hold calculation & rendering
        let currentPeak = peaksRef.current[i] || 0;
        if (y < currentPeak || currentPeak === 0) {
          currentPeak = y; // y is smaller at higher amplitude
        } else {
          currentPeak += 1.2 * dpr; // Gravity fall
          if (currentPeak > height - 4 * dpr) currentPeak = height - 4 * dpr;
        }
        peaksRef.current[i] = currentPeak;

        // Draw peak indicator line (2px height)
        ctx.fillStyle = isDark ? '#F8FAFC' : '#0F172A';
        ctx.fillRect(x, Math.max(2 * dpr, currentPeak - 2 * dpr), barWidth, 2 * dpr);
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
      className={`block rounded-xl ${className}`}
      aria-label="Analizador de Espectro Vertical Hi-Fi en tiempo real"
    />
  );
};
