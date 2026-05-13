async function api(path, method = "GET", body = null) {
  const response = await fetch(`/api/v1${path}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) {
    let detail = `${method} ${path} failed`;
    try {
      const payload = await response.json();
      detail = payload.detail || detail;
    } catch {}
    throw new Error(detail);
  }
  return response.json();
}

async function safeApi(path, fallback) {
  try {
    return await api(path);
  } catch (error) {
    log(`safeApi ${path}: ${error.message}`);
    return fallback;
  }
}

function log(message) {
  const box = document.getElementById("activity-log");
  const timestamp = new Date().toISOString();
  box.textContent = `[${timestamp}] ${message}\n${box.textContent}`;
}

function renderList(element, items, mapper) {
  if (!items.length) {
    element.textContent = "No items.";
    return;
  }
  element.innerHTML = items.map(mapper).join("");
}

function csvTags(input) {
  return input
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
}

function fillSelect(selectId, items, valueKey, labelBuilder, selectedValue = null, emptyLabel = null) {
  const select = document.getElementById(selectId);
  if (!select) {
    return;
  }
  const previous = selectedValue ?? select.value;
  select.innerHTML = "";
  if (!items.length) {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = emptyLabel || `No data for ${selectId}`;
    select.appendChild(option);
    return;
  }
  for (const item of items) {
    const option = document.createElement("option");
    option.value = item[valueKey];
    option.textContent = labelBuilder(item);
    select.appendChild(option);
  }
  const fallback = items[items.length - 1][valueKey];
  const valid = items.some((item) => item[valueKey] === previous);
  select.value = valid ? previous : fallback;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function prettyJson(value) {
  return JSON.stringify(value ?? {}, null, 2);
}

let latestData = {
  articles: [],
  drafts: [],
  scenes: [],
  acceptedScenes: [],
  templates: [],
  assemblies: [],
  assets: [],
  workflowSources: [],
  workflowRuns: [],
  workflowPresets: [],
  currentRun: null,
};

let currentRunId = "";
let workflowPollTimer = null;

function draftById(draftId) {
  return latestData.drafts.find((draft) => draft.id === draftId) || null;
}

function sceneById(sceneId) {
  return latestData.scenes.find((scene) => scene.id === sceneId) || null;
}

function syncDraftRevisionSelects(prefixDraftId, prefixRevisionId) {
  const draftSelect = document.getElementById(prefixDraftId);
  if (!draftSelect) {
    return;
  }
  const draftId = draftSelect.value;
  const draft = draftById(draftId);
  const revisions = draft ? draft.revisions : [];
  fillSelect(prefixRevisionId, revisions, "id", (rev) => `v${rev.version} | ${rev.id}`);
}

function syncSceneRevisionSelects(prefixDraftId, prefixRevisionId) {
  const sceneSelect = document.getElementById(prefixDraftId);
  if (!sceneSelect) {
    return;
  }
  const sceneId = sceneSelect.value;
  const scene = sceneById(sceneId);
  const revisions = scene ? scene.revisions : [];
  fillSelect(prefixRevisionId, revisions, "id", (rev) => `v${rev.version} | ${rev.id}`);
}

function bindCascadeHandlers() {
  document.getElementById("run-mode").addEventListener("change", updateRunModeVisibility);
  document.getElementById("tts-draft-id").addEventListener("change", () => {
    syncDraftRevisionSelects("tts-draft-id", "tts-revision-id");
  });
  document.getElementById("scene-script-draft-id").addEventListener("change", () => {
    syncDraftRevisionSelects("scene-script-draft-id", "scene-script-revision-id");
  });
  document.getElementById("approve-draft-id").addEventListener("change", () => {
    syncSceneRevisionSelects("approve-draft-id", "approve-revision-id");
  });
  document.getElementById("preview-draft-id").addEventListener("change", () => {
    syncSceneRevisionSelects("preview-draft-id", "preview-revision-id");
  });
  document.getElementById("reject-draft-id").addEventListener("change", () => {
    syncSceneRevisionSelects("reject-draft-id", "reject-revision-id");
  });
}

function updateRunModeVisibility() {
  const mode = document.getElementById("run-mode").value;
  const sourceSelect = document.getElementById("run-source-name");
  const manualIds = ["manual-title", "manual-url", "manual-source", "manual-summary", "manual-content"];
  sourceSelect.disabled = mode !== "source_run";
  for (const id of manualIds) {
    document.getElementById(id).disabled = mode !== "manual_article_seed";
  }
}

function syncLegacySelects() {
  fillSelect("article-id", latestData.articles, "id", (a) => `${a.id} | ${a.title}`);
  fillSelect("scene-article-id", latestData.articles, "id", (a) => `${a.id} | ${a.title}`);
  fillSelect("tts-draft-id", latestData.drafts, "id", (d) => `${d.id} | article ${d.article_id}`);
  fillSelect("scene-script-draft-id", latestData.drafts, "id", (d) => `${d.id} | article ${d.article_id}`);
  syncDraftRevisionSelects("tts-draft-id", "tts-revision-id");
  syncDraftRevisionSelects("scene-script-draft-id", "scene-script-revision-id");
  fillSelect("approve-draft-id", latestData.scenes, "id", (s) => `${s.id} | ${s.status}`);
  fillSelect("preview-draft-id", latestData.scenes, "id", (s) => `${s.id} | ${s.status}`);
  fillSelect("reject-draft-id", latestData.scenes, "id", (s) => `${s.id} | ${s.status}`);
  syncSceneRevisionSelects("approve-draft-id", "approve-revision-id");
  syncSceneRevisionSelects("preview-draft-id", "preview-revision-id");
  syncSceneRevisionSelects("reject-draft-id", "reject-revision-id");
  fillSelect("assembly-template-id", latestData.templates, "id", (t) => `${t.id} | ${t.name}`);
  fillSelect("assembly-accepted-scene-id", latestData.acceptedScenes, "id", (s) => `${s.id} | ${s.scene_draft_id}`);
  fillSelect("render-assembly-id", latestData.assemblies, "id", (a) => `${a.id} | ${a.title}`);
  fillSelect("asset-select-id", latestData.assets, "id", (a) => `${a.id} | ${a.asset_type} | ${a.name}`);
}

function syncWorkflowSelects() {
  fillSelect("run-source-name", latestData.workflowSources, "name", (s) => `${s.label} | ${s.name}`, null, "Choose source");
  fillSelect("run-preset-id", latestData.workflowPresets, "id", (p) => `${p.name} | ${p.id}`, null, "No preset");
  fillSelect("active-run-id", latestData.workflowRuns, "run_id", (r) => `${r.run_id} | ${r.date} | ${r.status}`, currentRunId, "No workflow runs");
  currentRunId = document.getElementById("active-run-id").value || "";
  latestData.currentRun = latestData.workflowRuns.find((run) => run.run_id === currentRunId) || null;
  updateRunModeVisibility();
}

function renderRunSummary() {
  const box = document.getElementById("run-summary");
  const run = latestData.currentRun;
  if (!run) {
    box.textContent = "No active workflow run selected.";
    return;
  }
  box.innerHTML = `
    <div><strong>Run:</strong> ${escapeHtml(run.run_id)}</div>
    <div><strong>Date:</strong> ${escapeHtml(run.date)}</div>
    <div><strong>Mode:</strong> ${escapeHtml(run.mode)}</div>
    <div><strong>Source:</strong> ${escapeHtml(run.source_name || "n/a")}</div>
    <div><strong>Status:</strong> ${escapeHtml(run.status)}</div>
    <div><strong>Current step:</strong> ${escapeHtml(run.current_step_key || "n/a")}</div>
    <div><strong>Error:</strong> ${escapeHtml(run.last_error || "none")}</div>
  `;
}

function stepStatusClass(status) {
  return `status-${status || "idle"}`;
}

function renderStepConfigFields(step) {
  if (step.step_key === "step0_intake") {
    return `
      <label>Mode</label>
      <select data-run-field="mode">
        <option value="source_run"${latestData.currentRun.mode === "source_run" ? " selected" : ""}>source_run</option>
        <option value="manual_article_seed"${latestData.currentRun.mode === "manual_article_seed" ? " selected" : ""}>manual_article_seed</option>
      </select>
      <label>Source</label>
      <select data-run-field="source_name">
        ${latestData.workflowSources.map((source) => `<option value="${escapeHtml(source.name)}"${latestData.currentRun.source_name === source.name ? " selected" : ""}>${escapeHtml(source.label)}</option>`).join("")}
      </select>
      <label>Manual article title</label>
      <input data-manual-field="title" value="${escapeHtml(latestData.currentRun.manual_article?.title || "")}">
      <label>Manual article URL</label>
      <input data-manual-field="url" value="${escapeHtml(latestData.currentRun.manual_article?.url || "")}">
      <label>Manual article source</label>
      <input data-manual-field="source" value="${escapeHtml(latestData.currentRun.manual_article?.source || "")}">
      <label>Manual article summary</label>
      <textarea data-manual-field="summary">${escapeHtml(latestData.currentRun.manual_article?.summary || "")}</textarea>
      <label>Manual article content</label>
      <textarea data-manual-field="content">${escapeHtml(latestData.currentRun.manual_article?.content || "")}</textarea>
    `;
  }

  if (step.step_key === "step2_scene_plan") {
    return `
      <label>Planner</label>
      <select data-config-field="planner">
        <option value="heuristic"${step.config.planner === "heuristic" ? " selected" : ""}>heuristic</option>
        <option value="mmx_editorial"${step.config.planner === "mmx_editorial" ? " selected" : ""}>mmx_editorial</option>
      </select>
      <label>MMX model</label>
      <input data-config-field="mmx_model" value="${escapeHtml(step.config.mmx_model || "")}">
    `;
  }

  if (step.step_key === "step3_tts") {
    return `
      <label>Voice</label>
      <input data-config-field="voice" value="${escapeHtml(step.config.voice || "")}">
      <label>Force regenerate</label>
      <select data-config-field="force">
        <option value="false"${step.config.force ? "" : " selected"}>false</option>
        <option value="true"${step.config.force ? " selected" : ""}>true</option>
      </select>
    `;
  }

  if (step.step_key === "step7_master_timeline") {
    return `
      <label>Template ID</label>
      <input data-config-field="template_id" value="${escapeHtml(step.config.template_id || "")}">
    `;
  }

  return `<div class="muted">No dedicated config fields for this step yet.</div>`;
}

function renderStepCard(step) {
  return `
    <section class="step-card" data-step-key="${escapeHtml(step.step_key)}">
      <div class="step-card-header">
        <h3>${escapeHtml(step.title)}</h3>
        <span class="status-badge ${stepStatusClass(step.status)}">${escapeHtml(step.status)}${step.invalidated ? " / invalidated" : ""}</span>
      </div>
      <div class="form">
        ${renderStepConfigFields(step)}
      </div>
      ${step.step_key === "step0_intake" ? "" : `
        <label>Editable input snapshot (JSON)</label>
        <textarea class="step-json" data-input-json>${escapeHtml(prettyJson(step.input_snapshot))}</textarea>
      `}
      <div class="step-actions">
        <button type="button" data-action="save-config">Save Config</button>
        ${step.step_key === "step0_intake" ? "" : `<button type="button" data-action="save-input">Save Input</button>`}
        <button type="button" data-action="run-step">Run Step</button>
        <button type="button" data-action="reset-step">Reset Step</button>
      </div>
      <div class="muted">Started: ${escapeHtml(step.started_at || "n/a")} | Ended: ${escapeHtml(step.ended_at || "n/a")} | Error: ${escapeHtml(step.last_error || "none")}</div>
      <div class="step-output"><pre>${escapeHtml(prettyJson(step.output_snapshot))}</pre></div>
    </section>
  `;
}

function renderStepBoard() {
  const board = document.getElementById("step-board");
  const run = latestData.currentRun;
  if (!run) {
    board.innerHTML = '<div class="muted">Create or load a workflow run to see the pipeline.</div>';
    return;
  }
  board.innerHTML = run.steps.map(renderStepCard).join("");
}

async function refreshAll() {
  const [workflowSources, workflowPresets, workflowRuns, articles, drafts, imageAssets, musicAssets, scenes, acceptedScenes, templates, assemblies, renderJobs, renderHistory] =
    await Promise.all([
      safeApi("/workflow-sources", []),
      safeApi("/workflow-presets", []),
      safeApi("/workflow-runs", []),
      safeApi("/articles", []),
      safeApi("/scripts/drafts", []),
      safeApi("/assets/images", []),
      safeApi("/assets/music", []),
      safeApi("/scenes/drafts", []),
      safeApi("/scenes/accepted", []),
      safeApi("/templates", []),
      safeApi("/video-assemblies", []),
      safeApi("/render-jobs", []),
      safeApi("/render-history", []),
    ]);

  latestData = {
    ...latestData,
    workflowSources,
    workflowPresets,
    workflowRuns,
    articles,
    drafts,
    scenes,
    acceptedScenes,
    templates,
    assemblies,
    assets: [...imageAssets, ...musicAssets],
  };
  syncWorkflowSelects();
  syncLegacySelects();
  renderRunSummary();
  renderStepBoard();

  renderList(
    document.getElementById("scripts-list"),
    drafts,
    (draft) => `<div><strong>${draft.id}</strong> | article ${draft.article_id} | revisions ${draft.revisions.length}</div>`,
  );
  renderList(
    document.getElementById("assets-list"),
    latestData.assets,
    (asset) => `<div><strong>${asset.id}</strong> | ${asset.asset_type} | ${asset.name} | selected ${asset.selected ? "yes" : "no"}</div>`,
  );
  renderList(
    document.getElementById("scene-list"),
    scenes,
    (scene) => `<div><strong>${scene.id}</strong> | status ${scene.status} | revisions ${scene.revisions.length} | previews ${scene.previews.length}</div>`,
  );
  renderList(
    document.getElementById("accepted-scenes-list"),
    acceptedScenes,
    (scene) => `<div><strong>${scene.id}</strong> | draft ${scene.scene_draft_id} | revision ${scene.revision_id}</div>`,
  );
  renderList(
    document.getElementById("render-list"),
    renderJobs,
    (job) => `<div><strong>${job.id}</strong> | assembly ${job.assembly_id} | ${job.status}</div>`,
  );
  renderList(
    document.getElementById("render-history-list"),
    renderHistory,
    (entry) => `<div><strong>${entry.render_job_id}</strong> | template ${entry.template_id} | assembly ${entry.assembly_id}</div>`,
  );

  if (latestData.currentRun && latestData.currentRun.status === "running") {
    ensureWorkflowPolling();
  } else {
    stopWorkflowPolling();
  }
}

function ensureWorkflowPolling() {
  if (workflowPollTimer) {
    return;
  }
  workflowPollTimer = setInterval(() => {
    void refreshCurrentRunOnly().catch((error) => log(error.message));
  }, 3000);
}

function stopWorkflowPolling() {
  if (workflowPollTimer) {
    clearInterval(workflowPollTimer);
    workflowPollTimer = null;
  }
}

async function refreshCurrentRunOnly() {
  if (!currentRunId) {
    stopWorkflowPolling();
    return;
  }
  try {
    const run = await api(`/workflow-runs/${encodeURIComponent(currentRunId)}`);
    latestData.currentRun = run;
    latestData.workflowRuns = latestData.workflowRuns.map((item) => (item.run_id === run.run_id ? run : item));
    renderRunSummary();
    renderStepBoard();
    if (run.status !== "running") {
      stopWorkflowPolling();
    }
  } catch (error) {
    stopWorkflowPolling();
    throw error;
  }
}

function collectStepConfig(card, stepKey) {
  if (stepKey === "step0_intake") {
    return null;
  }
  const config = {};
  for (const field of card.querySelectorAll("[data-config-field]")) {
    const key = field.dataset.configField;
    let value = field.value;
    if (value === "true") value = true;
    if (value === "false") value = false;
    config[key] = value;
  }
  return config;
}

function collectRunPatchFromStep0(card) {
  const mode = card.querySelector("[data-run-field='mode']").value;
  const sourceName = card.querySelector("[data-run-field='source_name']").value || null;
  const manualArticle = {};
  for (const field of card.querySelectorAll("[data-manual-field]")) {
    manualArticle[field.dataset.manualField] = field.value.trim();
  }
  return {
    mode,
    source_name: sourceName,
    manual_article: manualArticle,
  };
}

function parseStepInput(card) {
  const textarea = card.querySelector("[data-input-json]");
  if (!textarea) {
    return {};
  }
  const raw = textarea.value.trim();
  if (!raw) {
    return {};
  }
  return JSON.parse(raw);
}

function bindStepBoardActions() {
  document.getElementById("step-board").addEventListener("click", async (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button || !latestData.currentRun) {
      return;
    }
    const card = button.closest(".step-card");
    const stepKey = card.dataset.stepKey;
    const action = button.dataset.action;

    try {
      if (action === "save-config") {
        if (stepKey === "step0_intake") {
          await api(`/workflow-runs/${encodeURIComponent(latestData.currentRun.run_id)}`, "PATCH", collectRunPatchFromStep0(card));
          log(`Saved step 0 run setup for ${latestData.currentRun.run_id}`);
        } else {
          await api(
            `/workflow-runs/${encodeURIComponent(latestData.currentRun.run_id)}/steps/${encodeURIComponent(stepKey)}/config`,
            "PATCH",
            { config: collectStepConfig(card, stepKey) },
          );
          log(`Saved config for ${stepKey}`);
        }
      } else if (action === "save-input") {
        await api(
          `/workflow-runs/${encodeURIComponent(latestData.currentRun.run_id)}/steps/${encodeURIComponent(stepKey)}/input`,
          "PATCH",
          { input_snapshot: parseStepInput(card) },
        );
        log(`Saved input snapshot for ${stepKey}`);
      } else if (action === "run-step") {
        await api(`/workflow-runs/${encodeURIComponent(latestData.currentRun.run_id)}/steps/${encodeURIComponent(stepKey)}/run`, "POST", {});
        log(`Started ${stepKey}`);
      } else if (action === "reset-step") {
        await api(`/workflow-runs/${encodeURIComponent(latestData.currentRun.run_id)}/steps/${encodeURIComponent(stepKey)}/reset`, "POST", {});
        log(`Reset ${stepKey}`);
      }
      await refreshAll();
    } catch (error) {
      log(error.message);
    }
  });
}

function bindForms() {
  document.getElementById("workflow-run-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = {
      date: document.getElementById("run-date").value.trim(),
      mode: document.getElementById("run-mode").value,
      source_name: document.getElementById("run-source-name").value || null,
      preset_id: document.getElementById("run-preset-id").value || null,
      manual_article: {
        title: document.getElementById("manual-title").value.trim(),
        url: document.getElementById("manual-url").value.trim(),
        source: document.getElementById("manual-source").value.trim(),
        summary: document.getElementById("manual-summary").value.trim(),
        content: document.getElementById("manual-content").value.trim(),
      },
    };
    const created = await api("/workflow-runs", "POST", payload);
    currentRunId = created.run_id;
    log(`Created workflow run ${created.run_id}`);
    await refreshAll();
  });

  document.getElementById("load-run").addEventListener("click", async () => {
    currentRunId = document.getElementById("active-run-id").value;
    await refreshAll();
  });

  document.getElementById("preset-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!latestData.currentRun) {
      log("Select a workflow run before saving a preset.");
      return;
    }
    const stepConfigs = {};
    for (const step of latestData.currentRun.steps) {
      stepConfigs[step.step_key] = step.config;
    }
    const payload = {
      name: document.getElementById("preset-name").value.trim(),
      mode: latestData.currentRun.mode,
      source_name: latestData.currentRun.source_name,
      manual_article: latestData.currentRun.manual_article,
      step_configs: stepConfigs,
    };
    const created = await api("/workflow-presets", "POST", payload);
    log(`Saved preset ${created.name}`);
    await refreshAll();
  });

  document.getElementById("script-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = {
      article_id: document.getElementById("article-id").value,
      title: document.getElementById("script-title").value.trim(),
      content: document.getElementById("script-content").value.trim(),
    };
    const created = await api("/scripts/drafts", "POST", payload);
    log(`Created script draft ${created.id}`);
    await refreshAll();
  });

  document.getElementById("tts-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = {
      script_draft_id: document.getElementById("tts-draft-id").value,
      script_revision_id: document.getElementById("tts-revision-id").value,
      voice_profile: document.getElementById("tts-voice").value.trim(),
    };
    const created = await api("/tts/renders", "POST", payload);
    log(`Created TTS render ${created.id}`);
    await refreshAll();
  });

  document.getElementById("asset-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const type = document.getElementById("asset-type").value;
    const payload = {
      name: document.getElementById("asset-name").value.trim(),
      source: document.getElementById("asset-source").value.trim(),
      preview_path: document.getElementById("asset-preview-path").value.trim(),
      tags: csvTags(document.getElementById("asset-tags").value),
    };
    const created = await api(`/assets/${type}`, "POST", payload);
    log(`Created ${created.asset_type} asset ${created.id}`);
    await refreshAll();
  });

  document.getElementById("asset-select-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const assetId = document.getElementById("asset-select-id").value;
    const selected = document.getElementById("asset-selected").value === "true";
    const updated = await api(`/assets/${encodeURIComponent(assetId)}/selection`, "PATCH", { selected });
    log(`Updated asset selection ${updated.id} -> ${updated.selected ? "selected" : "unselected"}`);
    await refreshAll();
  });

  document.getElementById("scene-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = {
      article_id: document.getElementById("scene-article-id").value,
      script_draft_id: document.getElementById("scene-script-draft-id").value,
      script_revision_id: document.getElementById("scene-script-revision-id").value,
      image_asset_ids: [],
      music_asset_id: null,
      html: document.getElementById("scene-html").value.trim(),
      render_spec: { component: "HookPage" },
    };
    const created = await api("/scenes/drafts", "POST", payload);
    log(`Created scene draft ${created.id}`);
    await refreshAll();
  });

  document.getElementById("scene-preview-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const draftId = document.getElementById("preview-draft-id").value;
    const payload = {
      revision_id: document.getElementById("preview-revision-id").value,
      status: document.getElementById("preview-status").value,
      artifact_path: document.getElementById("preview-artifact-path").value.trim() || null,
      error: document.getElementById("preview-error").value.trim() || null,
    };
    await api(`/scenes/drafts/${encodeURIComponent(draftId)}/previews`, "POST", payload);
    log(`Attached preview for ${draftId} with status ${payload.status}`);
    await refreshAll();
  });

  document.getElementById("scene-approve-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const draftId = document.getElementById("approve-draft-id").value;
    const revisionId = document.getElementById("approve-revision-id").value;
    await api(`/scenes/drafts/${encodeURIComponent(draftId)}/decision`, "POST", {
      revision_id: revisionId,
      action: "approve",
      reason: null,
    });
    log(`Approved scene draft ${draftId}`);
    await refreshAll();
  });

  document.getElementById("scene-reject-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const draftId = document.getElementById("reject-draft-id").value;
    const revisionId = document.getElementById("reject-revision-id").value;
    const reason = document.getElementById("reject-reason").value.trim() || null;
    await api(`/scenes/drafts/${encodeURIComponent(draftId)}/decision`, "POST", {
      revision_id: revisionId,
      action: "reject",
      reason,
    });
    log(`Rejected scene draft ${draftId}`);
    await refreshAll();
  });

  document.getElementById("template-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = {
      name: document.getElementById("template-name").value.trim(),
      slots: [
        {
          slot_key: document.getElementById("template-slot-key").value.trim(),
          scene_type: document.getElementById("template-slot-type").value.trim(),
        },
      ],
    };
    const created = await api("/templates", "POST", payload);
    log(`Created template ${created.id}`);
    await refreshAll();
  });

  document.getElementById("assembly-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = {
      template_id: document.getElementById("assembly-template-id").value,
      title: document.getElementById("assembly-title").value.trim(),
      scene_bindings: [
        {
          slot_key: document.getElementById("assembly-slot-key").value.trim(),
          accepted_scene_id: document.getElementById("assembly-accepted-scene-id").value,
        },
      ],
    };
    const created = await api("/video-assemblies", "POST", payload);
    log(`Created video assembly ${created.id}`);
    await refreshAll();
  });

  document.getElementById("render-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = { assembly_id: document.getElementById("render-assembly-id").value };
    const created = await api("/render-jobs", "POST", payload);
    log(`Created render job ${created.id}`);
    await refreshAll();
  });
}

window.addEventListener("DOMContentLoaded", async () => {
  document.getElementById("refresh-all").addEventListener("click", () => {
    void refreshAll().catch((error) => log(error.message));
  });
  bindCascadeHandlers();
  bindStepBoardActions();
  bindForms();
  try {
    await refreshAll();
  } catch (error) {
    log(error.message);
  }
});

