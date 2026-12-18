import { useEffect, useState } from "react"

type Month = { month: string; orders: number; late: number; lateRate: number }
type State = { state: string; orders: number; late: number; lateRate: number }
type Pay = { type: string; payments: number; value: number }
type Mis = {
  source: string
  orders: number
  delivered: number
  late: number
  lateRate: number
  itemValue: number
  freight: number
  paymentValue: number
  payments: Pay[]
  months: Month[]
  states: State[]
  watch: State[]
}

const brl = (value: number) =>
  value.toLocaleString("en-US", { style: "currency", currency: "BRL", maximumFractionDigits: 0 })

const TABS = ["Overview", "Months", "States", "Payments", "Definitions"] as const

export default function App() {
  const [mis, setMis] = useState<Mis | null>(null)
  const [tab, setTab] = useState<(typeof TABS)[number]>("Overview")
  const [month, setMonth] = useState("")
  const [minOrders, setMinOrders] = useState("500")

  useEffect(() => {
    fetch("/mis.json")
      .then((response) => response.json())
      .then((data: Mis) => {
        setMis(data)
        setMonth(data.months[data.months.length - 1].month)
      })
  }, [])

  if (!mis) return <main className="app">Loading the orders...</main>

  const picked = mis.months.find((row) => row.month === month) ?? mis.months[0]
  const floor = Number(minOrders)
  const states = mis.states.filter((row) => row.orders >= floor).sort((a, b) => b.lateRate - a.lateRate)
  const rio = mis.states.find((row) => row.state === "RJ")

  return (
    <main className="app">
      <div className="top">
        <div>
          <p className="eyebrow">Olist · 2016 to 2018 · Chitrang</p>
          <h1>Olist delivery MIS</h1>
          <p className="lede">
            {mis.orders.toLocaleString("en-US")} real orders from the public Olist dataset.
            The workbook uses VLOOKUP for the customer state and HLOOKUP for the month card.
            A delivery is late when the customer date is after the estimated date.
          </p>
        </div>
        <a className="excel" href="/Olist-Delivery-MIS.xlsx">
          <strong>Download Excel</strong>
          <span>Orders, customer lookup, and month card</span>
        </a>
      </div>
      <nav>
        {TABS.map((name) => (
          <button key={name} className={name === tab ? "on" : ""} type="button" onClick={() => setTab(name)}>
            {name}
          </button>
        ))}
      </nav>
      <section className="kpis">
        <article className="card"><span>Orders</span><strong>{mis.orders.toLocaleString("en-US")}</strong></article>
        <article className="card"><span>Delivered with both dates</span><strong>{mis.delivered.toLocaleString("en-US")}</strong></article>
        <article className="card"><span>Late deliveries</span><strong>{mis.late.toLocaleString("en-US")}</strong></article>
        <article className="card"><span>Late rate</span><strong>{(mis.lateRate * 100).toFixed(1)}%</strong></article>
      </section>

      {tab === "Overview" && (
        <section className="panel note">
          <h2>Delivery note</h2>
          <p>
            {mis.late.toLocaleString("en-US")} of {mis.delivered.toLocaleString("en-US")} delivered orders arrived after the estimated date ({(mis.lateRate * 100).toFixed(1)}%).
            Among states with at least 500 deliveries, Maranhão is the highest late rate, at {(mis.watch[0].lateRate * 100).toFixed(1)}%.
            Rio de Janeiro is the volume problem: {rio ? `${rio.late.toLocaleString("en-US")} late orders out of ${rio.orders.toLocaleString("en-US")}` : ""}, a {(rio ? rio.lateRate * 100 : 0).toFixed(1)}% late rate.
            Item price is {brl(mis.itemValue)}. Freight is {brl(mis.freight)}. Payments recorded are {brl(mis.paymentValue)}.
          </p>
        </section>
      )}

      {tab === "Months" && (
        <section className="panel">
          <div className="tools">
            <label htmlFor="month">Purchase month</label>
            <select id="month" value={month} onChange={(event) => setMonth(event.target.value)}>
              {mis.months.map((row) => <option key={row.month}>{row.month}</option>)}
            </select>
          </div>
          <div className="kpis">
            <article className="card"><span>{picked.month} delivered</span><strong>{picked.orders.toLocaleString("en-US")}</strong></article>
            <article className="card"><span>{picked.month} late</span><strong>{picked.late.toLocaleString("en-US")}</strong></article>
            <article className="card"><span>{picked.month} late rate</span><strong>{(picked.lateRate * 100).toFixed(1)}%</strong></article>
          </div>
        </section>
      )}

      {tab === "States" && (
        <section className="panel">
          <div className="tools">
            <label htmlFor="floor">Minimum delivered orders</label>
            <select id="floor" value={minOrders} onChange={(event) => setMinOrders(event.target.value)}>
              <option value="0">All states</option>
              <option value="500">500 or more</option>
              <option value="2000">2,000 or more</option>
            </select>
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
        <section className="panel">
          <h2>Payments</h2>
          <table>
            <thead><tr><th>Type</th><th>Rows</th><th>Value</th></tr></thead>
            <tbody>
              {mis.payments.map((row) => (
                <tr key={row.type}>
                  <td>{row.type}</td>
                  <td>{row.payments.toLocaleString("en-US")}</td>
                  <td>{brl(row.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {tab === "Definitions" && (
        <section className="panel">
          <h2>How the workbook counts</h2>
          <p>Source: {mis.source}. The orders are real and anonymised. The licence is CC BY-NC-SA 4.0.</p>
          <p>The late rate uses delivered orders that have both a customer delivery date and an estimated delivery date. Cancelled, shipped, and unavailable orders stay out of that rate.</p>
          <p>VLOOKUP returns the customer state. The late flag is a formula on the delivered date and the estimated date. HLOOKUP reads the latest 12 purchase months on the month card.</p>
          <p>The same cut is in sql/delivery.sql. Author: Chitrang.</p>
        </section>
      )}
    </main>
  )
}
