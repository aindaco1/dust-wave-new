import "./share-links-browser.js";
import { shareLink, copyLink } from "./share-actions.js";

const panel = document.querySelector(".share-panel");
const { shareTitle: title, shareUrl: url } = panel.dataset;
const links = globalThis.DustWaveShareLinks.createShareLinks({ title, url });
const copy = panel.querySelector(".copy-link");
const status = panel.querySelector("[role=status]");
const linkIcon = copy.querySelector('[data-copy-icon="link"]');
const checkIcon = copy.querySelector('[data-copy-icon="check"]');
let feedback;

async function copyPage() {
  try {
    await copyLink(url);
    linkIcon.hidden = true;
    checkIcon.hidden = false;
    status.textContent = status.dataset.copied;
    clearTimeout(feedback);
    feedback = setTimeout(() => {
      linkIcon.hidden = false;
      checkIcon.hidden = true;
      status.textContent = "";
    }, 2400);
  } catch {
    window.prompt(copy.getAttribute("aria-label"), url);
  }
}

copy.addEventListener("click", copyPage);
panel.querySelector(".share-primary").addEventListener("click", async () => {
  // An intentional cancellation is handled by shareLink and leaves the clipboard alone.
  if (!await shareLink({ title, text: title, url }).catch(() => false)) await copyPage();
});

const instanceKey = "dustwave_mastodon_instance";
const dialog = document.getElementById("mastodonModal");
const input = dialog.querySelector("#mastodonInstance");
panel.querySelector(".share-mastodon").addEventListener("click", () => {
  try {
    input.value = localStorage.getItem(instanceKey) || "";
  } catch { /* The picker also works with storage disabled. */ }
  input.setCustomValidity("");
  dialog.showModal();
});

function shareOnMastodon() {
  const href = links.mastodon(input.value);
  if (!href) {
    input.setCustomValidity(dialog.dataset.invalid);
    input.reportValidity();
    return;
  }
  try {
    localStorage.setItem(instanceKey, new URL(href).host);
  } catch { /* Saving the server is optional. */ }
  window.open(href, "_blank", "noopener,noreferrer");
  dialog.close();
}

input.addEventListener("input", () => input.setCustomValidity(""));
input.addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.isComposing) {
    event.preventDefault();
    shareOnMastodon();
  }
});
dialog.querySelector("#mastodonShareConfirm").addEventListener("click", shareOnMastodon);
for (const button of dialog.querySelectorAll("[data-dialog-close]")) {
  button.addEventListener("click", () => dialog.close());
}
for (const button of panel.querySelectorAll("button")) button.hidden = false;
