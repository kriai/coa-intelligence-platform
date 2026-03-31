import type { RawAccount, DiagResults } from '../../types';
import { DIM_PATTERNS, deriveNaturalKey } from './consolidation';

const TODAY = new Date('2026-03-30');

export function computeDiagnostics(rawRows: RawAccount[]): DiagResults {
  const cutoff = new Date(TODAY);
  cutoff.setMonth(cutoff.getMonth() - 18); // 18 months ago

  const total = rawRows.length;

  // Bloat score
  let encCount = rawRows.filter(r => r.encoded_dimensions_in_name === true).length;
  if (encCount === 0) {
    encCount = rawRows.filter(r =>
      DIM_PATTERNS.some(p => p.test(r.account_name))
    ).length;
  }
  const bloatScore = total > 0 ? Math.round((encCount / total) * 100) : 0;

  // Optimized target = unique natural keys
  const keys = new Set(rawRows.map(r => deriveNaturalKey(r)));
  const optimizedTarget = keys.size;
  const reductionPct = total > 0
    ? Math.round(((total - optimizedTarget) / total) * 100)
    : 0;

  // Dimensions found
  const dimCols: Record<string, string> = {
    region: 'Region', department: 'Department', product: 'Product',
    channel: 'Channel', currency: 'Currency', entity: 'Entity', subsidiary: 'Subsidiary',
  };
  const foundDims: string[] = [];
  for (const [col, label] of Object.entries(dimCols)) {
    if (rawRows.some(r => {
      const v = (r as unknown as Record<string, unknown>)[col];
      return v && String(v).trim();
    })) {
      foundDims.push(label);
    }
  }

  // Dormant
  const dormant = rawRows.filter(r => {
    if (!r.last_posting_date) return false;
    const d = new Date(r.last_posting_date);
    return !isNaN(d.getTime()) && d < cutoff;
  }).length;

  // Duplicates
  let dupCount = rawRows.filter(r => r.duplicate_natural_account === true).length;
  if (dupCount === 0) {
    const kc: Record<string, number> = {};
    rawRows.forEach(r => {
      const k = deriveNaturalKey(r);
      kc[k] = (kc[k] || 0) + 1;
    });
    dupCount = rawRows.filter(r => kc[deriveNaturalKey(r)] > 1).length;
  }

  // Orphan parents
  let orphanCount = rawRows.filter(r => r.orphan_parent_flag === true).length;
  if (orphanCount === 0) {
    const refParents = new Set(
      rawRows
        .map(r => r.subaccount_of)
        .filter(Boolean)
        .map(s => (s.match(/^([\w-]+)/) || [])[1])
        .filter(Boolean)
    );
    orphanCount = rawRows.filter(
      r => r.summary === true && !refParents.has(r.account_number)
    ).length;
  }

  // Numbering gaps within same 1000-block
  const nums = [...new Set(
    rawRows.map(r => parseInt(r.account_number)).filter(n => !isNaN(n) && n > 0)
  )].sort((a, b) => a - b);
  let gapCount = 0;
  for (let i = 1; i < nums.length; i++) {
    const diff = nums[i] - nums[i - 1];
    if (diff > 0 && diff > 100 &&
      Math.floor(nums[i] / 1000) === Math.floor(nums[i - 1] / 1000)) {
      gapCount++;
    }
  }

  return {
    total, bloatScore, encCount, optimizedTarget, reductionPct, foundDims,
    issues: { dimensional: encCount, duplicates: dupCount, dormant, orphans: orphanCount, gaps: gapCount },
  };
}
