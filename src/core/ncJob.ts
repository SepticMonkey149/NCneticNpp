import { getMoveList } from './fao';
import { ncMachine } from './ncMachine';
import { ncParser } from './ncParser';
import { ncMove } from './types';

export class ncJob {
  FileName = '';
  Text = '';
  MoveList: ncMove[] = [];

  process(machine: ncMachine): void {
    this.MoveList = [];
    const parser = new ncParser();
    parser.computeRawJob(this.Text, machine.Lexer);
    this.MoveList = getMoveList(parser.Rawoperation, machine.Definition);
  }
}
