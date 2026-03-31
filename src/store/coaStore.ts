import { create } from 'zustand';
import type {
  RawAccount, ConsolidatedAccount, DiagResults, AISuggestion,
  HistoryEntry, Snapshot, AppSettings, ParsedFile, ExportConfig,
} from '../types';
import { saveAccounts, saveHistory, saveSnapshots } from '../lib/supabase';

let _nxId = 2000;
export function mkId(): number { return _nxId++; }

const DEFAULT_SETTINGS: AppSettings = { claudeApiKey: '' };
const DEFAULT_EXPORT: ExportConfig = {
  mode: 'standard',
  includeExtId: true, includeNum: true, includeName: true, includeType: true,
  includeSub: true, includeSum: true, includeDesc: true, includeCur: false, includeElim: false,
};

function loadSettings(): AppSettings {
  try {
    const s = localStorage.getItem('coa_settings');
    return s ? { ...DEFAULT_SETTINGS, ...JSON.parse(s) } : DEFAULT_SETTINGS;
  } catch { return DEFAULT_SETTINGS; }
}

function getOrCreateSessionId(): string {
  let id = localStorage.getItem('coa_session_id');
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem('coa_session_id', id);
  }
  return id;
}

let persistTimer: ReturnType<typeof setTimeout> | null = null;

interface CoAStore {
  // Navigation
  currentStep: number;
  setStep: (n: number) => void;

  // File state
  uploadedFiles: ParsedFile[];
  addFiles: (files: File[]) => void;
  removeFile: (index: number) => void;
  updateFileStatus: (index: number, partial: Partial<ParsedFile>) => void;

  // Raw parsed accounts
  rawAccounts: RawAccount[];
  appendRawAccounts: (rows: RawAccount[]) => void;
  clearRawAccounts: () => void;

  // Consolidated CoA
  accounts: ConsolidatedAccount[];
  setAccounts: (a: ConsolidatedAccount[]) => void;

  // Selection / expand
  selectedIds: Set<number>;
  expandedIds: Set<number>;
  toggleSelect: (id: number) => void;
  selectAll: () => void;
  clearSelection: () => void;
  toggleExpand: (id: number) => void;

  // Filters
  categoryFilter: string;
  setCategoryFilter: (c: string) => void;

  // Diagnostics
  diagResults: DiagResults | null;
  setDiagResults: (r: DiagResults | null) => void;

  // AI suggestions
  aiSuggestions: AISuggestion[];
  setAiSuggestions: (s: AISuggestion[]) => void;
  dismissSuggestion: (index: number) => void;
  acceptSuggestion: (index: number) => void;

  // History / undo
  history: HistoryEntry[];
  addHistory: (type: string, desc: string, snapshot: ConsolidatedAccount[]) => void;
  undoHistory: (index: number) => void;

  // Snapshots
  snapshots: Snapshot[];
  setSnapshots: (s: Snapshot[]) => void;
  saveSnapshot: () => void;
  removeSnapshot: (index: number) => void;

  // History panel
  historyPanelOpen: boolean;
  toggleHistoryPanel: () => void;

  // Settings
  settings: AppSettings;
  updateSettings: (partial: Partial<AppSettings>) => void;

  // Session
  sessionId: string;
  schedulePersist: () => void;
  persistNow: () => Promise<void>;

  // Export config
  exportConfig: ExportConfig;
  setExportConfig: (partial: Partial<ExportConfig>) => void;
}

export const useCoaStore = create<CoAStore>((set, get) => ({
  // ─── Navigation ──────────────────────────────────────────────────────────
  currentStep: 0,
  setStep: (n) => set({ currentStep: n }),

  // ─── Files ───────────────────────────────────────────────────────────────
  uploadedFiles: [],
  addFiles: (files) => {
    const newEntries: ParsedFile[] = files.map(f => ({
      name: f.name,
      size: f.size,
      ext: f.name.split('.').pop()?.toLowerCase() || '',
      file: f,
      parsed: false,
      parsing: false,
      error: null,
      rowCount: 0,
      statusCls: 'ready',
      statusText: 'Ready',
    }));
    set(s => ({ uploadedFiles: [...s.uploadedFiles, ...newEntries] }));
  },
  removeFile: (index) => set(s => ({
    uploadedFiles: s.uploadedFiles.filter((_, i) => i !== index),
  })),
  updateFileStatus: (index, partial) => set(s => ({
    uploadedFiles: s.uploadedFiles.map((f, i) => i === index ? { ...f, ...partial } : f),
  })),

  // ─── Raw accounts ─────────────────────────────────────────────────────────
  rawAccounts: [],
  appendRawAccounts: (rows) => set(s => ({ rawAccounts: [...s.rawAccounts, ...rows] })),
  clearRawAccounts: () => set({ rawAccounts: [] }),

  // ─── Consolidated CoA ─────────────────────────────────────────────────────
  accounts: [],
  setAccounts: (accounts) => {
    _nxId = Math.max(_nxId, ...accounts.map(a => a.id + 1));
    set({ accounts });
    get().schedulePersist();
  },

  // ─── Selection ────────────────────────────────────────────────────────────
  selectedIds: new Set(),
  expandedIds: new Set(),
  toggleSelect: (id) => set(s => {
    const next = new Set(s.selectedIds);
    next.has(id) ? next.delete(id) : next.add(id);
    return { selectedIds: next };
  }),
  selectAll: () => set(s => ({
    selectedIds: new Set(s.accounts.map(a => a.id)),
  })),
  clearSelection: () => set({ selectedIds: new Set() }),
  toggleExpand: (id) => set(s => {
    const next = new Set(s.expandedIds);
    next.has(id) ? next.delete(id) : next.add(id);
    return { expandedIds: next };
  }),

  // ─── Filters ──────────────────────────────────────────────────────────────
  categoryFilter: 'all',
  setCategoryFilter: (c) => set({ categoryFilter: c }),

  // ─── Diagnostics ──────────────────────────────────────────────────────────
  diagResults: null,
  setDiagResults: (r) => set({ diagResults: r }),

  // ─── AI Suggestions ───────────────────────────────────────────────────────
  aiSuggestions: [],
  setAiSuggestions: (s) => set({ aiSuggestions: s }),
  dismissSuggestion: (index) => set(s => ({
    aiSuggestions: s.aiSuggestions.filter((_, i) => i !== index),
  })),
  acceptSuggestion: (index) => {
    const { aiSuggestions, accounts, addHistory } = get();
    const suggestion = aiSuggestions[index];
    if (!suggestion) return;

    const snapshot = JSON.parse(JSON.stringify(accounts)) as ConsolidatedAccount[];
    const updated = accounts.map(a => {
      if (a.id !== suggestion.accountId) return a;
      return { ...a, [suggestion.field]: suggestion.suggested };
    });
    addHistory('type', `Applied AI fix: ${suggestion.field} for ${suggestion.accountId}`, snapshot);
    set(s => ({
      accounts: updated,
      aiSuggestions: s.aiSuggestions.filter((_, i) => i !== index),
    }));
    get().schedulePersist();
  },

  // ─── History ──────────────────────────────────────────────────────────────
  history: [],
  addHistory: (type, desc, snapshot) => {
    const ts = new Date().toLocaleTimeString('en-US', {
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    const entry: HistoryEntry = { id: Date.now(), type, desc, time: ts, undo: snapshot };
    set(s => ({ history: [entry, ...s.history].slice(0, 100) }));
  },
  undoHistory: (index) => {
    const { history } = get();
    const entry = history[index];
    if (!entry?.undo) return;
    const restoredAccounts = JSON.parse(JSON.stringify(entry.undo)) as ConsolidatedAccount[];
    _nxId = Math.max(_nxId, ...restoredAccounts.map(a => a.id + 1));
    set(s => ({
      accounts: restoredAccounts,
      history: s.history.slice(index + 1),
      selectedIds: new Set(),
    }));
    get().schedulePersist();
  },

  // ─── Snapshots ────────────────────────────────────────────────────────────
  snapshots: [],
  setSnapshots: (snapshots) => set({ snapshots }),
  saveSnapshot: () => {
    const { accounts, snapshots } = get();
    const name = `v${snapshots.length + 1} — ${new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`;
    const newSnaps = [...snapshots, { name, data: JSON.parse(JSON.stringify(accounts)) }];
    set({ snapshots: newSnaps });
    const { sessionId } = get();
    saveSnapshots(sessionId, newSnaps).catch(console.error);
  },
  removeSnapshot: (index) => {
    set(s => ({ snapshots: s.snapshots.filter((_, i) => i !== index) }));
    const { sessionId, snapshots } = get();
    saveSnapshots(sessionId, snapshots).catch(console.error);
  },

  // ─── History panel ────────────────────────────────────────────────────────
  historyPanelOpen: false,
  toggleHistoryPanel: () => set(s => ({ historyPanelOpen: !s.historyPanelOpen })),

  // ─── Settings ─────────────────────────────────────────────────────────────
  settings: loadSettings(),
  updateSettings: (partial) => {
    const updated = { ...get().settings, ...partial };
    localStorage.setItem('coa_settings', JSON.stringify(updated));
    set({ settings: updated });
  },

  // ─── Session ──────────────────────────────────────────────────────────────
  sessionId: getOrCreateSessionId(),
  schedulePersist: () => {
    if (persistTimer) clearTimeout(persistTimer);
    persistTimer = setTimeout(() => get().persistNow(), 2000);
  },
  persistNow: async () => {
    const { sessionId, accounts, history, snapshots } = get();
    await Promise.all([
      saveAccounts(sessionId, accounts),
      saveHistory(sessionId, history),
      saveSnapshots(sessionId, snapshots),
    ]).catch(console.error);
  },

  // ─── Export config ────────────────────────────────────────────────────────
  exportConfig: DEFAULT_EXPORT,
  setExportConfig: (partial) => set(s => ({
    exportConfig: { ...s.exportConfig, ...partial },
  })),
}));

// ─── Account mutation helpers (exported for use in components) ───────────────

export function mergeAccounts(targetId: number, sourceIds: number[]): void {
  const { accounts, addHistory, setAccounts } = useCoaStore.getState();
  const snapshot = JSON.parse(JSON.stringify(accounts)) as ConsolidatedAccount[];
  const target = accounts.find(a => a.id === targetId);
  const sources = accounts.filter(a => sourceIds.includes(a.id) && a.id !== targetId);
  if (!target || !sources.length) return;

  sources.forEach(src => {
    src.children.forEach(c => target.children.push({ ...c, merged: true }));
  });
  const removed = sources.map(a => `${a.num} ${a.name}`);
  const updated = accounts.filter(a => !sourceIds.includes(a.id) || a.id === targetId);
  addHistory('merge', `Merged ${removed.join(', ')} into ${target.num} ${target.name}`, snapshot);
  setAccounts(updated);
}

export function splitAccount(id: number): void {
  const { accounts, addHistory, setAccounts } = useCoaStore.getState();
  const snapshot = JSON.parse(JSON.stringify(accounts)) as ConsolidatedAccount[];
  const acct = accounts.find(a => a.id === id);
  if (!acct) return;
  const merged = acct.children.filter(c => c.merged);
  if (!merged.length) return;

  merged.forEach(c => { c.merged = false; });
  const newAccts: ConsolidatedAccount[] = merged.map(c => ({
    id: mkId(),
    num: c.code,
    name: c.name,
    type: acct.type,
    subOf: acct.subOf,
    summary: false,
    subsidiary: c.company.split(' (')[0] || 'Parent Company',
    status: 'active' as const,
    children: [{ ...c, merged: false }],
  }));

  acct.children = acct.children.filter(c => !c.merged);
  const idx = accounts.findIndex(a => a.id === id);
  const updated = [...accounts.slice(0, idx + 1), ...newAccts, ...accounts.slice(idx + 1)];
  addHistory('split', `Split merged accounts from ${acct.num} ${acct.name}`, snapshot);
  setAccounts(updated);
}

export function restoreChild(parentId: number, childIndex: number): void {
  const { accounts, addHistory, setAccounts } = useCoaStore.getState();
  const snapshot = JSON.parse(JSON.stringify(accounts)) as ConsolidatedAccount[];
  const acct = accounts.find(a => a.id === parentId);
  if (!acct) return;
  const child = acct.children[childIndex];
  if (!child?.merged) return;

  child.merged = false;
  const newAcct: ConsolidatedAccount = {
    id: mkId(),
    num: child.code,
    name: child.name,
    type: acct.type,
    subOf: acct.subOf,
    summary: false,
    subsidiary: child.company.split(' (')[0] || 'Parent Company',
    status: 'active',
    children: [{ ...child, merged: false }],
  };
  acct.children.splice(childIndex, 1);
  const idx = accounts.findIndex(a => a.id === parentId);
  const updated = [...accounts.slice(0, idx + 1), newAcct, ...accounts.slice(idx + 1)];
  addHistory('restore', `Restored "${child.name}" from ${acct.num} ${acct.name}`, snapshot);
  setAccounts(updated);
}

export function changeType(ids: number[], newType: string): void {
  const { accounts, addHistory, setAccounts } = useCoaStore.getState();
  const snapshot = JSON.parse(JSON.stringify(accounts)) as ConsolidatedAccount[];
  const changes: string[] = [];
  const updated = accounts.map(a => {
    if (!ids.includes(a.id)) return a;
    changes.push(`${a.num}: ${a.type}→${newType}`);
    return { ...a, type: newType };
  });
  addHistory('type', `Changed type: ${changes.join('; ')}`, snapshot);
  setAccounts(updated);
}

export function addBlankAccount(): void {
  const { accounts, addHistory, setAccounts } = useCoaStore.getState();
  const snapshot = JSON.parse(JSON.stringify(accounts)) as ConsolidatedAccount[];
  const newAcct: ConsolidatedAccount = {
    id: mkId(),
    num: 'NEW',
    name: 'New Account',
    type: 'Expense',
    subOf: '',
    summary: false,
    subsidiary: 'Parent Company',
    status: 'new',
    children: [],
  };
  addHistory('type', 'Added new account', snapshot);
  setAccounts([...accounts, newAcct]);
}
