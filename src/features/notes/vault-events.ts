const channelName = "pagewise:notes-changed";
// BroadcastChannel excludes only the sending channel, not other channels
// in the same window. Share one channel so a save never reloads its own vault.
let channel: BroadcastChannel | null = null;
let subscribers = 0;

export function notifyVaultChange(otherTabsOnly = false) {
  if (!otherTabsOnly) window.dispatchEvent(new Event(channelName));
  if (channel) {
    channel.postMessage("refresh");
    return;
  }
  if (typeof BroadcastChannel !== "undefined") {
    const sender = new BroadcastChannel(channelName);
    sender.postMessage("refresh");
    sender.close();
  }
}

export function onVaultChange(refresh: () => void) {
  window.addEventListener(channelName, refresh);
  subscribers++;
  if (!channel && typeof BroadcastChannel !== "undefined") {
    channel = new BroadcastChannel(channelName);
    channel.onmessage = () => window.dispatchEvent(new Event(channelName));
  }
  let subscribed = true;
  return () => {
    if (!subscribed) return;
    subscribed = false;
    window.removeEventListener(channelName, refresh);
    if (--subscribers === 0) {
      channel?.close();
      channel = null;
    }
  };
}
