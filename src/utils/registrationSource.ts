const key = "oxygold.registrationSource";
let source: string | undefined;

export function captureRegistrationSource() {
  const incoming = new URLSearchParams(window.location.search).get("utm_source")?.trim();
  try {
    source = sessionStorage.getItem(key) || source;
  } catch {
    // In-memory tracking still works when storage is disabled.
  }
  if (source || !incoming || incoming.length > 255) return;
  source = incoming;
  try {
    sessionStorage.setItem(key, source);
  } catch {
    // Tracking must never block registration.
  }
}

export function registrationSource() {
  return source;
}

export function clearRegistrationSource() {
  source = undefined;
  try {
    sessionStorage.removeItem(key);
  } catch {
    // Storage may be disabled.
  }
}
