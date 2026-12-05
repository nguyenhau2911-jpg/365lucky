/**
 * Some wallets used to reload the page when you changed account or network. We never want that:
 * the app just reads the new account or network and refreshes its data. This turns the old behaviour off.
 */
const provider = (window as unknown as { ethereum?: { autoRefreshOnNetworkChange?: boolean } }).ethereum
if (provider) provider.autoRefreshOnNetworkChange = false

export {}
