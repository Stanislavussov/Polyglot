// The phone answers the learner's key moments the way a chat app does: a tap on send, a light tick as each piece of an
// answer lands, a double tap when it is done or saved, a triple buzz when something went wrong.
export type HapticEvent = "tick" | "tap" | "success" | "error";

// Pieces landing closer than this blur into a buzz; one tick for them reads better.
const MIN_GAP_MS = 120;
// iOS drops a second switch toggle fired sooner than this after the first, so a rhythm needs the gap.
const IOS_TAP_GAP_MS = 90;

export function shouldTick(now: number, last: number | null): boolean {
  return last === null || now - last >= MIN_GAP_MS;
}

const FEELS: Record<HapticEvent, { vibrate: number[]; taps: number }> = {
  tick: { vibrate: [10], taps: 1 },
  tap: { vibrate: [18], taps: 1 },
  success: { vibrate: [14, 70, 14], taps: 2 },
  error: { vibrate: [30, 60, 30, 60, 30], taps: 3 },
};

export function feel(event: HapticEvent): { vibrate: number[]; taps: number } {
  return FEELS[event];
}

let lastTick: number | null = null;
let iosSwitch: HTMLLabelElement | null = null;

// iOS has no Vibration API in any browser (all of them are WebKit underneath), but toggling a native switch
// (`<input type="checkbox" switch>`, iOS 17.4+) plays the system's haptic tick — the only way a page reaches the Taptic Engine.
function iosTap(): void {
  if (!iosSwitch) {
    const input = document.createElement("input");
    input.type = "checkbox";
    input.setAttribute("switch", "");
    input.id = "haptic-switch";
    iosSwitch = document.createElement("label");
    iosSwitch.htmlFor = input.id;
    iosSwitch.setAttribute("aria-hidden", "true");
    iosSwitch.style.cssText = "position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden";
    iosSwitch.append(input);
    document.body.append(iosSwitch);
  }
  iosSwitch.click();
}

export function haptic(event: HapticEvent): void {
  const now = performance.now();
  if (event === "tick" && !shouldTick(now, lastTick)) return;
  lastTick = now;
  const { vibrate, taps } = feel(event);
  // Chrome, Firefox, Samsung Internet, Opera and Edge on Android vibrate; everything without the API gets the switch,
  // which is silent where there is no Taptic Engine.
  if (typeof navigator.vibrate === "function") {
    navigator.vibrate(vibrate);
    return;
  }
  iosTap();
  for (let i = 1; i < taps; i += 1) setTimeout(iosTap, i * IOS_TAP_GAP_MS);
}
