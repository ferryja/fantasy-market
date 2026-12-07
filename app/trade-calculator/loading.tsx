export default function TradeCalculatorLoading() {
  return (
    <main className="app-shell trade-calculator-shell">
      <section aria-busy="true" className="trade-loading-state">
        <span>Fantasy IQ trade market</span>
        <h1>Loading trade values…</h1>
        <p>Refreshing player metadata and the current projection window.</p>
      </section>
    </main>
  );
}
