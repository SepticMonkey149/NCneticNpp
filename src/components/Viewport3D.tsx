import React, { useEffect, useRef } from 'react';
import { ncView } from '../view/ncView';

interface Viewport3DProps {
  view: ncView;
  version: number;
}

export const Viewport3D: React.FC<Viewport3DProps> = ({ view, version }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<{
    active: boolean;
    button: number;
    shiftKey: boolean;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
  }>({
    active: false,
    button: 0,
    shiftKey: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    moved: false,
  });

  const rafRef = useRef<number | null>(null);
  const needsRenderRef = useRef<boolean>(true);

  const scheduleRender = () => {
    needsRenderRef.current = true;
    if (rafRef.current !== null) return;

    const tick = () => {
      rafRef.current = null;
      if (needsRenderRef.current || view.hasActiveAnimations()) {
        needsRenderRef.current = false;
        view.viewPortPaint();
      }
      if (view.hasActiveAnimations() || needsRenderRef.current) {
        rafRef.current = requestAnimationFrame(tick);
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      const w = Math.max(1, Math.floor(rect.width));
      const h = Math.max(1, Math.floor(rect.height));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      view.viewChangeSize(w, h);
      scheduleRender();
    };

    const rect = container.getBoundingClientRect();
    canvas.width = Math.max(1, Math.floor(rect.width || 600));
    canvas.height = Math.max(1, Math.floor(rect.height || 400));

    view.initWebGL(canvas);
    view.onNeedsRender = () => scheduleRender();
    scheduleRender();

    const observer = new ResizeObserver(() => updateSize());
    observer.observe(container);

    return () => {
      observer.disconnect();
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [view]);

  useEffect(() => {
    scheduleRender();
  }, [version]);

  const getLocalCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const { x, y } = getLocalCoords(e);
    dragRef.current = {
      active: true,
      button: e.button,
      shiftKey: e.shiftKey,
      startX: x,
      startY: y,
      lastX: x,
      lastY: y,
      moved: false,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const { x, y } = getLocalCoords(e);
    const d = dragRef.current;

    if (!d.active) {
      view.mouseHighlight(x, y);
      return;
    }

    const dx = x - d.lastX;
    const dy = y - d.lastY;
    if (Math.hypot(x - d.startX, y - d.startY) > 3) {
      d.moved = true;
    }

    if (d.button === 1 || (d.button === 0 && d.shiftKey)) {
      view.mousePan(dx, dy);
    } else if (d.button === 2 || (d.button === 0 && d.moved)) {
      view.mouseRotate(dx, dy);
    }

    d.lastX = x;
    d.lastY = y;
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const { x, y } = getLocalCoords(e);
    const d = dragRef.current;
    if (d.active && d.button === 0 && !d.moved && !d.shiftKey) {
      view.mouseMoveSelect(x, y);
    }
    dragRef.current.active = false;
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const { x, y } = getLocalCoords(e);
    // WinForms e.Delta is +/-120 per notch
    const delta = e.deltaY > 0 ? -120 : 120;
    view.wheelZoom(x, y, delta);
  };

  const handleDoubleClick = () => {
    view.recenter();
  };

  return (
    <div className="npp-viewport-container" ref={containerRef}>
      <canvas
        ref={canvasRef}
        data-testid="viewport-canvas"
        className="npp-gl-canvas"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={() => {
          dragRef.current.active = false;
        }}
        onWheel={handleWheel}
        onDoubleClick={handleDoubleClick}
        onContextMenu={(e) => e.preventDefault()}
      />
      <div className="npp-viewport-hint">
        Click: Select move | Drag / Right-drag: Rotate | Middle / Shift-drag: Pan | Scroll: Zoom | Double-click: Recenter
      </div>
    </div>
  );
};
