import type { StarterTemplate } from "../types";

export interface QuickPrompt {
  id: string;
  label: string;
  platform: "ios" | "android" | "web";
  prompt: string;
}

export const QUICK_PROMPTS: QuickPrompt[] = [
  {
    id: "qp_habit",
    label: "Habit tracker with streaks",
    platform: "ios",
    prompt:
      "Build an iOS daily habit tracker called Cadence with a circular progress ring, streak counters, category filter chips, an interactive bottom sheet to add new habits, and a weekly completion bar chart tab.",
  },
  {
    id: "qp_coffee",
    label: "Specialty coffee ordering",
    platform: "ios",
    prompt:
      "Build a specialty coffee mobile ordering app with featured seasonal drinks, category tabs, a slide-up drink customization sheet for milk, size, and espresso shots, a live cart count, and an interactive checkout screen.",
  },
  {
    id: "qp_budget",
    label: "Minimalist expense ledger",
    platform: "android",
    prompt:
      "Build a clean Material 3 personal finance tracker with monthly budget progress, income and expense logging sheet, category breakdown SVG chart, and searchable transaction history.",
  },
  {
    id: "qp_breath",
    label: "Guided breathwork timer",
    platform: "ios",
    prompt:
      "Build a calm guided breathing timer app with 4-7-8, Box Breathing, and Energize presets, an animated pulsing SVG ring syncing inhale/hold/exhale phases, session length picker, and completed session log.",
  },
];

const CADENCE_PREVIEW_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<title>Cadence</title>
<style>
  :root {
    --bg: #0D1015;
    --surface: #151A22;
    --surface-2: #1C222D;
    --border: rgba(255,255,255,0.08);
    --text: #F4F6FA;
    --muted: #8E98A8;
    --accent: #3B82F6;
    --accent-soft: rgba(59,130,246,0.16);
    --green: #22C55E;
  }
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  body {
    margin: 0;
    background: var(--bg);
    color: var(--text);
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", sans-serif;
    min-height: 100vh;
    padding-bottom: 88px;
  }
  .screen { display: none; padding: 54px 20px 20px; }
  .screen.active { display: block; }
  .kicker { font-size: 13px; color: var(--muted); font-weight: 500; margin-bottom: 4px; }
  h1 { font-size: 28px; letter-spacing: -0.025em; margin: 0 0 18px; font-weight: 700; }
  .hero-card {
    background: linear-gradient(145deg, #161D2A, #121721);
    border: 1px solid var(--border);
    border-radius: 22px;
    padding: 18px;
    display: flex;
    align-items: center;
    gap: 18px;
    margin-bottom: 18px;
  }
  .ring-wrap { position: relative; width: 82px; height: 82px; flex-shrink: 0; }
  .ring-label {
    position: absolute; inset: 0; display: flex; flex-direction: column;
    align-items: center; justify-content: center; font-weight: 700; font-size: 19px;
    font-variant-numeric: tabular-nums;
  }
  .ring-label span { font-size: 10px; color: var(--muted); font-weight: 500; margin-top: 1px; }
  .hero-meta h2 { margin: 0 0 4px; font-size: 17px; font-weight: 600; }
  .hero-meta p { margin: 0; font-size: 13px; color: var(--muted); line-height: 1.4; }
  .chips { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 14px; scrollbar-width: none; }
  .chips::-webkit-scrollbar { display: none; }
  .chip {
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--muted);
    padding: 8px 14px;
    border-radius: 999px;
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
    white-space: nowrap;
  }
  .chip.active { background: var(--accent); color: #fff; border-color: var(--accent); }
  .habit-list { display: flex; flex-direction: column; gap: 10px; }
  .habit-item {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 16px;
    padding: 14px;
    display: flex;
    align-items: center;
    gap: 13px;
    cursor: pointer;
    transition: transform 0.14s ease, border-color 0.14s ease;
  }
  .habit-item:active { transform: scale(0.985); }
  .habit-item.done { border-color: rgba(34,197,94,0.35); background: rgba(34,197,94,0.06); }
  .check {
    width: 28px; height: 28px; border-radius: 50%;
    border: 2px solid rgba(255,255,255,0.22);
    display: flex; align-items: center; justify-content: center; flex-shrink: 0;
    transition: background 0.15s ease, border-color 0.15s ease;
  }
  .habit-item.done .check { background: var(--green); border-color: var(--green); color: #052e16; }
  .habit-body { flex: 1; min-width: 0; }
  .habit-title { font-size: 15px; font-weight: 600; margin-bottom: 2px; }
  .habit-item.done .habit-title { color: #b7f5cd; }
  .habit-sub { font-size: 12px; color: var(--muted); }
  .streak { font-size: 12px; font-weight: 600; color: #F59E0B; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .fab {
    position: fixed; right: 20px; bottom: 84px;
    width: 52px; height: 52px; border-radius: 50%;
    background: var(--accent); color: #fff; border: none;
    box-shadow: 0 10px 28px rgba(59,130,246,0.35);
    font-size: 26px; display: flex; align-items: center; justify-content: center;
    cursor: pointer; z-index: 20;
  }
  .tabbar {
    position: fixed; left: 0; right: 0; bottom: 0; height: 70px;
    background: rgba(13,16,21,0.92);
    backdrop-filter: blur(18px);
    border-top: 1px solid var(--border);
    display: flex; justify-content: space-around; align-items: center;
    padding-bottom: 10px; z-index: 15;
  }
  .tab-btn {
    background: none; border: none; color: var(--muted);
    display: flex; flex-direction: column; align-items: center; gap: 3px;
    font-size: 11px; font-weight: 500; cursor: pointer; min-width: 68px;
  }
  .tab-btn.active { color: var(--accent); }
  .stat-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 16px; }
  .stat-card {
    background: var(--surface); border: 1px solid var(--border); border-radius: 18px; padding: 14px;
  }
  .stat-val { font-size: 24px; font-weight: 700; font-variant-numeric: tabular-nums; margin-bottom: 2px; }
  .stat-lbl { font-size: 12px; color: var(--muted); }
  .chart-card {
    background: var(--surface); border: 1px solid var(--border); border-radius: 18px; padding: 16px;
  }
  .bars { display: flex; align-items: flex-end; justify-content: space-between; height: 140px; padding-top: 16px; gap: 8px; }
  .bar-col { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 8px; height: 100%; justify-content: flex-end; }
  .bar { width: 100%; max-width: 28px; border-radius: 8px 8px 4px 4px; background: var(--accent); transition: height 0.25s ease; }
  .bar.dim { background: var(--surface-2); }
  .bar-day { font-size: 11px; color: var(--muted); font-weight: 500; }
  .sheet-backdrop {
    position: fixed; inset: 0; background: rgba(0,0,0,0.65);
    display: none; align-items: flex-end; z-index: 40;
  }
  .sheet-backdrop.open { display: flex; }
  .sheet {
    width: 100%; background: var(--surface);
    border-top-left-radius: 24px; border-top-right-radius: 24px;
    border-top: 1px solid var(--border);
    padding: 18px 20px 28px;
  }
  .sheet h3 { margin: 0 0 14px; font-size: 18px; }
  .field { margin-bottom: 12px; }
  .field label { display: block; font-size: 12px; color: var(--muted); margin-bottom: 6px; }
  .field input, .field select {
    width: 100%; padding: 12px 14px; border-radius: 12px;
    background: var(--bg); color: var(--text);
    border: 1px solid var(--border); font-size: 15px; outline: none;
  }
  .sheet-actions { display: flex; gap: 10px; margin-top: 14px; }
  .btn {
    flex: 1; padding: 13px; border-radius: 12px; border: none;
    font-size: 15px; font-weight: 600; cursor: pointer;
  }
  .btn-primary { background: var(--accent); color: #fff; }
  .btn-ghost { background: var(--surface-2); color: var(--text); }
</style>
</head>
<body>
  <section id="screen-today" class="screen active">
    <div class="kicker" id="date-label">Thursday</div>
    <h1>Today</h1>
    <div class="hero-card">
      <div class="ring-wrap">
        <svg width="82" height="82" viewBox="0 0 82 82">
          <circle cx="41" cy="41" r="34" fill="none" stroke="rgba(255,255,255,0.09)" stroke-width="7"></circle>
          <circle id="ring-arc" cx="41" cy="41" r="34" fill="none" stroke="#3B82F6" stroke-width="7" stroke-linecap="round" transform="rotate(-90 41 41)" stroke-dasharray="213.6" stroke-dashoffset="100"></circle>
        </svg>
        <div class="ring-label"><strong id="ring-pct">0%</strong><span>done</span></div>
      </div>
      <div class="hero-meta">
        <h2 id="hero-title">Keep the momentum</h2>
        <p id="hero-sub">Tap any habit below to mark it complete.</p>
      </div>
    </div>
    <div class="chips" id="filter-chips"></div>
    <div class="habit-list" id="habit-list"></div>
  </section>

  <section id="screen-stats" class="screen">
    <div class="kicker">Progress</div>
    <h1>Insights</h1>
    <div class="stat-grid">
      <div class="stat-card"><div class="stat-val" id="stat-best">14d</div><div class="stat-lbl">Longest streak</div></div>
      <div class="stat-card"><div class="stat-val" id="stat-rate">82%</div><div class="stat-lbl">Weekly rate</div></div>
    </div>
    <div class="chart-card">
      <div style="font-size:14px;font-weight:600;">Last 7 days</div>
      <div class="bars" id="weekly-bars"></div>
    </div>
  </section>

  <button class="fab" id="open-add" aria-label="Add habit">+</button>

  <nav class="tabbar">
    <button class="tab-btn active" data-tab="today">
      <svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="m9 12 2 2 4-4"/></svg>
      <span>Today</span>
    </button>
    <button class="tab-btn" data-tab="stats">
      <svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M18 20V10M12 20V4M6 20v-6"/></svg>
      <span>Insights</span>
    </button>
  </nav>

  <div class="sheet-backdrop" id="sheet">
    <div class="sheet">
      <h3>New habit</h3>
      <div class="field"><label>Habit name</label><input id="habit-name" placeholder="e.g. Evening journal" /></div>
      <div class="field">
        <label>Category</label>
        <select id="habit-cat">
          <option value="Wellness">Wellness</option>
          <option value="Focus">Focus</option>
          <option value="Movement">Movement</option>
        </select>
      </div>
      <div class="field"><label>Goal note</label><input id="habit-goal" placeholder="e.g. 15 min before bed" /></div>
      <div class="sheet-actions">
        <button class="btn btn-ghost" id="close-add">Cancel</button>
        <button class="btn btn-primary" id="save-habit">Add habit</button>
      </div>
    </div>
  </div>

<script>
  const KEY = "cadence_template_state_v1";
  const defaults = [
    { id: "1", title: "Morning sunlight walk", cat: "Movement", goal: "20 min outdoors", streak: 14, done: true },
    { id: "2", title: "Deep work block", cat: "Focus", goal: "90 min uninterrupted", streak: 9, done: true },
    { id: "3", title: "Read 25 pages", cat: "Focus", goal: "Non-fiction before 9pm", streak: 6, done: false },
    { id: "4", title: "Hydration target", cat: "Wellness", goal: "2.5 L water", streak: 11, done: false },
    { id: "5", title: "Mobility stretch", cat: "Movement", goal: "12 min cooldown", streak: 4, done: false }
  ];
  let habits = defaults;
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) habits = JSON.parse(saved);
  } catch (e) {}
  let filter = "All";
  const cats = ["All", "Wellness", "Focus", "Movement"];
  const weekly = [
    { d: "M", v: 70 }, { d: "T", v: 90 }, { d: "W", v: 85 },
    { d: "T", v: 100 }, { d: "F", v: 65 }, { d: "S", v: 80 }, { d: "S", v: 55 }
  ];

  document.getElementById("date-label").textContent = new Date().toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });

  function persist() { try { localStorage.setItem(KEY, JSON.stringify(habits)); } catch (e) {} }

  function render() {
    const doneCount = habits.filter((h) => h.done).length;
    const pct = habits.length ? Math.round((doneCount / habits.length) * 100) : 0;
    const circ = 213.6;
    document.getElementById("ring-arc").setAttribute("stroke-dashoffset", String(circ - (circ * pct) / 100));
    document.getElementById("ring-pct").textContent = pct + "%";
    document.getElementById("hero-title").textContent = pct === 100 ? "All habits complete" : doneCount + " of " + habits.length + " finished";
    document.getElementById("hero-sub").textContent = pct === 100 ? "Strong consistency today." : "Tap any item to check it off and extend your streak.";

    const chipsEl = document.getElementById("filter-chips");
    chipsEl.innerHTML = cats.map((c) => '<button class="chip ' + (filter === c ? "active" : "") + '" data-cat="' + c + '">' + c + "</button>").join("");
    chipsEl.querySelectorAll(".chip").forEach((btn) => {
      btn.onclick = () => { filter = btn.getAttribute("data-cat"); render(); };
    });

    const listEl = document.getElementById("habit-list");
    const visible = filter === "All" ? habits : habits.filter((h) => h.cat === filter);
    listEl.innerHTML = visible.map((h) => (
      '<div class="habit-item ' + (h.done ? "done" : "") + '" data-id="' + h.id + '">' +
        '<div class="check">' + (h.done ? '<svg width="15" height="15" fill="none" stroke="currentColor" stroke-width="3" viewBox="0 0 24 24"><path d="m5 13 4 4L19 7"/></svg>' : "") + "</div>" +
        '<div class="habit-body"><div class="habit-title">' + h.title + '</div><div class="habit-sub">' + h.cat + " · " + h.goal + "</div></div>" +
        '<div class="streak">' + h.streak + "d</div>" +
      "</div>"
    )).join("");
    listEl.querySelectorAll(".habit-item").forEach((el) => {
      el.onclick = () => {
        const id = el.getAttribute("data-id");
        habits = habits.map((h) => h.id === id ? { ...h, done: !h.done, streak: !h.done ? h.streak + 1 : Math.max(0, h.streak - 1) } : h);
        persist();
        render();
      };
    });

    const best = habits.reduce((m, h) => Math.max(m, h.streak), 0);
    document.getElementById("stat-best").textContent = best + "d";
    document.getElementById("stat-rate").textContent = Math.min(100, Math.round((pct + 78) / 2)) + "%";
    const barsEl = document.getElementById("weekly-bars");
    barsEl.innerHTML = weekly.map((w, i) => {
      const val = i === 6 ? pct : w.v;
      return '<div class="bar-col"><div class="bar ' + (val < 50 ? "dim" : "") + '" style="height:' + Math.max(10, val) + '%"></div><div class="bar-day">' + w.d + "</div></div>";
    }).join("");
  }

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.onclick = () => {
      const tab = btn.getAttribute("data-tab");
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b === btn));
      document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("active", s.id === "screen-" + tab));
    };
  });

  const sheet = document.getElementById("sheet");
  document.getElementById("open-add").onclick = () => sheet.classList.add("open");
  document.getElementById("close-add").onclick = () => sheet.classList.remove("open");
  document.getElementById("save-habit").onclick = () => {
    const title = document.getElementById("habit-name").value.trim();
    if (!title) return;
    const cat = document.getElementById("habit-cat").value;
    const goal = document.getElementById("habit-goal").value.trim() || "Daily check-in";
    habits = [{ id: String(Date.now()), title, cat, goal, streak: 1, done: false }, ...habits];
    document.getElementById("habit-name").value = "";
    document.getElementById("habit-goal").value = "";
    sheet.classList.remove("open");
    persist();
    render();
  };

  render();
</script>
</body>
</html>`;

const ROAST_PREVIEW_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<title>Roast & Co.</title>
<style>
  :root {
    --bg: #F7F5F2;
    --card: #FFFFFF;
    --text: #1B1815;
    --muted: #6E655E;
    --accent: #9A4A28;
    --border: rgba(27,24,21,0.08);
  }
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  body { margin: 0; background: var(--bg); color: var(--text); font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif; padding-bottom: 92px; }
  header { padding: 54px 20px 14px; display: flex; justify-content: space-between; align-items: flex-end; }
  header h1 { margin: 0; font-size: 26px; letter-spacing: -0.025em; }
  header span { font-size: 13px; color: var(--muted); }
  .banner {
    margin: 0 20px 18px; padding: 18px; border-radius: 22px;
    background: linear-gradient(135deg, #2D211A, #5B3420); color: #FBF7F3;
  }
  .banner small { opacity: 0.72; font-size: 12px; display: block; margin-bottom: 4px; }
  .banner h2 { margin: 0 0 6px; font-size: 20px; letter-spacing: -0.02em; }
  .banner p { margin: 0; font-size: 13px; opacity: 0.85; }
  .cats { display: flex; gap: 8px; padding: 0 20px 14px; overflow-x: auto; scrollbar-width: none; }
  .cat { padding: 8px 14px; border-radius: 999px; border: 1px solid var(--border); background: var(--card); color: var(--muted); font-size: 13px; font-weight: 500; cursor: pointer; white-space: nowrap; }
  .cat.active { background: var(--text); color: #fff; border-color: var(--text); }
  .grid { display: flex; flex-direction: column; gap: 10px; padding: 0 20px; }
  .drink {
    background: var(--card); border: 1px solid var(--border); border-radius: 18px;
    padding: 12px; display: flex; align-items: center; gap: 14px; cursor: pointer;
  }
  .swatch {
    width: 60px; height: 60px; border-radius: 14px; flex-shrink: 0;
    display: flex; align-items: center; justify-content: center; color: #fff; font-weight: 700; font-size: 18px;
  }
  .d-body { flex: 1; min-width: 0; }
  .d-name { font-size: 15px; font-weight: 600; }
  .d-note { font-size: 12px; color: var(--muted); margin-top: 2px; }
  .d-price { font-size: 15px; font-weight: 700; font-variant-numeric: tabular-nums; }
  .cart-bar {
    position: fixed; left: 16px; right: 16px; bottom: 20px;
    background: var(--text); color: #fff; border-radius: 18px;
    padding: 14px 18px; display: flex; justify-content: space-between; align-items: center;
    border: none; width: calc(100% - 32px); cursor: pointer; font-size: 15px; font-weight: 600;
    box-shadow: 0 12px 30px rgba(0,0,0,0.22);
  }
  .backdrop { position: fixed; inset: 0; background: rgba(0,0,0,0.52); display: none; align-items: flex-end; z-index: 30; }
  .backdrop.open { display: flex; }
  .sheet { width: 100%; background: var(--card); border-radius: 24px 24px 0 0; padding: 20px 20px 28px; }
  .sheet h3 { margin: 0 0 4px; font-size: 20px; }
  .opts { display: flex; gap: 8px; margin: 10px 0 16px; flex-wrap: wrap; }
  .opt { padding: 9px 14px; border-radius: 10px; border: 1px solid var(--border); background: var(--bg); color: var(--text); font-size: 13px; font-weight: 500; cursor: pointer; }
  .opt.active { background: var(--accent); color: #fff; border-color: var(--accent); }
  .cta { width: 100%; padding: 14px; border-radius: 14px; border: none; background: var(--accent); color: #fff; font-size: 15px; font-weight: 600; cursor: pointer; }
  .toast {
    position: fixed; top: 52px; left: 50%; transform: translateX(-50%);
    background: #1B1815; color: #fff; padding: 10px 16px; border-radius: 999px;
    font-size: 13px; font-weight: 500; opacity: 0; pointer-events: none; transition: opacity 0.2s; z-index: 50;
  }
  .toast.show { opacity: 1; }
</style>
</head>
<body>
  <div class="toast" id="toast">Added to order</div>
  <header>
    <div><span>Roast &amp; Co.</span><h1>Order ahead</h1></div>
    <span id="pickup-time">Ready in 8m</span>
  </header>
  <div class="banner">
    <small>Seasonal Release</small>
    <h2>Cardamom Honey Cortado</h2>
    <p>Double ristretto, toasted cardamom syrup, velvety oat milk.</p>
  </div>
  <div class="cats" id="cats"></div>
  <div class="grid" id="menu"></div>

  <button class="cart-bar" id="cart-btn" style="display:none;">
    <span id="cart-label">1 item</span>
    <span id="cart-total">$5.25</span>
  </button>

  <div class="backdrop" id="sheet">
    <div class="sheet">
      <h3 id="s-title"></h3>
      <div style="font-size:13px;color:var(--muted);margin-bottom:14px;" id="s-note"></div>
      <div style="font-size:12px;font-weight:600;color:var(--muted);">Size</div>
      <div class="opts" id="opt-size"></div>
      <div style="font-size:12px;font-weight:600;color:var(--muted);">Milk</div>
      <div class="opts" id="opt-milk"></div>
      <button class="cta" id="add-to-cart"></button>
    </div>
  </div>

<script>
  const drinks = [
    { id: "1", name: "Cardamom Cortado", cat: "Espresso", note: "Balanced, spiced honey finish", price: 5.25, color: "#9A4A28", code: "CC" },
    { id: "2", name: "Flat White", cat: "Espresso", note: "Microfoam over double shot", price: 4.95, color: "#5C3D2E", code: "FW" },
    { id: "3", name: "Kyoto Cold Brew", cat: "Cold", note: "16-hour slow drip, dark cocoa", price: 5.50, color: "#2D2A26", code: "KB" },
    { id: "4", name: "Matcha Tonic", cat: "Cold", note: "Ceremonial grade & citrus", price: 6.10, color: "#3D6B4F", code: "MT" },
    { id: "5", name: "Single-Origin Pour", cat: "Filter", note: "Washed Ethiopia, bergamot", price: 5.75, color: "#80523B", code: "PO" }
  ];
  let activeCat = "All";
  let cart = [];
  let selectedDrink = null;
  let size = "12 oz";
  let milk = "Oat";

  const cats = ["All", "Espresso", "Cold", "Filter"];
  const sizes = [{ l: "8 oz", d: -0.4 }, { l: "12 oz", d: 0 }, { l: "16 oz", d: 0.75 }];
  const milks = ["Oat", "Whole", "Almond"];

  function toast(msg) {
    const t = document.getElementById("toast");
    t.textContent = msg;
    t.classList.add("show");
    setTimeout(() => t.classList.remove("show"), 1800);
  }

  function render() {
    const catsEl = document.getElementById("cats");
    catsEl.innerHTML = cats.map((c) => '<button class="cat ' + (activeCat === c ? "active" : "") + '" data-c="' + c + '">' + c + "</button>").join("");
    catsEl.querySelectorAll(".cat").forEach((b) => b.onclick = () => { activeCat = b.getAttribute("data-c"); render(); });

    const menuEl = document.getElementById("menu");
    const list = activeCat === "All" ? drinks : drinks.filter((d) => d.cat === activeCat);
    menuEl.innerHTML = list.map((d) => (
      '<div class="drink" data-id="' + d.id + '">' +
        '<div class="swatch" style="background:' + d.color + '">' + d.code + "</div>" +
        '<div class="d-body"><div class="d-name">' + d.name + '</div><div class="d-note">' + d.note + "</div></div>" +
        '<div class="d-price">$' + d.price.toFixed(2) + "</div>" +
      "</div>"
    )).join("");
    menuEl.querySelectorAll(".drink").forEach((el) => {
      el.onclick = () => {
        selectedDrink = drinks.find((d) => d.id === el.getAttribute("data-id"));
        size = "12 oz"; milk = "Oat";
        openSheet();
      };
    });

    const bar = document.getElementById("cart-btn");
    if (cart.length) {
      bar.style.display = "flex";
      const sum = cart.reduce((s, item) => s + item.price, 0);
      document.getElementById("cart-label").textContent = cart.length + (cart.length === 1 ? " item · Place order" : " items · Place order");
      document.getElementById("cart-total").textContent = "$" + sum.toFixed(2);
    } else {
      bar.style.display = "none";
    }
  }

  function openSheet() {
    document.getElementById("s-title").textContent = selectedDrink.name;
    document.getElementById("s-note").textContent = selectedDrink.note;
    document.getElementById("opt-size").innerHTML = sizes.map((s) => '<button class="opt ' + (size === s.l ? "active" : "") + '" data-s="' + s.l + '">' + s.l + "</button>").join("");
    document.getElementById("opt-milk").innerHTML = milks.map((m) => '<button class="opt ' + (milk === m ? "active" : "") + '" data-m="' + m + '">' + m + "</button>").join("");
    document.querySelectorAll("[data-s]").forEach((b) => b.onclick = () => { size = b.getAttribute("data-s"); openSheet(); });
    document.querySelectorAll("[data-m]").forEach((b) => b.onclick = () => { milk = b.getAttribute("data-m"); openSheet(); });
    const delta = sizes.find((s) => s.l === size).d;
    const finalPrice = selectedDrink.price + delta;
    document.getElementById("add-to-cart").textContent = "Add · $" + finalPrice.toFixed(2);
    document.getElementById("sheet").classList.add("open");
  }

  document.getElementById("add-to-cart").onclick = () => {
    const delta = sizes.find((s) => s.l === size).d;
    cart.push({ name: selectedDrink.name, price: selectedDrink.price + delta });
    document.getElementById("sheet").classList.remove("open");
    toast("Added " + selectedDrink.name);
    render();
  };
  document.getElementById("sheet").onclick = (e) => {
    if (e.target.id === "sheet") e.target.classList.remove("open");
  };
  document.getElementById("cart-btn").onclick = () => {
    const count = cart.length;
    cart = [];
    toast("Order confirmed (" + count + " drink" + (count > 1 ? "s" : "") + ")");
    render();
  };

  render();
</script>
</body>
</html>`;

const LEDGER_PREVIEW_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<title>Ledger</title>
<style>
  :root {
    --bg: #0E1117;
    --surface: #161B22;
    --border: rgba(255,255,255,0.08);
    --text: #F0F3F6;
    --muted: #8B949E;
    --accent: #0EA5E9;
    --green: #22C55E;
    --red: #F87171;
  }
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  body { margin: 0; background: var(--bg); color: var(--text); font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 38px 18px 92px; }
  h1 { margin: 0 0 14px; font-size: 24px; letter-spacing: -0.02em; }
  .balance-card { background: var(--surface); border: 1px solid var(--border); border-radius: 20px; padding: 18px; margin-bottom: 16px; }
  .bal-lbl { font-size: 12px; color: var(--muted); }
  .bal-amt { font-size: 32px; font-weight: 700; font-variant-numeric: tabular-nums; margin: 4px 0 12px; }
  .bar-bg { height: 8px; border-radius: 99px; background: rgba(255,255,255,0.08); overflow: hidden; }
  .bar-fill { height: 100%; background: var(--accent); border-radius: 99px; transition: width 0.25s; }
  .row-meta { display: flex; justify-content: space-between; font-size: 12px; color: var(--muted); margin-top: 8px; font-variant-numeric: tabular-nums; }
  .tx-list { display: flex; flex-direction: column; gap: 8px; }
  .tx { background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: 13px 14px; display: flex; justify-content: space-between; align-items: center; }
  .tx-title { font-size: 14px; font-weight: 600; }
  .tx-cat { font-size: 12px; color: var(--muted); margin-top: 2px; }
  .tx-amt { font-size: 15px; font-weight: 600; font-variant-numeric: tabular-nums; }
  .neg { color: var(--text); }
  .pos { color: var(--green); }
  .fab {
    position: fixed; right: 18px; bottom: 22px; background: var(--accent); color: #fff;
    border: none; border-radius: 16px; padding: 14px 18px; font-size: 14px; font-weight: 600;
    cursor: pointer; box-shadow: 0 10px 24px rgba(14,165,233,0.35);
  }
  .backdrop { position: fixed; inset: 0; background: rgba(0,0,0,0.65); display: none; align-items: flex-end; }
  .backdrop.open { display: flex; }
  .sheet { width: 100%; background: var(--surface); border-radius: 22px 22px 0 0; padding: 18px 18px 28px; border-top: 1px solid var(--border); }
  .sheet input, .sheet select { width: 100%; padding: 12px; border-radius: 10px; background: var(--bg); color: var(--text); border: 1px solid var(--border); margin-bottom: 10px; font-size: 15px; }
  .toggle { display: flex; gap: 8px; margin-bottom: 12px; }
  .toggle button { flex: 1; padding: 10px; border-radius: 10px; border: 1px solid var(--border); background: var(--bg); color: var(--muted); font-weight: 600; cursor: pointer; }
  .toggle button.active { background: var(--accent); color: #fff; border-color: var(--accent); }
  .save { width: 100%; padding: 13px; border-radius: 12px; border: none; background: var(--accent); color: #fff; font-weight: 600; font-size: 15px; cursor: pointer; }
</style>
</head>
<body>
  <h1>Ledger</h1>
  <div class="balance-card">
    <div class="bal-lbl">Monthly budget remaining</div>
    <div class="bal-amt" id="remaining">$0.00</div>
    <div class="bar-bg"><div class="bar-fill" id="progress" style="width:45%"></div></div>
    <div class="row-meta"><span id="spent-lbl">Spent $0</span><span>Limit $2,400</span></div>
  </div>
  <div style="font-size:13px;font-weight:600;color:var(--muted);margin-bottom:10px;">Recent entries</div>
  <div class="tx-list" id="list"></div>
  <button class="fab" id="open">+ Add entry</button>

  <div class="backdrop" id="modal">
    <div class="sheet">
      <div style="font-size:17px;font-weight:700;margin-bottom:12px;">Log entry</div>
      <div class="toggle">
        <button id="t-exp" class="active">Expense</button>
        <button id="t-inc">Income</button>
      </div>
      <input id="e-title" placeholder="Description (e.g. Trader Joe's)" />
      <input id="e-amt" type="number" step="0.01" placeholder="Amount (USD)" />
      <select id="e-cat">
        <option>Groceries</option><option>Transit</option><option>Dining</option><option>Software</option><option>Salary</option>
      </select>
      <button class="save" id="save">Save entry</button>
    </div>
  </div>

<script>
  const LIMIT = 2400;
  let kind = "expense";
  let entries = [
    { title: "Monthly studio rent", cat: "Housing", amt: -1150, date: "Today" },
    { title: "Whole Foods Market", cat: "Groceries", amt: -84.20, date: "Yesterday" },
    { title: "Design contract payout", cat: "Income", amt: 640.00, date: "May 14" },
    { title: "Metro monthly pass", cat: "Transit", amt: -48.00, date: "May 12" }
  ];
  function render() {
    const spent = entries.filter((e) => e.amt < 0).reduce((s, e) => s + Math.abs(e.amt), 0);
    const rem = LIMIT - spent;
    document.getElementById("remaining").textContent = (rem < 0 ? "-$" : "$") + Math.abs(rem).toFixed(2);
    document.getElementById("spent-lbl").textContent = "Spent $" + spent.toFixed(0);
    document.getElementById("progress").style.width = Math.min(100, (spent / LIMIT) * 100) + "%";
    document.getElementById("list").innerHTML = entries.map((e) => (
      '<div class="tx">' +
        '<div><div class="tx-title">' + e.title + '</div><div class="tx-cat">' + e.cat + " · " + e.date + "</div></div>" +
        '<div class="tx-amt ' + (e.amt >= 0 ? "pos" : "neg") + '">' + (e.amt >= 0 ? "+$" : "-$") + Math.abs(e.amt).toFixed(2) + "</div>" +
      "</div>"
    )).join("");
  }
  document.getElementById("open").onclick = () => document.getElementById("modal").classList.add("open");
  document.getElementById("modal").onclick = (e) => { if (e.target.id === "modal") e.target.classList.remove("open"); };
  document.getElementById("t-exp").onclick = () => { kind = "expense"; document.getElementById("t-exp").classList.add("active"); document.getElementById("t-inc").classList.remove("active"); };
  document.getElementById("t-inc").onclick = () => { kind = "income"; document.getElementById("t-inc").classList.add("active"); document.getElementById("t-exp").classList.remove("active"); };
  document.getElementById("save").onclick = () => {
    const title = document.getElementById("e-title").value.trim();
    const amt = parseFloat(document.getElementById("e-amt").value);
    if (!title || isNaN(amt) || amt <= 0) return;
    entries.unshift({ title, cat: document.getElementById("e-cat").value, amt: kind === "income" ? amt : -amt, date: "Just now" });
    document.getElementById("e-title").value = "";
    document.getElementById("e-amt").value = "";
    document.getElementById("modal").classList.remove("open");
    render();
  };
  render();
</script>
</body>
</html>`;

export const STARTER_TEMPLATES: StarterTemplate[] = [
  {
    id: "tpl_cadence",
    name: "Cadence",
    category: "Productivity",
    platform: "ios",
    bundleId: "com.vibracode.cadence",
    description:
      "Daily habit tracker with a circular completion ring, category filters, streak tracking, weekly insights chart, and add-habit bottom sheet.",
    accentColor: "#3B82F6",
    previewHtml: CADENCE_PREVIEW_HTML,
    files: [
      {
        path: "app/_layout.tsx",
        language: "tsx",
        content: `import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

export default function RootLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: "#0D1015",
          borderTopColor: "rgba(255,255,255,0.08)",
        },
        tabBarActiveTintColor: "#3B82F6",
        tabBarInactiveTintColor: "#8E98A8",
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Today",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="checkmark-circle-outline" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="insights"
        options={{
          title: "Insights",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="bar-chart-outline" color={color} size={size} />
          ),
        }}
      />
    </Tabs>
  );
}
`,
      },
      {
        path: "app/index.tsx",
        language: "tsx",
        content: `import { useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useHabitStore } from "../state/useHabitStore";

const CATEGORIES = ["All", "Wellness", "Focus", "Movement"] as const;

export default function TodayScreen() {
  const { habits, toggleHabit } = useHabitStore();
  const [filter, setFilter] = useState<string>("All");

  const visible = filter === "All" ? habits : habits.filter((h) => h.category === filter);
  const completed = habits.filter((h) => h.done).length;
  const pct = habits.length ? Math.round((completed / habits.length) * 100) : 0;

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>Today</Text>
      <View style={styles.summaryCard}>
        <Text style={styles.pct}>{pct}%</Text>
        <Text style={styles.meta}>{completed} of {habits.length} habits complete</Text>
      </View>

      <View style={styles.chips}>
        {CATEGORIES.map((cat) => (
          <Pressable
            key={cat}
            onPress={() => setFilter(cat)}
            style={[styles.chip, filter === cat && styles.chipActive]}
          >
            <Text style={[styles.chipText, filter === cat && styles.chipTextActive]}>{cat}</Text>
          </Pressable>
        ))}
      </View>

      <FlatList
        data={visible}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ gap: 10 }}
        renderItem={({ item }) => (
          <Pressable onPress={() => toggleHabit(item.id)} style={styles.card}>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>{item.title}</Text>
              <Text style={styles.cardSub}>{item.category} · {item.goal}</Text>
            </View>
            <Text style={styles.streak}>{item.streak}d</Text>
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0D1015", padding: 20 },
  title: { color: "#F4F6FA", fontSize: 28, fontWeight: "700", marginBottom: 16 },
  summaryCard: {
    backgroundColor: "#151A22",
    borderRadius: 20,
    padding: 18,
    marginBottom: 16,
  },
  pct: { color: "#3B82F6", fontSize: 32, fontWeight: "700" },
  meta: { color: "#8E98A8", fontSize: 13, marginTop: 4 },
  chips: { flexDirection: "row", gap: 8, marginBottom: 14 },
  chip: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999, backgroundColor: "#151A22" },
  chipActive: { backgroundColor: "#3B82F6" },
  chipText: { color: "#8E98A8", fontSize: 13, fontWeight: "500" },
  chipTextActive: { color: "#FFFFFF" },
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#151A22",
    padding: 14,
    borderRadius: 16,
  },
  cardTitle: { color: "#F4F6FA", fontSize: 15, fontWeight: "600" },
  cardSub: { color: "#8E98A8", fontSize: 12, marginTop: 2 },
  streak: { color: "#F59E0B", fontWeight: "600", fontSize: 13 },
});
`,
      },
      {
        path: "state/useHabitStore.ts",
        language: "ts",
        content: `import { useState } from "react";

export interface Habit {
  id: string;
  title: string;
  category: "Wellness" | "Focus" | "Movement";
  goal: string;
  streak: number;
  done: boolean;
}

const INITIAL_HABITS: Habit[] = [
  { id: "1", title: "Morning sunlight walk", category: "Movement", goal: "20 min outdoors", streak: 14, done: true },
  { id: "2", title: "Deep work block", category: "Focus", goal: "90 min uninterrupted", streak: 9, done: true },
  { id: "3", title: "Read 25 pages", category: "Focus", goal: "Non-fiction before 9pm", streak: 6, done: false },
];

export function useHabitStore() {
  const [habits, setHabits] = useState<Habit[]>(INITIAL_HABITS);

  const toggleHabit = (id: string) => {
    setHabits((prev) =>
      prev.map((h) =>
        h.id === id ? { ...h, done: !h.done, streak: !h.done ? h.streak + 1 : Math.max(0, h.streak - 1) } : h
      )
    );
  };

  return { habits, toggleHabit };
}
`,
      },
      {
        path: "app.json",
        language: "json",
        content: `{
  "expo": {
    "name": "Cadence",
    "slug": "cadence-habits",
    "scheme": "cadence",
    "version": "1.0.0",
    "ios": { "bundleIdentifier": "com.vibracode.cadence" }
  }
}
`,
      },
    ],
  },
  {
    id: "tpl_roast",
    name: "Roast & Co.",
    category: "Commerce",
    platform: "ios",
    bundleId: "com.vibracode.roast",
    description:
      "Specialty coffee ordering flow with seasonal menu highlights, category filters, drink customization sheet, and live cart checkout bar.",
    accentColor: "#9A4A28",
    previewHtml: ROAST_PREVIEW_HTML,
    files: [
      {
        path: "app/index.tsx",
        language: "tsx",
        content: `import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const DRINKS = [
  { id: "1", name: "Cardamom Cortado", note: "Balanced, spiced honey finish", price: 5.25 },
  { id: "2", name: "Flat White", note: "Microfoam over double shot", price: 4.95 },
  { id: "3", name: "Kyoto Cold Brew", note: "16-hour slow drip, dark cocoa", price: 5.5 },
];

export default function MenuScreen() {
  const [count, setCount] = useState(0);

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>Order ahead</Text>
      <ScrollView contentContainerStyle={{ gap: 12 }}>
        {DRINKS.map((drink) => (
          <Pressable key={drink.id} onPress={() => setCount((c) => c + 1)} style={styles.card}>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{drink.name}</Text>
              <Text style={styles.note}>{drink.note}</Text>
            </View>
            <Text style={styles.price}>\${drink.price.toFixed(2)}</Text>
          </Pressable>
        ))}
      </ScrollView>
      {count > 0 && (
        <Pressable onPress={() => setCount(0)} style={styles.cartBar}>
          <Text style={styles.cartText}>{count} item(s) · Place order</Text>
        </Pressable>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F7F5F2", padding: 20 },
  title: { fontSize: 28, fontWeight: "700", color: "#1B1815", marginBottom: 18 },
  card: { flexDirection: "row", alignItems: "center", backgroundColor: "#FFFFFF", padding: 16, borderRadius: 18 },
  name: { fontSize: 16, fontWeight: "600", color: "#1B1815" },
  note: { fontSize: 13, color: "#6E655E", marginTop: 2 },
  price: { fontSize: 15, fontWeight: "700", color: "#9A4A28" },
  cartBar: { backgroundColor: "#1B1815", borderRadius: 18, padding: 16, alignItems: "center", marginTop: 12 },
  cartText: { color: "#FFFFFF", fontSize: 15, fontWeight: "600" },
});
`,
      },
      {
        path: "app.json",
        language: "json",
        content: `{
  "expo": {
    "name": "Roast & Co.",
    "slug": "roast-and-co",
    "version": "1.0.0",
    "ios": { "bundleIdentifier": "com.vibracode.roast" }
  }
}
`,
      },
    ],
  },
  {
    id: "tpl_ledger",
    name: "Ledger",
    category: "Finance",
    platform: "android",
    bundleId: "com.vibracode.ledger",
    description:
      "Clean Material 3 personal finance tracker with monthly budget progress bar, expense and income toggle sheet, and instant totals.",
    accentColor: "#0EA5E9",
    previewHtml: LEDGER_PREVIEW_HTML,
    files: [
      {
        path: "app/index.tsx",
        language: "tsx",
        content: `import { useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const ENTRIES = [
  { id: "1", title: "Monthly studio rent", category: "Housing", amount: -1150 },
  { id: "2", title: "Whole Foods Market", category: "Groceries", amount: -84.2 },
  { id: "3", title: "Design contract payout", category: "Income", amount: 640 },
];

export default function LedgerScreen() {
  const [entries] = useState(ENTRIES);
  const spent = entries.filter((e) => e.amount < 0).reduce((s, e) => s + Math.abs(e.amount), 0);

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>Ledger</Text>
      <View style={styles.balance}>
        <Text style={styles.label}>Monthly remaining</Text>
        <Text style={styles.value}>\${(2400 - spent).toFixed(2)}</Text>
      </View>
      <FlatList
        data={entries}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ gap: 8 }}
        renderItem={({ item }) => (
          <View style={styles.row}>
            <View>
              <Text style={styles.rowTitle}>{item.title}</Text>
              <Text style={styles.rowCat}>{item.category}</Text>
            </View>
            <Text style={[styles.amt, item.amount >= 0 && { color: "#22C55E" }]}>
              {item.amount >= 0 ? "+" : "-"}\${Math.abs(item.amount).toFixed(2)}
            </Text>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0E1117", padding: 20 },
  title: { color: "#F0F3F6", fontSize: 26, fontWeight: "700", marginBottom: 14 },
  balance: { backgroundColor: "#161B22", borderRadius: 20, padding: 18, marginBottom: 16 },
  label: { color: "#8B949E", fontSize: 12 },
  value: { color: "#F0F3F6", fontSize: 32, fontWeight: "700", marginTop: 4 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", backgroundColor: "#161B22", padding: 14, borderRadius: 14 },
  rowTitle: { color: "#F0F3F6", fontSize: 14, fontWeight: "600" },
  rowCat: { color: "#8B949E", fontSize: 12, marginTop: 2 },
  amt: { color: "#F0F3F6", fontSize: 15, fontWeight: "600" },
});
`,
      },
      {
        path: "app.json",
        language: "json",
        content: `{
  "expo": {
    "name": "Ledger",
    "slug": "ledger-budget",
    "version": "1.0.0",
    "android": { "package": "com.vibracode.ledger" }
  }
}
`,
      },
    ],
  },
];
