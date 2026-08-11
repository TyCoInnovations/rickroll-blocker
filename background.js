const BYPASS_UNTIL_KEY = "bypassUntil";
const INTENTIONAL_TARGET = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
const RICKROLL_ID = "dQw4w9WgXcQ";
const IDLE_ALARM_NAME = "monitoring-idle-expiry";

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

async function updateBadgeState() {
  if (await isMonitoringActive()) {
    await chrome.action.setBadgeText({ text: "" });
    return;
  }

  await chrome.action.setBadgeBackgroundColor({ color: "#d32f2f" });
  await chrome.action.setBadgeText({ text: "IDLE" });
}

async function syncMonitoringState() {
  const bypassUntil = await getBypassUntil();
  if (bypassUntil > Date.now()) {
    await chrome.alarms.create(IDLE_ALARM_NAME, { when: bypassUntil });
  } else {
    await chrome.alarms.clear(IDLE_ALARM_NAME);
  }

  await updateBadgeState();
}

async function setMonitoringIdleFor(durationMs) {
  const bypassUntil = Date.now() + durationMs;
  await chrome.storage.local.set({ [BYPASS_UNTIL_KEY]: bypassUntil });
  await syncMonitoringState();
  return bypassUntil;
}

async function extendIdleBy(durationMs) {
  const currentBypassUntil = await getBypassUntil();
  const baseline = currentBypassUntil > Date.now() ? currentBypassUntil : Date.now();
  const bypassUntil = baseline + durationMs;
  await chrome.storage.local.set({ [BYPASS_UNTIL_KEY]: bypassUntil });
  await syncMonitoringState();
  return bypassUntil;
}

async function reactivateMonitoringNow() {
  await chrome.storage.local.set({ [BYPASS_UNTIL_KEY]: 0 });
  await syncMonitoringState();
}

function getValidDurationMs(rawDuration, fallbackMs) {
  if (typeof rawDuration === "number" && Number.isFinite(rawDuration) && rawDuration > 0) {
    return rawDuration;
  }

  return fallbackMs;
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

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== IDLE_ALARM_NAME) {
    return;
  }

  await syncMonitoringState();
});

chrome.runtime.onStartup.addListener(() => {
  void syncMonitoringState();
});

chrome.runtime.onInstalled.addListener(() => {
  void syncMonitoringState();
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const run = async () => {
    if (message?.type === "get-status") {
      const bypassUntil = await getBypassUntil();
      const now = Date.now();
      const monitoringActive = now >= bypassUntil;
      const remainingMs = monitoringActive ? 0 : bypassUntil - now;
      return { ok: true, monitoringActive, bypassUntil, remainingMs };
    }

    if (message?.type === "intentional-override" || message?.type === "set-idle") {
      const durationMs = getValidDurationMs(message?.durationMs, 4 * 60 * 1000);
      const bypassUntil = await setMonitoringIdleFor(durationMs);
      return { ok: true, bypassUntil, target: INTENTIONAL_TARGET };
    }

    if (message?.type === "extend-idle") {
      const durationMs = getValidDurationMs(message?.durationMs, 4 * 60 * 1000);
      const bypassUntil = await extendIdleBy(durationMs);
      return { ok: true, bypassUntil };
    }

    if (message?.type === "reactivate-monitoring") {
      await reactivateMonitoringNow();
      return { ok: true };
    }

    return null;
  };

  run()
    .then((result) => {
      if (result == null) {
        sendResponse({ ok: false, error: "Unsupported message type." });
        return;
      }

      sendResponse(result);
    })
    .catch((error) => {
      sendResponse({ ok: false, error: String(error) });
    });

  return true;
});

void syncMonitoringState();
