// store.js 的测试：交给岛的内容看设置和插件窗口。跑法：node --test
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";

/** 在一个假的 Hindsight 里加载后台用的脚本。岛收到的调用按顺序记在 `island` 里，发出的通知记在
 * `sent` 里 */
function load() {
  const rows = new Map();
  const island = [];
  const sent = [];
  // 2026-10-21 是周三
  let now = new Date(2026, 9, 21, 9, 0).getTime();
  const ctx = {
    Date: class extends Date {
      static now() {
        return now;
      }
    },
    Math,
    console,
    navigator: { language: "zh-CN" },
    hindsight: {
      async call(method, args = {}) {
        const { sql, params = [] } = args;
        if (method.startsWith("island.")) {
          island.push(method);
          return;
        }
        if (method === "notifications.send") {
          sent.push({ ...args });
          return;
        }
        if (method === "db.query") return rows.has(params[0]) ? [rows.get(params[0])] : [];
        if (sql.startsWith("CREATE")) return { changes: 0 };
        const key = sql.startsWith("INSERT") ? params[0] : params[1];
        if (sql.startsWith("INSERT")) {
          if (rows.has(key)) return { changes: 0 };
          rows.set(key, { value: params[1], version: 0 });
        } else {
          const previous = rows.get(key);
          if (!previous || previous.version !== params[2]) return { changes: 0 };
          rows.set(key, { value: params[0], version: previous.version + 1 });
        }
        return { changes: 1 };
      },
    },
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const file of ["i18n.js", "core.js", "history.js", "island.js", "store.js"]) {
    vm.runInContext(fs.readFileSync(new URL(`../${file}`, import.meta.url), "utf8"), ctx);
  }
  return {
    C: ctx.FocusCore,
    store: ctx.FocusStore,
    island,
    sent,
    now: () => now,
    wait: (ms) => {
      now += ms;
    },
  };
}

const code = { id: "code", name: "编程", superCategory: { id: "work", name: "工作" } };

test("开了「最小化到灵动岛」，窗口最小化或者关着，计时才上岛", async () => {
  const { C, store, island, now, wait } = load();
  await store.saveSettings(C.withDefaults({ minimizeToIsland: true }));
  await store.setWindow("open");
  await store.apply({ type: "focus", at: now(), event: { app: "Code", category: code } });
  await store.apply({ type: "command", name: "start" });
  // 窗口开着：不上岛
  assert.equal(island.at(-1), "island.hide");

  const tick = async (window) => {
    await store.setWindow(window);
    wait(1000);
    await store.apply({ type: "tick" });
    return island.at(-1);
  };
  assert.equal(await tick("minimized"), "island.show");
  assert.equal(await tick("open"), "island.hide");
  assert.equal(await tick("closed"), "island.show");

  // 关掉设置：窗口关着也不上岛
  await store.saveSettings(C.withDefaults({ minimizeToIsland: false }));
  assert.equal(await tick("closed"), "island.hide");
});

test("还没开始也上岛；「退出」以后最小化、关掉都不上岛，窗口、页面再打开以后照常", async () => {
  const { C, store, island, wait } = load();
  await store.saveSettings(C.withDefaults({ minimizeToIsland: true }));
  const tick = async (window) => {
    await store.setWindow(window);
    wait(1000);
    await store.apply({ type: "tick" });
    return island.at(-1);
  };
  assert.equal(await tick("closed"), "island.show");

  await store.quit();
  assert.equal(island.at(-1), "island.hide");
  assert.equal(await tick("closed"), "island.hide");
  assert.equal(await tick("minimized"), "island.hide");
  // 窗口再打开：开着时照样不上岛，再最小化就上岛
  assert.equal(await tick("open"), "island.hide");
  assert.equal(await tick("minimized"), "island.show");

  // 页面再打开（主窗口里的页面没有 window.changed）。这一边上次交的内容和现在一样，但岛是「退出」
  // 时直接撤下的，照样要再交
  await store.quit();
  await store.setQuit(false);
  wait(1000);
  await store.apply({ type: "tick" });
  assert.equal(island.at(-1), "island.show");
});

test("通知带着 sound 交给 Hindsight：计时提示音关着不响，打开了休息提醒响", async () => {
  for (const timerSound of [false, true]) {
    const { C, store, sent, now, wait } = load();
    await store.saveSettings(C.withDefaults({ timerSound }));
    await store.apply({ type: "focus", at: now(), event: { app: "Code", category: code } });
    await store.apply({ type: "command", name: "start" });
    wait(45 * C.MINUTE);
    await store.apply({ type: "tick" });
    assert.deepEqual(sent, [{ body: "已经工作 45 分钟了，休息 15 分钟吧。", sound: timerSound }]);
  }
});

test("工作日切到工作就自己开始计时，提醒一声；点过暂停、休息日都不会自己开始", async () => {
  const { C, store, sent, now, wait } = load();
  const focus = (category) => store.run({ type: "focus", at: now(), event: { app: "x", category } });
  assert.equal((await focus(null)).phase, "idle");
  assert.equal((await store.run({ type: "tick" })).phase, "idle");
  const started = await focus(code);
  assert.equal(started.phase, "working");
  assert.equal(started.phaseSince, now());
  assert.deepEqual(sent.map((n) => n.body), [C.message("workStart", { work: 45 }, "zh-CN")]);

  await store.run({ type: "command", name: "pause" });
  await focus(null);
  assert.equal((await focus(code)).phase, "paused");

  // 10-24 是周六
  wait(3 * 24 * 60 * C.MINUTE);
  assert.equal((await focus(code)).phase, "idle");
  assert.equal(sent.length, 1);
});

test("工作 10 分钟后退出，两小时后再开：不弹提醒，不多记，回到工作才开始下一段", async () => {
  const { C, store, sent, now, wait } = load();
  const focus = (category) => store.run({ type: "focus", at: now(), event: { app: "x", category } });
  await focus(code);
  for (let i = 0; i < 40; i++) {
    wait(15 * 1000);
    await store.run({ type: "tick" });
  }
  sent.length = 0;
  wait(2 * 60 * C.MINUTE);
  for (let i = 0; i < 5; i++) {
    const s = await store.run({ type: "tick" });
    assert.equal(s.phase, "waiting");
    assert.equal(s.rounds, 0);
    wait(15 * 1000);
  }
  assert.deepEqual(sent, []);
  assert.equal((await focus(code)).phase, "working");
  assert.equal(sent.length, 1);
});

test("干活干过零点，一直没换窗口：新的一天自己接着开始", async () => {
  const { C, store, sent, now, wait } = load();
  await store.run({ type: "focus", at: now(), event: { app: "x", category: code } });
  const date = C.localDate(now());
  let s;
  for (let i = 0; C.localDate(now()) === date; i++) {
    wait(15 * 1000);
    s = await store.run({ type: "tick" });
  }
  assert.equal(s.phase, "working");
  assert.equal(s.phaseSince, now());
  assert.equal(sent.at(-1).body, C.message("workStart", { work: 45 }, "zh-CN"));
});

test("工作时关掉，第二天早上打开：不会自己开始，切到工作才开始", async () => {
  const { C, store, sent, now, wait } = load();
  const focus = (category) => store.run({ type: "focus", at: now(), event: { app: "x", category } });
  await focus(code);
  wait(23 * 60 * C.MINUTE);
  sent.length = 0;
  for (let i = 0; i < 5; i++) {
    assert.equal((await store.run({ type: "tick" })).phase, "idle");
    wait(15 * 1000);
  }
  assert.deepEqual(sent, []);
  assert.equal((await focus(code)).phase, "working");
});
