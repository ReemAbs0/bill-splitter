"use strict";

/* ---------- storage ---------- */

const STORAGE_KEY = "bill-splitter-meter-state-v1";

function seedState() {
  return {
    householdName: "412 Maple Street",
    people: ["Priya", "Marcus", "Dani"],
    expenses: [
      {
        id: "seed-rent",
        description: "Rent",
        amount: 1800,
        paidBy: "Priya",
        participants: ["Priya", "Marcus", "Dani"],
        splitType: "equal",
        customPercents: null,
        recurring: true,
        templateId: "tmpl-rent",
        date: new Date().toISOString(),
      },
      {
        id: "seed-internet",
        description: "Internet",
        amount: 80,
        paidBy: "Dani",
        participants: ["Priya", "Marcus", "Dani"],
        splitType: "equal",
        customPercents: null,
        recurring: true,
        templateId: "tmpl-internet",
        date: new Date().toISOString(),
      },
      {
        id: "seed-electric",
        description: "Electric",
        amount: 95,
        paidBy: "Marcus",
        participants: ["Priya", "Marcus", "Dani"],
        splitType: "equal",
        customPercents: null,
        recurring: true,
        templateId: "tmpl-electric",
        date: new Date().toISOString(),
      },
      {
        id: "seed-costco",
        description: "Costco run",
        amount: 142.37,
        paidBy: "Dani",
        participants: ["Priya", "Marcus", "Dani"],
        splitType: "custom",
        customPercents: { Priya: 45, Dani: 35, Marcus: 20 },
        recurring: false,
        templateId: null,
        date: new Date().toISOString(),
      },
    ],
    recurringTemplates: [
      {
        id: "tmpl-rent",
        description: "Rent",
        amount: 1800,
        paidBy: "Priya",
        participants: ["Priya", "Marcus", "Dani"],
        splitType: "equal",
        customPercents: null,
        dueDay: 1,
        lastLoggedCycle: currentCycle(),
      },
      {
        id: "tmpl-electric",
        description: "Electric",
        amount: 95,
        paidBy: "Marcus",
        participants: ["Priya", "Marcus", "Dani"],
        splitType: "equal",
        customPercents: null,
        dueDay: 12,
        lastLoggedCycle: currentCycle(),
      },
      {
        id: "tmpl-internet",
        description: "Internet",
        amount: 80,
        paidBy: "Dani",
        participants: ["Priya", "Marcus", "Dani"],
        splitType: "equal",
        customPercents: null,
        dueDay: 15,
        lastLoggedCycle: currentCycle(),
      },
    ],
    settlements: [],
  };
}

function loadState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    const seeded = seedState();
    saveState(seeded);
    return seeded;
  }
  try {
    const parsed = JSON.parse(raw);
    if (!parsed.people || !parsed.expenses || !parsed.recurringTemplates || !parsed.settlements) {
      throw new Error("shape mismatch");
    }
    return parsed;
  } catch (e) {
    const seeded = seedState();
    saveState(seeded);
    return seeded;
  }
}

function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

/* ---------- money / cycle helpers ---------- */

function currentCycle() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function formatUSD(amount, opts = {}) {
  const sign = opts.showSign && amount > 0.004 ? "+" : "";
  const negSign = amount < -0.004 ? "-" : "";
  const abs = Math.abs(amount);
  return `${sign}${negSign}$${abs.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function ordinal(n) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/* ---------- balances + settlement ---------- */
/* computeShares and simplifyDebts now live in split.js (loaded before this
   file in index.html) so they can be required directly by the test suite. */

function computeBalances(state) {
  const balances = {};
  state.people.forEach((p) => (balances[p] = 0));

  state.expenses.forEach((exp) => {
    const shares = computeShares(exp.amount, exp.participants, exp.splitType, exp.customPercents);
    if (!(exp.paidBy in balances)) balances[exp.paidBy] = 0;
    balances[exp.paidBy] += exp.amount;
    Object.entries(shares).forEach(([p, share]) => {
      if (!(p in balances)) balances[p] = 0;
      balances[p] -= share;
    });
  });

  state.settlements.forEach((s) => {
    if (!(s.from in balances)) balances[s.from] = 0;
    if (!(s.to in balances)) balances[s.to] = 0;
    balances[s.from] += s.amount;
    balances[s.to] -= s.amount;
  });

  Object.keys(balances).forEach((p) => {
    balances[p] = Math.round(balances[p] * 100) / 100;
  });
  return balances;
}

/* ---------- app state ---------- */

let state = loadState();
let editingId = null;

function persistAndRender() {
  saveState(state);
  renderAll();
}

/* ---------- rendering ---------- */

function renderAll() {
  document.getElementById("household-name").textContent = state.householdName;
  document.getElementById("occupant-tag").textContent = `${state.people.length} occupant${state.people.length === 1 ? "" : "s"}`;
  renderDashboard();
  renderPeopleChips();
  renderPayerAndParticipants();
  renderSettle();
  renderHistory();
}

function renderDashboard() {
  const balances = computeBalances(state);
  const gaugeGrid = document.getElementById("gauge-grid");
  gaugeGrid.innerHTML = "";

  if (state.people.length === 0) {
    gaugeGrid.innerHTML = `<p class="empty-note">No occupants yet — add a roommate below.</p>`;
  }

  const maxAbs = Math.max(1, ...state.people.map((p) => Math.abs(balances[p] || 0)));
  state.people.forEach((p) => {
    const amt = balances[p] || 0;
    const tone = amt > 0.005 ? "amber" : amt < -0.005 ? "red" : "green";
    const role = amt > 0.005 ? "Net creditor" : amt < -0.005 ? "Owes house" : "Settled up";
    const pct = Math.max(4, Math.round((Math.abs(amt) / maxAbs) * 100));
    const card = document.createElement("div");
    card.className = "gauge-card";
    card.innerHTML = `
      <div class="who">${escapeHtml(p)}</div>
      <div class="role">${role}</div>
      <div class="readout ${tone}"><span class="value lcd">${formatUSD(amt, { showSign: true })}</span><span class="unit">USD</span></div>
      <div class="bar-track"><div class="bar-fill ${tone}" style="width:${pct}%"></div></div>
    `;
    gaugeGrid.appendChild(card);
  });

  const totalSpend = state.expenses.reduce((sum, e) => sum + e.amount, 0);
  document.getElementById("stat-spend").textContent = formatUSD(totalSpend);
  document.getElementById("stat-entries").textContent = String(state.expenses.length);
  document.getElementById("stat-transfers").textContent = String(simplifyDebts(balances).length);

  const schedule = document.getElementById("schedule");
  schedule.innerHTML = "";
  if (state.recurringTemplates.length === 0) {
    schedule.innerHTML = `<p class="empty-note">No recurring items yet — mark an entry "Monthly" when logging it.</p>`;
  }
  state.recurringTemplates.forEach((tmpl) => {
    const logged = tmpl.lastLoggedCycle === currentCycle();
    const row = document.createElement("div");
    row.className = "schedule-row";
    row.innerHTML = `
      <span class="sched-name"><span class="pulse-dot ${logged ? "" : "due"}"></span>${escapeHtml(tmpl.description)}</span>
      <span class="lcd">${formatUSD(tmpl.amount)}</span>
      <span class="next">due the ${ordinal(tmpl.dueDay)}</span>
      <button type="button" class="log-cycle-btn" data-tmpl-id="${tmpl.id}" ${logged ? "disabled" : ""}>
        ${logged ? "Logged ✓" : "Log this month"}
      </button>
    `;
    schedule.appendChild(row);
  });
}

function renderPeopleChips() {
  const wrap = document.getElementById("people-chips");
  wrap.innerHTML = "";
  state.people.forEach((p) => {
    const chip = document.createElement("span");
    chip.className = "person-chip";
    chip.innerHTML = `${escapeHtml(p)} <button type="button" data-remove-person="${escapeHtml(p)}" aria-label="Remove ${escapeHtml(p)}">✕</button>`;
    wrap.appendChild(chip);
  });
}

function renderPayerAndParticipants() {
  const payerSelect = document.getElementById("f-payer");
  const currentPayer = payerSelect.value;
  payerSelect.innerHTML = state.people.map((p) => `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`).join("");
  if (state.people.includes(currentPayer)) payerSelect.value = currentPayer;

  const wrap = document.getElementById("f-participants");
  const checkedBefore = new Set(
    Array.from(wrap.querySelectorAll("input[type=checkbox]:checked")).map((el) => el.value)
  );
  wrap.innerHTML = "";
  state.people.forEach((p) => {
    const shouldCheck = wrap.dataset.initialized ? checkedBefore.has(p) : true;
    const label = document.createElement("label");
    label.className = "checkbox-pill";
    label.innerHTML = `<input type="checkbox" value="${escapeHtml(p)}" ${shouldCheck ? "checked" : ""} /><span>${escapeHtml(p)}</span>`;
    wrap.appendChild(label);
  });
  wrap.dataset.initialized = "true";
  renderRatioGrid();
}

function getSelectedParticipants() {
  return Array.from(document.querySelectorAll("#f-participants input[type=checkbox]:checked")).map((el) => el.value);
}

function renderRatioGrid() {
  const splitType = document.querySelector('input[name="split"]:checked').value;
  const ratioField = document.getElementById("ratio-field");
  const grid = document.getElementById("ratio-grid");
  if (splitType !== "custom") {
    ratioField.hidden = true;
    return;
  }
  ratioField.hidden = false;
  const participants = getSelectedParticipants();
  const amount = Number(document.getElementById("f-amount").value) || 0;

  const previousPercents = {};
  grid.querySelectorAll(".ratio-line").forEach((line) => {
    const name = line.dataset.person;
    const input = line.querySelector("input");
    if (name && input) previousPercents[name] = Number(input.value) || 0;
  });

  grid.innerHTML = "";
  const evenPct = participants.length ? Math.round((100 / participants.length) * 100) / 100 : 0;
  participants.forEach((p) => {
    const pct = previousPercents[p] !== undefined ? previousPercents[p] : evenPct;
    const line = document.createElement("div");
    line.className = "ratio-line";
    line.dataset.person = p;
    line.innerHTML = `
      <span>${escapeHtml(p)}</span>
      <input type="number" min="0" max="100" step="0.1" value="${pct}" data-ratio-input />
      <span class="lcd share-preview" data-share-preview></span>
    `;
    grid.appendChild(line);
  });
  updateRatioPreviews(amount);
}

function updateRatioPreviews(amount) {
  const grid = document.getElementById("ratio-grid");
  const lines = Array.from(grid.querySelectorAll(".ratio-line"));
  const participants = lines.map((l) => l.dataset.person);
  const percents = {};
  lines.forEach((l) => {
    percents[l.dataset.person] = Number(l.querySelector("[data-ratio-input]").value) || 0;
  });
  const totalPct = participants.reduce((s, p) => s + percents[p], 0);
  const shares = computeShares(amount || 0, participants, "custom", percents);
  lines.forEach((l) => {
    l.querySelector("[data-share-preview]").textContent = formatUSD(shares[l.dataset.person] || 0);
  });
  const hint = document.getElementById("ratio-hint");
  const rounded = Math.round(totalPct * 10) / 10;
  if (Math.abs(rounded - 100) > 0.05) {
    hint.textContent = `Ratios total ${rounded}% — will be normalized to 100% on save.`;
    hint.classList.add("warn");
  } else {
    hint.textContent = `Ratios total 100%.`;
    hint.classList.remove("warn");
  }
}

function renderSettle() {
  const balances = computeBalances(state);
  const transactions = simplifyDebts(balances);
  const note = document.getElementById("circuit-note");
  const rows = document.getElementById("settle-rows");
  rows.innerHTML = "";

  if (transactions.length === 0) {
    note.textContent = "Everyone is settled up. Nothing to transfer.";
    rows.innerHTML = `<p class="empty-note">No outstanding balances.</p>`;
    return;
  }

  const naiveMax = Math.max(0, state.people.length - 1);
  note.textContent = `Solved for minimum transfers: ${transactions.length} payment${transactions.length === 1 ? "" : "s"} zero every balance.`;

  transactions.forEach((t, idx) => {
    const row = document.createElement("div");
    row.className = "flow-row";
    row.innerHTML = `
      <div class="node">${escapeHtml(t.from)}</div>
      <div class="trace"></div>
      <div class="node">${escapeHtml(t.to)}</div>
      <div class="flow-amt"><span class="readout red" style="display:inline-flex;"><span class="value lcd" style="font-size:1rem;">${formatUSD(t.amount)}</span></span></div>
      <button type="button" class="pay-btn" data-settle-from="${escapeHtml(t.from)}" data-settle-to="${escapeHtml(t.to)}" data-settle-amount="${t.amount}">Mark paid</button>
    `;
    rows.appendChild(row);
  });
}

function renderHistory() {
  const log = document.getElementById("history-log");
  log.innerHTML = `
    <div class="log-row log-head">
      <span>Kind</span><span>Entry</span><span>Paid by</span><span>Split</span><span class="amt">Amount</span><span>Actions</span>
    </div>
  `;
  if (state.expenses.length === 0) {
    log.innerHTML += `<p class="empty-note">Nothing logged yet.</p>`;
    return;
  }
  const sorted = [...state.expenses].sort((a, b) => new Date(b.date) - new Date(a.date));
  sorted.forEach((exp) => {
    const splitLabel =
      exp.splitType === "equal"
        ? `Equal ×${exp.participants.length}`
        : `Ratio ${exp.participants.map((p) => `${p[0]}${Math.round(exp.customPercents?.[p] || 0)}`).join("/")}`;
    const row = document.createElement("div");
    row.className = "log-row";
    row.innerHTML = `
      <span class="status-chip ${exp.recurring ? "recurring" : "onetime"}">${exp.recurring ? "Recur" : "Once"}</span>
      <span>${escapeHtml(exp.description)}</span>
      <span>${escapeHtml(exp.paidBy)}</span>
      <span title="${exp.splitType === "custom" ? escapeHtml(exp.participants.map((p) => `${p} ${Math.round(exp.customPercents?.[p] || 0)}%`).join(", ")) : ""}">${escapeHtml(splitLabel)}</span>
      <span class="amt lcd">${formatUSD(exp.amount)}</span>
      <span class="row-actions">
        <button type="button" data-edit-id="${exp.id}">Edit</button>
        <button type="button" class="danger" data-delete-id="${exp.id}">Delete</button>
      </span>
    `;
    log.appendChild(row);
  });
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/* ---------- form helpers ---------- */

function resetForm() {
  editingId = null;
  document.getElementById("edit-id").value = "";
  document.getElementById("expense-form").reset();
  document.getElementById("add-panel-title").textContent = "Log New Draw";
  document.getElementById("tab-add-label").textContent = "Log Entry";
  document.getElementById("commit-btn").textContent = "Commit to Meter";
  document.getElementById("cancel-edit-btn").hidden = true;
  document.getElementById("form-error").hidden = true;
  document.getElementById("f-participants").dataset.initialized = "";
  renderPayerAndParticipants();
}

function loadExpenseIntoForm(exp) {
  editingId = exp.id;
  document.getElementById("edit-id").value = exp.id;
  document.getElementById("f-desc").value = exp.description;
  document.getElementById("f-amount").value = exp.amount;
  document.getElementById("add-panel-title").textContent = "Edit Draw";
  document.getElementById("tab-add-label").textContent = "Edit Entry";
  document.getElementById("commit-btn").textContent = "Save Changes";
  document.getElementById("cancel-edit-btn").hidden = false;
  document.getElementById("form-error").hidden = true;

  renderPayerAndParticipants();
  document.getElementById("f-payer").value = exp.paidBy;

  const wrap = document.getElementById("f-participants");
  wrap.querySelectorAll("input[type=checkbox]").forEach((cb) => {
    cb.checked = exp.participants.includes(cb.value);
  });

  document.getElementById(exp.splitType === "custom" ? "split-custom" : "split-equal").checked = true;
  document.getElementById(exp.recurring ? "recur-monthly" : "recur-once").checked = true;

  renderRatioGrid();
  if (exp.splitType === "custom" && exp.customPercents) {
    document.querySelectorAll("#ratio-grid .ratio-line").forEach((line) => {
      const p = line.dataset.person;
      if (exp.customPercents[p] !== undefined) {
        line.querySelector("[data-ratio-input]").value = exp.customPercents[p];
      }
    });
    updateRatioPreviews(exp.amount);
  }

  document.getElementById("s2").checked = true;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function showFormError(msg) {
  const el = document.getElementById("form-error");
  el.textContent = msg;
  el.hidden = false;
}

/* ---------- event wiring ---------- */

document.addEventListener("DOMContentLoaded", () => {
  renderAll();

  document.getElementById("add-person-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = document.getElementById("new-person-name");
    const name = input.value.trim();
    if (!name) return;
    if (state.people.includes(name)) {
      input.value = "";
      return;
    }
    state.people.push(name);
    input.value = "";
    persistAndRender();
  });

  document.getElementById("people-chips").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-remove-person]");
    if (!btn) return;
    const name = btn.dataset.removePerson;
    if (!confirm(`Remove ${name} from the household? Their past entries stay in history.`)) return;
    state.people = state.people.filter((p) => p !== name);
    persistAndRender();
  });

  document.getElementById("reset-data-btn").addEventListener("click", () => {
    if (!confirm("Reset all data back to the demo household? This clears everything you've entered.")) return;
    state = seedState();
    resetForm();
    persistAndRender();
  });

  document.querySelectorAll('input[name="split"]').forEach((radio) => {
    radio.addEventListener("change", renderRatioGrid);
  });

  document.getElementById("f-participants").addEventListener("change", renderRatioGrid);

  document.getElementById("f-amount").addEventListener("input", () => {
    updateRatioPreviews(Number(document.getElementById("f-amount").value) || 0);
  });

  document.getElementById("ratio-grid").addEventListener("input", (e) => {
    if (e.target.matches("[data-ratio-input]")) {
      updateRatioPreviews(Number(document.getElementById("f-amount").value) || 0);
    }
  });

  document.getElementById("cancel-edit-btn").addEventListener("click", resetForm);

  document.getElementById("expense-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const description = document.getElementById("f-desc").value.trim();
    const amount = Number(document.getElementById("f-amount").value);
    const paidBy = document.getElementById("f-payer").value;
    const participants = getSelectedParticipants();
    const splitType = document.querySelector('input[name="split"]:checked').value;
    const recurring = document.querySelector('input[name="recur"]:checked').value === "monthly";

    if (!description) return showFormError("Give this expense a description.");
    if (!(amount > 0)) return showFormError("Amount must be greater than zero.");
    if (participants.length === 0) return showFormError("Select at least one participant.");
    if (!paidBy) return showFormError("Choose who paid.");

    let customPercents = null;
    if (splitType === "custom") {
      customPercents = {};
      document.querySelectorAll("#ratio-grid .ratio-line").forEach((line) => {
        customPercents[line.dataset.person] = Number(line.querySelector("[data-ratio-input]").value) || 0;
      });
      const total = Object.values(customPercents).reduce((s, v) => s + v, 0);
      if (total <= 0) return showFormError("Custom ratios must add up to more than zero.");
    }

    document.getElementById("form-error").hidden = true;

    if (editingId) {
      const exp = state.expenses.find((x) => x.id === editingId);
      if (exp) {
        exp.description = description;
        exp.amount = amount;
        exp.paidBy = paidBy;
        exp.participants = participants;
        exp.splitType = splitType;
        exp.customPercents = customPercents;
        exp.recurring = recurring;
        if (recurring && !exp.templateId) {
          const tmpl = createTemplateFromExpense(exp);
          exp.templateId = tmpl.id;
        }
      }
    } else {
      const newExpense = {
        id: `exp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        description,
        amount,
        paidBy,
        participants,
        splitType,
        customPercents,
        recurring,
        templateId: null,
        date: new Date().toISOString(),
      };
      if (recurring) {
        const tmpl = createTemplateFromExpense(newExpense);
        newExpense.templateId = tmpl.id;
        tmpl.lastLoggedCycle = currentCycle();
      }
      state.expenses.push(newExpense);
    }

    resetForm();
    persistAndRender();
    document.getElementById("s1").checked = true;
  });

  document.getElementById("schedule").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-tmpl-id]");
    if (!btn || btn.disabled) return;
    const tmpl = state.recurringTemplates.find((t) => t.id === btn.dataset.tmplId);
    if (!tmpl) return;
    state.expenses.push({
      id: `exp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      description: tmpl.description,
      amount: tmpl.amount,
      paidBy: tmpl.paidBy,
      participants: tmpl.participants,
      splitType: tmpl.splitType,
      customPercents: tmpl.customPercents,
      recurring: true,
      templateId: tmpl.id,
      date: new Date().toISOString(),
    });
    tmpl.lastLoggedCycle = currentCycle();
    persistAndRender();
  });

  document.getElementById("settle-rows").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-settle-from]");
    if (!btn) return;
    state.settlements.push({
      from: btn.dataset.settleFrom,
      to: btn.dataset.settleTo,
      amount: Number(btn.dataset.settleAmount),
      date: new Date().toISOString(),
    });
    persistAndRender();
  });

  document.getElementById("history-log").addEventListener("click", (e) => {
    const editBtn = e.target.closest("[data-edit-id]");
    if (editBtn) {
      const exp = state.expenses.find((x) => x.id === editBtn.dataset.editId);
      if (exp) loadExpenseIntoForm(exp);
      return;
    }
    const delBtn = e.target.closest("[data-delete-id]");
    if (delBtn) {
      const exp = state.expenses.find((x) => x.id === delBtn.dataset.deleteId);
      if (!exp) return;
      if (!confirm(`Delete "${exp.description}" (${formatUSD(exp.amount)})? This can't be undone.`)) return;
      if (exp.templateId) {
        const tmpl = state.recurringTemplates.find((t) => t.id === exp.templateId);
        if (tmpl && tmpl.lastLoggedCycle === currentCycle()) {
          const expCycle = exp.date.slice(0, 7);
          if (expCycle === currentCycle()) tmpl.lastLoggedCycle = null;
        }
      }
      state.expenses = state.expenses.filter((x) => x.id !== exp.id);
      if (editingId === exp.id) resetForm();
      persistAndRender();
    }
  });
});

function createTemplateFromExpense(exp) {
  const tmpl = {
    id: `tmpl-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    description: exp.description,
    amount: exp.amount,
    paidBy: exp.paidBy,
    participants: exp.participants,
    splitType: exp.splitType,
    customPercents: exp.customPercents,
    dueDay: new Date(exp.date).getDate(),
    lastLoggedCycle: null,
  };
  state.recurringTemplates.push(tmpl);
  return tmpl;
}
