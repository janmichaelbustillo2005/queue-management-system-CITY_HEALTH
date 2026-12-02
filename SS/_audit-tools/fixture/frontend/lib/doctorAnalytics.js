import { serviceColor, priorityColor } from "./analyticsCharts";

export const PERIODS = [["today", "Today"], ["yesterday", "Yesterday"], ["week", "This Week"], ["month", "This Month"], ["custom", "Custom Date Range"]];
export const PRIORITIES = [["all", "All Classifications"], ["regular", "Regular"], ["senior", "Senior Citizen"], ["pwd", "Person with Disability"], ["indigenous", "Indigenous Person"], ["solo_parent", "Solo Parent"], ["pregnant", "Pregnant"]];
export const OUTCOMES = [["unserved", "Unserved"], ["all", "All Outcomes"], ["completed", "Completed"], ["waiting", "Waiting"], ["serving", "Serving"], ["incomplete", "Incomplete Consultation"], ["undetermined", "Undetermined Outcome"]];
export const CLASSIFICATIONS = [["", "All unserved classifications"], ["not_confirmed", "Not Confirmed"], ["not_called", "Not Called"], ["consultation_not_started", "Consultation Not Started"], ["cancelled_before_consultation", "Cancelled Before Consultation"]];
export const OUTCOME_COLORS = { completed: "#15803d", unserved: "#b91c1c", waiting: "#b45309", serving: "#2563eb", incomplete: "#7e22ce", undetermined: "#64748b" };
export const defaults = () => ({ period: "today", from: "", to: "", service: "", priority: "all" });
export const number = value => value == null || !Number.isFinite(Number(value)) ? "N/A" : Number(value).toLocaleString("en-US", { maximumFractionDigits: 1 });
export const hourLabel = hour => `${hour % 12 || 12} ${hour < 12 ? "AM" : "PM"}`;
export const dateTime = value => value ? new Date(value).toLocaleString("en-PH", { timeZone: "Asia/Manila", year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true }) : "Not recorded";

export function filterError(filters) {
  if (filters.period !== "custom") return "";
  const valid = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
  if (!valid(filters.from) || !valid(filters.to)) return "Choose valid From Date and To Date values.";
  if (filters.from > filters.to) return "From Date must not exceed To Date.";
  if ((Date.parse(filters.to) - Date.parse(filters.from)) / 86400000 >= 366) return "Choose a date range of at most 366 days.";
  return "";
}

export function queryString(filters, detail = null) {
  const query = new URLSearchParams({ period: filters.period, service: filters.service, priority: filters.priority });
  if (filters.period === "custom") { query.set("from", filters.from); query.set("to", filters.to); }
  if (detail) Object.entries(detail).forEach(([key, value]) => { if (value !== "" && value != null) query.set(key, String(value)); });
  return query.toString();
}

export function validReport(data, account) {
  return data?.account?.id_num === account.id && data?.account?.doctor === account.assignment &&
    Number.isInteger(data?.metrics?.assigned) && data.metrics.assigned >= 0 &&
    ["trend", "outcomes", "services", "priorities", "arrivals"].every(key => Array.isArray(data?.charts?.[key])) &&
    data.charts.outcomes.reduce((sum, row) => sum + row.count, 0) === data.metrics.assigned && Array.isArray(data.notes);
}

export function validRecords(data, account) {
  return data?.account?.id_num === account.id && data?.account?.doctor === account.assignment && Array.isArray(data.rows) &&
    Number.isInteger(data.total) && data.total >= 0 && Number.isInteger(data.page_count) && data.page_count >= 1;
}

function wrappedLabel(label, length = 23) {
  const lines = [""];
  String(label).split(" ").forEach(word => {
    const last = lines.length - 1;
    if (lines[last] && lines[last].length + word.length + 1 > length) lines.push(word);
    else lines[last] += `${lines[last] ? " " : ""}${word}`;
  });
  return lines;
}
const valueLabels = {
  id: "doctorValueLabels",
  afterDatasetsDraw(chart) {
    const { ctx } = chart;
    ctx.save(); ctx.fillStyle = "#334155"; ctx.font = "12px sans-serif";
    chart.data.datasets.forEach((dataset, index) => chart.getDatasetMeta(index).data.forEach((element, i) => {
      const value = dataset.data[i]; if (value == null) return;
      const horizontal = chart.options.indexAxis === "y";
      ctx.textAlign = horizontal ? "left" : "center"; ctx.textBaseline = horizontal ? "middle" : "bottom";
      ctx.fillText(String(value), element.x + (horizontal ? 6 : 0), element.y - (horizontal ? 0 : 4));
    }));
    ctx.restore();
  }
};
const centerTotal = total => ({ id: "doctorCenterTotal", afterDraw(chart) {
  const { ctx, chartArea: { left, right, top, bottom } } = chart;
  ctx.save(); ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "#183d29";
  ctx.font = "bold 28px sans-serif"; ctx.fillText(String(total), (left + right) / 2, (top + bottom) / 2 - 9);
  ctx.font = "13px sans-serif"; ctx.fillText("patient visits", (left + right) / 2, (top + bottom) / 2 + 18); ctx.restore();
} });

export function buildCharts(report) {
  const charts = report.charts;
  const labels = charts.trend.map(row => report.period.granularity === "hour"
    ? hourLabel(new Date(Date.parse(row.start_at) + 8 * 3600000).getUTCHours()) : row.key);
  const base = { responsive: true, maintainAspectRatio: false, animation: false,
    plugins: { legend: { display: false } }, layout: { padding: { right: 28, top: 16 } } };
  const axes = (unit, counts = false) => ({ x: { ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 8 }, grid: { display: false } },
    y: { beginAtZero: true, title: { display: true, text: unit }, ticks: counts ? { precision: 0 } : {} } });
  const line = (datasets, duration = false) => ({ type: "line", data: { labels, datasets: datasets.map(set => ({ ...set, tension: 0.15, pointRadius: labels.length > 62 ? 0 : 2, spanGaps: false, borderWidth: 2 })) }, options: {
    ...base, interaction: { mode: "index", intersect: false }, scales: axes(duration ? "Minutes" : "Patient visits", !duration), plugins: {
      ...base.plugins, tooltip: { callbacks: { label(context) {
        if (!duration) return `${context.dataset.label}: ${number(context.raw)} visits`;
        const row = charts.trend[context.dataIndex], samples = context.datasetIndex === 0 ? row.wait_samples : row.consultation_samples;
        return `${context.dataset.label}: ${number(context.raw)} min (${samples} valid records)`;
      } } }
    }
  } });
  const bars = (rows, colors, horizontal = true) => ({ type: "bar", data: { labels: rows.map(row => horizontal ? wrappedLabel(row.label) : row.label),
    datasets: [{ label: "Patient visits", data: rows.map(row => row.count), backgroundColor: colors, borderRadius: 3, maxBarThickness: 28 }] }, plugins: [valueLabels],
    options: { ...base, indexAxis: horizontal ? "y" : "x", scales: horizontal ? {
      x: { beginAtZero: true, grace: "15%", ticks: { precision: 0 }, title: { display: true, text: "Patient visits" } },
      y: { ticks: { autoSkip: false, font: { size: 12 } }, grid: { display: false } }
    } : { ...axes("Patient visits", true), y: { ...axes("Patient visits", true).y, grace: "15%" } },
    plugins: { ...base.plugins, tooltip: { callbacks: { title: contexts => rows[contexts[0].dataIndex].label } } } }
  });
  return {
    trend: line([{ label: "Assigned Patients", data: charts.trend.map(row => row.assigned), borderColor: "#2563eb" }, { label: "Completed Consultations", data: charts.trend.map(row => row.completed), borderColor: "#15803d" }]),
    outcomes: { type: "doughnut", data: { labels: charts.outcomes.map(row => row.label), datasets: [{ data: charts.outcomes.map(row => row.count), backgroundColor: charts.outcomes.map(row => OUTCOME_COLORS[row.key]), borderWidth: 2, borderColor: "#ffffff" }] },
      plugins: [centerTotal(report.metrics.assigned)], options: { ...base, cutout: "72%", plugins: { ...base.plugins, tooltip: { callbacks: { label: context => `${context.label}: ${context.raw} (${number(report.metrics.assigned ? context.raw * 100 / report.metrics.assigned : 0)}%)` } } } } },
    services: bars(charts.services, charts.services.map(row => serviceColor(row.key, Math.max(0, charts.services.findIndex(item => item.key === row.key))))),
    durations: line([{ label: "Average Waiting Time", data: charts.trend.map(row => row.avg_wait_minutes), borderColor: "#b45309" }, { label: "Average Consultation Time", data: charts.trend.map(row => row.avg_consultation_minutes), borderColor: "#2563eb" }], true),
    priorities: bars(charts.priorities, charts.priorities.map(row => priorityColor(row.key))),
    arrivals: bars(charts.arrivals.map(row => ({ ...row, label: hourLabel(row.hour) })), "#2563eb", false)
  };
}
