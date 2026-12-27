import "./dust-wave-admin-shell/field-help-browser.js?v=0.33.0";

// Only explicitly marked guidance becomes help. Keep validation, permissions,
// release blockers and the consequences of destructive actions in the page.
export function mountPodcastHelp(root, text) {
  const document = root.ownerDocument;
  const help = globalThis.DustWaveAdminShellFieldHelp.mount(document, {
    portal: document.body,
    buttonClass: "podcast-help",
    tooltipClass: "podcast-tip"
  });
  for (const note of root.querySelectorAll("[data-podcast-help]")) {
    const label = note.previousElementSibling;
    if (!label?.matches("h2, h3, h4, label, p")) continue;
    const control = note.dataset.podcastHelp && document.getElementById(note.dataset.podcastHelp);
    const caption = document.createElement("div");
    caption.className = "podcast-admin__caption";
    const button = help({
      label: text("helpFor", { label: label.textContent.trim() }),
      text: note.textContent,
      id: note.id || undefined,
      control
    });
    if (!button) continue;
    label.before(caption);
    caption.append(label, button);
    note.remove();
  }
}
