import test from 'node:test';
import assert from 'node:assert/strict';
import { ncJob } from './ncJob';
import { ncMachine } from './ncMachine';
import { extractDCodesFromGcode, extractToolsFromGcode } from './tools';

test('extractToolsFromGcode lists tools T1, T10, T15 in order and ignores comments', () => {
  const gcode = [
    '(Header mentioning T99 in comment)',
    'G90 G17 G21',
    'T1 M06 (10mm Endmill)',
    'G00 X0 Y0 Z10',
    'G01 Z-2 F400',
    '; Comment referencing T77',
    'N120 M06 T10 (6mm Ballnose)',
    'G01 X20 F800',
    'N200 T15 M6',
    'G01 Y15',
    'T01 M6',
    'G00 Z25',
    'M30',
  ].join('\n');

  const machine = new ncMachine();
  const job = new ncJob();
  job.Text = gcode;
  job.process(machine);

  const tools = extractToolsFromGcode(gcode, job.MoveList);

  assert.deepEqual(
    tools.map((t) => t.label),
    ['T1', 'T10', 'T15']
  );
  assert.equal(tools[0].firstLine, 2);
  assert.equal(tools[0].description, '10mm Endmill');
  assert.deepEqual(
    tools[0].occurrences.map((o) => o.line),
    [2, 10]
  );

  assert.equal(tools[1].firstLine, 6);
  assert.equal(tools[1].description, '6mm Ballnose');
  assert.ok(tools[1].firstMoveIndex >= 0);
  assert.equal(job.MoveList[tools[1].firstMoveIndex].ToolNb, 10);

  assert.equal(tools[2].firstLine, 8);
  assert.ok(tools[2].firstMoveIndex >= 0);
  assert.equal(job.MoveList[tools[2].firstMoveIndex].ToolNb, 15);
});

test('extractToolsFromGcode handles compact blocks and no-tool files cleanly', () => {
  const compact = 'N10T5M6\nG0 X10 Y10\nM30';
  const compactTools = extractToolsFromGcode(compact, []);
  assert.deepEqual(
    compactTools.map((t) => ({ label: t.label, line: t.firstLine })),
    [{ label: 'T5', line: 0 }]
  );

  const noTool = 'G90 G17\nG0 X0 Y0\nG1 X10 F500\nM30';
  assert.deepEqual(extractToolsFromGcode(noTool, []), []);
});

test('extractDCodesFromGcode and ncJob track D20, D50 offsets while ignoring comments', () => {
  const gcode = [
    '(3D_MILL - IGNORE D99 IN COMMENT)',
    'G90 G17 G21',
    'T1 M06 (Finish Endmill)',
    'G00 X0 Y0 Z10',
    'G41 D20 G01 X10 Y10 F500',
    '; Comment D88 should be ignored',
    'G01 X30',
    'G40 G00 Z15',
    'T10 M06 (Profile Mill)',
    'G42 D50 G01 X40 Y20 F600',
    'G01 D20 X50',
    'M30',
  ].join('\n');

  const machine = new ncMachine();
  const job = new ncJob();
  job.Text = gcode;
  job.process(machine);

  const dCodes = extractDCodesFromGcode(gcode, job.MoveList);
  assert.deepEqual(
    dCodes.map((d) => ({
      label: d.label,
      firstLine: d.firstLine,
      compMode: d.compMode,
      toolNumber: d.toolNumber,
      occLines: d.occurrences.map((o) => o.line),
    })),
    [
      { label: 'D20', firstLine: 4, compMode: 'G41', toolNumber: 1, occLines: [4, 10] },
      { label: 'D50', firstLine: 9, compMode: 'G42', toolNumber: 10, occLines: [9] },
    ]
  );

  assert.ok(dCodes[0].firstMoveIndex >= 0);
  assert.equal(job.MoveList[dCodes[0].firstMoveIndex].DOffset, 20);
  assert.ok(dCodes[1].firstMoveIndex >= 0);
  assert.equal(job.MoveList[dCodes[1].firstMoveIndex].DOffset, 50);

  const tools = extractToolsFromGcode(gcode, job.MoveList);
  assert.deepEqual(tools[0].dCodes, [20]);
  assert.deepEqual(tools[1].dCodes, [50, 20]);

  const gcodeSeparateTools = [
    'T1 M06',
    'G41 D20 G01 X10 F500',
    'T10 M06',
    'G00 X20',
    'G42 D50 G01 X30 F600',
    'M30',
  ].join('\n');
  const job2 = new ncJob();
  job2.Text = gcodeSeparateTools;
  job2.process(machine);
  const tools2 = extractToolsFromGcode(gcodeSeparateTools, job2.MoveList);
  assert.deepEqual(tools2[0].dCodes, [20]);
  assert.deepEqual(tools2[1].dCodes, [50]);
});
