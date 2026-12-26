// Only these relative paths may be assigned to a published form.
export const placements = {
  contact:'/contact.html',
  'branded-content':'/branded-content.html',
  survey:'/survey.html'
};
export const pagePath=(slot,language)=>(language==='es'?'/es':'')+placements[slot];
export function completion(slot,language) {
  if (slot==='survey') return language==='es'?'/es/':'/';
  if (slot==='branded-content') return pagePath(slot,language)+'?submitted=1#inquiry';
  return '';
}

// The versioned definition carries the legacy checkbox names as option IDs.
// Omit unchecked boxes, as a native HTML post would. Preserve blank text.
export function surveyReport(fields,answers) {
  const report={};
  for (const field of fields) {
    const value=answers[field.id];
    if (field.type==='multi') {
      const group=field.id==='projects'?'project':field.id;
      for (const option of field.options) {
        if (value.includes(option.id) && option.id.startsWith(group+'-') &&
          /^(project|tech|expenses|fundraising|contribute)-[a-z]+$/.test(option.id))
          report[option.id]='Y';
      }
    } else if (['name','project','other-fundraising-ideas','budget-guess'].includes(field.id)) report[field.id]=value;
  }
  return report;
}

export function displayAnswer(field,value,language) {
  if (field.type==='checkbox') return value==='yes'?(language==='es'?'Sí':'Yes'):'—';
  if (!field.options) return value || '—';
  const selected=Array.isArray(value)?value:[value];
  return field.options.filter(o=>selected.includes(o.id)).map(o=>o.label).join(', ') || '—';
}
