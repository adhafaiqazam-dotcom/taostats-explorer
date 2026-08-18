/**
 * Taostats Data Explorer & Retriever
 * Frontend Application Logic
 */

// Firebase Configuration
const firebaseConfig = {
  apiKey: "AIzaSyCpvStKVfmMgJmRKcFAcHpB2PdI7Cqrnvw",
  authDomain: "taostats-explorer.firebaseapp.com",
  projectId: "taostats-explorer",
  storageBucket: "taostats-explorer.firebasestorage.app",
  messagingSenderId: "702770552400",
  appId: "1:702770552400:web:7dea85daa5674c572b3b55",
  measurementId: "G-SYHLDPR2KJ"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();
const auth = firebase.auth();

// Application State
const state = {
  apiKey: "tao-4416acd9-a9b5-4230-a15a-479ac987df6b:3c8fe956",
  walletAddress: "5Df8Mr8ifF43YQbyn3arGVAyMuUuafdUoGTiyw9rGm7sD7Nd",
  liveAccount: null,
  currentTab: "live_holdings", // "live_holdings", "delegations", "transfers", "extrinsics"
  limit: 200,
  currentPage: 1,
  totalPages: 1,
  totalItems: 0,
  rawData: [],
  filteredData: [],
  sortColumn: "timestamp",
  sortDirection: "desc",
  filters: {
    search: "",
    action: "ALL",
    subnet: "ALL",
    delegate: "ALL",
    period: "ALL"
  },
  chart: null,
  coinGeckoApiKey: "CG-dMTC3gmfaAHtqsPDBL9dK6oJ",
  subnetCoinGeckoMap: {},
  coinPriceCache: {},
  cprData: [],
  extrinsicHashCache: {},
  subnetNames: {},
  clients: [],
  savedWallets: []
};

async function getInitialClients() {
  try {
    const snapshot = await db.collection('clients').get();
    const clients = [];
    snapshot.forEach(doc => clients.push({ id: doc.id, ...doc.data() }));
    state.clients = clients;
  } catch (e) {
    console.error("Error fetching clients: ", e);
    state.clients = [];
  }
}

async function getInitialSavedWallets() {
  try {
    const snapshot = await db.collection('wallets').get();
    const wallets = [];
    snapshot.forEach(doc => wallets.push({ id: doc.id, ...doc.data() }));
    if (wallets.length === 0) {
      // Default wallets if empty
      const defaults = [
        { id: '1', address: '5Df8Mr8ifF43YQbyn3arGVAyMuUuafdUoGTiyw9rGm7sD7Nd', label: 'Wallet 1 (Main Coldkey)' },
        { id: '2', address: '5Da5bQ1PSVsPehxT7NqtZPkdrSUkqeYXJYnVqi1cPPAuwkbm', label: 'Wallet 2 (Staking Coldkey)' }
      ];
      state.savedWallets = defaults;
      // Optionally save defaults to DB
      defaults.forEach(async (w) => {
        await db.collection('wallets').doc(w.id).set(w);
      });
    } else {
      state.savedWallets = wallets;
    }
  } catch (e) {
    console.error("Error fetching wallets: ", e);
    state.savedWallets = [];
  }
}

// DOM Elements
const elements = {
  walletInput: document.getElementById('walletAddressInput'),
  searchForm: document.getElementById('searchForm'),
  fetchBtn: document.getElementById('fetchDataBtn'),
  fetchBtnText: document.getElementById('fetchBtnText'),
  fetchBtnIcon: document.getElementById('fetchBtnIcon'),
  fetchSpinner: document.getElementById('fetchSpinner'),
  pasteBtn: document.getElementById('pasteWalletBtn'),
  clearBtn: document.getElementById('clearWalletBtn'),
  loadTestWalletBtn: document.getElementById('loadTestWalletBtn'),
  limitSelect: document.getElementById('limitSelect'),
  
  // Live Account Hero Cards
  liveStakedAlpha: document.getElementById('liveStakedAlpha'),
  live24hGrowth: document.getElementById('live24hGrowth'),
  liveStakedTAO: document.getElementById('liveStakedTAO'),
  liveFreeTAO: document.getElementById('liveFreeTAO'),
  liveRank: document.getElementById('liveRank'),
  liveCreatedDate: document.getElementById('liveCreatedDate'),
  
  // API Key Modal
  apiKeySettingsBtn: document.getElementById('apiKeySettingsBtn'),
  apiKeyModal: document.getElementById('apiKeyModal'),
  closeApiKeyModal: document.getElementById('closeApiKeyModal'),
  modalApiKeyInput: document.getElementById('modalApiKeyInput'),
  toggleApiKeyVis: document.getElementById('toggleModalApiKeyVisibility'),
  resetApiKeyBtn: document.getElementById('resetDefaultApiKey'),
  saveApiKeyBtn: document.getElementById('saveApiKey'),

  // KPIs
  statTotalItems: document.getElementById('statTotalItems'),
  statTotalAlpha: document.getElementById('statTotalAlpha'),
  statTotalUSD: document.getElementById('statTotalUSD'),
  statSubnetsCount: document.getElementById('statSubnetsCount'),
  statSubText: document.getElementById('statSubText'),

  // Filters & Controls
  tableSearchInput: document.getElementById('tableSearchInput'),
  actionFilterSelect: document.getElementById('actionFilterSelect'),
  subnetFilterSelect: document.getElementById('subnetFilterSelect'),
  delegateFilterSelect: document.getElementById('delegateFilterSelect'),
  exportCsvBtn: document.getElementById('exportCsvBtn'),
  exportJsonBtn: document.getElementById('exportJsonBtn'),

  // Table
  tableBody: document.getElementById('tableBody'),
  tableOverlay: document.getElementById('tableStatusOverlay'),
  overlayMessage: document.getElementById('overlayMessage'),
  
  // Pagination
  pageStart: document.getElementById('pageStart'),
  pageEnd: document.getElementById('pageEnd'),
  totalItemsCount: document.getElementById('totalItemsCount'),
  prevPageBtn: document.getElementById('prevPageBtn'),
  nextPageBtn: document.getElementById('nextPageBtn'),
  pageNumbers: document.getElementById('pageNumbers')
};

// Initialize Application
document.addEventListener('DOMContentLoaded', async () => {
  setupEventListeners();
  initChart();
  initGrabToScroll();
  initCoinGeckoMap();

  const loginOverlay = document.getElementById('firebaseLoginOverlay');
  const loginForm = document.getElementById('firebaseLoginForm');
  const loginEmail = document.getElementById('loginEmail');
  const loginPassword = document.getElementById('loginPassword');
  const loginError = document.getElementById('loginError');

  // Handle Login Form Submit
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    loginError.classList.add('hidden');
    try {
      await auth.signInWithEmailAndPassword(loginEmail.value, loginPassword.value);
    } catch (error) {
      loginError.textContent = error.message;
      loginError.classList.remove('hidden');
    }
  });

  // Listen for Authentication State
  auth.onAuthStateChanged(async (user) => {
    if (user) {
      // User is signed in, hide overlay and load data
      loginOverlay.classList.add('opacity-0');
      setTimeout(() => loginOverlay.classList.add('hidden'), 300);
      
      // Load global database data
      await getInitialClients();
      await getInitialSavedWallets();
      
      setupSavedWallets();
      setupCoinPriceRetriever();
      
      // Initialize Client UI
      if (typeof window.populateClientDropdowns === 'function') {
        window.populateClientDropdowns();
        window.renderClientsView();
      }
    
      await prefetchYearlyTaoPrice();
      // Auto fetch initial data for default test wallet
      fetchData();
    } else {
      // User is signed out, show overlay
      loginOverlay.classList.remove('hidden');
      setTimeout(() => loginOverlay.classList.remove('opacity-0'), 10);
    }
  });
});

// Saved Wallets Initialization & Management
window.openAddWalletModal = function() {
  const modal = document.getElementById('addWalletModal');
  const addrInput = document.getElementById('saveWalletAddressInput');
  const labelInput = document.getElementById('saveWalletLabelInput');
  const walletInput = document.getElementById('walletAddressInput');
  
  if (addrInput && walletInput) {
    addrInput.value = walletInput.value.trim();
  }
  if (labelInput) {
    labelInput.value = `Wallet ${(state.savedWallets || []).length + 1}`;
  }
  
  renderSavedWalletsListPreview();
  if (modal) {
    modal.classList.remove('hidden');
  }
};

window.closeAddWalletModal = function() {
  const modal = document.getElementById('addWalletModal');
  if (modal) {
    modal.classList.add('hidden');
  }
};

window.handleSaveWalletSubmit = function(e) {
  if (e) {
    e.preventDefault();
    e.stopPropagation();
  }
  const labelInput = document.getElementById('saveWalletLabelInput');
  const addrInput = document.getElementById('saveWalletAddressInput');

  const label = labelInput ? labelInput.value.trim() : '';
  const address = addrInput ? addrInput.value.trim() : '';

  if (!address) {
    alert("Please enter a valid Bittensor SS58 address.");
    return false;
  }

  saveWallet(address, label);
  closeAddWalletModal();

  const walletInput = document.getElementById('walletAddressInput');
  if (walletInput) walletInput.value = address;
  state.walletAddress = address;
  state.currentPage = 1;
  fetchData();
  return false;
};

window.handleSavedWalletSelect = function(selectedAddress) {
  if (selectedAddress) {
    const walletInput = document.getElementById('walletAddressInput');
    if (walletInput) walletInput.value = selectedAddress;
    state.walletAddress = selectedAddress;
    state.currentPage = 1;
    fetchData();
  }
};

function setupSavedWallets() {
  renderSavedWalletsDropdown();

  const saveForm = document.getElementById('saveWalletForm');
  if (saveForm) {
    saveForm.addEventListener('submit', (e) => handleSaveWalletSubmit(e));
  }
}

function renderSavedWalletsDropdown() {
  const selects = [
    document.getElementById('savedWalletsSelect'),
    document.getElementById('cprSavedWalletsSelect')
  ];
  selects.forEach(select => {
    if (!select) return;
    select.innerHTML = '<option value="" disabled selected>-- Select Saved Wallet --</option>';
    (state.savedWallets || []).forEach(w => {
      const opt = document.createElement('option');
      opt.value = w.address;
      opt.textContent = `${w.label} (${w.address.slice(0,6)}...${w.address.slice(-4)})`;
      if (w.address === state.walletAddress) opt.selected = true;
      select.appendChild(opt);
    });
  });
}

function renderSavedWalletsListPreview() {
  const previewContainer = document.getElementById('savedWalletsPreviewList');
  if (!previewContainer) return;
  previewContainer.innerHTML = '';

  (state.savedWallets || []).forEach(w => {
    const item = document.createElement('div');
    item.className = 'flex items-center justify-between p-2.5 bg-slate-900/80 rounded-xl border border-slate-800 text-xs';
    item.innerHTML = `
      <div class="truncate mr-2">
        <div class="font-bold text-white">${w.label}</div>
        <div class="font-mono text-slate-400 text-[11px] truncate">${w.address}</div>
      </div>
      <div class="flex items-center space-x-1.5 shrink-0">
        <button onclick="handleSavedWalletSelect('${w.address}')" class="px-2 py-1 bg-brand-teal/10 hover:bg-brand-teal/20 text-brand-teal rounded-lg font-semibold transition-all">Use</button>
        <button onclick="deleteSavedWallet('${w.id}')" class="p-1 hover:bg-red-500/20 text-slate-400 hover:text-red-400 rounded-lg transition-all" title="Delete Saved Wallet">
          <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
        </button>
      </div>
    `;
    previewContainer.appendChild(item);
  });
}

async function saveWallet(address, label) {
  let walletObj;
  const existingIndex = state.savedWallets.findIndex(w => w.address === address);
  if (existingIndex >= 0) {
    walletObj = state.savedWallets[existingIndex];
    walletObj.label = label || walletObj.label;
  } else {
    walletObj = {
      id: String(Date.now()),
      address: address,
      label: label || `Wallet ${state.savedWallets.length + 1}`
    };
    state.savedWallets.push(walletObj);
  }

  try {
    await db.collection('wallets').doc(walletObj.id).set(walletObj);
  } catch(e) { console.error("Error saving wallet:", e); }

  renderSavedWalletsDropdown();
  renderSavedWalletsListPreview();
}

async function deleteSavedWallet(id) {
  state.savedWallets = state.savedWallets.filter(w => w.id !== id);
  try {
    await db.collection('wallets').doc(id).delete();
  } catch(e) { console.error("Error deleting wallet:", e); }
  
  renderSavedWalletsDropdown();
  renderSavedWalletsListPreview();
}

// Grab-to-scroll for table container
function initGrabToScroll() {
  const container = document.getElementById('tableScrollContainer');
  if (!container) return;

  let isDown = false;
  let startX;
  let scrollLeft;

  container.addEventListener('mousedown', (e) => {
    // Don't grab if clicking on interactive elements or table cell content
    if (e.target.closest('a, button, input, select, th[data-sort], td, span, .font-mono')) return;
    isDown = true;
    container.classList.add('grabbing');
    startX = e.pageX - container.offsetLeft;
    scrollLeft = container.scrollLeft;
  });

  container.addEventListener('mouseleave', () => {
    isDown = false;
    container.classList.remove('grabbing');
  });

  container.addEventListener('mouseup', () => {
    isDown = false;
    container.classList.remove('grabbing');
  });

  container.addEventListener('mousemove', (e) => {
    if (!isDown) return;
    e.preventDefault();
    const x = e.pageX - container.offsetLeft;
    const walk = (x - startX) * 1.5;
    container.scrollLeft = scrollLeft - walk;
  });
}

function isDelegationTab(t) {
  return t === "live_holdings" || t === "delegations" || t === "subnet_history";
}

function switchTab(targetTab) {
  if (!targetTab) return;

  const cprSection = document.getElementById('coinPriceRetrieverSection');
  const billingSection = document.getElementById('billingSection');
  const clientsSection = document.getElementById('clientsSection');
  const statementSection = document.getElementById('statementSection');
  const mainSections = document.querySelectorAll('main > section:not(#coinPriceRetrieverSection):not(#billingSection):not(#clientsSection):not(#statementSection)');

  if (targetTab === "coin_price_retriever") {
    if (cprSection) cprSection.classList.remove('hidden');
    if (billingSection) billingSection.classList.add('hidden');
    if (clientsSection) clientsSection.classList.add('hidden');
    if (statementSection) statementSection.classList.add('hidden');
    mainSections.forEach(s => s.classList.add('hidden'));
    
    document.querySelectorAll('.nav-sidebar-btn').forEach(b => {
      if (b.getAttribute('data-nav') === 'coin_price_retriever') {
        b.classList.add('active-nav');
        b.classList.remove('text-slate-400');
      } else {
        b.classList.remove('active-nav');
        b.classList.add('text-slate-400');
      }
    });

    state.currentTab = "coin_price_retriever";
    renderCoinPriceRetriever();
    return;
  } else if (targetTab === "billing") {
    if (billingSection) billingSection.classList.remove('hidden');
    if (cprSection) cprSection.classList.add('hidden');
    if (clientsSection) clientsSection.classList.add('hidden');
    if (statementSection) statementSection.classList.add('hidden');
    mainSections.forEach(s => s.classList.add('hidden'));

    document.querySelectorAll('.nav-sidebar-btn').forEach(b => {
      if (b.getAttribute('data-nav') === 'billing') {
        b.classList.add('active-nav');
        b.classList.remove('text-slate-400');
      } else {
        b.classList.remove('active-nav');
        b.classList.add('text-slate-400');
      }
    });

    state.currentTab = "billing";
    if (typeof renderBillingTab === 'function') renderBillingTab();
    return;
  } else if (targetTab === "clients") {
    if (clientsSection) clientsSection.classList.remove('hidden');
    if (billingSection) billingSection.classList.add('hidden');
    if (cprSection) cprSection.classList.add('hidden');
    if (statementSection) statementSection.classList.add('hidden');
    mainSections.forEach(s => s.classList.add('hidden'));

    document.querySelectorAll('.nav-sidebar-btn').forEach(b => {
      if (b.getAttribute('data-nav') === 'clients') {
        b.classList.add('active-nav');
        b.classList.remove('text-slate-400');
      } else {
        b.classList.remove('active-nav');
        b.classList.add('text-slate-400');
      }
    });

    state.currentTab = "clients";
    if (typeof window.renderClientsView === 'function') {
      window.renderClientsView();
    }
    return;
  } else if (targetTab === "statement") {
    if (statementSection) statementSection.classList.remove('hidden');
    if (clientsSection) clientsSection.classList.add('hidden');
    if (billingSection) billingSection.classList.add('hidden');
    if (cprSection) cprSection.classList.add('hidden');
    mainSections.forEach(s => s.classList.add('hidden'));

    document.querySelectorAll('.nav-sidebar-btn').forEach(b => {
      if (b.getAttribute('data-nav') === 'statement') {
        b.classList.add('active-nav');
        b.classList.remove('text-slate-400');
      } else {
        b.classList.remove('active-nav');
        b.classList.add('text-slate-400');
      }
    });

    state.currentTab = "statement";
    if (typeof window.renderStatementTab === 'function') window.renderStatementTab();
    return;
  } else {
    if (cprSection) cprSection.classList.add('hidden');
    if (billingSection) billingSection.classList.add('hidden');
    if (clientsSection) clientsSection.classList.add('hidden');
    if (statementSection) statementSection.classList.add('hidden');
    mainSections.forEach(s => s.classList.remove('hidden'));
  }

  const activeTabKey = targetTab === "overview" ? "live_holdings" : targetTab;

  // Sync top tab pills
  document.querySelectorAll('.tab-btn').forEach(b => {
    if (b.getAttribute('data-tab') === activeTabKey) {
      b.classList.add('active-tab');
      b.classList.remove('text-slate-400');
    } else {
      b.classList.remove('active-tab');
      b.classList.add('text-slate-400');
    }
  });

  // Sync sidebar
  document.querySelectorAll('.nav-sidebar-btn').forEach(b => {
    const navVal = b.getAttribute('data-nav');
    if (navVal === targetTab || (navVal === 'overview' && activeTabKey === 'live_holdings')) {
      b.classList.add('active-nav');
      b.classList.remove('text-slate-400');
    } else {
      b.classList.remove('active-nav');
      b.classList.add('text-slate-400');
    }
  });

  const prevTab = state.currentTab;
  state.currentTab = activeTabKey;
  state.currentPage = 1;

  // Smart cache: reuse data when switching between delegation-type tabs
  if (isDelegationTab(prevTab) && isDelegationTab(activeTabKey) && state.rawData && state.rawData.length > 0 && state.rawData[0].alpha !== undefined) {
    applyFiltersAndRender();
    updateKPIs();
    updateChart();
  } else {
    fetchData();
  }
}

// Event Listeners Setup
function setupEventListeners() {
  // Form submission
  elements.searchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    state.walletAddress = elements.walletInput.value.trim();
    state.currentPage = 1;
    fetchData();
  });

  // Tab switching
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const tabBtn = e.currentTarget || btn;
      const targetTab = tabBtn.getAttribute('data-tab');

      if (!targetTab) return;

      document.querySelectorAll('.tab-btn').forEach(b => {
        b.classList.remove('active-tab');
        b.classList.add('text-slate-400');
      });
      tabBtn.classList.add('active-tab');
      tabBtn.classList.remove('text-slate-400');

      const prevTab = state.currentTab;
      state.currentTab = targetTab;
      state.currentPage = 1;

      // Smart cache for instant smooth switching between delegation-based tabs
      const isDelegationTab = t => t === "delegations" || t === "subnet_history";
      if (isDelegationTab(prevTab) && isDelegationTab(targetTab) && state.rawData && state.rawData.length > 0 && state.rawData[0].alpha !== undefined) {
        applyFiltersAndRender();
        updateKPIs();
        updateChart();
      } else {
        fetchData();
      }
    });
  });

  // Test wallet preset button
  if (elements.loadTestWalletBtn) {
    elements.loadTestWalletBtn.addEventListener('click', () => {
      elements.walletInput.value = "5Df8Mr8ifF43YQbyn3arGVAyMuUuafdUoGTiyw9rGm7sD7Nd";
      state.walletAddress = "5Df8Mr8ifF43YQbyn3arGVAyMuUuafdUoGTiyw9rGm7sD7Nd";
      state.currentPage = 1;
      fetchData();
    });
  }

  // Sidebar Navigation
  document.querySelectorAll('.nav-sidebar-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const navTarget = btn.getAttribute('data-nav');
      if (navTarget) {
        switchTab(navTarget);
      }
    });
  });

  // Sidebar Analytics & API Key buttons
  const sidebarAnalyticsBtn = document.getElementById('sidebarAnalyticsBtn');
  if (sidebarAnalyticsBtn) {
    sidebarAnalyticsBtn.addEventListener('click', () => {
      const chartSection = document.getElementById('timelineChartContainer');
      if (chartSection) chartSection.scrollIntoView({ behavior: 'smooth' });
    });
  }

  const sidebarApiKeyBtn = document.getElementById('sidebarApiKeyBtn');
  if (sidebarApiKeyBtn) {
    sidebarApiKeyBtn.addEventListener('click', () => {
      elements.modalApiKeyInput.value = state.apiKey;
      elements.apiKeyModal.classList.remove('hidden');
    });
  }

  // Clipboard Paste & Clear
  elements.pasteBtn.addEventListener('click', async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        elements.walletInput.value = text.trim();
      }
    } catch (err) {
      console.warn("Clipboard access denied or unavailable:", err);
    }
  });

  elements.clearBtn.addEventListener('click', () => {
    elements.walletInput.value = "";
    elements.walletInput.focus();
  });

  // Limit Select
  elements.limitSelect.addEventListener('change', (e) => {
    state.limit = parseInt(e.target.value, 10);
    state.currentPage = 1;
    fetchData();
  });

  // Filters
  elements.tableSearchInput.addEventListener('input', (e) => {
    state.filters.search = e.target.value.toLowerCase().trim();
    applyFiltersAndRender();
  });

  elements.actionFilterSelect.addEventListener('change', (e) => {
    state.filters.action = e.target.value;
    applyFiltersAndRender();
  });

  elements.subnetFilterSelect.addEventListener('change', (e) => {
    state.filters.subnet = e.target.value;
    applyFiltersAndRender();
  });

  if (elements.delegateFilterSelect) {
    elements.delegateFilterSelect.addEventListener('change', (e) => {
      state.filters.delegate = e.target.value;
      applyFiltersAndRender();
    });
  }

  // Date Quick Buttons
  document.querySelectorAll('.date-quick-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      document.querySelectorAll('.date-quick-btn').forEach(b => b.classList.remove('active-period'));
      e.target.classList.add('active-period');
      state.filters.period = e.target.getAttribute('data-period');
      applyFiltersAndRender();
    });
  });

  // Export Buttons
  elements.exportCsvBtn.addEventListener('click', exportToCSV);
  elements.exportJsonBtn.addEventListener('click', exportToJSON);

  // Sorting Table Headers
  document.querySelectorAll('th[data-sort]').forEach(th => {
    th.addEventListener('click', () => {
      const col = th.getAttribute('data-sort');
      if (state.sortColumn === col) {
        state.sortDirection = state.sortDirection === 'asc' ? 'desc' : 'asc';
      } else {
        state.sortColumn = col;
        state.sortDirection = 'desc';
      }
      sortAndRender();
    });
  });

  // Pagination
  elements.prevPageBtn.addEventListener('click', () => {
    if (state.currentPage > 1) {
      state.currentPage--;
      fetchData();
    }
  });

  elements.nextPageBtn.addEventListener('click', () => {
    if (state.currentPage < state.totalPages) {
      state.currentPage++;
      fetchData();
    }
  });

  // API Key Settings Modal
  elements.apiKeySettingsBtn.addEventListener('click', () => {
    elements.modalApiKeyInput.value = state.apiKey;
    elements.apiKeyModal.classList.remove('hidden');
  });

  elements.closeApiKeyModal.addEventListener('click', () => {
    elements.apiKeyModal.classList.add('hidden');
  });

  elements.toggleApiKeyVis.addEventListener('click', () => {
    const type = elements.modalApiKeyInput.type === 'password' ? 'text' : 'password';
    elements.modalApiKeyInput.type = type;
  });

  elements.resetApiKeyBtn.addEventListener('click', () => {
    state.apiKey = "tao-4416acd9-a9b5-4230-a15a-479ac987df6b:3c8fe956";
    elements.modalApiKeyInput.value = state.apiKey;
  });

  elements.saveApiKeyBtn.addEventListener('click', () => {
    state.apiKey = elements.modalApiKeyInput.value.trim();
    elements.apiKeyModal.classList.add('hidden');
    fetchData();
  });
}

// Fetch Data from Taostats Proxy / API
async function fetchData() {
  if (!state.walletAddress) {
    showOverlayMessage("Please enter a valid wallet address.");
    return;
  }

  setLoadingState(true);

  // Always fetch live on-chain balance state first
  await fetchLiveAccountState();

  let endpoint = "delegation/v1";
  let addressParamKey = "nominator";

  if (state.currentTab === "account_history") {
    endpoint = "account/history/v1";
    addressParamKey = "address";
  } else if (state.currentTab === "subnet_history") {
    endpoint = "delegation/v1";
    addressParamKey = "nominator";
  } else if (state.currentTab === "transfers") {
    endpoint = "transfer/v1";
    addressParamKey = "address";
  } else if (state.currentTab === "extrinsics") {
    endpoint = "extrinsic/v1";
    addressParamKey = "signer_address";
  }

  const queryParams = new URLSearchParams({
    endpoint: endpoint,
    apiKey: state.apiKey,
    [addressParamKey]: state.walletAddress,
    page: state.currentPage,
    limit: state.limit
  });

  try {
    // Call backend server proxy
    const response = await fetch(`/api/proxy?${queryParams.toString()}`);
    
    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`API Request failed (${response.status}): ${errText}`);
    }

    const json = await response.json();
    
    state.rawData = json.data || [];
    
    if (json.pagination) {
      state.totalPages = json.pagination.total_pages || 1;
      state.totalItems = json.pagination.total_items || state.rawData.length;
    } else {
      state.totalPages = 1;
      state.totalItems = state.rawData.length;
    }

    populateSubnetDropdown(state.rawData);
    populateDelegateDropdown(state.rawData);
    applyFiltersAndRender();
    updateKPIs();
    updateChart();

  } catch (err) {
    console.error("Error fetching Taostats data:", err);
    showOverlayMessage(`Failed to fetch data: ${err.message}`);
    state.rawData = [];
    state.filteredData = [];
    renderTable();
    updateKPIs();
  } finally {
    setLoadingState(false);
  }
}

// Fetch Live On-Chain Account State
async function fetchLiveAccountState() {
  if (!state.walletAddress) return;

  const queryParams = new URLSearchParams({
    endpoint: 'account/latest/v1',
    apiKey: state.apiKey,
    address: state.walletAddress
  });

  try {
    const response = await fetch(`/api/proxy?${queryParams.toString()}`);
    if (response.ok) {
      const json = await response.json();
      if (json.data && json.data.length > 0) {
        state.liveAccount = json.data[0];
        updateLiveAccountUI();
      }
    }
  } catch (err) {
    console.warn("Failed to fetch live account state:", err);
  }
}

function updateLiveAccountUI() {
  if (!state.liveAccount) return;
  const acc = state.liveAccount;

  let liveAlphaTotal = 0;
  let liveAlpha24hAgo = 0;

  if (acc.alpha_balances && Array.isArray(acc.alpha_balances)) {
    acc.alpha_balances.forEach(b => {
      liveAlphaTotal += (parseFloat(b.balance) || 0) / 1e9;
    });
  }

  if (acc.alpha_balances_24hr_ago && Array.isArray(acc.alpha_balances_24hr_ago)) {
    acc.alpha_balances_24hr_ago.forEach(b => {
      liveAlpha24hAgo += (parseFloat(b.balance) || 0) / 1e9;
    });
  }

  const growth = liveAlphaTotal - liveAlpha24hAgo;
  const growthPercent = liveAlpha24hAgo > 0 ? (growth / liveAlpha24hAgo) * 100 : 0;

  if (elements.liveStakedAlpha) {
    elements.liveStakedAlpha.textContent = liveAlphaTotal.toLocaleString(undefined, {minimumFractionDigits: 4, maximumFractionDigits: 4}) + " α";
  }
  
  if (elements.live24hGrowth) {
    if (growth >= 0) {
      elements.live24hGrowth.textContent = `+${growth.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})} α 24h gain (+${growthPercent.toFixed(2)}%)`;
      elements.live24hGrowth.className = "text-xs font-mono font-semibold px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-400 border border-emerald-500/20";
    } else {
      elements.live24hGrowth.textContent = `${growth.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})} α (${growthPercent.toFixed(2)}%)`;
      elements.live24hGrowth.className = "text-xs font-mono font-semibold px-2 py-0.5 rounded-md bg-red-500/10 text-red-400 border border-red-500/20";
    }
  }

  const stakedTAO = (parseFloat(acc.balance_staked || 0) / 1e9).toFixed(2);
  const freeTAO = (parseFloat(acc.balance_free || 0) / 1e9).toFixed(2);

  if (elements.liveStakedTAO) elements.liveStakedTAO.textContent = `${parseFloat(stakedTAO).toLocaleString()} TAO`;
  if (elements.liveFreeTAO) elements.liveFreeTAO.textContent = `${parseFloat(freeTAO).toLocaleString()} TAO`;
  if (elements.liveRank) elements.liveRank.textContent = `#${acc.rank || '--'}`;
  if (elements.liveCreatedDate) elements.liveCreatedDate.textContent = `Created: ${acc.created_on_date || 'N/A'}`;
}

// Apply Filters & Render
function applyFiltersAndRender() {
  let result = [...state.rawData];

  // Search filter
  if (state.filters.search) {
    const q = state.filters.search;
    result = result.filter(item => {
      const extrinsicId = (item.extrinsic_id || item.id || item.hash || '').toLowerCase();
      const action = (item.action || item.full_name || '').toLowerCase();
      const delegateName = (item.delegate_name || '').toLowerCase();
      const netuid = (item.netuid !== undefined ? item.netuid : '').toString();
      return extrinsicId.includes(q) || action.includes(q) || delegateName.includes(q) || netuid.includes(q);
    });
  }

  // Action Filter
  if (state.filters.action && state.filters.action.toUpperCase() !== "ALL") {
    const targetAct = state.filters.action.toUpperCase();
    const currentWallet = state.walletAddress;

    result = result.filter(item => {
      const act = (item.action || item.full_name || '').toUpperCase();
      const isAlphaTransfer = !!item.is_transfer;
      const isTaoTransfer = item.amount !== undefined && item.from !== undefined;

      if (targetAct === "BUY") {
        return !isAlphaTransfer && !isTaoTransfer && act.includes("DELEGATE") && !act.includes("UNDELEGATE");
      }
      if (targetAct === "SELL") {
        return !isAlphaTransfer && !isTaoTransfer && act.includes("UNDELEGATE");
      }
      if (targetAct === "TRANSFER_IN") {
        if (isAlphaTransfer) {
          if (item.nominator && item.nominator.ss58 === currentWallet) {
            return act.includes("DELEGATE") && !act.includes("UNDELEGATE");
          }
          if (item.transfer_address && item.transfer_address.ss58 === currentWallet) {
            return act.includes("UNDELEGATE");
          }
          return act.includes("DELEGATE") && !act.includes("UNDELEGATE");
        }
        return isTaoTransfer && item.to && item.to.ss58 === currentWallet;
      }
      if (targetAct === "TRANSFER_OUT") {
        if (isAlphaTransfer) {
          if (item.nominator && item.nominator.ss58 === currentWallet) {
            return act.includes("UNDELEGATE");
          }
          if (item.transfer_address && item.transfer_address.ss58 === currentWallet) {
            return act.includes("DELEGATE") && !act.includes("UNDELEGATE");
          }
          return act.includes("UNDELEGATE");
        }
        return isTaoTransfer && (!item.to || item.to.ss58 !== currentWallet);
      }
      return act.includes(targetAct);
    });
  }

  // Subnet Filter
  if (state.filters.subnet && state.filters.subnet.toUpperCase() !== "ALL") {
    const targetNetuid = parseInt(state.filters.subnet, 10);
    if (!isNaN(targetNetuid)) {
      result = result.filter(item => item.netuid === targetNetuid);
    }
  }

  // Delegate Filter
  if (state.filters.delegate && state.filters.delegate.toUpperCase() !== "ALL") {
    const targetDel = state.filters.delegate.toLowerCase();
    result = result.filter(item => {
      const dName = (item.delegate_name || (item.delegate ? shortenHash(item.delegate.ss58) : '')).toLowerCase();
      return dName === targetDel;
    });
  }

  // Period Date Filter
  if (state.filters.period && state.filters.period.toUpperCase() !== "ALL") {
    const now = new Date();
    let cutoff = new Date();
    if (state.filters.period.toUpperCase() === "7D") cutoff.setDate(now.getDate() - 7);
    else if (state.filters.period.toUpperCase() === "30D") cutoff.setDate(now.getDate() - 30);

    result = result.filter(item => {
      if (!item.timestamp) return true;
      const itemDate = new Date(item.timestamp);
      return itemDate >= cutoff;
    });
  }

  state.filteredData = result;
  sortAndRender();
}

// Sort & Render Table
function sortAndRender() {
  const col = state.sortColumn;
  const dir = state.sortDirection === 'asc' ? 1 : -1;

  state.filteredData.sort((a, b) => {
    let valA = a[col];
    let valB = b[col];

    if (col === 'alpha') {
      valA = parseFloat(a.alpha || 0);
      valB = parseFloat(b.alpha || 0);
    } else if (col === 'timestamp') {
      valA = new Date(a.timestamp || 0).getTime();
      valB = new Date(b.timestamp || 0).getTime();
    } else if (col === 'netuid') {
      valA = a.netuid || 0;
      valB = b.netuid || 0;
    } else if (col === 'delegate') {
      valA = (a.delegate_name || (a.delegate ? a.delegate.ss58 : '')).toLowerCase();
      valB = (b.delegate_name || (b.delegate ? b.delegate.ss58 : '')).toLowerCase();
    }

    if (valA < valB) return -1 * dir;
    if (valA > valB) return 1 * dir;
    return 0;
  });

  renderTable();
  updatePaginationControls();
}

// Queue & rate-limit retry system for fetching exact 0x Extrinsic Hashes
const hashFetchQueue = [];
let isProcessingHashQueue = false;

function queueExtrinsicHashFetch(extrinsicId, cellElement) {
  if (!extrinsicId || extrinsicId === '--') return;
  if (state.extrinsicHashCache[extrinsicId]) {
    if (cellElement) renderTxHashCell(cellElement, extrinsicId, state.extrinsicHashCache[extrinsicId]);
    return;
  }
  hashFetchQueue.push({ extrinsicId, cellElement, retries: 0 });
  processHashQueue();
}

async function processHashQueue() {
  if (isProcessingHashQueue || hashFetchQueue.length === 0) return;
  isProcessingHashQueue = true;

  while (hashFetchQueue.length > 0) {
    const item = hashFetchQueue.shift();
    const { extrinsicId, cellElement } = item;
    if (state.extrinsicHashCache[extrinsicId]) {
      if (cellElement) renderTxHashCell(cellElement, extrinsicId, state.extrinsicHashCache[extrinsicId]);
      continue;
    }

    try {
      const queryParams = new URLSearchParams({
        endpoint: "extrinsic/v1",
        apiKey: state.apiKey,
        id: extrinsicId
      });
      const res = await fetch(`/api/proxy?${queryParams.toString()}`);
      if (res.status === 429) {
        item.retries = (item.retries || 0) + 1;
        if (item.retries <= 5) {
          // Exponential backoff: 2s, 4s, 8s, 16s, 32s
          const backoff = Math.min(2000 * Math.pow(2, item.retries - 1), 32000);
          hashFetchQueue.unshift(item);
          await new Promise(r => setTimeout(r, backoff));
          continue;
        } else {
          // Give up after 5 retries
          if (cellElement) cellElement.innerHTML = `<span class="text-slate-500 font-mono text-xs">--</span>`;
          continue;
        }
      }
      if (res.ok) {
        const json = await res.json();
        if (json.data && json.data.length > 0 && json.data[0].hash) {
          const exactHash = json.data[0].hash;
          state.extrinsicHashCache[extrinsicId] = exactHash;
          if (cellElement) renderTxHashCell(cellElement, extrinsicId, exactHash);
        } else if (cellElement) {
          cellElement.innerHTML = `<span class="text-slate-500 font-mono text-xs">--</span>`;
        }
      } else if (cellElement) {
        cellElement.innerHTML = `<span class="text-slate-500 font-mono text-xs">--</span>`;
      }
    } catch (err) {
      console.warn("Error fetching extrinsic hash:", extrinsicId, err);
      if (cellElement) {
        cellElement.innerHTML = `<span class="text-slate-500 font-mono text-xs">--</span>`;
      }
    }

    // 500ms delay between calls to avoid API rate limits
    await new Promise(r => setTimeout(r, 500));
  }

  isProcessingHashQueue = false;
}

function renderTxHashCell(cellElement, extrinsicId, exactHash) {
  const shortHash = shortenHash(exactHash);
  cellElement.innerHTML = `
    <div class="flex items-center space-x-2">
      <span class="font-mono text-purple-300 text-xs bg-slate-950 px-2 py-1 rounded border border-purple-500/30 select-all" title="${exactHash}">${shortHash}</span>
      <button onclick="copyToClipboard('${exactHash}', this)" title="Copy 0x Tx Hash" class="text-purple-400 hover:text-white p-1 rounded hover:bg-slate-800 transition-colors">
        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 01-2-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"/>
        </svg>
      </button>
    </div>
  `;
}

// Render Data Table Rows
function renderTable() {
  const tbody = elements.tableBody;
  tbody.innerHTML = "";

  if (state.currentTab === "live_holdings") {
    renderLiveHoldings(tbody);
    return;
  }

  if (state.currentTab === "account_history") {
    renderAccountHistory(tbody);
    return;
  }

  if (state.currentTab === "subnet_history") {
    renderSubnetHistory(tbody);
    return;
  }

  if (!state.filteredData || state.filteredData.length === 0) {
    showOverlayMessage("No records found for current search/filter criteria.");
    return;
  }

  hideOverlayMessage();

  state.filteredData.forEach(item => {
    const tr = document.createElement('tr');
    tr.className = "hover:bg-slate-800/60 transition-colors border-b border-slate-800/40";

    // 1. Time (make it in date)
    const formattedDate = formatDate(item.timestamp);
    const relativeTime = getRelativeTime(item.timestamp);

    // 2. Action badge
    const rawAction = item.action || item.full_name || 'UNKNOWN';
    const actionBadge = getActionBadgeHTML(rawAction, item);

    // 3. Subnet badge
    const netuid = item.netuid !== undefined ? item.netuid : (item.call_args?.netuid !== undefined ? item.call_args.netuid : 'N/A');
    const subnetBadge = `<span class="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-mono font-bold bg-slate-800 text-brand-teal border border-brand-teal/20">
      SN${netuid}
    </span>`;

    // 4. Alpha Amount (Formatted with commas & USD)
    const alphaFormatted = formatAlpha(item.alpha || (item.call_args?.amountStaked ? item.call_args.amountStaked : '0'));
    const usdFormatted = item.usd ? `$${parseFloat(item.usd).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}` : null;
    
    // 5. Taostats Link (URL in second screenshot)
    const extrinsicId = item.extrinsic_id || item.id || item.hash || '';
    const taostatsUrl = `https://taostats.io/extrinsic/${extrinsicId}`;
    const urlHTML = `<div class="flex items-center space-x-2">
      <a href="${taostatsUrl}" target="_blank" rel="noopener" class="inline-flex items-center space-x-1 text-brand-teal hover:underline font-mono text-xs font-semibold group">
        <span>View on Taostats</span>
        <svg class="w-3.5 h-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"/>
        </svg>
      </a>
    </div>`;

    // Extract 0x Transaction Hash from item or query API asynchronously
    const cleanExtId = extrinsicId.replace(/[^a-zA-Z0-9]/g, '-');
    const txCellId = `tx-hash-cell-${cleanExtId}`;
    
    let rawTxHash = (item.hash && item.hash.startsWith('0x')) ? item.hash : (state.extrinsicHashCache[extrinsicId] || '');

    let txHashHTML = '';
    if (rawTxHash) {
      const txHashShort = shortenHash(rawTxHash);
      txHashHTML = `<div class="flex items-center space-x-2">
        <span class="font-mono text-purple-300 text-xs bg-slate-950 px-2 py-1 rounded border border-purple-500/30 select-all" title="${rawTxHash}">${txHashShort}</span>
        <button onclick="copyToClipboard('${rawTxHash}', this)" title="Copy 0x Tx Hash" class="text-purple-400 hover:text-white p-1 rounded hover:bg-slate-800 transition-colors">
          <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 01-2-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"/>
          </svg>
        </button>
      </div>`;
    } else {
      txHashHTML = `<div id="${txCellId}" class="flex items-center space-x-2">
        <span class="text-slate-500 font-mono text-[11px] animate-pulse">Loading 0x Hash...</span>
      </div>`;
      if (extrinsicId && extrinsicId.includes('-')) {
        setTimeout(() => {
          const cell = document.getElementById(txCellId);
          if (cell) queueExtrinsicHashFetch(extrinsicId, cell);
        }, 10);
      }
    }

    // 6. Extrinsic Hash / ID
    const hashShort = shortenHash(extrinsicId);
    const hashHTML = `<div class="flex items-center space-x-2">
      <span class="font-mono text-slate-300 text-xs bg-slate-950 px-2 py-1 rounded border border-slate-800 select-all">${hashShort}</span>
      <button onclick="copyToClipboard('${extrinsicId}', this)" title="Copy ID/Hash" class="text-slate-400 hover:text-white p-1 rounded hover:bg-slate-800 transition-colors">
        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 01-2-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"/>
        </svg>
      </button>
    </div>`;

    const delegateHTML = item.delegate_name || (item.delegate ? shortenHash(item.delegate.ss58) : (item.to ? shortenHash(item.to.ss58) : '--'));

    tr.innerHTML = `
      <td class="px-4 py-3 whitespace-nowrap">
        <div class="font-medium text-white text-xs">${formattedDate.dateStr}</div>
        <div class="text-[11px] text-slate-400 flex items-center space-x-1">
          <span>${formattedDate.timeStr}</span>
          <span class="text-slate-600">•</span>
          <span class="text-slate-400 font-mono">${relativeTime}</span>
        </div>
      </td>
      <td class="px-4 py-3 whitespace-nowrap">
        ${actionBadge}
      </td>
      <td class="px-4 py-3 whitespace-nowrap">
        ${subnetBadge}
      </td>
      <td class="px-4 py-3 whitespace-nowrap">
        <div class="text-amber-400 font-medium text-xs font-mono">${delegateHTML}</div>
      </td>
      <td class="px-4 py-3 whitespace-nowrap font-mono">
        <div class="text-white font-bold text-sm">${alphaFormatted}</div>
        ${usdFormatted ? `<div class="text-[11px] text-emerald-400 font-medium">${usdFormatted}</div>` : ''}
      </td>
      <td class="px-4 py-3 whitespace-nowrap">
        <div class="flex items-center space-x-2">
          <a href="${taostatsUrl}" target="_blank" rel="noopener" class="inline-flex items-center space-x-1 px-2 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg text-xs font-semibold text-brand-teal hover:text-white transition-all shadow-sm active:scale-95" title="View on Taostats">
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"/>
            </svg>
            <span>View</span>
          </a>
          <button onclick="copyToClipboard('${taostatsUrl}', this)" class="inline-flex items-center space-x-1 px-2 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg text-xs font-semibold text-brand-teal hover:text-white transition-all shadow-sm active:scale-95" title="Copy URL">
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 01-2-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"/>
            </svg>
            <span>Copy</span>
          </button>
        </div>
      </td>
      <td class="px-4 py-3 whitespace-nowrap">
        ${txHashHTML}
      </td>
      <td class="px-4 py-3 whitespace-nowrap">
        ${hashHTML}
      </td>
    `;

    tbody.appendChild(tr);
  });
}

// Helpers
function formatDate(isoString) {
  if (!isoString) return { dateStr: 'N/A', timeStr: '' };
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return { dateStr: isoString, timeStr: '' };

  const dateStr = d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });

  const timeStr = d.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }) + ' UTC';

  return { dateStr, timeStr };
}

function getRelativeTime(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  const diffSec = Math.floor((new Date() - d) / 1000);

  if (diffSec < 60) return `${diffSec}s ago`;
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

function formatAlpha(alphaRaoStr) {
  if (!alphaRaoStr) return '0.00 α';
  const rawNum = parseFloat(alphaRaoStr);
  if (isNaN(rawNum)) return '0.00 α';

  // Convert rao to Alpha (10^9) if value is large
  const alphaVal = rawNum > 1e6 ? rawNum / 1e9 : rawNum;
  
  return alphaVal.toLocaleString(undefined, {
    minimumFractionDigits: 5,
    maximumFractionDigits: 5
  }) + ' α';
}

function shortenHash(str) {
  if (!str) return 'N/A';
  if (str.length <= 16) return str;
  return `${str.substring(0, 8)}...${str.substring(str.length - 6)}`;
}

function getActionBadgeHTML(action, item) {
  const act = (action || '').toUpperCase();
  const currentWallet = state.walletAddress;

  // 1. Alpha Transfer (is_transfer: true in delegation/v1 API)
  if (item && item.is_transfer) {
    let isIncoming = false;

    if (item.nominator && item.nominator.ss58 === currentWallet) {
      isIncoming = act.includes('DELEGATE') && !act.includes('UNDELEGATE');
    } else if (item.transfer_address && item.transfer_address.ss58 === currentWallet) {
      isIncoming = act.includes('UNDELEGATE');
    } else {
      isIncoming = act.includes('DELEGATE') && !act.includes('UNDELEGATE');
    }

    if (isIncoming) {
      return `<span class="badge-transfer px-3 py-1 rounded-full text-xs font-bold tracking-wide inline-flex items-center space-x-1 bg-amber-500/20 text-amber-400 border border-amber-500/40">
        <span>Transfer In</span>
      </span>`;
    } else {
      return `<span class="badge-transfer px-3 py-1 rounded-full text-xs font-bold tracking-wide inline-flex items-center space-x-1 bg-red-500/20 text-red-400 border border-red-500/40">
        <span>Transfer Out</span>
      </span>`;
    }
  }

  // 2. Standard TAO Transfers (transfer/v1 API)
  if (act.includes('TRANSFER') || (item && (item.to || item.from))) {
    const isTransferIn = item && item.to && item.to.ss58 === state.walletAddress;
    if (isTransferIn) {
      return `<span class="badge-transfer px-3 py-1 rounded-full text-xs font-bold tracking-wide inline-flex items-center space-x-1 bg-amber-500/20 text-amber-400 border border-amber-500/40">
        <span>Transfer In</span>
      </span>`;
    } else {
      return `<span class="badge-transfer px-3 py-1 rounded-full text-xs font-bold tracking-wide inline-flex items-center space-x-1 bg-red-500/20 text-red-400 border border-red-500/40">
        <span>Transfer Out</span>
      </span>`;
    }
  }

  // 3. Direct Staking Actions (Buy / Sell)
  if (act.includes('UNDELEGATE') || act === 'SELL') {
    return `<span class="badge-undelegate px-3 py-1 rounded-full text-xs font-bold tracking-wide inline-flex items-center space-x-1">
      <span class="w-1.5 h-1.5 rounded-full bg-red-400"></span>
      <span>Sell</span>
    </span>`;
  } else if (act.includes('DELEGATE') || act === 'BUY') {
    return `<span class="badge-delegate px-3 py-1 rounded-full text-xs font-bold tracking-wide inline-flex items-center space-x-1">
      <span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
      <span>Buy</span>
    </span>`;
  } else {
    return `<span class="badge-extrinsic px-3 py-1 rounded-full text-xs font-bold tracking-wide uppercase inline-flex items-center space-x-1">
      <span>${action.replace('SubtensorModule.', '')}</span>
    </span>`;
  }
}

// KPI Dashboard Updates
function updateKPIs() {
  elements.statTotalItems.textContent = state.totalItems.toLocaleString();
  elements.statSubText.textContent = `Showing all ${state.rawData.length} records`;

  let grossAlphaRao = 0;
  let delegateAlphaRao = 0;
  let undelegateAlphaRao = 0;
  let totalUSD = 0;
  const subnetsSet = new Set();

  if (state.currentTab === "account_history" && state.filteredData.length > 0) {
    // For daily balances, it makes no sense to sum the column. Just show the most recent snapshot.
    const latest = state.filteredData[0];
    const grossTokens = parseFloat(latest.balance_total || 0) / 1e9;
    const stakedTokens = parseFloat(latest.balance_staked || latest.balance_staked_alpha_as_tao || 0) / 1e9;
    const freeTokens = parseFloat(latest.balance_free || 0) / 1e9;
    
    const dateOnlyStr = latest.timestamp.split('T')[0];
    const price = state.coinPriceCache[`bittensor_${dateOnlyStr}`] || state.coinPriceCache['bittensor'] || 0;
    totalUSD = grossTokens * price;

    elements.statTotalAlpha.textContent = grossTokens.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 4}) + " TAO";
    
    const alphaSubElement = document.getElementById('statAlphaSubText');
    if (alphaSubElement) {
      alphaSubElement.innerHTML = `Staked: <span class="text-brand-teal font-bold">${stakedTokens.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})} TAO</span> | Free: ${freeTokens.toLocaleString(undefined, {maximumFractionDigits: 2})} TAO`;
    }

    elements.statTotalUSD.textContent = price > 0 ? `$${totalUSD.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}` : 'Loading...';
    elements.statSubnetsCount.textContent = "--";
    return;
  }

  state.filteredData.forEach(item => {
    const val = parseFloat(item.alpha) || 0;
    const act = (item.action || item.full_name || '').toUpperCase();

    if (val > 0) {
      grossAlphaRao += val;
      if (act.includes('UNDELEGATE') || act === 'SELL') {
        undelegateAlphaRao += val;
      } else {
        delegateAlphaRao += val;
      }
    }

    if (item.usd) {
      totalUSD += parseFloat(item.usd) || 0;
    }
    if (item.netuid !== undefined) {
      subnetsSet.add(item.netuid);
    }
  });

  const grossTokens = grossAlphaRao / 1e9;
  const delegateTokens = delegateAlphaRao / 1e9;
  const undelegateTokens = undelegateAlphaRao / 1e9;
  const netTokens = delegateTokens - undelegateTokens;

  elements.statTotalAlpha.textContent = grossTokens.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 4}) + " α";
  
  const alphaSubElement = document.getElementById('statAlphaSubText');
  if (alphaSubElement) {
    alphaSubElement.innerHTML = `Net: <span class="text-brand-teal font-bold">${netTokens.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})} α</span> (Buy: ${delegateTokens.toLocaleString(undefined, {maximumFractionDigits: 0})} / Sell: ${undelegateTokens.toLocaleString(undefined, {maximumFractionDigits: 0})})`;
  }

  elements.statTotalUSD.textContent = `$${totalUSD.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
  elements.statSubnetsCount.textContent = subnetsSet.size > 0 ? subnetsSet.size.toString() : "--";
}

// Subnet Dropdown Populate
function populateSubnetDropdown(data) {
  const select = elements.subnetFilterSelect;
  const currentVal = select.value;
  select.innerHTML = `<option value="ALL">All Subnets</option>`;

  const subnets = new Set();
  data.forEach(item => {
    if (item.netuid !== undefined) subnets.add(item.netuid);
  });

  Array.from(subnets).sort((a, b) => a - b).forEach(netuid => {
    const opt = document.createElement('option');
    opt.value = netuid;
    opt.textContent = `Subnet ${netuid} (SN${netuid})`;
    select.appendChild(opt);
  });

  select.value = currentVal;
}

// Delegate Dropdown Populate
function populateDelegateDropdown(data) {
  const select = elements.delegateFilterSelect;
  if (!select) return;
  const currentVal = select.value;
  select.innerHTML = `<option value="ALL">All Delegates</option>`;

  const delegates = new Set();
  data.forEach(item => {
    const dName = item.delegate_name || (item.delegate ? shortenHash(item.delegate.ss58) : null);
    if (dName) delegates.add(dName);
  });

  Array.from(delegates).sort().forEach(dName => {
    const opt = document.createElement('option');
    opt.value = dName;
    opt.textContent = dName;
    select.appendChild(opt);
  });

  select.value = currentVal;
}

// Pagination Controls Update
function updatePaginationControls() {
  const start = state.filteredData.length === 0 ? 0 : ((state.currentPage - 1) * state.limit) + 1;
  const end = Math.min(state.currentPage * state.limit, state.totalItems);

  elements.pageStart.textContent = start;
  elements.pageEnd.textContent = end;
  elements.totalItemsCount.textContent = state.totalItems;

  elements.prevPageBtn.disabled = state.currentPage <= 1;
  elements.nextPageBtn.disabled = state.currentPage >= state.totalPages;

  // Render page number indicators
  const pageContainer = elements.pageNumbers;
  pageContainer.innerHTML = "";
  
  for (let i = 1; i <= Math.min(state.totalPages, 5); i++) {
    const pBtn = document.createElement('button');
    pBtn.className = `w-7 h-7 rounded-lg text-xs font-medium flex items-center justify-center transition-all ${i === state.currentPage ? 'bg-brand-teal text-black font-bold shadow' : 'bg-slate-800 text-slate-400 hover:text-white'}`;
    pBtn.textContent = i;
    pBtn.onclick = () => {
      state.currentPage = i;
      fetchData();
    };
    pageContainer.appendChild(pBtn);
  }
}

// Overlay Messages
function showOverlayMessage(msg) {
  elements.overlayMessage.textContent = msg;
  elements.tableOverlay.classList.remove('hidden');
}

function hideOverlayMessage() {
  elements.tableOverlay.classList.add('hidden');
}

function setLoadingState(loading) {
  if (loading) {
    elements.fetchBtn.disabled = true;
    elements.fetchBtnText.textContent = "Retrieving...";
    elements.fetchBtnIcon.classList.add('hidden');
    elements.fetchSpinner.classList.remove('hidden');
    showOverlayMessage("Fetching data from Taostats API...");
  } else {
    elements.fetchBtn.disabled = false;
    elements.fetchBtnText.textContent = "Retrieve Data";
    elements.fetchBtnIcon.classList.remove('hidden');
    elements.fetchSpinner.classList.add('hidden');
  }
}

// Clipboard Helper
window.copyToClipboard = function(text, btnElement) {
  navigator.clipboard.writeText(text).then(() => {
    const originalHTML = btnElement.innerHTML;
    btnElement.innerHTML = `<svg class="w-3.5 h-3.5 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"/></svg><span class="text-emerald-400 font-bold">Copied!</span>`;
    btnElement.classList.add('bg-emerald-950/50', 'border-emerald-500/50');
    setTimeout(() => {
      btnElement.innerHTML = originalHTML;
      btnElement.classList.remove('bg-emerald-950/50', 'border-emerald-500/50');
    }, 1800);
  }).catch(err => {
    console.error('Failed to copy to clipboard:', err);
  });
};

// Export to CSV
function exportToCSV() {
  if (!state.filteredData || state.filteredData.length === 0) {
    alert("No data available to export.");
    return;
  }

  let headers = [];
  let rows = [];

  if (state.currentTab === "account_history") {
    headers = ["Date", "Time (UTC)", "Action", "Subnet", "Total TAO", "Staked TAO", "Free TAO", "Total USD", "Taostats Link"];
    rows = state.filteredData.map(item => {
      const formatted = formatDate(item.timestamp);
      const action = "Daily Closing Balance";
      const netuid = item.network || 'finney';
      const totalTaoVal = (parseFloat(item.balance_total || 0) / 1e9);
      const stakedTaoVal = (parseFloat(item.balance_staked || item.balance_staked_alpha_as_tao || 0) / 1e9);
      const freeTaoVal = (parseFloat(item.balance_free || 0) / 1e9);
      
      const dateOnlyStr = item.timestamp.split('T')[0];
      const price = state.coinPriceCache[`bittensor_${dateOnlyStr}`] || 0;
      const usdValue = totalTaoVal * price;

      const url = item.block_number ? `https://taostats.io/block/${item.block_number}` : '';

      return [
        `"${formatted.dateStr}"`,
        `"${formatted.timeStr}"`,
        `"${action}"`,
        `"${netuid}"`,
        `"${totalTaoVal.toFixed(4)}"`,
        `"${stakedTaoVal.toFixed(4)}"`,
        `"${freeTaoVal.toFixed(4)}"`,
        `"${usdValue.toFixed(2)}"`,
        `"${url}"`
      ];
    });
  } else {
    headers = ["Time (UTC)", "Action", "Subnet (NetUID)", "Alpha Tokens", "USD Value", "Taostats Link", "Transaction Hash", "Extrinsic ID"];
    rows = state.filteredData.map(item => {
      const formatted = formatDate(item.timestamp);
      const timeStr = `${formatted.dateStr} ${formatted.timeStr}`;
      const action = item.action || item.full_name || 'UNKNOWN';
      const netuid = item.netuid !== undefined ? item.netuid : '';
      const alphaVal = item.alpha ? (parseFloat(item.alpha) / 1e9).toFixed(5) : '0';
      const usdVal = item.usd ? item.usd : '0';
      const extId = item.extrinsic_id || item.id || item.hash || '';
      const url = `https://taostats.io/extrinsic/${extId}`;
      const txHash = state.extrinsicHashCache[extId] || '';

      return [
        `"${timeStr}"`,
        `"${action}"`,
        `"${netuid}"`,
        `"${alphaVal}"`,
        `"${usdVal}"`,
        `"${url}"`,
        `"${txHash}"`,
        `"${extId}"`
      ];
    });
  }

  const csvContent = headers.join(",") + "\n" + rows.map(e => e.join(",")).join("\n");
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", `taostats_data_${state.walletAddress.substring(0, 8)}_${Date.now()}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// Export to JSON
function exportToJSON() {
  if (!state.filteredData || state.filteredData.length === 0) {
    alert("No data available to export.");
    return;
  }

  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(state.filteredData, null, 2));
  const link = document.createElement("a");
  link.setAttribute("href", dataStr);
  link.setAttribute("download", `taostats_data_${state.walletAddress.substring(0, 8)}_${Date.now()}.json`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// Timeline Chart Initialization
function initChart() {
  const ctx = document.getElementById('timelineChart').getContext('2d');
  state.chart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: [],
      datasets: [{
        label: 'Alpha Volume (α)',
        data: [],
        borderColor: '#00DBBC',
        backgroundColor: 'rgba(0, 219, 188, 0.08)',
        borderWidth: 2,
        fill: true,
        tension: 0.3,
        pointBackgroundColor: '#00DBBC',
        pointRadius: 4,
        pointHoverRadius: 6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: false
        },
        tooltip: {
          mode: 'index',
          intersect: false,
          backgroundColor: '#0F172A',
          titleColor: '#FFFFFF',
          bodyColor: '#00DBBC',
          borderColor: '#1E293B',
          borderWidth: 1
        }
      },
      scales: {
        x: {
          grid: {
            color: 'rgba(255, 255, 255, 0.05)'
          },
          ticks: {
            color: '#94A3B8',
            font: { size: 10 }
          }
        },
        y: {
          grid: {
            color: 'rgba(255, 255, 255, 0.05)'
          },
          ticks: {
            color: '#94A3B8',
            font: { size: 10 }
          }
        }
      }
    }
  });
}

function updateChart() {
  if (!state.chart || !state.filteredData || state.filteredData.length === 0) return;

  const dateMap = {};

  if (state.currentTab === "account_history") {
    state.filteredData.forEach(item => {
      if (item.timestamp) {
        const dateStr = item.timestamp.split('T')[0];
        const taoVal = item.balance_total ? (parseFloat(item.balance_total) / 1e9) : 0;
        dateMap[dateStr] = taoVal;
      }
    });
  } else {
    state.filteredData.forEach(item => {
      if (item.timestamp) {
        const dateStr = item.timestamp.split('T')[0];
        const alphaVal = item.alpha ? (parseFloat(item.alpha) / 1e9) : 0;
        dateMap[dateStr] = (dateMap[dateStr] || 0) + alphaVal;
      }
    });
  }

  const sortedDates = Object.keys(dateMap).sort();
  const volumes = sortedDates.map(d => dateMap[d]);

  state.chart.data.labels = sortedDates.map(d => {
    const parts = d.split('-');
    return `${parts[1]}/${parts[2]}`;
  });
  state.chart.data.datasets[0].data = volumes;
  state.chart.update();
}

function renderLiveHoldings(tbody) {
  if (!state.liveAccount || !state.liveAccount.alpha_balances || state.liveAccount.alpha_balances.length === 0) {
    showOverlayMessage("No live on-chain holdings found for this wallet address.");
    return;
  }

  hideOverlayMessage();

  const holdings = state.liveAccount.alpha_balances;
  const history24h = state.liveAccount.alpha_balances_24hr_ago || [];

  holdings.forEach(item => {
    const tr = document.createElement('tr');
    tr.className = "hover:bg-slate-800/60 transition-colors border-b border-slate-800/40";

    const alphaVal = (parseFloat(item.balance) || 0) / 1e9;
    const taoVal = (parseFloat(item.balance_as_tao) || 0) / 1e9;

    const match24h = history24h.find(h => h.hotkey === item.hotkey && h.netuid === item.netuid);
    const alpha24h = match24h ? (parseFloat(match24h.balance) || 0) / 1e9 : alphaVal;
    const diff = alphaVal - alpha24h;

    let delegateName = "Subnet Validator";
    if (item.hotkey === "5FWB5CFZQB4FcmekEXrXtoGgjFt37HGQk27JzWKkRzqWjkg5") delegateName = "DSV Vali";
    else if (item.hotkey === "5HQEtKgqcnZx61JzEbapWtN2a5gUb4cuPLDwoDCXaBRxJgey") delegateName = "TAO.com";
    else delegateName = shortenHash(item.hotkey);

    const validatorUrl = `https://taostats.io/validator/${item.hotkey}`;

    tr.innerHTML = `
      <td class="px-6 py-4 whitespace-nowrap font-medium text-white text-xs">
        <div class="flex items-center space-x-1.5">
          <span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
          <span class="font-bold text-emerald-400">ACTIVE STAKE</span>
        </div>
        <div class="text-[11px] text-slate-400 mt-0.5">Live On-Chain Position</div>
      </td>
      <td class="px-6 py-4 whitespace-nowrap">
        <div class="font-bold text-white text-xs">${delegateName}</div>
        <div class="text-[10px] text-slate-500 font-mono">${shortenHash(item.hotkey)}</div>
      </td>
      <td class="px-6 py-4 whitespace-nowrap">
        <span class="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-mono font-bold bg-slate-800 text-brand-teal border border-brand-teal/20">
          SN${item.netuid}
        </span>
      </td>
      <td class="px-6 py-4 whitespace-nowrap font-mono">
        <div class="text-brand-teal font-extrabold text-sm">${alphaVal.toLocaleString(undefined, {minimumFractionDigits: 4, maximumFractionDigits: 4})} α</div>
        <div class="text-[11px] text-slate-300 font-medium">${taoVal.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})} TAO</div>
        ${diff > 0 ? `<div class="text-[10px] text-emerald-400 font-semibold">+${diff.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})} α (24h gain)</div>` : ''}
      </td>
      <td class="px-6 py-4 whitespace-nowrap">
        <a href="${validatorUrl}" target="_blank" rel="noopener" class="inline-flex items-center space-x-1 text-brand-teal hover:underline font-mono text-xs font-semibold group">
          <span>View Validator</span>
          <svg class="w-3.5 h-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"/>
          </svg>
        </a>
      </td>
      <td class="px-6 py-4 whitespace-nowrap">
        <button onclick="copyToClipboard('${validatorUrl}', this)" class="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg text-xs font-semibold text-brand-teal hover:text-white transition-all flex items-center space-x-1.5 shadow-sm active:scale-95">
          <svg class="w-3.5 h-3.5 text-brand-teal" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 01-2-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"/>
          </svg>
          <span>Copy URL</span>
        </button>
      </td>
      <td class="px-6 py-4 whitespace-nowrap font-mono text-xs text-slate-400">
        ${shortenHash(item.hotkey)}
      </td>
    `;

    tbody.appendChild(tr);
  });
}

function renderAccountHistory(tbody) {
  if (!state.filteredData || state.filteredData.length === 0) {
    showOverlayMessage("No daily total balance history records found for this wallet address.");
    return;
  }

  hideOverlayMessage();

  state.filteredData.forEach((item, idx) => {
    const tr = document.createElement('tr');
    tr.className = "hover:bg-slate-800/60 transition-colors border-b border-slate-800/40";

    const formattedDate = formatDate(item.timestamp);
    const relativeTime = getRelativeTime(item.timestamp);

    const totalTaoVal = (parseFloat(item.balance_total || 0) / 1e9);
    const totalTaoStr = totalTaoVal.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 4}) + " TAO";

    const stakedTaoVal = (parseFloat(item.balance_staked || item.balance_staked_alpha_as_tao || 0) / 1e9);
    const stakedTaoStr = stakedTaoVal.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 4}) + " TAO";

    const freeTaoVal = (parseFloat(item.balance_free || 0) / 1e9);
    const freeTaoStr = freeTaoVal.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 4}) + " TAO";

    const rankStr = item.rank ? `#${item.rank}` : '--';
    const blockNum = item.block_number ? `#${item.block_number.toLocaleString()}` : '--';
    const blockUrl = item.block_number ? `https://taostats.io/block/${item.block_number}` : '#';

    // Calculate 24h change compared to previous snapshot
    let changeHTML = '';
    const nextItem = state.filteredData[idx + 1];
    if (nextItem && nextItem.balance_total) {
      const prevTao = (parseFloat(nextItem.balance_total) / 1e9);
      const diff = totalTaoVal - prevTao;
      const pct = prevTao > 0 ? (diff / prevTao) * 100 : 0;
      if (diff >= 0) {
        changeHTML = `<span class="text-[10px] font-mono font-bold text-emerald-400 ml-2 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">+${diff.toFixed(2)} TAO (+${pct.toFixed(2)}%)</span>`;
      } else {
        changeHTML = `<span class="text-[10px] font-mono font-bold text-red-400 ml-2 bg-red-500/10 px-1.5 py-0.5 rounded border border-red-500/20">${diff.toFixed(2)} TAO (${pct.toFixed(2)}%)</span>`;
      }
    }

    // Calculate Total USD from historical CoinGecko price cache
    const dateOnlyStr = item.timestamp.split('T')[0];
    const price = state.coinPriceCache[`bittensor_${dateOnlyStr}`] || 0;
    const usdValue = totalTaoVal * price;
    const usdStr = price > 0 ? `$${usdValue.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}` : '<span class="text-slate-500 font-normal">Loading...</span>';

    tr.innerHTML = `
      <td class="px-6 py-4 whitespace-nowrap">
        <div class="font-bold text-white text-xs">${formattedDate.dateStr}</div>
        <div class="text-[11px] text-slate-400 font-mono">${formattedDate.timeStr} • ${relativeTime}</div>
      </td>
      <td class="px-6 py-4 whitespace-nowrap">
        <span class="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-sky-500/15 text-sky-400 border border-sky-500/30">
          <span class="w-1.5 h-1.5 rounded-full bg-sky-400 mr-1.5 animate-pulse"></span>
          <span>Daily Closing Balance</span>
        </span>
      </td>
      <td class="px-6 py-4 whitespace-nowrap">
        <span class="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-mono font-bold bg-slate-800 text-brand-teal border border-brand-teal/20">
          ${item.network || 'finney'}
        </span>
      </td>
      <td class="px-6 py-4 whitespace-nowrap font-mono text-xs font-bold text-emerald-400">
        ${rankStr}
      </td>
      <td class="px-6 py-4 whitespace-nowrap font-mono">
        <div class="text-brand-teal font-extrabold text-sm flex items-center">
          <span>${totalTaoStr}</span>
          ${changeHTML}
        </div>
        <div class="text-[11px] text-slate-400 mt-0.5">Staked: <span class="text-slate-200 font-semibold">${stakedTaoStr}</span> • Free: <span class="text-slate-200 font-semibold">${freeTaoStr}</span></div>
      </td>
      <td class="px-6 py-4 whitespace-nowrap font-mono font-bold text-sm text-emerald-400">
        ${usdStr}
      </td>
      <td class="px-6 py-4 whitespace-nowrap">
        <div class="flex items-center space-x-2">
          <a href="${blockUrl}" target="_blank" rel="noopener" class="inline-flex items-center space-x-1 text-brand-teal hover:underline font-mono text-xs font-semibold group">
            <span>View Block</span>
            <svg class="w-3.5 h-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"/>
            </svg>
          </a>
          <button onclick="copyToClipboard('${blockUrl}', this)" class="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg text-xs font-semibold text-brand-teal hover:text-white transition-all flex items-center space-x-1.5 shadow-sm active:scale-95" title="Copy URL">
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 01-2-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"/>
            </svg>
          </button>
        </div>
      </td>
      <td class="px-6 py-4 whitespace-nowrap text-slate-600 font-mono text-xs text-center">
        --
      </td>
      <td class="px-6 py-4 whitespace-nowrap text-slate-600 font-mono text-xs text-center">
        --
      </td>
      <td class="px-6 py-4 whitespace-nowrap font-mono text-xs text-slate-300">
        <span class="bg-slate-950 px-2 py-1 rounded border border-slate-800">${blockNum}</span>
      </td>
    `;

    tbody.appendChild(tr);
  });
}

function renderSubnetHistory(tbody) {
  if (!state.rawData || state.rawData.length === 0) {
    showOverlayMessage("No subnet daily balance history records found for this wallet address.");
    return;
  }

  // 1. Sort raw delegation items chronologically (oldest first)
  const itemsSorted = [...state.rawData].sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

  // 2. Track cumulative subnet alpha balances day by day
  const runningSubnet = {};
  const dailySnapshotsMap = {};

  itemsSorted.forEach(item => {
    const dateStr = item.timestamp.split('T')[0];
    const netuid = item.netuid !== undefined ? item.netuid : 0;
    const action = (item.action || '').toUpperCase();
    const isTransfer = !!item.is_transfer;
    
    const alphaRaw = (parseFloat(item.alpha || 0) / 1e9);
    const usdVal = parseFloat(item.usd || 0);
    const delegateName = item.delegate_name || (item.delegate ? shortenHash(item.delegate.ss58) : 'Validator');
    const delegateSs58 = item.delegate ? item.delegate.ss58 : '';

    if (!runningSubnet[netuid]) {
      runningSubnet[netuid] = { alpha: 0, usd: 0, delegate: delegateName, hotkey: delegateSs58 };
    }

    // Determine direction
    const isIncoming = action === 'DELEGATE' || (isTransfer && item.transfer_address?.ss58 === state.walletAddress);
    if (isIncoming) {
      runningSubnet[netuid].alpha += alphaRaw;
    } else {
      runningSubnet[netuid].alpha = Math.max(0, runningSubnet[netuid].alpha - alphaRaw);
    }
    runningSubnet[netuid].usd = usdVal;
    runningSubnet[netuid].delegate = delegateName;
    if (delegateSs58) runningSubnet[netuid].hotkey = delegateSs58;

    if (!dailySnapshotsMap[dateStr]) {
      dailySnapshotsMap[dateStr] = {};
    }

    dailySnapshotsMap[dateStr][netuid] = {
      netuid: netuid,
      dateStr: dateStr,
      timestamp: item.timestamp,
      closingAlpha: runningSubnet[netuid].alpha,
      closingUsd: runningSubnet[netuid].usd,
      delegateName: runningSubnet[netuid].delegate,
      hotkey: runningSubnet[netuid].hotkey
    };
  });

  // Flatten into rows sorted by date (newest first)
  const rows = [];
  const dates = Object.keys(dailySnapshotsMap).sort().reverse();
  dates.forEach(d => {
    const subnets = dailySnapshotsMap[d];
    Object.values(subnets).forEach(snData => {
      rows.push(snData);
    });
  });

  // Apply Subnet filter dropdown if selected
  let filteredRows = rows;
  if (state.filters.subnet && state.filters.subnet.toUpperCase() !== 'ALL') {
    filteredRows = filteredRows.filter(r => r.netuid.toString() === state.filters.subnet);
  }

  // Apply Delegate filter dropdown if selected
  if (state.filters.delegate && state.filters.delegate.toUpperCase() !== 'ALL') {
    const targetDel = state.filters.delegate.toLowerCase();
    filteredRows = filteredRows.filter(r => (r.delegateName || '').toLowerCase() === targetDel);
  }

  // Apply Period filter dropdown if selected
  if (state.filters.period && state.filters.period.toUpperCase() !== 'ALL') {
    const now = new Date();
    let cutoff = new Date();
    if (state.filters.period.toUpperCase() === "7D") cutoff.setDate(now.getDate() - 7);
    else if (state.filters.period.toUpperCase() === "30D") cutoff.setDate(now.getDate() - 30);

    filteredRows = filteredRows.filter(r => {
      if (!r.timestamp) return true;
      const itemDate = new Date(r.timestamp);
      return itemDate >= cutoff;
    });
  }

  if (filteredRows.length === 0) {
    showOverlayMessage("No subnet daily closing balance records found for current criteria.");
    return;
  }

  hideOverlayMessage();

  filteredRows.forEach(item => {
    const tr = document.createElement('tr');
    tr.className = "hover:bg-slate-800/60 transition-colors border-b border-slate-800/40";

    const formattedDate = formatDate(item.timestamp);
    const relativeTime = getRelativeTime(item.timestamp);

    const subnetBadge = `<span class="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-mono font-bold bg-purple-500/15 text-purple-300 border border-purple-500/30">
      SN${item.netuid}
    </span>`;

    const alphaStr = item.closingAlpha.toLocaleString(undefined, {minimumFractionDigits: 4, maximumFractionDigits: 4}) + " α";
    const usdStr = item.closingUsd > 0 ? `$${item.closingUsd.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})} USD` : null;

    const validatorUrl = item.hotkey ? `https://taostats.io/validator/${item.hotkey}` : `https://taostats.io/subnet/${item.netuid}`;

    tr.innerHTML = `
      <td class="px-6 py-4 whitespace-nowrap">
        <div class="font-bold text-white text-xs">${formattedDate.dateStr}</div>
        <div class="text-[11px] text-slate-400 font-mono">${formattedDate.timeStr} • ${relativeTime}</div>
      </td>
      <td class="px-6 py-4 whitespace-nowrap">
        <span class="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-purple-500/15 text-purple-300 border border-purple-500/30">
          <span class="w-1.5 h-1.5 rounded-full bg-purple-400 mr-1.5 animate-pulse"></span>
          <span>Daily Closing Position</span>
        </span>
      </td>
      <td class="px-6 py-4 whitespace-nowrap">
        ${subnetBadge}
      </td>
      <td class="px-6 py-4 whitespace-nowrap">
        <div class="text-amber-400 font-medium text-xs font-mono">${item.delegateName}</div>
      </td>
      <td class="px-6 py-4 whitespace-nowrap font-mono">
        <div class="text-purple-300 font-extrabold text-sm">${alphaStr}</div>
        ${usdStr ? `<div class="text-[11px] text-emerald-400 font-medium">${usdStr}</div>` : ''}
      </td>
      <td class="px-6 py-4 whitespace-nowrap">
        <a href="${validatorUrl}" target="_blank" rel="noopener" class="inline-flex items-center space-x-1 text-brand-teal hover:underline font-mono text-xs font-semibold group">
          <span>View Subnet / Validator</span>
          <svg class="w-3.5 h-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"/>
          </svg>
        </a>
      </td>
      <td class="px-6 py-4 whitespace-nowrap">
        <button onclick="copyToClipboard('${validatorUrl}', this)" class="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg text-xs font-semibold text-brand-teal hover:text-white transition-all flex items-center space-x-1.5 shadow-sm active:scale-95">
          <svg class="w-3.5 h-3.5 text-brand-teal" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 01-2-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"/>
          </svg>
          <span>Copy URL</span>
        </button>
      </td>
      <td class="px-6 py-4 whitespace-nowrap font-mono text-xs text-slate-300">
        <span class="bg-slate-950 px-2 py-1 rounded border border-slate-800">SN${item.netuid} Snapshot</span>
      </td>
    `;

    tbody.appendChild(tr);
  });
}


// Coin Price Retriever & Asset Valuation Engine
// ==========================================

async function prefetchYearlyTaoPrice() {
  try {
    // 1. Try to load from localStorage first
    const cachedStr = localStorage.getItem('taostats_yearly_prices');
    if (cachedStr) {
      const cachedData = JSON.parse(cachedStr);
      const priceKeys = Object.keys(cachedData.prices || {});
      const hasPrices = priceKeys.length > 30;
      
      if (hasPrices && cachedData.timestamp && (Date.now() - cachedData.timestamp < 3600000)) {
        Object.assign(state.coinPriceCache, cachedData.prices);
        console.log(`[PriceFetch] Loaded ${priceKeys.length} prices from localStorage cache`);
        return; 
      } else if (hasPrices) {
        Object.assign(state.coinPriceCache, cachedData.prices);
        console.log(`[PriceFetch] Loaded ${priceKeys.length} stale prices as fallback, will refresh`);
      } else {
        localStorage.removeItem('taostats_yearly_prices');
      }
    }

    // 2. Use CoinGecko API for historical TAO prices
    console.log('[PriceFetch] Fetching from CoinGecko API...');
    const url = `https://api.coingecko.com/api/v3/coins/bittensor/market_chart?vs_currency=usd&days=365&interval=daily&x_cg_demo_api_key=${state.coinGeckoApiKey}`;
    const res = await fetch(url);
    
    if (res.ok) {
      const data = await res.json();
      if (data && data.prices && data.prices.length > 0) {
        console.log(`[PriceFetch] CoinGecko returned ${data.prices.length} candles`);
        const newPrices = {};
        data.prices.forEach(candle => {
           const d = new Date(Number(candle[0]));
           const dateStr = d.toISOString().split('T')[0];
           const price = parseFloat(candle[1]);
           newPrices[`bittensor_${dateStr}`] = price;
           state.coinPriceCache[`bittensor_${dateStr}`] = price;
        });
        
        localStorage.setItem('taostats_yearly_prices', JSON.stringify({
          timestamp: Date.now(),
          prices: newPrices
        }));
      }
    } else {
      console.error('CoinGecko API Error:', res.status);
    }
  } catch(e) {
    console.error('Failed to prefetch yearly TAO prices:', e);
  }
}

async function initCoinGeckoMap() {
  try {
    const res = await fetch('subnet_coingecko_map.json');
    if (res.ok) {
      state.subnetCoinGeckoMap = await res.json();
      console.log('Loaded CoinGecko subnet map entries:', Object.keys(state.subnetCoinGeckoMap).length);
    }
  } catch (e) {
    console.warn('Could not load subnet_coingecko_map.json:', e);
  }
}

function setupCoinPriceRetriever() {
  const dateInput = document.getElementById('cprDatePicker');
  if (dateInput) {
    const today = new Date().toISOString().split('T')[0];
    dateInput.value = today;
  }

  document.querySelectorAll('.cpr-preset-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const preset = e.currentTarget.getAttribute('data-cpr-preset');
      const now = new Date();
      if (preset === 'yesterday') now.setDate(now.getDate() - 1);
      else if (preset === '7d') now.setDate(now.getDate() - 7);
      else if (preset === '30d') now.setDate(now.getDate() - 30);
      
      const dateStr = now.toISOString().split('T')[0];
      if (dateInput) dateInput.value = dateStr;
      renderCoinPriceRetriever();
    });
  });

  const cprFetchBtn = document.getElementById('cprFetchBtn');
  if (cprFetchBtn) {
    cprFetchBtn.addEventListener('click', () => {
      renderCoinPriceRetriever();
    });
  }

  const cprExportCsvBtn = document.getElementById('cprExportCsvBtn');
  if (cprExportCsvBtn) {
    cprExportCsvBtn.addEventListener('click', () => {
      exportCprToCSV();
    });
  }
}

async function fetchHistoricalCoinPrice(coinId, dateStr) {
  if (!coinId) coinId = 'bittensor';
  const cacheKey = `${coinId}_${dateStr}`;
  if (state.coinPriceCache[cacheKey] !== undefined) {
    return state.coinPriceCache[cacheKey];
  }

  const d = new Date(dateStr + 'T00:00:00Z');
  if (isNaN(d.getTime())) return 0;

  try {
    let avgPrice = 0;
    const fromTs = Math.floor(d.getTime() / 1000);
    const toTs = fromTs + 86400;
    const url = `https://api.coingecko.com/api/v3/coins/${coinId}/market_chart/range?vs_currency=usd&from=${fromTs}&to=${toTs}&x_cg_demo_api_key=${state.coinGeckoApiKey}`;
    const res = await fetch(url);
    if (res.ok) {
      const data = await res.json();
      if (data.prices && data.prices.length > 0) {
        const sum = data.prices.reduce((a, b) => a + b[1], 0);
        avgPrice = sum / data.prices.length;
      }
    }
    
    if (avgPrice > 0) {
      state.coinPriceCache[cacheKey] = avgPrice;
      return avgPrice;
    }
  } catch(e) {}
  
  state.coinPriceCache[cacheKey] = 0;
  return 0;
}

async function fetchDtaoPools() {
  if (state.dtaoPoolsCache) return state.dtaoPoolsCache;
  try {
    const url = `/api/proxy?endpoint=dtao%2Fpool%2Fv1&apiKey=${encodeURIComponent(state.apiKey)}`;
    const res = await fetch(url);
    if (res.ok) {
      const data = await res.json();
      const pools = data.data || [];
      const poolMap = {};
      pools.forEach(p => {
        if (p.netuid !== undefined) {
          poolMap[p.netuid] = p;
        }
      });
      state.dtaoPoolsCache = poolMap;
      return poolMap;
    }
  } catch (err) {}
  return {};
}

window.triggerCprRender = function(e) {
  if (e) e.preventDefault();
  renderCoinPriceRetriever();
};

window.applyCprPreset = function(preset) {
  const dateInput = document.getElementById('cprDatePicker');
  const now = new Date();
  if (preset === 'yesterday') now.setDate(now.getDate() - 1);
  else if (preset === '7d') now.setDate(now.getDate() - 7);
  else if (preset === '30d') now.setDate(now.getDate() - 30);
  
  const dateStr = now.toISOString().split('T')[0];
  if (dateInput) dateInput.value = dateStr;
  renderCoinPriceRetriever();
};

async function renderCoinPriceRetriever() {
  const tbody = document.getElementById('cprTableBody');
  const dateInput = document.getElementById('cprDatePicker');
  const spinner = document.getElementById('cprSpinner');
  const icon = document.getElementById('cprBtnIcon');

  const cprWalletAddr = document.getElementById('cprActiveWalletAddr');
  const cprWalletNick = document.getElementById('cprActiveWalletNickname');

  if (cprWalletAddr) cprWalletAddr.innerText = state.walletAddress || 'No Wallet Selected';
  if (cprWalletNick) {
    const saved = (state.savedWallets || []).find(w => w.address === state.walletAddress);
    if (saved) {
      cprWalletNick.innerText = saved.label;
      cprWalletNick.classList.remove('hidden');
    } else {
      cprWalletNick.classList.add('hidden');
    }
  }

  if (!tbody || !dateInput) return;

  const dateStr = dateInput.value || new Date().toISOString().split('T')[0];
  const targetDateObj = new Date(dateStr + 'T23:59:59Z');

  if (spinner) spinner.classList.remove('hidden');
  if (icon) icon.classList.add('hidden');

  tbody.innerHTML = `
    <tr>
      <td colspan="8" class="px-6 py-12 text-center text-slate-400">
        <svg class="w-6 h-6 animate-spin text-brand-teal inline-block mb-2" fill="none" viewBox="0 0 24 24">
          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
          <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
        </svg>
        <div>Querying CoinGecko & Bittensor dTAO pool prices for ${dateStr}...</div>
      </td>
    </tr>
  `;

  // Calculate holdings on targetDateObj from delegation data
  const subnetAlphaHoldings = {};
  
  if (state.rawData && state.rawData.length > 0 && state.rawData[0].alpha !== undefined) {
    // Filter transactions up to targetDateObj
    const pastTxList = state.rawData.filter(item => {
      if (!item.timestamp) return false;
      return new Date(item.timestamp).getTime() <= targetDateObj.getTime();
    }).sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

    pastTxList.forEach(item => {
      const netuid = item.netuid !== undefined ? item.netuid : (item.subnet_id || 0);
      const assetKey = `SN${netuid}`;
      if (!subnetAlphaHoldings[assetKey]) subnetAlphaHoldings[assetKey] = 0;

      const rawAmount = item.alpha ? parseFloat(item.alpha) / 1e9 : 0;
      const act = (item.action || item.full_name || '').toUpperCase();

      if (act.includes('DELEGATE') || act.includes('BUY') || act.includes('TRANSFER IN') || act.includes('RECEIVE')) {
        subnetAlphaHoldings[assetKey] += rawAmount;
      } else if (act.includes('UNDELEGATE') || act.includes('SELL') || act.includes('TRANSFER OUT') || act.includes('SEND')) {
        subnetAlphaHoldings[assetKey] = Math.max(0, subnetAlphaHoldings[assetKey] - rawAmount);
      }
    });
  }

  // Also include Free Coldkey TAO balance if available
  let coldkeyTaoBalance = 0;
  if (state.liveAccount) {
    coldkeyTaoBalance = (parseFloat(state.liveAccount.balance_free || 0) + parseFloat(state.liveAccount.balance_staked || 0)) / 1e9;
  }
  if (coldkeyTaoBalance > 0) {
    subnetAlphaHoldings['TAO'] = coldkeyTaoBalance;
  }

  // Default fallback if no wallet data: show sample assets for demonstration
  if (Object.keys(subnetAlphaHoldings).length === 0) {
    subnetAlphaHoldings['SN69'] = 1244.80;
    subnetAlphaHoldings['SN1'] = 100.0;
    subnetAlphaHoldings['SN2'] = 50.0;
    subnetAlphaHoldings['TAO'] = 12.5;
  }

  const assetKeys = Object.keys(subnetAlphaHoldings).filter(k => subnetAlphaHoldings[k] > 0);
  state.cprData = [];
  let totalPortfolioUsd = 0;
  let mappedSubnetsCount = 0;

  const taoPriceUsd = await fetchHistoricalCoinPrice('bittensor', dateStr);
  const dtaoPools = await fetchDtaoPools();

  for (const asset of assetKeys) {
    const balance = subnetAlphaHoldings[asset];
    let fetchCoinId = state.subnetCoinGeckoMap[asset];
    let displayCoinId = fetchCoinId;
    let netuid = asset === 'TAO' ? 0 : parseInt(asset.replace('SN', ''));

    if (!displayCoinId) {
      if (asset === 'TAO') {
        displayCoinId = 'bittensor';
        fetchCoinId = 'bittensor';
      } else {
        displayCoinId = asset.toLowerCase();
        fetchCoinId = null;
      }
    } else {
      mappedSubnetsCount++;
    }

    let priceInTao = 1.0;
    let priceUsd = 0;
    if (fetchCoinId) {
      priceUsd = await fetchHistoricalCoinPrice(fetchCoinId, dateStr);
    }
    
    if (asset !== 'TAO') {
      const pool = dtaoPools[netuid];
      if (pool) {
        priceInTao = parseFloat(pool.price || 0);
        if (pool.seven_day_prices && pool.seven_day_prices.length > 0) {
          const targetTs = targetDateObj.getTime();
          let closest = pool.seven_day_prices[0];
          let minDiff = Math.abs(new Date(closest.timestamp).getTime() - targetTs);
          pool.seven_day_prices.forEach(entry => {
            const diff = Math.abs(new Date(entry.timestamp).getTime() - targetTs);
            if (diff < minDiff) {
              minDiff = diff;
              closest = entry;
            }
          });
          if (closest && closest.price) {
            priceInTao = parseFloat(closest.price);
          }
        }

        if ((!priceUsd || priceUsd === taoPriceUsd) && priceInTao > 0 && taoPriceUsd > 0) {
          priceUsd = priceInTao * taoPriceUsd;
        }
      }
    }

    if (!priceUsd) priceUsd = taoPriceUsd;

    const totalValUsd = balance * priceUsd;
    totalPortfolioUsd += totalValUsd;

    state.cprData.push({
      dateStr: dateStr,
      coinId: displayCoinId,
      taoPriceUsd: taoPriceUsd,
      priceInTao: priceInTao,
      priceUsd: priceUsd,
      asset: asset,
      balance: balance,
      totalValUsd: totalValUsd
    });
  }

  const statUsd = document.getElementById('cprStatTotalUsd');
  const statAssets = document.getElementById('cprStatAssetCount');
  const statMapped = document.getElementById('cprStatMappedCount');

  if (statUsd) statUsd.innerText = `$${totalPortfolioUsd.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
  if (statAssets) statAssets.innerText = `${state.cprData.length} Assets`;
  if (statMapped) statMapped.innerText = `${Object.keys(state.subnetCoinGeckoMap).length || 125} Subnets`;

  tbody.innerHTML = '';
  if (state.cprData.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="8" class="px-6 py-8 text-center text-slate-500">
          No holdings found for selected date.
        </td>
      </tr>
    `;
    if (spinner) spinner.classList.add('hidden');
    if (icon) icon.classList.remove('hidden');
    return;
  }

  state.cprData.forEach(row => {
    const tr = document.createElement('tr');
    tr.className = "hover:bg-slate-800/60 transition-colors border-b border-slate-800/40 font-mono text-xs";

    const formattedDate = row.dateStr;
    const coinBadge = `<span class="inline-flex items-center px-2 py-0.5 rounded text-xs font-mono font-semibold bg-slate-800 text-slate-300 border border-slate-700">${row.coinId}</span>`;
    const assetBadge = `<span class="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-mono font-bold bg-purple-500/15 text-purple-300 border border-purple-500/30">${row.asset}</span>`;

    tr.innerHTML = `
      <td class="px-6 py-4 whitespace-nowrap text-slate-300 font-bold">${formattedDate}</td>
      <td class="px-6 py-4 whitespace-nowrap">${coinBadge}</td>
      <td class="px-6 py-4 whitespace-nowrap text-amber-400 font-bold">$${row.taoPriceUsd.toFixed(2)}</td>
      <td class="px-6 py-4 whitespace-nowrap text-brand-teal">${row.priceInTao.toFixed(5)} TAO</td>
      <td class="px-6 py-4 whitespace-nowrap text-emerald-400 font-bold">$${row.priceUsd.toFixed(4)}</td>
      <td class="px-6 py-4 whitespace-nowrap">${assetBadge}</td>
      <td class="px-6 py-4 whitespace-nowrap text-purple-300 font-extrabold">${row.balance.toLocaleString(undefined, {minimumFractionDigits: 4, maximumFractionDigits: 4})} α</td>
      <td class="px-6 py-4 whitespace-nowrap text-emerald-400 font-black text-sm">$${row.totalValUsd.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
    `;
    tbody.appendChild(tr);
  });

  if (spinner) spinner.classList.add('hidden');
  if (icon) icon.classList.remove('hidden');
}

function exportCprToCSV() {
  if (!state.cprData || state.cprData.length === 0) {
    alert("No valuation data available to export.");
    return;
  }

  const headers = ["Date", "CoinGecko ID", "Base TAO Price (USD)", "Subnet Price (TAO)", "Subnet Price (USD)", "Asset", "Alpha Balance", "Total Value (USD)"];
  const rows = state.cprData.map(r => [
    r.dateStr,
    r.coinId,
    r.taoPriceUsd.toFixed(2),
    r.priceInTao.toFixed(5),
    r.priceUsd.toFixed(4),
    r.asset,
    r.balance.toFixed(4),
    r.totalValUsd.toFixed(2)
  ]);

  let csvContent = headers.join(",") + "n" + rows.map(e => e.join(",")).join("n");
  
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", `taostats_valuation_${state.walletAddress.slice(0,8)}_${new Date().toISOString().split('T')[0]}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// ----------------------------------------------------------------------------
// Billing Tab Logic
// ----------------------------------------------------------------------------
window.billingLines = []; // state for billing lines

window.renderBillingTab = function() {
  const dateInput = document.getElementById('billingDate');
  if (!dateInput.value) {
    dateInput.value = new Date().toISOString().split('T')[0];
  }
  
  if (!dateInput.dataset.listenersBound) {
    dateInput.addEventListener('change', window.updateInvoice);
    document.getElementById('billingClientName').addEventListener('input', window.updateInvoice);
    document.getElementById('billingFeePeriod').addEventListener('input', window.updateInvoice);
    dateInput.dataset.listenersBound = "true";
  }

  window.updateInvoice();
};

window.addBillingLine = function() {
  const subnetInput = document.getElementById('billingSubnetId');
  const rewardInput = document.getElementById('billingStakingReward');
  const priceInput = document.getElementById('billingSubnetPrice');
  
  const subnetId = subnetInput.value.trim().toUpperCase();
  const rewardAmt = parseFloat(rewardInput.value);
  const subnetPrice = parseFloat(priceInput.value);
  
  if (!subnetId || isNaN(rewardAmt) || rewardAmt <= 0) {
    alert("Please enter a valid Subnet ID and a positive Staking Reward amount.");
    return;
  }
  if (isNaN(subnetPrice) || subnetPrice <= 0) {
    alert("Please enter a valid USD Price for the Subnet Token.");
    return;
  }
  
  window.billingLines.push({
    subnetId: subnetId,
    rewardAmt: rewardAmt,
    subnetPriceUsd: subnetPrice
  });
  
  subnetInput.value = "";
  rewardInput.value = "";
  priceInput.value = "";
  
  window.updateInvoice();
};

window.processScreenshot = async function() {
  const fileInput = document.getElementById('billingScreenshotUpload');
  if (!fileInput.files || fileInput.files.length === 0) {
    alert("Please select an image file first.");
    return;
  }
  
  const file = fileInput.files[0];
  const statusEl = document.getElementById('ocrStatus');
  const btn = document.getElementById('processScreenshotBtn');
  
  statusEl.classList.remove('hidden');
  btn.disabled = true;
  btn.classList.add('opacity-50');
  
  try {
    const result = await Tesseract.recognize(file, 'eng');
    const text = result.data.text;
    const lines = text.split('n');
    let addedCount = 0;
    
    for (const line of lines) {
      // Look for (SN|SM|5N|8N)[number] followed by two floats
      // Allow commas or spaces inside the floats (OCR artifacts)
      const match = line.match(/(?:SN|SM|5N|8N|S N)s*(d+)s+([d,s]+.?d*)s+([d,s]+.?d*)/i);
      if (match) {
        const subnetId = 'SN' + match[1];
        const reward = parseFloat(match[2].replace(/[,s]/g, ''));
        const price = parseFloat(match[3].replace(/[,s]/g, ''));
        
        if (!isNaN(reward) && !isNaN(price)) {
          window.billingLines.push({
            subnetId: subnetId,
            rewardAmt: reward,
            subnetPriceUsd: price
          });
          addedCount++;
        }
      }
    }
    
    if (addedCount > 0) {
      window.updateInvoice();
      alert(`Successfully added ${addedCount} billing lines from the screenshot!`);
      fileInput.value = ''; // Reset input
    } else {
      alert("No matching billing lines found in the image. Please ensure it shows columns like: SN11, Reward, Price.nnRaw OCR Output:n" + text.substring(0, 500));
    }
  } catch (err) {
    console.error("OCR Error:", err);
    alert("An error occurred while processing the image. See console for details.");
  } finally {
    statusEl.classList.add('hidden');
    btn.disabled = false;
    btn.classList.remove('opacity-50');
  }
};

window.processPastedData = function() {
  const pasteInput = document.getElementById('billingPasteData');
  const text = pasteInput.value.trim();
  if (!text) {
    alert("Please paste some text from Excel first.");
    return;
  }
  
  const lines = text.split('n');
  let addedCount = 0;
  
  for (const line of lines) {
    // Look for (SN|SM|5N|8N)[number] followed by two floats
    // Allow commas or spaces inside the floats
    const match = line.match(/(?:SN|SM|5N|8N|S N)s*(d+)s+([d,s]+.?d*)s+([d,s]+.?d*)/i);
    if (match) {
      const subnetId = 'SN' + match[1];
      const reward = parseFloat(match[2].replace(/[,s]/g, ''));
      const price = parseFloat(match[3].replace(/[,s]/g, ''));
      
      if (!isNaN(reward) && !isNaN(price)) {
        window.billingLines.push({
          subnetId: subnetId,
          rewardAmt: reward,
          subnetPriceUsd: price
        });
        addedCount++;
      }
    }
  }
  
  if (addedCount > 0) {
    window.updateInvoice();
    alert(`Successfully added ${addedCount} billing lines from pasted text!`);
    pasteInput.value = ''; // Reset input
  } else {
    alert("Could not extract any data from the pasted text. Make sure it contains rows like: SN11, Reward, Price");
  }
};

window.removeBillingLine = function(index) {
  window.billingLines.splice(index, 1);
  window.updateInvoice();
};

window.updateInvoice = function() {
  const dateInput = document.getElementById('billingDate').value;
  const period = document.getElementById('billingFeePeriod').value || "August 2026";
  const clientSelect = document.getElementById('billingClientSelect');
  
  let clientName = "Digital Strategies & Ventures Fund Ltd.";
  let clientAddress = `
    <p>202 Marina Lane Sandyport, PO Box N-9934</p>
    <p>NASSAU BAHAMAS</p>
    <p>Tax Number: 1500200 (IBC)</p>
  `;
  
  if (clientSelect && clientSelect.value && clientSelect.value !== "legacy") {
    const client = state.clients.find(c => c.id === clientSelect.value);
    if (client) {
      clientName = client.clientName;
      // Convert standard newline to paragraph tags
      const splitAddr = client.clientAddress.split('n').filter(l => l.trim() !== '');
      clientAddress = splitAddr.map(l => `<p>${l}</p>`).join('');
    }
  }
  
  let invoicePrefix = "INV-20260803";
  let dateStr = dateInput || new Date().toISOString().split('T')[0];
  
  document.getElementById('invoiceClientInfo').innerHTML = `
    <p class="font-bold mb-1">${clientName}</p>
    ${clientAddress}
  `;
  document.getElementById('adviceCustomer').innerText = clientName;
  
  // Update Dates
  const dateObj = new Date(dateStr);
  const options = { day: 'numeric', month: 'long', year: 'numeric' };
  const formattedDate = dateObj.toLocaleDateString('en-GB', options);
  
  const monthName = dateObj.toLocaleString('en-US', { month: 'long' });
  const yearName = dateObj.getFullYear();
  
  // Custom Fee Period Fallback
  let feePeriod = document.getElementById('billingFeePeriod').value.trim();
  if (!feePeriod) {
    feePeriod = `${monthName} ${yearName}`;
  }
  
  const dueObj = new Date(dateObj);
  dueObj.setDate(dueObj.getDate() + 14); // 14 days later
  const formattedDue = dueObj.toLocaleDateString('en-GB', options);
  
  // Generate Invoice Number: INV-YYYYMMDD-001
  const pad = (n) => n.toString().padStart(2, '0');
  const invoiceNumber = `INV-${dateObj.getFullYear()}${pad(dateObj.getMonth() + 1)}${pad(dateObj.getDate())}-001`;
  
  document.getElementById('invoiceRenderDate').innerText = formattedDate;
  document.getElementById('invoiceRenderNumber').innerText = invoiceNumber;
  document.getElementById('invoiceDueDate').innerText = formattedDue;
  document.getElementById('adviceDueDate').innerText = formattedDue;
  // invoiceMonthName is removed because it is dynamically injected into tbody below.
  
  // Render Lines
  const tbody = document.getElementById('invoiceTableBody');
  let fixedFee = 1000.00;
  
  let html = `
    <tr>
      <td class="py-4 pr-4 align-top">Token AUC Fee for the month of <span id="invoiceMonthName">${feePeriod}</span></td>
      <td class="text-center py-4 align-top">1.00</td>
      <td class="text-right py-4 align-top">1,000.00</td>
      <td class="text-center py-4 align-top">Zero-Rated<br>Supplies</td>
      <td class="text-right py-4 align-top">1,000.00</td>
      <td class="print:hidden"></td>
    </tr>
  `;
  
  let totalUsd = fixedFee;

  for (let i = 0; i < window.billingLines.length; i++) {
    const line = window.billingLines[i];
    const feeTokens = line.rewardAmt * 0.10; // 10%
    const feeUsd = feeTokens * line.subnetPriceUsd;
    totalUsd += feeUsd;
    
    html += `
      <tr>
        <td class="py-4 pr-4 align-top max-w-[280px]">
          Bitensor Staking Fee (10% of ${line.rewardAmt.toLocaleString(undefined, {minimumFractionDigits: 5, maximumFractionDigits: 5})} ${line.subnetId} =<br>
          ${feeTokens.toLocaleString(undefined, {minimumFractionDigits: 5, maximumFractionDigits: 5})} ${line.subnetId}, equivalent to USD${feeUsd.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})} for invoice<br>
          reporting purpose only.)<br>
          <span class="text-[9px] pl-2">*To note: client will be remitting ${feeTokens.toLocaleString(undefined, {minimumFractionDigits: 5, maximumFractionDigits: 5})} ${line.subnetId} and not<br>USD).</span>
        </td>
        <td class="text-center py-4 align-top">1.00</td>
        <td class="text-right py-4 align-top">${feeUsd.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
        <td class="text-center py-4 align-top">Zero-Rated<br>Supplies</td>
        <td class="text-right py-4 align-top">${feeUsd.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
        <td class="print:hidden text-center py-4 align-top">
          <button onclick="window.removeBillingLine(${i})" class="text-red-500 hover:text-red-700 p-1" title="Remove Line">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
          </button>
        </td>
      </tr>
    `;
  }
  
  tbody.innerHTML = html;
  
  const totalUsdStr = totalUsd.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2});
  document.getElementById('invoiceSubtotal').innerText = totalUsdStr;
  document.getElementById('invoiceTotal').innerText = totalUsdStr;
  document.getElementById('adviceAmountDue').innerText = "USD " + totalUsdStr;
};

// ==========================================
// CLIENT INFO MANAGEMENT
// ==========================================

window.populateClientDropdowns = function() {
  const billingSelect = document.getElementById('billingClientSelect');
  const cprSelect = document.getElementById('cprClientSelect');
  
  if (!billingSelect || !cprSelect) return;
  
  let html = `<option value="">Select a Client...</option>`;
  html += `<option value="legacy">Digital Strategies & Ventures Fund Ltd. (Legacy)</option>`;
  
  let cprHtml = `<option value="">-- Load Wallets from Client --</option>`;
  
  state.clients.forEach(c => {
    html += `<option value="${c.id}">${c.clientName} (${c.accountId})</option>`;
    cprHtml += `<option value="${c.id}">${c.clientName}</option>`;
  });
  
  billingSelect.innerHTML = html;
  cprSelect.innerHTML = cprHtml;
};

window.handleCprClientSelect = function(id) {
    const swSelects = [
      document.getElementById('savedWalletsSelect'),
      document.getElementById('cprSavedWalletsSelect')
    ];
    
    const walletInput = document.getElementById('walletAddressInput');
    
    if (!id) {
      if (typeof renderSavedWalletsDropdown === 'function') {
        renderSavedWalletsDropdown();
      }
      if (walletInput) walletInput.value = '';
      return;
    }
    
    const client = state.clients.find(c => c.id === id);
    if (client && client.walletAddresses.length > 0) {
      swSelects.forEach(select => {
        if (!select) return;
        select.innerHTML = `<option value="" disabled selected>-- Select ${client.clientName} Wallet --</option>`;
        client.walletAddresses.forEach((wObj, idx) => {
          let addr = typeof wObj === 'string' ? wObj : wObj.address;
          let wName = typeof wObj === 'string' ? `Wallet ${idx + 1}` : (wObj.name || `Wallet ${idx + 1}`);
          const opt = document.createElement('option');
          opt.value = addr;
          opt.textContent = `${wName} (${addr.slice(0,6)}...${addr.slice(-4)})`;
          select.appendChild(opt);
        });
      });
      
      if (walletInput) {
        let firstAddr = typeof client.walletAddresses[0] === 'string' ? client.walletAddresses[0] : client.walletAddresses[0].address;
        walletInput.value = firstAddr;
      }
    } else {
      swSelects.forEach(select => {
        if (!select) return;
        select.innerHTML = `<option value="" disabled selected>-- No Wallets Saved --</option>`;
      });
      if (walletInput) walletInput.value = '';
    }
  };

window.renderClientsView = function() {
  const container = document.getElementById('clientsListContainer');
  if (state.clients.length === 0) {
    container.innerHTML = `<div class="text-center py-8 text-slate-500 text-sm">No clients saved yet. Click 'Add Client' to create one.</div>`;
    return;
  }
  
  let html = '';
  state.clients.forEach(c => {
    html += `
      <div class="bg-slate-950/60 border border-slate-800 rounded-2xl p-5 hover:border-brand-teal/30 transition-colors">
        <div class="flex justify-between items-start">
          <div>
            <div class="flex items-center space-x-2">
              <h3 class="text-white font-bold text-lg">${c.clientName}</h3>
              <span class="text-[10px] font-mono text-brand-teal bg-brand-teal/10 border border-brand-teal/20 px-2 py-0.5 rounded">${c.accountId}</span>
            </div>
            <p class="text-slate-400 text-xs mt-2 max-w-xl whitespace-pre-line">${c.clientAddress}</p>
          </div>
          <div class="flex space-x-2">
            <button onclick="window.openAddClientModal('${c.id}')" class="p-2 text-slate-400 hover:text-sky-400 bg-slate-900 rounded-lg transition-colors" title="Edit">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"/></svg>
            </button>
            <button onclick="window.deleteClient('${c.id}')" class="p-2 text-slate-400 hover:text-red-400 bg-slate-900 rounded-lg transition-colors" title="Delete">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
            </button>
          </div>
        </div>
        
        <div class="mt-4 pt-4 border-t border-slate-800">
          <p class="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-2">Wallets (${c.walletAddresses.length})</p>
          <div class="flex flex-wrap gap-2">
            ${c.walletAddresses.map((wObj, i) => {
              let addr = typeof wObj === 'string' ? wObj : wObj.address;
              let wName = typeof wObj === 'string' ? `Wallet ${i + 1}` : (wObj.name || `Wallet ${i + 1}`);
              return `<span class="text-xs font-mono text-slate-300 bg-slate-900 px-2 py-1 rounded border border-slate-800" title="${addr}">${wName}</span>`;
            }).join('')}
          </div>
        </div>
      </div>
    `;
  });
  container.innerHTML = html;
};

window.openAddClientModal = function(id = null) {
  const modal = document.getElementById('clientModal');
  const container = document.getElementById('clientModalWalletsContainer');
  
  if (id) {
    const c = state.clients.find(x => x.id === id);
    if (!c) return;
    document.getElementById('clientModalTitle').innerText = "Edit Client";
    document.getElementById('clientModalId').value = c.id;
    document.getElementById('clientModalAccountId').value = c.accountId;
    document.getElementById('clientModalName').value = c.clientName;
    document.getElementById('clientModalAddress').value = c.clientAddress;
    
    container.innerHTML = '';
    c.walletAddresses.forEach(w => window.addClientWalletField(w));
  } else {
    document.getElementById('clientModalTitle').innerText = "Add New Client";
    document.getElementById('clientModalId').value = "";
    document.getElementById('clientModalAccountId').value = "";
    document.getElementById('clientModalName').value = "";
    document.getElementById('clientModalAddress').value = "";
    container.innerHTML = '';
    window.addClientWalletField();
  }
  
  modal.classList.remove('hidden');
};

window.closeClientModal = function() {
  document.getElementById('clientModal').classList.add('hidden');
};

window.addClientWalletField = function(val = '') {
  let wName = '';
  let wAddr = '';
  if (typeof val === 'string') {
    wAddr = val;
  } else if (val) {
    wName = val.name || '';
    wAddr = val.address || '';
  }

  const container = document.getElementById('clientModalWalletsContainer');
  const div = document.createElement('div');
  div.className = "flex space-x-2";
  div.innerHTML = `
    <input type="text" placeholder="Wallet Name (e.g. Staking)" value="${wName}" class="client-wallet-name flex-none w-1/3 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-brand-teal">
    <input type="text" placeholder="SS58 Address..." value="${wAddr}" class="client-wallet-input flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-brand-teal">
    <button type="button" onclick="this.parentElement.remove()" class="p-2 text-slate-500 hover:text-red-400 bg-slate-950 rounded-xl border border-slate-800">
      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
    </button>
  `;
  container.appendChild(div);
};

window.saveClient = async function(e) {
  if (e) e.preventDefault();
  const idInput = document.getElementById('clientModalId').value;
  const accId = document.getElementById('clientModalAccountId').value.trim();
  const name = document.getElementById('clientModalName').value.trim();
  const address = document.getElementById('clientModalAddress').value.trim();
  
  const walletRows = document.getElementById('clientModalWalletsContainer').children;
  const wallets = [];
  for (let i = 0; i < walletRows.length; i++) {
    const row = walletRows[i];
    const wName = row.querySelector('.client-wallet-name').value.trim();
    const wAddr = row.querySelector('.client-wallet-input').value.trim();
    if (wAddr) {
      wallets.push({ name: wName, address: wAddr });
    }
  }
  
  if (!name || !accId) {
    alert("Account ID and Client Name are required.");
    return;
  }
  
  let clientObj;
  if (idInput) {
    const idx = state.clients.findIndex(c => c.id === idInput);
    if (idx !== -1) {
      clientObj = { ...state.clients[idx], accountId: accId, clientName: name, clientAddress: address, walletAddresses: wallets };
      state.clients[idx] = clientObj;
    }
  } else {
    clientObj = {
      id: 'client_' + Date.now().toString(),
      accountId: accId,
      clientName: name,
      clientAddress: address,
      walletAddresses: wallets
    };
    state.clients.push(clientObj);
  }
  
  try {
    if (clientObj) await db.collection('clients').doc(clientObj.id).set(clientObj);
  } catch(err) { console.error("Error saving client:", err); }

  window.closeClientModal();
  window.renderClientsView();
  window.populateClientDropdowns();
};
    
window.deleteClient = async function(id) {
    if (confirm("Are you sure you want to delete this client?")) {
      state.clients = state.clients.filter(c => c.id !== id);
      try {
        await db.collection('clients').doc(id).delete();
      } catch(err) { console.error("Error deleting client:", err); }

      window.renderClientsView();
      window.populateClientDropdowns();
    }
  };

document.getElementById('cancelClientModalBtn')?.addEventListener('click', window.closeClientModal);
document.getElementById('closeClientModalBtn')?.addEventListener('click', window.closeClientModal);
document.getElementById('clientModalBg')?.addEventListener('click', window.closeClientModal);


document.getElementById('billingClientSelect')?.addEventListener('change', window.updateInvoice);
// -----------------------------------------------------------------------------
// STATEMENT GENERATOR
// -----------------------------------------------------------------------------

window.renderStatementTab = function() {
  const select = document.getElementById('statementClientSelect');
  if (!select) return;
  select.innerHTML = '<option value="">-- Choose a Client --</option>';
  state.clients.forEach(c => {
    const opt = document.createElement('option');
    opt.value = c.id;
    opt.textContent = c.clientName;
    select.appendChild(opt);
  });
  
  // Set default dates to current month
  const today = new Date();
  const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
  const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0);
  
  document.getElementById('statementStartDate').value = firstDay.toISOString().split('T')[0];
  document.getElementById('statementEndDate').value = lastDay.toISOString().split('T')[0];
  document.getElementById('statementGeneratedDate').value = today.toISOString().split('T')[0];
};

function parseCSV(text) {
  if (!text || !text.trim()) return [];
  const lines = text.trim().split('\n');
  if (lines.length === 0) return [];
  
  // Auto-detect tab vs comma from Excel pastes vs normal CSV
  const delimiter = lines[0].includes('\t') ? '\t' : ',';
  let headerLine = lines[0].toLowerCase();
  
  // Check if first line is a header
  let hasHeaders = headerLine.includes('date') || headerLine.includes('type') || headerLine.includes('asset') || headerLine.includes('quantity') || headerLine.includes('balance');
  
  let headers = [];
  let startIndex = 1;
  
  if (hasHeaders) {
    headers = lines[0].split(delimiter).map(h => h.trim());
  } else {
    // Standard Excel layout from your spreadsheet if headers are missing
    headers = ['Date', 'Type', 'Description', 'Asset', 'Quantity', 'Balance V2'];
    startIndex = 0; 
  }
  
  const result = [];
  for (let i = startIndex; i < lines.length; i++) {
    const currentline = lines[i].split(delimiter);
    if (currentline.length <= 1 && !currentline[0]) continue;
    const obj = {};
    for (let j = 0; j < headers.length; j++) {
      obj[headers[j]] = currentline[j] ? currentline[j].trim() : '';
    }
    result.push(obj);
  }
  return result;
}

function formatStatementDate(dateStr) {
  if (!dateStr) return '';
  try {
    let dt;
    // Check if it matches DD-MM-YY, DD-MM-YYYY, or YYYY-MM-DD
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      if (parts[0].length === 4) {
        // YYYY-MM-DD
        let year = parseInt(parts[0], 10);
        let month = parseInt(parts[1], 10) - 1;
        let day = parseInt(parts[2], 10);
        dt = new Date(year, month, day);
      } else {
        // DD-MM-YY or DD-MM-YYYY
        let day = parseInt(parts[0], 10);
        let month = parseInt(parts[1], 10) - 1;
        let year = parseInt(parts[2], 10);
        if (year < 100) year += 2000;
        dt = new Date(year, month, day);
      }
    } else {
      dt = new Date(dateStr);
    }
    
    if (isNaN(dt.getTime())) return dateStr;
    const opts = { day: '2-digit', month: 'short', year: 'numeric' };
    return dt.toLocaleDateString('en-GB', opts).replace(/ /g, '-');
  } catch (e) {
    return dateStr;
  }
}

function smartFormat(val, maxDp = 8) {
  if (val === undefined || val === null || val === '') return '';
  let fVal = parseFloat(val.toString().replace(/,/g, ''));
  if (isNaN(fVal)) return val;
  if (fVal === 0) return '0';
  
  const formatter = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDp
  });
  return formatter.format(fVal);
}

window.generateStatementPreview = function() {
  const clientId = document.getElementById('statementClientSelect').value;
  if (!clientId) {
    alert("Please select a client.");
    return;
  }
  
  const client = state.clients.find(c => c.id === clientId);
  if (!client) return;
  
  const startDateStr = document.getElementById('statementStartDate').value;
  const endDateStr = document.getElementById('statementEndDate').value;
  const generatedDateStr = document.getElementById('statementGeneratedDate').value;
  const startDt = formatStatementDate(startDateStr);
  const endDt = formatStatementDate(endDateStr);
  const generatedDt = formatStatementDate(generatedDateStr || new Date().toISOString());
  
  const dataText = document.getElementById('statementDataInput').value;
  let allData = parseCSV(dataText);
  
  if (allData.length === 0) {
    alert("No data found. Please paste your Excel ledger.");
    return;
  }
  
  // Derived Holdings: rows where Type is "Ending Balance"
  const fiatList = ['USD', 'EUR', 'GBP', 'JPY', 'CAD', 'AUD', 'CHF', 'SGD', 'HKD', 'NZD', 'CNY', 'CNH', 'MYR'];
  let holdings = allData.filter(r => r.Type && r.Type.trim().toLowerCase().includes('ending balance'));
  
  // Normalise Holdings Quantities & Categories
  holdings.forEach(h => {
    let qty = h['Balance V2'] || h['Balance'] || h['Quantity'] || '0';
    h.Quantity = qty;
    let assetName = h.Asset ? h.Asset.trim().toUpperCase() : '';
    h.Category = fiatList.includes(assetName) ? 'Fiat' : 'Digital Asset';
  });
  
  let transactions = allData;
  
  // Pre-process transactions to ensure Debit/Credit exist
  transactions.forEach(t => {
    let qty = t['Quantity'] || t['Amount'] || '0';
    let val = parseFloat(qty.replace(/,/g, ''));
    if (isNaN(val)) val = 0;
    
    // Calculate Debits / Credits based on Quantity column if not explicitly provided
    if (t['Debit'] === undefined || t['Credit'] === undefined) {
      // If Type implies withdrawal/deduction, or quantity is negative
      if (val < 0) {
        t['Debit'] = Math.abs(val);
        t['Credit'] = 0;
      } else {
        t['Debit'] = 0;
        t['Credit'] = val;
      }
    }
    t['DateFormatted'] = formatStatementDate(t['Date'] || t['date'] || '');
  });
  
  // Group Holdings by Category
  const cats = [...new Set(holdings.map(h => h.Category || 'Assets'))].sort();
  let holdingsHtml = '';
  cats.forEach(cat => {
    holdingsHtml += `<tr class="group-header"><td colspan="2">${cat}</td></tr>`;
    holdings.filter(h => (h.Category || 'Assets') === cat).forEach(row => {
      holdingsHtml += `<tr>
        <td>${row.Asset}</td>
        <td class="text-right bold">${smartFormat(row.Quantity)}</td>
      </tr>`;
    });
  });
  
  // Group Transactions by Asset
  const assets = [...new Set(transactions.map(t => t.Asset))].filter(a => a).sort();
  let txHtml = '';
  if (assets.length === 0) {
    txHtml = '<p>No transactions found.</p>';
  } else {
    assets.forEach(asset => {
      txHtml += `<div style="margin-top: 20px; margin-bottom: 5px; font-weight: bold; background-color: #f8f9fa; padding: 5px; border-left: 4px solid #3744eb; page-break-after: avoid;">Asset: ${asset}</div>`;
      txHtml += `<table><thead><tr>
        <th class="t-col-date">Date</th>
        <th class="t-col-type">Type</th>
        <th class="t-col-desc">Description</th>
        <th class="t-col-dr text-right">Debit</th>
        <th class="t-col-cr text-right">Credit</th>
        <th class="t-col-bal text-right">Balance</th>
      </tr></thead><tbody>`;
      
      transactions.filter(t => t.Asset === asset).forEach(row => {
        let dr = parseFloat(row.Debit) > 0 ? smartFormat(row.Debit) : '';
        let cr = parseFloat(row.Credit) > 0 ? smartFormat(row.Credit) : '';
        
        // Ensure Ending Balance rows do not show a Debit/Credit even if quantity was non-zero
        if (row.Type && row.Type.toLowerCase().includes('ending balance')) {
          dr = '';
          cr = '';
        }
        
        const bal = smartFormat(row.Balance || row['Balance V2'] || 0);
        const rowStyle = (row.Type && row.Type.includes('Ending')) ? 'style="background-color: #f0f0f0; font-weight: bold;"' : '';
        
        txHtml += `<tr ${rowStyle}>
          <td>${row.DateFormatted}</td>
          <td>${row.Type || ''}</td>
          <td>${row.Description || '-'}</td>
          <td class="text-right" style="color: #c0392b;">${dr}</td>
          <td class="text-right" style="color: #27ae60;">${cr}</td>
          <td class="text-right bold">${bal}</td>
        </tr>`;
      });
      txHtml += `</tbody></table>`;
    });
  }
  
  const disclaimersList = [
    "Any discrepancy, error, or omission in this statement must be reported by written notification to exn-ops@exn.exchange within 5 calendar days from the date of this statement. Failure to notify within this period shall be deemed as your acceptance and confirmation that the statement is accurate and binding.",
    "All transactions reflected in this statement are subject to applicable by-laws, regulations, market customs, and rules of the respective exchanges, clearing houses, and jurisdictions governing such transactions.",
    "Use of your account and any services provided by EXN are governed by the EXN Terms of Service, which you acknowledge and agree to be bound by. Terms herein supplement but do not supersede those Terms of Service.",
    "You are responsible for regularly reviewing your statement for completeness and accuracy. It is recommended that you keep adequate records of all transactions and statements for your reference and compliance purposes.",
    "EXN shall not be liable for any loss or damage arising from postal delays, transmission errors, unauthorised access, or system interruptions affecting the delivery or receipt of statements.",
    "All communications regarding statements or account discrepancies must be sent in writing via email to exn-ops@exn.exchange Telephone or oral communications will not be considered valid for dispute purposes.",
    "EXN reserves the right to amend these Terms and Conditions at any time. Continued use of the account after changes constitutes acceptance of the amended terms. For any questions or clarifications concerning your statement or account activity, please contact exn-ops@exn.exchange."
  ];
  const disclaimers = disclaimersList.map(d => `<p>${d}</p>`).join('');
  
  const addressHtml = client.clientAddress.split('\n').join('<br>');
  const logoUrl = 'https://i.ibb.co/1f2Z65BL/EXN-letter-head.png';
  
  const html = `
    <style>
        @import url('https://fonts.googleapis.com/css2?family=Roboto:wght@400;700&display=swap');
        @page { size: A4 landscape; margin: 10mm; }
        .p1-header { display: flex; flex-direction: column; border-bottom: 3px solid #3744eb; padding-bottom: 10px; margin-bottom: 25px; }
        .p1-logo-row { margin-bottom: 20px; }
        .logo-img { max-height: 55px; }
        .p1-info-row { display: flex; justify-content: space-between; align-items: flex-end; }
        .client-box { font-size: 10pt; line-height: 1.4; }
        .report-meta { text-align: right; font-size: 10pt; }
        .sub-header { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #3744eb; padding-bottom: 10px; margin-bottom: 25px; }
        .sub-header-title { font-size: 11pt; font-weight: bold; color: #3744eb; }
        .section-header { font-size: 11pt; font-weight: bold; margin-top: 10px; margin-bottom: 10px; color: #3744eb; border-bottom: 1px solid #ccc !important; padding-bottom: 5px; }
        #statementPrintableArea { font-family: 'Roboto', sans-serif; font-size: 9pt; color: #333; }
        #statementPrintableArea table { width: 100%; border-collapse: collapse; table-layout: fixed; margin-bottom: 20px; }
        #statementPrintableArea thead { display: table-header-group; } 
        #statementPrintableArea tr { page-break-inside: avoid; }
        #statementPrintableArea th { background-color: #3744eb; color: white; padding: 8px 5px; text-align: left; font-size: 8pt; text-transform: uppercase; }
        #statementPrintableArea td { border-bottom: 1px solid #eee !important; padding: 6px 5px; vertical-align: middle; word-wrap: break-word; font-size: 8pt; }
        .text-right { text-align: right !important; } .bold { font-weight: 700; }
        .group-header td { background-color: #e2e6ea; font-weight: bold; color: #495057; padding-top: 10px; font-size: 8pt; border-bottom: none !important; }
        .one-line { white-space: nowrap; }
        .col-asset { width: 70%; } .col-qty { width: 30%; }
        .t-col-date { width: 12%; } .t-col-type { width: 15%; } .t-col-desc { width: 28%; } 
        .t-col-dr { width: 15%; } .t-col-cr { width: 15%; } .t-col-bal { width: 15%; }
        .final-disclaimer { margin-top: 50px; padding: 20px; background-color: #f8f9fa; border: 1px solid #ddd; page-break-inside: avoid; }
        .final-disclaimer p { font-size: 8pt; color: #555; margin-bottom: 8px; margin-top: 0; }
        @media print {
            body { -webkit-print-color-adjust: exact; background-color: white !important; }
            body * { visibility: hidden; }
            #statementPrintableArea, #statementPrintableArea * { visibility: visible; }
            #statementPrintableArea {
                position: absolute;
                left: 0;
                top: 0;
                width: 100vw !important;
                height: 100vh !important;
                margin: 0 !important;
                padding: 0 !important;
                border-radius: 0 !important;
                box-shadow: none !important;
                max-width: none !important;
                overflow: visible !important;
            }
            .page-break { page-break-before: always; }
        }
    </style>
    
    <div class="p1-header">
        <div class="p1-logo-row">
            <img src="${logoUrl}" alt="Logo" class="logo-img">
        </div>
        <div class="p1-info-row">
            <div class="client-box">
                <div style="font-size: 12pt; font-weight: bold; margin-bottom: 5px;">${client.clientName}</div>
                Account: ${client.accountId}<br>
                ${addressHtml}
            </div>
            <div class="report-meta">
                <div class="one-line"><strong>Statement Period:</strong> ${startDt} - ${endDt}</div>
                <div class="one-line" style="margin-top: 2px;"><strong>Generated On:</strong> ${generatedDt}</div>
            </div>
        </div>
    </div>
    
    <div class="section-header">1. Portfolio Holdings</div>
    <table>
        <thead>
            <tr>
                <th class="col-asset">Asset Name</th>
                <th class="col-qty text-right">Balance</th>
            </tr>
        </thead>
        <tbody>
            ${holdingsHtml}
        </tbody>
    </table>
    
    <div class="page-break"></div>
    
    <div class="sub-header">
        <img src="${logoUrl}" alt="Logo" class="logo-img" style="max-height: 45px;">
        <div class="sub-header-title">Account Statement - ${client.clientName}</div>
    </div>
    
    <div class="section-header">2. Transaction History</div>
    ${txHtml}
    
    <div class="final-disclaimer">
        <h4>Important Disclaimers</h4>
        ${disclaimers}
    </div>
  `;
  
  const printArea = document.getElementById('statementPrintableArea');
  printArea.innerHTML = html;
  printArea.classList.remove('hidden');
};
