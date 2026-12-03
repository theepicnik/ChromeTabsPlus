const DEFAULT_RULES = [
  {
    id: "default-cloud",
    name: "Cloud",
    color: "blue",
    patterns: ["aws.amazon.com", "*.amazon.com", "*.azure.com"]
  },
  {
    id: "default-devops",
    name: "DevOps",
    color: "purple",
    patterns: ["*.github.com", "*.bitbucket.org", "*.terraform.io", "*.harness.io"]
  }
];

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

const MAX_PATTERN_LENGTH = 250;
const MAX_WILDCARDS_PER_PATTERN = 5;

// Track last evaluated state per tab to reduce redundant grouping calls
const tabEvaluationCache = new Map();

function sanitizeColor(color) {
  return typeof color === "string" && ALLOWED_COLORS.has(color) ? color : "blue";
}

// Initialize default rules on first install
chrome.runtime.onInstalled.addListener(async () => {
  const data = await chrome.storage.local.get("rules");
  if (!Array.isArray(data.rules)) {
    await chrome.storage.local.set({ rules: DEFAULT_RULES });
  }
});

// Open options page on extension icon click
chrome.action.onClicked.addListener(() => {
  chrome.runtime.openOptionsPage();
});

// Parse and validate URL strictly as http: or https:
function parseSafeHttpUrl(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

// Bounded pattern-to-regex converter supporting wildcards and bare domains safely
function patternToRegex(pattern) {
  if (typeof pattern !== "string") return null;
  const trimmed = pattern.trim().toLowerCase();
  if (!trimmed || trimmed.length > MAX_PATTERN_LENGTH) return null;

  const wildcardCount = (trimmed.match(/\*/g) || []).length;
  if (wildcardCount > MAX_WILDCARDS_PER_PATTERN) return null;

  const clean = trimmed.replace(/^https?:\/\//, "");
  if (!clean) return null;

  // Escape regex metacharacters except '*', and replace '*' with bounded non-whitespace matcher
  const escaped = clean
    .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, "[^\\s]*");

  if (!clean.includes("*")) {
    return new RegExp(`^https?:\\/\\/([^\\s/]+\\.)?${escaped}(\\/|$|\\?)`, "i");
  }
  return new RegExp(`^https?:\\/\\/${escaped}(\\/|$|\\?)`, "i");
}

function findMatchingRule(url, rules) {
  const parsed = parseSafeHttpUrl(url);
  if (!parsed || !Array.isArray(rules)) return null;

  const href = parsed.href;
  for (const rule of rules) {
    if (!rule || !Array.isArray(rule.patterns)) continue;
    for (const pattern of rule.patterns) {
      const regex = patternToRegex(pattern);
      if (regex && regex.test(href)) {
        return rule;
      }
    }
  }
  return null;
}

async function handleTabGrouping(tab) {
  if (!tab || typeof tab.id !== "number" || tab.id < 0) return;
  const targetUrl = tab.url || tab.pendingUrl;
  const parsedUrl = parseSafeHttpUrl(targetUrl);

  // Skip non-http(s) URLs (chrome://, edge://, about:, file://, extension:, etc.)
  if (!parsedUrl) return;

  const { rules = [] } = await chrome.storage.local.get("rules");
  const matchedRule = findMatchingRule(parsedUrl.href, rules);
  const isGrouped = typeof tab.groupId === "number" && tab.groupId !== -1;

  const cacheKey = `${tab.id}:${tab.windowId}:${parsedUrl.href}:${tab.groupId ?? -1}:${matchedRule ? matchedRule.id : "none"}`;
  if (tabEvaluationCache.get(tab.id) === cacheKey) {
    return;
  }
  tabEvaluationCache.set(tab.id, cacheKey);

  // 1. If the URL matches no rule, ungroup it if it belongs to a group
  if (!matchedRule) {
    if (isGrouped) {
      try {
        await chrome.tabs.ungroup([tab.id]);
      } catch (err) {
        console.debug("Tab ungrouping skipped:", err);
      }
    }
    return;
  }

  try {
    const existingGroups = await chrome.tabGroups.query({
      windowId: tab.windowId,
      title: matchedRule.name
    });

    // 2. If already in the exact matching group, keep it and ensure color matches rule
    if (isGrouped && existingGroups.some((g) => g.id === tab.groupId)) {
      await chrome.tabGroups.update(tab.groupId, {
        title: matchedRule.name,
        color: sanitizeColor(matchedRule.color)
      });
      return;
    }

    // 3. Otherwise, add to the matching group (or create a new one)
    let groupId;
    if (existingGroups.length > 0) {
      groupId = existingGroups[0].id;
      await chrome.tabs.group({
        tabIds: [tab.id],
        groupId
      });
    } else {
      groupId = await chrome.tabs.group({
        tabIds: [tab.id],
        createProperties: { windowId: tab.windowId }
      });
    }

    await chrome.tabGroups.update(groupId, {
      title: matchedRule.name,
      color: sanitizeColor(matchedRule.color)
    });
  } catch (err) {
    console.debug("Tab grouping handled with fallback:", err);
  }
}

// Listen for tab updates
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === "complete" || changeInfo.url) {
    handleTabGrouping(tab);
  }
});

// Listen for brand-new tabs being created
chrome.tabs.onCreated.addListener((tab) => {
  handleTabGrouping(tab);
});

// Clean up cached state when a tab closes
chrome.tabs.onRemoved.addListener((tabId) => {
  tabEvaluationCache.delete(tabId);
});