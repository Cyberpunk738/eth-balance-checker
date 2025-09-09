'use strict';

// Ethereum Balance Checker using ethers.js v6
// Requires MetaMask (or any injected EIP-1193 provider)

(function () {
  // DOM elements
  const connectButton = document.getElementById('connectButton');
  const disconnectButton = document.getElementById('disconnectButton');
  const statusEl = document.getElementById('status');
  const errorBox = document.getElementById('errorBox');
  const connectedAddressEl = document.getElementById('connectedAddress');
  const connectedBalanceEl = document.getElementById('connectedBalance');
  const lookupInput = document.getElementById('lookupAddress');
  const checkButton = document.getElementById('checkBalanceButton');
  const lookupBalanceEl = document.getElementById('lookupBalance');

  let provider = null;

  // ----- UI helpers -----
  function setStatus(text) {
    statusEl.textContent = text;
  }

  function showError(message, asHTML = false) {
    errorBox.classList.remove('hidden');
    if (asHTML) {
      errorBox.innerHTML = message;
    } else {
      errorBox.textContent = message;
    }
  }

  function clearError() {
    errorBox.classList.add('hidden');
    errorBox.textContent = '';
  }

  function shortenAddress(addr) {
    try {
      const check = ethers.getAddress(addr);
      return check.slice(0, 6) + '…' + check.slice(-4);
    } catch {
      return addr;
    }
  }

  function formatEth(weiBigInt) {
    // Format to up to 6 decimals (trim trailing zeros)
    try {
      console.log('formatEth input:', weiBigInt, 'type:', typeof weiBigInt);
      
      // Handle different input types
      let weiValue;
      if (typeof weiBigInt === 'bigint') {
        weiValue = weiBigInt;
      } else if (typeof weiBigInt === 'string') {
        weiValue = BigInt(weiBigInt);
      } else if (weiBigInt && weiBigInt.toString) {
        weiValue = BigInt(weiBigInt.toString());
      } else {
        console.error('Invalid wei value:', weiBigInt);
        return '0';
      }
      
      console.log('Wei value for formatting:', weiValue.toString());
      const ethStr = ethers.formatEther(weiValue);
      console.log('Formatted ETH string:', ethStr);
      
      const [intPart, decPart = ''] = ethStr.split('.');
      const trimmedDec = decPart.slice(0, 6).replace(/0+$/, '');
      const result = trimmedDec ? `${intPart}.${trimmedDec}` : intPart;
      console.log('Final formatted result:', result);
      return result;
    } catch (error) {
      console.error('Error formatting ETH:', error, 'Value:', weiBigInt);
      return '0';
    }
  }

  function setConnectedInfo(address, balanceWei) {
    const checksum = ethers.getAddress(address);
    connectedAddressEl.textContent = checksum;
    connectedBalanceEl.textContent = formatEth(balanceWei);
  }

  function resetConnectedInfo() {
    connectedAddressEl.textContent = '—';
    connectedBalanceEl.textContent = '—';
  }

  function updateButtonStates(isConnected) {
    if (isConnected) {
      connectButton.classList.add('hidden');
      disconnectButton.classList.remove('hidden');
    } else {
      connectButton.classList.remove('hidden');
      disconnectButton.classList.add('hidden');
    }
  }

  // ----- Ethereum / ethers helpers -----
  function hasEthereum() {
    return typeof window !== 'undefined' && typeof window.ethereum !== 'undefined';
  }

  function ensureProvider() {
    if (!hasEthereum()) return null;
    if (!provider) provider = new ethers.BrowserProvider(window.ethereum);
    return provider;
  }

  async function getCurrentAccount() {
    if (!hasEthereum()) return [];
    try {
      const accounts = await window.ethereum.request({ method: 'eth_accounts' });
      return Array.isArray(accounts) ? accounts : [];
    } catch {
      return [];
    }
  }

  async function refreshConnectedFromWallet() {
    const p = ensureProvider();
    if (!p) {
      console.log('No provider available');
      return;
    }
    const accounts = await getCurrentAccount();
    console.log('Current accounts:', accounts);
    if (!accounts.length) {
      setStatus('Not connected');
      resetConnectedInfo();
      updateButtonStates(false);
      checkButton.disabled = true;
      return;
    }
    try {
      const addr = ethers.getAddress(accounts[0]);
      console.log('Fetching balance for address:', addr);
      
      // Check network
      const network = await p.getNetwork();
      console.log('Current network:', network.name, 'chainId:', network.chainId);
      
      const balance = await p.getBalance(addr);
      console.log('Raw balance (wei):', balance);
      console.log('Raw balance type:', typeof balance);
      console.log('Raw balance toString():', balance.toString());
      console.log('Balance === 0n?', balance === 0n);
      console.log('Balance > 0n?', balance > 0n);
      
      setConnectedInfo(addr, balance);
      setStatus('Connected');
      updateButtonStates(true);
      checkButton.disabled = false;
    } catch (err) {
      console.error('Error fetching balance:', err);
      showError('Failed to fetch connected account balance. Please try again.');
      updateButtonStates(false);
    }
  }

  // ----- Event handlers -----
  async function onConnectClick() {
    clearError();
    if (!hasEthereum()) {
      showError(
        'MetaMask is not installed. Please install it from <a href="https://metamask.io/" target="_blank" rel="noopener noreferrer">metamask.io</a>.',
        true
      );
      setStatus('Not connected');
      return;
    }

    try {
      setStatus('Connecting…');
      await window.ethereum.request({ method: 'eth_requestAccounts' });
      await refreshConnectedFromWallet();
    } catch (err) {
      // 4001 is user rejected request
      if (err && (err.code === 4001 || err.message?.includes('User rejected'))) {
        showError('Connection request was rejected in MetaMask.');
      } else {
        showError('Failed to connect wallet. Please try again.');
      }
      setStatus('Not connected');
      updateButtonStates(false);
    }
  }

  async function onDisconnectClick() {
    clearError();
    try {
      // Reset UI state
      setStatus('Not connected');
      resetConnectedInfo();
      updateButtonStates(false);
      checkButton.disabled = true;
      lookupBalanceEl.textContent = '—';
      lookupInput.value = '';
      
      // Clear provider
      provider = null;
      
      // Note: We can't actually disconnect from MetaMask programmatically
      // The user needs to disconnect from within MetaMask itself
      showError('Disconnected from app. To fully disconnect, please disconnect from within MetaMask.');
    } catch (err) {
      console.error('Error during disconnect:', err);
      showError('Error during disconnect. Please try again.');
    }
  }

  async function onCheckBalanceClick() {
    clearError();
    const addr = lookupInput.value.trim();
    if (!addr) return;

    if (!hasEthereum()) {
      showError('MetaMask is not installed. Unable to query balances.');
      return;
    }

    if (!ethers.isAddress(addr)) {
      showError('Invalid Ethereum address. Please enter a valid 0x address.');
      return;
    }

    const p = ensureProvider();
    if (!p) return;

    try {
      lookupBalanceEl.textContent = '…';
      const checksum = ethers.getAddress(addr);
      console.log('=== LOOKUP ADDRESS DEBUG ===');
      console.log('Lookup address:', checksum);
      console.log('Provider network:', await p.getNetwork());
      
      const wei = await p.getBalance(checksum);
      console.log('Raw lookup balance (wei):', wei);
      console.log('Raw lookup balance type:', typeof wei);
      console.log('Raw lookup balance toString():', wei.toString());
      console.log('Balance === 0n?', wei === 0n);
      console.log('Balance > 0n?', wei > 0n);
      
      const formattedBalance = formatEth(wei);
      console.log('Formatted lookup balance:', formattedBalance);
      console.log('=== END LOOKUP DEBUG ===');
      lookupBalanceEl.textContent = formattedBalance;
    } catch (err) {
      console.error(err);
      showError('Could not fetch balance for the provided address.');
      lookupBalanceEl.textContent = '—';
    }
  }

  function onLookupInput() {
    // Enable button if there is any input and MetaMask is available
    const hasText = lookupInput.value.trim().length > 0;
    const accounts = getCurrentAccount();
    checkButton.disabled = !hasText || !hasEthereum();
  }

  function bindProviderEvents() {
    if (!hasEthereum()) return;
    // Account change
    window.ethereum.on?.('accountsChanged', () => {
      refreshConnectedFromWallet();
    });
    // Chain change
    window.ethereum.on?.('chainChanged', () => {
      provider = null; // re-create provider for new chain
      refreshConnectedFromWallet();
    });
  }

  // ----- Init -----
  function init() {
    // Wire up events
    connectButton.addEventListener('click', onConnectClick);
    disconnectButton.addEventListener('click', onDisconnectClick);
    checkButton.addEventListener('click', onCheckBalanceClick);
    lookupInput.addEventListener('input', onLookupInput);
    lookupInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') onCheckBalanceClick();
    });

    if (hasEthereum()) {
      ensureProvider();
      setStatus('MetaMask detected');
      checkButton.disabled = true; // until user types something
      // Try to populate if already connected
      refreshConnectedFromWallet();
      bindProviderEvents();
    } else {
      setStatus('MetaMask not found');
      showError(
        'MetaMask is not installed. Please install it from <a href="https://metamask.io/" target="_blank" rel="noopener noreferrer">metamask.io</a>.',
        true
      );
      checkButton.disabled = true;
      connectButton.disabled = false; // allow click, will show error
    }
  }

  init();
})();
