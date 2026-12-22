// The page, in three tabs: "Today" says what is going on and how long is left, "History" (see
// review.js) shows this month's goals, "Settings" changes the settings. A change in Settings is
// saved at once, as in Hindsight's own settings.
(() => {
  const C = FocusCore;
  const I = FocusI18n;
  // The system language until the settings are read, see applyLanguage()
  let lang = I.locale();
  let T = I.text(lang);
  let S = T.settings;
  // Monday first, as in most calendars
  const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

  const $ = (id) => document.getElementById(id);

  let settings = null;
  let state = null;
  // Today's statistics, from stats.day_by_category
  let items = [];
  let categories = [];
  let supers = [];

  /** Makes an element. Text goes in as text nodes, so names from the user are never parsed as
   * HTML. `on…` attributes become event listeners: the page cannot use inline handlers */
  function el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (key === "class") node.className = value;
      else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
      else if (value === true) node.setAttribute(key, "");
      else if (value !== false && value != null) node.setAttribute(key, String(value));
    }
    for (const child of children.flat()) {
      if (child != null) node.append(child);
    }
    return node;
  }

  // Icons on a 24 × 24 grid. `fill`: filled shapes, otherwise lines
  const ICONS = {
    play: { fill: true, shapes: [["path", { d: "M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" }]] },
    pause: {
      fill: true,
      shapes: [
        ["rect", { x: 6, y: 5, width: 4, height: 14, rx: 1.2 }],
        ["rect", { x: 14, y: 5, width: 4, height: 14, rx: 1.2 }],
      ],
    },
    plus: { fill: false, shapes: [["path", { d: "M12 5v14M5 12h14" }]] },
    x: { fill: false, shapes: [["path", { d: "M7 7l10 10M17 7L7 17" }]] },
  };

  function icon(name) {
    const NS = "http://www.w3.org/2000/svg";
    const { fill, shapes } = ICONS[name];
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("class", fill ? "icon icon-fill" : "icon");
    for (const [tag, attrs] of shapes) {
      const shape = document.createElementNS(NS, tag);
      for (const [key, value] of Object.entries(attrs)) shape.setAttribute(key, String(value));
      svg.append(shape);
    }
    return svg;
  }

  /** `source` is what failed. The message stays until clearError() with the same source */
  function showError(e, source = "general") {
    console.error(e);
    const box = $("error");
    const text = source === "stats" ? T.review.loadError : T.error;
    box.textContent = I.format(text, { message: e?.message ?? String(e) });
    box.dataset.source = source;
    box.setAttribute("role", "alert");
    box.hidden = false;
  }

  function clearError(source) {
    if ($("error").dataset.source === source) $("error").hidden = true;
  }

  const clock = (ms) => {
    const total = Math.max(0, Math.floor(ms / 1000));
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
  };

  const encode = (target) => `${target.type}:${target.id}`;
  function decode(value) {
    const i = value.indexOf(":");
    return { type: value.slice(0, i), id: value.slice(i + 1) };
  }

  function nameOf(target) {
    const list = target.type === "super" ? supers : categories;
    return list.find((x) => x.id === target.id)?.name ?? target.id;
  }

  /** The color of a target in the main window, or null */
  function colorOf(target) {
    const list = target.type === "super" ? supers : categories;
    return C.safeColor(list.find((x) => x.id === target.id)?.color);
  }

  /** A small square in a category's color, as in the grid. `color` must have gone through
   * FocusCore.safeColor */
  const dot = (color) => el("span", { class: "dot", style: color ? `--c: ${color}` : null });

  /** The Lucide name of a target's icon in the main window, or null if this Hindsight does not
   * give plugins the icons yet */
  function iconOf(target) {
    const list = target.type === "super" ? supers : categories;
    const icon = list.find((x) => x.id === target.id)?.icon;
    return typeof icon === "string" ? icon : null;
  }

  /** A target's icon in its category's color, or a dot when this Hindsight gives no icons */
  function markOf(target) {
    const name = iconOf(target);
    const color = colorOf(target);
    if (!name) return dot(color);
    return el("span", { class: "mark", style: color ? `--c: ${color}` : null }, FocusIcons.svg(name, "icon"));
  }

  /** The name of a target, and what it is when a super-category and a category share the name */
  function labelOf(target) {
    const name = nameOf(target);
    const others = target.type === "super" ? categories : supers;
    if (!others.some((x) => x.name === name)) return name;
    return `${name} · ${target.type === "super" ? T.kind.super : T.kind.category}`;
  }
  const unitWord = (template) => template.replace("{n}", "").trim();

  // 系统是不是深色。跟随系统时，系统一换，页面跟着换
  const systemDark = matchMedia("(prefers-color-scheme: dark)");
  systemDark.addEventListener("change", () => applyAppearance());

  /** 按设置里的外观给页面换深浅色，见 style.css 的 [data-theme="dark"]。读到设置之前跟随系统 */
  function applyAppearance() {
    const look = settings?.appearance;
    const dark = look === "dark" || (look !== "light" && systemDark.matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }

  /** Puts the text that is not re-rendered in the language chosen in the settings */
  function applyLanguage() {
    lang = I.pick(settings?.language);
    T = I.text(lang);
    S = T.settings;
    document.documentElement.lang = lang;
    document.title = T.title;
    $("tab-today").textContent = T.tabs.today;
    $("tab-history").textContent = T.tabs.history;
    $("tab-settings").textContent = T.tabs.settings;
    $("trail").setAttribute("aria-label", T.ui.timelineLabel);
    FocusReview.setLanguage(lang);
    // renderCommands() sets the text of a button only when its command changes
    for (const id of ["primary", "second"]) delete $(id).dataset.command;
  }

  // --- Tabs ------------------------------------------------------------------------------

  function showTab(name, focus = false) {
    for (const tab of ["today", "history", "settings"]) {
      $(`tab-${tab}`).setAttribute("aria-selected", String(tab === name));
      $(`tab-${tab}`).tabIndex = tab === name ? 0 : -1;
      $(`tab-${tab}`).setAttribute("aria-controls", `view-${tab}`);
      $(`view-${tab}`).setAttribute("aria-labelledby", `tab-${tab}`);
      $(`view-${tab}`).hidden = tab !== name;
    }
    if (name === "history") FocusReview.open();
    if (focus) $(`tab-${name}`).focus();
  }

  /** Opens Settings at the section with this id */
  function openSettings(id) {
    showTab("settings");
    const node = $(id);
    if (!node) return;
    node.scrollIntoView({ behavior: "auto", block: "start" });
    node.querySelector("h2").focus({ preventScroll: true });
  }

  function watchTabs() {
    const names = ["today", "history", "settings"];
    for (const [i, name] of names.entries()) {
      $(`tab-${name}`).addEventListener("click", () => showTab(name));
      $(`tab-${name}`).addEventListener("keydown", (e) => {
        let next;
        if (e.key === "ArrowRight" || e.key === "ArrowDown") next = names[(i + 1) % names.length];
        if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = names[(i + names.length - 1) % names.length];
        if (e.key === "Home") next = names[0];
        if (e.key === "End") next = names[names.length - 1];
        if (next) {
          e.preventDefault();
          showTab(next, true);
        }
      });
    }
    showTab("today");
  }

  // --- Today: what is going on, and how long is left ---------------------------------------

  const COMMAND_ICONS = { start: "play", pause: "pause", resume: "play" };
  const timeOf = (ms) => new Date(ms).toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" });

  /** 这一页要写的：doing 在干嘛，left 还剩多少毫秒（null 不显示），before 数字上面的字，note 一句小字，
   * tone 标题的颜色，on 计时在不在走，commands 放哪几个按钮 */
  function describe(view, now) {
    const F = T.face;
    const { rhythm } = settings;
    const { focus } = view;
    const left = Math.max(0, C.blockMinutes(view, rhythm) * C.MINUTE - C.elapsed(view, now));
    // `on` is whether the time is running. When it is not, the number is gray
    const base = { doing: "", app: "", left, before: F.stoppedAt, note: "", tone: "", on: false, commands: [] };
    switch (view.phase) {
      case "idle":
        return C.isWorkday(settings, now)
          ? { ...base, doing: F.idle, before: F.block, note: F.noteIdle, commands: ["start"] }
          : { ...base, doing: F.offday, left: null, note: F.noteOffday, commands: ["workdays"] };
      case "working": {
        const working = { ...base, app: focus.app ?? "", commands: ["pause"] };
        if (view.slackSince !== null) {
          const rest = Math.max(0, rhythm.slackMinutes * C.MINUTE - (now - view.slackSince)) / 1000;
          const note = I.format(F.noteSlack, { m: Math.floor(rest / 60), s: Math.floor(rest % 60) });
          return { ...working, doing: F.slack, before: F.toRest, note, tone: "slack", on: true };
        }
        if (view.runningSince !== null) return { ...working, doing: F.work, before: F.toRest, on: true };
        const away = focus.kind === "away";
        return { ...working, app: "", doing: away ? F.away : F.stopped, note: away ? F.noteAway : F.noteBack };
      }
      case "slacking":
        return { ...base, doing: F.slack, note: I.format(F.noteSlacking, { n: rhythm.slackMinutes }), tone: "slack", commands: ["pause"] };
      case "paused":
        return { ...base, doing: F.paused, commands: ["resume"] };
      case "resting":
        return { ...base, doing: F.resting, left: Math.max(0, rhythm.restMinutes * C.MINUTE - (now - view.phaseSince)),
          before: F.restLeft, note: I.format(F.noteResting, { n: view.rounds }), tone: "rest", on: true, commands: ["more", "skip"] };
      default:
        return { ...base, doing: F.waiting, before: F.block, note: F.noteWaiting };
    }
  }

  // Each cell of the grid, and the cell the mouse is on
  let cells = [];
  let hovered = null;

  /** 每分钟一格，15 格一行。工作和摸鱼用分类的颜色，别的软件都是灰的。每秒跑一次，格子原地改，鼠标
   * 停着的不会丢 */
  function renderTrail(view, now) {
    const { rhythm } = settings;
    const resting = view.phase === "resting";
    const minutes = resting ? rhythm.restMinutes : C.blockMinutes(view, rhythm);
    // Over an hour, a cell is a few minutes
    const step = Math.ceil(minutes / 60);
    const spent = (resting ? now - view.phaseSince : C.elapsed(view, now)) / (step * C.MINUTE);
    cells = resting ? [] : C.trail(view, now, minutes, step).cells;
    const count = Math.ceil(minutes / step);
    const box = $("cells");
    while (box.children.length < count) box.append(el("i", { "data-i": box.children.length }));
    while (box.children.length > count) box.lastChild.remove();
    for (const [i, node] of [...box.children].entries()) {
      const kind = resting ? (i < spent ? "rest" : null) : cells[i]?.kind;
      node.className = kind ? `kind-${kind}` : "";
      // The cell of this minute fills up from the left
      node.style.setProperty("--full", `${Math.round(Math.min(1, spent - i) * 100)}%`);
      const color = kind === "work" || kind === "slack" ? cells[i].color : null;
      if (color) node.style.setProperty("--c", color);
      else node.style.removeProperty("--c");
    }
    renderTip();
  }

  /** 鼠标停着的那格：那时在用什么，几点到几点 */
  function renderTip() {
    const tip = $("tip");
    const top = hovered === null ? null : cells[hovered];
    tip.hidden = !top;
    if (!top) return;
    const node = $("cells").children[hovered];
    tip.replaceChildren(el("strong", {}, top.name ?? T.hidden), ` ${timeOf(top.start)} – ${timeOf(top.end)}`);
    const half = tip.offsetWidth / 2;
    const x = Math.min(Math.max(node.offsetLeft + node.offsetWidth / 2, half), $("trail").offsetWidth - half);
    tip.style.left = `${x}px`;
    tip.style.top = `${node.offsetTop - tip.offsetHeight - 6}px`;
  }

  function watchTrail() {
    const hover = (i) => {
      hovered = i;
      renderTip();
    };
    $("trail").addEventListener("mousemove", (e) => {
      const node = e.target.closest("[data-i]");
      hover(node ? Number(node.dataset.i) : null);
    });
    $("trail").addEventListener("mouseleave", () => hover(null));
  }

  /** The buttons stay the same nodes, so the keyboard stays on them when the command changes */
  function renderCommands(commands) {
    for (const [i, id] of ["primary", "second"].entries()) {
      const button = $(id);
      const command = commands[i];
      // The keyboard must not stay on a button that goes away
      if (!command && document.activeElement === button) $("primary").focus();
      button.hidden = !command;
      if (!command || button.dataset.command === command) continue;
      button.dataset.command = command;
      button.className = command === "start" || command === "resume" ? "button primary" : "button";
      const label = command === "workdays" ? T.face.offdayAction : I.format(T[command], { n: C.MORE_MINUTES });
      button.replaceChildren(...(COMMAND_ICONS[command] ? [icon(COMMAND_ICONS[command])] : []), label);
    }
  }

  function renderNow() {
    if (!settings) return;
    const now = Date.now();
    // 没存下来的一次检查：时限一到页面马上变，不等后台
    const view = C.step(C.wake(state, settings, now) ?? state, settings, { type: "tick" }, now, lang).state;
    const d = describe(view, now);
    const page = $("view-today");
    page.dataset.tone = d.tone;
    page.dataset.on = String(d.on);
    $("doing").textContent = d.doing;
    $("app").textContent = d.app;
    $("app").hidden = !d.app;
    $("note").textContent = d.note;
    $("left").hidden = d.left === null;
    $("trail").hidden = d.left === null;
    if (d.left !== null) {
      $("before").textContent = d.before;
      // Rounded up, so that it starts at the full time and reaches 0:00 as the time runs out
      const time = clock(d.left + 999);
      $("num").classList.toggle("long", time.length > 5);
      $("num").classList.toggle("one", time.startsWith("1"));
      $("num").replaceChildren(...time.split(/(:)/).map((x) => (x === ":" ? el("s", {}, x) : x)));
      renderTrail(view, now);
    }
    renderCommands(d.commands);
  }

  let running = false;

  async function runCommand(e) {
    const { command } = e.currentTarget.dataset;
    // A double click would press the next command of the same button. The button is not disabled
    // meanwhile, as it would lose the keyboard focus
    if (running || e.detail > 1) return;
    if (command === "workdays") {
      openSettings("settings-workdays");
      return;
    }
    running = true;
    try {
      state = await FocusStore.run({ type: "command", name: command });
      renderNow();
    } catch (err) {
      showError(err);
    } finally {
      running = false;
    }
  }

  // --- Goals -----------------------------------------------------------------------------

  /** 一个目标一行：名字、用了多久、目标是多少。「今天」和「回顾」都用 */
  function goalLine(goal, seconds, name) {
    const level = C.goalLevel(goal, seconds);
    const time = (minutes) => C.formatMinutes(minutes, lang);
    const used = Math.floor(seconds / 60);
    const target = goal.rule === "atLeast" ? time(goal.minutes) : I.format(T.face.most, { time: time(goal.minutes) });
    const said = level === "over" ? I.format(T.face.over, { time: time(Math.max(1, used - goal.minutes)) })
      : level === "done" ? T.face.enough
        : `/ ${target}`;
    return el(
      "span",
      { class: `goal ${level ?? ""}` },
      dot(colorOf(goal.target)),
      el("span", { class: "goal-name" }, name),
      el("span", { class: "goal-time" }, el("b", {}, time(used)), ` ${said}`),
    );
  }

  function renderGoals() {
    if (!settings) return;
    const line = (goal) =>
      goalLine(goal, C.totalSeconds(items, goal.target), I.format(T.face.today, { name: nameOf(goal.target) }));
    $("goals").setAttribute("aria-label", T.ui.goalsEdit);
    $("goals").replaceChildren(...(settings.goals.length ? settings.goals.map(line) : [S.addGoal]));
  }

  // --- Settings --------------------------------------------------------------------------

  let saving = Promise.resolve();

  /** Saves the settings as they are now, in the order of the changes. A failed save shows the
   * error until a later one goes through */
  function persist() {
    FocusReview.setGoals(settings);
    const value = JSON.parse(JSON.stringify(settings));
    saving = saving.then(() => FocusStore.saveSettings(value))
      .then(() => clearError("save"), (e) => showError(e, "save"));
    renderNow();
    renderGoals();
  }

  function section(id, title, ...rows) {
    return el(
      "section",
      { class: "section", id },
      el("h2", { tabindex: -1 }, title),
      ...rows,
    );
  }

  /** A row with its label on the left and `control` on the right */
  let controlLabelId = 0;
  function row(label, description, control) {
    const labelId = `control-label-${++controlLabelId}`;
    const descriptionId = `${labelId}-description`;
    const node = el(
      "div",
      { class: "row" },
      el(
        "div",
        { class: "text" },
        el("span", { class: "label", id: labelId }, label),
        description ? el("span", { class: "description", id: descriptionId }, description) : null,
      ),
      el("div", { class: "control" }, control),
    );
    for (const input of node.querySelectorAll("input, select")) {
      if (!input.hasAttribute("aria-label")) input.setAttribute("aria-labelledby", labelId);
      if (description) input.setAttribute("aria-describedby", descriptionId);
    }
    return node;
  }

  /** A select of every super-category and category. With `placeholder`, it starts on an empty
   * first option and leaves out `taken` */
  function targetSelect(selected, onchange, { placeholder, taken = [], className = "", ariaLabel, focusKey } = {}) {
    const skip = new Set(taken.map(encode));
    const option = (target, name) =>
      skip.has(encode(target))
        ? null
        : el(
            "option",
            { value: encode(target), selected: selected != null && encode(selected) === encode(target) },
            name,
          );
    return el(
      "select",
      { class: `select ${className}`, "aria-label": ariaLabel, "data-focus": focusKey,
        onchange: (e) => onchange(decode(e.target.value)) },
      placeholder ? el("option", { value: "", selected: true, disabled: true }, placeholder) : null,
      el("optgroup", { label: T.kind.super }, supers.map((s) => option({ type: "super", id: s.id }, s.name))),
      el(
        "optgroup",
        { label: T.kind.category },
        categories.map((c) => option({ type: "category", id: c.id }, c.name)),
      ),
    );
  }

  /** A number input that writes a whole number between `min` and `max` through `set` */
  function numberInput(value, min, max, set, { label, focusKey } = {}) {
    return el("input", {
      class: "number",
      type: "number",
      inputmode: "numeric",
      min,
      max,
      step: 1,
      value,
      "aria-label": label,
      "data-focus": focusKey,
      onchange: (e) => {
        const n = Math.round(Number(e.target.value));
        const clamped = Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
        e.target.value = clamped;
        set(clamped);
        persist();
      },
    });
  }

  function minutesControl(value, max, set, focusKey, label) {
    const unit = unitWord(T.units.minutes);
    return [numberInput(value, 1, max, set, { focusKey, label: `${label} (${unit})` }), el("span", { class: "unit" }, unit)];
  }

  /** An on/off switch */
  function toggle(on, set, focusKey) {
    return el("input", {
      type: "checkbox",
      role: "switch",
      class: "switch",
      checked: on,
      "data-focus": focusKey,
      onchange: (e) => {
        set(e.target.checked);
        persist();
      },
    });
  }

  function iconButton(name, label, onclick) {
    return el("button", { type: "button", class: "icon-button", "aria-label": label, title: label, onclick }, icon(name));
  }

  /** 「界面」一节：岛、语言、外观 */
  function interfaceSection() {
    const choice = settings.language ?? "system";
    const language = el(
      "select",
      {
        class: "select",
        "data-focus": "language",
        onchange: (e) => {
          settings.language = e.target.value;
          applyLanguage();
          persist();
          renderSettings();
        },
      },
      ["system", ...I.LOCALES].map((value) =>
        el("option", { value, selected: value === choice }, value === "system" ? S.system : I.NAMES[value]),
      ),
    );
    const look = settings.appearance ?? "system";
    const appearance = el(
      "select",
      {
        class: "select",
        "data-focus": "appearance",
        onchange: (e) => {
          settings.appearance = e.target.value;
          applyAppearance();
          persist();
        },
      },
      ["system", "light", "dark"].map((value) => el("option", { value, selected: value === look }, S[value])),
    );
    const toIsland = toggle(
      settings.minimizeToIsland === true,
      (on) => {
        settings.minimizeToIsland = on;
        // 「隐藏」跟着出现、消失
        renderSettings();
      },
      "minimize-to-island",
    );
    // 开了「在灵动岛上显示计时」才有得隐藏
    const quit = settings.minimizeToIsland === true
      ? row(
          S.quit,
          S.quitHint,
          el("button", { type: "button", class: "button small", "data-focus": "quit", onclick: quitIsland }, S.quitButton),
        )
      : null;
    return section(
      "settings-interface",
      S.interface,
      row(S.minimizeToIsland, S.minimizeToIslandHint, toIsland),
      quit,
      row(S.languageLabel, null, language),
      row(S.appearanceLabel, null, appearance),
    );
  }

  /** 设置里的「隐藏岛上的计时」：撤下岛，之后关窗口、最小化都不上岛，直到窗口再打开。插件关不了自己的窗口，
   * 窗口留着 */
  async function quitIsland(e) {
    const button = e.currentTarget;
    button.disabled = true;
    try {
      await FocusStore.quit();
    } catch (err) {
      showError(err);
    } finally {
      button.disabled = false;
    }
  }

  function workdaysSection() {
    const day = (d) =>
      el(
        "button",
        {
          type: "button",
          class: "day",
          "aria-label": `${S.workdays}: ${new Intl.DateTimeFormat(lang, { weekday: "long" }).format(new Date(2024, 0, 7 + d))}`,
          "data-focus": `workday-${d}`,
          "aria-pressed": String(settings.workdays.includes(d)),
          onclick: (e) => {
            const on = !settings.workdays.includes(d);
            settings.workdays = on
              ? [...settings.workdays, d].sort()
              : settings.workdays.filter((x) => x !== d);
            e.currentTarget.setAttribute("aria-pressed", String(on));
            persist();
          },
        },
        T.weekdays[d],
      );
    return section(
      "settings-workdays",
      S.workdays,
      el("div", { class: "days", role: "group", "aria-label": S.workdays }, WEEK_ORDER.map(day)),
      el("p", { class: "description" }, S.workdaysHint),
    );
  }

  function goalEditRow(goal, i) {
    const hours = unitWord(T.units.hours);
    const minutes = unitWord(T.units.minutes);
    // The row stays as it is, so that the click or Tab that leaves one box still lands in the next
    const setTime = (h, m) => {
      goal.minutes = Math.max(1, h * 60 + m);
      hoursInput.value = Math.floor(goal.minutes / 60);
      minutesInput.value = goal.minutes % 60;
    };
    const hoursInput = numberInput(Math.floor(goal.minutes / 60), 0, 24, (h) => setTime(h, goal.minutes % 60),
      { label: T.ui.hoursLabel, focusKey: `goal-${i}-hours` });
    const minutesInput = numberInput(goal.minutes % 60, 0, 59, (m) => setTime(Math.floor(goal.minutes / 60), m),
      { label: T.ui.minutesLabel, focusKey: `goal-${i}-minutes` });
    return el(
      "div",
      { class: "row goal-edit", role: "group", "aria-label": nameOf(goal.target) },
      el(
        "div",
        { class: "goal-edit-line" },
        targetSelect(goal.target, (t) => {
          goal.target = t;
          persist();
          renderSettings(`goal-${i}-target`);
        }, { className: "grow", ariaLabel: T.ui.targetLabel, focusKey: `goal-${i}-target` }),
        iconButton("x", I.format(T.ui.removeGoal, { name: nameOf(goal.target) }), () => {
          settings.goals.splice(i, 1);
          persist();
          renderSettings(settings.goals.length ? `goal-${Math.min(i, settings.goals.length - 1)}-target` : "add-goal");
        }),
      ),
      el(
        "div",
        { class: "goal-edit-line" },
        el(
          "select",
          {
            class: "select",
            "aria-label": T.ui.ruleLabel,
            "data-focus": `goal-${i}-rule`,
            onchange: (e) => {
              goal.rule = e.target.value;
              persist();
            },
          },
          el("option", { value: "atLeast", selected: goal.rule === "atLeast" }, S.atLeast),
          el("option", { value: "atMost", selected: goal.rule === "atMost" }, S.atMost),
        ),
        hoursInput,
        el("span", { class: "unit" }, hours),
        minutesInput,
        el("span", { class: "unit" }, minutes),
      ),
    );
  }

  function goalsSection() {
    const add = el(
      "button",
      {
        type: "button",
        class: "button small",
        "data-focus": "add-goal",
        onclick: () => {
          settings.goals.push({ target: { type: "super", id: "work" }, rule: "atLeast", minutes: 60 });
          persist();
          renderSettings(`goal-${settings.goals.length - 1}-target`);
        },
      },
      icon("plus"),
      S.addGoal,
    );
    return section("settings-goals", S.goals, ...settings.goals.map(goalEditRow), add);
  }

  function rhythmSection() {
    const r = settings.rhythm;
    return section(
      "settings-rhythm",
      S.rhythm,
      row(S.workFor, null, minutesControl(r.workMinutes, 240, (v) => (r.workMinutes = v), "rhythm-work", S.workFor)),
      row(S.restFor, null, minutesControl(r.restMinutes, 120, (v) => (r.restMinutes = v), "rhythm-rest", S.restFor)),
      row(S.slackFor, null, minutesControl(r.slackMinutes, 120, (v) => (r.slackMinutes = v), "rhythm-slack", S.slackFor)),
      row(
        S.timerSound,
        S.timerSoundHint,
        toggle(settings.timerSound === true, (on) => (settings.timerSound = on), "timer-sound"),
      ),
    );
  }

  /** The categories and super-categories in `settings.rhythm[key]`, with a select to add more */
  function targetsRow(key, label) {
    const list = settings.rhythm[key];
    const chips = list.map((target, i) =>
      el(
        "span",
        { class: "chip" },
        markOf(target),
        el("span", { class: "chip-name" }, labelOf(target)),
        iconButton("x", I.format(T.ui.removeCategory, { name: nameOf(target) }), () => {
          list.splice(i, 1);
          persist();
          renderSettings(`category-${key}-add`);
        }),
      ),
    );
    return el(
      "div",
      { class: "row chips-row" },
      el("span", { class: "label" }, label),
      el(
        "div",
        { class: "chips" },
        chips.length ? chips : el("span", { class: "none" }, S.none),
        targetSelect(
          null,
          (target) => {
            list.push(target);
            persist();
            renderSettings(`category-${key}-add`);
          },
          { placeholder: S.add, taken: list, className: "add", ariaLabel: I.format(T.ui.categoryAdd, { name: label }),
            focusKey: `category-${key}-add` },
        ),
      ),
    );
  }

  function categoriesSection() {
    const r = settings.rhythm;
    // What the timer does in a category in neither list, said by the option itself
    const neutral = el(
      "select",
      {
        class: "select",
        "data-focus": "category-neutral",
        onchange: (e) => {
          r.neutral = e.target.value;
          persist();
        },
      },
      el("option", { value: "keep", selected: r.neutral === "keep" }, S.neutralKeep),
      el("option", { value: "pause", selected: r.neutral !== "keep" }, S.neutralPause),
    );
    return section(
      "settings-categories",
      S.categories,
      targetsRow("work", S.work),
      targetsRow("slack", S.slack),
      row(S.neutral, S.neutralHint, neutral),
    );
  }

  function renderSettings(focusKey = null) {
    const box = $("view-settings");
    const restore = focusKey ?? (box.contains(document.activeElement) ? document.activeElement.dataset.focus : null);
    box.replaceChildren(
      rhythmSection(),
      categoriesSection(),
      goalsSection(),
      workdaysSection(),
      interfaceSection(),
    );
    if (restore) [...box.querySelectorAll("[data-focus]")].find((node) => node.dataset.focus === restore)?.focus({ preventScroll: !focusKey });
  }

  // --- Start -----------------------------------------------------------------------------

  async function refreshState() {
    try {
      state = (await FocusStore.read("state")).value;
      renderNow();
      clearError("state");
    } catch (e) {
      showError(e, "state");
    }
  }

  async function refreshGoals() {
    try {
      items = await hindsight.call("stats.day_by_category", { date: C.localDate(Date.now()) });
      renderGoals();
      clearError("stats");
    } catch (e) {
      showError(e, "stats");
    }
  }

  /** Reads everything the page needs. Returns whether it worked */
  async function load() {
    try {
      // 页面又打开了：「隐藏」到此为止。在主窗口里打开的页面没有 window.changed，靠这里
      await FocusStore.setQuit(false);
      settings = await FocusStore.settings();
      applyAppearance();
      applyLanguage();
      [categories, supers] = await Promise.all([
        hindsight.call("categories.list"),
        hindsight.call("super_categories.list"),
      ]);
      renderSettings();
      await refreshState();
      FocusReview.setGoals(settings);
      clearError("load");
      return true;
    } catch (e) {
      showError(e, "load");
      return false;
    }
  }

  async function start() {
    FocusReview.init({ nameOf, goalLine, today: () => state });
    applyAppearance();
    applyLanguage();
    watchTabs();
    $("goals").addEventListener("click", () => openSettings("settings-goals"));
    for (const id of ["primary", "second"]) $(id).addEventListener("click", runCommand);
    watchTrail();
    while (!(await load())) await new Promise((resolve) => setTimeout(resolve, 3000));
    await refreshGoals();
    setInterval(renderNow, 1000);
    // Often, so that the focus shows soon after a switch. Hindsight checks the focus every 5 s
    setInterval(refreshState, 2 * 1000);
    setInterval(refreshGoals, 30 * 1000);
  }

  start();
})();
