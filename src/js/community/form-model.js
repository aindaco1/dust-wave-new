// Pure data contracts shared by the editor, embed and Worker.
export const languages = ['en','es'];
export const limits = { text: 500, email: 254, textarea: 5000 };
export const maxFields = 32;
export const pair = (en = '', es = '') => ({ en, es });
export const newField = (type='text', id='f_'+crypto.randomUUID()) => ({
  id, type, label:pair(), help:pair(), placeholder:pair(), required:false,
  autocomplete:type==='email'?'email':'off', max:limits[type]
});
export function blankForm() {
  return {schema:1, name:'', title:pair(), intro:pair(), privacy:pair(), submit:pair('Submit','Enviar'),
    sent:pair('Thank you. We received your message.','Gracias. Recibimos tu mensaje.'), fields:[],
    replyTo:'', recipients:[], include:[]};
}
export function contactForm(en, es) {
  const copy = key => pair(en[key],es[key]);
  return {...blankForm(), name:en.title, submit:copy('submit'), sent:copy('sent'), replyTo:'email',
    privacy:pair('We keep your inquiry for 90 days to respond to you.','Conservamos tu consulta durante 90 días para responderte.'),
    fields:['email','name','message'].map(id => ({
      ...newField(({email:'email',name:'text',message:'textarea'})[id],id),
      required:true, label:copy(id), placeholder:copy(id+'Placeholder'), autocomplete:id==='message'?'off':id
    }))};
}

export function definitionIssues(draft, publishing = false) {
  const issues = new Set();
  const object = value => value && typeof value==='object' && !Array.isArray(value);
  const text = (value,max,required=false) => typeof value==='string' && value.length<=max &&
    !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/u.test(value) && (!required || value.trim().length>0);
  const both = (value,max,required) => object(value) && languages.every(lang=>text(value[lang],max,required));
  if (!object(draft) || draft.schema!==1 || !Array.isArray(draft.fields) || draft.fields.length>maxFields) return ['invalid_fields'];
  if (!text(draft.name,80,true)) issues.add('form_name');
  if (publishing && !draft.fields.length) issues.add('form_empty');
  for (const [key,max] of Object.entries({title:140,intro:1000,privacy:1000,submit:60,sent:1000})) {
    if (!both(draft[key],max,publishing && (['submit','sent'].includes(key) || languages.some(l=>draft[key]?.[l]?.length)))) issues.add('form_translations');
  }
  const ids = new Set();
  for (const field of draft.fields) {
    if (!object(field) || typeof field.id!=='string' || !/^(?:email|name|message|f_[a-f0-9-]{36})$/.test(field.id) ||
      ids.has(field.id) || typeof field.type!=='string' || !Object.hasOwn(limits,field.type) ||
      typeof field.required!=='boolean' || !Number.isInteger(field.max) || field.max<1 || field.max>limits[field.type] ||
      !['off','name','email','organization','tel'].includes(field.autocomplete)) return ['invalid_fields'];
    ids.add(field.id);
    for (const [key,max] of Object.entries({label:140,help:400,placeholder:160})) {
      const copy=field[key];
      if (!both(copy,max,publishing && (key==='label'||languages.some(l=>copy?.[l]?.length)))) issues.add('form_translations');
    }
  }
  if (draft.replyTo!=='' && !draft.fields.some(f=>f.id===draft.replyTo && f.type==='email')) issues.add('invalid_email');
  if (!Array.isArray(draft.include) || draft.include.some(id=>!ids.has(id)) || new Set(draft.include).size!==draft.include.length ||
    !Array.isArray(draft.recipients) || draft.recipients.length>5 || new Set(draft.recipients).size!==draft.recipients.length ||
    draft.recipients.some(value=>typeof value!=='string')) issues.add('invalid_fields');
  return [...issues];
}

// Never spread a saved definition into a public response.
export function localizeForm(draft,lang) {
  return { title:draft.title[lang], intro:draft.intro[lang], privacy:draft.privacy[lang],
    submit:draft.submit[lang], sent:draft.sent[lang],
    fields:draft.fields.map(({id,type,required,max,autocomplete,label,help,placeholder})=>
      ({id,type,required,max,autocomplete,label:label[lang],help:help[lang],placeholder:placeholder[lang]})) };
}

export function validateAnswers(fields, answers) {
  const values={}, invalid=[];
  if (!answers || typeof answers!=='object' || Array.isArray(answers) ||
    Object.keys(answers).some(key=>!fields.some(field=>field.id===key))) return {invalid:['unknown']};
  for (const {id,type,max,required} of fields) {
    const raw=Object.hasOwn(answers,id)?answers[id]:'';
    const value=typeof raw==='string'?raw.trim():'';
    if (typeof raw!=='string' || raw.length>max || (required&&!value) || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/u.test(raw) ||
      (type!=='textarea' && /[\r\n]/.test(raw)) ||
      (value && type==='email' && !/^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/u.test(value))) invalid.push(id);
    else values[id]=value;
  }
  return {values,invalid};
}
