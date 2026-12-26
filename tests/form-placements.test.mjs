import test from 'node:test';
import assert from 'node:assert/strict';
import { contactForm, definitionIssues, validateAnswers, localizeForm } from '../src/js/community/form-model.js';
import en from '../src/_data/i18n/en.json' with { type:'json' };
import es from '../src/_data/i18n/es.json' with { type:'json' };

test('Contact keeps schema 1, bilingual labels, bounded required values and private routing',()=>{
  const draft=contactForm(en.pages.contact,es.pages.contact);
  draft.recipients=['review@example.test'];
  assert.equal(draft.schema,1);
  assert.deepEqual(definitionIssues(draft,true),[]);
  const view=localizeForm(draft,'es');
  assert.equal(view.fields[0].label,es.pages.contact.email);
  assert.ok(!JSON.stringify(view).includes('review@'));
  assert.deepEqual(validateAnswers(view.fields,{name:' ',email:'invalid',message:'x'.repeat(5001)}).invalid,['email','name','message']);
});

import templates from '../src/_data/formStarters.js';
import { surveyReport } from '../src/js/community/placements.js';
import pages from '../src/_data/staticLocalePages.js';
const {survey}=pages;

test('business has four locations, five budgets, optional web link and explicit consent',()=>{
  const draft=templates['branded-content'];
  assert.deepEqual(definitionIssues(draft,true),[]);
  const fields=draft.fields;
  assert.deepEqual(fields.filter(f=>f.options).map(f=>f.options.length),[4,5]);
  const answers={name:'A',email:'a@example.test',business:'Cafe',story:'Story',location:'albuquerque',budget:'sweet',creative_trust:'yes'};
  assert.deepEqual(validateAnswers(fields,answers).invalid,[]);
  for(const website of ['https://example.test','http://example.test/about'])assert.deepEqual(validateAnswers(fields,{...answers,website}).invalid,[]);
  for(const website of ['https://','javascript:alert(1)','http://usr@example.test','ftp://example.test'])assert.deepEqual(validateAnswers(fields,{...answers,website}).invalid,['website']);
  assert.deepEqual(validateAnswers(fields,{...answers,budget:'other',creative_trust:'',location:''}).invalid,['location','budget','creative_trust']);
  assert.equal(localizeForm(draft,'es').fields.at(-1).label,es.pages.brandedContent.trustAgreement);
});

test('survey reproduces legacy columns for blank, selected and complete answers',()=>{
  const {fields}=templates.survey;
  assert.deepEqual(definitionIssues(templates.survey,true),[]);
  const options=fields.filter(f=>f.type==='multi');
  assert.deepEqual(options.map(f=>f.options.length),[5,5,5,9,4]);
  const empty={name:'A',project:'','other-fundraising-ideas':'','budget-guess':''};
  assert.deepEqual(surveyReport(fields,validateAnswers(fields,{name:'A'}).values),empty);
  const all={...empty,'budget-guess':'about $5k'}, legacy={...all};
  for (const [id,list] of Object.entries({project:'projectOptions',tech:'projectOptions',expenses:'expenseOptions',
    fundraising:'fundraisingOptions',contribute:'contributionOptions'})) {
    all[id==='project'?'projects':id]=survey.en[list].map(o=>id+'-'+o.key);
    for(const o of survey.en[list])legacy[id+'-'+o.key]='Y';
  }
  assert.deepEqual(surveyReport(fields,validateAnswers(fields,all).values),legacy);
  assert.deepEqual(surveyReport(fields,validateAnswers(fields,{name:'A',tech:['tech-writing']}).values),{...empty,'tech-writing':'Y'});
  for(const tech of ['tech-writing',['project-writing'],['tech-writing','tech-writing']])
    assert.deepEqual(validateAnswers(fields,{name:'A',tech}).invalid,['tech']);
});
