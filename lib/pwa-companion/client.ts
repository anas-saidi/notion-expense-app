export async function companionAction<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const response = await fetch("/api/companion", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...payload }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? "The request failed.");
  return data;
}

export async function enablePush() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    throw new Error("On iPhone, open Finance from its Home Screen icon.");
  }
  if (await Notification.requestPermission() !== "granted") throw new Error("Notifications are off. Check this app’s notification settings.");
  const response = await fetch("/api/companion", { cache: "no-store" });
  const { publicKey } = await response.json();
  if (!response.ok || !publicKey) throw new Error("Bill reminders are unavailable.");
  const applicationServerKey = Uint8Array.from(atob(publicKey.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
  const registration = await navigator.serviceWorker.register("/sw.js");
  if (!registration.active) await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  const currentKey = subscription?.options.applicationServerKey;
  if (subscription && currentKey && new Uint8Array(currentKey).some((byte, index) => byte !== applicationServerKey[index])) {
    await companionAction("unsubscribe", { subscription: subscription.toJSON() });
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
  await companionAction("subscribe", { subscription: subscription.toJSON() });
}

export async function disablePush() {
  const registration = await navigator.serviceWorker?.getRegistration();
  const subscription = await registration?.pushManager?.getSubscription();
  if (!subscription) return;
  await companionAction("unsubscribe", { subscription: subscription.toJSON() });
  await subscription.unsubscribe();
}
