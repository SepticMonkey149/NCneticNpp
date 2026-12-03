import React, { useEffect, useMemo, useRef } from 'react';
import { ncLexer } from '../core/ncParser';
import { colorToCss } from '../core/util';

interface CodeEditorProps {
  text: string;
  onChange: (newText: string) => void;
  currentLine: number;
  onLineChange: (line: number, col: number) => void;
  stylingEnabled: boolean;
  lexer: ncLexer;
  isPlaying?: boolean;
  docVersion?: number;
  scrollNonce?: number;
  dCodeLines?: Set<number>;
}

const LINE_HEIGHT = 20;

export const CodeEditor: React.FC<CodeEditorProps> = ({
  text,
  onChange,
  currentLine,
  onLineChange,
  stylingEnabled,
  lexer,
  isPlaying = false,
  docVersion = 0,
  scrollNonce = 0,
  dCodeLines,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const highlightRef = useRef<HTMLDivElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);
  const prevScrollNonceRef = useRef<number>(scrollNonce);

  const lines = useMemo(() => text.split(/\r\n|\n|\r/), [text]);
  const linesRef = useRef<string[]>(lines);
  linesRef.current = lines;

  const styledLines = useMemo(() => {
    if (!stylingEnabled) return null;
    return lines.map((line) => {
      const spans = lexer.getLineStyleTable(line);
      return spans.map((sp) => {
        const entry =
          sp.styleId >= 0 && sp.styleId < lexer.LexerEntries.length
            ? lexer.LexerEntries[sp.styleId]
            : null;
        const isDCode =
          entry?.CmdName === 'D Offset' &&
          (sp.start === 0 || !/[A-Za-z]/.test(line[sp.start - 1]));
        return {
          text: line.slice(sp.start, sp.start + sp.length),
          color: entry ? colorToCss(entry.Color) : '#1a1a1a',
          bold: sp.styleId >= 0,
          isDCode,
        };
      });
    });
  }, [lines, stylingEnabled, lexer]);

  const syncScroll = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    if (highlightRef.current) {
      highlightRef.current.scrollTop = ta.scrollTop;
      highlightRef.current.scrollLeft = ta.scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = ta.scrollTop;
    }
  };

  const updateCursorPosition = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    const pos = ta.selectionStart ?? 0;
    const before = ta.value.slice(0, pos);
    const lineIdx = before.split(/\r\n|\n|\r/).length - 1;
    const lastNl = Math.max(before.lastIndexOf('\n'), before.lastIndexOf('\r'));
    const col = pos - (lastNl >= 0 ? lastNl + 1 : 0) + 1;
    onLineChange(lineIdx, col);
  };

  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.scrollTop = 0;
    ta.scrollLeft = 0;
    syncScroll();
  }, [docVersion]);

  useEffect(() => {
    const ta = textareaRef.current;
    const forceJump = scrollNonce !== prevScrollNonceRef.current;
    prevScrollNonceRef.current = scrollNonce;
    if (!ta || currentLine < 0) return;

    if (forceJump) {
      const curLines = linesRef.current;
      let charOffset = 0;
      for (let i = 0; i < currentLine && i < curLines.length; i++) {
        charOffset += curLines[i].length + 1;
      }
      ta.setSelectionRange(charOffset, charOffset);
    }

    const targetTop = currentLine * LINE_HEIGHT;
    const viewTop = ta.scrollTop;
    const viewHeight = ta.clientHeight;
    const margin = isPlaying ? Math.min(viewHeight * 0.3, LINE_HEIGHT * 4) : 0;

    if (
      forceJump ||
      targetTop < viewTop + margin ||
      targetTop + LINE_HEIGHT > viewTop + viewHeight - margin
    ) {
      ta.scrollTop = Math.max(0, targetTop - viewHeight / 2 + LINE_HEIGHT / 2);
      syncScroll();
    }
  }, [currentLine, isPlaying, docVersion, scrollNonce]);

  return (
    <div className="npp-editor-wrap">
      <div className="npp-gutter" ref={gutterRef}>
        {lines.map((_, idx) => {
          const hasD = dCodeLines?.has(idx) ?? false;
          return (
            <div
              key={idx}
              className={`npp-gutter-line${idx === currentLine ? ' active' : ''}${hasD ? ' has-dcode' : ''}`}
              title={hasD ? 'Line contains D offset code' : undefined}
              onClick={() => {
                onLineChange(idx, 1);
              }}
            >
              {idx + 1}
            </div>
          );
        })}
      </div>

      <div className="npp-code-area">
        <div className="npp-highlight-layer" ref={highlightRef} aria-hidden="true">
          {lines.map((line, idx) => (
            <div
              key={idx}
              className={`npp-code-line${idx === currentLine ? ' active' : ''}`}
            >
              {styledLines ? (
                styledLines[idx].length > 0 ? (
                  styledLines[idx].map((tok, tIdx) => (
                    <span
                      key={tIdx}
                      className={tok.isDCode ? 'npp-dcode-token' : undefined}
                      style={{
                        color: tok.isDCode ? undefined : tok.color,
                        fontWeight: tok.bold ? 700 : 400,
                      }}
                    >
                      {tok.text}
                    </span>
                  ))
                ) : (
                  <span>{'\u00A0'}</span>
                )
              ) : (
                <span>{line.length > 0 ? line : '\u00A0'}</span>
              )}
            </div>
          ))}
        </div>

        <textarea
          ref={textareaRef}
          className="npp-textarea"
          value={text}
          onChange={(e) => onChange(e.target.value)}
          onScroll={syncScroll}
          onClick={updateCursorPosition}
          onKeyUp={updateCursorPosition}
          spellCheck={false}
          wrap="off"
        />
      </div>
    </div>
  );
};
