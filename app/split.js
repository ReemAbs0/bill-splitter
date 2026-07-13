"use strict";

/* ---------- splitting math ---------- */

// Splits `amount` (dollars) among participants, always summing exactly to amount.
// splitType "equal": even split, leftover pennies distributed to the first participants.
// splitType "custom": customPercents is {name: percent}; percents are normalized to 100
// and pennies allocated by largest-remainder so the shares still sum exactly.
function computeShares(amount, participants, splitType, customPercents) {
  const cents = Math.round(amount * 100);
  const shares = {};

  if (splitType === "equal" || !customPercents) {
    const n = participants.length;
    if (n === 0) return shares;
    const base = Math.floor(cents / n);
    const remainder = cents - base * n;
    participants.forEach((p, idx) => {
      shares[p] = (base + (idx < remainder ? 1 : 0)) / 100;
    });
    return shares;
  }

  if (participants.length === 0) return shares;

  const totalPct = participants.reduce((sum, p) => sum + (Number(customPercents[p]) || 0), 0) || 1;
  const raw = participants.map((p) => ({
    p,
    exact: (cents * (Number(customPercents[p]) || 0)) / totalPct,
  }));
  let allocated = 0;
  raw.forEach((r) => {
    shares[r.p] = Math.floor(r.exact);
    allocated += shares[r.p];
  });
  let remainder = cents - allocated;
  const byRemainder = [...raw].sort((a, b) => (b.exact - Math.floor(b.exact)) - (a.exact - Math.floor(a.exact)));
  for (let k = 0; k < remainder; k++) {
    shares[byRemainder[k % byRemainder.length].p] += 1;
  }
  participants.forEach((p) => {
    shares[p] = shares[p] / 100;
  });
  return shares;
}

/* ---------- settlement ---------- */

// Greedy largest-creditor/largest-debtor matching: minimizes the number of
// transactions required to zero every balance (at most n-1 for n people).
function simplifyDebts(balances) {
  const creditors = [];
  const debtors = [];
  Object.entries(balances).forEach(([name, amt]) => {
    if (amt > 0.005) creditors.push({ name, amt });
    else if (amt < -0.005) debtors.push({ name, amt: -amt });
  });
  creditors.sort((a, b) => b.amt - a.amt);
  debtors.sort((a, b) => b.amt - a.amt);

  const transactions = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const pay = Math.min(debtors[i].amt, creditors[j].amt);
    if (pay > 0.005) {
      transactions.push({ from: debtors[i].name, to: creditors[j].name, amount: Math.round(pay * 100) / 100 });
    }
    debtors[i].amt -= pay;
    creditors[j].amt -= pay;
    if (debtors[i].amt < 0.005) i++;
    if (creditors[j].amt < 0.005) j++;
  }
  return transactions;
}

// Loaded as a plain <script> in the browser (no bundler, no modules — matches
// this project's zero-dependency setup) and via require() from the test suite.
if (typeof module !== "undefined" && module.exports) {
  module.exports = { computeShares, simplifyDebts };
}
