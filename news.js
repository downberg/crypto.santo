/*
 * News feed loader for CryptoHub.
 *
 * This script fetches the latest cryptocurrency news directly from
 * Cryptonews.com's RSS feed. To work around browser CORS
 * restrictions the request is routed through the allorigins proxy. The
 * returned XML is parsed in the browser and the first ten items are
 * displayed with their publication date and a short teaser. Should
 * the request fail, a friendly error message is displayed instead.
 */

document.addEventListener('DOMContentLoaded', () => {
  const container = document.getElementById('news-container');
  if (!container) return;

  // Source RSS feed and proxy. allorigins.win returns the raw
  // contents of a remote resource with permissive CORS headers.
  const rssUrl = 'https://cryptonews.com/news/feed';
  const proxyUrl = 'https://api.allorigins.win/raw?url=' + encodeURIComponent(rssUrl);

  // Helper to remove HTML tags from a string
  function stripHTML(html) {
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    return (tmp.textContent || tmp.innerText || '').trim();
  }

  fetch(proxyUrl)
    .then((response) => {
      if (!response.ok) {
        throw new Error(`HTTP Fehler ${response.status}`);
      }
      return response.text();
    })
    .then((xmlText) => {
      const parser = new DOMParser();
      const xml = parser.parseFromString(xmlText, 'application/xml');
      const items = Array.from(xml.querySelectorAll('item')).slice(0, 10);
      if (!items || items.length === 0) {
        throw new Error('Keine News‑Einträge gefunden.');
      }
      container.innerHTML = '';
      items.forEach((item) => {
        const title = item.querySelector('title')?.textContent || '';
        const link = item.querySelector('link')?.textContent || '#';
        const pubDateStr = item.querySelector('pubDate')?.textContent || '';
        const description = item.querySelector('description')?.textContent || '';
        const date = new Date(pubDateStr);
        const plain = stripHTML(description);
        const words = plain.split(/\s+/).filter((w) => w.length > 0);
        const preview = words.slice(0, 40).join(' ') + (words.length > 40 ? ' …' : '');
        const article = document.createElement('div');
        article.className = 'news-item';
        article.innerHTML = `
          <a href="${link}" target="_blank" class="news-title">${title}</a>
          <p class="news-date">${date.toLocaleDateString('de-DE', {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        })}</p>
          <p class="news-desc">${preview}</p>
        `;
        container.appendChild(article);
      });
    })
    .catch((err) => {
      console.error('Fehler beim Laden der Nachrichten:', err);
      container.innerHTML =
        '<p>Es konnten keine Nachrichten geladen werden. Bitte versuchen Sie es später erneut.</p>';
    });
});