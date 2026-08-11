const statusText = document.getElementById("status-text");
const minutesInput = document.getElementById("minutes-input");
const idleActionLink = document.getElementById("idle-action-link");
const reactivateButton = document.getElementById("reactivate-button");

let monitoringActive = true;
let confirmPending = false;

function getMinutesInput() {
  const parsedMinutes = Number.parseInt(minutesInput.value, 10);
  if (!Number.isFinite(parsedMinutes) || parsedMinutes < 1) {
    return 4;
  }

  return parsedMinutes;
}

function formatDuration(ms) {
  const minutes = Math.ceil(ms / 60000);
  if (minutes <= 1) {
    return "1 minute";
  }

  return `${minutes} minutes`;
}

function resetConfirmation() {
  confirmPending = false;
  updateActionText();
}

function updateActionText() {
  idleActionLink.textContent = confirmPending
    ? "are you sure?"
    : monitoringActive
      ? "pause monitoring"
      : "extend idle timer";
}

function updateUi(state) {
  monitoringActive = state.monitoringActive;
  resetConfirmation();

  if (monitoringActive) {
    statusText.className = "status-functional";
    statusText.textContent = "systems functional";
    reactivateButton.style.display = "none";
    return;
  }

  statusText.className = "status-idle";
  statusText.textContent = `systems idle (${formatDuration(state.remainingMs)} remaining)`;
  reactivateButton.style.display = "block";
}

async function loadStatus() {
  const response = await chrome.runtime.sendMessage({ type: "get-status" });
  if (!response?.ok) {
    throw new Error(response?.error ?? "Unable to load extension status.");
  }

  updateUi(response);
}

idleActionLink.addEventListener("click", async (event) => {
  event.preventDefault();

  if (!confirmPending) {
    confirmPending = true;
    updateActionText();
    return;
  }

  const durationMs = getMinutesInput() * 60 * 1000;
  const actionType = monitoringActive ? "set-idle" : "extend-idle";

  const response = await chrome.runtime.sendMessage({
    type: actionType,
    durationMs
  });

  if (!response?.ok) {
    throw new Error(response?.error ?? "Unable to update monitoring state.");
  }

  await loadStatus();
});

reactivateButton.addEventListener("click", async () => {
  const response = await chrome.runtime.sendMessage({ type: "reactivate-monitoring" });
  if (!response?.ok) {
    throw new Error(response?.error ?? "Unable to reactivate monitoring.");
  }

  await loadStatus();
});

loadStatus();
