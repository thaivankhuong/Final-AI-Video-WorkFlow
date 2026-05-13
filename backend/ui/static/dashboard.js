async function fetchRuns() {
  const response = await fetch("/api/v1/preproduction-runs");
  if (!response.ok) {
    throw new Error("Failed to load preproduction runs");
  }
  return response.json();
}

async function fetchRunDetail(date, runStem) {
  const response = await fetch(`/api/v1/preproduction-runs/${encodeURIComponent(date)}/${encodeURIComponent(runStem)}`);
  if (!response.ok) {
    throw new Error("Failed to load run detail");
  }
  return response.json();
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function countWithFinalVideo(runs) {
  return runs.filter((run) => run.has_final_video).length;
}

function countPrimaryPlanner(runs) {
  return runs.filter((run) => run.planner_type === "mmx_editorial").length;
}

function renderOverviewCards(runs) {
  const latestDate = runs.length > 0 ? runs[0].date : "n/a";
  return `
    <div class="stat-card">
      <h3>Total Runs</h3>
      <strong>${escapeHtml(String(runs.length))}</strong>
    </div>
    <div class="stat-card">
      <h3>Primary Planner Runs</h3>
      <strong>${escapeHtml(String(countPrimaryPlanner(runs)))}</strong>
    </div>
    <div class="stat-card">
      <h3>Runs With Final Video</h3>
      <strong>${escapeHtml(String(countWithFinalVideo(runs)))}</strong>
      <p>Latest date: ${escapeHtml(latestDate)}</p>
    </div>
  `;
}

function renderArtifacts(artifacts) {
  return Object.entries(artifacts)
    .map(
      ([label, path]) => `
        <div class="artifact-card">
          <h4>${escapeHtml(label.replaceAll("_", " "))}</h4>
          <div class="artifact-path">${escapeHtml(path)}</div>
        </div>
      `,
    )
    .join("");
}

function renderLatestRun(detail) {
  const planner = detail.planner || {};
  return `
    <div class="latest-card">
      <h3>${escapeHtml(detail.run_stem)}</h3>
      <p class="meta-row">Run directory: ${escapeHtml(detail.run_dir)}</p>
      <div class="badge-row">
        <span class="badge">${escapeHtml(detail.date)}</span>
        <span class="badge">${escapeHtml(planner.type || "unknown planner")}</span>
        <span class="badge">${escapeHtml(planner.stage || "n/a")}</span>
        <span class="badge">${escapeHtml(String(detail.scene_count))} scenes</span>
        ${detail.has_final_video ? '<span class="badge success">Final render present</span>' : '<span class="badge">No final render</span>'}
      </div>
      <div class="meta-grid">
        <div class="meta-row">
          <h4>Template</h4>
          <p>${escapeHtml(detail.template_id || "n/a")}</p>
        </div>
        <div class="meta-row">
          <h4>Implementation</h4>
          <p>${escapeHtml(planner.implementationStatus || "n/a")}</p>
        </div>
      </div>
      <div class="artifact-grid">
        ${renderArtifacts(detail.artifacts)}
      </div>
    </div>
  `;
}

async function loadDashboard() {
  const overviewCardsEl = document.getElementById("overview-cards");
  const latestRunEl = document.getElementById("latest-run");
  const dashboardStatusEl = document.getElementById("dashboard-status");
  const latestStatusEl = document.getElementById("latest-status");

  dashboardStatusEl.textContent = "Loading live data...";
  latestStatusEl.textContent = "Loading latest run...";

  try {
    const runs = await fetchRuns();
    overviewCardsEl.innerHTML = renderOverviewCards(runs);
    dashboardStatusEl.textContent = `${runs.length} run${runs.length === 1 ? "" : "s"} loaded`;

    if (runs.length === 0) {
      latestRunEl.className = "latest-run empty-state";
      latestRunEl.textContent = "No preproduction runs found yet.";
      latestStatusEl.textContent = "No runs";
      return;
    }

    const latest = runs[0];
    const detail = await fetchRunDetail(latest.date, latest.run_stem);
    latestRunEl.className = "latest-run";
    latestRunEl.innerHTML = renderLatestRun(detail);
    latestStatusEl.textContent = `${detail.date} / ${detail.run_stem}`;
  } catch (error) {
    dashboardStatusEl.textContent = "Load failed";
    latestStatusEl.textContent = "Load failed";
    latestRunEl.className = "latest-run empty-state error-state";
    latestRunEl.textContent = error.message;
  }
}

window.addEventListener("DOMContentLoaded", () => {
  document.getElementById("refresh-button").addEventListener("click", () => {
    void loadDashboard();
  });
  void loadDashboard();
});
