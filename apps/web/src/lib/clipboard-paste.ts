// The box shows its paste button only while empty, so the clipboard replaces nothing; it still obeys the box's limit.
export function pastedText(clipboard: string, maxLength: number): string {
  return clipboard.trim().slice(0, maxLength);
}
