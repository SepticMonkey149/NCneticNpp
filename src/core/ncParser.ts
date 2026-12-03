import {
  Command,
  CommandLink,
  CommandMove,
  DOffsetCall,
  Input,
  Rotate,
  Scale,
  SetFS,
  SetFMode,
  SetReference,
  Sub,
  SubCall,
  SubCollection,
  SubStart,
  ToolCall,
  WorkOffSet,
} from './fao';
import { CmdType, MoveType } from './types';
import { RgbColor, ncTree, rgb, tryParseDouble, tryParseInt } from './util';

export class ncLexerLink {
  ExtractId = 0;
  Extract = true;
  Cmd: CmdType = CmdType.None;
  private _pattern = '';
  private _regexSingle: RegExp | null = null;
  private _regexGlobal: RegExp | null = null;

  constructor(pattern = '', cmd: CmdType = CmdType.None, extract = true, extractId = 0) {
    this.Cmd = cmd;
    this.Extract = pattern ? extract : false;
    this.ExtractId = extractId;
    if (pattern) {
      this.Pattern = pattern;
    }
  }

  get Pattern(): string {
    return this._pattern;
  }

  set Pattern(value: string) {
    this._pattern = value;
    if (value) {
      this._regexSingle = new RegExp(value, 'i');
      this._regexGlobal = new RegExp(value, 'gi');
    } else {
      this._regexSingle = null;
      this._regexGlobal = null;
      this.Extract = false;
    }
  }

  matchAll(input: string): RegExpMatchArray[] {
    if (!this._regexGlobal) return [];
    return Array.from(input.matchAll(this._regexGlobal));
  }

  matchFirst(input: string): RegExpExecArray | null {
    if (!this._regexSingle) return null;
    return this._regexSingle.exec(input);
  }

  clone(): ncLexerLink {
    return new ncLexerLink(this._pattern, this.Cmd, this.Extract, this.ExtractId);
  }
}

export class ncLexerEntry {
  CmdName = 'NEW_CMD';
  KeepIfFound = false;
  Links: ncLexerLink[] = [];
  Color: RgbColor = rgb(0, 0, 0);
  private _pattern = '';
  RegexPattern: RegExp | null = null;

  get Pattern(): string {
    return this._pattern;
  }

  set Pattern(value: string) {
    this._pattern = value;
    this.RegexPattern = value ? new RegExp(value, 'i') : null;
  }

  addLinks(matchText: string, stringbuilder: string[], cmds: CmdType[]): void {
    for (const mo of this.Links) {
      if (mo.Extract) {
        const matches = mo.matchAll(matchText);
        if (matches.length > 0 && mo.ExtractId < matches.length) {
          stringbuilder.push(matches[mo.ExtractId][0]);
          cmds.push(mo.Cmd);
        }
      } else {
        stringbuilder.push(mo.Pattern);
        cmds.push(mo.Cmd);
      }
    }
  }

  clone(): ncLexerEntry {
    const entry = new ncLexerEntry();
    entry.CmdName = this.CmdName;
    entry.KeepIfFound = this.KeepIfFound;
    entry.Color = { ...this.Color };
    entry.Pattern = this._pattern;
    entry.Links = this.Links.map((l) => l.clone());
    return entry;
  }
}

export interface StyleSpan {
  start: number;
  length: number;
  styleId: number;
}

export class ncLexer {
  LexerEntries: ncLexerEntry[] = [];

  getLineStyleTable(line: string): StyleSpan[] {
    const styleTableList: StyleSpan[] = [];
    let startpos = 0;
    const endpos = line.length;

    while (startpos < endpos) {
      if (line[startpos] === ' ') {
        styleTableList.push({ start: startpos, length: 1, styleId: -1 });
        startpos++;
      } else {
        const best = {
          matchpos: endpos - startpos,
          length: 0,
          styleid: 0,
        };

        this.checkPatternStyling(line, startpos, best);

        if (best.length > 0) {
          if (best.matchpos > 0) {
            styleTableList.push({ start: startpos, length: best.matchpos, styleId: -1 });
          }
          startpos += best.matchpos;
          styleTableList.push({ start: startpos, length: best.length, styleId: best.styleid });
          startpos += best.length;
        } else {
          styleTableList.push({ start: startpos, length: 1, styleId: -1 });
          startpos += 1;
        }
      }
    }

    for (let i = 1; i < styleTableList.length; i++) {
      if (styleTableList[i].styleId === styleTableList[i - 1].styleId) {
        styleTableList[i - 1].length += styleTableList[i].length;
        styleTableList.splice(i, 1);
        i--;
      }
    }

    return styleTableList;
  }

  private checkPatternStyling(
    line: string,
    startpos: number,
    best: { matchpos: number; length: number; styleid: number }
  ): void {
    const sub = line.substring(startpos);
    for (let i = 0; i < this.LexerEntries.length; i++) {
      const entry = this.LexerEntries[i];
      if (!entry.RegexPattern) continue;

      const matchKey = entry.RegexPattern.exec(sub);
      if (matchKey) {
        const idx = matchKey.index;
        const len = matchKey[0].length;
        if (idx < best.matchpos) {
          best.matchpos = idx;
          best.length = len;
          best.styleid = i;
        } else if (idx === best.matchpos && len > best.length) {
          best.matchpos = idx;
          best.length = len;
          best.styleid = i;
        }

        if (best.matchpos === 0) {
          if (entry.KeepIfFound || best.length === line.length) {
            return;
          }
        }
      }
    }
  }

  checkKeysRawoperation(
    line: string,
    startpos: number
  ): { matchpos: number; length: number; stringbuilder: string[]; cmds: CmdType[] } {
    let matchpos = line.length;
    let length = 0;
    let stringbuilder: string[] = [];
    let cmds: CmdType[] = [];

    const sub = line.substring(startpos);

    for (const ls of this.LexerEntries) {
      if (!ls.RegexPattern) continue;

      const matchKey = ls.RegexPattern.exec(sub);
      if (matchKey) {
        const idx = matchKey.index;
        const len = matchKey[0].length;

        if (idx < matchpos) {
          matchpos = idx;
          length = len;
          stringbuilder = [];
          cmds = [];
          ls.addLinks(matchKey[0], stringbuilder, cmds);
        } else if (idx === matchpos && len > length) {
          matchpos = idx;
          length = len;
          stringbuilder = [];
          cmds = [];
          ls.addLinks(matchKey[0], stringbuilder, cmds);
        }

        if (matchpos === 0) {
          if (ls.KeepIfFound || length === line.length) {
            return { matchpos, length, stringbuilder, cmds };
          }
        }
      }
    }

    return { matchpos, length, stringbuilder, cmds };
  }

  clone(): ncLexer {
    const copy = new ncLexer();
    copy.LexerEntries = this.LexerEntries.map((e) => e.clone());
    return copy;
  }
}

export class ncParser {
  Rawoperation = new SubCollection();
  private CurrentSub!: ncTree<Sub>;
  private ReferenceCommand = new Command();
  private CurrentCommand = new Command();

  computeRawJob(text: string, lexer: ncLexer): void {
    this.reset();
    const lines = text.split(/\r\n|\n|\r/);
    for (let l = 0; l < lines.length; l++) {
      this.computeRawLine(lines[l], l, lexer);
    }
    this.checkMain();
  }

  reset(): void {
    this.Rawoperation = new SubCollection();
    this.CurrentSub = this.Rawoperation.Sub;
    this.ReferenceCommand = new Command();
    this.CurrentCommand = new Command();
  }

  private checkMain(): void {
    const cmds = this.Rawoperation.Sub.data.Commands;
    const hasMoves = cmds.some((x) => x.CmdLink === CommandLink.Move);
    const hasSubCalls = cmds.some((x) => x.CmdLink === CommandLink.SubCall);

    if (!hasMoves && !hasSubCalls && this.Rawoperation.Sub.children.length > 0) {
      cmds.length = 0;
      const startSubCall = new SubCall(0, 0);
      startSubCall.SubName = this.Rawoperation.Sub.children[0].data.Name;
      cmds.push(startSubCall);
    }
  }

  private computeRawLine(line: string, l: number, lexer: ncLexer): void {
    let currentBlock = 0;
    const currentLine = line;
    this.CurrentCommand.Line = l;

    for (let i = 0; i < line.length; i++) {
      if (currentLine[i] !== ' ' && currentLine[i] !== '\t') {
        const res = lexer.checkKeysRawoperation(currentLine, i);

        for (let j = 0; j < res.cmds.length; j++) {
          if (j < res.stringbuilder.length) {
            currentBlock = this.applyLink(res.stringbuilder[j], l, currentBlock, res.cmds[j]);
          }
        }

        if (res.length > 0) {
          i += res.length + res.matchpos - 1;
          if (i >= line.length) {
            break;
          }
        }
      }
    }

    this.addCommand();
    this.CurrentCommand.Line = l;
  }

  private applyLink(s: string, line: number, block: number, link: CmdType): number {
    switch (link) {
      case CmdType.BlockNumber: {
        const resint = tryParseInt(s);
        if (resint !== null) {
          this.CurrentCommand.Block = resint;
          block = resint;
        }
        break;
      }

      case CmdType.Rapid:
        this.addCommand();
        this.CurrentCommand = new CommandMove(line, block, MoveType.Rapid);
        this.CurrentCommand.IsUpdated = false;
        break;

      case CmdType.Linear:
        this.addCommand();
        this.CurrentCommand = new CommandMove(line, block, MoveType.Linear);
        this.CurrentCommand.IsUpdated = false;
        break;

      case CmdType.CircularCW:
        this.addCommand();
        this.CurrentCommand = new CommandMove(line, block, MoveType.CircularCW);
        this.CurrentCommand.IsUpdated = false;
        break;

      case CmdType.CircularCCW:
        this.addCommand();
        this.CurrentCommand = new CommandMove(line, block, MoveType.CircularCCW);
        this.CurrentCommand.IsUpdated = false;
        break;

      case CmdType.Dwell:
        this.addCommand();
        this.CurrentCommand = new Command();
        this.CurrentCommand.IsUpdated = false;
        break;

      case CmdType.SetFeedRateModeInverted:
        this.CurrentSub.data.Commands.push(
          new SetFS(line, block, new Input(), new Input(), new Input(), SetFMode.Inverted)
        );
        break;

      case CmdType.SetFeedRateModeNormal:
        this.CurrentSub.data.Commands.push(
          new SetFS(line, block, new Input(), new Input(), new Input(), SetFMode.Normal)
        );
        break;

      case CmdType.SetFeedRate: {
        const resdbl = tryParseDouble(s);
        if (resdbl !== null) {
          this.CurrentSub.data.Commands.push(new SetFS(line, block, new Input(resdbl), new Input(), new Input()));
        }
        break;
      }

      case CmdType.SetSpindleSpeed: {
        const resdbl = tryParseDouble(s);
        if (resdbl !== null) {
          this.CurrentSub.data.Commands.push(new SetFS(line, block, new Input(), new Input(resdbl), new Input()));
        }
        break;
      }

      case CmdType.SetReference:
        this.addCommand();
        this.CurrentCommand = new SetReference(line, block);
        this.CurrentCommand.IsUpdated = false;
        break;

      case CmdType.ResetReference:
        this.addCommand();
        this.CurrentCommand = new SetReference(line, block, true);
        this.CurrentCommand.IsUpdated = true;
        this.addCommand();
        break;

      case CmdType.WorkOffset:
        this.addCommand();
        this.CurrentCommand = new WorkOffSet(line, block);
        this.CurrentCommand.IsUpdated = false;
        break;

      case CmdType.Scale:
        this.addCommand();
        this.CurrentCommand = new Scale(line, block);
        this.CurrentCommand.IsUpdated = false;
        break;

      case CmdType.ResetScale:
        this.addCommand();
        this.CurrentCommand = new Scale(line, block);
        this.CurrentCommand.IsUpdated = true;
        this.addCommand();
        break;

      case CmdType.Rotate:
        this.addCommand();
        this.CurrentCommand = new Rotate(line, block);
        this.CurrentCommand.IsUpdated = false;
        break;

      case CmdType.ResetRotate:
        this.addCommand();
        this.CurrentCommand = new Rotate(line, block);
        this.CurrentCommand.IsUpdated = true;
        this.addCommand();
        break;

      case CmdType.SubCall:
        this.addCommand();
        this.CurrentCommand = new SubCall(line, block);
        this.CurrentCommand.IsUpdated = false;
        break;

      case CmdType.SubStart:
        this.addCommand();
        this.CurrentCommand = new SubStart(line, block);
        this.CurrentCommand.IsUpdated = false;
        break;

      case CmdType.SubEnd:
        this.addCommand();
        this.CurrentCommand = new Command(line, block, CommandLink.SubEnd);
        this.CurrentCommand.IsUpdated = true;
        this.addCommand();
        break;

      case CmdType.ToolCallByNumber: {
        const resint = tryParseInt(s);
        if (resint !== null) {
          this.CurrentSub.data.Commands.push(new ToolCall(line, block, resint));
        }
        break;
      }

      case CmdType.ToolOffsetD: {
        const resint = tryParseInt(s);
        if (resint !== null) {
          this.CurrentSub.data.Commands.push(new DOffsetCall(line, block, resint));
        }
        break;
      }

      case CmdType.SetXYZAbsolute:
        this.addCommand();
        this.CurrentCommand = new Command(line, block, CommandLink.SetXYZAbsolute);
        this.CurrentCommand.IsUpdated = true;
        this.addCommand();
        break;

      case CmdType.SetIJKAbsolute:
        this.addCommand();
        this.CurrentCommand = new Command(line, block, CommandLink.SetIJKAbsolute);
        this.CurrentCommand.IsUpdated = true;
        this.addCommand();
        break;

      case CmdType.SetXYZRelative:
        this.addCommand();
        this.CurrentCommand = new Command(line, block, CommandLink.SetXYZRelative);
        this.CurrentCommand.IsUpdated = true;
        this.addCommand();
        break;

      case CmdType.SetIJKRelative:
        this.addCommand();
        this.CurrentCommand = new Command(line, block, CommandLink.SetIJKRelative);
        this.CurrentCommand.IsUpdated = true;
        this.addCommand();
        break;

      case CmdType.SetWorkingPlaneXY:
        this.addCommand();
        this.CurrentCommand = new Command(line, block, CommandLink.SetWorkingPlaneXY);
        this.CurrentCommand.IsUpdated = true;
        this.addCommand();
        break;

      case CmdType.SetWorkingPlaneXZ:
        this.addCommand();
        this.CurrentCommand = new Command(line, block, CommandLink.SetWorkingPlaneXZ);
        this.CurrentCommand.IsUpdated = true;
        this.addCommand();
        break;

      case CmdType.SetWorkingPlaneYZ:
        this.addCommand();
        this.CurrentCommand = new Command(line, block, CommandLink.SetWorkingPlaneYZ);
        this.CurrentCommand.IsUpdated = true;
        this.addCommand();
        break;
    }

    switch (this.CurrentCommand.CmdLink) {
      case CommandLink.Move: {
        const m = this.CurrentCommand as CommandMove;
        switch (link) {
          case CmdType.AxisX: {
            const v = tryParseDouble(s);
            if (v !== null) {
              m.P.X = v;
              this.CurrentCommand.IsUpdated = true;
            }
            break;
          }
          case CmdType.AxisY: {
            const v = tryParseDouble(s);
            if (v !== null) {
              m.P.Y = v;
              this.CurrentCommand.IsUpdated = true;
            }
            break;
          }
          case CmdType.AxisZ: {
            const v = tryParseDouble(s);
            if (v !== null) {
              m.P.Z = v;
              this.CurrentCommand.IsUpdated = true;
            }
            break;
          }
          case CmdType.ArcCenterX: {
            const v = tryParseDouble(s);
            if (v !== null) {
              m.C.X = v;
              this.CurrentCommand.IsUpdated = true;
            }
            break;
          }
          case CmdType.ArcCenterY: {
            const v = tryParseDouble(s);
            if (v !== null) {
              m.C.Y = v;
              this.CurrentCommand.IsUpdated = true;
            }
            break;
          }
          case CmdType.ArcCenterZ: {
            const v = tryParseDouble(s);
            if (v !== null) {
              m.C.Z = v;
              this.CurrentCommand.IsUpdated = true;
            }
            break;
          }
          case CmdType.ArcRadius: {
            const v = tryParseDouble(s);
            if (v !== null) {
              m.R.Value = v;
              this.CurrentCommand.IsUpdated = true;
            }
            break;
          }
        }
        break;
      }

      case CommandLink.SetReference: {
        const sr = this.CurrentCommand as SetReference;
        const v = tryParseDouble(s);
        if (v !== null) {
          if (link === CmdType.AxisX) {
            sr.P.X = v;
            this.CurrentCommand.IsUpdated = true;
          } else if (link === CmdType.AxisY) {
            sr.P.Y = v;
            this.CurrentCommand.IsUpdated = true;
          } else if (link === CmdType.AxisZ) {
            sr.P.Z = v;
            this.CurrentCommand.IsUpdated = true;
          }
        }
        break;
      }

      case CommandLink.WorkOffset: {
        const wo = this.CurrentCommand as WorkOffSet;
        const v = tryParseDouble(s);
        if (v !== null) {
          if (link === CmdType.AxisX) {
            wo.XYZOffSet.X = v;
            this.CurrentCommand.IsUpdated = true;
          } else if (link === CmdType.AxisY) {
            wo.XYZOffSet.Y = v;
            this.CurrentCommand.IsUpdated = true;
          } else if (link === CmdType.AxisZ) {
            wo.XYZOffSet.Z = v;
            this.CurrentCommand.IsUpdated = true;
          }
        }
        break;
      }

      case CommandLink.Scale: {
        const sl = this.CurrentCommand as Scale;
        const v = tryParseDouble(s);
        if (v !== null) {
          if (link === CmdType.AxisX) {
            sl.ScaleCenter.X = v;
            this.CurrentCommand.IsUpdated = true;
          } else if (link === CmdType.AxisY) {
            sl.ScaleCenter.Y = v;
            this.CurrentCommand.IsUpdated = true;
          } else if (link === CmdType.AxisZ) {
            sl.ScaleCenter.Z = v;
            this.CurrentCommand.IsUpdated = true;
          } else if (link === CmdType.ScaleX) {
            sl.ScaleFactor.X = v;
            this.CurrentCommand.IsUpdated = true;
          } else if (link === CmdType.ScaleY) {
            sl.ScaleFactor.Y = v;
            this.CurrentCommand.IsUpdated = true;
          } else if (link === CmdType.ScaleZ) {
            sl.ScaleFactor.Z = v;
            this.CurrentCommand.IsUpdated = true;
          } else if (link === CmdType.ScaleUniform) {
            sl.ScaleFactor.X = v;
            sl.ScaleFactor.Y = v;
            sl.ScaleFactor.Z = v;
            this.CurrentCommand.IsUpdated = true;
          }
        }
        break;
      }

      case CommandLink.Rotate: {
        const rt = this.CurrentCommand as Rotate;
        const v = tryParseDouble(s);
        if (v !== null) {
          if (link === CmdType.AxisX) {
            rt.RotateCenter.X = v;
            this.CurrentCommand.IsUpdated = true;
          } else if (link === CmdType.AxisY) {
            rt.RotateCenter.Y = v;
            this.CurrentCommand.IsUpdated = true;
          } else if (link === CmdType.AxisZ) {
            rt.RotateCenter.Z = v;
            this.CurrentCommand.IsUpdated = true;
          } else if (link === CmdType.RotateAngle) {
            rt.RotateAngle.Value = v;
            this.CurrentCommand.IsUpdated = true;
          }
        }
        break;
      }

      case CommandLink.SubCall: {
        const sc = this.CurrentCommand as SubCall;
        if (link === CmdType.SubName) {
          sc.SubName = s;
          sc.IsUpdated = true;
        } else if (link === CmdType.SubRepetitions) {
          const v = tryParseInt(s);
          if (v !== null) {
            sc.Repetition.Value = v;
          }
        }
        break;
      }

      case CommandLink.SubStart: {
        const ss = this.CurrentCommand as SubStart;
        if (link === CmdType.SubName) {
          ss.SubName = s;
          ss.IsUpdated = true;
        }
        break;
      }
    }

    return block;
  }

  private addCommand(): void {
    if (this.CurrentCommand.IsUpdated) {
      if (this.CurrentCommand.CmdLink === CommandLink.SubStart) {
        this.CurrentSub = this.CurrentSub.addChild(new Sub());
        this.CurrentSub.data.Name = (this.CurrentCommand as SubStart).SubName;
        this.CurrentSub.data.Commands.push(this.CurrentCommand);
        this.ReferenceCommand = new CommandMove(this.CurrentCommand.Line, this.CurrentCommand.Block);
      } else if (this.CurrentCommand.CmdLink === CommandLink.SubEnd) {
        this.CurrentSub.data.Commands.push(this.CurrentCommand);
        if (!this.CurrentSub.isRoot && this.CurrentSub.parent) {
          this.CurrentSub = this.CurrentSub.parent;
        }
        this.ReferenceCommand = new CommandMove(this.CurrentCommand.Line, this.CurrentCommand.Block);
      } else {
        if (this.CurrentCommand.Block > 0 || this.CurrentCommand.CmdLink !== CommandLink.None) {
          this.CurrentSub.data.Commands.push(this.CurrentCommand);
        }
      }
    } else {
      if (this.CurrentCommand.Block > 0) {
        this.CurrentSub.data.Commands.push(
          new Command(this.CurrentCommand.Line, this.CurrentCommand.Block, CommandLink.None)
        );
      }
    }

    if (this.CurrentCommand.IsReference) {
      this.ReferenceCommand = new Command();
      if (this.CurrentCommand.CmdLink === CommandLink.Move) {
        const am = this.CurrentCommand as CommandMove;
        this.ReferenceCommand = new CommandMove(this.CurrentCommand.Line, this.CurrentCommand.Block, am.Type);
      }
    }

    this.CurrentCommand = this.ReferenceCommand;
  }
}
