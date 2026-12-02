#!/usr/bin/env python3
"""Compare nominal cash costs over the same term and service level.

Purchase and upfront fees occur today; recurring costs occur at each period end;
resale and rental exit costs occur at the end of the term. Annual operating costs
and usage are spread evenly across periods. The discount rate is annual effective.
This model covers cash purchases, not loans, tax effects, or uncertain cash flows.
"""

import argparse
import json
import math
from dataclasses import dataclass
from pathlib import Path


@dataclass
class Case:
    name: str
    purchase_price: float
    holding_years: int
    residual_rate: float
    annual_fixed_cost: float
    annual_usage: float
    variable_cost_per_use: float
    discount_rate: float
    purchase_transaction_rate: float = 0.0
    sale_transaction_rate: float = 0.0
    rent_per_period: float | None = None
    periods_per_year: int = 12
    rent_per_use: float | None = None
    rental_annual_fixed_cost: float = 0.0
    rental_variable_cost_per_use: float = 0.0
    rental_upfront_cost: float = 0.0
    rental_exit_cost: float = 0.0
    operating_hours_per_year: float | None = None


def validate(case: Case) -> None:
    for name in ("holding_years", "periods_per_year"):
        value = getattr(case, name)
        if type(value) is not int or value <= 0:
            raise ValueError(f"{name} 必须是正整数")
    if (case.rent_per_period is None) == (case.rent_per_use is None):
        raise ValueError("按期租金和按使用量租金必须且只能填写一项")
    for name, value in vars(case).items():
        if name in ("name", "holding_years", "periods_per_year"):
            continue
        if value is None and name in (
            "rent_per_period", "rent_per_use", "operating_hours_per_year"
        ):
            continue
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise ValueError(f"{name} 必须是数值")
        if not math.isfinite(value) or value < 0:
            raise ValueError(f"{name} 必须是有限的非负数")
    if case.sale_transaction_rate > 1:
        raise ValueError("sale_transaction_rate 必须在 0 到 1 之间")
    if case.operating_hours_per_year is not None:
        if case.operating_hours_per_year <= 0:
            raise ValueError("operating_hours_per_year 必须大于 0")
        if case.annual_usage > case.operating_hours_per_year:
            raise ValueError("年工时不能超过设备每年可用工时")


def annuity_factor(rate: float, years: int) -> float:
    if rate == 0:
        return float(years)
    return -math.expm1(-years * math.log1p(rate)) / rate


def evaluate(case: Case) -> dict:
    validate(case)
    periods = case.holding_years * case.periods_per_year
    period_rate = math.expm1(math.log1p(case.discount_rate) / case.periods_per_year)
    period_factor = annuity_factor(period_rate, periods)
    annual_cost_factor = period_factor / case.periods_per_year
    terminal_factor = (1 + case.discount_rate) ** -case.holding_years
    residual_net = case.purchase_price * case.residual_rate * (1 - case.sale_transaction_rate)
    residual_pv = residual_net * terminal_factor
    purchase_cash = case.purchase_price * (1 + case.purchase_transaction_rate)
    own_fixed_pv = purchase_cash + case.annual_fixed_cost * annual_cost_factor - residual_pv
    own_pv = own_fixed_pv + case.variable_cost_per_use * case.annual_usage * annual_cost_factor
    rental_fixed_pv = (
        case.rental_upfront_cost
        + case.rental_annual_fixed_cost * annual_cost_factor
        + case.rental_exit_cost * terminal_factor
    )
    rental_extra_pv = (
        rental_fixed_pv
        + case.rental_variable_cost_per_use * case.annual_usage * annual_cost_factor
    )
    if case.rent_per_period is not None:
        rent_pv = case.rent_per_period * period_factor + rental_extra_pv
    else:
        rent_pv = case.rent_per_use * case.annual_usage * annual_cost_factor + rental_extra_pv
    difference = own_pv - rent_pv
    cheaper = "tie" if math.isclose(difference, 0, abs_tol=1e-7) else ("buy" if difference < 0 else "rent")
    result = {
        "case": case.name,
        "own_pv": own_pv,
        "rent_pv": rent_pv,
        "buy_minus_rent_pv": difference,
        "cheaper": cheaper,
        "eac": own_pv / annual_cost_factor,
        "own_per_use": own_pv / (case.annual_usage * annual_cost_factor) if case.annual_usage else None,
        "residual_net": residual_net,
        "residual_pv": residual_pv,
    }
    if case.rent_per_period is not None:
        result["equivalent_rent_per_period"] = (own_pv - rental_extra_pv) / period_factor
    else:
        margin = case.rent_per_use + case.rental_variable_cost_per_use - case.variable_cost_per_use
        fixed_difference = own_fixed_pv - rental_fixed_pv
        threshold = fixed_difference / (margin * annual_cost_factor) if margin else None
        result["break_even_usage_per_year"] = threshold if threshold is not None and threshold >= 0 else None
        result["break_even_utilization"] = (
            result["break_even_usage_per_year"] / case.operating_hours_per_year
            if case.operating_hours_per_year and result["break_even_usage_per_year"] is not None
            else None
        )
        result["buy_advantage_increases_with_usage"] = margin > 0
    return result


def show(result: dict) -> None:
    print(f"\n{result['case']}")
    print(f"买：净成本现值 {result['own_pv']:,.2f}")
    print(f"租：净成本现值 {result['rent_pv']:,.2f}")
    print(f"买减租：{result['buy_minus_rent_pv']:,.2f}")
    print(f"按当前假设：{dict(buy='买更便宜', rent='租更便宜', tie='成本相同')[result['cheaper']]}")
    if "equivalent_rent_per_period" in result:
        print(f"可比租金门槛：{result['equivalent_rent_per_period']:,.2f}/期")
        print("报价低于门槛时租更便宜；高于门槛时买更便宜。")
    else:
        threshold = result["break_even_usage_per_year"]
        print(f"盈亏平衡年使用量：{threshold:,.2f}" if threshold is not None else "没有唯一的非负使用量门槛")
        if threshold is not None:
            direction = "高于" if result["buy_advantage_increases_with_usage"] else "低于"
            print(f"年使用量{direction}门槛时，买更便宜。")
        if result["break_even_utilization"] is not None:
            print(f"按输入可用工时计算的利用率门槛：{result['break_even_utilization']:.1%}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, default=Path(__file__).with_name("device-example.json"))
    arguments = parser.parse_args()
    try:
        case = Case(**json.loads(arguments.input.read_text()))
        show(evaluate(case))
    except (OSError, TypeError, ValueError) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
