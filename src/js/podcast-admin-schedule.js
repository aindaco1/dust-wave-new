import { classifyLocalTime } from "../../shared/dust-wave-platform/packages/worker-core/src/date-time.js";

export function datetimeLocalInputValue(value) {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString().slice(0, 16);
}

function schedule(input) {
  const { original, occurrence } = input.dataset || {};
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (!input.value) return { zone, instant: null };
  const [day, time] = input.value.split("T");
  const result = classifyLocalTime(day, time, zone);
  // A minute picker cannot represent the seconds or the UTC offset of the saved value.
  const unchanged = original && datetimeLocalInputValue(original) === input.value;
  if (result.kind !== "repeated") {
    return { zone, instant: unchanged ? original : result.instant };
  }
  const saved = unchanged && (Date.parse(original) >= Date.parse(result.later) ? "later" : "earlier");
  const selected = occurrence || saved;
  return {
    zone, result, selected,
    instant: saved && selected === saved ? original : result[selected]
  };
}

export function readSchedule(input) {
  const { instant } = schedule(input);
  if (instant === undefined) throw new RangeError("Unresolved schedule");
  return instant;
}

export function mountSchedule(input, text) {
  if (!input) return;
  const label = input.closest("label");
  const group = document.createElement("div");
  group.className = "podcast-admin__schedule";
  const hint = document.createElement("small");
  hint.id = "schedule-" + input.name;
  hint.setAttribute("role", "status");
  input.setAttribute("aria-describedby", hint.id);
  const choice = document.createElement("select");
  choice.setAttribute("aria-label", label.textContent.trim() + " · " + text("scheduleChoose"));
  const formatter = new Intl.DateTimeFormat(document.documentElement.lang || "en", {
    month: "short", day: "numeric", year: "numeric",
    hour: "numeric", minute: "2-digit", timeZoneName: "shortOffset"
  });
  const display = value => formatter.format(new Date(value));
  label.before(group);
  group.append(label, hint, choice);

  function refresh() {
    const { zone, result, selected, instant } = schedule(input);
    choice.hidden = choice.disabled = !result;
    choice.required = Boolean(result);
    if (result) {
      choice.replaceChildren(new Option(text("scheduleChoose"), ""),
        new Option(display(result.earlier), "earlier"), new Option(display(result.later), "later"));
      choice.value = selected || "";
      input.dataset.occurrence = choice.value;
    }
    const problem = !result && instant === undefined ? text("scheduleMissing") : "";
    input.setCustomValidity(problem);
    const summary = problem || (result ? text("scheduleRepeated") : instant ? display(instant) : "");
    hint.textContent = [zone.replaceAll("_", " "), summary].filter(Boolean).join(" · ");
  }
  input.addEventListener("input", () => {
    delete input.dataset.occurrence;
    refresh();
  });
  choice.addEventListener("change", () => {
    input.dataset.occurrence = choice.value;
    refresh();
  });
  refresh();
  return original => {
    input.dataset.original = original || "";
    input.value = datetimeLocalInputValue(original);
    delete input.dataset.occurrence;
    refresh();
  };
}
