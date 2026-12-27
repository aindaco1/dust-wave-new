import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { projectCredits } from '../lib/project-credits.mjs';
import { markdown } from '../workers/community/src/markdown.js';

function program(source, language) {
  return parseHTML(projectCredits(markdown.render(source), language)).document;
}

test('the program pairs characters and names and keeps linked thanks, notes and following media', () => {
  const doc = program(`### Crew

Directed by A & B<br>
Special thanks -- [Studio](https://studio.example/)

### Cast

**Lead Cast**<br>
Sam — Kit

<h2 class="project-media-heading">Stills</h2>`);
  const text = selector => doc.querySelector(selector).textContent;
  assert.equal(text('.film-credits__cast dt'), 'Kit');
  assert.equal(text('.film-credits__cast dd'), 'Sam');
  assert.equal(text('.film-credits__cast strong'), 'Lead Cast');
  assert.equal(text('.film-credits__crew dd'), 'A & B');
  assert.equal(text('.film-credits__thanks a'), 'Studio');
  assert.equal(doc.querySelector('.film-credits__thanks a').getAttribute('href'), 'https://studio.example/');
  assert.equal(text('.film-credits + h2'), 'Stills');
  assert.equal(doc.querySelectorAll('.film-credits').length, 1);
});

test('edited projects and legacy Spanish roles share the same layout without decoding HTML into markup', () => {
  const doc = program(`<h3>Equipo</h3>
<p class="project-credits"><span>Cámara</span> — <span>Ana &amp; Zoë</span><br>
<span>Agradecimiento especial</span> — <span>&lt;img src=x&gt;</span></p>`, 'es');
  assert.equal(doc.querySelector('dd').textContent, 'Ana & Zoë');
  assert.equal(doc.querySelector('.film-credits__thanks h3').textContent, 'Agradecimientos');
  assert.equal(doc.querySelector('.film-credits__thanks p').textContent, '<img src=x>');
  assert.equal(doc.querySelector('img, .film-credits__cast'), null);
});

test('keeps authored sections in place and leaves unrecognized or protected material intact', () => {
  const content = '<h3>Awards</h3>\n<p>Best Edit</p>\n<pre>\n<h3>Crew</h3>\nFake\n</pre>';
  assert.equal(projectCredits(content), content);
  const doc = program('### Cast\n\nPat as Lou\n\n### About\n\nAnother story\n\n### Crew\n\nEdited by Jo');
  assert.equal(doc.querySelectorAll('.film-credits').length, 2);
  assert.equal(doc.querySelector('.film-credits + h3').textContent, 'About');
  assert.equal(doc.querySelector('dt').textContent, 'Lou');
});
