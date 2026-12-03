export interface RgbColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

export function rgb(r: number, g: number, b: number, a = 255): RgbColor {
  return { r, g, b, a };
}

export function colorToCss(c: RgbColor): string {
  return `rgb(${c.r}, ${c.g}, ${c.b})`;
}

export function tryParseDouble(s: string): number | null {
  const cleaned = s.replace(/\s+/g, '');
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(cleaned)) {
    return null;
  }
  const val = Number(cleaned);
  return Number.isFinite(val) ? val : null;
}

export function tryParseInt(s: string): number | null {
  const cleaned = s.replace(/\s+/g, '');
  if (!/^[+-]?\d+$/.test(cleaned)) {
    return null;
  }
  const val = parseInt(cleaned, 10);
  return Number.isSafeInteger(val) ? val : null;
}

export class ncTree<T> {
  data: T;
  parent: ncTree<T> | null = null;
  children: ncTree<T>[] = [];
  private elementsIndex: ncTree<T>[] = [];

  constructor(data: T) {
    this.data = data;
    this.elementsIndex.push(this);
  }

  get isRoot(): boolean {
    return this.parent === null;
  }

  get isLeaf(): boolean {
    return this.children.length === 0;
  }

  get level(): number {
    if (this.isRoot) return 0;
    return (this.parent ? this.parent.level : 0) + 1;
  }

  addChild(child: T): ncTree<T> {
    const childNode = new ncTree<T>(child);
    childNode.parent = this;
    this.children.push(childNode);
    this.registerChildForSearch(childNode);
    return childNode;
  }

  private registerChildForSearch(node: ncTree<T>): void {
    this.elementsIndex.push(node);
    if (this.parent !== null) {
      this.parent.registerChildForSearch(node);
    }
  }

  findTreeNode(predicate: (node: ncTree<T>) => boolean): ncTree<T> | undefined {
    return this.elementsIndex.find(predicate);
  }

  flatten(): ncTree<T>[] {
    const result: ncTree<T>[] = [this];
    for (const child of this.children) {
      result.push(...child.flatten());
    }
    return result;
  }
}
