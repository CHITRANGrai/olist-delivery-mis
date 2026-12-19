"""Extra dashboard cuts from the Olist order files. Author: Chitrang."""

import json
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).parent
RAW = ROOT / "data" / "raw"
mis = json.loads((ROOT / "public" / "mis.json").read_text(encoding="utf-8"))

orders = pd.read_csv(RAW / "olist_orders_dataset.csv")
customers = pd.read_csv(RAW / "olist_customers_dataset.csv")
items = pd.read_csv(RAW / "olist_order_items_dataset.csv")
products = pd.read_csv(RAW / "olist_products_dataset.csv")
translation = pd.read_csv(RAW / "product_category_name_translation.csv")

orders["delivered"] = pd.to_datetime(orders["order_delivered_customer_date"])
orders["estimated"] = pd.to_datetime(orders["order_estimated_delivery_date"])
delivered = orders[
    (orders["order_status"] == "delivered")
    & orders["delivered"].notna()
    & orders["estimated"].notna()
].copy()
delivered["late"] = delivered["delivered"] > delivered["estimated"]
delivered["days"] = (delivered["delivered"] - delivered["estimated"]).dt.days
delivered = delivered.merge(customers[["customer_id", "customer_state", "customer_city"]], on="customer_id", how="left")

if len(delivered) != mis["delivered"] or int(delivered["late"].sum()) != mis["late"]:
    raise SystemExit("Delivered or late counts do not match mis.json")

late = delivered[delivered["late"]]
buckets = [
    ("Same day", int(((late["days"] <= 0)).sum())),
    ("1 to 3 days", int(((late["days"] >= 1) & (late["days"] <= 3)).sum())),
    ("4 to 7 days", int(((late["days"] >= 4) & (late["days"] <= 7)).sum())),
    ("8 to 14 days", int(((late["days"] >= 8) & (late["days"] <= 14)).sum())),
    ("15 days or more", int((late["days"] >= 15).sum())),
]
if sum(count for _, count in buckets) != mis["late"]:
    raise SystemExit("Delay buckets do not add up to the late count")

cities = (
    delivered.groupby(["customer_city", "customer_state"], as_index=False)
    .agg(orders=("order_id", "count"), late=("late", "sum"))
    .sort_values("orders", ascending=False)
    .head(20)
)

catalog = products.merge(translation, on="product_category_name", how="left")
catalog["category"] = catalog["product_category_name_english"].fillna(catalog["product_category_name"]).fillna("unknown")
order_category = items.merge(catalog[["product_id", "category"]], on="product_id", how="left")
order_category["category"] = order_category["category"].fillna("unknown")
order_category = order_category[["order_id", "category"]].drop_duplicates()
joined = delivered[["order_id", "late"]].merge(order_category, on="order_id", how="left")
joined["category"] = joined["category"].fillna("unknown")
categories = (
    joined.groupby("category", as_index=False)
    .agg(orders=("order_id", "count"), late=("late", "sum"))
)
categories["lateRate"] = categories["late"] / categories["orders"]
categories = categories[categories["orders"] >= 200].sort_values("lateRate", ascending=False)

payload = {
    "author": "Chitrang",
    "onTime": int((~delivered["late"]).sum()),
    "medianDaysLate": float(late["days"].median()),
    "buckets": [{"bucket": name, "orders": count} for name, count in buckets],
    "cities": [
        {
            "city": row.customer_city,
            "state": row.customer_state,
            "orders": int(row.orders),
            "late": int(row.late),
            "lateRate": round(float(row.late / row.orders), 4),
        }
        for row in cities.itertuples(index=False)
    ],
    "categories": [
        {
            "category": row.category,
            "orders": int(row.orders),
            "late": int(row.late),
            "lateRate": round(float(row.lateRate), 4),
        }
        for row in categories.itertuples(index=False)
    ],
}
(ROOT / "public" / "detail.json").write_text(json.dumps(payload), encoding="utf-8")
print(payload["onTime"], payload["medianDaysLate"], payload["buckets"], payload["categories"][0], payload["cities"][0])
