import { DOffsetInfo } from './tools';

export interface NppIncomingLoadDocument {
  type: 'ncnetic:loadDocument';
  fileName?: string;
  text: string;
  cursorLine?: number;
}

export interface NppIncomingCursorLine {
  type: 'ncnetic:cursorLine';
  line: number;
}

export type NppIncomingMessage = NppIncomingLoadDocument | NppIncomingCursorLine;

export interface NppOutgoingReady {
  type: 'ncnetic:ready';
}

export interface NppOutgoingGotoLine {
  type: 'ncnetic:gotoLine';
  line: number;
  toolNumber: number;
  dOffset: number | null;
  isPlaying: boolean;
}

export interface NppOutgoingDCodes {
  type: 'ncnetic:dCodes';
  lines: number[];
  codes: Array<{
    dNumber: number;
    label: string;
    lines: number[];
  }>;
}

export type NppOutgoingMessage = NppOutgoingReady | NppOutgoingGotoLine | NppOutgoingDCodes;

interface WebView2Bridge {
  postMessage?: (message: unknown) => void;
  addEventListener?: (type: 'message', listener: (event: MessageEvent) => void) => void;
  removeEventListener?: (type: 'message', listener: (event: MessageEvent) => void) => void;
}

interface ChromeWithWebView {
  webview?: WebView2Bridge;
}

export function getWebView2Bridge(): WebView2Bridge | undefined {
  if (typeof window === 'undefined') return undefined;
  const chromeObj = (window as unknown as { chrome?: ChromeWithWebView }).chrome;
  return chromeObj?.webview;
}

export function isEmbeddedNppMode(search = typeof window !== 'undefined' ? window.location.search : ''): boolean {
  const params = new URLSearchParams(search);
  return params.get('embedded') === '1' || Boolean(getWebView2Bridge());
}

export function parseNppIncomingMessage(raw: unknown): NppIncomingMessage | null {
  let data: unknown = raw;
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data);
    } catch {
      return null;
    }
  }
  if (!data || typeof data !== 'object') return null;
  const record = data as Record<string, unknown>;
  if (record.type === 'ncnetic:loadDocument' && typeof record.text === 'string') {
    return {
      type: 'ncnetic:loadDocument',
      fileName: typeof record.fileName === 'string' ? record.fileName : undefined,
      text: record.text,
      cursorLine: typeof record.cursorLine === 'number' && Number.isFinite(record.cursorLine)
        ? Math.max(0, Math.floor(record.cursorLine))
        : undefined,
    };
  }
  if (
    record.type === 'ncnetic:cursorLine' &&
    typeof record.line === 'number' &&
    Number.isFinite(record.line)
  ) {
    return {
      type: 'ncnetic:cursorLine',
      line: Math.max(0, Math.floor(record.line)),
    };
  }
  return null;
}

export function buildDCodesPayload(dCodes: DOffsetInfo[]): NppOutgoingDCodes {
  const lineSet = new Set<number>();
  const codes = dCodes.map((d) => {
    const uniqueLines = Array.from(new Set(d.occurrences.map((o) => o.line))).sort((a, b) => a - b);
    for (const ln of uniqueLines) {
      lineSet.add(ln);
    }
    return {
      dNumber: d.dNumber,
      label: d.label,
      lines: uniqueLines,
    };
  });
  return {
    type: 'ncnetic:dCodes',
    lines: Array.from(lineSet).sort((a, b) => a - b),
    codes,
  };
}

export function postToNppHost(message: NppOutgoingMessage): void {
  const webview = getWebView2Bridge();
  if (webview && typeof webview.postMessage === 'function') {
    webview.postMessage(message);
  }
}
