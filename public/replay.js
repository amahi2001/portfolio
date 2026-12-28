// Umami 3.5 includes the page URL in replay snapshots. Skip links with parameters or fragments.
window.addEventListener('load', () => {
  const dnt = window.doNotTrack || navigator.doNotTrack || navigator.msDoNotTrack;
  if (['1', 'yes'].includes(String(dnt)) || navigator.globalPrivacyControl) return;

  // Wait for an accepted pageview. A blocked or disabled tracker never gets a session.
  function start(attempt = 0) {
    if (location.href !== 'https://amahi.dev/') return;
    const session = window.umami?.getSession?.();
    if (!session?.website) return;
    if (!session.cache) {
      if (attempt < 50) setTimeout(() => start(attempt + 1), 100);
      return;
    }
    const recorder = document.createElement('script');
    recorder.src = '/stats/recorder.js';
    recorder.dataset.websiteId = session.website;
    document.head.append(recorder);
  }
  start();
}, { once: true });
