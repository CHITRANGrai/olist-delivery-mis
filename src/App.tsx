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
type Detail = {
  onTime: number
  medianDaysLate: number
  buckets: { bucket: string; orders: number }[]
  cities: { city: string; state: string; orders: number; late: number; lateRate: number }[]
  categories: { category: string; orders: number; late: number; lateRate: number }[]
}

const brl = (value: number) => value.toLocaleString("en-US", { style: "currency", currency: "BRL", maximumFractionDigits: 0 })
const TABS = ["Overview", "Months", "States", "Categories", "Payments", "Definitions"] as const
const COLORS = ["#e8b86d", "#3ecfb2", "#7eb6d9", "#f07167", "#8aa0ad"]

function download(name: string, rows: string[][]) {
  const csv = rows.map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(",")).join("\n")
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }))
  const link = document.createElement("a")
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}

export default function App() {
  const [mis, setMis] = useState<Mis | null>(null)
  const [detail, setDetail] = useState<Detail | null>(null)
  const [tab, setTab] = useState<(typeof TABS)[number]>("Overview")
  const [month, setMonth] = useState("")
  const [state, setState] = useState("MA")
  const [floor, setFloor] = useState(500)
  const [query, setQuery] = useState("")
  const [categoryQuery, setCategoryQuery] = useState("")
  const [sort, setSort] = useState<"lateRate" | "orders" | "late">("lateRate")
  const [desc, setDesc] = useState(true)
  const [metric, setMetric] = useState<"lateRate" | "late" | "orders">("lateRate")
  const [showDelivered, setShowDelivered] = useState(false)
  const [pay, setPay] = useState("credit_card")

  useEffect(() => {
    Promise.all([fetch("/mis.json").then((r) => r.json()), fetch("/detail.json").then((r) => r.json())]).then(([data, extra]: [Mis, Detail]) => {
      setMis(data)
      setDetail(extra)
      setMonth(data.months[data.months.length - 1].month)
    })
  }, [])

  const states = useMemo(() => {
    if (!mis) return []
    const rows = mis.states
      .filter((row) => row.orders >= floor)
      .filter((row) => row.state.toLowerCase().includes(query.toLowerCase()))
    rows.sort((a, b) => (desc ? b[sort] - a[sort] : a[sort] - b[sort]))
    return rows
  }, [mis, floor, query, sort, desc])

  const categories = useMemo(() => {
    if (!detail) return []
    return detail.categories.filter((row) => row.category.toLowerCase().includes(categoryQuery.toLowerCase()))
  }, [detail, categoryQuery])

  if (!mis || !detail) return <main className="app">Loading the orders...</main>

  const picked = mis.months.find((row) => row.month === month) ?? mis.months[0]
  const chartMonths = mis.months.filter((row) => row.orders >= 100)
  const index = chartMonths.findIndex((row) => row.month === picked.month)
  const previous = index > 0 ? chartMonths[index - 1] : null
  const selected = mis.states.find((row) => row.state === state) ?? mis.states[0]
  const rank = [...mis.states].filter((row) => row.orders >= 500).sort((a, b) => b.lateRate - a.lateRate).findIndex((row) => row.state === selected.state) + 1
  const worstMonth = [...chartMonths].sort((a, b) => b.lateRate - a.lateRate)[0]
  const bestLarge = [...mis.states].filter((row) => row.orders >= 2000).sort((a, b) => a.lateRate - b.lateRate)[0]
  const selectedPay = mis.payments.find((row) => row.type === pay) ?? mis.payments[0]
  const statusRows = showDelivered ? mis.status : mis.status.filter((row) => row.status !== "delivered")

  return (
    <main className="app">
      <div className="top">
        <div>
          <p className="eyebrow">Olist · 2016 to 2018 · Chitrang</p>
          <h1>Olist delivery MIS</h1>
          <p className="lede">{mis.orders.toLocaleString("en-US")} real orders. Pin a month or a state, compare late rates, and export the filtered table.</p>
        </div>
        <div className="actions">
          <a className="excel" href="/Olist-Delivery-MIS.xlsx"><strong>Download Excel</strong><span>VLOOKUP state, late formula, HLOOKUP</span></a>
          <button className="ghost" type="button" onClick={() => window.print()}>Print this view</button>
        </div>
      </div>
      <nav>
        {TABS.map((name) => <button key={name} className={name === tab ? "on" : ""} type="button" onClick={() => setTab(name)}>{name}</button>)}
      </nav>
      <section className="kpis">
        <article className="card"><span>Orders</span><strong>{mis.orders.toLocaleString("en-US")}</strong><em>{mis.delivered.toLocaleString("en-US")} dated deliveries</em></article>
        <article className="card"><span>Late deliveries</span><strong>{mis.late.toLocaleString("en-US")}</strong><em>{(mis.lateRate * 100).toFixed(1)}% of dated deliveries</em></article>
        <article className="card"><span>On time</span><strong>{detail.onTime.toLocaleString("en-US")}</strong><em>Median late gap {detail.medianDaysLate} days</em></article>
        <article className="card"><span>{picked.month}</span><strong>{(picked.lateRate * 100).toFixed(1)}%</strong><em>{picked.late.toLocaleString("en-US")} late of {picked.orders.toLocaleString("en-US")}</em></article>
        <article className="card"><span>Freight share</span><strong>{((mis.freight / (mis.itemValue + mis.freight)) * 100).toFixed(1)}%</strong><em>{brl(mis.freight)} freight</em></article>
        <article className="card"><span>Payments</span><strong>{brl(mis.paymentValue)}</strong><em>Item price {brl(mis.itemValue)}</em></article>
      </section>
      <section className="insights">
        <article><b>Highest late month</b>{worstMonth.month} at {(worstMonth.lateRate * 100).toFixed(1)}%, {worstMonth.late.toLocaleString("en-US")} late orders.</article>
        <article><b>Best large state</b>{bestLarge.state} at {(bestLarge.lateRate * 100).toFixed(1)}% across {bestLarge.orders.toLocaleString("en-US")} deliveries.</article>
        <article><b>Watch list</b>Among states with at least 500 deliveries, MA has the highest late rate at 19.7%.</article>
      </section>

      {(tab === "Overview" || tab === "Months") && (
        <div className="grid">
          <section className="panel">
            <h2>Deliveries and late rate</h2>
            <div className="tools">
              <button type="button" className={metric === "lateRate" ? "on" : ""} onClick={() => setMetric("lateRate")}>Late rate</button>
              <button type="button" className={metric === "late" ? "on" : ""} onClick={() => setMetric("late")}>Late orders</button>
              <button type="button" className={metric === "orders" ? "on" : ""} onClick={() => setMetric("orders")}>Delivered</button>
            </div>
            <div className="months">
              {chartMonths.map((row) => <button key={row.month} type="button" className={row.month === picked.month ? "on" : ""} onClick={() => setMonth(row.month)}>{row.month}</button>)}
            </div>
            <div className="chart">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartMonths} onClick={(chart) => chart?.activeLabel && setMonth(String(chart.activeLabel))}>
                  <CartesianGrid stroke="#234255" vertical={false} />
                  <XAxis dataKey="month" stroke="#8aa0ad" tick={{ fontSize: 10 }} interval={0} angle={-40} textAnchor="end" height={58} />
                  <YAxis stroke="#8aa0ad" tickFormatter={(value) => metric === "lateRate" ? `${Math.round(value * 100)}%` : String(value)} />
                  <Tooltip formatter={(value) => metric === "lateRate" ? `${(Number(value) * 100).toFixed(1)}%` : Number(value).toLocaleString("en-US")} />
                  <Bar dataKey={metric} fill="#3ecfb2" radius={[6, 6, 0, 0]} />
                  {metric !== "lateRate" && <Line dataKey="lateRate" stroke="#f07167" dot={false} />}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </section>
          <section className="panel">
            <h2>{picked.month}</h2>
            <div className="stats">
              <div><span>Delivered</span>{picked.orders.toLocaleString("en-US")}</div>
              <div><span>Late</span>{picked.late.toLocaleString("en-US")}</div>
              <div><span>On time</span>{(picked.orders - picked.late).toLocaleString("en-US")}</div>
              <div><span>Vs overall late rate</span>{((picked.lateRate - mis.lateRate) * 100).toFixed(1)} pts</div>
            </div>
            <p className="quiet" style={{ marginTop: 12 }}>{previous ? `Previous chart month ${previous.month} was ${(previous.lateRate * 100).toFixed(1)}%.` : "This is the first month on the chart."}</p>
            <h2>How late the late orders were</h2>
            <p className="quiet">Days are the delivery date minus the estimated date. A same-day row was still after the estimated timestamp.</p>
            <div className="chart">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={detail.buckets}>
                  <CartesianGrid stroke="#234255" vertical={false} />
                  <XAxis dataKey="bucket" stroke="#8aa0ad" tick={{ fontSize: 11 }} />
                  <YAxis stroke="#8aa0ad" />
                  <Tooltip />
                  <Bar dataKey="orders" fill="#f07167" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      )}

      {(tab === "Overview" || tab === "Months") && (
        <section className="panel">
          <h2>Order status</h2>
          <div className="tools">
            <button type="button" className={showDelivered ? "on" : ""} onClick={() => setShowDelivered((value) => !value)}>{showDelivered ? "Delivered shown" : "Delivered hidden"}</button>
          </div>
          <p className="quiet">Delivered orders: {(mis.status.find((row) => row.status === "delivered")?.orders ?? 0).toLocaleString("en-US")}. Only delivered orders with both dates enter the late rate.</p>
          <div className="chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statusRows} layout="vertical">
                <XAxis type="number" stroke="#8aa0ad" />
                <YAxis type="category" dataKey="status" stroke="#8aa0ad" width={92} />
                <Tooltip />
                <Bar dataKey="orders" fill="#e8b86d" radius={[0, 8, 8, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      {(tab === "Overview" || tab === "States") && (
        <div className="grid">
          <section className="panel">
            <h2>Late rate by state</h2>
            <div className="tools">
              <label htmlFor="floor">Minimum deliveries</label>
              <select id="floor" value={floor} onChange={(event) => setFloor(Number(event.target.value))}>
                <option value={0}>All</option>
                <option value={500}>500+</option>
                <option value={2000}>2,000+</option>
              </select>
              <input value={query} placeholder="State code" onChange={(event) => setQuery(event.target.value)} />
              <button type="button" onClick={() => setDesc((value) => !value)}>{desc ? "High to low" : "Low to high"}</button>
              <button type="button" onClick={() => download("olist-states.csv", [["state", "orders", "late", "lateRate"], ...states.map((row) => [row.state, String(row.orders), String(row.late), String(row.lateRate)])])}>Export CSV</button>
            </div>
            <div className="chart">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={states.slice(0, 12)} onClick={(chart) => chart?.activeLabel && setState(String(chart.activeLabel))}>
                  <CartesianGrid stroke="#234255" vertical={false} />
                  <XAxis dataKey="state" stroke="#8aa0ad" interval={0} />
                  <YAxis stroke="#8aa0ad" tickFormatter={(value) => `${Math.round(value * 100)}%`} />
                  <Tooltip formatter={(value) => `${(Number(value) * 100).toFixed(1)}%`} />
                  <Bar dataKey="lateRate" fill="#f07167" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            {states.length === 0 && <p className="quiet">No state matches that filter.</p>}
            <table>
              <thead>
                <tr>
                  <th>State</th>
                  <th><button type="button" onClick={() => setSort("orders")}>Delivered</button></th>
                  <th><button type="button" onClick={() => setSort("late")}>Late</button></th>
                  <th><button type="button" onClick={() => setSort("lateRate")}>Late rate</button></th>
                </tr>
              </thead>
              <tbody>
                {states.map((row) => (
                  <tr key={row.state} className={row.state === selected.state ? "on" : ""} onClick={() => setState(row.state)}>
                    <td>{row.state}</td>
                    <td>{row.orders.toLocaleString("en-US")}</td>
                    <td>{row.late.toLocaleString("en-US")}</td>
                    <td>{(row.lateRate * 100).toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <section className="panel">
            <h2>{selected.state}</h2>
            <p className="quiet">{rank > 0 ? `Late-rate rank ${rank} among states with 500+ deliveries.` : "Below the 500-delivery watch list."}</p>
            <div className="stats">
              <div><span>Delivered</span>{selected.orders.toLocaleString("en-US")}</div>
              <div><span>Late</span>{selected.late.toLocaleString("en-US")}</div>
              <div><span>Late rate</span>{(selected.lateRate * 100).toFixed(1)}%</div>
              <div><span>Vs Brazil</span>{((selected.lateRate - mis.lateRate) * 100).toFixed(1)} pts</div>
            </div>
            <h2 style={{ marginTop: 16 }}>Largest cities</h2>
            <table>
              <thead><tr><th>City</th><th>State</th><th>Delivered</th><th>Late rate</th></tr></thead>
              <tbody>
                {detail.cities.filter((row) => !query || row.state.toLowerCase().includes(query.toLowerCase())).slice(0, 8).map((row) => (
                  <tr key={`${row.city}-${row.state}`} onClick={() => setState(row.state)}>
                    <td>{row.city}</td><td>{row.state}</td><td>{row.orders.toLocaleString("en-US")}</td><td>{(row.lateRate * 100).toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}

      {(tab === "Overview" || tab === "Categories") && (
        <section className="panel">
          <h2>Late rate by product category</h2>
          <p className="quiet">A delivered order counts once in each category on its items. Categories with fewer than 200 such orders are left out.</p>
          <div className="tools">
            <input value={categoryQuery} placeholder="Search category" onChange={(event) => setCategoryQuery(event.target.value)} />
            <button type="button" onClick={() => download("olist-categories.csv", [["category", "orders", "late", "lateRate"], ...categories.map((row) => [row.category, String(row.orders), String(row.late), String(row.lateRate)])])}>Export CSV</button>
          </div>
          <div className="chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categories.slice(0, 12)} layout="vertical" margin={{ left: 16 }}>
                <CartesianGrid stroke="#234255" horizontal={false} />
                <XAxis type="number" stroke="#8aa0ad" tickFormatter={(value) => `${Math.round(value * 100)}%`} />
                <YAxis type="category" dataKey="category" stroke="#8aa0ad" width={150} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(value) => `${(Number(value) * 100).toFixed(1)}%`} />
                <Bar dataKey="lateRate" fill="#e8b86d" radius={[0, 8, 8, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <table>
            <thead><tr><th>Category</th><th>Orders</th><th>Late</th><th>Late rate</th></tr></thead>
            <tbody>
              {categories.slice(0, 15).map((row) => (
                <tr key={row.category}><td>{row.category}</td><td>{row.orders.toLocaleString("en-US")}</td><td>{row.late.toLocaleString("en-US")}</td><td>{(row.lateRate * 100).toFixed(1)}%</td></tr>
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
                  <Pie data={mis.payments.filter((row) => row.value > 0)} dataKey="value" nameKey="type" innerRadius={70} outerRadius={110} onClick={(slice) => slice?.name && setPay(String(slice.name))}>
                    {mis.payments.filter((row) => row.value > 0).map((row, index) => <Cell key={row.type} fill={COLORS[index % COLORS.length]} />)}
                  </Pie>
                  <Tooltip formatter={(value) => brl(Number(value))} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </section>
          <section className="panel">
            <h2>{selectedPay.type}</h2>
            <div className="stats">
              <div><span>Rows</span>{selectedPay.payments.toLocaleString("en-US")}</div>
              <div><span>Value</span>{brl(selectedPay.value)}</div>
              <div><span>Share of payment value</span>{((selectedPay.value / mis.paymentValue) * 100).toFixed(1)}%</div>
              <div><span>Average row</span>{brl(selectedPay.payments ? selectedPay.value / selectedPay.payments : 0)}</div>
            </div>
            <table>
              <thead><tr><th>Type</th><th>Rows</th><th>Value</th><th>Share</th></tr></thead>
              <tbody>
                {mis.payments.map((row) => (
                  <tr key={row.type} className={row.type === selectedPay.type ? "on" : ""} onClick={() => setPay(row.type)}>
                    <td>{row.type}</td><td>{row.payments.toLocaleString("en-US")}</td><td>{brl(row.value)}</td><td>{((row.value / mis.paymentValue) * 100).toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="quiet">A payment can cover more than the item price because freight is included.</p>
          </section>
        </div>
      )}

      {tab === "Definitions" && (
        <section className="panel">
          <h2>How the workbook counts</h2>
          <p>Source: Brazilian E-Commerce Public Dataset by Olist. Real orders, anonymised. CC BY-NC-SA 4.0.</p>
          <p>Late means the order is delivered and the customer delivery date is after the estimated date. Delay days use the same two dates. Category late rates count a delivered order once per category on that order.</p>
          <p>VLOOKUP returns the state. HLOOKUP reads the month card. Author: Chitrang.</p>
        </section>
      )}
      <footer>Olist public dataset, CC BY-NC-SA 4.0. Dashboard by Chitrang.</footer>
    </main>
  )
}
