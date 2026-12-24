import { defineConfig } from 'wxt';
import { WEBSITE } from './lib/config';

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
    description: 'Saves your latest accepted LeetCode, Codeforces and CodeChef solutions to a GitHub repo of your own.',
    // storage: settings and the sync queue. alarms: retry and the 30-minute check.
    // webRequest: notice a LeetCode submission finishing, to sync right away (read-only, nothing is changed or blocked).
    // declarativeNetRequestWithHostAccess: label the extension's own LeetCode requests as coming from leetcode.com.
    permissions: ['storage', 'alarms', 'webRequest', 'declarativeNetRequestWithHostAccess'],
    host_permissions: ['https://leetcode.com/*', 'https://api.github.com/*'],
    // Asked for only at the moment they are needed, so an update never switches the extension off to ask.
    // github.com: the Connect GitHub sign-in. The other two: once the person switches that platform on.
    optional_host_permissions: ['https://github.com/*', 'https://codeforces.com/*', 'https://www.codechef.com/*'],
    homepage_url: WEBSITE,
    action: { default_title: 'SolveCommit' },
    ...(browser !== 'firefox' && { minimum_chrome_version: '116' }),
    ...(browser === 'firefox' && {
      browser_specific_settings: {
        gecko: {
          // Must never change once the add-on is on AMO.
          id: 'grindstuck-sync@thetyai',
          strict_min_version: '140.0',
          // personallyIdentifyingInfo: the name and links of "Your profile", asked for when it is saved.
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
