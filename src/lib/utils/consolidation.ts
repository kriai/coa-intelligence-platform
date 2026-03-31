import type { RawAccount, ConsolidatedAccount, ChildAccount } from '../../types';

export const DIM_PATTERNS: RegExp[] = [
  /\s*[-–—]\s*(east|west|north|south|apac|eu|europe|latam|emea|usa|us|uk)\s*$/i,
  /\s*[-–—]\s*(usd|eur|gbp|aud|cad|jpy|cny)\s*$/i,
  /\s*[-–—]\s*(prod[a-z0-9]*|product\s*[a-z0-9]*)\s*$/i,
  /\s*[-–—]\s*(eng|mkt|hr|sales|ops|fin|it|legal)\s*$/i,
  /\s*\(.*?\)\s*$/,
  /\s+-\s+[A-Z]{2,6}$/,
];

export function deriveNaturalKey(row: RawAccount): string {
  if (row.natural_account_key) return row.natural_account_key.toLowerCase().trim();
  if (row.encoded_dimensions_in_name === false) return row.account_name.toLowerCase().trim();
  let name = row.account_name;
  for (const p of DIM_PATTERNS) name = name.replace(p, '');
  return name.toLowerCase().trim();
}

export function cleanName(name: string): string {
  let s = name;
  for (const p of DIM_PATTERNS) s = s.replace(p, '');
  return s.trim();
}

let _idCounter = 2000;
export function nextId(): number { return _idCounter++; }
export function resetIdCounter(min: number): void { _idCounter = Math.max(_idCounter, min + 1); }

export function consolidateAccounts(rawRows: RawAccount[]): ConsolidatedAccount[] {
  // Group by natural key
  const groups = new Map<string, RawAccount[]>();
  rawRows.forEach(row => {
    const key = deriveNaturalKey(row);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(row);
  });

  const consolidated: ConsolidatedAccount[] = [];

  groups.forEach((rows) => {
    // Pick canonical: prefer summary rows, then shortest account_number
    const sorted = [...rows].sort((a, b) => {
      if (a.summary && !b.summary) return -1;
      if (!a.summary && b.summary) return 1;
      return a.account_number.length - b.account_number.length;
    });
    const canon = sorted[0];

    // Derive canonical number (strip dimensional suffix like -EU, -ProdA)
    const canonNum = canon.account_number.replace(/[-_][A-Z0-9]+$/i, '').trim()
      || canon.account_number;

    // Most frequent type in group
    const freq: Record<string, number> = {};
    rows.forEach(r => { freq[r.account_type] = (freq[r.account_type] || 0) + 1; });
    const bestType = Object.entries(freq).sort((a, b) => b[1] - a[1])[0][0];

    const anyActive = rows.some(r =>
      r.is_active === true || (r.status || '').toLowerCase() === 'active'
    );
    const isSummary = rows.some(r => r.summary === true);
    const subs = [...new Set(rows.map(r => r.subsidiary || r.entity).filter(Boolean))];

    const children: ChildAccount[] = rows.map(r => ({
      code: r.account_number,
      name: r.account_name,
      type: r.account_type,
      status: r.is_active === false ? 'Dormant' : (r.status || 'Active'),
      company: r.subsidiary || r.entity || 'Parent Company',
      merged: false,
    }));

    consolidated.push({
      id: nextId(),
      num: canonNum,
      name: cleanName(canon.account_name),
      type: bestType,
      subOf: canon.subaccount_of || '',
      summary: isSummary,
      subsidiary: subs.join(', ') || 'Parent Company',
      status: anyActive ? 'active' : 'dormant',
      children,
    });
  });

  // Sort by numeric account number
  consolidated.sort((a, b) => (parseInt(a.num) || 0) - (parseInt(b.num) || 0));

  // Fix subOf references to point to canonical consolidated accounts
  const byNum = new Map(consolidated.map(a => [a.num, a]));
  consolidated.forEach(a => {
    if (a.subOf) {
      const rawNum = (a.subOf.match(/^([\w-]+)/) || [])[1] || '';
      const canonNum = rawNum.replace(/[-_][A-Z0-9]+$/i, '');
      const parent = byNum.get(canonNum);
      if (parent) a.subOf = `${parent.num} ${parent.name}`;
    }
  });

  return consolidated;
}

// Apply AI consolidation suggestions on top of rule-based results
export function applyAIConsolidation(
  aiAccounts: Partial<ConsolidatedAccount>[],
  rawRows: RawAccount[]
): ConsolidatedAccount[] {
  // Build a map from natural key to raw rows for child assignment
  const groups = new Map<string, RawAccount[]>();
  rawRows.forEach(row => {
    const key = deriveNaturalKey(row);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(row);
  });

  return aiAccounts.map(a => ({
    id: nextId(),
    num: a.num || '',
    name: a.name || '',
    type: a.type || 'Expense',
    subOf: a.subOf || '',
    summary: a.summary ?? false,
    subsidiary: a.subsidiary || 'Parent Company',
    status: (a.status as ConsolidatedAccount['status']) || 'active',
    children: a.children || [],
  }));
}
