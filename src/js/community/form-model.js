import { definitionIssues as check, limits as baseLimits } from '../../../shared/dust-wave-platform/packages/form-core/src/contract.js';
export { maxFields, localizeForm, validateAnswers } from '../../../shared/dust-wave-platform/packages/form-core/src/contract.js';

export const languages=['en','es'];
const extraTypes={url:2048,select:64,multi:40,checkbox:3};
export const limits={...baseLimits,...extraTypes};
export const definitionIssues=(draft,publishing=false)=>check(draft,{
  languages,publishing,extraTypes,allowedIds:['name','email','message','business','website','location','budget','story',
    'creative_trust','projects','tech','project','expenses','fundraising','contribute','other-fundraising-ideas','budget-guess']
});
export const pair = (en = '', es = '') => ({ en, es });
export const newOption=()=>({id:'o_'+crypto.randomUUID(),label:pair(),help:pair()});
export const newField = (type='text', id='f_'+crypto.randomUUID()) => ({
  id, type, label:pair(), help:pair(), placeholder:pair(), required:false,
  autocomplete:type==='email'?'email':'off', max:limits[type],
  ...(['select','multi'].includes(type)?{options:[newOption()]}:{})
});
export function blankForm() {
  return {schema:1, name:'', title:pair(), intro:pair(), privacy:pair(), submit:pair('Submit','Enviar'),
    sent:pair('Thank you. We received your message.','Gracias. Recibimos tu mensaje.'), fields:[],
    replyTo:'', recipients:[], include:[]};
}
export const inquiryPrivacy=()=>pair('We keep your inquiry for 90 days to respond to you.','Conservamos tu consulta durante 90 días para responderte.');
// Only the built-in starters opt in. Blank forms, duplicates and new questions stay private.
export function withEmailFields(form) {
  return {...form, include:form.fields.map(field=>field.id)};
}
export function contactForm(en, es) {
  const copy = key => pair(en[key],es[key]);
  return withEmailFields({...blankForm(), name:en.title, submit:copy('submit'), sent:copy('sent'), replyTo:'email',
    privacy:inquiryPrivacy(),
    fields:['email','name','message'].map(id => ({
      ...newField(({email:'email',name:'text',message:'textarea'})[id],id),
      required:true, label:copy(id), placeholder:copy(id+'Placeholder'), autocomplete:id==='message'?'off':id
    }))});
}
