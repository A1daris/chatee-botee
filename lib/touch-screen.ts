/** On touch screens, focus in the text field opens the on-screen keyboard. */
export function isTouchScreen() {
  return window.matchMedia("(pointer: coarse)").matches;
}
