import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import vm from "node:vm";

const html = fs.readFileSync(
  new URL("./calculator.html", import.meta.url),
  "utf8",
);
const context = vm.createContext({});
vm.runInContext(
  html.match(/<script id="calculation-model">([\s\S]*?)<\/script>/)[1],
  context,
);
const defaults = {
  price: 20000,
  months: 24,
  resale: 10000,
  buyAnnual: 1000,
  rent: 450,
  discount: 0,
  buyUpfront: 0,
  rentUpfront: 0,
  rentAnnual: 0,
  rentExit: 0,
  commonAnnual: 240,
};
const calculate = (changes = {}) =>
  context.calculate({ ...defaults, ...changes });
const close = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} != ${expected}`);

test("default ledger and quoted-rent threshold match hand calculation", () => {
  const result = calculate();
  assert.equal(result.own, 12480);
  assert.equal(result.rental, 11280);
  assert.equal(result.difference, 1200);
  assert.equal(result.threshold, 500);
  assert.equal(result.resaleThreshold, 11200);
});

test("resale can reverse the winner or tie", () => {
  assert.equal(calculate({ resale: 12000 }).difference, -800);
  assert.equal(calculate({ resale: 11200 }).difference, 0);
  assert.equal(calculate({ rent: 500 }).difference, 0);
});

test("monthly present values match independent cashflow sums", () => {
  const result = calculate({
    discount: 4,
    buyUpfront: 500,
    rentExit: 300,
    rentAnnual: 120,
  });
  const factors = Array.from(
    { length: 24 },
    (_, index) => 1.04 ** (-(index + 1) / 12),
  );
  close(
    result.own,
    20500 +
      factors.reduce((total, factor) => total + (1240 / 12) * factor, 0) -
      10000 / 1.04 ** 2,
  );
  close(
    result.rental,
    factors.reduce((total, factor) => total + 480 * factor, 0) +
      300 / 1.04 ** 2,
  );
});

test("thresholds break even with fees and discount", () => {
  const changes = {
    discount: 8,
    buyUpfront: 1000,
    rentUpfront: 500,
    rentAnnual: 240,
    rentExit: 400,
  };
  const result = calculate(changes);
  close(calculate({ ...changes, rent: result.threshold }).difference, 0);
  close(
    calculate({ ...changes, resale: result.resaleThreshold }).difference,
    0,
  );
});

test("one month and free use have defined costs", () => {
  assert.equal(
    calculate({ months: 1, buyAnnual: 0, commonAnnual: 0 }).own,
    10000,
  );
  assert.equal(calculate({ rent: 0, commonAnnual: 0 }).rental, 0);
  assert.equal(calculate({ price: 0, resale: 0, buyAnnual: 0 }).threshold, 0);
});

test("invalid inputs are rejected", () => {
  for (const changes of [
    { months: 0 },
    { months: 2.5 },
    { price: -1 },
    { resale: NaN },
    { rent: Infinity },
    { discount: -1 },
    { rent: "" },
  ]) {
    assert.throws(() => calculate(changes));
  }
});

test("validation identifies the field that needs correction", () => {
  for (const [changes, field, label] of [
    [{ rentExit: NaN }, "rentExit", "租方期满退出费"],
    [{ months: 0 }, "months", "使用期限"],
    [{ discount: 101 }, "discount", "有效年折现率"],
  ]) {
    assert.throws(
      () => calculate(changes),
      (error) => error.field === field && error.message.includes(label),
    );
  }
});
