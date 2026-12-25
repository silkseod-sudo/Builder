/**
 * Injects a lightweight runtime error listener into generated preview HTML
 * so the studio console can report real errors from the sandboxed iframe.
 */
export function injectRuntimeBridge(html: string): string {
  const bridge = `<script>
(function() {
  window.addEventListener("error", function(e) {
    try {
      window.parent.postMessage({
        type: "vibra-runtime-error",
        message: String(e.message || "Unknown runtime error"),
        source: e.filename ? String(e.filename) : undefined,
        line: typeof e.lineno === "number" ? e.lineno : undefined
      }, "*");
    } catch (_) {}
  });
  window.addEventListener("unhandledrejection", function(e) {
    try {
      var reason = e.reason;
      window.parent.postMessage({
        type: "vibra-runtime-error",
        message: String(reason && reason.message ? reason.message : reason || "Unhandled promise rejection")
      }, "*");
    } catch (_) {}
  });
})();
</script>`;

  if (/<head[^>]*>/i.test(html)) {
    return html.replace(/<head([^>]*)>/i, `<head$1>${bridge}`);
  }
  if (/<html[^>]*>/i.test(html)) {
    return html.replace(/<html([^>]*)>/i, `<html$1><head>${bridge}</head>`);
  }
  return `${bridge}${html}`;
}
