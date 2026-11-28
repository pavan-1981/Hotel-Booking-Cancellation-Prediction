/* StayShield AI — Interactive EDA, Pipeline Audit, Model Lab, Live Risk Predictor & Overbooking Engine */
(function () {
  "use strict";

  const DATA = window.HOTEL_PROJECT_DATA;
  if (!DATA) {
    document.body.innerHTML =
      '<div style="padding:2rem;font-family:sans-serif"><h2>Dataset bundle missing</h2><p>Run <code>python scripts/train_and_export.py</code> to generate <code>data/project_data.js</code>.</p></div>';
    return;
  }

  const STATE = {
    edaSlice: "all",
    channelMode: "segment",
    leadMode: "buckets",
    behaviorMode: "requests",
    activeWorkflowStep: 0,
    selectedModelId: "gbdt",
    threshold: 0.5,
    curveMode: "roc",
    obPolicy: "balanced",
    customBookings: [],
  };

  const fmtInt = (n) => Number(n).toLocaleString("en-US");
  const fmtPct = (n, d = 1) => `${Number(n).toFixed(d)}%`;
  const fmtEur = (n) => `€${Math.round(Number(n)).toLocaleString("en-US")}`;

  // ---------- Tooltip Helpers ----------
  const tooltipEl = document.getElementById("chartTooltip");
  function showTip(evt, html) {
    tooltipEl.innerHTML = html;
    tooltipEl.hidden = false;
    const pad = 14;
    const x = Math.min(window.innerWidth - tooltipEl.offsetWidth - pad, evt.clientX + pad);
    const y = Math.max(pad, evt.clientY - tooltipEl.offsetHeight - 10);
    tooltipEl.style.left = `${Math.max(pad, x)}px`;
    tooltipEl.style.top = `${y}px`;
  }
  function hideTip() {
    tooltipEl.hidden = true;
  }

  function svgEl(tag, attrs = {}, text = null) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, v);
    }
    if (text !== null) el.textContent = text;
    return el;
  }

  function attachTip(el, htmlFn) {
    el.style.cursor = "pointer";
    el.addEventListener("mouseenter", (e) => showTip(e, htmlFn()));
    el.addEventListener("mousemove", (e) => showTip(e, htmlFn()));
    el.addEventListener("mouseleave", hideTip);
  }

  // ---------- Mobile Drawer ----------
  const menuToggle = document.getElementById("menuToggle");
  const mobileDrawer = document.getElementById("mobileDrawer");
  menuToggle.addEventListener("click", () => {
    const open = !mobileDrawer.hidden;
    mobileDrawer.hidden = open;
    menuToggle.setAttribute("aria-expanded", String(!open));
  });
  mobileDrawer.querySelectorAll("a").forEach((a) => {
    a.addEventListener("click", () => {
      mobileDrawer.hidden = true;
      menuToggle.setAttribute("aria-expanded", "false");
    });
  });

  // ---------- Hero Snapshot ----------
  function renderHero() {
    const k = DATA.eda.all.kpis;
    const best = DATA.ml.models.find((m) => m.id === "gbdt") || DATA.ml.models[0];
    const items = [
      { label: "Total Bookings", val: fmtInt(k.total), sub: "2015–2017 · 32 Features" },
      { label: "Cancellation Rate", val: fmtPct(k.cancelRate, 2), sub: `${fmtInt(k.canceled)} canceled bookings` },
      { label: "Best ROC-AUC", val: best.rocAuc.toFixed(4), sub: `${best.name} (Test n=${fmtInt(DATA.ml.splitInfo.testRows)})` },
      { label: "Revenue at Risk", val: fmtEur(k.estimatedRevenueAtRisk / 1e6) + "M", sub: `€${fmtInt(k.estimatedRevenueAtRisk)} gross ADR×nights` },
    ];
    document.getElementById("heroKpis").innerHTML = items
      .map(
        (it) => `
      <div class="hero-kpi">
        <div class="label">${it.label}</div>
        <div class="val">${it.val}</div>
        <div class="sub">${it.sub}</div>
      </div>`
      )
      .join("");
  }

  // ---------- Section 1: EDA Dashboard ----------
  function renderEdaKpis(slice) {
    const k = slice.kpis;
    const cards = [
      { label: "Bookings in Slice", val: fmtInt(k.total), sub: `${fmtPct(k.keptRate, 1)} kept · ${fmtPct(k.cancelRate, 1)} canceled` },
      { label: "Canceled Bookings", val: fmtInt(k.canceled), sub: `Rate: ${fmtPct(k.cancelRate, 2)}` },
      { label: "Avg Lead Time", val: `${k.avgLead}d`, sub: `Canceled: ${k.avgLeadCanceled}d vs Kept: ${k.avgLeadKept}d` },
      { label: "Average Daily Rate", val: `€${k.avgAdr.toFixed(2)}`, sub: `Median ADR: €${k.medianAdr.toFixed(2)}` },
      { label: "Est. Revenue at Risk", val: fmtEur(k.estimatedRevenueAtRisk), sub: `Of ${fmtEur(k.estimatedTotalRevenue)} total` },
    ];
    document.getElementById("edaKpiStrip").innerHTML = cards
      .map(
        (c) => `
      <div class="kpi-card">
        <div class="k-label">${c.label}</div>
        <div class="k-val">${c.val}</div>
        <div class="k-sub">${c.sub}</div>
      </div>`
      )
      .join("");
  }

  // Reusable Horizontal Bar Chart (with Volume + Cancel Rate %)
  function renderHorizontalRateBars(containerId, rows, accentColor = "#4f46e5") {
    const box = document.getElementById(containerId);
    box.innerHTML = "";
    if (!rows || rows.length === 0) {
      box.innerHTML = '<p class="card-sub">No records in this slice.</p>';
      return;
    }
    const W = 560;
    const rowH = 38;
    const padL = 132;
    const padR = 78;
    const padT = 16;
    const H = padT + rows.length * rowH + 14;
    const barMaxW = W - padL - padR;

    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}` });
    rows.forEach((d, idx) => {
      const y = padT + idx * rowH;
      const barW = Math.max(2, (d.cancelRate / 100) * barMaxW);

      svg.appendChild(
        svgEl("text", { x: padL - 10, y: y + 18, "text-anchor": "end", fill: "#334155", "font-size": 12, "font-weight": 600 }, d.label)
      );
      svg.appendChild(
        svgEl("rect", { x: padL, y: y + 5, width: barMaxW, height: 18, rx: 6, fill: "#f1f5f9" })
      );
      const fillCol = d.cancelRate >= 60 ? "#e11d48" : d.cancelRate >= 35 ? accentColor : "#059669";
      const bar = svgEl("rect", { x: padL, y: y + 5, width: barW, height: 18, rx: 6, fill: fillCol });
      attachTip(bar, () =>
        `<strong>${d.label}</strong><br>Cancel Rate: <b>${d.cancelRate}%</b><br>Canceled: ${fmtInt(d.canceled)} / ${fmtInt(d.total)}<br>Avg ADR: €${d.avgAdr} · Avg Lead: ${d.avgLead}d`
      );
      svg.appendChild(bar);

      svg.appendChild(
        svgEl(
          "text",
          { x: padL + barMaxW + 8, y: y + 18, fill: "#0f172a", "font-size": 12, "font-weight": 700 },
          `${d.cancelRate.toFixed(1)}%`
        )
      );
      svg.appendChild(
        svgEl(
          "text",
          { x: padL + barMaxW + 52, y: y + 18, fill: "#64748b", "font-size": 11 },
          `(${fmtInt(d.total)})`
        )
      );
    });
    box.appendChild(svg);
  }

  // Monthly Dual Chart: Kept vs Canceled Stacked Bars + Cancel Rate Line
  function renderMonthlyChart(rows) {
    const box = document.getElementById("chartMonthly");
    box.innerHTML = "";
    const W = 980;
    const H = 290;
    const padL = 52;
    const padR = 52;
    const padT = 26;
    const padB = 46;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const maxTot = Math.max(...rows.map((r) => r.total), 1);

    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}` });
    // Grid lines
    [0, 0.25, 0.5, 0.75, 1].forEach((f) => {
      const y = padT + plotH * (1 - f);
      svg.appendChild(svgEl("line", { x1: padL, x2: W - padR, y1: y, y2: y, stroke: "#e2e8f0", "stroke-dasharray": "3 3" }));
      svg.appendChild(svgEl("text", { x: padL - 8, y: y + 4, "text-anchor": "end", fill: "#64748b", "font-size": 11 }, fmtInt(Math.round(maxTot * f))));
      svg.appendChild(svgEl("text", { x: W - padR + 8, y: y + 4, "text-anchor": "start", fill: "#e11d48", "font-size": 11 }, `${Math.round(f * 60)}%`));
    });

    const step = plotW / rows.length;
    const barW = Math.min(44, step * 0.62);
    const linePts = [];

    rows.forEach((d, i) => {
      const cx = padL + step * (i + 0.5);
      const keptH = (d.kept / maxTot) * plotH;
      const cancH = (d.canceled / maxTot) * plotH;
      const yKept = padT + plotH - keptH;
      const yCanc = yKept - cancH;

      const rKept = svgEl("rect", { x: cx - barW / 2, y: yKept, width: barW, height: keptH, fill: "#cbd5e1", rx: 2 });
      const rCanc = svgEl("rect", { x: cx - barW / 2, y: yCanc, width: barW, height: cancH, fill: "#6366f1", rx: 2 });

      const tipFn = () =>
        `<strong>${d.label}</strong><br>Total: ${fmtInt(d.total)} bookings<br>Canceled: ${fmtInt(d.canceled)} (<b>${d.cancelRate}%</b>)<br>Avg ADR: €${d.avgAdr}`;
      attachTip(rKept, tipFn);
      attachTip(rCanc, tipFn);

      svg.appendChild(rKept);
      svg.appendChild(rCanc);

      svg.appendChild(
        svgEl("text", { x: cx, y: H - 18, "text-anchor": "middle", fill: "#475569", "font-size": 11, "font-weight": 600 }, d.label.slice(0, 3))
      );

      const lineY = padT + plotH * (1 - Math.min(d.cancelRate, 60) / 60);
      linePts.push([cx, lineY, d]);
    });

    const pathD = linePts.map((p, idx) => `${idx === 0 ? "M" : "L"} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ");
    svg.appendChild(svgEl("path", { d: pathD, fill: "none", stroke: "#e11d48", "stroke-width": 2.6, "stroke-linejoin": "round" }));

    linePts.forEach(([cx, cy, d]) => {
      const dot = svgEl("circle", { cx, cy, r: 4.5, fill: "#e11d48", stroke: "#fff", "stroke-width": 1.6 });
      attachTip(dot, () => `<strong>${d.label}</strong><br>Cancel Rate: <b>${d.cancelRate}%</b>`);
      svg.appendChild(dot);
    });

    // Legend
    svg.appendChild(svgEl("rect", { x: padL, y: 4, width: 10, height: 10, rx: 2, fill: "#cbd5e1" }));
    svg.appendChild(svgEl("text", { x: padL + 15, y: 13, fill: "#475569", "font-size": 11 }, "Kept"));
    svg.appendChild(svgEl("rect", { x: padL + 58, y: 4, width: 10, height: 10, rx: 2, fill: "#6366f1" }));
    svg.appendChild(svgEl("text", { x: padL + 73, y: 13, fill: "#475569", "font-size": 11 }, "Canceled"));
    svg.appendChild(svgEl("circle", { cx: padL + 148, cy: 9, r: 4, fill: "#e11d48" }));
    svg.appendChild(svgEl("text", { x: padL + 157, y: 13, fill: "#e11d48", "font-size": 11, "font-weight": 600 }, "Cancel Rate % (right axis)"));

    box.appendChild(svg);
  }

  function renderLeadScatter() {
    const box = document.getElementById("chartLead");
    box.innerHTML = "";
    const pts = DATA.audit.scatterSample;
    const W = 560;
    const H = 260;
    const padL = 48;
    const padR = 20;
    const padT = 22;
    const padB = 38;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const maxLead = 550;
    const maxAdr = 400;

    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}` });
    [0, 100, 200, 300, 400].forEach((a) => {
      const y = padT + plotH * (1 - a / maxAdr);
      svg.appendChild(svgEl("line", { x1: padL, x2: W - padR, y1: y, y2: y, stroke: "#e2e8f0", "stroke-dasharray": "3 3" }));
      svg.appendChild(svgEl("text", { x: padL - 8, y: y + 4, "text-anchor": "end", fill: "#64748b", "font-size": 10.5 }, `€${a}`));
    });
    [0, 100, 200, 300, 400, 500].forEach((l) => {
      const x = padL + (l / maxLead) * plotW;
      svg.appendChild(svgEl("text", { x, y: H - 14, "text-anchor": "middle", fill: "#64748b", "font-size": 10.5 }, `${l}d`));
    });

    pts.forEach((p) => {
      const x = padL + Math.min(p.lead, maxLead) / maxLead * plotW;
      const y = padT + plotH * (1 - Math.min(p.adr, maxAdr) / maxAdr);
      const dot = svgEl("circle", {
        cx: x.toFixed(1),
        cy: y.toFixed(1),
        r: 3.2,
        fill: p.c ? "#e11d48" : "#059669",
        "fill-opacity": 0.58,
      });
      attachTip(dot, () =>
        `<strong>${p.c ? "Canceled" : "Kept"}</strong> (${p.h === 0 ? "City" : "Resort"})<br>Lead Time: ${p.lead} days<br>ADR: €${p.adr}`
      );
      svg.appendChild(dot);
    });

    svg.appendChild(svgEl("circle", { cx: padL + 8, cy: 10, r: 4, fill: "#059669" }));
    svg.appendChild(svgEl("text", { x: padL + 16, y: 14, fill: "#334155", "font-size": 11 }, "Kept (0)"));
    svg.appendChild(svgEl("circle", { cx: padL + 82, cy: 10, r: 4, fill: "#e11d48" }));
    svg.appendChild(svgEl("text", { x: padL + 90, y: 14, fill: "#334155", "font-size": 11 }, "Canceled (1)"));
    box.appendChild(svg);
  }

  function renderEdaCharts() {
    const slice = DATA.eda[STATE.edaSlice];
    renderEdaKpis(slice);
    renderHorizontalRateBars("chartHotel", slice.byHotel, "#4f46e5");
    renderHorizontalRateBars("chartDeposit", slice.byDepositType, "#e11d48");

    const chanData = STATE.channelMode === "segment" ? slice.byMarketSegment : slice.byDistributionChannel;
    renderHorizontalRateBars("chartChannel", chanData, "#4f46e5");
    renderMonthlyChart(slice.byMonth);

    if (STATE.leadMode === "buckets") {
      renderHorizontalRateBars("chartLead", slice.byLeadBucket, "#d97706");
    } else {
      renderLeadScatter();
    }

    const behMap = {
      requests: slice.bySpecialRequests.map((d) => ({ ...d, label: `${d.label} req` })),
      prev: slice.byPrevCancellations.map((d) => ({ ...d, label: `${d.label} prev` })),
      repeat: slice.byRepeatedGuest,
    };
    renderHorizontalRateBars("chartBehavior", behMap[STATE.behaviorMode], "#059669");
  }

  // Bind EDA Filter Buttons
  document.getElementById("edaSliceFilters").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-slice]");
    if (!btn) return;
    STATE.edaSlice = btn.dataset.slice;
    document.querySelectorAll("#edaSliceFilters .filter-pill").forEach((b) => b.classList.toggle("active", b === btn));
    renderEdaCharts();
  });

  function bindSegmented(id, key, onChange) {
    document.getElementById(id).addEventListener("click", (e) => {
      const btn = e.target.closest("[data-mode]");
      if (!btn) return;
      STATE[key] = btn.dataset.mode;
      document.querySelectorAll(`#${id} .seg-btn`).forEach((b) => b.classList.toggle("active", b === btn));
      onChange();
    });
  }
  bindSegmented("channelModeToggle", "channelMode", renderEdaCharts);
  bindSegmented("leadModeToggle", "leadMode", renderEdaCharts);
  bindSegmented("behaviorModeToggle", "behaviorMode", renderEdaCharts);

  // ---------- Section 2: Pipeline, Audit & Correlations ----------
  const WORKFLOW_STEPS = [
    { title: "Load Data", tag: "119,390 × 32", status: "done", desc: "Loaded hotel_bookings.csv from City & Resort Hotels (2015–2017). 20 numeric and 12 categorical columns inspected via head(), info(), and describe()." },
    { title: "Fill Gaps", tag: "129,425 nulls", status: "done", desc: "Handled missing children (4), country (488), agent (16,340), and company (112,593). Production fix: replaced 94%-missing company with a binary has_company indicator instead of median 179." },
    { title: "Cap Outliers", tag: "Continuous only", status: "done", desc: "Notebook identified lead_time max 737 -> 373d via 1.5×IQR. Production fix: restricted capping strictly to continuous lead_time & adr on train bounds, preserving 9 discrete count columns." },
    { title: "Explore", tag: "7 chart views", status: "done", desc: "Analyzed class balance (62.96% kept / 37.04% canceled), hotel split, lead time, ADR, deposit types, seasonality, and correlation matrix." },
    { title: "Split 80/20", tag: "Stratified", status: "done", desc: "Split into 95,512 training rows and 23,878 test rows using stratify=is_canceled and random_state=42, preserving the exact 37.04% cancellation rate." },
    { title: "Scale & Encode", tag: "Train-only fit", status: "done", desc: "Dropped target-leaking reservation_status & reservation_status_date. Applied one-hot encoding to 7 categorical groups and StandardScaler fitted strictly on training data." },
    { title: "Train Models", tag: "4 Classifiers", status: "upgraded", desc: "Trained Logistic Regression baseline, Decision Tree, 12-tree Random Forest, and 28-tree Gradient Boosted Trees (GBDT) on the 95,512 training rows." },
    { title: "Evaluate & Tune", tag: "ROC / PR / Cost", status: "upgraded", desc: "Benchmarked all 4 models on the 23,878 held-out test rows across thresholds 0.10–0.90, integrated with the Dynamic Overbooking Recommendation Engine." },
  ];

  function renderWorkflow() {
    const stepsEl = document.getElementById("workflowSteps");
    stepsEl.innerHTML = WORKFLOW_STEPS.map(
      (s, i) => `
      <button type="button" class="wf-step ${s.status === "upgraded" ? "upgraded" : ""} ${i === STATE.activeWorkflowStep ? "active" : ""}" data-step="${i}">
        <div class="wf-num">Step ${i + 1}</div>
        <div class="wf-title">${s.title}</div>
        <div class="wf-tag">${s.tag}</div>
      </button>`
    ).join("");
    const active = WORKFLOW_STEPS[STATE.activeWorkflowStep];
    document.getElementById("workflowDetail").innerHTML = `<strong>Step ${STATE.activeWorkflowStep + 1}: ${active.title}</strong> &mdash; ${active.desc}`;
  }
  document.getElementById("workflowSteps").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-step]");
    if (!btn) return;
    STATE.activeWorkflowStep = Number(btn.dataset.step);
    renderWorkflow();
  });

  function renderAudit() {
    const a = DATA.audit;
    const missingEntries = Object.entries(a.missingValues).sort((x, y) => y[1].count - x[1].count);
    const listHtml = missingEntries
      .map(
        ([col, info]) => `
      <div class="audit-row">
        <div class="audit-row-top">
          <span><code>${col}</code></span>
          <span>${fmtInt(info.count)} (${info.pct}%)</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${Math.max(2, info.pct)}%; background:${info.pct > 50 ? "#e11d48" : "#4f46e5"}"></div>
        </div>
      </div>`
      )
      .join("");

    document.getElementById("auditSummaryBox").innerHTML = `
      <div class="audit-list">${listHtml}</div>
      <div class="audit-compare">
        <div class="mini-stat">
          <span>Raw Dataset</span>
          <strong>${fmtInt(a.totalRows)} rows</strong>
          <small>${DATA.eda.all.kpis.cancelRate}% canceled · ${fmtInt(a.duplicateRows)} duplicates</small>
        </div>
        <div class="mini-stat">
          <span>Deduplicated View</span>
          <strong>${fmtInt(a.uniqueRows)} unique</strong>
          <small>${a.deduplicatedKpis.cancelRate}% canceled · Avg Lead ${a.deduplicatedKpis.avgLead}d</small>
        </div>
      </div>`;

    // Diverging correlation chart
    const corrs = a.correlations.slice(0, 10);
    const box = document.getElementById("chartCorrelations");
    box.innerHTML = "";
    const W = 540;
    const rowH = 29;
    const padL = 175;
    const padR = 56;
    const H = 20 + corrs.length * rowH;
    const halfW = (W - padL - padR) / 2;
    const zeroX = padL + halfW;
    const maxAbs = Math.max(...corrs.map((c) => Math.abs(c.corr)), 0.35);

    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}` });
    svg.appendChild(svgEl("line", { x1: zeroX, x2: zeroX, y1: 8, y2: H - 8, stroke: "#94a3b8", "stroke-width": 1.2 }));
    corrs.forEach((c, idx) => {
      const y = 12 + idx * rowH;
      const w = (Math.abs(c.corr) / maxAbs) * (halfW - 10);
      const x = c.corr >= 0 ? zeroX : zeroX - w;
      const col = c.corr >= 0 ? "#e11d48" : "#059669";
      svg.appendChild(svgEl("text", { x: padL - 10, y: y + 15, "text-anchor": "end", fill: "#334155", "font-size": 11.5, "font-weight": 600 }, c.feature));
      const bar = svgEl("rect", { x, y: y + 3, width: Math.max(2, w), height: 15, rx: 4, fill: col });
      attachTip(bar, () => `<code>${c.feature}</code><br>Pearson r with is_canceled: <b>${c.corr >= 0 ? "+" : ""}${c.corr}</b>`);
      svg.appendChild(bar);
      svg.appendChild(
        svgEl(
          "text",
          { x: c.corr >= 0 ? zeroX + w + 6 : zeroX - w - 6, y: y + 15, "text-anchor": c.corr >= 0 ? "start" : "end", fill: col, "font-size": 11, "font-weight": 700 },
          `${c.corr >= 0 ? "+" : ""}${c.corr.toFixed(3)}`
        )
      );
    });
    box.appendChild(svg);

    const remCards = [
      { title: "1. Target Leakage Eliminated", body: "Dropped reservation_status (Canceled / Check-Out / No-Show) and reservation_status_date prior to splitting so zero post-outcome signals enter training." },
      { title: "2. Preserved Sparse Counts", body: "Prevented IQR capping from flattening 9 discrete columns (adults, previous_cancellations, booking_changes, parking) to 0; capped only continuous lead_time & adr." },
      { title: "3. Replaced 94% Missing Company", body: "Converted company (112,593 nulls) and agent (16,340 nulls) into clean has_company and has_agent indicators instead of distorting medians." },
      { title: "4. Strict Train-Only Fitting", body: "Children median, IQR caps, and StandardScaler parameters are fitted strictly on the 95,512 training rows before transforming the 23,878 test rows." },
    ];
    document.getElementById("remediationCards").innerHTML = remCards
      .map((r) => `<article class="rem-card"><h4>${r.title}</h4><p>${r.body}</p></article>`)
      .join("");
  }

  // ---------- Section 3: Model Performance & Threshold Lab ----------
  const MODEL_COLORS = {
    logreg: "#64748b",
    dtree: "#d97706",
    rforest: "#059669",
    gbdt: "#4f46e5",
  };

  function renderModelTable() {
    const tbody = document.querySelector("#modelComparisonTable tbody");
    const bestAuc = Math.max(...DATA.ml.models.map((m) => m.rocAuc));
    tbody.innerHTML = DATA.ml.models
      .map(
        (m) => `
      <tr data-model="${m.id}" class="${m.id === STATE.selectedModelId ? "selected-row" : ""}">
        <td><strong>${m.name}</strong></td>
        <td><span class="badge ${m.id === "gbdt" ? "badge-indigo" : "badge-slate"}">${m.role}</span></td>
        <td>${(m.accuracy * 100).toFixed(2)}%</td>
        <td>${(m.precision * 100).toFixed(2)}%</td>
        <td>${(m.recall * 100).toFixed(2)}%</td>
        <td><strong>${m.f1.toFixed(4)}</strong></td>
        <td><strong>${m.rocAuc.toFixed(4)}</strong> ${m.rocAuc === bestAuc ? '<span class="badge badge-emerald">Best</span>' : ""}</td>
        <td>${m.prAuc.toFixed(4)}</td>
      </tr>`
      )
      .join("");

    const sel = document.getElementById("thresholdModelSelect");
    if (sel.options.length === 0) {
      sel.innerHTML = DATA.ml.models.map((m) => `<option value="${m.id}">${m.name}</option>`).join("");
    }
    sel.value = STATE.selectedModelId;
  }

  function renderConfusionMatrix() {
    const model = DATA.ml.models.find((m) => m.id === STATE.selectedModelId) || DATA.ml.models[0];
    const key = STATE.threshold.toFixed(2);
    const cm = model.thresholds[key] || model.thresholds["0.50"];
    document.getElementById("thresholdValueLabel").textContent = key;

    document.getElementById("confusionMatrixBox").innerHTML = `
      <div class="cm-cell cm-good">
        <div class="cm-tag">True Negative (TN)</div>
        <div class="cm-num">${fmtInt(cm.tn)}</div>
        <div class="cm-desc">Kept correctly predicted</div>
      </div>
      <div class="cm-cell cm-warn">
        <div class="cm-tag">False Positive (FP)</div>
        <div class="cm-num">${fmtInt(cm.fp)}</div>
        <div class="cm-desc">Kept flagged as risky</div>
      </div>
      <div class="cm-cell cm-bad">
        <div class="cm-tag">False Negative (FN)</div>
        <div class="cm-num">${fmtInt(cm.fn)}</div>
        <div class="cm-desc">Missed cancellation</div>
      </div>
      <div class="cm-cell cm-good">
        <div class="cm-tag">True Positive (TP)</div>
        <div class="cm-num">${fmtInt(cm.tp)}</div>
        <div class="cm-desc">Cancellation caught early</div>
      </div>`;

    document.getElementById("thresholdMetricsStrip").innerHTML = `
      <div class="cm-stat"><span>Accuracy</span><strong>${(cm.accuracy * 100).toFixed(1)}%</strong></div>
      <div class="cm-stat"><span>Precision</span><strong>${(cm.precision * 100).toFixed(1)}%</strong></div>
      <div class="cm-stat"><span>Recall</span><strong>${(cm.recall * 100).toFixed(1)}%</strong></div>
      <div class="cm-stat"><span>F1-Score</span><strong>${cm.f1.toFixed(3)}</strong></div>`;
  }

  function renderCurvesChart() {
    const box = document.getElementById("chartCurves");
    box.innerHTML = "";
    const isRoc = STATE.curveMode === "roc";
    const W = 540;
    const H = 310;
    const padL = 48;
    const padR = 20;
    const padT = 20;
    const padB = 42;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}` });
    [0, 0.25, 0.5, 0.75, 1].forEach((v) => {
      const y = padT + plotH * (1 - v);
      const x = padL + plotW * v;
      svg.appendChild(svgEl("line", { x1: padL, x2: W - padR, y1: y, y2: y, stroke: "#e2e8f0", "stroke-dasharray": "3 3" }));
      svg.appendChild(svgEl("line", { x1: x, x2: x, y1: padT, y2: padT + plotH, stroke: "#e2e8f0", "stroke-dasharray": "3 3" }));
      svg.appendChild(svgEl("text", { x: padL - 8, y: y + 4, "text-anchor": "end", fill: "#64748b", "font-size": 10.5 }, v.toFixed(2)));
      svg.appendChild(svgEl("text", { x, y: H - 20, "text-anchor": "middle", fill: "#64748b", "font-size": 10.5 }, v.toFixed(2)));
    });

    if (isRoc) {
      svg.appendChild(svgEl("line", { x1: padL, y1: padT + plotH, x2: W - padR, y2: padT, stroke: "#cbd5e1", "stroke-dasharray": "5 5" }));
    }

    DATA.ml.models.forEach((m) => {
      const pts = isRoc ? m.rocCurve : m.prCurve;
      const d = pts
        .map(([px, py], i) => {
          const sx = padL + px * plotW;
          const sy = padT + plotH * (1 - py);
          return `${i === 0 ? "M" : "L"} ${sx.toFixed(1)} ${sy.toFixed(1)}`;
        })
        .join(" ");
      const path = svgEl("path", {
        d,
        fill: "none",
        stroke: MODEL_COLORS[m.id] || "#4f46e5",
        "stroke-width": m.id === STATE.selectedModelId ? 3.2 : 2,
        "stroke-opacity": m.id === STATE.selectedModelId ? 1 : 0.75,
      });
      attachTip(path, () => `<strong>${m.name}</strong><br>${isRoc ? `ROC-AUC: ${m.rocAuc.toFixed(4)}` : `PR-AUC: ${m.prAuc.toFixed(4)}`}`);
      svg.appendChild(path);
    });

    svg.appendChild(svgEl("text", { x: padL + plotW / 2, y: H - 3, "text-anchor": "middle", fill: "#475569", "font-size": 11, "font-weight": 600 }, isRoc ? "False Positive Rate" : "Recall"));
    // Legend inside bottom/top
    DATA.ml.models.forEach((m, idx) => {
      const lx = padL + 10 + (idx % 2) * 230;
      const ly = isRoc ? padT + plotH - 36 + Math.floor(idx / 2) * 18 : padT + 14 + idx * 17;
      svg.appendChild(svgEl("rect", { x: lx, y: ly - 8, width: 12, height: 4, rx: 2, fill: MODEL_COLORS[m.id] }));
      svg.appendChild(
        svgEl(
          "text",
          { x: lx + 17, y: ly - 4, fill: "#334155", "font-size": 11, "font-weight": 600 },
          `${m.name} (${(isRoc ? m.rocAuc : m.prAuc).toFixed(3)})`
        )
      );
    });
    box.appendChild(svg);
  }

  function renderFeatureImportance() {
    const items = DATA.ml.featureImportance.slice(0, 12);
    const box = document.getElementById("chartFeatureImportance");
    box.innerHTML = "";
    const W = 980;
    const rowH = 30;
    const padL = 230;
    const padR = 130;
    const H = 20 + items.length * rowH;
    const barMaxW = W - padL - padR;
    const maxImp = Math.max(...items.map((d) => d.importance), 1);

    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}` });
    items.forEach((d, i) => {
      const y = 10 + i * rowH;
      const bw = Math.max(3, (d.importance / maxImp) * barMaxW);
      const isRiskUp = d.logOddsWeight >= 0;
      svg.appendChild(svgEl("text", { x: padL - 10, y: y + 16, "text-anchor": "end", fill: "#1e293b", "font-size": 12, "font-weight": 600 }, d.feature));
      svg.appendChild(svgEl("rect", { x: padL, y: y + 4, width: barMaxW, height: 16, rx: 5, fill: "#f1f5f9" }));
      const bar = svgEl("rect", { x: padL, y: y + 4, width: bw, height: 16, rx: 5, fill: isRiskUp ? "#4f46e5" : "#059669" });
      attachTip(bar, () =>
        `<strong>${d.feature}</strong><br>GBDT Gain Share: <b>${d.importance}%</b><br>Log-Odds Weight: <b>${d.logOddsWeight >= 0 ? "+" : ""}${d.logOddsWeight}</b> (${isRiskUp ? "Increases" : "Decreases"} risk)`
      );
      svg.appendChild(bar);
      svg.appendChild(
        svgEl("text", { x: padL + barMaxW + 8, y: y + 16, fill: "#0f172a", "font-size": 11.5, "font-weight": 700 }, `${d.importance.toFixed(1)}%`)
      );
      svg.appendChild(
        svgEl("text", { x: padL + barMaxW + 58, y: y + 16, fill: isRiskUp ? "#e11d48" : "#059669", "font-size": 11, "font-weight": 600 }, isRiskUp ? "▲ Risk" : "▼ Safe")
      );
    });
    box.appendChild(svg);
  }

  document.querySelector("#modelComparisonTable tbody").addEventListener("click", (e) => {
    const tr = e.target.closest("[data-model]");
    if (!tr) return;
    STATE.selectedModelId = tr.dataset.model;
    renderModelTable();
    renderConfusionMatrix();
    renderCurvesChart();
  });

  document.getElementById("thresholdModelSelect").addEventListener("change", (e) => {
    STATE.selectedModelId = e.target.value;
    renderModelTable();
    renderConfusionMatrix();
    renderCurvesChart();
  });

  document.getElementById("thresholdSlider").addEventListener("input", (e) => {
    STATE.threshold = Number(e.target.value);
    renderConfusionMatrix();
  });

  bindSegmented("curveModeToggle", "curveMode", renderCurvesChart);

  // ---------- Section 4: Live Cancellation Risk Predictor ----------
  const MONTH_NUM = {
    January: 1, February: 2, March: 3, April: 4, May: 5, June: 6,
    July: 7, August: 8, September: 9, October: 10, November: 11, December: 12,
  };

  function sigmoid(z) {
    if (z >= 30) return 1 - 1e-13;
    if (z <= -30) return 1e-13;
    return 1 / (1 + Math.exp(-z));
  }

  function evalTree(node, numVals, activeCats, numDim) {
    let cur = node;
    while (!cur.leaf) {
      const f = cur.f;
      const val = f < numDim ? numVals[f] : activeCats.has(f) ? 1.0 : 0.0;
      cur = val <= cur.t ? cur.l : cur.r;
    }
    return cur.val;
  }

  function scoreBookingFromForm() {
    const form = document.getElementById("predictorForm");
    const fd = new FormData(form);
    const prep = DATA.ml.inferenceModel.preprocessing;
    const gbdt = DATA.ml.inferenceModel.gbdt;
    const logreg = DATA.ml.inferenceModel.logreg;
    const featNames = prep.featureNames;
    const idxMap = Object.fromEntries(featNames.map((n, i) => [n, i]));

    const month = fd.get("arrival_date_month");
    const wknd = Number(fd.get("stays_in_weekend_nights") || 0);
    const wk = Number(fd.get("stays_in_week_nights") || 0);
    const adults = Number(fd.get("adults") || 2);
    const children = Number(fd.get("children") || 0);
    const leadRaw = Number(fd.get("lead_time") || 0);
    const adrRaw = Math.max(0, Number(fd.get("adr") || 0));

    const numMap = {
      lead_time: Math.min(leadRaw, prep.leadCap),
      arrival_month_num: MONTH_NUM[month] || 7,
      is_peak_season: month === "July" || month === "August" ? 1 : 0,
      stays_in_weekend_nights: wknd,
      stays_in_week_nights: wk,
      total_stay_nights: wknd + wk,
      has_weekend_stay: wknd > 0 ? 1 : 0,
      adults,
      children,
      babies: 0,
      total_guests: adults + children,
      is_repeated_guest: form.elements.is_repeated_guest.checked ? 1 : 0,
      previous_cancellations: Number(fd.get("previous_cancellations") || 0),
      previous_bookings_not_canceled: 0,
      booking_changes: Number(fd.get("booking_changes") || 0),
      days_in_waiting_list: 0,
      adr: Math.min(adrRaw, prep.adrCap),
      required_car_parking_spaces: Number(fd.get("required_car_parking_spaces") || 0),
      total_of_special_requests: Number(fd.get("total_of_special_requests") || 0),
      has_agent: form.elements.has_agent.checked ? 1 : 0,
      has_company: 0,
      is_domestic_prt: form.elements.is_domestic_prt.checked ? 1 : 0,
    };

    const numVals = featNames.slice(0, prep.numDim).map((f) => numMap[f]);
    const catKeys = [
      `hotel=${fd.get("hotel")}`,
      `meal=${fd.get("meal")}`,
      `segment=${fd.get("market_segment")}`,
      `channel=${fd.get("distribution_channel")}`,
      `deposit=${fd.get("deposit_type")}`,
      `customer=${fd.get("customer_type")}`,
      `room=${fd.get("reserved_room_type")}`,
    ];
    const activeCats = new Set(catKeys.map((k) => idxMap[k]).filter((v) => v !== undefined));

    // GBDT Score
    let gScore = gbdt.baseScore;
    for (const tree of gbdt.trees) {
      gScore += gbdt.learningRate * evalTree(tree, numVals, activeCats, prep.numDim);
    }
    const probGbdt = sigmoid(gScore);

    // Logistic Regression Score & Local Feature Contributions
    let lScore = logreg.bias;
    const drivers = [];
    for (let j = 0; j < prep.numDim; j++) {
      const z = (numVals[j] - prep.means[j]) / prep.stds[j];
      const contrib = logreg.weights[j] * z;
      lScore += contrib;
      drivers.push({ name: featNames[j], val: numVals[j], contrib });
    }
    for (const cIdx of activeCats) {
      const contrib = logreg.weights[cIdx];
      lScore += contrib;
      drivers.push({ name: featNames[cIdx], val: 1, contrib });
    }
    const probLogreg = sigmoid(lScore);
    drivers.sort((a, b) => Math.abs(b.contrib) - Math.abs(a.contrib));

    return {
      probGbdt,
      probLogreg,
      drivers: drivers.slice(0, 6),
      booking: {
        hotel: fd.get("hotel"),
        segment: fd.get("market_segment"),
        deposit: fd.get("deposit_type"),
        leadTime: leadRaw,
        adr: adrRaw,
        prob: probGbdt,
      },
    };
  }

  function renderPrediction() {
    const res = scoreBookingFromForm();
    const pct = res.probGbdt * 100;

    let tier = "Low Risk";
    let badgeClass = "badge-emerald";
    let color = "#059669";
    let advice = "Low cancellation probability. Confirm standard check-in messaging and keep room locked without extra overbooking.";
    if (pct >= 70) {
      tier = "Critical Risk";
      badgeClass = "badge-rose";
      color = "#e11d48";
      advice = "Critical churn likelihood. Trigger automated 7-day pre-arrival re-confirmation, request card verification, and include in the Dynamic Overbooking buffer.";
    } else if (pct >= 45) {
      tier = "High Risk";
      badgeClass = "badge-rose";
      color = "#e11d48";
      advice = "Above-average cancellation risk. Offer flexible date-change incentives or partial deposit upgrade; weight heavily in overbooking forecast.";
    } else if (pct >= 25) {
      tier = "Moderate Risk";
      badgeClass = "badge-amber";
      color = "#d97706";
      advice = "Moderate risk profile. Send standard reminder email 72h prior to arrival and monitor special request engagement.";
    }

    const tierBadge = document.getElementById("riskTierBadge");
    tierBadge.textContent = tier;
    tierBadge.className = `badge ${badgeClass}`;

    // Semicircle SVG Gauge
    const r = 74;
    const cx = 110;
    const cy = 96;
    const circ = Math.PI * r;
    const dash = (pct / 100) * circ;
    document.getElementById("riskGaugeBox").innerHTML = `
      <svg width="220" height="122" viewBox="0 0 220 122">
        <path d="M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}" fill="none" stroke="#e2e8f0" stroke-width="14" stroke-linecap="round" />
        <path d="M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}" fill="none" stroke="${color}" stroke-width="14" stroke-linecap="round"
              stroke-dasharray="${dash.toFixed(1)} ${circ.toFixed(1)}" />
        <text x="${cx}" y="${cy - 18}" text-anchor="middle" font-size="30" font-weight="800" fill="#0f172a">${pct.toFixed(1)}%</text>
        <text x="${cx}" y="${cy + 4}" text-anchor="middle" font-size="11.5" font-weight="600" fill="#64748b">Predicted Cancel Probability</text>
      </svg>`;

    document.getElementById("liveModelMini").innerHTML = `
      <div class="mini-stat"><span>GBDT Primary Model</span><strong>${pct.toFixed(1)}%</strong></div>
      <div class="mini-stat"><span>Logistic Baseline</span><strong>${(res.probLogreg * 100).toFixed(1)}%</strong></div>`;

    document.getElementById("localDriversList").innerHTML = res.drivers
      .map(
        (d) => `
      <div class="driver-item">
        <span><code>${d.name}</code></span>
        <span class="${d.contrib >= 0 ? "driver-val-up" : "driver-val-down"}">
          ${d.contrib >= 0 ? "+" : ""}${d.contrib.toFixed(2)} log-odds
        </span>
      </div>`
      )
      .join("");

    document.getElementById("actionPlaybookBox").innerHTML = `<strong>Recommended Revenue Action:</strong> ${advice}`;
    return res.booking;
  }

  const PRESETS = {
    "high-group": {
      hotel: "City Hotel", lead_time: 260, arrival_date_month: "June", adr: 95,
      stays_in_weekend_nights: 0, stays_in_week_nights: 3, deposit_type: "Non Refund",
      market_segment: "Groups", distribution_channel: "TA/TO", customer_type: "Transient",
      reserved_room_type: "A", meal: "BB", adults: 2, children: 0,
      total_of_special_requests: 0, previous_cancellations: 1, booking_changes: 0,
      required_car_parking_spaces: 0, is_repeated_guest: false, has_agent: true, is_domestic_prt: true,
    },
    "safe-direct": {
      hotel: "Resort Hotel", lead_time: 18, arrival_date_month: "September", adr: 135,
      stays_in_weekend_nights: 2, stays_in_week_nights: 3, deposit_type: "No Deposit",
      market_segment: "Direct", distribution_channel: "Direct", customer_type: "Transient",
      reserved_room_type: "D", meal: "HB", adults: 2, children: 1,
      total_of_special_requests: 2, previous_cancellations: 0, booking_changes: 1,
      required_car_parking_spaces: 1, is_repeated_guest: false, has_agent: false, is_domestic_prt: false,
    },
    "ota-summer": {
      hotel: "City Hotel", lead_time: 185, arrival_date_month: "August", adr: 148,
      stays_in_weekend_nights: 2, stays_in_week_nights: 2, deposit_type: "No Deposit",
      market_segment: "Online TA", distribution_channel: "TA/TO", customer_type: "Transient",
      reserved_room_type: "A", meal: "BB", adults: 2, children: 0,
      total_of_special_requests: 0, previous_cancellations: 0, booking_changes: 0,
      required_car_parking_spaces: 0, is_repeated_guest: false, has_agent: true, is_domestic_prt: false,
    },
    "corp-repeat": {
      hotel: "City Hotel", lead_time: 7, arrival_date_month: "November", adr: 88,
      stays_in_weekend_nights: 0, stays_in_week_nights: 2, deposit_type: "No Deposit",
      market_segment: "Corporate", distribution_channel: "Corporate", customer_type: "Transient",
      reserved_room_type: "A", meal: "BB", adults: 1, children: 0,
      total_of_special_requests: 1, previous_cancellations: 0, booking_changes: 0,
      required_car_parking_spaces: 1, is_repeated_guest: true, has_agent: false, is_domestic_prt: false,
    },
  };

  document.getElementById("predictorPresets").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-preset]");
    if (!btn) return;
    const cfg = PRESETS[btn.dataset.preset];
    const form = document.getElementById("predictorForm");
    for (const [k, v] of Object.entries(cfg)) {
      const el = form.elements[k];
      if (!el) continue;
      if (el.type === "checkbox") el.checked = Boolean(v);
      else el.value = v;
    }
    renderPrediction();
  });

  document.getElementById("predictorForm").addEventListener("input", renderPrediction);
  document.getElementById("predictorForm").addEventListener("change", renderPrediction);

  document.getElementById("addToOverbookingBtn").addEventListener("click", () => {
    const booking = renderPrediction();
    STATE.customBookings.push(booking);
    document.getElementById("customPortfolioStatus").innerHTML =
      `<strong>${STATE.customBookings.length}</strong> custom scored booking(s) appended to simulation portfolio (latest risk: <b>${(booking.prob * 100).toFixed(1)}%</b>).`;
    renderOverbooking();
    document.getElementById("overbooking").scrollIntoView({ behavior: "smooth" });
  });

  // ---------- Section 5: Dynamic Overbooking Recommendation Engine ----------
  // Standard Normal CDF approximation for Poisson-Binomial show-up distribution
  function normCdf(z) {
    const t = 1 / (1 + 0.2316419 * Math.abs(z));
    const d = 0.3989423 * Math.exp((-z * z) / 2);
    const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
    return z > 0 ? 1 - p : p;
  }

  function getPortfolioProbs(mix) {
    let base = DATA.ml.testPortfolioSample.slice();
    if (mix === "City Hotel" || mix === "Resort Hotel") {
      base = base.filter((b) => b.hotel === mix);
    } else if (mix === "high") {
      base = base.filter((b) => b.prob >= 0.4);
    } else if (mix === "low") {
      base = base.filter((b) => b.prob < 0.3);
    }
    const combined = base.concat(STATE.customBookings);
    return combined.length ? combined : DATA.ml.testPortfolioSample;
  }

  function renderOverbooking() {
    const cap = Number(document.getElementById("obCapacity").value);
    const confirmed = Number(document.getElementById("obConfirmed").value);
    const targetOccPct = Number(document.getElementById("obTargetOcc").value);
    const adr = Math.max(1, Number(document.getElementById("obAdr").value || 105));
    const walkCost = Math.max(1, Number(document.getElementById("obWalkCost").value || 190));
    const mix = document.getElementById("obSegmentMix").value;

    document.getElementById("obCapacityVal").textContent = `${cap} rooms`;
    document.getElementById("obConfirmedVal").textContent = `${confirmed} bookings`;
    document.getElementById("obTargetOccVal").textContent = `${targetOccPct}%`;

    const portfolio = getPortfolioProbs(mix);
    document.getElementById("portfolioCountBadge").textContent = `${portfolio.length} Portfolio Bookings`;

    const avgCancelProb = portfolio.reduce((s, b) => s + b.prob, 0) / portfolio.length;
    const avgShowProb = 1 - avgCancelProb;
    const varPerBooking = avgShowProb * avgCancelProb;

    const maxWalkRisk = STATE.obPolicy === "conservative" ? 0.02 : STATE.obPolicy === "balanced" ? 0.05 : 0.1;

    // Evaluate buffer k = 0 .. maxBuf
    const maxBuf = Math.max(25, Math.round(cap * 0.65));
    const curve = [];

    function evalBuffer(k) {
      const totalBooked = confirmed + k;
      const muShow = totalBooked * avgShowProb;
      const sigma = Math.sqrt(Math.max(1e-6, totalBooked * varPerBooking));
      // P(ShowUps > cap)
      const z = (cap + 0.5 - muShow) / sigma;
      const walkProb = 1 - normCdf(z);
      // Expected walks E[max(0, Show - cap)] for Normal(mu, sigma)
      const phi = Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI);
      const expWalks = Math.max(0, sigma * phi + (muShow - cap) * walkProb);
      const expOccupied = Math.min(cap, muShow - expWalks + 0.0); // bounded by cap
      const netRev = expOccupied * adr - expWalks * walkCost;
      return { k, totalBooked, muShow, walkProb, expWalks, expOccupied, netRev };
    }

    const baseline = evalBuffer(0);
    for (let k = 0; k <= maxBuf; k++) {
      curve.push(evalBuffer(k));
    }

    // Recommended k: highest netRev that respects both policy walkProb <= maxWalkRisk and targetOcc cap
    const targetRooms = (cap * targetOccPct) / 100;
    const feasible = curve.filter((pt) => pt.walkProb <= maxWalkRisk && pt.muShow <= targetRooms + cap * 0.08);
    const pool = feasible.length ? feasible : curve.filter((pt) => pt.walkProb <= maxWalkRisk);
    const best = (pool.length ? pool : [baseline]).reduce((a, b) => (b.netRev > a.netRev ? b : a), baseline);

    const revGain = best.netRev - baseline.netRev;
    const projOcc = Math.min(100, (best.expOccupied / cap) * 100);

    document.getElementById("obKpiGrid").innerHTML = `
      <div class="ob-kpi highlight">
        <span>Recommended Buffer</span>
        <strong>+${best.k} rooms</strong>
        <small>Total accept: ${best.totalBooked} bookings</small>
      </div>
      <div class="ob-kpi">
        <span>Expected Cancellations</span>
        <strong>${(confirmed * avgCancelProb).toFixed(1)}</strong>
        <small>Portfolio cancel risk: ${(avgCancelProb * 100).toFixed(1)}%</small>
      </div>
      <div class="ob-kpi">
        <span>Projected Occupancy</span>
        <strong>${projOcc.toFixed(1)}%</strong>
        <small>Walk risk: ${(best.walkProb * 100).toFixed(1)}% (limit ${(maxWalkRisk * 100).toFixed(0)}%)</small>
      </div>
      <div class="ob-kpi">
        <span>Net Revenue Protected</span>
        <strong>+${fmtEur(revGain)}</strong>
        <small>vs. 0-overbooking (${fmtEur(baseline.netRev)})</small>
      </div>`;

    document.getElementById("obRecommendationBanner").innerHTML =
      `<strong>Policy Recommendation (${STATE.obPolicy.toUpperCase()}):</strong> With <b>${confirmed}</b> confirmed bookings at an average predicted cancellation probability of <b>${(avgCancelProb * 100).toFixed(1)}%</b>, accept <b>+${best.k}</b> additional reservations (total <b>${best.totalBooked}</b>). Expected occupied rooms rise from <b>${baseline.expOccupied.toFixed(1)}</b> to <b>${best.expOccupied.toFixed(1)} / ${cap}</b> while keeping guest walk risk at <b>${(best.walkProb * 100).toFixed(1)}%</b>.`;

    // Render SVG Optimization Curve
    const box = document.getElementById("chartOverbooking");
    box.innerHTML = "";
    const W = 680;
    const H = 250;
    const padL = 62;
    const padR = 52;
    const padT = 22;
    const padB = 40;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const revs = curve.map((c) => c.netRev);
    const minR = Math.min(...revs);
    const maxR = Math.max(...revs, minR + 100);

    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}` });
    [0, 0.5, 1].forEach((f) => {
      const y = padT + plotH * (1 - f);
      const rVal = minR + (maxR - minR) * f;
      svg.appendChild(svgEl("line", { x1: padL, x2: W - padR, y1: y, y2: y, stroke: "#e2e8f0", "stroke-dasharray": "3 3" }));
      svg.appendChild(svgEl("text", { x: padL - 8, y: y + 4, "text-anchor": "end", fill: "#4f46e5", "font-size": 10.5 }, fmtEur(rVal)));
      svg.appendChild(svgEl("text", { x: W - padR + 8, y: y + 4, "text-anchor": "start", fill: "#e11d48", "font-size": 10.5 }, `${Math.round(f * 30)}%`));
    });

    const revPath = curve
      .map((pt, idx) => {
        const x = padL + (pt.k / maxBuf) * plotW;
        const y = padT + plotH * (1 - (pt.netRev - minR) / (maxR - minR));
        return `${idx === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(" ");
    const walkPath = curve
      .map((pt, idx) => {
        const x = padL + (pt.k / maxBuf) * plotW;
        const y = padT + plotH * (1 - Math.min(pt.walkProb, 0.3) / 0.3);
        return `${idx === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(" ");

    svg.appendChild(svgEl("path", { d: revPath, fill: "none", stroke: "#4f46e5", "stroke-width": 2.8 }));
    svg.appendChild(svgEl("path", { d: walkPath, fill: "none", stroke: "#e11d48", "stroke-width": 2, "stroke-dasharray": "5 4" }));

    // Highlight optimal point
    const optX = padL + (best.k / maxBuf) * plotW;
    const optY = padT + plotH * (1 - (best.netRev - minR) / (maxR - minR));
    svg.appendChild(svgEl("line", { x1: optX, x2: optX, y1: padT, y2: padT + plotH, stroke: "#059669", "stroke-dasharray": "3 3", "stroke-width": 1.6 }));
    const optDot = svgEl("circle", { cx: optX, cy: optY, r: 6, fill: "#059669", stroke: "#fff", "stroke-width": 2 });
    attachTip(optDot, () =>
      `<strong>Optimal +${best.k} rooms</strong><br>Expected Net Revenue: ${fmtEur(best.netRev)}<br>Walk Risk: ${(best.walkProb * 100).toFixed(1)}%`
    );
    svg.appendChild(optDot);

    [0, 0.25, 0.5, 0.75, 1].forEach((f) => {
      const kTick = Math.round(f * maxBuf);
      const x = padL + f * plotW;
      svg.appendChild(svgEl("text", { x, y: H - 15, "text-anchor": "middle", fill: "#64748b", "font-size": 10.5 }, `+${kTick}`));
    });
    svg.appendChild(svgEl("text", { x: padL + plotW / 2, y: H - 2, "text-anchor": "middle", fill: "#475569", "font-size": 10.5, "font-weight": 600 }, "Additional Overbooking Reservations"));

    // Legend
    svg.appendChild(svgEl("rect", { x: padL, y: 4, width: 12, height: 4, rx: 2, fill: "#4f46e5" }));
    svg.appendChild(svgEl("text", { x: padL + 17, y: 10, fill: "#334155", "font-size": 11 }, "Net Revenue (€)"));
    svg.appendChild(svgEl("rect", { x: padL + 130, y: 4, width: 12, height: 4, rx: 2, fill: "#e11d48" }));
    svg.appendChild(svgEl("text", { x: padL + 147, y: 10, fill: "#e11d48", "font-size": 11 }, "Walk Risk %"));
    svg.appendChild(svgEl("circle", { cx: padL + 235, cy: 6, r: 4, fill: "#059669" }));
    svg.appendChild(svgEl("text", { x: padL + 244, y: 10, fill: "#059669", "font-size": 11, "font-weight": 700 }, `Recommended (+${best.k})`));
    box.appendChild(svg);
  }

  ["obCapacity", "obConfirmed", "obTargetOcc", "obAdr", "obWalkCost", "obSegmentMix"].forEach((id) => {
    document.getElementById(id).addEventListener("input", renderOverbooking);
    document.getElementById(id).addEventListener("change", renderOverbooking);
  });

  document.getElementById("overbookingPolicyToggle").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-policy]");
    if (!btn) return;
    STATE.obPolicy = btn.dataset.policy;
    document.querySelectorAll("#overbookingPolicyToggle .seg-btn").forEach((b) => b.classList.toggle("active", b === btn));
    renderOverbooking();
  });

  // ---------- Initial Boot ----------
  renderHero();
  renderEdaCharts();
  renderWorkflow();
  renderAudit();
  renderModelTable();
  renderConfusionMatrix();
  renderCurvesChart();
  renderFeatureImportance();
  renderPrediction();
  renderOverbooking();
})();
