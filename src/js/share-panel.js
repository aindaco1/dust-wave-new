import "./share-links-browser.js";
import "./share-bar-browser.js";

const panel = document.querySelector(".share-panel");
const { shareTitle: title, shareUrl: url, labels } = panel.dataset;
const messages = JSON.parse(labels);
globalThis.DustWaveShareBar.mount(panel, { title, text: title, url }, {
  icons: new URL("./share-icons.svg", import.meta.url).href,
  labels: { ...messages, manual: messages.copyLink },
  rememberServer: "dustwave_mastodon_instance"
});
