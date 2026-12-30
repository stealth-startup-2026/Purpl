/**
 * Copies text, or returns false so the page can show it to be copied by hand.
 * navigator.clipboard is missing on plain http, which is how the lab opens on a
 * phone over the local network, so the older way is tried too.
 */
export async function copyText(text: string): Promise<boolean> {
  if (navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch { /* blocked: try the older way */ }
  }
  const back = document.activeElement;
  const box = document.createElement('textarea');
  box.value = text;
  box.readOnly = true;
  box.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px';
  document.body.append(box);
  box.focus({ preventScroll: true });
  box.setSelectionRange(0, text.length);
  let copied = false;
  try { copied = document.execCommand('copy'); } catch { /* stays false */ }
  box.remove();
  if (back instanceof HTMLElement) back.focus({ preventScroll: true });
  return copied;
}
