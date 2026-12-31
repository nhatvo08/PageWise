export function shouldIgnoreWorkspaceShortcut(event: KeyboardEvent): boolean {
  if (event.defaultPrevented) return true;
  const target = event.target;
  return Boolean(
    (target instanceof Element && target.closest(".cm-editor")) ||
    document.activeElement?.closest(".cm-editor")
  );
}
