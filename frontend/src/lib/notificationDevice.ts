import type { Reminder } from "./reminders";

type Action = "status" | "request" | "test" | "schedule" | "clear";
interface Bridge {
  postMessage(data: { action: Action; reminders?: Reminder[] }): Promise<NotificationPermission>;
}

function bridge() {
  return (window as Window & { webkit?: { messageHandlers?: { axiomAlerts?: Bridge } } }).webkit?.messageHandlers?.axiomAlerts;
}
export const isAppleApp = () => !!bridge();

export async function permission(request = false) {
  const native = bridge();
  if (native) return native.postMessage({ action: request ? "request" : "status" });
  if (!window.isSecureContext || !("Notification" in window)) return "unsupported";
  return request ? Notification.requestPermission() : Notification.permission;
}

export function schedule(reminders: Reminder[]) {
  return bridge()?.postMessage({ action: "schedule", reminders });
}

export async function clearReminders() {
  await bridge()?.postMessage({ action: "clear" });
}

export async function testAlert() {
  const native = bridge();
  if (native) return native.postMessage({ action: "test" });
  new Notification("PETHS Bulletin", { body: "Reminders are working on this device.", tag: "axiom-test" });
}

export function notifyBrowser(reminder: Reminder, key: string, open: (r: Reminder) => void) {
  function show() {
    if (Notification.permission !== "granted") return;
    const now = Date.now();
    const recent = JSON.parse(localStorage.getItem(key) ?? "{}") as Record<string, number>;
    for (const id of Object.keys(recent)) if (recent[id] < now - 120_000) delete recent[id];
    if (recent[reminder.id] === reminder.at) return;
    const notice = new Notification("PETHS Bulletin", { body: reminder.message, tag: "axiom-" + reminder.id });
    notice.onclick = () => { notice.close(); window.focus(); open(reminder); };
    recent[reminder.id] = reminder.at;
    localStorage.setItem(key, JSON.stringify(recent));
  }
  return navigator.locks ? navigator.locks.request("axiom-reminder", show) : Promise.resolve().then(show);
}
