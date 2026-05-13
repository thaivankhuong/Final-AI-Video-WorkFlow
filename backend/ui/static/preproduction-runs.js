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

function renderRunCard(run, activeKey) {
  const key = `${run.date}/${run.run_stem}`;
  const activeClass = key === activeKey ? " active" : "";
  const finalVideoBadge = run.has_final_video
    ? '<span class="badge success">Final video</span>'
    : '<span class="badge">No final video</span>';
  return `
    <button class="run-card${activeClass}" data-date="${escapeHtml(run.date)}" data-run-stem="${escapeHtml(run.run_stem)}" type="button">
      <h3>${escapeHtml(run.run_stem)}</h3>
      <p class="run-meta">${escapeHtml(run.date)}</p>
      <div class="badge-row">
        <span class="badge">${escapeHtml(run.planner_type || "unknown planner")}</span>
        <span class="badge">${escapeHtml(String(run.scene_count))} scenes</span>
        <span class="badge">${escapeHtml(run.template_id || "no template")}</span>
        ${finalVideoBadge}
      </div>
    </button>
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

function renderArticle(article) {
  const summary = article.summary
    ? `<p class="article-summary">${escapeHtml(article.summary)}</p>`
    : '<p class="article-summary muted">No article summary available.</p>';
  const url = article.url
    ? `<a class="article-link" href="${escapeHtml(article.url)}" target="_blank" rel="noreferrer">${escapeHtml(article.url)}</a>`
    : '<span class="muted">No source URL</span>';
  return `
    <div class="article-card">
      <h3>${escapeHtml(article.title || "Untitled article")}</h3>
      <div class="badge-row">
        <span class="badge">${escapeHtml(article.source || "unknown source")}</span>
        <span class="badge">${escapeHtml(article.published_at || "unknown publish time")}</span>
      </div>
      ${summary}
      <div class="article-link-row">${url}</div>
    </div>
  `;
}

function renderWarnings(warnings) {
  if (!warnings.length) {
    return '<div class="warning-card ok-state">No planner warnings recorded.</div>';
  }
  return warnings
    .map(
      (warning) => `
        <div class="warning-card">
          ${escapeHtml(warning)}
        </div>
      `,
    )
    .join("");
}

function renderSceneOutline(scenes) {
  if (!scenes.length) {
    return '<div class="scene-card muted">No scene outline available.</div>';
  }
  return scenes
    .map(
      (scene) => `
        <div class="scene-card">
          <div class="scene-card-header">
            <h4>${escapeHtml(scene.scene_id)}</h4>
            <span class="badge">${escapeHtml(scene.scene_type || "unknown")}</span>
            <span class="badge">${escapeHtml(String(scene.estimated_duration_ms || 0))} ms</span>
          </div>
          <p class="scene-headline">${escapeHtml(scene.headline || "No headline")}</p>
          <p class="scene-spoken-text">${escapeHtml(scene.spoken_text || "No spoken text")}</p>
        </div>
      `,
    )
    .join("");
}

function renderDetail(detail) {
  const planner = detail.planner || {};
  const finalStatus = detail.has_final_video ? "Verified render present" : "No final render";
  return `
    <div class="detail-grid">
      <div class="kv">
        <h3>Date</h3>
        <p>${escapeHtml(detail.date)}</p>
      </div>
      <div class="kv">
        <h3>Planner</h3>
        <p>${escapeHtml(planner.type || "unknown")}</p>
      </div>
      <div class="kv">
        <h3>Planner Stage</h3>
        <p>${escapeHtml(planner.stage || "n/a")}</p>
      </div>
      <div class="kv">
        <h3>Scene Count</h3>
        <p>${escapeHtml(String(detail.scene_count))}</p>
      </div>
      <div class="kv">
        <h3>Template</h3>
        <p>${escapeHtml(detail.template_id || "n/a")}</p>
      </div>
      <div class="kv">
        <h3>Render Status</h3>
        <p>${escapeHtml(finalStatus)}</p>
      </div>
      <div class="kv">
        <h3>Planner Warnings</h3>
        <p>${escapeHtml(String(detail.planner_warning_count || 0))}</p>
      </div>
    </div>
    <div class="artifact-section">
      <h3>Article Context</h3>
      ${renderArticle(detail.article || {})}
    </div>
    <div class="artifact-section">
      <h3>Planner Warnings</h3>
      <div class="warning-list">
        ${renderWarnings(detail.planner_warnings || [])}
      </div>
    </div>
    <div class="artifact-section">
      <h3>Scene Outline</h3>
      <div class="scene-list">
        ${renderSceneOutline(detail.scene_outline || [])}
      </div>
    </div>
    <div class="artifact-section">
      <h3>Run Directory</h3>
      <div class="artifact-card">
        <div class="artifact-path">${escapeHtml(detail.run_dir)}</div>
      </div>
    </div>
    <div class="artifact-section">
      <h3>Artifacts</h3>
      <div class="artifact-grid">
        ${renderArtifacts(detail.artifacts)}
      </div>
    </div>
  `;
}

async function initPage() {
  const runListEl = document.getElementById("run-list");
  const runCountEl = document.getElementById("run-count");
  const runDetailEl = document.getElementById("run-detail");
  const detailStatusEl = document.getElementById("detail-status");
  const refreshButton = document.getElementById("refresh-button");

  let activeKey = null;

  async function loadRuns() {
    runCountEl.textContent = "Loading...";
    runListEl.innerHTML = "";
    try {
      const runs = await fetchRuns();
      runCountEl.textContent = `${runs.length} run${runs.length === 1 ? "" : "s"}`;
      if (runs.length === 0) {
        runDetailEl.className = "run-detail empty-state";
        runDetailEl.textContent = "No preproduction runs found yet.";
        return;
      }
      if (!activeKey) {
        activeKey = `${runs[0].date}/${runs[0].run_stem}`;
      }
      runListEl.innerHTML = runs.map((run) => renderRunCard(run, activeKey)).join("");
      bindRunButtons();
      const [date, runStem] = activeKey.split("/");
      await loadDetail(date, runStem);
    } catch (error) {
      runCountEl.textContent = "Load failed";
      runDetailEl.className = "run-detail empty-state error-state";
      runDetailEl.textContent = error.message;
    }
  }

  async function loadDetail(date, runStem) {
    detailStatusEl.textContent = "Loading detail...";
    try {
      const detail = await fetchRunDetail(date, runStem);
      detailStatusEl.textContent = `${detail.date} / ${detail.run_stem}`;
      runDetailEl.className = "run-detail";
      runDetailEl.innerHTML = renderDetail(detail);
    } catch (error) {
      runDetailEl.className = "run-detail empty-state error-state";
      runDetailEl.textContent = error.message;
      detailStatusEl.textContent = "Detail failed";
    }
  }

  function bindRunButtons() {
    for (const button of runListEl.querySelectorAll(".run-card")) {
      button.addEventListener("click", async () => {
        const date = button.dataset.date;
        const runStem = button.dataset.runStem;
        activeKey = `${date}/${runStem}`;
        await loadRuns();
      });
    }
  }

  refreshButton.addEventListener("click", loadRuns);
  await loadRuns();
}

window.addEventListener("DOMContentLoaded", () => {
  void initPage();
});
