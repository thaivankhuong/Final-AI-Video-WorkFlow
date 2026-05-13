const API_PREFIX = "/api/v1";

const sourceListEl = document.getElementById("source-list");
const statusEl = document.getElementById("source-picker-status");
const inspector = document.getElementById("inspector");
const btnSelectAll = document.getElementById("btn-select-all");
const btnClearAll = document.getElementById("btn-clear-all");
const btnCrawlSelected = document.getElementById("btn-crawl-selected");

let sources = [];
const selectedSourceNames = new Set();

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function setStatus(text) {
  statusEl.textContent = text;
}

function updateSelectionSummary() {
  setStatus(`${selectedSourceNames.size}/${sources.length} sources selected`);
}

function renderSources() {
  if (!sources.length) {
    sourceListEl.innerHTML = `<div class="source-card"><p class="source-meta">No sources found.</p></div>`;
    updateSelectionSummary();
    return;
  }

  sourceListEl.innerHTML = sources
    .map((source) => {
      const checked = selectedSourceNames.has(source.name);
      return `
        <label class="source-card ${checked ? "selected" : ""}" for="source-${escapeHtml(source.name)}">
          <div class="source-head">
            <input
              id="source-${escapeHtml(source.name)}"
              class="source-checkbox"
              type="checkbox"
              data-source-name="${escapeHtml(source.name)}"
              ${checked ? "checked" : ""}
            >
            <div>
              <h4 class="source-title">${escapeHtml(source.label || source.name)}</h4>
              <p class="source-meta">${escapeHtml(source.source_type)} • ${escapeHtml(source.name)}</p>
            </div>
          </div>
          <a class="source-url" href="${escapeHtml(source.base_url)}" target="_blank" rel="noreferrer">${escapeHtml(source.base_url)}</a>
        </label>
      `;
    })
    .join("");

  sourceListEl.querySelectorAll(".source-checkbox").forEach((checkbox) => {
    checkbox.addEventListener("change", (event) => {
      const target = event.currentTarget;
      const sourceName = target.dataset.sourceName;
      if (!sourceName) return;

      if (target.checked) selectedSourceNames.add(sourceName);
      else selectedSourceNames.delete(sourceName);

      renderSources();
      inspector.textContent = JSON.stringify({ action: "toggle_source", selected: [...selectedSourceNames] }, null, 2);
    });
  });

  updateSelectionSummary();
}

async function loadSources() {
  setStatus("Loading sources...");
  try {
    const response = await fetch(`${API_PREFIX}/workflow-sources`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    sources = await response.json();

    selectedSourceNames.clear();
    renderSources();
    inspector.textContent = JSON.stringify({ action: "sources_loaded", total: sources.length, sources }, null, 2);
  } catch (error) {
    sources = [];
    renderSources();
    setStatus("Failed to load sources");
    inspector.textContent = JSON.stringify({ action: "sources_load_failed", error: String(error) }, null, 2);
  }
}

btnSelectAll?.addEventListener("click", () => {
  sources.forEach((source) => selectedSourceNames.add(source.name));
  renderSources();
  inspector.textContent = JSON.stringify({ action: "select_all", selected: [...selectedSourceNames] }, null, 2);
});

btnClearAll?.addEventListener("click", () => {
  selectedSourceNames.clear();
  renderSources();
  inspector.textContent = JSON.stringify({ action: "clear_all", selected: [] }, null, 2);
});

btnCrawlSelected?.addEventListener("click", () => {
  const selected = sources.filter((source) => selectedSourceNames.has(source.name));
  inspector.textContent = JSON.stringify(
    {
      action: "crawl_selected_clicked",
      selected_count: selected.length,
      selected_sources: selected,
      next_phase: "trigger crawl runs",
    },
    null,
    2,
  );
});

loadSources();
