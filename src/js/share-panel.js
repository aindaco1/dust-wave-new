import "./share-links-browser.js";
import "./share-bar-browser.js";

const panel = document.querySelector(".share-panel");
const { shareTitle: title, shareUrl: url, labels } = panel.dataset;
const messages = JSON.parse(labels);
const show = document.querySelector('.podcast-show__artwork');
const podcast = new URL(url).pathname.includes('/podcasts/');
globalThis.DustWaveShareBar.mount(panel, { title, text: title, url }, {
  image: {
    brand: podcast ? 'Dust Wave Podcast' : 'Dust Wave',
    title: title.replace(/ — Dust Wave Podcasts?$/, ''),
    background: podcast ? '#0b0b0c' : '#000', ink: '#fff',
    layout: podcast ? 'center' : 'bleed', accent: podcast ? '#ff381e' : '#fff',
    mark: podcast ? undefined : '/img/favicon/dust-wave-square.png',
    src: show?.src
  },
  icons: new URL("./share-icons.svg", import.meta.url).href,
  labels: { ...messages, manual: messages.copyLink },
  rememberServer: "dustwave_mastodon_instance"
});

// Approved clips use the same localized controls after the shared scripts load.
if (document.querySelector("[data-podcast-clips]")) {
  import("./podcast-clips.js");
}
