import { ncMachineDef, createDefaultMachineDef } from './fao';
import { ncLexer, ncLexerEntry, ncLexerLink } from './ncParser';
import { CmdType } from './types';
import { rgb } from './util';

export class ncMachine {
  Name = 'NEW_MACHINE';
  Definition: ncMachineDef = createDefaultMachineDef();
  Lexer: ncLexer = new ncLexer();

  constructor() {
    const doubleRegex = '[+-]?[0-9. \\t]+';
    const positiveIntRegex = '[0-9 \\t]+';
    const idRegex = '[1-9]([0-9]+)?';
    const ws = '[ \\t]*';

    const getCoordsKeys = (s: string) => `${s}${ws}${doubleRegex}`;
    const getGeometricRegex = (s0: string, s1: string) => `${s0}${ws}${s1}`;

    const addEntry = (
      color: ReturnType<typeof rgb>,
      cmdName: string,
      pattern: string,
      links: ncLexerLink[],
      keepIfFound = false
    ) => {
      const entry = new ncLexerEntry();
      entry.Color = color;
      entry.CmdName = cmdName;
      entry.Pattern = pattern;
      entry.KeepIfFound = keepIfFound;
      entry.Links = links;
      this.Lexer.LexerEntries.push(entry);
    };

    // Coords
    addEntry(rgb(255, 0, 0), 'PX', getCoordsKeys('X'), [new ncLexerLink(doubleRegex, CmdType.AxisX)], true);
    addEntry(rgb(0, 128, 0), 'PY', getCoordsKeys('Y'), [new ncLexerLink(doubleRegex, CmdType.AxisY)], true);
    addEntry(rgb(0, 0, 255), 'PZ', getCoordsKeys('Z'), [new ncLexerLink(doubleRegex, CmdType.AxisZ)], true);

    addEntry(rgb(255, 0, 0), 'CX', getCoordsKeys('I'), [new ncLexerLink(doubleRegex, CmdType.ArcCenterX)], true);
    addEntry(rgb(0, 128, 0), 'CY', getCoordsKeys('J'), [new ncLexerLink(doubleRegex, CmdType.ArcCenterY)], true);
    addEntry(rgb(0, 0, 255), 'CZ', getCoordsKeys('K'), [new ncLexerLink(doubleRegex, CmdType.ArcCenterZ)], true);

    addEntry(rgb(255, 0, 255), 'R', getCoordsKeys('R'), [new ncLexerLink(doubleRegex, CmdType.ArcRadius)]);
    addEntry(rgb(255, 0, 255), 'L', getCoordsKeys('L'), [new ncLexerLink(doubleRegex, CmdType.SubRepetitions)]);
    addEntry(rgb(255, 0, 255), 'P', getCoordsKeys('P'), [new ncLexerLink(idRegex, CmdType.SubName)]);

    addEntry(rgb(128, 128, 0), 'F', getCoordsKeys('F'), [new ncLexerLink(doubleRegex, CmdType.SetFeedRate)], true);
    addEntry(rgb(128, 128, 0), 'S', getCoordsKeys('S'), [new ncLexerLink(doubleRegex, CmdType.SetSpindleSpeed)], true);
    addEntry(rgb(128, 128, 0), 'E', getCoordsKeys('E'), [new ncLexerLink(doubleRegex, CmdType.SetSpindleSpeed)], true);

    // Lines / Block / Comments
    addEntry(rgb(140, 140, 140), 'Line number', `N${ws}[0-9]+`, [
      new ncLexerLink('[0-9]+', CmdType.BlockNumber),
    ]);
    addEntry(rgb(140, 140, 140), 'Brackets Comment', '[(<][^()]*[>)]', [new ncLexerLink('', CmdType.None)]);
    addEntry(rgb(140, 140, 140), 'In-Line Comment', "[;'].+", [new ncLexerLink('', CmdType.None)]);

    // Tool Call
    addEntry(
      rgb(236, 155, 172),
      'Tool Call',
      `(M${ws}0?6)?${ws}T${ws}[0-9]+${ws}(M${ws}0?6)?${ws}(H${ws}[0-9]+)?`,
      [new ncLexerLink(`(?<=[Tt])${positiveIntRegex}`, CmdType.ToolCallByNumber)]
    );

    // D Offset (cutter compensation offset D20, D50, etc.)
    addEntry(rgb(146, 64, 14), 'D Offset', `D${ws}[0-9]+`, [
      new ncLexerLink('[0-9]+', CmdType.ToolOffsetD),
    ]);

    // Geometric functions
    addEntry(rgb(255, 105, 0), 'Linear Move', getGeometricRegex('G', '0?1'), [new ncLexerLink('', CmdType.Linear)]);
    addEntry(rgb(255, 105, 0), 'Circular CW Move', getGeometricRegex('G', '0?2'), [
      new ncLexerLink('', CmdType.CircularCW),
    ]);
    addEntry(rgb(255, 105, 0), 'Circular CCW Move', getGeometricRegex('G', '0?3'), [
      new ncLexerLink('', CmdType.CircularCCW),
    ]);
    addEntry(rgb(255, 105, 0), 'Rapid Move', getGeometricRegex('G', '0?0'), [new ncLexerLink('', CmdType.Rapid)]);
    addEntry(rgb(255, 105, 0), 'Dwell', getGeometricRegex('G', '0?4'), [new ncLexerLink('', CmdType.Dwell)]);

    addEntry(rgb(255, 105, 0), 'Absolute coordinates', getGeometricRegex('G', '90'), [
      new ncLexerLink('', CmdType.SetXYZAbsolute),
    ]);
    addEntry(rgb(255, 105, 0), 'Relative coordinates', getGeometricRegex('G', '91'), [
      new ncLexerLink('', CmdType.SetXYZRelative),
    ]);
    addEntry(rgb(255, 105, 0), 'Absolute IJK', getGeometricRegex('G', `90${ws}\\.${ws}1`), [
      new ncLexerLink('', CmdType.SetIJKAbsolute),
    ]);
    addEntry(rgb(255, 105, 0), 'Relative IJK', getGeometricRegex('G', `91${ws}\\.${ws}1`), [
      new ncLexerLink('', CmdType.SetIJKRelative),
    ]);

    addEntry(rgb(255, 105, 0), 'Select Plane XY', getGeometricRegex('G', '17'), [
      new ncLexerLink('', CmdType.SetWorkingPlaneXY),
    ]);
    addEntry(rgb(255, 105, 0), 'Select Plane XZ', getGeometricRegex('G', '18'), [
      new ncLexerLink('', CmdType.SetWorkingPlaneXZ),
    ]);
    addEntry(rgb(255, 105, 0), 'Select Plane YZ', getGeometricRegex('G', '19'), [
      new ncLexerLink('', CmdType.SetWorkingPlaneYZ),
    ]);

    addEntry(rgb(255, 105, 0), 'Set Reference', getGeometricRegex('G', '92'), [
      new ncLexerLink('', CmdType.SetReference),
    ]);
    addEntry(rgb(255, 105, 0), 'Reset Reference', getGeometricRegex('G', `92${ws}\\.${ws}1`), [
      new ncLexerLink('', CmdType.ResetReference),
    ]);
    addEntry(rgb(255, 105, 0), 'Set Offset', getGeometricRegex('G', '52'), [new ncLexerLink('', CmdType.WorkOffset)]);

    addEntry(rgb(255, 105, 0), 'Scale', getGeometricRegex('G', '51'), [new ncLexerLink('', CmdType.Scale)]);
    addEntry(rgb(255, 105, 0), 'Reset Scale', getGeometricRegex('G', '50'), [new ncLexerLink('', CmdType.ResetScale)]);
    addEntry(rgb(255, 105, 0), 'Rotate', getGeometricRegex('G', '68'), [new ncLexerLink('', CmdType.Rotate)]);
    addEntry(rgb(255, 105, 0), 'Reset Rotate', getGeometricRegex('G', '69'), [
      new ncLexerLink('', CmdType.ResetRotate),
    ]);

    // Subprograms & Misc
    addEntry(rgb(163, 73, 164), 'Sub Call', `^M${ws}98`, [new ncLexerLink('', CmdType.SubCall)]);
    addEntry(rgb(163, 73, 164), 'Sub End', `^M${ws}((30)|(99)|(0?2))`, [new ncLexerLink('', CmdType.SubEnd)]);
    addEntry(rgb(88, 155, 172), 'Sub Start', `^O${ws}[0-9]+`, [
      new ncLexerLink('', CmdType.SubStart),
      new ncLexerLink(idRegex, CmdType.SubName),
    ]);

    addEntry(rgb(163, 73, 164), 'Other Misc functions', getGeometricRegex('M', '[0-9]+'), [
      new ncLexerLink('', CmdType.None),
    ]);
    addEntry(rgb(255, 105, 0), 'Other Geometric functions', getGeometricRegex('G', '[0-9]+'), [
      new ncLexerLink('', CmdType.None),
    ]);
  }
}
