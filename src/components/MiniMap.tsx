import { useEffect, useMemo, useRef } from 'react';
import { RacerSnapshot, TrackPoint2D } from '../game/types';

interface MiniMapProps {
  trackPoints: TrackPoint2D[];
  racers: RacerSnapshot[];
}

export function MiniMap({ trackPoints, racers }: MiniMapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const rawBounds = useMemo(() => {
    if (trackPoints.length === 0) {
      return { minX: -1, spanX: 2, minZ: -1, spanZ: 2 };
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;

    for (let i = 0; i < trackPoints.length; i++) {
      const p = trackPoints[i];
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }

    return {
      minX,
      spanX: Math.max(1, maxX - minX),
      minZ,
      spanZ: Math.max(1, maxZ - minZ),
    };
  }, [trackPoints]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || trackPoints.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cssW = canvas.clientWidth || 76;
    const cssH = canvas.clientHeight || 96;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssH * dpr);

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const pad = cssW < 100 ? 9 : 16;
    const scale = Math.min(
      (cssW - pad * 2) / rawBounds.spanX,
      (cssH - pad * 2) / rawBounds.spanZ,
    );
    const offsetX = (cssW - rawBounds.spanX * scale) * 0.5 - rawBounds.minX * scale;
    const offsetY = (cssH - rawBounds.spanZ * scale) * 0.5 - rawBounds.minZ * scale;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssW, cssH);

    // Draw closed track loop
    ctx.beginPath();
    trackPoints.forEach((pt, idx) => {
      const x = pt.x * scale + offsetX;
      const y = pt.z * scale + offsetY;
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();

    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = cssW < 100 ? 5.5 : 8;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = cssW < 100 ? 1.8 : 2.5;
    ctx.stroke();

    // Start/finish tick mark at trackPoints[0]
    const s0 = trackPoints[0];
    const s1 = trackPoints[1] ?? trackPoints[0];
    const sx = s0.x * scale + offsetX;
    const sy = s0.z * scale + offsetY;
    const dx = s1.x - s0.x;
    const dz = s1.z - s0.z;
    const len = Math.hypot(dx, dz) || 1;
    const tickRadius = cssW < 100 ? 3.8 : 5.5;
    const nx = (-dz / len) * tickRadius;
    const ny = (dx / len) * tickRadius;

    ctx.beginPath();
    ctx.moveTo(sx - nx, sy - ny);
    ctx.lineTo(sx + nx, sy + ny);
    ctx.strokeStyle = '#ff6a2b';
    ctx.lineWidth = cssW < 100 ? 2.2 : 3;
    ctx.stroke();

    // Draw AI cars first, player car last on top
    const ordered = [...racers].sort((a, b) => (a.isPlayer ? 1 : b.isPlayer ? -1 : 0));
    const isCompact = cssW < 100;
    ordered.forEach((r) => {
      const rx = r.x * scale + offsetX;
      const ry = r.z * scale + offsetY;

      if (r.isPlayer) {
        ctx.beginPath();
        ctx.arc(rx, ry, isCompact ? 4.4 : 6.2, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(rx, ry, r.isPlayer ? (isCompact ? 3.1 : 4.2) : isCompact ? 2.6 : 3.6, 0, Math.PI * 2);
      ctx.fillStyle = r.cssColor;
      ctx.fill();

      if (!r.isPlayer) {
        ctx.strokeStyle = 'rgba(11, 14, 22, 0.9)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    });

    ctx.restore();
  }, [trackPoints, racers, rawBounds]);

  return (
    <div className="hud-panel rounded-xl p-1 md:p-1.5 shadow-lg shrink-0">
      <canvas
        ref={canvasRef}
        className="block w-[76px] h-[96px] md:w-[148px] md:h-[148px]"
        aria-label="Circuit mini-map"
      />
    </div>
  );
}
