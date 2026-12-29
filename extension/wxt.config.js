import { defineConfig } from 'wxt';
import { usesApp, WEBSITE } from './lib/config';

/**
 * Store builds: `npm run zip` makes the Chrome Web Store / Edge Add-ons zip,
 * `npm run zip:firefox` makes the AMO zip and the sources zip AMO asks for.
 * Every permission is explained in STORE_LISTING.md.
 */
export default defineConfig({
  outDir: 'build',
  manifest: ({ browser }) => ({
    name: 'SolveCommit',
    short_name: 'SolveCommit',
    description:
      'Saves your accepted LeetCode, Codeforces, CodeChef, CSES and GfG solutions to your own GitHub repo, with a portfolio website.',
    // storage: settings and the sync queue. alarms: retry and the 30-minute check.
    // webRequest: notice a LeetCode submission finishing, to sync right away (read-only, nothing is changed or blocked).
    // declarativeNetRequestWithHostAccess: label the extension's own LeetCode requests as coming from leetcode.com.
    // identity: only in a build that signs in through the GitHub App, to open GitHub's page and come back from it.
    permissions: ['storage', 'alarms', 'webRequest', 'declarativeNetRequestWithHostAccess', ...(usesApp() ? ['identity'] : [])],
    host_permissions: ['https://leetcode.com/*', 'https://api.github.com/*'],
    // Asked for only at the moment they are needed, so an update never switches the extension off to ask.
    // github.com: the GitHub sign-in. The others: once the person switches that platform on.
    // geeksforgeeks.org needs its subdomains: the problems are on www, the submissions on two others.
    optional_host_permissions: [
      'https://github.com/*',
      'https://codeforces.com/*',
      'https://www.codechef.com/*',
      'https://cses.fi/*',
      'https://*.geeksforgeeks.org/*',
    ],
    homepage_url: WEBSITE,
    action: { default_title: 'SolveCommit' },
    ...(browser !== 'firefox' && { minimum_chrome_version: '116' }),
    ...(browser === 'firefox' && {
      browser_specific_settings: {
        gecko: {
          // Must never change once the add-on is on AMO.
          id: 'grindstuck-sync@thetyai',
          strict_min_version: '140.0',
          // personallyIdentifyingInfo: the name and links shown on the portfolio website, asked for when a repo is chosen.
          data_collection_permissions: { required: ['websiteContent', 'authenticationInfo'], optional: ['personallyIdentifyingInfo'] },
        },
        gecko_android: { strict_min_version: '142.0' },
      },
    }),
  }),
  zip: {
    artifactTemplate: '{{name}}-{{version}}-{{browser}}.zip',
    sourcesTemplate: '{{name}}-{{version}}-sources.zip',
    excludeSources: ['build/**', '*.log', '.output/**', '*.zip'],
  },
});
