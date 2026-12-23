/** The project's numbers, straight from GitHub's public API. */
const HOUR = 3_600_000;

/** GitHub gives a count of contributors only as the number of the last page, one contributor to a page. */
export const lastPage = (link) =>
  Number(/[?&]page=(\d+)[^>]*>; rel="last"/.exec(link ?? "")?.[1] ?? 0);

async function ask(repo, fetch) {
  const get = (path) => fetch(`https://api.github.com/repos/${repo}${path}`);
  const [about, people, release] = await Promise.all([
    get(""),
    get("/contributors?per_page=1"),
    get("/releases/latest"),
  ]);
  // A repo without releases answers 404. Anything else that fails means: use the last numbers.
  const failed = [about, people, release].find(
    (r) => !r.ok && !(r === release && r.status === 404),
  );
  if (failed) throw new Error(`GitHub answered ${failed.status}`);
  const {
    stargazers_count: stars,
    forks_count: forks,
    open_issues_count: open,
  } = await about.json();
  // An empty repo answers 204, without a list.
  const contributors =
    people.status === 200
      ? lastPage(people.headers.get("link")) || (await people.json()).length
      : null;
  return {
    stars,
    forks,
    open,
    contributors,
    release: release.ok ? (await release.json()).tag_name : null,
  };
}

/** Asks at most once an hour. When GitHub can't be reached or says slow down, the last numbers are used, or null. */
export async function readStats(repo, { fetch, store, now }) {
  const key = `stats:${repo}`;
  let kept = null;
  try {
    kept = JSON.parse(store.getItem(key));
  } catch {
    // Storage is off or holds something else. It works without.
  }
  if (kept && now - kept.at < HOUR) return kept.stats;
  try {
    const stats = await ask(repo, fetch);
    try {
      store.setItem(key, JSON.stringify({ at: now, stats }));
    } catch {
      // As above.
    }
    return stats;
  } catch {
    return kept?.stats ?? null;
  }
}

export function show(list, { stars, forks, open, contributors, release }) {
  const rows = [
    ["Stars", stars],
    ["Forks", forks],
    // GitHub counts pull requests in this number.
    ["Open issues and pull requests", open],
    ["Contributors", contributors],
    ["Latest release", release],
  ].filter(([, value]) => value !== null && value !== undefined);
  for (const [name, value] of rows) {
    const row = document.createElement("div");
    const [term, number] = [
      document.createElement("dt"),
      document.createElement("dd"),
    ];
    term.textContent = name;
    number.textContent =
      typeof value === "number" ? value.toLocaleString("en") : value;
    row.append(term, number);
    list.append(row);
  }
  list.hidden = false;
}
