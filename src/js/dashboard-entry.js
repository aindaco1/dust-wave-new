// Only navigate to one of the two localized links supplied by the site.
{
  let workspace;
  try { workspace = sessionStorage.getItem('dw:workspace'); } catch {}
  const link = document.getElementById(workspace === 'podcastAdmin' ? 'podcastAdmin' : 'communityAdmin');
  location.replace(link.href);
}
