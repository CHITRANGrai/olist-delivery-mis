import { useEffect, useMemo, useState } from "react"
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"

type Month = { month: string; orders: number; late: number; lateRate: number }
type StateRow = { state: string; orders: number; late: number; lateRate: number }
type Pay = { type: string; payments: number; value: number }
type Status = { status: string; orders: number }
type Mis = {
  orders: number
  delivered: number
  late: number
  lateRate: number
  itemValue: number
  freight: number
  paymentValue: number
  payments: Pay[]
  months: Month[]
  states: StateRow[]
  status: Status[]
}

const brl = (value: number) =>
  value.toLocaleString("en-US", { style: "currency", currency: "BRL", maximumFractionDigits: 0 })

const TABS = ["Overview", "Months", "States", "Payments", "Definitions"] as const
const COLORS = ["#e8b86d", "#3ecfb2", "#7eb6d9", "#f07167", "#8aa0ad"]

export default function App() {
  const [mis, setMis] = useState<Mis | null>(null)
  const [tab, setTab] = useState<(typeof TABS)[number]>("Overview")
  const [month, setMonth] = useState("")
  const [floor, setFloor] = useState(500)
  const [query, setQuery] = useState("")
  const [sort, setSort] = useState<"lateRate" | "orders">("lateRate")

  useEffect(() => {
    fetch("/mis.json")
      .then((response) => response.json())
      .then((data: Mis) => {
        setMis(data)
        setMonth(data.months[data.months.length - 1].month)
      })
  }, [])

  const states = useMemo(() => {
    if (!mis) return []
    return mis.states
      .filter((row) => row.orders >= floor)
      .filter((row) => row.state.toLowerCase().includes(query.toLowerCase()))
      .sort((a, b) => b[sort] - a[sort])
  }, [mis, floor, query, sort])

  if (!mis) return <main className="app">Loading the orders...</main>

  const picked = mis.months.find((row) => row.month === month) ?? mis.months[0]
  const chartMonths = mis.months.filter((row) => row.orders >= 100)

  return (
    <main className="app">
      <div className="top">
        <div>
          <p className="eyebrow">Olist · 2016 to 2018 · Chitrang</p>
          <h1>Olist delivery MIS</h1>
          <p className="lede">
            {mis.orders.toLocaleString("en-US")} real orders. Click a month. Filter states by volume, then sort by late rate or by deliveries.
          </p>
        </div>
        <a className="excel" href="/Olist-Delivery-MIS.xlsx">
          <strong>Download Excel</strong>
          <span>VLOOKUP state, late formula, HLOOKUP</span>
        </a>
      </div>
      <nav>
        {TABS.map((name) => (
          <button key={name} className={name === tab ? "on" : ""} type="button" onClick={() => setTab(name)}>{name}</button>
        ))}
      </nav>
      <section className="kpis">
        <article className="card"><span>Orders</span><strong>{mis.orders.toLocaleString("en-US")}</strong><em>{mis.delivered.toLocaleString("en-US")} dated deliveries</em></article>
        <article className="card"><span>Late deliveries</span><strong>{mis.late.toLocaleString("en-US")}</strong><em>{(mis.lateRate * 100).toFixed(1)}% of dated deliveries</em></article>
        <article className="card"><span>{picked.month}</span><strong>{(picked.lateRate * 100).toFixed(1)}%</strong><em>{picked.late.toLocaleString("en-US")} late of {picked.orders.toLocaleString("en-US")}</em></article>
        <article className="card"><span>Freight share</span><strong>{((mis.freight / (mis.itemValue + mis.freight)) * 100).toFixed(1)}%</strong><em>{brl(mis.freight)} freight</em></article>
      </section>

      {(tab === "Overview" || tab === "Months") && (
        <div className="grid">
          <section className="panel">
            <h2>Delivered orders and late rate</h2>
            <p className="quiet">Bars are dated deliveries. The line is the late rate. Months with fewer than 100 deliveries are left off the chart.</p>
            <div className="months">
              {chartMonths.map((row) => (
                <button key={row.month} type="button" className={row.month === picked.month ? "on" : ""} onClick={() => setMonth(row.month)}>{row.month}</button>
              ))}
            </div>
            <div className="chart">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartMonths} onClick={(state) => state?.activeLabel && setMonth(String(state.activeLabel))}>
                  <CartesianGrid stroke="#234255" vertical={false} />
                  <XAxis dataKey="month" stroke="#8aa0ad" tick={{ fontSize: 10 }} interval={0} angle={-40} textAnchor="end" height={58} />
                  <YAxis yAxisId="left" stroke="#8aa0ad" />
                  <YAxis yAxisId="right" orientation="right" stroke="#f07167" tickFormatter={(value) => `${Math.round(value * 100)}%`} />
                  <Tooltip formatter={(value, name) => name === "lateRate" ? `${(Number(value) * 100).toFixed(1)}%` : Number(value).toLocaleString("en-US")} />
                  <Legend />
                  <Bar yAxisId="left" dataKey="orders" name="Delivered" fill="#3ecfb2" radius={[6, 6, 0, 0]} />
                  <Line yAxisId="right" dataKey="lateRate" name="Late rate" stroke="#f07167" strokeWidth={2} dot={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </section>
          <section className="panel">
            <h2>Order status</h2>
            <p className="quiet">Delivered orders: {(mis.status.find((row) => row.status === "delivered")?.orders ?? 0).toLocaleString("en-US")}. The chart shows every other status. Only delivered orders with both dates enter the late rate.</p>
            <div className="chart">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={mis.status.filter((row) => row.status !== "delivered")} layout="vertical" margin={{ left: 8, right: 12 }}>
                  <XAxis type="number" stroke="#8aa0ad" />
                  <YAxis type="category" dataKey="status" stroke="#8aa0ad" width={92} />
                  <Tooltip />
                  <Bar dataKey="orders" fill="#e8b86d" radius={[0, 8, 8, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      )}

      {(tab === "Overview" || tab === "States") && (
        <section className="panel" style={{ marginTop: 14 }}>
          <h2>Late rate by state</h2>
          <div className="tools">
            <label htmlFor="floor">Minimum deliveries</label>
            <select id="floor" value={floor} onChange={(event) => setFloor(Number(event.target.value))}>
              <option value={0}>All</option>
              <option value={500}>500+</option>
              <option value={2000}>2,000+</option>
            </select>
            <input value={query} placeholder="State code" onChange={(event) => setQuery(event.target.value)} />
            <button type="button" onClick={() => setSort(sort === "lateRate" ? "orders" : "lateRate")}>Sort by {sort === "lateRate" ? "late rate" : "deliveries"}</button>
          </div>
          <div className="chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={states.slice(0, 12)} margin={{ bottom: 8 }}>
                <CartesianGrid stroke="#234255" vertical={false} />
                <XAxis dataKey="state" stroke="#8aa0ad" interval={0} />
                <YAxis stroke="#8aa0ad" tickFormatter={(value) => `${Math.round(value * 100)}%`} />
                <Tooltip formatter={(value) => `${(Number(value) * 100).toFixed(1)}%`} />
                <Bar dataKey="lateRate" name="Late rate" fill="#f07167" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <table>
            <thead><tr><th>State</th><th>Delivered</th><th>Late</th><th>Late rate</th></tr></thead>
            <tbody>
              {states.map((row) => (
                <tr key={row.state}>
                  <td>{row.state}</td>
                  <td>{row.orders.toLocaleString("en-US")}</td>
                  <td>{row.late.toLocaleString("en-US")}</td>
                  <td>{(row.lateRate * 100).toFixed(1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {tab === "Payments" && (
        <div className="grid">
          <section className="panel">
            <h2>Payment value</h2>
            <div className="chart">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={mis.payments.filter((row) => row.value > 0)} dataKey="value" nameKey="type" innerRadius={70} outerRadius={110}>
                    {mis.payments.filter((row) => row.value > 0).map((row, index) => (
                      <Cell key={row.type} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => brl(Number(value))} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </section>
          <section className="panel">
            <h2>Recorded amounts</h2>
            <table>
              <thead><tr><th>Type</th><th>Rows</th><th>Value</th></tr></thead>
              <tbody>
                {mis.payments.map((row) => (
                  <tr key={row.type}><td>{row.type}</td><td>{row.payments.toLocaleString("en-US")}</td><td>{brl(row.value)}</td></tr>
                ))}
              </tbody>
            </table>
            <p className="quiet">Item price {brl(mis.itemValue)}. Payments {brl(mis.paymentValue)}. A payment can cover more than the item price because freight is included.</p>
          </section>
        </div>
      )}

      {tab === "Definitions" && (
        <section className="panel" style={{ marginTop: 14 }}>
          <h2>How the workbook counts</h2>
          <p>Source: Brazilian E-Commerce Public Dataset by Olist. Real orders, anonymised. CC BY-NC-SA 4.0.</p>
          <p>Late means the order is delivered and the customer delivery date is after the estimated date. VLOOKUP returns the state. HLOOKUP reads the month card. Author: Chitrang.</p>
        </section>
      )}
    </main>
  )
}
