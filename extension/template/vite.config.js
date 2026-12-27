import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/** Puts the owner into the page itself, for search engines and for previews of a shared link. */
const owner = {
  name: 'owner',
  transformIndexHtml(html) {
    let data;
    try {
      data = JSON.parse(readFileSync(new URL('./public/data/index.json', import.meta.url), 'utf8'));
    } catch {
      return html;
    }
    const { title, profile, problems } = data;
    const about = profile?.bio || `${problems.length} coding problems solved by ${profile?.name ?? title}, with the solutions.`;
    const meta = (attrs) => ({ tag: 'meta', attrs, injectTo: 'head' });
    return {
      html: html.replace(/<title>.*<\/title>/, '').replace(/\s*<meta name="description"[^>]*>/, ''),
      tags: [
        { tag: 'title', children: title.replaceAll('&', '&amp;').replaceAll('<', '&lt;'), injectTo: 'head' },
        meta({ name: 'description', content: about }),
        ...(profile ? [meta({ name: 'author', content: profile.name })] : []),
        meta({ property: 'og:type', content: 'profile' }),
        meta({ property: 'og:title', content: title }),
        meta({ property: 'og:description', content: about }),
        ...(profile?.avatar ? [meta({ property: 'og:image', content: profile.avatar })] : []),
      ],
    };
  },
};

// The path the website is served under. "/" for Vercel, a custom domain and local development.
// For a host that serves it under a path, such as GitHub Pages, set BASE_PATH=/<repo>/ for the build.
export default defineConfig({
  base: process.env.BASE_PATH || '/',
  plugins: [react(), owner],
  build: { chunkSizeWarningLimit: 1200 },
});
