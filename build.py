"""Olist delivery MIS from the public Olist order files. Author: Chitrang."""

import json
from pathlib import Path

import pandas as pd
from openpyxl import Workbook
from openpyxl.chart import BarChart, Reference
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.table import Table, TableStyleInfo

ROOT = Path(__file__).parent
RAW = ROOT / "data" / "raw"
PUBLIC = ROOT / "public"
PUBLIC.mkdir(exist_ok=True)
NAVY = "1B3A4B"
WHITE = "FFFFFF"
LINE = "D5DEE3"
thin = Border(
    left=Side(style="thin", color=LINE),
    right=Side(style="thin", color=LINE),
    top=Side(style="thin", color=LINE),
    bottom=Side(style="thin", color=LINE),
)


def header(ws, headers):
    for col, name in enumerate(headers, 1):
        cell = ws.cell(1, col, name)
        cell.font = Font(bold=True, color=WHITE, name="Calibri")
        cell.fill = PatternFill("solid", fgColor=NAVY)
        cell.alignment = Alignment(horizontal="center")
    ws.freeze_panes = "A2"


def main():
    orders = pd.read_csv(RAW / "olist_orders_dataset.csv")
    customers = pd.read_csv(RAW / "olist_customers_dataset.csv")
    payments = pd.read_csv(RAW / "olist_order_payments_dataset.csv")
    items = pd.read_csv(RAW / "olist_order_items_dataset.csv")

    orders["purchase"] = pd.to_datetime(orders["order_purchase_timestamp"])
    orders["delivered"] = pd.to_datetime(orders["order_delivered_customer_date"])
    orders["estimated"] = pd.to_datetime(orders["order_estimated_delivery_date"])
    orders["month"] = orders["purchase"].dt.strftime("%Y-%m")

    delivered = orders[
        (orders["order_status"] == "delivered")
        & orders["delivered"].notna()
        & orders["estimated"].notna()
    ].copy()
    delivered["late"] = delivered["delivered"] > delivered["estimated"]
    delivered["days_late"] = (delivered["delivered"] - delivered["estimated"]).dt.days

    state = customers[["customer_id", "customer_state", "customer_city"]]
    delivered = delivered.merge(state, on="customer_id", how="left")
    missing_state = int(delivered["customer_state"].isna().sum())

    pay = payments.groupby("payment_type", as_index=False).agg(
        payments=("order_id", "count"),
        value=("payment_value", "sum"),
    ).sort_values("value", ascending=False)
    item_value = float(items["price"].sum())
    freight = float(items["freight_value"].sum())
    payment_value = float(payments["payment_value"].sum())

    by_state = (
        delivered.groupby("customer_state", as_index=False)
        .agg(orders=("order_id", "count"), late=("late", "sum"))
        .sort_values("orders", ascending=False)
    )
    by_state["late_rate"] = by_state["late"] / by_state["orders"]
    watch = by_state[by_state["orders"] >= 500].sort_values("late_rate", ascending=False)

    months = sorted(delivered["month"].unique())
    by_month = []
    for month in months:
        group = delivered[delivered["month"] == month]
        by_month.append({
            "month": month,
            "orders": int(len(group)),
            "late": int(group["late"].sum()),
            "lateRate": round(float(group["late"].mean()), 4) if len(group) else 0,
        })

    # Excel holds the delivered-order register. Lookups and the late flag are formulas.
    cust_rows = customers[["customer_id", "customer_state", "customer_city"]].drop_duplicates("customer_id")
    wb = Workbook()
    cover = wb.active
    cover.title = "Cover"
    cover["A1"] = "Olist delivery MIS"
    cover["A1"].font = Font(size=22, bold=True, color=NAVY, name="Calibri")
    cover["A3"] = "Author"
    cover["B3"] = "Chitrang"
    cover["A4"] = "Source"
    cover["B4"] = "Brazilian E-Commerce Public Dataset by Olist. Real orders, anonymised. CC BY-NC-SA 4.0."
    cover["A5"] = "Window"
    cover["B5"] = "Purchases from 4 Sep 2016 to 17 Oct 2018."
    cover["A6"] = "Excel"
    cover["B6"] = "VLOOKUP returns the customer state. The late flag compares the delivered date with the estimated date. HLOOKUP reads the month card."
    cover["A7"] = "Late"
    cover["B7"] = "A delivered order is late when the customer delivery date is after the estimated delivery date. Other statuses stay out of the late rate."
    for row in range(3, 8):
        cover.cell(row, 1).font = Font(bold=True, color=NAVY, name="Calibri")
    cover.column_dimensions["A"].width = 16
    cover.column_dimensions["B"].width = 110

    cust = wb.create_sheet("Customers")
    header(cust, ["Customer", "State", "City"])
    for i, row in enumerate(cust_rows.itertuples(index=False), 2):
        cust.cell(i, 1, row.customer_id)
        cust.cell(i, 2, row.customer_state)
        cust.cell(i, 3, row.customer_city)
    last_cust = len(cust_rows) + 1
    cust.auto_filter.ref = f"A1:C{last_cust}"
    cust.column_dimensions["A"].width = 36
    cust.column_dimensions["B"].width = 10
    cust.column_dimensions["C"].width = 24

    reg = wb.create_sheet("Orders")
    header(reg, ["Order", "Customer", "State", "Month", "Delivered", "Estimated", "Late"])
    delivered_sorted = delivered.sort_values("purchase")
    for i, row in enumerate(delivered_sorted.itertuples(index=False), 2):
        reg.cell(i, 1, row.order_id)
        reg.cell(i, 2, row.customer_id)
        reg.cell(i, 3, f"=VLOOKUP(B{i},Customers!$A$2:$B${last_cust},2,FALSE)")
        reg.cell(i, 4, row.month)
        reg.cell(i, 5, row.delivered.to_pydatetime())
        reg.cell(i, 6, row.estimated.to_pydatetime())
        reg.cell(i, 7, f'=IF(E{i}>F{i},"Late","On time")')
        reg.cell(i, 5).number_format = "DD-MMM-YYYY"
        reg.cell(i, 6).number_format = "DD-MMM-YYYY"
    last = len(delivered_sorted) + 1
    reg.auto_filter.ref = f"A1:G{last}"
    reg.add_table(Table(displayName="DeliveryRegister", ref=f"A1:G{last}", tableStyleInfo=TableStyleInfo(name="TableStyleMedium2", showRowStripes=True)))
    for col, width in enumerate([36, 36, 10, 12, 16, 16, 12], 1):
        reg.column_dimensions[get_column_letter(col)].width = width

    card = wb.create_sheet("MonthCard")
    card["A1"] = "Month"
    card["A2"] = "Delivered orders"
    card["A3"] = "Late orders"
    # Month card uses the latest 12 purchase months so HLOOKUP stays readable.
    card_months = months[-12:]
    for col, month in enumerate(card_months, 2):
        letter = get_column_letter(col)
        card.cell(1, col, month).font = Font(bold=True, color=WHITE, name="Calibri")
        card.cell(1, col).fill = PatternFill("solid", fgColor=NAVY)
        card.cell(2, col, f"=COUNTIF(Orders!$D$2:$D$120000,{letter}$1)")
        card.cell(3, col, f'=COUNTIFS(Orders!$D$2:$D$120000,{letter}$1,Orders!$G$2:$G$120000,"Late")')
        card.column_dimensions[letter].width = 12
    card.column_dimensions["A"].width = 20
    card["A5"] = "HLOOKUP on the Dashboard reads this card. The card shows the latest 12 purchase months."
    card["A5"].font = Font(name="Calibri", italic=True)

    dash = wb.create_sheet("Dashboard", 1)
    dash["A1"] = "Olist delivery MIS"
    dash["A1"].font = Font(size=20, bold=True, color=NAVY, name="Calibri")
    dash["A3"] = "Month to read"
    dash["B3"] = card_months[-1]
    dash["A5"] = "Delivered orders"
    dash["B5"] = '=COUNTIF(Orders!G2:G120000,"On time")+COUNTIF(Orders!G2:G120000,"Late")'
    dash["A6"] = "Late orders"
    dash["B6"] = '=COUNTIF(Orders!G2:G120000,"Late")'
    dash["A7"] = "Late rate"
    dash["B7"] = "=B6/B5"
    dash["B7"].number_format = "0.0%"
    dash["A9"] = "Selected month delivered"
    dash["B9"] = f"=HLOOKUP(B3,MonthCard!$B$1:${get_column_letter(1+len(card_months))}$3,2,FALSE)"
    dash["A10"] = "Selected month late"
    dash["B10"] = f"=HLOOKUP(B3,MonthCard!$B$1:${get_column_letter(1+len(card_months))}$3,3,FALSE)"
    for row in (5, 6, 7, 9, 10):
        dash.cell(row, 1).font = Font(name="Calibri", size=12)
        dash.cell(row, 2).font = Font(name="Calibri", size=14, bold=True, color=NAVY)
    dash["A12"] = "State"
    dash["B12"] = "Delivered"
    dash["C12"] = "Late"
    for col in range(1, 4):
        dash.cell(12, col).font = Font(bold=True, color=WHITE, name="Calibri")
        dash.cell(12, col).fill = PatternFill("solid", fgColor=NAVY)
    for i, row in enumerate(watch.head(8).itertuples(index=False), 13):
        dash.cell(i, 1, row.customer_state).font = Font(name="Calibri")
        dash.cell(i, 2, f'=COUNTIF(Orders!$C$2:$C$120000,A{i})')
        dash.cell(i, 3, f'=COUNTIFS(Orders!$C$2:$C$120000,A{i},Orders!$G$2:$G$120000,"Late")')
    chart = BarChart()
    chart.type = "col"
    chart.title = "Late orders in states with at least 500 deliveries"
    chart.style = 10
    chart.legend = None
    chart.add_data(Reference(dash, min_col=3, min_row=12, max_row=20), titles_from_data=True)
    chart.set_categories(Reference(dash, min_col=1, min_row=13, max_row=20))
    chart.width = 18
    chart.height = 7
    dash.add_chart(chart, "E12")
    dash.column_dimensions["A"].width = 32
    dash.column_dimensions["B"].width = 16
    dash.column_dimensions["C"].width = 12
    dash.oddHeader.left.text = "Chitrang · Olist delivery MIS"
    wb.save(PUBLIC / "Olist-Delivery-MIS.xlsx")

    (ROOT / "sql").mkdir(exist_ok=True)
    (ROOT / "sql" / "delivery.sql").write_text(
        """-- Olist delivery MIS. Author: Chitrang.
-- Source: Brazilian E-Commerce Public Dataset by Olist.
-- Late means delivered status, and the customer delivery timestamp is after the estimated delivery timestamp.

SELECT c.customer_state,
       COUNT(*) AS delivered_orders,
       SUM(CASE WHEN o.order_delivered_customer_date > o.order_estimated_delivery_date THEN 1 ELSE 0 END) AS late_orders
FROM orders o
JOIN customers c ON c.customer_id = o.customer_id
WHERE o.order_status = 'delivered'
  AND o.order_delivered_customer_date IS NOT NULL
  AND o.order_estimated_delivery_date IS NOT NULL
GROUP BY c.customer_state
ORDER BY delivered_orders DESC;
""",
        encoding="utf-8",
    )

    late_count = int(delivered["late"].sum())
    payload = {
        "author": "Chitrang",
        "source": "Brazilian E-Commerce Public Dataset by Olist",
        "orders": int(len(orders)),
        "delivered": int(len(delivered)),
        "late": late_count,
        "lateRate": round(late_count / len(delivered), 4),
        "missingState": missing_state,
        "itemValue": round(item_value, 2),
        "freight": round(freight, 2),
        "paymentValue": round(payment_value, 2),
        "status": orders["order_status"].value_counts().rename_axis("status").reset_index(name="orders").to_dict("records"),
        "payments": [
            {"type": row.payment_type, "payments": int(row.payments), "value": round(float(row.value), 2)}
            for row in pay.itertuples(index=False)
        ],
        "months": by_month,
        "states": [
            {
                "state": row.customer_state,
                "orders": int(row.orders),
                "late": int(row.late),
                "lateRate": round(float(row.late_rate), 4),
            }
            for row in by_state.itertuples(index=False)
        ],
        "watch": [
            {
                "state": row.customer_state,
                "orders": int(row.orders),
                "late": int(row.late),
                "lateRate": round(float(row.late_rate), 4),
            }
            for row in watch.head(8).itertuples(index=False)
        ],
    }
    (PUBLIC / "mis.json").write_text(json.dumps(payload), encoding="utf-8")
    print(json.dumps({k: payload[k] for k in ["orders", "delivered", "late", "lateRate", "itemValue", "freight", "paymentValue", "missingState"]}))
    print("watch", payload["watch"][:4])
    print("months", len(by_month), by_month[0]["month"], by_month[-1]["month"])


if __name__ == "__main__":
    main()
