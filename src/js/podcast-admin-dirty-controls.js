import {
  setDirtyButtonState
} from "./dust-wave-admin-shell/dirty-controls.js?v=0.24.0";
import {
  syncReviewDraftButton as syncDraftButton
} from "./podcast-admin-dirty-controls-core.js";

export function syncReviewDraftButton(button, dirty, text) {
  return syncDraftButton(button, dirty, text, setDirtyButtonState);
}
