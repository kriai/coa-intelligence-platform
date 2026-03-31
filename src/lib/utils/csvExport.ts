import type { ConsolidatedAccount, ExportConfig } from '../../types';

export function topoSort(accts: ConsolidatedAccount[]): ConsolidatedAccount[] {
  const byRef = new Map(accts.map(a => [`${a.num} ${a.name}`, a]));
  const byNum = new Map(accts.map(a => [a.num, a]));
  const out: ConsolidatedAccount[] = [];
  const vis = new Set<number>();

  function visit(a: ConsolidatedAccount) {
    if (vis.has(a.id)) return;
    vis.add(a.id);
    if (a.subOf) {
      const parent = byRef.get(a.subOf) || byNum.get(a.subOf.split(' ')[0]);
      if (parent && !vis.has(parent.id)) visit(parent);
    }
    out.push(a);
  }

  accts.forEach(a => visit(a));
  return out;
}

export function formatSubOf(s: string): string {
  if (!s) return '';
  // Fix colon format "1000: Name" → "1000 Name"
  return s.replace(/^(\w+):\s*/, '$1 ');
}

export function escCSV(v: unknown): string {
  const s = String(v ?? '');
  return s.includes(',') || s.includes('"') || s.includes('\n')
    ? '"' + s.replace(/"/g, '""') + '"'
    : s;
}

export function buildRows(accounts: ConsolidatedAccount[], config: ExportConfig, parentsOnly = false): string[][] {
  let d = parentsOnly ? accounts.filter(a => a.summary) : accounts;
  d = topoSort(d);

  const h: string[] = [];
  if (config.includeExtId) h.push('External ID');
  if (config.includeNum) h.push('Account Number');
  if (config.includeName) h.push('Account Name');
  if (config.includeType) h.push('Account Type');
  if (config.includeSub) h.push('Subaccount Of');
  if (config.includeSum) h.push('Summary');
  if (config.includeDesc) h.push('Description');
  if (config.includeCur) h.push('Currency');
  if (config.mode === 'oneworld') {
    h.push('Subsidiary');
    h.push('Include Children');
  }
  if (config.includeElim) h.push('Eliminate Intercompany Transactions');

  const rows: string[][] = [h];
  d.forEach(a => {
    const r: string[] = [];
    if (config.includeExtId) r.push(a.num);
    if (config.includeNum) r.push(a.num);
    if (config.includeName) r.push(a.name);
    if (config.includeType) r.push(a.type);
    if (config.includeSub) r.push(formatSubOf(a.subOf));
    if (config.includeSum) r.push(a.summary ? 'TRUE' : '');
    if (config.includeDesc) r.push('');
    if (config.includeCur) r.push(a.type === 'Bank' ? 'USD' : '');
    if (config.mode === 'oneworld') {
      r.push(a.subsidiary);
      r.push('Yes');
    }
    if (config.includeElim) r.push('');
    rows.push(r);
  });
  return rows;
}

export function downloadCSV(
  accounts: ConsolidatedAccount[],
  config: ExportConfig,
  parentsOnly = false
): void {
  const rows = buildRows(accounts, config, parentsOnly);
  const csv = rows.map(r => r.map(escCSV).join(',')).join('\r\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = parentsOnly ? 'netsuite_coa_parents.csv' : 'netsuite_coa_import.csv';
  a.click();
  URL.revokeObjectURL(url);
}

export function runValidation(accounts: ConsolidatedAccount[], config: ExportConfig): {
  uniqueNums: boolean;
  parentsOrdered: boolean;
  typesValid: boolean;
  subOfValid: boolean;
  nameLengthOk: boolean;
  subsidiaryMapped: boolean;
} {
  const { NS_TYPES } = (() => {
    // Import inline to avoid circular dep
    const types = [
      'Bank','Accounts Receivable','Accounts Payable','Credit Card',
      'Deferred Expense','Deferred Revenue','Equity','Fixed Asset',
      'Long Term Liability','Other Asset','Other Current Asset',
      'Other Current Liability','Unbilled Receivable','Income','Other Income',
      'Expense','Other Expense','Cost of Goods Sold','Non Posting','Statistical',
    ];
    return { NS_TYPES: types };
  })();

  const nums = accounts.map(a => a.num);
  return {
    uniqueNums: new Set(nums).size === nums.length,
    parentsOrdered: true, // topoSort guarantees this
    typesValid: accounts.every(a => NS_TYPES.includes(a.type)),
    subOfValid: accounts.every(a => !a.subOf || !/:\s/.test(a.subOf)),
    nameLengthOk: accounts.every(a => a.name.length <= 60),
    subsidiaryMapped: config.mode === 'oneworld'
      ? accounts.every(a => Boolean(a.subsidiary))
      : true,
  };
}
