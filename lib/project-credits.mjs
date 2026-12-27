// Only run on the rendered project body, never on the stored Markdown or feeds.
import { readCredits } from '../scripts/content/credits.mjs';
import { creditTitles } from '../workers/community/src/content-credits.js';
import { markdown } from '../workers/community/src/markdown.js';

const escape = markdown.utils.escapeHtml;
const thanks = /^(?:special thanks|agradecimientos?(?: especial(?:es)?)?)(?:\s*[-—–:]+\s*|$)/i;

function program(groups, language) {
  const parts = { cast: [], crew: [], thanks: [] };
  for (const [key, group] of Object.entries(groups)) {
    for (const {role, name, note} of group.rows) {
      // A protected note is original inline HTML, including linked credits and
      // department names. Never treat an editable role or name as HTML.
      if (note !== undefined) {
        const html = group.notes[note];
        parts[thanks.test(html) ? 'thanks' : key].push(`<p>${html.replace(thanks, '')}</p>`);
      } else if (thanks.test(role)) {
        parts.thanks.push(`<p>${escape(name)}</p>`);
      } else if (role) {
        parts[key].push(`<dl><dt>${escape(role)}</dt><dd>${escape(name)}</dd></dl>`);
      } else {
        parts[key].push(`<p>${escape(name)}</p>`);
      }
    }
  }
  const sections = Object.entries(parts).map(([key, rows]) => {
    if (!rows.length) return '';
    const title = groups[key]?.heading ?? creditTitles[key][language === 'es' ? 1 : 0];
    return `<section class="film-credits__${key}"><h3>${escape(title)}</h3>${rows.join('')}</section>`;
  });
  return `<div class="film-credits">${sections.join('')}</div>`;
}

export function projectCredits(html, language) {
  let result = '', end = 0, adjacent = {};
  for (const [key, group] of Object.entries(readCredits(html))) {
    const gap = html.slice(end, group.start);
    // Only combine consecutive sections. Leave interleaved galleries and prose in place.
    if (end && gap.trim()) {
      result += program(adjacent, language);
      adjacent = {};
    }
    result += gap;
    adjacent[key] = group;
    end = group.end;
  }
  return end ? result + program(adjacent, language) + html.slice(end) : html;
}
