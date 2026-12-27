import { renderNoticeHtml } from '@dustwave/worker-core/email-notice';

// The same square mark, type and palette used for the Dust Wave newsletter.
export const brand = {
  name: 'Dust Wave', logo: 'https://dustwave.xyz/img/favicon/dust-wave-square.png',
  canvas: '#111111', surface: '#000000', ink: '#f7f4ee', accent: '#ffffff'
};

export function communityNotice(heading, blocks, language = 'en') {
  return renderNoticeHtml(brand, { heading, blocks, language });
}
