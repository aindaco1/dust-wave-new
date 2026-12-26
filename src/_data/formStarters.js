// Reuse the exact copy used by the bilingual legacy pages.
const { blankForm, newField, pair, inquiryPrivacy, withEmailFields } = require('../js/community/form-model.js');
const { survey } = require('./staticLocalePages.js');
const en = require('./i18n/en.json').pages.brandedContent;
const es = require('./i18n/es.json').pages.brandedContent;
const business = key => pair(en[key], es[key]);
const question = key => pair(survey.en[key], survey.es[key]);
const choice = (id,label,help=pair()) => ({id,label,help});
function inquiry(id,type='text',props={}) {
  return {...newField(type,id),label:business(id+'Label'),required:true,...props};
}
function group(id,title,list,prefix=id) {
  const options=survey.en[list].map(({key,label})=>{
    const translated=survey.es[list].find(option=>option.key===key);
    const help=lang=>key==='restaurant'?survey[lang].restaurantHelp:survey[lang].contributionHelp[key]||'';
    return choice(prefix+'-'+key,pair(label,translated.label),pair(help('en'),help('es')));
  });
  return {...newField('multi',id),label:question(title),options};
}
function answer(id,type,key) {
  return {...newField(type,id),label:question(key),placeholder:question(key+'Placeholder')};
}
module.exports = {
  'branded-content': withEmailFields({
    ...blankForm(),schema:2,name:'Branded Content',replyTo:'email',submit:business('submit'),sent:business('formSuccess'),
    privacy:inquiryPrivacy(),
    fields:[
      inquiry('name','text',{autocomplete:'name'}),inquiry('email','email'),
      inquiry('business','text',{autocomplete:'organization'}),
      inquiry('website','url',{autocomplete:'url',required:false,placeholder:pair('https://','https://')}),
      inquiry('location','select',{placeholder:business('chooseOne'),options:[
        choice('albuquerque',business('locationAlbuquerque')),choice('santa-fe',business('locationSantaFe')),
        choice('nm',business('locationElsewhereNm')),choice('outside',business('locationOutsideNm'))
      ]}),
      inquiry('budget','select',{help:business('budgetHelp'),placeholder:business('chooseRange'),options:[
        choice('under',business('budgetUnder')),choice('b5000',pair('$5,000–$9,999','$5,000–$9,999')),
        choice('sweet',business('budgetSweet')),choice('b15000',pair('$15,000–$24,999','$15,000–$24,999')),
        choice('b25000',pair('$25,000+','$25,000+'))
      ]}),
      inquiry('story','textarea',{placeholder:business('storyPlaceholder')}),
      inquiry('creative_trust','checkbox',{label:business('trustAgreement')})
    ]
  }),
  survey: withEmailFields({
    ...blankForm(),schema:2,name:survey.en.title,submit:question('submit'),
    sent:pair('Thank you for taking the survey.','Gracias por completar la encuesta.'),
    privacy:pair('We keep your survey response for 90 days.','Conservamos tu respuesta durante 90 días.'),
    fields:[
      {...answer('name','text','name'),required:true,autocomplete:'name'},
      group('projects','projectQuestion','projectOptions','project'),group('tech','technicalQuestion','projectOptions'),
      answer('project','textarea','projectDetails'),group('expenses','expensesQuestion','expenseOptions'),
      group('fundraising','fundraisingQuestion','fundraisingOptions'),group('contribute','contributeQuestion','contributionOptions'),
      answer('other-fundraising-ideas','textarea','otherIdeas'),answer('budget-guess','text','budget')
    ]
  })
};
