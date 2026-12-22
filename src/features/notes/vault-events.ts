const channelName = "pagewise:notes-changed";

export function notifyVaultChange(otherTabsOnly = false) {
  if (!otherTabsOnly) window.dispatchEvent(new Event(channelName));
  if (typeof BroadcastChannel !== "undefined") {
    const channel = new BroadcastChannel(channelName);
    channel.postMessage("refresh");
    channel.close();
  }
}

export function onVaultChange(refresh: () => void) {
  window.addEventListener(channelName, refresh);
  const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(channelName) : null;
  if (channel) channel.onmessage = refresh;
  return () => {
    window.removeEventListener(channelName, refresh);
    channel?.close();
  };
}
