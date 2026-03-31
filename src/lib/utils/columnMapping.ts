import type { RawAccount } from '../../types';
import { NS_TYPES } from '../../types';

const COL_MAP: Record<string, string> = {
  // account_number
  'account number': 'account_number', 'account_number': 'account_number',
  'acct #': 'account_number', 'acct#': 'account_number', 'acct no': 'account_number',
  'account no': 'account_number', 'account code': 'account_number',
  'gl code': 'account_number', 'gl account': 'account_number',
  'number': 'account_number', 'code': 'account_number',
  'legacy_row_id': 'account_number',
  // account_name
  'account name': 'account_name', 'account_name': 'account_name', 'name': 'account_name',
  'account description': 'account_name', 'gl description': 'account_name',
  'account title': 'account_name',
  // account_type
  'account type': 'account_type', 'account_type': 'account_type', 'type': 'account_type',
  'acct type': 'account_type', 'financial statement type': 'account_type',
  // subaccount_of
  'subaccount of': 'subaccount_of', 'subaccount_of': 'subaccount_of',
  'parent': 'subaccount_of', 'parent account': 'subaccount_of',
  'parent_account': 'subaccount_of', 'parent code': 'subaccount_of', 'parent_code': 'subaccount_of',
  // summary
  'summary': 'summary', 'header': 'summary', 'is summary': 'summary',
  'is_summary': 'summary', 'parent flag': 'summary',
  // subsidiary / entity
  'subsidiary': 'subsidiary', 'entity': 'entity', 'company': 'entity',
  // status
  'status': 'status', 'is_active': 'is_active', 'active': 'is_active',
  // last posting date
  'last posting date': 'last_posting_date', 'last_posting_date': 'last_posting_date',
  'last posted': 'last_posting_date', 'last post date': 'last_posting_date',
  'last activity': 'last_posting_date',
  // balance
  'balance': 'balance', 'ending balance': 'balance',
  'current balance': 'balance', 'ytd balance': 'balance',
  // flags (sample file exact column names)
  'encoded_dimensions_in_name': 'encoded_dimensions_in_name',
  'duplicate_natural_account': 'duplicate_natural_account',
  'orphan_parent_flag': 'orphan_parent_flag',
  'natural_account_key': 'natural_account_key',
  // dimensions
  'region': 'region', 'department': 'department', 'product': 'product',
  'channel': 'channel', 'currency': 'currency',
};

export function detectColumns(headers: string[]): Record<string, string> {
  const map: Record<string, string> = {};
  headers.forEach(h => {
    const key = String(h).toLowerCase().trim();
    if (COL_MAP[key]) map[COL_MAP[key]] = h;
  });
  return map;
}

const TYPE_NORM: Record<string, string> = {
  'income': 'Income', 'revenue': 'Income', 'sales': 'Income',
  'expense': 'Expense', 'expenses': 'Expense',
  'cogs': 'Cost of Goods Sold', 'cost of goods sold': 'Cost of Goods Sold',
  'ar': 'Accounts Receivable', 'accounts receivable': 'Accounts Receivable',
  'ap': 'Accounts Payable', 'accounts payable': 'Accounts Payable',
  'bank': 'Bank', 'cash': 'Bank', 'equity': 'Equity',
  'fixed asset': 'Fixed Asset', 'other current asset': 'Other Current Asset',
  'other current liability': 'Other Current Liability',
  'long term liability': 'Long Term Liability',
  'other income': 'Other Income', 'other expense': 'Other Expense',
  'non posting': 'Non Posting', 'statistical': 'Statistical',
};

export function normalizeType(raw: string): string {
  if (!raw) return 'Expense';
  if ((NS_TYPES as readonly string[]).includes(raw)) return raw;
  return TYPE_NORM[raw.toLowerCase().trim()] || 'Expense';
}

export function parseBool(v: unknown): boolean {
  if (typeof v === 'boolean') return v;
  const s = String(v).toLowerCase().trim();
  return s === 'true' || s === '1' || s === 'yes';
}

export function normalizeRow(
  row: Record<string, unknown>,
  colMap: Record<string, string>
): RawAccount | null {
  const get = (field: string): string => {
    const header = colMap[field];
    return header ? String(row[header] ?? '').trim() : '';
  };

  const num = get('account_number');
  const name = get('account_name');
  if (!num && !name) return null;

  return {
    account_number: num,
    account_name: name,
    account_type: normalizeType(get('account_type')),
    subaccount_of: get('subaccount_of'),
    summary: parseBool(get('summary')),
    subsidiary: get('subsidiary') || get('entity') || '',
    entity: get('entity') || '',
    region: get('region') || '',
    department: get('department') || '',
    product: get('product') || '',
    channel: get('channel') || '',
    currency: get('currency') || '',
    status: get('status') || '',
    is_active: parseBool(get('is_active')),
    last_posting_date: get('last_posting_date'),
    balance: parseFloat(get('balance')) || 0,
    encoded_dimensions_in_name: parseBool(get('encoded_dimensions_in_name')),
    duplicate_natural_account: parseBool(get('duplicate_natural_account')),
    orphan_parent_flag: parseBool(get('orphan_parent_flag')),
    natural_account_key: get('natural_account_key'),
  };
}

export function processChunked<T, R>(
  rows: T[],
  colMap: Record<string, string>,
  chunkSize: number,
  normalizer: (row: T, colMap: Record<string, string>) => R | null,
  onDone: (results: R[]) => void,
  onProgress: (done: number, total: number) => void
): void {
  const results: R[] = [];
  let offset = 0;

  function next() {
    const end = Math.min(offset + chunkSize, rows.length);
    for (let i = offset; i < end; i++) {
      const n = normalizer(rows[i], colMap);
      if (n !== null) results.push(n);
    }
    offset = end;
    onProgress(offset, rows.length);
    if (offset < rows.length) {
      setTimeout(next, 0);
    } else {
      onDone(results);
    }
  }
  next();
}
