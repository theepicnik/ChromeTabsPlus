const form = document.getElementById("rule-form");
const ruleIdInput = document.getElementById("rule-id");
const groupNameInput = document.getElementById("group-name");
const groupColorInput = document.getElementById("group-color");
const urlPatternsInput = document.getElementById("url-patterns");
const saveBtn = document.getElementById("save-btn");
const cancelBtn = document.getElementById("cancel-btn");
const rulesContainer = document.getElementById("rules-container");

const ALLOWED_COLORS = new Set([
  "grey",
  "blue",
  "red",
  "yellow",
  "green",
  "pink",
  "purple",
  "cyan",
  "orange"
]);

const MAX_IMPORT_BYTES = 1024 * 1024; // 1 MB
const MAX_RULES = 200;
const MAX_NAME_LENGTH = 80;
const MAX_PATTERN_LENGTH = 250;
const MAX_PATTERNS_PER_RULE = 100;

function sanitizeColor(color) {
  return typeof color === "string" && ALLOWED_COLORS.has(color) ? color : "blue";
}

function sanitizeId(rawId) {
  if (typeof rawId === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(rawId.trim())) {
    return rawId.trim();
  }
  return crypto.randomUUID();
}

function parsePatterns(rawInput) {
  const source = Array.isArray(rawInput)
    ? rawInput
    : typeof rawInput === "string"
      ? rawInput.split(/[\n,]+/)
      : [];

  const unique = [];
  const seen = new Set();

  for (const entry of source) {
    if (typeof entry !== "string") continue;
    const trimmed = entry.trim();
    if (!trimmed || trimmed.length > MAX_PATTERN_LENGTH) continue;
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      unique.push(trimmed);
    }
    if (unique.length >= MAX_PATTERNS_PER_RULE) break;
  }

  return unique;
}

async function loadRules() {
  const { rules = [] } = await chrome.storage.local.get("rules");
  renderRules(Array.isArray(rules) ? rules : []);
}

function renderRules(rules) {
  rulesContainer.replaceChildren();

  if (rules.length === 0) {
    const emptyMsg = document.createElement("p");
    emptyMsg.className = "empty-state";
    emptyMsg.textContent = "No group rules configured yet. Add one above.";
    rulesContainer.appendChild(emptyMsg);
    return;
  }

  rules.forEach((rule) => {
    const safeColor = sanitizeColor(rule.color);
    const safeName = typeof rule.name === "string" ? rule.name.slice(0, MAX_NAME_LENGTH) : "";
    const safePatterns = Array.isArray(rule.patterns) ? rule.patterns : [];

    const item = document.createElement("div");
    item.className = "rule-item";

    const leftCol = document.createElement("div");

    const header = document.createElement("div");
    header.className = "rule-header";

    const badge = document.createElement("span");
    badge.className = `badge color-${safeColor}`;
    badge.textContent = safeName;

    header.appendChild(badge);

    const pillsList = document.createElement("div");
    pillsList.className = "patterns-list";

    safePatterns.forEach((pattern) => {
      const pill = document.createElement("span");
      pill.className = "pattern-pill";
      pill.textContent = String(pattern);
      pillsList.appendChild(pill);
    });

    leftCol.appendChild(header);
    leftCol.appendChild(pillsList);

    const actions = document.createElement("div");
    actions.className = "rule-actions";

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "btn-secondary edit-btn";
    editBtn.textContent = "Edit";
    editBtn.addEventListener("click", () => startEdit(rule.id));

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "btn-danger delete-btn";
    deleteBtn.textContent = "Delete";
    deleteBtn.addEventListener("click", () => deleteRule(rule.id));

    actions.appendChild(editBtn);
    actions.appendChild(deleteBtn);

    item.appendChild(leftCol);
    item.appendChild(actions);

    rulesContainer.appendChild(item);
  });
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();

  const id = sanitizeId(ruleIdInput.value);
  const name = groupNameInput.value.trim().slice(0, MAX_NAME_LENGTH);
  const color = sanitizeColor(groupColorInput.value);
  const patterns = parsePatterns(urlPatternsInput.value);

  if (!name || patterns.length === 0) return;

  const { rules = [] } = await chrome.storage.local.get("rules");
  const nextRules = Array.isArray(rules) ? [...rules] : [];
  const existingIndex = nextRules.findIndex((r) => r.id === id);

  const newRule = { id, name, color, patterns };

  if (existingIndex > -1) {
    nextRules[existingIndex] = newRule;
  } else {
    if (nextRules.length >= MAX_RULES) {
      alert(`Maximum of ${MAX_RULES} rules reached.`);
      return;
    }
    nextRules.push(newRule);
  }

  await chrome.storage.local.set({ rules: nextRules });
  resetForm();
  await loadRules();
});

async function startEdit(id) {
  const { rules = [] } = await chrome.storage.local.get("rules");
  const rule = (Array.isArray(rules) ? rules : []).find((r) => r.id === id);
  if (!rule) return;

  ruleIdInput.value = sanitizeId(rule.id);
  groupNameInput.value = typeof rule.name === "string" ? rule.name : "";
  groupColorInput.value = sanitizeColor(rule.color);
  urlPatternsInput.value = Array.isArray(rule.patterns) ? rule.patterns.join(", ") : "";

  saveBtn.textContent = "Update Group Rule";
  cancelBtn.style.display = "inline-block";
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function deleteRule(id) {
  const { rules = [] } = await chrome.storage.local.get("rules");
  const updated = (Array.isArray(rules) ? rules : []).filter((r) => r.id !== id);
  await chrome.storage.local.set({ rules: updated });
  if (ruleIdInput.value === id) resetForm();
  await loadRules();
}

function resetForm() {
  form.reset();
  ruleIdInput.value = "";
  saveBtn.textContent = "Add Group Rule";
  cancelBtn.style.display = "none";
}

cancelBtn.addEventListener("click", resetForm);

loadRules();

// --- Export Rules to JSON ---
document.getElementById("export-btn")?.addEventListener("click", async () => {
  const { rules = [] } = await chrome.storage.local.get("rules");
  const payload = JSON.stringify(Array.isArray(rules) ? rules : [], null, 2);
  const blob = new Blob([payload], { type: "application/json" });
  const objectUrl = URL.createObjectURL(blob);

  const downloadAnchor = document.createElement("a");
  downloadAnchor.href = objectUrl;
  downloadAnchor.download = `chrometabsplus-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();

  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
});

// --- Import Rules from JSON ---
const importBtn = document.getElementById("import-btn");
const importFileInput = document.getElementById("import-file");

function validateAndNormalizeImportedRules(rawData) {
  if (!Array.isArray(rawData) || rawData.length > MAX_RULES) {
    return null;
  }

  const normalized = [];
  for (const item of rawData) {
    if (!item || typeof item !== "object") return null;
    if (typeof item.name !== "string" || !item.name.trim()) return null;

    const cleanName = item.name.trim().slice(0, MAX_NAME_LENGTH);
    const cleanColor = sanitizeColor(item.color);
    const cleanPatterns = parsePatterns(item.patterns);

    if (cleanPatterns.length === 0) return null;

    normalized.push({
      id: sanitizeId(item.id),
      name: cleanName,
      color: cleanColor,
      patterns: cleanPatterns
    });
  }

  return normalized;
}

if (importBtn && importFileInput) {
  importBtn.addEventListener("click", () => {
    importFileInput.click();
  });

  importFileInput.addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_IMPORT_BYTES) {
      alert("Import failed: File exceeds the 1 MB size limit.");
      importFileInput.value = "";
      return;
    }

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const validatedRules = validateAndNormalizeImportedRules(parsed);

      if (!validatedRules) {
        alert("Import failed: The selected file does not match the required ChromeTabsPlus format.");
        return;
      }

      await chrome.storage.local.set({ rules: validatedRules });
      await loadRules();
      alert("Rules imported successfully!");
    } catch (err) {
      alert("Failed to parse JSON file. Please ensure it is a valid backup file.");
      console.error(err);
    } finally {
      importFileInput.value = "";
    }
  });
}