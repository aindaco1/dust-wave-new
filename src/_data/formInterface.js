// Share translated verification and error messages with the legacy Contact route.
function messages({ pages }) {
  const source = pages.contact;
  const shared = Object.fromEntries(Object.entries(source).filter(([key]) =>
    key.startsWith('form') || key.startsWith('verification') ||
    ['sending','sendFailed','rateLimited','deliveryUnknown','retryVerification','javascriptRequired',
      'urlError','choiceError','agreementError'].includes(key)));
  return {
    contact: shared,
    'branded-content': { ...shared, formLoading: source.businessLoading, formTrap: pages.brandedContent.formTrap },
    survey: { ...shared, formLoading: source.surveyLoading }
  };
}
module.exports = { en: messages(require('./i18n/en.json')), es: messages(require('./i18n/es.json')) };
