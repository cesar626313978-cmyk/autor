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
 * 60 FPS <canvas> vertical spectrum analyzer matching AudioCar Radio:
 * - 48 thin vertical bars anchored at bottom baseline (y = height), growing upwards with rounded top corners.
 * - Vertical blue gradient (#2563EB at base -> #38BDF8 bright cyan at top, brightening toward cyan-white above 80% height).
 * - White floating Peak Hold segments (#F8FAFC, 2px tall) above each bar that rise instantaneously and fall at -0.8px/frame.
 * - Strictly flat (2px minimum height, motionless bars and white dots) whenever !isAudible.
 * - Uses ResizeObserver so canvas internal resolution scales crisply inside its compact container (h-20 / lg:h-28).
 */
export const VerticalHiFiSpectrum: React.FC<VerticalHiFiSpectrumProps> = ({
  engine,
  isPlaying,
  className = 'w-full h-full',
  barCount = 48,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const peakHeightsRef = useRef<number[]>([]);
  const barHeightsRef = useRef<number[]>([]);

  useEffect(() => {
    if (peakHeightsRef.current.length !== barCount) {
      peakHeightsRef.current = new Array(barCount).fill(2);
    }
    if (barHeightsRef.current.length !== barCount) {
      barHeightsRef.current = new Array(barCount).fill(2);
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const updateCanvasSize = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const targetWidth = Math.max(1, Math.floor(rect.width * dpr));
      const targetHeight = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
        canvas.width = targetWidth;
        canvas.height = targetHeight;
      }
    };

    updateCanvasSize();

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        updateCanvasSize();
      });
      resizeObserver.observe(canvas);
    }

    let animationFrameId: number;

    const renderFrame = () => {
      updateCanvasSize();

      const dpr = window.devicePixelRatio || 1;
      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

      const audio = engine?.getAudioElement() ?? null;
      const isSearchingOrBuffering = engine ? engine.isSearchingOrBuffering() : true;
      const isAudible =
        Boolean(
          engine &&
            isPlaying &&
            audio &&
            !audio.paused &&
            audio.readyState >= 3 &&
            audio.currentTime > 0 &&
            !isSearchingOrBuffering &&
            engine.isActuallyAudible()
        );

      const gap = 2.5 * dpr;
      const totalGap = (barCount - 1) * gap;
      const barWidth = Math.max(2 * dpr, (width - totalGap) / barCount);
      const radius = Math.min(3 * dpr, barWidth / 2);
      const minFlatPx = 2 * dpr;
      const peakSegmentHeight = 2 * dpr;
      const gravityStep = 0.8 * dpr;

      // Vertical blue gradient anchored to container height (#2563EB base -> #38BDF8 top -> #E0F2FE above 80%)
      const grad = ctx.createLinearGradient(0, height, 0, 0);
      grad.addColorStop(0.0, '#2563EB'); // Deep electric blue base
      grad.addColorStop(0.55, '#3B82F6'); // Mid blue
      grad.addColorStop(0.8, '#38BDF8'); // Bright cyan tip
      grad.addColorStop(1.0, '#E0F2FE'); // Cyan-white highlight above 80% height

      if (!isAudible) {
        // Strict silence rule: all 48 bars and their white peak dots remain completely flat at bottom (2px) without any movement
        engine?.stopSynthBackup();

        for (let i = 0; i < barCount; i++) {
          barHeightsRef.current[i] = minFlatPx;
          peakHeightsRef.current[i] = minFlatPx;

          const x = i * (barWidth + gap);
          const barY = height - minFlatPx;

          ctx.fillStyle = '#2563EB';
          ctx.fillRect(x, barY, barWidth, minFlatPx);

          // Resting white peak hold segment right on top of the flat 2px base
          ctx.fillStyle = '#F8FAFC';
          ctx.fillRect(x, Math.max(0, barY - peakSegmentHeight), barWidth, peakSegmentHeight);
        }

        animationFrameId = window.requestAnimationFrame(renderFrame);
        return;
      }

      const data = engine ? engine.getSpectrumData(barCount) : new Uint8Array(barCount);
      const maxDrawableHeight = Math.max(minFlatPx, height - peakSegmentHeight - 2 * dpr);

      for (let i = 0; i < barCount; i++) {
        const rawVal = data[i] || 0;
        const normalized = rawVal / 255;
        const targetBarH = Math.max(minFlatPx, normalized * maxDrawableHeight);

        // Smooth responsive bar movement
        const prevBarH = barHeightsRef.current[i] ?? minFlatPx;
        const nextBarH =
          targetBarH > prevBarH
            ? prevBarH + (targetBarH - prevBarH) * 0.45
            : prevBarH + (targetBarH - prevBarH) * 0.25;
        barHeightsRef.current[i] = nextBarH;

        const x = i * (barWidth + gap);
        const barY = height - nextBarH;

        // Draw vertical bar from bottom baseline (y = height) upwards
        ctx.fillStyle = grad;
        ctx.beginPath();
        if (ctx.roundRect) {
          ctx.roundRect(x, barY, barWidth, nextBarH, [radius, radius, 0, 0]);
        } else {
          ctx.rect(x, barY, barWidth, nextBarH);
        }
        ctx.fill();

        // Peak hold logic: rises instantaneously with rhythm hits and falls by -0.8px per frame
        let peakH = peakHeightsRef.current[i] ?? minFlatPx;
        if (nextBarH >= peakH) {
          peakH = nextBarH;
        } else {
          peakH = Math.max(minFlatPx, peakH - gravityStep);
        }
        peakHeightsRef.current[i] = peakH;

        // Draw 2px white Peak Hold segment (#F8FAFC) right above the peak position
        const peakY = Math.max(0, height - peakH - peakSegmentHeight - 1 * dpr);
        ctx.fillStyle = '#F8FAFC';
        ctx.fillRect(x, peakY, barWidth, peakSegmentHeight);
      }

      animationFrameId = window.requestAnimationFrame(renderFrame);
    };

    animationFrameId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(animationFrameId);
      if (resizeObserver) {
        resizeObserver.disconnect();
      }
    };
  }, [engine, isPlaying, barCount]);

  return (
    <canvas
      ref={canvasRef}
      className={`block w-full h-full ${className}`}
      aria-label="Analizador de Espectro Vertical Hi-Fi en tiempo real"
    />
  );
};
