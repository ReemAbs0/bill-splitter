const { test } = require("node:test");
const assert = require("node:assert");
const { computeShares, simplifyDebts } = require("../split");

/* ---------- computeShares: equal split ---------- */

test("computeShares (equal) divides evenly when it can", () => {
  const shares = computeShares(10, ["Sam", "Alex"], "equal", null);
  assert.deepStrictEqual(shares, { Sam: 5, Alex: 5 });
});

test("computeShares (equal) distributes leftover pennies instead of dropping them", () => {
  const shares = computeShares(10, ["Sam", "Alex", "Jordan"], "equal", null);
  assert.deepStrictEqual(shares, { Sam: 3.34, Alex: 3.33, Jordan: 3.33 });
});

test("computeShares (equal) shares always sum back to the original amount", () => {
  const shares = computeShares(142.37, ["Priya", "Marcus", "Dani"], "equal", null);
  const total = Object.values(shares).reduce((a, b) => a + b, 0);
  assert.strictEqual(Math.round(total * 100) / 100, 142.37);
});

test("computeShares (equal) returns an empty object for zero participants", () => {
  assert.deepStrictEqual(computeShares(50, [], "equal", null), {});
});

/* ---------- computeShares: custom ratio ---------- */

test("computeShares (custom) splits by percentage and sums back to the total", () => {
  const shares = computeShares(142.37, ["Priya", "Dani", "Marcus"], "custom", {
    Priya: 45,
    Dani: 35,
    Marcus: 20,
  });
  const total = Object.values(shares).reduce((a, b) => a + b, 0);
  assert.strictEqual(Math.round(total * 100) / 100, 142.37);
  // largest share should belong to the largest percentage
  assert.ok(shares.Priya > shares.Dani && shares.Dani > shares.Marcus);
});

test("computeShares (custom) normalizes ratios that don't add up to 100", () => {
  // 30 + 30 = 60, not 100 — should still split the full amount, just 50/50
  const shares = computeShares(60, ["Sam", "Alex"], "custom", { Sam: 30, Alex: 30 });
  assert.deepStrictEqual(shares, { Sam: 30, Alex: 30 });
});

test("computeShares (custom) handles participants missing from customPercents as zero", () => {
  const shares = computeShares(100, ["Sam", "Alex"], "custom", { Sam: 100 });
  assert.deepStrictEqual(shares, { Sam: 100, Alex: 0 });
});

test("computeShares (custom) does not crash on an empty participant list", () => {
  assert.deepStrictEqual(computeShares(60, [], "custom", {}), {});
});

test("computeShares (custom) distributes rounding remainder without dropping a cent", () => {
  // 3-way split of an odd amount at uneven percentages is prone to penny drift
  const shares = computeShares(10, ["A", "B", "C"], "custom", { A: 33.3, B: 33.3, C: 33.4 });
  const total = Object.values(shares).reduce((a, b) => a + b, 0);
  assert.strictEqual(Math.round(total * 100) / 100, 10);
});

/* ---------- simplifyDebts ---------- */

test("simplifyDebts settles a simple two-person debt in one transaction", () => {
  const transactions = simplifyDebts({ Sam: 10, Alex: -10 });
  assert.deepStrictEqual(transactions, [{ from: "Alex", to: "Sam", amount: 10 }]);
});

test("simplifyDebts needs at most n-1 transactions for n people (one creditor, many debtors)", () => {
  const transactions = simplifyDebts({ Priya: 1077.59, Marcus: -591.79, Dani: -485.8 });
  assert.strictEqual(transactions.length, 2);
  const total = transactions.reduce((sum, t) => sum + t.amount, 0);
  assert.strictEqual(Math.round(total * 100) / 100, 1077.59);
});

test("simplifyDebts collapses a 3-way cycle into fewer transactions than the naive pairwise count", () => {
  // A owes B owes C owes A, all $20 — nets to everyone-even, so zero transactions
  // needed instead of the 3 pairwise settlements a naive approach might produce.
  const transactions = simplifyDebts({ A: 0, B: 0, C: 0 });
  assert.deepStrictEqual(transactions, []);
});

test("simplifyDebts returns no transactions when everyone is already settled", () => {
  assert.deepStrictEqual(simplifyDebts({ Sam: 0, Alex: 0 }), []);
});

test("simplifyDebts ignores balances within rounding dust of zero", () => {
  assert.deepStrictEqual(simplifyDebts({ Sam: 0.004, Alex: -0.004 }), []);
});

test("simplifyDebts handles multiple creditors and debtors, always zeroing the total", () => {
  const balances = { Priya: 50, Marcus: 30, Dani: -40, Sam: -40 };
  const transactions = simplifyDebts(balances);
  assert.ok(transactions.length <= Object.keys(balances).length - 1);

  const net = {};
  Object.keys(balances).forEach((p) => (net[p] = balances[p]));
  transactions.forEach((t) => {
    net[t.from] += t.amount;
    net[t.to] -= t.amount;
  });
  Object.values(net).forEach((v) => assert.strictEqual(Math.round(v * 100) / 100, 0));
});
