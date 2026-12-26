type WriteListener = (method: string, path: string) => void;
let listener: WriteListener | null = null;

export function onServerWrite(next: WriteListener): void {
  listener = next;
}

/** The server has taken what was asked of it. */
export function noteWrite(method: string, path: string): void {
  listener?.(method, path);
}
