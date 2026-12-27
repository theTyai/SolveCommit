# Switch on one-click GitHub sign-in

SolveCommit can sign people in through a **GitHub App**: they press **Continue with GitHub**, approve on GitHub, and are back. Only the owner of the project can create that App. It takes about ten minutes, once.

Until it is done, the same button uses GitHub's device flow, where people paste a short code on GitHub. Nothing is broken in the meantime.

| | GitHub App (this guide) | Device flow (works today) |
|---|---|---|
| What people do | Approve on GitHub | Paste a code on GitHub, approve |
| What the token reaches | Only the repositories they pick, public or private | All their public repositories, and private ones only if they ask for it |
| How long a token lasts | 8 hours, renewed by itself | Until they withdraw it |
| Needs a server | Yes: three small functions in `web/api/github` | No |

GitHub gives out a token only together with the App's client secret, also when PKCE is used. An extension can't keep a secret, because anyone can open its package. So the secret lives in Vercel, and three functions there add it to the request. They store and log nothing.

## 1. Create the GitHub App

Open https://github.com/settings/apps/new and fill in:

| Field | Value |
|---|---|
| GitHub App name | `SolveCommit`. If it is taken, for example `SolveCommit Sync`. People see this name. |
| Homepage URL | `https://solvecommit.vercel.app` |
| Redirect URI, first | `https://mbgjpijffmlkhbmpjhcnlaooiedmhoka.chromiumapp.org/` |
| Redirect URI, second (press **Add redirect URI**) | `https://9028b139c9ef2bcf7d2ccf866515f31ad59d060d.extensions.allizom.org/` |
| Allow wildcard matching | Off |
| Expire user authorization tokens | On |
| Request user authorization (OAuth) during installation | **Off** |
| Enable Device Flow | Off |
| Setup URL | `https://solvecommit.vercel.app/installed` |
| Redirect on update | On |
| Webhook, Active | Off |

The first address is for Chrome, Edge and Brave, the second for Firefox. Both must be exactly as above, with the slash at the end. The Firefox one is made from the add-on's ID. To check it, open the console of the extension in `about:debugging` and run `browser.identity.getRedirectURL()`.

**Request user authorization during installation** has to stay off. With it on, GitHub sends people to the redirect address in a normal tab, where it is an error page.

Under **Repository permissions** choose:

| Permission | Access | Why |
|---|---|---|
| Contents | Read and write | Saves the solutions and the website |
| Metadata | Read-only | GitHub adds this by itself. Lists the repositories. |
| Deployments | Read-only | Optional. Shows on the dashboard whether the last Vercel build worked. |

Leave everything else on **No access**. **Administration** would let SolveCommit create repositories without a detour, but it also allows changing and deleting them. Without it, **New repository** opens GitHub's own page with the name filled in, and people then give SolveCommit access to it.

Under **Where can this GitHub App be installed?** choose **Any account**, and press **Create GitHub App**.

## 2. Copy three things from its page

1. The **Client ID**. It starts with `Iv`. It is public.
2. The last part of the App's public address, `github.com/apps/this-part`. That is its slug. It is public.
3. Press **Generate a new client secret** and copy it. **This one is secret.** GitHub shows it once. Don't put it in the repository, in the extension or in a chat.

## 3. Give the secret to Vercel

In the Vercel project of `solvecommit.vercel.app`, open **Settings**, **Environment Variables** and add these for Production:

| Name | Value | Sensitive |
|---|---|---|
| `GITHUB_APP_CLIENT_ID` | the Client ID | no |
| `GITHUB_APP_CLIENT_SECRET` | the client secret | **yes** |
| `ALLOWED_EXTENSION_IDS` | optional: IDs of unpacked copies for development, separated by commas | no |

The project's Root Directory must be `web`, as it is now. Then **deploy again**: Vercel uses new variables only in a new deployment.

To check that the functions are there and the variables have arrived:

```
curl -i -X POST https://solvecommit.vercel.app/api/github/refresh -H "Origin: chrome-extension://mbgjpijffmlkhbmpjhcnlaooiedmhoka" -H "Content-Type: application/json" -d "{}"
```

`400` with `bad_request` is right: the function works and turned down an empty request. `503` with `not_configured` means the variables are missing or there was no new deployment. `404` means that `web/api` isn't deployed.

## 4. Switch it on in the extension

Done for `github.com/apps/solvecommit` since 2.0.1. For another App, fill in the two public values in `extension/lib/config.js`:

```js
export const GITHUB_APP = { clientId: 'Iv…', slug: 'solvecommit', server: `${WEBSITE}/api/github` };
```

Then run `npm run check` and `npm run zip:all` in `extension/`, and upload the new packages. A build with these values asks for one more permission, `identity`, which opens GitHub's sign-in window. Browsers show no warning for it, and `extension/STORE_LISTING.md` has the text for the store's form.

Do steps 1 to 3 before publishing such a build. If the functions can't be reached, sign-in falls back to the code where the browser already allows github.com, and says what is wrong otherwise.

## 5. Try it before publishing

1. Chrome gives an unpacked extension another ID. Load `build/chrome-mv3`, copy its ID from `chrome://extensions`, add it to `ALLOWED_EXTENSION_IDS`, and add `https://THAT-ID.chromiumapp.org/` as a redirect URI of the App. Remove both when you are done.
   In Firefox none of this is needed: load `build/firefox-mv3/manifest.json` at `about:debugging#/runtime/this-firefox`. It has the published add-on's ID.
2. Press **Continue with GitHub**, approve, and choose which repositories SolveCommit may use.
3. The repository list shows those, and the import starts after the platforms step.
4. In Settings, **Log out** withdraws the token on GitHub. At https://github.com/settings/apps/authorizations it is gone.

## Later

- **A new secret:** generate it on GitHub, replace it in Vercel, deploy again, then delete the old one. Nobody has to sign in again.
- **People who signed in before:** their sign-in keeps working. They move to the App when they sign in the next time.
- **The OAuth App** (`Ov23li3mRZytjGFuI6My`) stays, for the device flow. It must keep **Enable Device Flow** on and needs no client secret. If it still has one, delete it.
