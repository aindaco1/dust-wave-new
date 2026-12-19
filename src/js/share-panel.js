import "./share-links-browser.js";
import "./share-bar-browser.js";

const panel = document.querySelector(".share-panel");
const { shareTitle: title, shareUrl: url, labels } = panel.dataset;
const messages = JSON.parse(labels);
globalThis.DustWaveShareBar.mount(panel, { title, text: title, url }, {
  image: { brand: 'Dust Wave', background: '#000000', ink: '#ffffff' }, icons: new URL("./share-icons.svg", import.meta.url).href,
  labels: { ...messages, manual: messages.copyLink },
  rememberServer: "dustwave_mastodon_instance"
});

// Approved clips use the same localized controls after the shared scripts load.
if (document.querySelector("[data-podcast-clips]")) {
  import("./podcast-clips.js");
}
