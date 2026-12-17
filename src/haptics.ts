function triggerVibrate(pattern: number | number[]): void {
  if (
    typeof navigator === "undefined" ||
    typeof navigator.vibrate !== "function"
  ) {
    return;
  }
  try {
    navigator.vibrate(pattern);
  } catch {
    // Ignore vibration failures in restricted contexts
  }
}

export function vibrateDice(): void {
  triggerVibrate(14);
}

export function vibrateStep(): void {
  triggerVibrate(6);
}

export function vibrateCapture(): void {
  triggerVibrate([28, 30, 42]);
}

export function vibrateRosette(): void {
  triggerVibrate([16, 24, 16, 24, 24]);
}

export function vibrateExit(): void {
  triggerVibrate([15, 20, 28]);
}

export function vibrateWin(): void {
  triggerVibrate([30, 35, 30, 35, 65]);
}
