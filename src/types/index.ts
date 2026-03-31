export const NS_TYPES = [
  'Bank','Accounts Receivable','Accounts Payable','Credit Card',
  'Deferred Expense','Deferred Revenue','Equity','Fixed Asset',
  'Long Term Liability','Other Asset','Other Current Asset',
  'Other Current Liability','Unbilled Receivable','Income','Other Income',
  'Expense','Other Expense','Cost of Goods Sold','Non Posting','Statistical',
] as const;

export type NSAccountType = typeof NS_TYPES[number];
export type AccountStatus = 'active' | 'dormant' | 'new';
export type AccountCategory = 'all' | 'asset' | 'liability' | 'equity' | 'income' | 'expense' | 'cogs';

export interface RawAccount {
  account_number: string;
  account_name: string;
  account_type: string;
  subaccount_of: string;
  summary: boolean;
  subsidiary: string;
  entity: string;
  region: string;
  department: string;
  product: string;
  channel: string;
  currency: string;
  status: string;
  is_active: boolean;
  last_posting_date: string;
  balance: number;
  encoded_dimensions_in_name: boolean;
  duplicate_natural_account: boolean;
  orphan_parent_flag: boolean;
  natural_account_key: string;
}

export interface ChildAccount {
  code: string;
  name: string;
  type: string;
  status: string;
  company: string;
  merged: boolean;
}

export interface ConsolidatedAccount {
  id: number;
  num: string;
  name: string;
  type: string;
  subOf: string;
  summary: boolean;
  subsidiary: string;
  status: AccountStatus;
  children: ChildAccount[];
}

export interface DiagResults {
  total: number;
  bloatScore: number;
  encCount: number;
  optimizedTarget: number;
  reductionPct: number;
  foundDims: string[];
  issues: {
    dimensional: number;
    duplicates: number;
    dormant: number;
    orphans: number;
    gaps: number;
  };
}

export interface AISuggestion {
  accountId: number;
  field: string;
  current: string;
  suggested: string;
  reason: string;
}

export interface HistoryEntry {
  id: number;
  type: string;
  desc: string;
  time: string;
  undo: ConsolidatedAccount[];
}

export interface Snapshot {
  name: string;
  data: ConsolidatedAccount[];
}

export interface AppSettings {
  claudeApiKey: string;
}

export interface ParsedFile {
  name: string;
  size: number;
  ext: string;
  file: File;
  parsed: boolean;
  parsing: boolean;
  error: string | null;
  rowCount: number;
  statusCls: 'processing' | 'done' | 'error' | 'ready';
  statusText: string;
}

export type ExportMode = 'standard' | 'oneworld';

export interface ExportConfig {
  mode: ExportMode;
  includeExtId: boolean;
  includeNum: boolean;
  includeName: boolean;
  includeType: boolean;
  includeSub: boolean;
  includeSum: boolean;
  includeDesc: boolean;
  includeCur: boolean;
  includeElim: boolean;
}
