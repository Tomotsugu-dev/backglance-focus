// The History tab: this month's calendar of the daily goals, a square a day as in the timer's
// grid. A met day is solid violet, a missed day has one of three paler shades. The goals of the
// settings count for every day, as Hindsight keeps no older goals.
(() => {
  const C = FocusCore;
  const I = FocusI18n;
  // Monday first, as on the Settings page
  const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
  const $ = (id) => document.getElementById(id);

  let lang = I.locale();
  let T = I.text(lang);
  let settings = null;
  // From main.js, see init()
  let main = null;

  // The statistics of each day, by date. A past day does not change, so only today is read again
  const days = new Map();
  let loaded = false;
  let loading = null;
  let failed = null;
  let selected = null;

  /** Makes an element, as in main.js */
  function el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (key === "class") node.className = value;
      else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
      else if (value !== false && value != null) node.setAttribute(key, String(value));
    }
    for (const child of children.flat()) {
      if (child != null) node.append(child);
    }
    return node;
  }

  /** Noon of each day of this month, so that a change of summer time never moves a day */
  function monthDays(now) {
    const d = new Date(now);
    const count = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    return Array.from({ length: count }, (_, i) => new Date(d.getFullYear(), d.getMonth(), i + 1, 12).getTime());
  }

  /** A day of the calendar. `state`: offday, future, pending (not read yet), none (no goals),
   * met or missed */
  function dayOf(ms, today) {
    const date = C.localDate(ms);
    if (!C.isWorkday(settings, ms)) return { date, ms, state: "offday" };
    if (date > today) return { date, ms, state: "future" };
    const items = days.get(date);
    if (!items) return { date, ms, state: "pending" };
    const result = C.dayResult(settings.goals, items);
    if (!result) return { date, ms, state: "none" };
    return { date, ms, state: result.met ? "met" : "missed", result };
  }

  const percent = (rate) => Math.round(rate * 100);
  /** How close a day came: the goal that is furthest off counts. An average would give half a day
   * to someone who did nothing and so kept under the limits */
  const closeness = (day) => Math.min(...day.result.goals.map((goal) => goal.rate));
  /** The shade of a missed day: 1, 2 or 3 */
  const shade = (rate) => (rate < 0.5 ? 1 : rate < 0.8 ? 2 : 3);
  const dateLabel = (ms) => new Intl.DateTimeFormat(lang, { month: "long", day: "numeric", weekday: "short" }).format(ms);

  function cell(day, today) {
    const R = T.review;
    const number = String(new Date(day.ms).getDate());
    const isToday = day.date === today ? " today" : "";
    if (!day.result) {
      return el(
        "span",
        { class: `date ${day.state}${isToday}`, title: day.state === "offday" ? R.offday : null },
        number,
      );
    }
    const { met } = day.result;
    const rate = closeness(day);
    return el(
      "button",
      {
        type: "button",
        class: `date ${met ? "met" : `shade-${shade(rate)}`}${isToday}`,
        "aria-pressed": String(day.date === selected),
        "aria-label": `${dateLabel(day.ms)}, ${met ? R.met : I.format(R.rate, { rate: percent(rate) })}`,
        "data-date": day.date,
        onclick: () => {
          selected = day.date;
          render();
        },
      },
      number,
    );
  }

  function legend() {
    const R = T.review;
    return [
      el("span", {}, R.missed),
      ...[1, 2, 3].map((n) => el("span", { class: `swatch shade-${n}` })),
      el("span", { class: "swatch met" }),
      el("span", {}, R.met),
    ];
  }

  function renderDetail(day) {
    const box = $("day-detail");
    box.hidden = !day;
    if (!day) return;
    const R = T.review;
    const isToday = day.date === C.localDate(Date.now());
    const state = main.today();
    // Only today's blocks are known: they are not kept after the day
    const blocks = isToday && state?.date === day.date
      ? el(
          "p",
          { class: "day-blocks" },
          el("span", {}, I.format(R.rounds, { n: state.rounds })),
          el("span", {}, I.format(R.slacks, { n: state.distractions ?? 0 })),
        )
      : null;
    box.replaceChildren(
      el(
        "div",
        { class: "day-head" },
        el("h2", {}, dateLabel(day.ms)),
        el("span", {}, day.result.met ? R.met : isToday ? "" : R.missed),
      ),
      ...day.result.goals.map(({ goal, seconds }) => main.goalLine(goal, seconds, main.nameOf(goal.target))),
      ...(blocks ? [blocks] : []),
    );
  }

  function renderMessage() {
    const R = T.review;
    const box = $("review-message");
    const text = failed
      ? I.format(R.loadError, { message: failed.message ?? String(failed) })
      : settings.goals.length === 0 ? T.settings.noGoals
        : !loaded ? R.loading : null;
    box.hidden = !text;
    box.textContent = text ?? "";
    box.dataset.state = failed ? "error" : "";
    $("review-retry").hidden = !failed;
  }

  function render() {
    if (!settings) return;
    const R = T.review;
    const now = Date.now();
    const today = C.localDate(now);
    const list = monthDays(now).map((ms) => dayOf(ms, today));
    const scored = list.filter((day) => day.result);

    const month = new Intl.DateTimeFormat(lang, { year: "numeric", month: "long" }).format(now);
    // Today counts once its goals are met: until then it is not over
    const counted = scored.filter((day) => day.result.met || day.date !== today);
    const summary = I.format(R.summary, { done: counted.filter((day) => day.result.met).length, total: counted.length });
    $("month-title").textContent = counted.length ? summary : month;
    $("month-sub").textContent = counted.length ? month : "";
    $("month-weekdays").replaceChildren(...WEEK_ORDER.map((d) => el("span", {}, T.weekdays[d])));

    // Today, or the last day with a result, until a day is chosen
    if (!scored.some((day) => day.date === selected)) {
      selected = (scored.find((day) => day.date === today) ?? scored.at(-1))?.date ?? null;
    }
    // The calendar is made again each minute: keep the keyboard on the same day
    const focused = document.activeElement?.dataset?.date;
    const blanks = (new Date(list[0].ms).getDay() + 6) % 7;
    $("month-grid").replaceChildren(
      ...Array.from({ length: blanks }, () => el("span", { class: "date blank" })),
      ...list.map((day) => cell(day, today)),
    );
    if (focused) $("month-grid").querySelector(`[data-date="${focused}"]`)?.focus();
    $("month-legend").replaceChildren(...(scored.length ? legend() : []));

    renderMessage();
    renderDetail(scored.find((day) => day.date === selected) ?? null);
  }

  /** Reads the workdays of this month that are not read yet, and today again */
  function refresh() {
    if (!settings) return Promise.resolve();
    if (loading) return loading;
    loading = (async () => {
      const now = Date.now();
      const today = C.localDate(now);
      const dates = monthDays(now)
        .filter((ms) => C.isWorkday(settings, ms))
        .map(C.localDate)
        .filter((date) => date === today || (date < today && !days.has(date)));
      // Each day on its own: without stats.month, today still shows
      const results = await Promise.allSettled(dates.map((date) => hindsight.call("stats.day_by_category", { date })));
      results.forEach((result, i) => {
        if (result.status === "fulfilled") days.set(dates[i], result.value);
      });
      failed = results.find((result) => result.status === "rejected")?.reason ?? null;
      if (failed) console.error(failed);
      loaded = true;
      loading = null;
      render();
    })();
    return loading;
  }

  const isOpen = () => !$("view-history").hidden;

  function setLanguage(value) {
    lang = value;
    T = I.text(lang);
    $("month-grid").setAttribute("aria-label", T.review.title);
    $("review-retry").textContent = T.review.retry;
    render();
  }

  /** The settings, after each change */
  function setGoals(value) {
    settings = value;
    render();
    if (isOpen()) refresh();
  }

  /** `helpers`, from main.js: nameOf(target), goalLine(goal, seconds, name) for a goal's line,
   * and today() for the timer's state */
  function init(helpers) {
    main = helpers;
    $("review-retry").addEventListener("click", refresh);
    setLanguage(lang);
    setInterval(() => {
      if (isOpen()) refresh();
    }, 60 * 1000);
  }

  globalThis.FocusReview = { init, setLanguage, setGoals, open: refresh };
})();
