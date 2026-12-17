import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';
import { SERVICE_AREAS, SITE_URL } from '../src/seo/servicePages.js';

const frontendRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const viteEnv = loadEnv('production', frontendRoot, 'VITE_');
const outputDirectory = resolve(frontendRoot, 'dist');
const indexPath = resolve(outputDirectory, 'index.html');
const indexTemplate = await readFile(indexPath, 'utf8');

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function escapeJsonForHtml(value) {
  return JSON.stringify(value).replaceAll('<', '\\u003c');
}

function replaceOrAdd(html, pattern, replacement) {
  if (pattern.test(html)) return html.replace(pattern, replacement);
  return html.replace('</head>', `${replacement}\n</head>`);
}

function setMeta(html, attribute, key, content) {
  const tag = `<meta ${attribute}="${escapeHtml(key)}" content="${escapeHtml(content)}" />`;
  const pattern = new RegExp(`<meta\\s+[^>]*${attribute}="${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>`, 'i');
  return replaceOrAdd(html, pattern, tag);
}

function setCanonical(html, url) {
  const tag = `<link rel="canonical" href="${escapeHtml(url)}" />`;
  return replaceOrAdd(html, /<link\s+[^>]*rel="canonical"[^>]*>/i, tag);
}

function setTitle(html, title) {
  return html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(title)}</title>`);
}

function setHeadMetadata(html, page) {
  const canonical = `${SITE_URL}${page.path}`;
  let result = setTitle(html, page.title);
  result = setMeta(result, 'name', 'description', page.description);
  result = setMeta(result, 'name', 'keywords', page.keywords);
  result = setMeta(result, 'name', 'robots', 'index, follow');
  result = setMeta(result, 'property', 'og:type', 'website');
  result = setMeta(result, 'property', 'og:url', canonical);
  result = setMeta(result, 'property', 'og:title', page.title);
  result = setMeta(result, 'property', 'og:description', page.description);
  result = setMeta(result, 'property', 'og:site_name', 'One Call Service');
  result = setMeta(result, 'name', 'twitter:card', 'summary');
  result = setMeta(result, 'name', 'twitter:title', page.title);
  result = setMeta(result, 'name', 'twitter:description', page.description);
  result = setCanonical(result, canonical);

  const verification = process.env.VITE_GOOGLE_SITE_VERIFICATION || viteEnv.VITE_GOOGLE_SITE_VERIFICATION;
  if (verification) {
    result = setMeta(result, 'name', 'google-site-verification', verification);
  }

  const serviceSchema = `<script id="service-schema" type="application/ld+json">${escapeJsonForHtml(page.serviceSchema)}</script>`;
  return result.replace('</head>', `${serviceSchema}\n</head>`);
}

function renderServiceArea(page) {
  const searchUrl = escapeHtml(page.searchPath);
  const city = escapeHtml(page.city);
  return `
    <header>
      <a href="/" aria-label="One Call Service home">One Call Service</a>
      <p>One Call. Every Service.</p>
    </header>
    <main>
      <article>
        <p>Local service listings · ${city}, Telangana</p>
        <h1>${escapeHtml(page.name)} in ${city}</h1>
        <p>${escapeHtml(page.metaDescription)}</p>
        <section>
          <h2>What this service may include</h2>
          <p>${escapeHtml(page.includes)}</p>
        </section>
        <section>
          <h2>How to request a service</h2>
          <ol>
            <li>Review current listings and open a listing to check its details.</li>
            <li>Choose Book a Service to select a date and time and submit your request. Sign-in is required to submit a booking.</li>
            <li>Contact a provider by phone or WhatsApp from the listing when those details are available; confirm the work scope directly.</li>
          </ol>
          <p>Listings and provider contact options reflect information currently present in the service catalog. Confirm a provider's scope and availability before requesting service.</p>
          <a href="${searchUrl}">Book a Service</a>
          <a href="#service-listings">Browse current listings</a>
        </section>
        <section id="service-listings">
          <h2>Current ${escapeHtml(page.name)} listings in ${city}</h2>
          <p>Live listings and provider contact options are loaded from the One Call Service catalog.</p>
          <p><a href="${searchUrl}">Browse matching services</a></p>
        </section>
      </article>
    </main>
  `;
}

for (const page of SERVICE_AREAS) {
  const pageDirectory = resolve(outputDirectory, page.path.slice(1));
  await mkdir(pageDirectory, { recursive: true });
  const html = setHeadMetadata(indexTemplate, {
    path: page.path,
    title: page.title,
    description: page.metaDescription,
    keywords: page.keywords,
    serviceSchema: page.serviceSchema,
  }).replace('<div id="root"></div>', `<div id="root">${renderServiceArea(page)}</div>`);
  await writeFile(resolve(pageDirectory, 'index.html'), html);
}

const publicPaths = [
  '/',
  '/services',
  '/offers',
  '/about',
  '/contact',
  '/register-provider',
  ...SERVICE_AREAS.map((page) => page.path),
];

const apiBaseUrl = process.env.VITE_API_URL || viteEnv.VITE_API_URL;
if (apiBaseUrl) {
  try {
    const apiUrl = apiBaseUrl.replace(/\/+$/, '');
    const response = await fetch(`${apiUrl}/services`, { signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (!Array.isArray(data.services)) throw new Error('Invalid services response');
    for (const service of data.services) {
      if (service.isActive !== false && /^[a-f\d]{24}$/i.test(service._id || '')) {
        publicPaths.push(`/services/${service._id}`);
      }
    }
  } catch (error) {
    console.warn(`Could not add live service detail URLs to the sitemap (${error.name || 'request error'}).`);
  }
} else {
  console.warn('VITE_API_URL is not set; live service detail URLs are not included in the sitemap.');
}

const sitemap = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...publicPaths.map((path) => `  <url><loc>${SITE_URL}${path}</loc></url>`),
  '</urlset>',
  '',
].join('\n');
await writeFile(resolve(outputDirectory, 'sitemap.xml'), sitemap);
console.log(`✓ Generated ${SERVICE_AREAS.length} service-area pages and sitemap.xml.`);
