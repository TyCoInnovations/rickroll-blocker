const BYPASS_UNTIL_KEY = "bypassUntil";
const INTENTIONAL_TARGET = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
const RICKROLL_ID = "dQw4w9WgXcQ";

function isTargetUrl(rawUrl) {
  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    return false;
  }

  if (url.hostname === "www.youtube.com" && url.pathname === "/watch") {
    return url.searchParams.get("v") === RICKROLL_ID;
  }

  if (url.hostname === "youtu.be") {
    return url.pathname.replace(/^\/+/, "") === RICKROLL_ID;
  }

  return false;
}

async function getBypassUntil() {
  const data = await chrome.storage.local.get(BYPASS_UNTIL_KEY);
  const value = data[BYPASS_UNTIL_KEY];
  return typeof value === "number" ? value : 0;
}

async function isMonitoringActive() {
  const bypassUntil = await getBypassUntil();
  return Date.now() >= bypassUntil;
}

function blockPageUrl(blockedUrl) {
  const url = new URL(chrome.runtime.getURL("blocked.html"));
  url.searchParams.set("blocked", blockedUrl);
  return url.toString();
}

chrome.webNavigation.onBeforeNavigate.addListener(
  async (details) => {
    if (details.frameId !== 0) {
      return;
    }

    if (details.url.startsWith(chrome.runtime.getURL("blocked.html"))) {
      return;
    }

    if (!isTargetUrl(details.url)) {
      return;
    }

    if (!(await isMonitoringActive())) {
      return;
    }

    await chrome.tabs.update(details.tabId, { url: blockPageUrl(details.url) });
  },
  { url: [{ hostEquals: "www.youtube.com" }, { hostEquals: "youtu.be" }] }
);

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "intentional-override") {
    return false;
  }

  const durationMs =
    typeof message.durationMs === "number" && message.durationMs > 0
      ? message.durationMs
      : 4 * 60 * 1000;

  const bypassUntil = Date.now() + durationMs;

  chrome.storage.local
    .set({ [BYPASS_UNTIL_KEY]: bypassUntil })
    .then(() => sendResponse({ ok: true, target: INTENTIONAL_TARGET }))
    .catch((error) => {
      sendResponse({ ok: false, error: String(error) });
    });

  return true;
});
