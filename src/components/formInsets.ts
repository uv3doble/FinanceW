// The footer already has 12 points of padding below the button.
export function formBottomInset(formHeight: number, keyboardTop: number | undefined, safeBottom: number) {
  if (keyboardTop === undefined) return Math.max(0, safeBottom - 12);
  // Android may already have shortened the window. Only cover the remaining overlap.
  return Math.max(0, formHeight - keyboardTop);
}
