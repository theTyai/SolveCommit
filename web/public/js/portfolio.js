/** The demo portfolio: four views over the same list of solves. */
import { $, $$, countUp, el } from "./dom.js";
import { PLATFORMS, difficulty, heat, months, perDay, ratings, search, streaks, topTopics, weeks } from "./journey.js";

const TABS = ["Overview", "Activity", "Problems", "Statistics"];
const FILL = ["f-lc", "f-cf", "f-cc"];
const PAGE = 10;
const show = (day, options) => new Date(day).toLocaleDateString("en", { timeZone: "UTC", ...options });
const longDay = (day) => show(day, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
const monthName = (key, month = "long") => show(`${key}-01`, { month, ...(month === "long" && { year: "numeric" }) });
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function startPortfolio(root, { today, solves }) {
  const body = $("#pf-body", root);
  const at = { tab: "Overview", day: today, month: null, text: "", platform: null, limit: PAGE, open: null, fresh: null };
  let list = solves;
  let playing = false;

  // --- Pieces ---

  const bars = (rows, fill = () => "") => {
    const most = Math.max(...rows.map(([, n]) => n), 1);
    return el(
      "dl",
      { className: "bars" },
      ...rows.map(([name, n], i) =>
        el(
          "div",
          {},
          el("dt", { title: name }, name),
          el("span", { className: `track ${fill(i)}` }, el("i", { style: { "--w": n / most } })),
          el("dd", {}, String(n)),
        ),
      ),
    );
  };

  const heading = (title, note) =>
    el("div", { className: "sub" }, el("h3", {}, title), note ? el(typeof note === "string" ? "p" : "div", {}, note) : null);

  function heatmap() {
    const days = perDay(list);
    let last = "";
    const grid = el(
      "div",
      { className: "heat-grid" },
      ...weeks(today).map((week, w) => {
        const month = week[0].slice(0, 7);
        // A name needs room, so the first, cut-off month only gets one if it is long enough.
        const name = month !== last && w < 51 && (w > 0 || Number(week[0].slice(8)) < 15) ? monthName(month, "short") : "";
        last = month;
        return el(
          "div",
          { className: "week", style: { "animation-delay": `${w * 16}ms` } },
          el("span", { className: "heat-months", aria: { "aria-hidden": "true" } }, name),
          ...week.map((day) => {
            if (!day) return el("i");
            const n = days.get(day)?.length ?? 0;
            const text = `${plural(n, "problem")}, ${longDay(day)}`;
            const button = el("button", {
              type: "button",
              className: `lv${heat(n)}${day === at.day ? " picked" : ""}${at.month && !day.startsWith(at.month) ? " off" : ""}`,
              title: text,
              tabIndex: day === at.day ? 0 : -1,
              aria: { "aria-label": text, "aria-pressed": String(day === at.day) },
            });
            button.dataset.day = day;
            return button;
          }),
        );
      }),
    );
    const pick = (day) => {
      Object.assign(at, { tab: "Activity", day, month: at.month && day.startsWith(at.month) ? at.month : null });
      draw();
      $(`[data-day="${day}"]`, body).focus({ preventScroll: true });
    };
    grid.onclick = (e) => e.target.dataset.day && pick(e.target.dataset.day);
    grid.onkeydown = (e) => {
      const step = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }[e.key];
      if (!step || !e.target.dataset.day) return;
      e.preventDefault();
      const all = $$("button", grid);
      const next = all[all.indexOf(e.target) + step];
      if (!next) return;
      e.target.tabIndex = -1;
      next.tabIndex = 0;
      next.focus();
    };
    return el(
      "div",
      { className: "heat", role: "group", aria: { "aria-label": "Problems solved each day. Arrow keys move, Enter opens a day." } },
      grid,
    );
  }

  const legend = () =>
    el(
      "div",
      { className: "legend", aria: { "aria-hidden": "true" } },
      el("span", {}, "Less"),
      ...[0, 1, 2, 3, 4].map((n) => el("i", { className: `lv${n}` })),
      el("span", {}, "More"),
    );

  function monthBars() {
    const rows = months(list, today);
    const most = Math.max(...rows.map((r) => r.total), 1);
    return el(
      "div",
      { className: "months", role: "group", aria: { "aria-label": "Problems solved each month" } },
      ...rows.map((r, i) =>
        el(
          "button",
          {
            type: "button",
            onclick: () => {
              const month = at.month === r.month ? null : r.month;
              const inside = month && list.find((s) => s.day.startsWith(month));
              Object.assign(at, { tab: "Activity", month, day: inside ? inside.day : at.day });
              draw();
              $(`.months [data-month="${r.month}"]`, body).focus({ preventScroll: true });
            },
            aria: {
              "aria-label": `${monthName(r.month)}: ${plural(r.total, "problem")}`,
              "aria-pressed": String(at.month === r.month),
              "data-month": r.month,
            },
          },
          String(r.total),
          el(
            "span",
            { className: "stack", style: { "--w": r.total / most, "--wait": `${i * 45}ms` } },
            ...r.counts.map((n, p) => el("i", { className: FILL[p], style: { "--n": n } })),
          ),
          monthName(r.month, "short"),
        ),
      ),
    );
  }
  const keys = () => el("div", { className: "keys" }, ...PLATFORMS.map((name, p) => el("span", {}, el("i", { className: FILL[p] }), name)));

  function solveRow(s, folded = true) {
    const inside = [
      el("i", { className: FILL[s.platform], title: PLATFORMS[s.platform] }),
      el("span", { className: "name" }, el("span", {}, s.number), s.title),
      el("span", { className: `level ${(s.level ?? "").toLowerCase()}` }, s.level ?? (s.rating ? String(s.rating) : "Unrated")),
    ];
    const look = `solve${s.id === at.fresh ? " new-one" : ""}`;
    if (!folded) return el("li", {}, el("div", { className: look }, ...inside));
    const open = at.open === s.id;
    const button = el("button", { type: "button", className: look, aria: { "aria-expanded": String(open) } }, ...inside);
    button.onclick = () => {
      at.open = open ? null : s.id;
      draw();
      $(`[data-id="${s.id}"] button`, body)?.focus({ preventScroll: true });
    };
    const fact = (name, value) => el("div", {}, el("dt", {}, name), el("dd", {}, value));
    const li = el(
      "li",
      {},
      button,
      open
        ? el(
            "div",
            { className: "more" },
            el(
              "dl",
              {},
              fact("Platform", PLATFORMS[s.platform]),
              fact("Solved", show(s.day, { month: "short", day: "numeric", year: "numeric" })),
              fact("Language", s.language),
              fact("Topics", s.topics.join(", ") || "None"),
            ),
            el("p", {}, "In the repo: ", el("code", {}, `${s.folder}/`)),
          )
        : null,
    );
    li.dataset.id = s.id;
    return li;
  }
  const solveList = (some, folded) => {
    const rows = some.map((s) => solveRow(s, folded));
    rows.forEach((li, i) => li.style.setProperty("--wait", `${Math.min(i, 12) * 55}ms`));
    return el("ul", { className: "solves" }, ...rows);
  };

  // --- Views ---

  const views = {
    Overview() {
      const days = perDay(list);
      const { current, longest } = streaks(days.keys(), today);
      const figure = (name, value, unit) => {
        const number = el("span", { className: "number" }, String(value));
        if (playing) queueMicrotask(() => countUp(number, value));
        return el("p", {}, el("span", {}, name), el("b", {}, number, unit ? el("small", {}, unit) : null));
      };
      return [
        el(
          "div",
          { className: "figures" },
          figure("Problems solved", list.length),
          figure("Current streak", current, "days"),
          figure("Longest streak", longest, "days"),
          figure("Active days", days.size),
        ),
        el("section", {}, heading("Activity", legend()), heatmap()),
        el(
          "div",
          { className: "pair" },
          el(
            "section",
            {},
            heading("Platforms"),
            bars(
              PLATFORMS.map((name, p) => [name, list.filter((s) => s.platform === p).length]),
              (i) => FILL[i],
            ),
            el("br"),
            heading("Difficulty on LeetCode"),
            bars(difficulty(list), (i) => ["f-easy", "f-medium", "f-hard"][i]),
          ),
          el("section", {}, heading("Latest solves"), solveList(list.slice(0, 6), false)),
        ),
      ];
    },
    Activity() {
      const own = perDay(list).get(at.day) ?? [];
      const inMonth = at.month ? list.filter((s) => s.day.startsWith(at.month)) : null;
      return [
        el(
          "section",
          {},
          heading(
            inMonth
              ? `${monthName(at.month)}: ${plural(inMonth.length, "problem")} on ${plural(perDay(inMonth).size, "day")}`
              : "The last twelve months",
            legend(),
          ),
          heatmap(),
        ),
        el(
          "div",
          { className: "pair" },
          el(
            "section",
            {},
            heading("Months", keys()),
            monthBars(),
            el("p", { className: "fine" }, "Pick a month to see it on the heatmap."),
          ),
          el(
            "section",
            {},
            heading(longDay(at.day), plural(own.length, "problem")),
            own.length
              ? el("div", { className: "scroll-days" }, solveList(own, false))
              : el("p", { className: "empty" }, "Nothing solved on this day. Pick a green square."),
          ),
        ),
      ];
    },
    Problems() {
      const found = search(list, at);
      const input = el("input", {
        type: "search",
        placeholder: "Search by name, number or topic",
        value: at.text,
        aria: { "aria-label": "Search the demo problems" },
      });
      input.oninput = () => {
        Object.assign(at, { text: input.value, limit: PAGE, open: null });
        draw();
        const again = $("input", body);
        again.focus();
        again.setSelectionRange(input.selectionStart, input.selectionStart);
      };
      const filter = (name, platform) => {
        const button = el("button", { type: "button", aria: { "aria-pressed": String(at.platform === platform) } }, name);
        button.onclick = () => {
          Object.assign(at, { platform, limit: PAGE, open: null });
          draw();
          $('.filters [aria-pressed="true"]', body).focus({ preventScroll: true });
        };
        return button;
      };
      const shown = found.slice(0, at.limit);
      return [
        el(
          "div",
          { className: "find" },
          input,
          el(
            "div",
            { className: "filters", role: "group", aria: { "aria-label": "Platform" } },
            filter("All", null),
            ...PLATFORMS.map(filter),
          ),
        ),
        found.length ? solveList(shown, true) : el("p", { className: "empty" }, "No problem matches. Try another word."),
        el(
          "div",
          { className: "list-end" },
          el("p", { role: "status" }, `${shown.length} of ${plural(found.length, "problem")}`),
          found.length > shown.length
            ? el(
                "button",
                {
                  type: "button",
                  className: "button small",
                  onclick: () => ((at.limit += PAGE), draw(), $$(".solve", body)[shown.length].focus({ preventScroll: true })),
                },
                "Show more",
              )
            : null,
        ),
      ];
    },
    Statistics() {
      return [
        el("section", {}, heading("Problems solved each month", keys()), monthBars()),
        el(
          "div",
          { className: "pair" },
          el("section", {}, heading("Topics"), bars(topTopics(list))),
          el(
            "section",
            {},
            heading("Difficulty on LeetCode"),
            bars(difficulty(list), (i) => ["f-easy", "f-medium", "f-hard"][i]),
            el("br"),
            heading("Ratings on Codeforces and CodeChef"),
            bars(ratings(list), () => "f-soft"),
          ),
        ),
      ];
    },
  };

  // --- Tabs ---

  const tabs = TABS.map((name) => {
    const button = el("button", { type: "button", role: "tab", id: `tab-${name}`, aria: { "aria-controls": "pf-body" } }, name);
    button.onclick = () => {
      Object.assign(at, { tab: name, month: null });
      draw(true);
    };
    return button;
  });
  $(".tabs", root).append(...tabs);
  $(".tabs", root).onkeydown = (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = tabs[(TABS.indexOf(at.tab) + step + tabs.length) % tabs.length];
    next.click();
    next.focus();
  };

  /** `play` lets the charts grow in: for a view that opens, not for every key typed into the search. */
  function draw(play = false) {
    playing = play;
    body.classList.toggle("play", play);
    const from = $(".heat", body)?.scrollLeft;
    tabs.forEach((t, i) => {
      t.setAttribute("aria-selected", String(TABS[i] === at.tab));
      t.tabIndex = TABS[i] === at.tab ? 0 : -1;
    });
    body.setAttribute("aria-labelledby", `tab-${at.tab}`);
    body.replaceChildren(...views[at.tab]());
    // On a narrow screen the heatmap scrolls. It starts at today.
    const map = $(".heat", body);
    if (map) map.scrollLeft = from ?? map.scrollWidth;
    at.fresh = null;
  }
  draw();

  return {
    /** The first time it is on screen. */
    show() {
      root.classList.add("seen");
      draw(true);
    },
    /** Puts in the list with the tour's solve. */
    update(next) {
      list = next;
      draw();
    },
    /** Opens the first view and points the new solve out. */
    point(id) {
      Object.assign(at, { tab: "Overview", day: today, month: null, fresh: id });
      root.classList.add("seen");
      draw(true);
    },
  };
}
