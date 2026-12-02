import { useEffect, useMemo, useRef, useState } from "react";
import Script from "next/script";
import SiteFrame from "./SiteFrame";
import { ChartCanvas, ChartState, KpiCard, Legend } from "./AnalyticsDashboard";
import { request } from "../lib/api";
import { OFFERED_SERVICES, FORMER_SERVICES, serviceName } from "../lib/services";
import { PERIODS, PRIORITIES, OUTCOMES, CLASSIFICATIONS, OUTCOME_COLORS, defaults, number, hourLabel, dateTime, filterError, queryString, validReport, validRecords, buildCharts } from "../lib/doctorAnalytics";
import styles from "./DoctorAnalytics.module.css";

// One request at a time per resource. Filter changes and unmount invalidate old responses.
export function useDoctorResource(path, query, account, validate, refresh) {
  const [state, setState] = useState({ key: "", data: null, loading: true, error: "" });
  const key = `${account.id}:${account.assignment}:${query}`;
  useEffect(() => {
    let disposed = false, timer;
    let controller;
    setState({ key, data: null, loading: true, error: "" });
    async function load() {
      controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      let live = true;
      try {
        const response = await request(`${path}?${query}`, { signal: controller.signal, cache: "no-store" });
        if (disposed) return;
        if (controller.signal.aborted) throw new Error("The request timed out. Please retry.");
        if (response?.error || !response?.success || !validate(response.data, account)) throw new Error(response?.error || "Doctor Analytics returned an invalid response. Please retry.");
        live = response.data.period.live;
        setState({ key, data: response.data, loading: false, error: "" });
      } catch (error) {
        if (!disposed) setState({ key, data: null, loading: false, error: error?.message || "Doctor Analytics is unavailable. Please retry." });
      } finally {
        clearTimeout(timeout);
        if (!disposed && live) timer = setTimeout(load, 30000);
      }
    }
    load();
    return () => { disposed = true; clearTimeout(timer); controller?.abort(); };
  }, [path, query, key, refresh]); // validators are stable module functions
  return state.key === key ? state : { key, data: null, loading: true, error: "" };
}

function Select({ label, value, onChange, options }) {
  return <label className={styles.field}><span>{label}</span><select value={value} onChange={event => onChange(event.target.value)} aria-label={label}>
    {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
  </select></label>;
}
function ChartPanel({ title, note, config, loading, empty, message, height = 280, legend, children }) {
  return <article className={styles.card} aria-label={title}>
    <h2>{title}</h2><p className={styles.note}>{note}</p>
    {loading || empty ? <ChartState loading={loading} message={message || "No patient visits found for the selected period."} /> : <ChartCanvas title={title} config={config} height={height} />}
    {legend}<div className={styles.chartDetails}>{children}</div>
  </article>;
}
function DataTable({ headers, rows }) {
  return <details className={styles.dataDetails}><summary>View chart data</summary><div className={styles.tableScroll} tabIndex={0} role="region" aria-label="Chart data">
    <table><thead><tr>{headers.map(header => <th key={header} scope="col">{header}</th>)}</tr></thead>
      <tbody>{rows.map((row, i) => <tr key={i}>{row.map((value, j) => <td key={j}>{value == null ? "N/A" : value}</td>)}</tr>)}</tbody></table>
  </div></details>;
}

export default function DoctorAnalytics({ account }) {
  const [draft, setDraft] = useState(defaults), [applied, setApplied] = useState(defaults);
  const [detail, setDetail] = useState({ outcome: "unserved", classification: "", search: "", page: 1, limit: 20 });
  const [search, setSearch] = useState("");
  const [refresh, setRefresh] = useState(0), [formError, setFormError] = useState(""), [exportError, setExportError] = useState(""), [exporting, setExporting] = useState(false), [chartError, setChartError] = useState(false);
  const exportRequest = useRef(null), mounted = useRef(true), exportSequence = useRef(0);
  const summaryQuery = queryString(applied), recordQuery = queryString(applied, detail);
  const report = useDoctorResource("/doctor/analytics", summaryQuery, account, validReport, refresh);
  const records = useDoctorResource("/doctor/analytics/records", recordQuery, account, validRecords, refresh);
  const data = report.data, metrics = data?.metrics;
  const configs = useMemo(() => data ? buildCharts(data) : {}, [data]);
  useEffect(() => {
    const timer = setTimeout(() => { setDetail(current => current.search === search.trim() ? current : { ...current, search: search.trim(), page: 1 }); }, 300);
    return () => clearTimeout(timer);
  }, [search]);
  useEffect(() => {
    exportSequence.current++; exportRequest.current?.abort(); setExporting(false); setExportError("");
  }, [summaryQuery, recordQuery]);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; exportSequence.current++; exportRequest.current?.abort(); }; }, []);
  function apply(event) {
    event.preventDefault(); const error = filterError(draft); setFormError(error); if (error) return;
    setApplied({ ...draft }); setDetail(current => ({ ...current, page: 1 }));
  }
  function reset() { setDraft(defaults()); setApplied(defaults()); setSearch(""); setDetail({ outcome: "unserved", classification: "", search: "", page: 1, limit: 20 }); setFormError(""); setExportError(""); }
  function changeDetail(patch) { setDetail(current => ({ ...current, ...patch, page: patch.page || 1 })); }
  async function exportReport() {
    if (exporting || !data || report.error) return;
    const sequence = ++exportSequence.current;
    exportRequest.current?.abort(); const controller = new AbortController(); exportRequest.current = controller;
    setExporting(true); setExportError("");
    const timer = setTimeout(() => controller.abort(), 30000);
    try {
      const response = await request(`/doctor/analytics/export?${recordQuery}`, { signal: controller.signal, cache: "no-store" });
      if (!mounted.current || sequence !== exportSequence.current) return;
      if (response?.error || typeof response?.blob !== "function") throw new Error(response?.error || "The report could not be exported.");
      const blob = await response.blob();
      if (!mounted.current || sequence !== exportSequence.current || controller.signal.aborted) return;
      const url = URL.createObjectURL(blob), link = document.createElement("a");
      link.href = url; link.download = `doctor-analytics_${data.period.from}_${data.period.to}.csv`; document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) { if (mounted.current && sequence === exportSequence.current) setExportError(controller.signal.aborted ? "Export timed out. Please retry." : error?.message || "Export failed. Please retry."); }
    finally { clearTimeout(timer); if (mounted.current && sequence === exportSequence.current) setExporting(false); }
  }
  const metricValue = (key, unit = "") => metrics ? `${number(metrics[key])}${metrics[key] == null ? "" : unit}` : "N/A";
  const cards = [
    { label: "Total Assigned Patients", key: "assigned", icon: "fas fa-users", tone: "blue", detail: "Distinct patient visits in your registration cohort." },
    { label: "Completed Consultations", key: "completed", icon: "fas fa-check-circle", tone: "green", detail: "Completed visits with valid start and completion records." },
    { label: "Unserved Patients", key: "unserved", icon: "fas fa-user-times", tone: "red", detail: "Eligible visits classified without a consultation; current-day waiting visits stay active." },
    { label: "Average Consultation Time", key: "avg_consultation_minutes", icon: "fas fa-clock", tone: "purple", unit: " min", detail: `${metrics?.consultation_samples ?? 0} valid completed durations. Transfers after start are excluded.` },
    { label: "Average Waiting Time", key: "avg_wait_minutes", icon: "fas fa-hourglass-half", tone: "amber", unit: " min", detail: `Registration to consultation start · ${metrics?.wait_samples ?? 0} valid records.` },
    { label: "Completion Rate", key: "completion_rate", icon: "fas fa-chart-line", tone: "teal", unit: "%", detail: "Completed cohort visits ÷ all eligible assigned cohort visits. Current-day results may change." }
  ];
  const busy = report.loading || records.loading;
  const retry = () => setRefresh(value => value + 1);
  const trendRows = data?.charts.trend || [];
  const periodText = data ? `${data.period.from} – ${data.period.to}` : applied.period === "custom" ? `${applied.from} – ${applied.to}` : PERIODS.find(([key]) => key === applied.period)?.[1];
  return <SiteFrame title="Analytics" icon="fas fa-chart-bar">
    <Script src="https://cdn.jsdelivr.net/npm/chart.js@4.5.1/dist/chart.umd.min.js" strategy="afterInteractive" onError={() => setChartError(true)} onReady={() => setChartError(false)} />
    <div className={styles.page}>
      <header className={styles.header}><div><h1>Analytics</h1><p>Monitor your consultation activities, patient outcomes, and workload performance.</p></div>
        <div className={styles.actions}><button type="button" className={styles.secondary} onClick={retry} disabled={busy}><i className="fas fa-sync-alt" aria-hidden="true" />Refresh</button>
          <button type="button" className={styles.primary} onClick={exportReport} disabled={!data || !!report.error || busy || exporting}><i className="fas fa-download" aria-hidden="true" />{exporting ? "Exporting…" : "Export CSV"}</button></div>
      </header>
      <form className={styles.filters} onSubmit={apply} aria-label="Analytics filters">
        <Select label="Date period" value={draft.period} onChange={period => setDraft(current => ({ ...current, period }))} options={PERIODS} />
        {draft.period === "custom" && <><label className={styles.field}><span>From Date</span><input type="date" aria-label="From Date" value={draft.from} onChange={event => setDraft(current => ({ ...current, from: event.target.value }))} required /></label>
          <label className={styles.field}><span>To Date</span><input type="date" aria-label="To Date" value={draft.to} min={draft.from || undefined} onChange={event => setDraft(current => ({ ...current, to: event.target.value }))} required /></label></>}
        <Select label="Healthcare service" value={draft.service} onChange={service => setDraft(current => ({ ...current, service }))} options={[["", "All Services"], ...OFFERED_SERVICES.map(({ value, label }) => [value, label]), ...FORMER_SERVICES.map(({ value, label }) => [value, `${label} (former)`])]} />
        <Select label="Priority classification" value={draft.priority} onChange={priority => setDraft(current => ({ ...current, priority }))} options={PRIORITIES} />
        <div className={styles.actions}><button className={styles.primary} type="submit">Apply</button><button className={styles.secondary} type="button" onClick={reset}>Reset</button></div>
        {formError && <p className={styles.error} role="alert">{formError}</p>}
      </form>
      <div className={styles.period} aria-live="polite"><strong>{periodText}</strong><span>Asia/Manila · {account.assignment}</span><span>{data ? `Observed ${dateTime(data.observed_at)}` : report.loading ? "Loading report…" : "Report unavailable"}</span></div>
      {(report.error || exportError) && <div role="alert" className={styles.error}><span>{report.error || exportError}</span><button type="button" onClick={report.error ? retry : exportReport}>Retry</button></div>}
      {chartError && <p role="alert" className={styles.error}>The chart library could not be loaded. Chart data tables remain available. Refresh to retry.</p>}
      {data?.metrics.assigned === 0 && <p role="status" className={styles.notice}>No patient visits found for the selected period and filters.</p>}
      <section className={styles.metrics} aria-label="Analytics summary" aria-busy={report.loading}>
        {cards.map(card => <div key={card.key} className={styles[card.tone]}><KpiCard label={card.label} value={metricValue(card.key, card.unit)} icon={card.icon} tone={`tone${card.tone[0].toUpperCase()}${card.tone.slice(1)}`} detail={metrics ? card.detail : "No verified data available."} loading={report.loading} missing={!metrics || metrics[card.key] == null} /></div>)}
      </section>
      <div className={styles.graphs}>
        <ChartPanel title="Patient Consultation Trend" note="Both series use registration intervals: assigned visits and the completed members of that same cohort." config={configs.trend} loading={report.loading} empty={!data || !metrics?.assigned}
          legend={<Legend items={[{ label: "Assigned Patients", color: "#2563eb" }, { label: "Completed Consultations", color: "#15803d" }]} />}>
          <DataTable headers={["Registration interval", "Assigned", "Completed"]} rows={trendRows.map(row => [row.key, row.assigned, row.completed])} />
        </ChartPanel>
        <ChartPanel title="Patient Visit Outcomes" note="One outcome per eligible visit. Categories add up to the total shown in the center." config={configs.outcomes} loading={report.loading} empty={!data || !metrics?.assigned}
          legend={data && <Legend items={data.charts.outcomes.map(row => ({ label: row.label, color: OUTCOME_COLORS[row.key], value: `${row.count} (${number(metrics.assigned ? row.count * 100 / metrics.assigned : 0)}%)` }))} />}>
          <DataTable headers={["Outcome", "Visits", "Percent"]} rows={(data?.charts.outcomes || []).map(row => [row.label, row.count, metrics.assigned ? `${number(row.count * 100 / metrics.assigned)}%` : "N/A"])} />
        </ChartPanel>
        <ChartPanel title="Consultations by Healthcare Service" note="Valid completed consultations. All 13 offered services remain visible when All Services is selected; historical service names are preserved." config={configs.services} height={Math.max(360, (data?.charts.services.length || 13) * 44 + 70)} loading={report.loading} empty={!data}>
          <DataTable headers={["Healthcare service", "Completed"]} rows={(data?.charts.services || []).map(row => [row.label, row.count])} />
        </ChartPanel>
        <ChartPanel title="Average Waiting and Consultation Time Trend" note="Grouped by registration interval. Each average uses its valid records; unavailable values are gaps, not zero minutes." config={configs.durations} loading={report.loading} empty={!data || (!metrics?.wait_samples && !metrics?.consultation_samples)} message="Insufficient recorded durations to calculate averages."
          legend={<Legend items={[{ label: "Average Waiting Time", color: "#b45309" }, { label: "Average Consultation Time", color: "#2563eb" }]} />}>
          <DataTable headers={["Registration interval", "Wait (min)", "Wait samples", "Consultation (min)", "Consultation samples"]} rows={trendRows.map(row => [row.key, number(row.avg_wait_minutes), row.wait_samples, number(row.avg_consultation_minutes), row.consultation_samples])} />
        </ChartPanel>
        <ChartPanel title="Patient Priority Distribution" note="A visit may appear in multiple priority categories. These overlapping counts are not shares of an exclusive total." config={configs.priorities} height={340} loading={report.loading} empty={!data}>
          {!!data?.quality.priority_unavailable && <p className={styles.note}>{data.quality.priority_unavailable} visit(s) have unavailable priority classifications.</p>}
          <DataTable headers={["Priority classification", "Visits"]} rows={(data?.charts.priorities || []).map(row => [row.label, row.count])} />
        </ChartPanel>
        <ChartPanel title="Patient Arrival by Hour" note="Registration times across the selected dates, in Asia/Manila. All 24 hours are included." config={configs.arrivals} height={340} loading={report.loading} empty={!data || !metrics?.assigned}>
          {data?.charts.busiest_hours.length > 0 && <p className={styles.note}><strong>Busiest arrival period:</strong> {data.charts.busiest_hours.map(hour => `${hourLabel(hour)}–${hourLabel((hour + 1) % 24)}`).join(", ")}</p>}
          <DataTable headers={["Manila hour", "Registered visits"]} rows={(data?.charts.arrivals || []).map(row => [hourLabel(row.hour), row.count])} />
        </ChartPanel>
      </div>
      <section className={styles.card} aria-labelledby="doctor-records-title">
        <h2 id="doctor-records-title">Unserved Patient Records</h2><p className={styles.note}>Read-only records from your eligible visits. Outcome, classification and search controls below affect this table and its export records only.</p>
        <div className={styles.recordFilters}>
          <label className={styles.field}><span>Search records</span><input type="search" aria-label="Search records" value={search} maxLength={100} placeholder="Patient name or queue ticket" onChange={event => setSearch(event.target.value)} /></label>
          <Select label="Records outcome" value={detail.outcome} onChange={outcome => changeDetail({ outcome, classification: "" })} options={OUTCOMES} />
          {detail.outcome === "unserved" && <Select label="Unserved classification" value={detail.classification} onChange={classification => changeDetail({ classification })} options={CLASSIFICATIONS} />}
          <Select label="Rows per page" value={detail.limit} onChange={limit => changeDetail({ limit: Number(limit) })} options={[[10, "10"], [20, "20"], [50, "50"]]} />
        </div>
        {records.error && <div className={styles.error} role="alert">{records.error}<button type="button" onClick={retry}>Retry</button></div>}
        <div className={styles.tableScroll} tabIndex={0} role="region" aria-label="Authorized patient records" aria-busy={records.loading}>
          <table className={styles.records}><thead><tr>{["Queue Ticket Number", "Patient Name", "Healthcare Service", "Registration Date and Time", "Visit Status", "Classification", "Recorded Cancellation Reason"].map(title => <th key={title} scope="col">{title}</th>)}</tr></thead>
            <tbody>{records.loading ? <tr><td colSpan={7}>Loading records…</td></tr> : records.error ? <tr><td colSpan={7}>Records unavailable.</td></tr> : !records.data?.rows.length ? <tr><td colSpan={7}>{detail.outcome === "unserved" ? "No unserved patients found." : "No matching patient visits found."}</td></tr> : records.data.rows.map(row => <tr key={row.id}>
              <td>{row.queue_number || "Not recorded"}</td><td>{row.patient_name || "Not recorded"}</td><td>{serviceName(row.service_type) || "Not recorded"}</td><td>{dateTime(row.created_at)}</td><td className={styles.status}>{row.status}</td><td>{row.classification_label}</td><td>{row.cancellation_reason || "Not recorded"}</td>
            </tr>)}</tbody>
          </table>
        </div>
        <div className={styles.pagination}><span aria-live="polite">{records.data ? `${records.data.total} visits · Page ${records.data.page} of ${records.data.page_count}` : ""}</span>
          <div className={styles.actions}><button type="button" className={styles.secondary} disabled={records.loading || !records.data || records.data.page <= 1} onClick={() => changeDetail({ page: records.data.page - 1 })}>Previous</button><button type="button" className={styles.secondary} disabled={records.loading || !records.data || records.data.page >= records.data.page_count} onClick={() => changeDetail({ page: records.data.page + 1 })}>Next</button></div>
        </div>
      </section>
      {data && <details className={styles.card}><summary className={styles.definitions}>Metric definitions and data limitations</summary>
        <ul className={styles.notes}>{data.notes.map(note => <li key={note}>{note}</li>)}</ul>
        {Object.values(data.quality).some(value => value > 0) && <p className={styles.notice}>{data.quality.assignment_conflicts_excluded} assignment conflict(s) excluded; {data.quality.transferred_durations_excluded} transferred consultation duration(s) excluded; {data.quality.priority_unavailable} priority classification(s) unavailable.</p>}
      </details>}
    </div>
  </SiteFrame>;
}
