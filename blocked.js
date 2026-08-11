const link = document.getElementById("intentional-link");
const INTENTIONAL_TARGET = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
const OVERRIDE_DURATION_MS = 4 * 60 * 1000;

let confirmed = false;

link.addEventListener("click", async (event) => {
  event.preventDefault();

  if (!confirmed) {
    confirmed = true;
    link.textContent = "are you sure? (click again to confirm)";
    return;
  }

  try {
    const response = await chrome.runtime.sendMessage({
      type: "intentional-override",
      durationMs: OVERRIDE_DURATION_MS
    });

    if (!response?.ok) {
      throw new Error(response?.error ?? "Failed to apply override.");
    }
  } catch (error) {
    console.error(error);
  }

  window.location.href = INTENTIONAL_TARGET;
});
