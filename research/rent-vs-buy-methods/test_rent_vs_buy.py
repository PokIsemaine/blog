import unittest
import json
from dataclasses import replace
from pathlib import Path

from rent_vs_buy import Case, evaluate


class RentVsBuyTests(unittest.TestCase):
    def car(self, **changes):
        case = Case(
            name="同车同里程，双方自行加油",
            purchase_price=200_000,
            holding_years=5,
            residual_rate=0.45,
            annual_fixed_cost=16_000,
            annual_usage=15_000,
            variable_cost_per_use=0.5,
            discount_rate=0.04,
            purchase_transaction_rate=0.0885,
            sale_transaction_rate=0.02,
            rent_per_period=4_300,
        )
        case.rental_variable_cost_per_use = 0.5
        for name, value in changes.items():
            setattr(case, name, value)
        return case

    def test_shared_fuel_does_not_make_renting_artificially_cheaper(self):
        result = evaluate(self.car())
        self.assertEqual(result["cheaper"], "buy")

    def test_shared_costs_cancel_from_cost_difference(self):
        with_fuel = evaluate(self.car())
        without_fuel = evaluate(
            self.car(variable_cost_per_use=0, rental_variable_cost_per_use=0)
        )
        self.assertAlmostEqual(
            with_fuel["buy_minus_rent_pv"], without_fuel["buy_minus_rent_pv"]
        )

    def test_known_zero_discount_example_is_a_tie(self):
        case = Case("两年设备", 20_000, 2, 0.5, 1_000, 1, 0, 0, rent_per_period=500)
        result = evaluate(case)
        self.assertAlmostEqual(result["equivalent_rent_per_period"], 500)
        self.assertEqual(result["cheaper"], "tie")

    def test_monthly_cashflows_match_independent_discounted_sum(self):
        case = self.car()
        result = evaluate(case)
        monthly_rate = 1.04 ** (1 / 12) - 1
        factors = [(1 + monthly_rate) ** -month for month in range(1, 61)]
        own_expected = 217_700 + sum(23_500 / 12 * factor for factor in factors)
        own_expected -= 88_200 / 1.04**5
        rent_expected = sum((4_300 + 625) * factor for factor in factors)
        self.assertAlmostEqual(result["own_pv"], own_expected)
        self.assertAlmostEqual(result["rent_pv"], rent_expected)

    def test_reported_rent_threshold_really_breaks_even(self):
        case = self.car(rental_upfront_cost=2_000, rental_exit_cost=1_000)
        threshold = evaluate(case)["equivalent_rent_per_period"]
        case.rent_per_period = threshold
        self.assertAlmostEqual(evaluate(case)["buy_minus_rent_pv"], 0)

    def test_idle_asset_still_has_fixed_costs(self):
        result = evaluate(self.car(annual_usage=0))
        self.assertGreater(result["own_pv"], 0)
        self.assertIsNone(result["own_per_use"])

    def test_ambiguous_or_missing_pricing_is_rejected(self):
        for changes in ({"rent_per_use": 35}, {"rent_per_period": None}):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                evaluate(self.car(**changes))

    def test_invalid_inputs_are_rejected(self):
        for changes in (
            {"holding_years": 0},
            {"holding_years": 1.5},
            {"annual_usage": -1},
            {"discount_rate": float("nan")},
            {"periods_per_year": 0},
            {"sale_transaction_rate": 1.1},
            {"rental_upfront_cost": -1},
            {"purchase_price": None},
        ):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                evaluate(self.car(**changes))

    def test_equipment_threshold_uses_both_operating_costs(self):
        case = Case("设备", 30_000, 3, 0.2, 3_000, 1_000, 5, 0.08, rent_per_use=30)
        case.rental_variable_cost_per_use = 5
        case.operating_hours_per_year = 2_000
        result = evaluate(case)
        threshold = result["break_even_usage_per_year"]
        self.assertAlmostEqual(evaluate(replace(case, annual_usage=threshold))["buy_minus_rent_pv"], 0)
        self.assertAlmostEqual(result["break_even_utilization"], threshold / 2_000)

    def test_no_hour_capacity_is_assumed(self):
        case = Case("按次", 1_000, 2, 0.2, 0, 100, 0, 0, rent_per_use=10)
        self.assertIsNone(evaluate(case)["break_even_utilization"])

    def test_documented_input_matches_hand_calculation(self):
        data = json.loads(Path(__file__).with_name("device-example.json").read_text())
        result = evaluate(Case(**data))
        self.assertEqual(result["own_pv"], 12_480)
        self.assertEqual(result["rent_pv"], 11_280)
        self.assertEqual(result["equivalent_rent_per_period"], 500)
        self.assertEqual(result["buy_minus_rent_pv"], 1_200)

    def test_documented_resale_scenarios_change_the_winner(self):
        data = json.loads(Path(__file__).with_name("device-example.json").read_text())
        case = Case(**data)
        for residual, own_cost, winner in (
            (0.4, 14_480, "rent"),
            (0.5, 12_480, "rent"),
            (0.6, 10_480, "buy"),
            (0.56, 11_280, "tie"),
        ):
            with self.subTest(residual=residual):
                result = evaluate(replace(case, residual_rate=residual))
                self.assertAlmostEqual(result["own_pv"], own_cost)
                self.assertEqual(result["cheaper"], winner)

    def test_rental_fees_lower_the_acceptable_quoted_rent(self):
        case = Case("含租方附加费", 20_000, 2, 0.5, 1_000, 1, 0, 0, rent_per_period=500)
        case.rental_upfront_cost = 500
        case.rental_exit_cost = 300
        result = evaluate(case)
        self.assertAlmostEqual(result["rent_pv"], 12_800)
        self.assertAlmostEqual(result["equivalent_rent_per_period"], 11_200 / 24)


if __name__ == "__main__":
    unittest.main()
