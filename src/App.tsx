import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CodeEditor } from './components/CodeEditor';
import { Viewport3D } from './components/Viewport3D';
import { ncJob } from './core/ncJob';
import { ncMachine } from './core/ncMachine';
import {
  CoordinateReadouts,
  advancePlayback,
  computeCoordinateReadouts,
} from './core/playback';
import {
  DOffsetInfo,
  ToolInfo,
  extractDCodesFromGcode,
  extractToolsFromGcode,
} from './core/tools';
import { MoveType, ncMove } from './core/types';
import {
  buildDCodesPayload,
  getWebView2Bridge,
  isEmbeddedNppMode,
  parseNppIncomingMessage,
  postToNppHost,
} from './core/nppBridge';
import { SAMPLE_2DEX1, SAMPLE_3D_MULTI_TOOL } from './sampleGcode';
import { ncView } from './view/ncView';
import { CameraView, ncViewOptions } from './view/ncViewOptions';

type DroMode = 'current' | 'buffer' | 'dtg';

interface WatchableFileHandle {
  name: string;
  getFile: () => Promise<File>;
}

interface PickerWindow extends Window {
  showOpenFilePicker?: (options?: {
    multiple?: boolean;
    excludeAcceptAllOption?: boolean;
    types?: Array<{
      description?: string;
      accept: Record<string, string[]>;
    }>;
  }) => Promise<WatchableFileHandle[]>;
}

interface StatusReadout {
  x: string;
  y: string;
  z: string;
  lr: string;
  f: string;
  s: string;
}

const EMPTY_READOUT: CoordinateReadouts = {
  current: { X: 0, Y: 0, Z: 0 },
  buffer: { X: 0, Y: 0, Z: 0 },
  distanceToGo: { X: 0, Y: 0, Z: 0, length: 0 },
  feedRate: 0,
  spindleSpeed: 0,
  toolNumber: 0,
  dOffset: null,
  moveType: MoveType.Rapid,
  moveLength: 0,
};

function fmt(n: number): string {
  return Number.isFinite(n) ? n.toFixed(3) : '0.000';
}

function getMoveTypeLabel(type: MoveType): string {
  switch (type) {
    case MoveType.Rapid:
      return 'G00';
    case MoveType.Linear:
      return 'G01';
    case MoveType.CircularCW:
      return 'G02';
    case MoveType.CircularCCW:
      return 'G03';
    default:
      return 'G--';
  }
}

function formatStripFromReadout(readout: CoordinateReadouts, mode: DroMode, move?: ncMove): StatusReadout {
  const fStr = `F = ${fmt(readout.feedRate)}`;
  const sStr = `S = ${fmt(readout.spindleSpeed)}`;

  if (mode === 'buffer') {
    return {
      x: `Next X = ${fmt(readout.buffer.X)}`,
      y: `Next Y = ${fmt(readout.buffer.Y)}`,
      z: `Next Z = ${fmt(readout.buffer.Z)}`,
      lr:
        move && (move.Type === MoveType.CircularCW || move.Type === MoveType.CircularCCW)
          ? `L = ${fmt(readout.moveLength)}; R = ${fmt(move.R)}`
          : `L = ${fmt(readout.moveLength)}`,
      f: fStr,
      s: sStr,
    };
  }

  if (mode === 'dtg') {
    return {
      x: `ΔX = ${fmt(readout.distanceToGo.X)}`,
      y: `ΔY = ${fmt(readout.distanceToGo.Y)}`,
      z: `ΔZ = ${fmt(readout.distanceToGo.Z)}`,
      lr: `DTG = ${fmt(readout.distanceToGo.length)}`,
      f: fStr,
      s: sStr,
    };
  }

  return {
    x: `X = ${fmt(readout.current.X)}`,
    y: `Y = ${fmt(readout.current.Y)}`,
    z: `Z = ${fmt(readout.current.Z)}`,
    lr:
      move && (move.Type === MoveType.CircularCW || move.Type === MoveType.CircularCCW)
        ? `L = ${fmt(readout.moveLength)}; R = ${fmt(move.R)}`
        : `L = ${fmt(readout.moveLength)}`,
    f: fStr,
    s: sStr,
  };
}

type CamPresetId = 0 | 1 | 2 | 3 | 4 | 5 | 6;

const CAM_PRESETS: { id: CamPresetId; label: string; view: CameraView }[] = [
  { id: 0, label: 'ISO1', view: CameraView.XYZ },
  { id: 1, label: 'ISO2', view: CameraView.xYZ },
  { id: 2, label: 'ISO3', view: CameraView.xyZ },
  { id: 3, label: 'ISO4', view: CameraView.XyZ },
  { id: 4, label: 'XY', view: CameraView.XY },
  { id: 5, label: 'XZ', view: CameraView.XZ },
  { id: 6, label: 'YZ', view: CameraView.YZ },
];

export function App() {
  const machine = useMemo(() => new ncMachine(), []);
  const view = useMemo(() => new ncView(new ncViewOptions()), []);

  const [fileName, setFileName] = useState('2DEX1.NC');
  const [gcodeText, setGcodeText] = useState(SAMPLE_2DEX1);
  const [stylingEnabled, setStylingEnabled] = useState(true);
  const [camId, setCamId] = useState<CamPresetId>(0);
  const [hideRapids, setHideRapids] = useState(false);
  const [hideAxis, setHideAxis] = useState(false);

  const [currentLine, setCurrentLine] = useState<number>(0);
  const [currentCol, setCurrentCol] = useState<number>(1);
  const [trackIndex, setTrackIndex] = useState<number>(0);
  const [moveCount, setMoveCount] = useState<number>(0);
  const [readout, setReadout] = useState<CoordinateReadouts>(EMPTY_READOUT);
  const [droMode, setDroMode] = useState<DroMode>('current');
  const [renderVersion, setRenderVersion] = useState<number>(0);
  const [docVersion, setDocVersion] = useState<number>(0);
  const [scrollNonce, setScrollNonce] = useState<number>(0);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [splitPercent, setSplitPercent] = useState<number>(38);
  const [droSidebarWidth, setDroSidebarWidth] = useState<number>(260);
  const [droVerticalPercent, setDroVerticalPercent] = useState<number>(62);
  const [selectedToolNb, setSelectedToolNb] = useState<number | null>(null);
  const [selectedDCode, setSelectedDCode] = useState<number | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [isWatchingFile, setIsWatchingFile] = useState<boolean>(false);
  const showWebEditor = useMemo(() => !isEmbeddedNppMode(), []);

  const jobRef = useRef<ncJob>(new ncJob());
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const workspaceRef = useRef<HTMLElement | null>(null);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const droSidebarRef = useRef<HTMLElement | null>(null);
  const trackIndexRef = useRef<number>(0);
  const moveProgressRef = useRef<number>(0);
  const playbackSpeedRef = useRef<number>(1);
  const lastPlottedTextRef = useRef<string>('');
  const arcCacheRef = useRef<Map<string, ncMove[]>>(new Map());
  const watchedHandleRef = useRef<WatchableFileHandle | null>(null);
  const watchedLastModifiedRef = useRef<number>(0);
  const suppressNppEchoRef = useRef<boolean>(false);

  useEffect(() => {
    trackIndexRef.current = trackIndex;
  }, [trackIndex]);

  useEffect(() => {
    playbackSpeedRef.current = playbackSpeed;
  }, [playbackSpeed]);

  const selectMoveById = useCallback(
    (selId: number, progressInMove = 1) => {
      const moves = jobRef.current.MoveList;
      if (selId >= 0 && selId < moves.length) {
        const sel = moves[selId];
        const clampedProg = Math.max(0, Math.min(1, progressInMove));
        setCurrentLine(sel.Line >= 0 ? sel.Line : 0);
        setCurrentCol(1);
        setTrackIndex(selId);
        trackIndexRef.current = selId;
        moveProgressRef.current = clampedProg;

        const nextReadout = computeCoordinateReadouts(moves, selId, clampedProg, arcCacheRef.current);
        setReadout(nextReadout);
        view.setToolPosition([nextReadout.current.X, nextReadout.current.Y, nextReadout.current.Z], false);
        view.selectMove(sel);
        setRenderVersion((v) => v + 1);
      } else {
        moveProgressRef.current = 0;
        setTrackIndex(0);
        trackIndexRef.current = 0;
        setReadout(EMPTY_READOUT);
        view.setToolPosition(null, false);
        view.selectMove(new ncMove());
        setRenderVersion((v) => v + 1);
      }
    },
    [view]
  );

  const selectMoveByLine = useCallback(
    (line: number) => {
      const moves = jobRef.current.MoveList;
      const currentSel = moves.find((x) => x.MoveGuid === view.SelGuid);
      if (currentSel && currentSel.Line === line) {
        const nextReadout = computeCoordinateReadouts(
          moves,
          trackIndexRef.current,
          moveProgressRef.current,
          arcCacheRef.current
        );
        setReadout(nextReadout);
        return;
      }

      const selId = moves.findIndex((x) => x.Line === line);
      if (selId >= 0 && selId < moves.length) {
        const sel = moves[selId];
        trackIndexRef.current = selId;
        moveProgressRef.current = 1;
        setTrackIndex(selId);
        const nextReadout = computeCoordinateReadouts(moves, selId, 1, arcCacheRef.current);
        setReadout(nextReadout);
        view.setToolPosition([nextReadout.current.X, nextReadout.current.Y, nextReadout.current.Z], false);
        view.selectMove(sel);
        setRenderVersion((v) => v + 1);
      }
    },
    [view]
  );

  const applyViewOptions = useCallback(
    (nextCamId: CamPresetId, nextHideRapids: boolean, nextHideAxis: boolean, reloadJob = false) => {
      const opts = new ncViewOptions();
      const preset = CAM_PRESETS.find((c) => c.id === nextCamId) ?? CAM_PRESETS[0];
      opts.DefaultView = preset.view;
      opts.HideRapids = nextHideRapids;
      opts.HideAxis = nextHideAxis;
      view.updateViewOpts(opts);
      if (reloadJob) {
        view.loadJob(jobRef.current);
      }
      view.recenter();
      setRenderVersion((v) => v + 1);
    },
    [view]
  );

  const plotCode = useCallback(
    (
      textToPlot: string,
      nameToPlot: string,
      targetCamId: CamPresetId = camId,
      preferredLine?: number
    ) => {
      setIsProcessing(true);
      arcCacheRef.current.clear();

      const job = new ncJob();
      job.FileName = nameToPlot;
      job.Text = textToPlot;
      job.process(machine);
      jobRef.current = job;
      lastPlottedTextRef.current = textToPlot;

      const opts = new ncViewOptions();
      const preset = CAM_PRESETS.find((c) => c.id === targetCamId) ?? CAM_PRESETS[0];
      opts.DefaultView = preset.view;
      opts.HideRapids = hideRapids;
      opts.HideAxis = hideAxis;

      view.updateViewOpts(opts);
      view.loadJob(job);
      view.recenter();

      setMoveCount(job.MoveList.length);
      if (job.MoveList.length > 0) {
        const targetLine = preferredLine ?? currentLine;
        const byLine = preferredLine === 0 ? 0 : job.MoveList.findIndex((m) => m.Line === targetLine);
        const initialId = byLine >= 0 ? byLine : 0;
        const initialProgress = initialId === 0 ? 0 : 1;
        const sel = job.MoveList[initialId];
        const nextReadout = computeCoordinateReadouts(
          job.MoveList,
          initialId,
          initialProgress,
          arcCacheRef.current
        );
        view.setToolPosition([nextReadout.current.X, nextReadout.current.Y, nextReadout.current.Z], false);
        view.selectMove(sel);
        setTrackIndex(initialId);
        trackIndexRef.current = initialId;
        moveProgressRef.current = initialProgress;
        setCurrentLine(sel.Line >= 0 ? sel.Line : 0);
        setCurrentCol(1);
        setReadout(nextReadout);
      } else {
        view.setToolPosition(null, false);
        view.selectMove(new ncMove());
        setTrackIndex(0);
        trackIndexRef.current = 0;
        moveProgressRef.current = 0;
        setCurrentLine(0);
        setCurrentCol(1);
        setReadout(EMPTY_READOUT);
      }
      setSelectedToolNb(null);
      setSelectedDCode(null);
      setIsProcessing(false);
      setRenderVersion((v) => v + 1);
    },
    [camId, currentLine, hideAxis, hideRapids, machine, view]
  );

  useEffect(() => {
    view.onMoveSelected = (guid) => {
      setIsPlaying(false);
      if (!guid) {
        selectMoveById(-1);
        return;
      }
      const selId = jobRef.current.MoveList.findIndex((x) => x.MoveGuid === guid);
      selectMoveById(selId, 1);
    };
  }, [selectMoveById, view]);

  useEffect(() => {
    if (!isPlaying) return;
    const moves = jobRef.current.MoveList;
    if (moves.length === 0) {
      setIsPlaying(false);
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();
    let lastHudUpdate = lastTime;

    const tick = (now: number) => {
      const dtSec = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      const prevIdx = trackIndexRef.current;
      const next = advancePlayback(
        moves,
        {
          moveIndex: prevIdx,
          progress: moveProgressRef.current,
          finished: false,
        },
        dtSec,
        playbackSpeedRef.current
      );

      trackIndexRef.current = next.moveIndex;
      moveProgressRef.current = next.progress;

      const nextReadout = computeCoordinateReadouts(
        moves,
        next.moveIndex,
        next.progress,
        arcCacheRef.current
      );

      view.setToolPosition(
        [nextReadout.current.X, nextReadout.current.Y, nextReadout.current.Z],
        next.moveIndex === prevIdx
      );

      if (next.moveIndex !== prevIdx) {
        const sel = moves[next.moveIndex];
        view.selectMove(sel);
        setTrackIndex(next.moveIndex);
        setCurrentLine(sel.Line >= 0 ? sel.Line : 0);
        setCurrentCol(1);
        setReadout(nextReadout);
        lastHudUpdate = now;
      } else if (now - lastHudUpdate >= 66 || next.finished) {
        setReadout(nextReadout);
        lastHudUpdate = now;
      }

      if (next.finished) {
        setTrackIndex(next.moveIndex);
        setIsPlaying(false);
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, view]);

  const handleTogglePlay = () => {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (gcodeText !== lastPlottedTextRef.current) {
      plotCode(gcodeText, fileName, camId, 0);
    }
    const moves = jobRef.current.MoveList;
    if (moves.length <= 1) return;
    if (trackIndexRef.current >= moves.length - 1 && moveProgressRef.current >= 1 - 1e-6) {
      selectMoveById(0, 0);
    }
    setIsPlaying(true);
  };

  const handleRestart = () => {
    setIsPlaying(false);
    if (jobRef.current.MoveList.length > 0) {
      selectMoveById(0, 0);
    }
  };

  useEffect(() => {
    plotCode(SAMPLE_2DEX1, '2DEX1.NC', 0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCamChange = (id: CamPresetId) => {
    setCamId(id);
    applyViewOptions(id, hideRapids, hideAxis, false);
  };

  const handleToggleRapids = () => {
    const next = !hideRapids;
    setHideRapids(next);
    applyViewOptions(camId, next, hideAxis, true);
    if (trackIndex >= 0 && trackIndex < jobRef.current.MoveList.length) {
      view.selectMove(jobRef.current.MoveList[trackIndex]);
    }
  };

  const handleToggleAxis = () => {
    const next = !hideAxis;
    setHideAxis(next);
    applyViewOptions(camId, hideRapids, next, true);
    if (trackIndex >= 0 && trackIndex < jobRef.current.MoveList.length) {
      view.selectMove(jobRef.current.MoveList[trackIndex]);
    }
  };

  const loadOpenedFile = useCallback(
    (file: File) => {
      watchedHandleRef.current = null;
      watchedLastModifiedRef.current = 0;
      setIsWatchingFile(false);
      const reader = new FileReader();
      reader.onload = () => {
        setIsPlaying(false);
        const content = typeof reader.result === 'string' ? reader.result : '';
        setFileName(file.name);
        setGcodeText(content);
        setDocVersion((v) => v + 1);
        plotCode(content, file.name, camId, 0);
      };
      reader.readAsText(file);
    },
    [camId, plotCode]
  );

  const handleOpenFileClick = useCallback(async () => {
    const pickerWin = window as PickerWindow;
    if (typeof pickerWin.showOpenFilePicker === 'function') {
      try {
        const handles = await pickerWin.showOpenFilePicker({
          multiple: false,
          excludeAcceptAllOption: false,
          types: [
            {
              description: 'G-code / NC Files',
              accept: {
                'text/plain': ['.nc', '.cnc', '.gcode', '.ngc', '.tap', '.txt', '.mpf', '.spf'],
              },
            },
          ],
        });
        const handle = handles?.[0];
        if (!handle) return;
        const file = await handle.getFile();
        const content = await file.text();
        watchedHandleRef.current = handle;
        watchedLastModifiedRef.current = file.lastModified;
        setIsWatchingFile(true);
        setIsPlaying(false);
        setFileName(file.name);
        setGcodeText(content);
        setDocVersion((v) => v + 1);
        plotCode(content, file.name, camId, 0);
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        // Cross-origin iframes (SecurityError) or blocked pickers fall back to <input type="file">
      }
    }
    fileInputRef.current?.click();
  }, [camId, plotCode]);

  useEffect(() => {
    if (!isWatchingFile) return;
    let cancelled = false;
    const timer = window.setInterval(async () => {
      const handle = watchedHandleRef.current;
      if (!handle || cancelled) return;
      try {
        const file = await handle.getFile();
        if (cancelled) return;
        if (file.lastModified !== watchedLastModifiedRef.current) {
          watchedLastModifiedRef.current = file.lastModified;
          const nextContent = await file.text();
          if (cancelled) return;
          if (nextContent !== lastPlottedTextRef.current) {
            setIsPlaying(false);
            setFileName(file.name);
            setGcodeText(nextContent);
            setDocVersion((v) => v + 1);
            plotCode(nextContent, file.name, camId);
          }
        }
      } catch {
        // Ignore transient file lock while Notepad++ is saving
      }
    }, 600);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [camId, isWatchingFile, plotCode]);

  const handleFileOpen = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    loadOpenedFile(file);
    e.target.value = '';
  };

  const handleSampleChange = (sampleKey: string) => {
    watchedHandleRef.current = null;
    watchedLastModifiedRef.current = 0;
    setIsWatchingFile(false);
    setIsPlaying(false);
    if (sampleKey === '2DEX1.NC') {
      setFileName('2DEX1.NC');
      setGcodeText(SAMPLE_2DEX1);
      setDocVersion((v) => v + 1);
      plotCode(SAMPLE_2DEX1, '2DEX1.NC', camId, 0);
    } else if (sampleKey === '3D_MILL_SUB.NC') {
      setFileName('3D_MILL_SUB.NC');
      setGcodeText(SAMPLE_3D_MULTI_TOOL);
      setDocVersion((v) => v + 1);
      plotCode(SAMPLE_3D_MULTI_TOOL, '3D_MILL_SUB.NC', camId, 0);
    }
  };

  const startSplitterDrag = (e: React.MouseEvent) => {
    e.preventDefault();
    const onMove = (ev: MouseEvent) => {
      const container = splitContainerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const pct = ((ev.clientX - rect.left) / rect.width) * 100;
      setSplitPercent(Math.min(75, Math.max(20, pct)));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startDroSplitterDrag = (e: React.MouseEvent) => {
    e.preventDefault();
    const onMove = (ev: MouseEvent) => {
      const ws = workspaceRef.current;
      if (!ws) return;
      const rect = ws.getBoundingClientRect();
      const maxAllowed = Math.min(520, Math.max(220, rect.width - 440));
      const nextWidth = rect.right - ev.clientX;
      setDroSidebarWidth(Math.round(Math.min(maxAllowed, Math.max(185, nextWidth))));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startToolsSplitterDrag = (e: React.MouseEvent) => {
    e.preventDefault();
    const onMove = (ev: MouseEvent) => {
      const sidebar = droSidebarRef.current;
      if (!sidebar) return;
      const rect = sidebar.getBoundingClientRect();
      if (rect.height <= 0) return;
      const pct = ((ev.clientY - rect.top) / rect.height) * 100;
      setDroVerticalPercent(Math.round(Math.min(82, Math.max(28, pct))));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleSelectTool = useCallback(
    (tool: ToolInfo) => {
      setIsPlaying(false);
      if (gcodeText !== lastPlottedTextRef.current) {
        plotCode(gcodeText, fileName, camId, tool.firstLine);
      }

      let targetLine = tool.firstLine;
      if (tool.occurrences.length > 1) {
        const curOccIdx = tool.occurrences.findIndex((o) => o.line === currentLine);
        if (curOccIdx >= 0) {
          const nextOcc = tool.occurrences[(curOccIdx + 1) % tool.occurrences.length];
          targetLine = nextOcc.line;
        }
      }

      setSelectedToolNb(tool.toolNumber);
      setSelectedDCode(null);
      setCurrentLine(targetLine);
      setCurrentCol(1);
      setScrollNonce((n) => n + 1);

      const moves = jobRef.current.MoveList;
      if (moves.length > 0) {
        let targetMoveIdx = moves.findIndex(
          (m) => m.ToolNb === tool.toolNumber && m.Line >= targetLine
        );
        if (targetMoveIdx < 0) {
          targetMoveIdx = moves.findIndex((m) => m.ToolNb === tool.toolNumber);
        }
        if (targetMoveIdx >= 0) {
          const sel = moves[targetMoveIdx];
          trackIndexRef.current = targetMoveIdx;
          moveProgressRef.current = 0;
          setTrackIndex(targetMoveIdx);
          const nextReadout = computeCoordinateReadouts(moves, targetMoveIdx, 0, arcCacheRef.current);
          setReadout(nextReadout);
          view.setToolPosition(
            [nextReadout.current.X, nextReadout.current.Y, nextReadout.current.Z],
            false
          );
          view.selectMove(sel);
          setRenderVersion((v) => v + 1);
        }
      }
    },
    [camId, currentLine, fileName, gcodeText, plotCode, view]
  );

  const handleSelectDCode = useCallback(
    (dInfo: DOffsetInfo) => {
      setIsPlaying(false);
      if (gcodeText !== lastPlottedTextRef.current) {
        plotCode(gcodeText, fileName, camId, dInfo.firstLine);
      }

      let targetLine = dInfo.firstLine;
      if (dInfo.occurrences.length > 1) {
        const curOccIdx = dInfo.occurrences.findIndex((o) => o.line === currentLine);
        if (curOccIdx >= 0) {
          const nextOcc = dInfo.occurrences[(curOccIdx + 1) % dInfo.occurrences.length];
          targetLine = nextOcc.line;
        }
      }

      setSelectedDCode(dInfo.dNumber);
      setSelectedToolNb(null);
      setCurrentLine(targetLine);
      setCurrentCol(1);
      setScrollNonce((n) => n + 1);

      const moves = jobRef.current.MoveList;
      if (moves.length > 0) {
        let targetMoveIdx = moves.findIndex(
          (m) => m.DOffset === dInfo.dNumber && m.Line >= targetLine
        );
        if (targetMoveIdx < 0) {
          targetMoveIdx = moves.findIndex((m) => m.DOffset === dInfo.dNumber);
        }
        if (targetMoveIdx >= 0) {
          const sel = moves[targetMoveIdx];
          trackIndexRef.current = targetMoveIdx;
          moveProgressRef.current = 0;
          setTrackIndex(targetMoveIdx);
          const nextReadout = computeCoordinateReadouts(moves, targetMoveIdx, 0, arcCacheRef.current);
          setReadout(nextReadout);
          view.setToolPosition(
            [nextReadout.current.X, nextReadout.current.Y, nextReadout.current.Z],
            false
          );
          view.selectMove(sel);
          setRenderVersion((v) => v + 1);
        }
      }
    },
    [camId, currentLine, fileName, gcodeText, plotCode, view]
  );

  const toolsInFile = useMemo(
    () => extractToolsFromGcode(gcodeText, jobRef.current.MoveList),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gcodeText, renderVersion]
  );

  const dCodesInFile = useMemo(
    () => extractDCodesFromGcode(gcodeText, jobRef.current.MoveList),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gcodeText, renderVersion]
  );

  const dCodeLines = useMemo(() => {
    const lineSet = new Set<number>();
    for (const d of dCodesInFile) {
      for (const occ of d.occurrences) {
        lineSet.add(occ.line);
      }
    }
    return lineSet;
  }, [dCodesInFile]);

  const nppMessageHandlerRef = useRef<(raw: unknown) => void>(() => {});
  nppMessageHandlerRef.current = (raw: unknown) => {
    const msg = parseNppIncomingMessage(raw);
    if (!msg) return;
    if (msg.type === 'ncnetic:loadDocument') {
      const nextName = msg.fileName || fileName;
      watchedHandleRef.current = null;
      watchedLastModifiedRef.current = 0;
      setIsWatchingFile(false);
      setIsPlaying(false);
      setFileName(nextName);
      setGcodeText(msg.text);
      setDocVersion((v) => v + 1);
      suppressNppEchoRef.current = true;
      plotCode(msg.text, nextName, camId, msg.cursorLine ?? 0);
    } else if (msg.type === 'ncnetic:cursorLine') {
      setIsPlaying(false);
      suppressNppEchoRef.current = true;
      setCurrentLine(msg.line);
      setCurrentCol(1);
      selectMoveByLine(msg.line);
    }
  };

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      nppMessageHandlerRef.current(event.data);
    };
    window.addEventListener('message', onMessage);
    const webview = getWebView2Bridge();
    webview?.addEventListener?.('message', onMessage);
    postToNppHost({ type: 'ncnetic:ready' });
    return () => {
      window.removeEventListener('message', onMessage);
      webview?.removeEventListener?.('message', onMessage);
    };
  }, []);

  useEffect(() => {
    postToNppHost(buildDCodesPayload(dCodesInFile));
  }, [dCodesInFile]);

  useEffect(() => {
    if (suppressNppEchoRef.current) {
      suppressNppEchoRef.current = false;
      return;
    }
    postToNppHost({
      type: 'ncnetic:gotoLine',
      line: currentLine,
      toolNumber: readout.toolNumber,
      dOffset: readout.dOffset,
      isPlaying,
    });
  }, [currentLine, isPlaying, readout.dOffset, readout.toolNumber]);

  const totalLines = useMemo(() => gcodeText.split(/\r\n|\n|\r/).length, [gcodeText]);
  const activeMove =
    trackIndex >= 0 && trackIndex < jobRef.current.MoveList.length
      ? jobRef.current.MoveList[trackIndex]
      : undefined;
  const status = useMemo(
    () => formatStripFromReadout(readout, droMode, activeMove),
    [readout, droMode, activeMove]
  );

  return (
    <div
      className="npp-app"
      onDragOver={(e) => {
        e.preventDefault();
      }}
      onDrop={(e) => {
        e.preventDefault();
        const file = e.dataTransfer.files?.[0];
        if (file) {
          loadOpenedFile(file);
        }
      }}
    >
      {/* Top Plugin Toolbar */}
      <header className="npp-toolbar">
        <div className="npp-brand">
          <span className="npp-brand-icon" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <rect x="1" y="1" width="14" height="14" rx="2" fill="#2b2b2b" stroke="#666" />
              <path d="M3 11L7 4L10 9L13 5" stroke="#00ffff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <span className="npp-brand-title">NCnetic</span>
        </div>

        <div className="npp-toolbar-sep" />

        <button
          type="button"
          className="npp-btn npp-btn-primary"
          onClick={() => {
            setIsPlaying(false);
            plotCode(gcodeText, fileName, camId);
          }}
          title="Plot / Refresh toolpath from G-code"
        >
          Plot/Refresh
        </button>

        <label className="npp-check" title="Toggle G-code syntax coloring">
          <input
            type="checkbox"
            checked={stylingEnabled}
            onChange={(e) => setStylingEnabled(e.target.checked)}
          />
          <span>Styling</span>
        </label>

        <div className="npp-toolbar-sep" />

        <div className="npp-cam-group" role="group" aria-label="Camera views">
          {CAM_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={`npp-btn npp-cam-btn${camId === preset.id ? ' active' : ''}`}
              onClick={() => handleCamChange(preset.id)}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="npp-btn"
          onClick={() => {
            view.recenter();
            setRenderVersion((v) => v + 1);
          }}
          title="Recenter 3D view"
        >
          Recenter
        </button>

        <div className="npp-toolbar-sep" />

        <label className="npp-check">
          <input type="checkbox" checked={hideRapids} onChange={handleToggleRapids} />
          <span>Hide Rapids</span>
        </label>

        <label className="npp-check">
          <input type="checkbox" checked={hideAxis} onChange={handleToggleAxis} />
          <span>Hide Axis</span>
        </label>

        <div className="npp-toolbar-spacer" />

        <select
          className="npp-select"
          value={fileName === '2DEX1.NC' || fileName === '3D_MILL_SUB.NC' ? fileName : ''}
          onChange={(e) => {
            if (e.target.value) handleSampleChange(e.target.value);
          }}
          aria-label="Sample NC File"
        >
          {fileName !== '2DEX1.NC' && fileName !== '3D_MILL_SUB.NC' && (
            <option value="">{fileName}</option>
          )}
          <option value="2DEX1.NC">Sample: 2DEX1.NC</option>
          <option value="3D_MILL_SUB.NC">Sample: 3D_MILL_SUB.NC</option>
        </select>

        {isWatchingFile && (
          <button
            type="button"
            className="npp-btn npp-sync-pill"
            data-testid="npp-sync-pill"
            onClick={() => {
              watchedHandleRef.current = null;
              watchedLastModifiedRef.current = 0;
              setIsWatchingFile(false);
            }}
            title="Auto-reloading on disk save from Notepad++ (click to stop watching)"
          >
            ● Live Sync
          </button>
        )}

        <button
          type="button"
          className="npp-btn"
          onClick={handleOpenFileClick}
          title="Open a local NC/G-code file (auto-reloads on save in Chrome/Edge)"
        >
          Open NC...
        </button>
        <input
          ref={fileInputRef}
          type="file"
          style={{ display: 'none' }}
          onChange={handleFileOpen}
        />
      </header>

      {/* Main Split Workspace: Editor + NCnetic 3D Viewport + Resizable Right Coordinates Sidebar */}
      <main className="npp-workspace" ref={workspaceRef}>
        <div className="npp-main-panes" ref={splitContainerRef}>
          {showWebEditor && (
            <>
              <section className="npp-editor-pane" style={{ width: `${splitPercent}%` }}>
                <div className="npp-tab-bar">
                  <div className="npp-tab active">
                    <span className="npp-tab-dot" />
                    <span>{fileName}</span>
                  </div>
                </div>
                <CodeEditor
                  text={gcodeText}
                  onChange={(nextText) => {
                    setIsPlaying(false);
                    setGcodeText(nextText);
                  }}
                  currentLine={currentLine}
                  onLineChange={(line, col) => {
                    setIsPlaying(false);
                    setSelectedToolNb(null);
                    setSelectedDCode(null);
                    setCurrentLine(line);
                    setCurrentCol(col);
                    selectMoveByLine(line);
                  }}
                  stylingEnabled={stylingEnabled}
                  lexer={machine.Lexer}
                  isPlaying={isPlaying}
                  docVersion={docVersion}
                  scrollNonce={scrollNonce}
                  dCodeLines={dCodeLines}
                />
              </section>

              <div
                className="npp-splitter"
                role="separator"
                aria-orientation="vertical"
                aria-label="Resize editor and 3D viewport"
                onMouseDown={startSplitterDrag}
                title="Drag to resize panels"
              />
            </>
          )}

          <section
            className="npp-view-pane"
            style={{ width: showWebEditor ? `${100 - splitPercent}%` : '100%' }}
          >
            <div className="npp-dock-titlebar">
              <span>NCnetic</span>
              {moveCount > 0 && (
                <span className="npp-dock-tool-badge" data-testid="active-tool-badge">
                  T{readout.toolNumber}
                  {readout.dOffset !== null ? ` · D${readout.dOffset}` : ''}
                  {` · ${getMoveTypeLabel(readout.moveType)} · F${Math.round(readout.feedRate)}`}
                </span>
              )}
            </div>

            <div className="npp-status-strip">
              <div className="npp-strip-values">
                <span className="npp-strip-item">{status.x}</span>
                <span className="npp-strip-item">{status.y}</span>
                <span className="npp-strip-item">{status.z}</span>
                <span className="npp-strip-item">{status.lr}</span>
                <span className="npp-strip-item">{status.f}</span>
                <span className="npp-strip-item">{status.s}</span>
              </div>
            </div>

            <div className="npp-viewport-stage">
              <Viewport3D view={view} version={renderVersion} />
            </div>

            <div className="npp-progress-bar">
              <div
                className="npp-progress-fill"
                style={{
                  width: isProcessing
                    ? '50%'
                    : moveCount > 1
                      ? `${Math.round((trackIndex / (moveCount - 1)) * 100)}%`
                      : '100%',
                }}
              />
            </div>

            <div className="npp-trackbar-wrap">
              <div className="npp-playback-controls">
                <button
                  type="button"
                  className="npp-btn npp-play-btn"
                  onClick={handleRestart}
                  disabled={moveCount === 0}
                  title="Restart from beginning"
                  aria-label="Restart from beginning"
                >
                  ⏮
                </button>
                <button
                  type="button"
                  className={`npp-btn npp-play-btn${isPlaying ? ' playing' : ''}`}
                  onClick={handleTogglePlay}
                  disabled={moveCount <= 1}
                  title={isPlaying ? 'Pause toolpath animation' : 'Play toolpath animation at G-code feed'}
                >
                  {isPlaying ? '⏸ Pause' : '▶ Play'}
                </button>
                <label className="npp-speed-control" title="Feed-rate speed multiplier (1x = G-code F speed)">
                  <span>Speed</span>
                  <input
                    type="range"
                    className="npp-speed-slider"
                    min={0.25}
                    max={16}
                    step={0.25}
                    value={playbackSpeed}
                    onChange={(e) => setPlaybackSpeed(parseFloat(e.target.value))}
                    aria-label="Animation speed"
                  />
                  <span className="npp-speed-value">{playbackSpeed.toFixed(2).replace(/\.00$/, '')}x</span>
                </label>
              </div>

              <input
                type="range"
                className="npp-trackbar"
                min={0}
                max={Math.max(0, moveCount - 1)}
                value={Math.min(trackIndex, Math.max(0, moveCount - 1))}
                disabled={moveCount === 0}
                onChange={(e) => {
                  setIsPlaying(false);
                  const idx = parseInt(e.target.value, 10);
                  selectMoveById(idx, idx === 0 ? 0 : 1);
                }}
                aria-label="Toolpath move scrubber"
              />
            </div>
          </section>
        </div>

        <div
          className="npp-splitter npp-dro-splitter"
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize coordinates sidebar"
          data-testid="dro-splitter"
          onMouseDown={startDroSplitterDrag}
          onDoubleClick={() => setDroSidebarWidth(260)}
          title="Drag to resize coordinates sidebar (double-click to reset)"
        />

        <aside
          ref={droSidebarRef}
          className="npp-dro-sidebar"
          style={{ width: `${droSidebarWidth}px` }}
          aria-label="Coordinates and tools sidebar"
          data-testid="dro-sidebar"
        >
          <div
            className="npp-dro-top-section"
            style={{ height: `${droVerticalPercent}%` }}
            data-testid="dro-top-section"
          >
            <div className="npp-dock-titlebar">
              <span>Coordinates (DRO)</span>
              <span className="npp-dro-titlebar-pills">
                {readout.dOffset !== null && (
                  <span className="npp-dro-dcode-pill" data-testid="dro-dcode-pill">
                    D{readout.dOffset}
                  </span>
                )}
                <span className="npp-dro-tool-pill">T{readout.toolNumber}</span>
              </span>
            </div>

            <div className="npp-dro-sidebar-body">
              <button
                type="button"
                className={`npp-dro-set${droMode === 'current' ? ' active' : ''}`}
                onClick={() => setDroMode('current')}
                aria-pressed={droMode === 'current'}
              >
                <div className="npp-dro-set-title">
                  <span>1. Current (Tool Coords)</span>
                  <span className="npp-dro-set-tag">{getMoveTypeLabel(readout.moveType)}</span>
                </div>
                <div className="npp-dro-axis-rows">
                  <div className="npp-dro-axis-row">
                    <span className="npp-dro-axis-label">X</span>
                    <span className="npp-dro-axis-val">{fmt(readout.current.X)}</span>
                  </div>
                  <div className="npp-dro-axis-row">
                    <span className="npp-dro-axis-label">Y</span>
                    <span className="npp-dro-axis-val">{fmt(readout.current.Y)}</span>
                  </div>
                  <div className="npp-dro-axis-row">
                    <span className="npp-dro-axis-label">Z</span>
                    <span className="npp-dro-axis-val">{fmt(readout.current.Z)}</span>
                  </div>
                </div>
              </button>

              <button
                type="button"
                className={`npp-dro-set${droMode === 'buffer' ? ' active' : ''}`}
                onClick={() => setDroMode('buffer')}
                aria-pressed={droMode === 'buffer'}
              >
                <div className="npp-dro-set-title">
                  <span>2. Buffer (Next Go-To)</span>
                  <span className="npp-dro-set-tag">TARGET</span>
                </div>
                <div className="npp-dro-axis-rows">
                  <div className="npp-dro-axis-row">
                    <span className="npp-dro-axis-label">X</span>
                    <span className="npp-dro-axis-val">{fmt(readout.buffer.X)}</span>
                  </div>
                  <div className="npp-dro-axis-row">
                    <span className="npp-dro-axis-label">Y</span>
                    <span className="npp-dro-axis-val">{fmt(readout.buffer.Y)}</span>
                  </div>
                  <div className="npp-dro-axis-row">
                    <span className="npp-dro-axis-label">Z</span>
                    <span className="npp-dro-axis-val">{fmt(readout.buffer.Z)}</span>
                  </div>
                </div>
              </button>

              <button
                type="button"
                className={`npp-dro-set${droMode === 'dtg' ? ' active' : ''}`}
                onClick={() => setDroMode('dtg')}
                aria-pressed={droMode === 'dtg'}
              >
                <div className="npp-dro-set-title">
                  <span>3. Distance to Go</span>
                  <span className="npp-dro-set-tag">L {fmt(readout.distanceToGo.length)}</span>
                </div>
                <div className="npp-dro-axis-rows">
                  <div className="npp-dro-axis-row">
                    <span className="npp-dro-axis-label">ΔX</span>
                    <span className="npp-dro-axis-val">{fmt(readout.distanceToGo.X)}</span>
                  </div>
                  <div className="npp-dro-axis-row">
                    <span className="npp-dro-axis-label">ΔY</span>
                    <span className="npp-dro-axis-val">{fmt(readout.distanceToGo.Y)}</span>
                  </div>
                  <div className="npp-dro-axis-row">
                    <span className="npp-dro-axis-label">ΔZ</span>
                    <span className="npp-dro-axis-val">{fmt(readout.distanceToGo.Z)}</span>
                  </div>
                  <div className="npp-dro-axis-row npp-dro-axis-row-total">
                    <span className="npp-dro-axis-label">Dist</span>
                    <span className="npp-dro-axis-val">{fmt(readout.distanceToGo.length)}</span>
                  </div>
                </div>
              </button>

              <div className="npp-dro-meta-box">
                <div className="npp-dro-meta-title">Active State</div>
                <div className="npp-dro-meta-row">
                  <span>Tool</span>
                  <span>T{readout.toolNumber}</span>
                </div>
                <div className="npp-dro-meta-row">
                  <span>D Code</span>
                  <span className={readout.dOffset !== null ? 'npp-dro-meta-dcode' : undefined}>
                    {readout.dOffset !== null ? `D${readout.dOffset}` : '—'}
                  </span>
                </div>
                <div className="npp-dro-meta-row">
                  <span>Feed</span>
                  <span>{fmt(readout.feedRate)}</span>
                </div>
                <div className="npp-dro-meta-row">
                  <span>Spindle</span>
                  <span>{fmt(readout.spindleSpeed)}</span>
                </div>
                <div className="npp-dro-meta-row">
                  <span>Move</span>
                  <span>
                    {moveCount > 0 ? `${trackIndex + 1} / ${moveCount}` : '0 / 0'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div
            className="npp-dro-hsplitter"
            role="separator"
            aria-orientation="horizontal"
            aria-label="Resize coordinates and tools sections"
            data-testid="tools-splitter"
            onMouseDown={startToolsSplitterDrag}
            onDoubleClick={() => setDroVerticalPercent(62)}
            title="Drag to resize Coordinates and Tools sections (double-click to reset)"
          />

          <section
            className="npp-tools-bottom-section"
            aria-label="Tools and D codes in open file"
            data-testid="tools-section"
          >
            <div className="npp-dock-titlebar npp-tools-titlebar">
              <span>Tools &amp; D Codes</span>
              <span className="npp-dro-titlebar-pills">
                {dCodesInFile.length > 0 && (
                  <span
                    className="npp-dro-dcode-pill"
                    data-testid="dcodes-count"
                    title={`${dCodesInFile.length} D offset code(s)`}
                  >
                    D:{dCodesInFile.length}
                  </span>
                )}
                <span className="npp-dro-tool-pill" data-testid="tools-count">
                  {toolsInFile.length}
                </span>
              </span>
            </div>

            <div className="npp-tools-list" data-testid="tools-list">
              {toolsInFile.length === 0 ? (
                <div className="npp-tools-empty">
                  No tool calls (T#) found in file
                </div>
              ) : (
                toolsInFile.map((tool) => {
                  const isActive =
                    selectedToolNb === tool.toolNumber ||
                    (selectedToolNb === null &&
                      selectedDCode === null &&
                      moveCount > 0 &&
                      readout.toolNumber === tool.toolNumber);
                  const occCount = tool.occurrences.length;
                  const activeOcc = tool.occurrences.find((o) => o.line === currentLine);
                  const displayedLine = (activeOcc ? activeOcc.line : tool.firstLine) + 1;
                  return (
                    <button
                      key={tool.toolNumber}
                      type="button"
                      className={`npp-tool-item${isActive ? ' active' : ''}`}
                      onClick={() => handleSelectTool(tool)}
                      aria-pressed={isActive}
                      title={`Jump to ${tool.label} at line ${tool.firstLine + 1}${tool.description ? ` — ${tool.description}` : ''}`}
                    >
                      <div className="npp-tool-item-top">
                        <span className="npp-tool-identity">
                          <span
                            className="npp-tool-swatch"
                            style={{ backgroundColor: tool.colorCss }}
                            aria-hidden="true"
                          />
                          <span className="npp-tool-code">{tool.label}</span>
                          {occCount > 1 && (
                            <span className="npp-tool-occ" title={`Referenced ${occCount} times (click to cycle)`}>
                              ×{occCount}
                            </span>
                          )}
                          {tool.dCodes.map((dNb) => (
                            <span key={dNb} className="npp-dcode-mini-pill">
                              D{dNb}
                            </span>
                          ))}
                        </span>
                        <span className="npp-tool-line">Ln {displayedLine}</span>
                      </div>
                      {(tool.description || tool.moveCount > 0) && (
                        <div className="npp-tool-item-sub">
                          <span className="npp-tool-desc">
                            {tool.description || `Tool ${tool.toolNumber}`}
                          </span>
                          {tool.moveCount > 0 && (
                            <span className="npp-tool-moves">{tool.moveCount} mv</span>
                          )}
                        </div>
                      )}
                    </button>
                  );
                })
              )}

              <div className="npp-dcodes-group" data-testid="dcodes-list">
                <div className="npp-dcodes-subheader">
                  <span>D Codes (Offset)</span>
                  <span className="npp-dcodes-subcount">{dCodesInFile.length}</span>
                </div>
                {dCodesInFile.length === 0 ? (
                  <div className="npp-tools-empty">
                    No D codes (D#) in file
                  </div>
                ) : (
                  dCodesInFile.map((dInfo) => {
                    const isActive =
                      selectedDCode === dInfo.dNumber ||
                      (selectedDCode === null &&
                        selectedToolNb === null &&
                        readout.dOffset === dInfo.dNumber);
                    const occCount = dInfo.occurrences.length;
                    const activeOcc = dInfo.occurrences.find((o) => o.line === currentLine);
                    const displayedLine = (activeOcc ? activeOcc.line : dInfo.firstLine) + 1;
                    const contextParts: string[] = [];
                    if (dInfo.compMode) contextParts.push(dInfo.compMode);
                    if (dInfo.toolNumber !== null) contextParts.push(`T${dInfo.toolNumber}`);
                    const contextLabel =
                      contextParts.length > 0 ? contextParts.join(' · ') : `Offset ${dInfo.dNumber}`;
                    return (
                      <button
                        key={dInfo.dNumber}
                        type="button"
                        className={`npp-tool-item npp-dcode-item${isActive ? ' active' : ''}`}
                        onClick={() => handleSelectDCode(dInfo)}
                        aria-pressed={isActive}
                        title={`Jump to ${dInfo.label} at line ${dInfo.firstLine + 1}`}
                      >
                        <div className="npp-tool-item-top">
                          <span className="npp-tool-identity">
                            <span className="npp-dcode-swatch" aria-hidden="true" />
                            <span className="npp-tool-code">{dInfo.label}</span>
                            {occCount > 1 && (
                              <span
                                className="npp-tool-occ"
                                title={`Referenced ${occCount} times (click to cycle)`}
                              >
                                ×{occCount}
                              </span>
                            )}
                          </span>
                          <span className="npp-tool-line">Ln {displayedLine}</span>
                        </div>
                        <div className="npp-tool-item-sub">
                          <span className="npp-tool-desc">{contextLabel}</span>
                          {dInfo.moveCount > 0 && (
                            <span className="npp-tool-moves">{dInfo.moveCount} mv</span>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </section>
        </aside>
      </main>

      {/* Bottom Notepad++ Status Bar */}
      <footer className="npp-bottom-bar">
        <span>Normal text file</span>
        <div className="npp-bottom-right">
          <span>length : {gcodeText.length.toLocaleString()}</span>
          <span>lines : {totalLines}</span>
          <span>Ln : {currentLine + 1}</span>
          <span>Col : {currentCol}</span>
          <span>Moves : {moveCount}</span>
        </div>
      </footer>
    </div>
  );
}

export default App;
