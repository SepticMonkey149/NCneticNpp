import { ncMove } from './types';
import { RgbColor, colorToCss, rgb } from './util';

export interface ToolOccurrence {
  line: number;
  rawLine: string;
}

export interface ToolInfo {
  toolNumber: number;
  label: string;
  firstLine: number;
  occurrences: ToolOccurrence[];
  description: string;
  firstMoveIndex: number;
  moveCount: number;
  colorCss: string;
  dCodes: number[];
}

export interface DOffsetInfo {
  dNumber: number;
  label: string;
  firstLine: number;
  occurrences: ToolOccurrence[];
  compMode: string;
  toolNumber: number | null;
  firstMoveIndex: number;
  moveCount: number;
}

export const DEFAULT_TOOL_PALETTE: RgbColor[] = [
  rgb(0, 255, 255),
  rgb(255, 255, 0),
  rgb(255, 0, 255),
  rgb(255, 128, 0),
  rgb(128, 255, 0),
  rgb(0, 128, 255),
  rgb(0, 255, 128),
  rgb(0, 255, 0),
  rgb(255, 0, 0),
  rgb(0, 0, 255),
];

export function stripCommentsAndCapture(line: string): { code: string; comment: string } {
  const comments: string[] = [];

  // Strip bracket/paren comments (...) and <...>
  let stripped = line.replace(/[(<]([^()<>]*)[>)]/g, (_, inner: string) => {
    const trimmed = inner.trim();
    if (trimmed) comments.push(trimmed);
    return ' ';
  });

  // Strip inline ; or ' comments
  const semiOrQuote = stripped.search(/[;']/);
  if (semiOrQuote >= 0) {
    const trailing = stripped.slice(semiOrQuote + 1).trim();
    if (trailing) comments.push(trailing);
    stripped = stripped.slice(0, semiOrQuote);
  }

  return {
    code: stripped,
    comment: comments.join(' ').trim(),
  };
}

/**
 * Computes the same per-ToolNb color mapping as ncView.loadJob so tool swatches
 * in the sidebar match the 3D backplot colors.
 */
export function buildToolColorMap(
  moves: ncMove[],
  palette: RgbColor[] = DEFAULT_TOOL_PALETTE
): Map<number, RgbColor> {
  const colorTable = new Map<number, RgbColor>();
  if (moves.length === 0 || palette.length === 0) {
    return colorTable;
  }

  let curColorId = 0;
  let curNb = moves[0].ToolNb;
  colorTable.set(curNb, palette[curColorId]);
  curColorId++;

  for (const m of moves) {
    if (m.ToolNb !== curNb) {
      curNb = m.ToolNb;
      if (!colorTable.has(curNb)) {
        colorTable.set(curNb, palette[curColorId]);
        curColorId++;
        if (curColorId >= Math.min(9, palette.length)) {
          curColorId = 0;
        }
      }
    }
  }

  return colorTable;
}

/**
 * Extracts every unique D offset code (D20, D50, etc.) from G-code text in order
 * of appearance, ignoring comments, and links each D code to its moves & active tool.
 */
export function extractDCodesFromGcode(
  gcodeText: string,
  moves: ncMove[] = []
): DOffsetInfo[] {
  const lines = gcodeText.split(/\r\n|\n|\r/);
  const dMap = new Map<number, DOffsetInfo>();
  const orderedDCodes: DOffsetInfo[] = [];

  const moveCounts = new Map<number, number>();
  const firstMoveByD = new Map<number, number>();
  for (let i = 0; i < moves.length; i++) {
    const dNb = moves[i].DOffset;
    if (dNb === null || dNb === undefined) continue;
    moveCounts.set(dNb, (moveCounts.get(dNb) ?? 0) + 1);
    if (!firstMoveByD.has(dNb)) {
      firstMoveByD.set(dNb, i);
    }
  }

  const toolRegex = /(?:^|[^A-Za-z])T[ \t]*([0-9]+)/gi;
  const dRegex = /(?:^|[^A-Za-z])D[ \t]*([0-9]+)/gi;
  const compRegex = /(?:^|[^A-Za-z])G[ \t]*0?(4[012])(?:[^0-9]|$)/i;

  let currentTool: number | null = null;

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    const rawLine = lines[lineIdx];
    const { code } = stripCommentsAndCapture(rawLine);
    if (!code.trim()) continue;

    toolRegex.lastIndex = 0;
    let tMatch: RegExpExecArray | null;
    while ((tMatch = toolRegex.exec(code)) !== null) {
      const tNb = Number.parseInt(tMatch[1], 10);
      if (Number.isFinite(tNb)) {
        currentTool = tNb;
      }
    }

    const compMatch = compRegex.exec(code);
    const lineComp = compMatch ? `G${compMatch[1]}` : '';

    dRegex.lastIndex = 0;
    let dMatch: RegExpExecArray | null;
    while ((dMatch = dRegex.exec(code)) !== null) {
      const dNumber = Number.parseInt(dMatch[1], 10);
      if (!Number.isFinite(dNumber)) continue;

      let info = dMap.get(dNumber);
      if (!info) {
        info = {
          dNumber,
          label: `D${dNumber}`,
          firstLine: lineIdx,
          occurrences: [],
          compMode: lineComp,
          toolNumber: currentTool,
          firstMoveIndex: firstMoveByD.get(dNumber) ?? -1,
          moveCount: moveCounts.get(dNumber) ?? 0,
        };
        dMap.set(dNumber, info);
        orderedDCodes.push(info);
      } else {
        if (!info.compMode && lineComp) {
          info.compMode = lineComp;
        }
        if (info.toolNumber === null && currentTool !== null) {
          info.toolNumber = currentTool;
        }
      }

      if (!info.occurrences.some((o) => o.line === lineIdx)) {
        info.occurrences.push({ line: lineIdx, rawLine: rawLine.trim() });
      }
    }
  }

  return orderedDCodes;
}

/**
 * Extracts every unique tool call (T1, T10, T15, etc.) from G-code text in order of
 * appearance, ignoring comments, and links each tool to its moves, D codes, and color.
 */
export function extractToolsFromGcode(
  gcodeText: string,
  moves: ncMove[] = [],
  palette: RgbColor[] = DEFAULT_TOOL_PALETTE
): ToolInfo[] {
  const lines = gcodeText.split(/\r\n|\n|\r/);
  const toolMap = new Map<number, ToolInfo>();
  const orderedTools: ToolInfo[] = [];

  const colorMap = buildToolColorMap(moves, palette);

  const moveCounts = new Map<number, number>();
  const firstMoveByTool = new Map<number, number>();
  const dCodesByTool = new Map<number, number[]>();
  for (let i = 0; i < moves.length; i++) {
    const tNb = moves[i].ToolNb;
    moveCounts.set(tNb, (moveCounts.get(tNb) ?? 0) + 1);
    if (!firstMoveByTool.has(tNb)) {
      firstMoveByTool.set(tNb, i);
    }
    const dNb = moves[i].DOffset;
    if (dNb !== null && dNb !== undefined) {
      const list = dCodesByTool.get(tNb) ?? [];
      if (!list.includes(dNb)) {
        list.push(dNb);
        dCodesByTool.set(tNb, list);
      }
    }
  }

  const toolRegex = /(?:^|[^A-Za-z])T[ \t]*([0-9]+)/gi;
  const dRegex = /(?:^|[^A-Za-z])D[ \t]*([0-9]+)/gi;
  let activeToolNb: number | null = null;

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    const rawLine = lines[lineIdx];
    const { code, comment } = stripCommentsAndCapture(rawLine);
    if (!code.trim()) continue;

    toolRegex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = toolRegex.exec(code)) !== null) {
      const toolNumber = Number.parseInt(match[1], 10);
      if (!Number.isFinite(toolNumber)) continue;
      activeToolNb = toolNumber;

      let info = toolMap.get(toolNumber);
      if (!info) {
        const mappedColor = colorMap.get(toolNumber);
        const fallbackColor = palette[orderedTools.length % palette.length];
        info = {
          toolNumber,
          label: `T${toolNumber}`,
          firstLine: lineIdx,
          occurrences: [],
          description: comment,
          firstMoveIndex: firstMoveByTool.get(toolNumber) ?? -1,
          moveCount: moveCounts.get(toolNumber) ?? 0,
          colorCss: colorToCss(mappedColor ?? fallbackColor),
          dCodes: [...(dCodesByTool.get(toolNumber) ?? [])],
        };
        toolMap.set(toolNumber, info);
        orderedTools.push(info);
      } else if (!info.description && comment) {
        info.description = comment;
      }

      if (!info.occurrences.some((o) => o.line === lineIdx)) {
        info.occurrences.push({ line: lineIdx, rawLine: rawLine.trim() });
      }
    }

    if (activeToolNb !== null) {
      const activeTool = toolMap.get(activeToolNb);
      if (activeTool) {
        dRegex.lastIndex = 0;
        let dMatch: RegExpExecArray | null;
        while ((dMatch = dRegex.exec(code)) !== null) {
          const dNb = Number.parseInt(dMatch[1], 10);
          if (Number.isFinite(dNb) && !activeTool.dCodes.includes(dNb)) {
            activeTool.dCodes.push(dNb);
          }
        }
      }
    }
  }

  // Also include any tools present only in moves (if any) when not found in text
  for (const [toolNumber, firstMoveIdx] of firstMoveByTool.entries()) {
    if (toolNumber > 0 && !toolMap.has(toolNumber)) {
      const move = moves[firstMoveIdx];
      const mappedColor = colorMap.get(toolNumber) ?? palette[orderedTools.length % palette.length];
      const info: ToolInfo = {
        toolNumber,
        label: `T${toolNumber}`,
        firstLine: move.Line >= 0 ? move.Line : 0,
        occurrences: [{ line: move.Line >= 0 ? move.Line : 0, rawLine: `T${toolNumber}` }],
        description: '',
        firstMoveIndex: firstMoveIdx,
        moveCount: moveCounts.get(toolNumber) ?? 0,
        colorCss: colorToCss(mappedColor),
        dCodes: [...(dCodesByTool.get(toolNumber) ?? [])],
      };
      toolMap.set(toolNumber, info);
      orderedTools.push(info);
    }
  }

  return orderedTools;
}
