import { renderNoticeHtml } from '@dustwave/worker-core/email-notice';

// Sign-in and invitation emails use the brand name without remote assets.
export const brand = {
  name: 'Dust Wave',
  canvas: '#111111', surface: '#000000', ink: '#f7f4ee', accent: '#ffffff'
};

const noticeBrand = { ...brand, logo: 'https://dustwave.xyz/img/favicon/dust-wave-square.png' };

export function communityNotice(heading, blocks, language = 'en') {
  return renderNoticeHtml(noticeBrand, { heading, blocks, language });
}
