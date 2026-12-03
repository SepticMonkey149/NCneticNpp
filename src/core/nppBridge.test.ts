import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDCodesPayload,
  isEmbeddedNppMode,
  parseNppIncomingMessage,
} from './nppBridge';
import { extractDCodesFromGcode } from './tools';

test('parseNppIncomingMessage parses loadDocument and cursorLine payloads', () => {
  const loadMsg = parseNppIncomingMessage(
    JSON.stringify({
      type: 'ncnetic:loadDocument',
      fileName: 'PART1.NC',
      text: 'G00 X0 Y0\nM30',
      cursorLine: 1,
    })
  );
  assert.deepEqual(loadMsg, {
    type: 'ncnetic:loadDocument',
    fileName: 'PART1.NC',
    text: 'G00 X0 Y0\nM30',
    cursorLine: 1,
  });

  const cursorMsg = parseNppIncomingMessage({ type: 'ncnetic:cursorLine', line: 12 });
  assert.deepEqual(cursorMsg, { type: 'ncnetic:cursorLine', line: 12 });

  assert.equal(parseNppIncomingMessage({ type: 'other' }), null);
  assert.equal(parseNppIncomingMessage('not json'), null);
});

test('isEmbeddedNppMode detects ?embedded=1 query param', () => {
  assert.equal(isEmbeddedNppMode('?embedded=1'), true);
  assert.equal(isEmbeddedNppMode('?embedded=0'), false);
  assert.equal(isEmbeddedNppMode(''), false);
});

test('buildDCodesPayload formats D-code lines for Notepad++ Scintilla highlighting', () => {
  const gcode = [
    'T1 M06',
    'G41 D20 G01 X10 F500',
    'T10 M06',
    'G42 D50 G01 X20 F600',
  ].join('\n');
  const dCodes = extractDCodesFromGcode(gcode, []);
  const payload = buildDCodesPayload(dCodes);

  assert.equal(payload.type, 'ncnetic:dCodes');
  assert.deepEqual(payload.lines, [1, 3]);
  assert.deepEqual(payload.codes, [
    { dNumber: 20, label: 'D20', lines: [1] },
    { dNumber: 50, label: 'D50', lines: [3] },
  ]);
});
