// What every place this code may run in has (browsers, React Native, Node), and TypeScript without the DOM does not know.
declare function setTimeout(run: () => void, ms?: number): number;
declare function clearTimeout(timer: number | undefined): void;
declare function setInterval(run: () => void, ms?: number): number;
declare function clearInterval(timer: number | undefined): void;
interface Blob {
  readonly size: number;
  readonly type: string;
}
interface AbortSignal {
  readonly aborted: boolean;
}
declare class AbortController {
  readonly signal: AbortSignal;
  abort(): void;
}
declare class URLSearchParams {
  constructor(from?: string | Record<string, string>);
  get(name: string): string | null;
  set(name: string, value: string): void;
  toString(): string;
}
