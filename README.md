# Olist delivery MIS

Author: **Chitrang**

A delivery pack built from the Brazilian E-Commerce Public Dataset by Olist. The orders are real and anonymised. Licence: CC BY-NC-SA 4.0.

Source: https://github.com/olist/work-at-olist-data

The raw CSV files are not stored in this repository. Download them from that source into `data/raw/` before running `build.py` or `enrich.py`. The Excel workbook, SQL, and dashboard files in this repo are the finished MIS.

## Excel

- **Customers** is the lookup master.
- **Orders** holds delivered orders that have both a customer delivery date and an estimated delivery date. VLOOKUP returns the customer state. The Late column is a formula.
- **MonthCard** is read with HLOOKUP.

A delivery is late when the customer delivery date is after the estimated delivery date.

`sql/delivery.sql` is the same cut. The live page reads `public/mis.json` and `public/detail.json`. Delay buckets, cities, and category late rates come from the same delivered-order cut.
