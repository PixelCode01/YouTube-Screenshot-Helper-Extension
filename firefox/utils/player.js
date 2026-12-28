// A tab-wide capture also captures every embedded player. Target one frame.
async function sendToPlayer(tabId, message) {
  const tabs = globalThis.browser?.tabs || chrome.tabs;
  const status = { action: 'getStatus' };
  let player = await tabs.sendMessage(tabId, status, { frameId: 0 }).catch(() => null);
  if (!player?.videoFound && !player?.slideCapture) {
    const embedded = await tabs.sendMessage(tabId, { ...status, embeddedOnly: true }).catch(() => null);
    if (embedded) player = embedded;
  }
  if (!Number.isInteger(player?.frameId)) throw new Error('No player found on this page');
  if (message.action === 'getStatus') return player;
  return tabs.sendMessage(tabId, message, { frameId: player.frameId });
}
