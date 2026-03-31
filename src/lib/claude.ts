import Anthropic from '@anthropic-ai/sdk';
import type { RawAccount, ConsolidatedAccount, AISuggestion } from '../types';
import { NS_TYPES } from '../types';
import { normalizeRow, detectColumns } from './utils/columnMapping';

function makeClient(apiKey: string): Anthropic {
  return new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
}

const SYSTEM_EXTRACTOR = `You are a financial data extractor specializing in Chart of Accounts (CoA) documents.
Extract all account entries from the provided document and return a JSON array.
Each object must have these exact fields:
- account_number: string (the GL account code/number)
- account_name: string (the account name/description)
- account_type: string (must be one of: ${NS_TYPES.join(', ')})
- subaccount_of: string (parent account reference, empty if top-level)
- summary: boolean (true if this is a parent/header account)
- subsidiary: string (entity or company name, empty if not present)
- status: string ("Active" or "Dormant")
- balance: number (numeric balance, 0 if not present)
- last_posting_date: string (ISO date string, empty if not present)

Return ONLY the JSON array, no other text or markdown.`;

const SYSTEM_CONSOLIDATOR = `You are a NetSuite Chart of Accounts expert.
Given a list of legacy accounts, consolidate them by stripping dimensional suffixes
(region, product, currency, department) from account names and numbers.

NetSuite numbering convention:
- 1000-1999: Assets (Bank 1000s, AR 1100s, Other Current 1200s, Fixed 1500s)
- 2000-2999: Liabilities (AP 2000s, Accrued 2100s, Long Term 2500s)
- 3000-3999: Equity
- 4000-4999: Revenue/Income
- 5000-5999: COGS
- 6000-6999: Operating Expenses
- 7000-7999: Other Expenses

Return a JSON array of consolidated account objects with fields:
num, name, type (valid NetSuite type), subOf (empty string or "ParentNum ParentName"),
summary (boolean), subsidiary (string), status ("active"|"dormant"|"new"), children (empty array).

Return ONLY the JSON array, no other text.`;

const SYSTEM_REVIEWER = `You are a NetSuite Chart of Accounts compliance expert.
Review the provided accounts and identify issues:
1. Account type mismatches (e.g., expense account in 1000-1999 range)
2. Account names over 60 characters
3. Invalid NetSuite account types
4. Subaccount Of format issues (must be "Number Name" not "Number: Name")
5. Accounts that would duplicate NetSuite system accounts

Return a JSON array of suggestion objects with fields:
- accountId: number (the account's id field)
- field: string ("type", "name", "subOf", "num")
- current: string (current value)
- suggested: string (suggested replacement value)
- reason: string (brief explanation)

Return ONLY the JSON array, no other text.`;

// ─── 1. Parse PDF / Image ─────────────────────────────────────────────────────

export async function parsePdfOrImage(
  file: File,
  apiKey: string,
  onProgress?: (msg: string) => void
): Promise<RawAccount[]> {
  const client = makeClient(apiKey);
  onProgress?.('Reading file...');

  const buffer = await file.arrayBuffer();
  const base64 = btoa(
    new Uint8Array(buffer).reduce((data, byte) => data + String.fromCharCode(byte), '')
  );

  const mediaType = file.type || (file.name.endsWith('.pdf') ? 'application/pdf' : 'image/png');

  onProgress?.('Sending to Claude for extraction...');

  const response = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 8192,
    system: SYSTEM_EXTRACTOR,
    messages: [{
      role: 'user',
      content: [
        {
          type: 'document' as const,
          source: {
            type: 'base64' as const,
            media_type: mediaType as 'application/pdf',
            data: base64,
          },
        } as Anthropic.DocumentBlockParam,
        {
          type: 'text',
          text: 'Extract all chart of accounts data from this document. Return only the JSON array.',
        },
      ],
    }],
  });

  onProgress?.('Parsing extracted data...');

  const text = response.content[0].type === 'text' ? response.content[0].text : '';
  const jsonMatch = text.match(/\[[\s\S]*\]/);
  if (!jsonMatch) throw new Error('Claude did not return valid JSON array');

  const rawObjects: Record<string, unknown>[] = JSON.parse(jsonMatch[0]);
  // Normalize using our column mapper
  const headers = Object.keys(rawObjects[0] || {});
  const colMap = detectColumns(headers);
  const results: RawAccount[] = [];
  rawObjects.forEach(obj => {
    const n = normalizeRow(obj, colMap);
    if (n) results.push(n);
  });
  return results;
}

// ─── 2. Smart Consolidation ──────────────────────────────────────────────────

export async function smartConsolidate(
  rawAccounts: RawAccount[],
  apiKey: string,
  onProgress?: (msg: string) => void
): Promise<Partial<ConsolidatedAccount>[]> {
  const client = makeClient(apiKey);

  // Send unique natural keys + sample data (max 500 rows to stay within token limit)
  const sample = rawAccounts.slice(0, 500).map(r => ({
    num: r.account_number,
    name: r.account_name,
    type: r.account_type,
    parent: r.subaccount_of,
    subsidiary: r.subsidiary,
    status: r.status,
    dims: [r.region, r.department, r.product, r.channel].filter(Boolean),
  }));

  onProgress?.(`Sending ${sample.length} sample accounts to Claude...`);

  const response = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 8192,
    system: SYSTEM_CONSOLIDATOR,
    messages: [{
      role: 'user',
      content: `Consolidate these legacy accounts into a clean NetSuite Chart of Accounts:\n\n${JSON.stringify(sample, null, 2)}\n\nReturn the consolidated accounts as a JSON array.`,
    }],
  });

  onProgress?.('Processing AI suggestions...');

  const text = response.content[0].type === 'text' ? response.content[0].text : '';
  const jsonMatch = text.match(/\[[\s\S]*\]/);
  if (!jsonMatch) throw new Error('Claude did not return valid JSON array');

  return JSON.parse(jsonMatch[0]);
}

// ─── 3. Suggest Fixes ────────────────────────────────────────────────────────

export async function suggestFixes(
  accounts: ConsolidatedAccount[],
  apiKey: string,
  onProgress?: (msg: string) => void
): Promise<AISuggestion[]> {
  const client = makeClient(apiKey);

  const accountSummary = accounts.slice(0, 300).map(a => ({
    id: a.id,
    num: a.num,
    name: a.name,
    type: a.type,
    subOf: a.subOf,
    status: a.status,
  }));

  onProgress?.('Reviewing CoA with Claude...');

  const response = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 4096,
    system: SYSTEM_REVIEWER,
    messages: [{
      role: 'user',
      content: `Review this Chart of Accounts for NetSuite compliance issues:\n\n${JSON.stringify(accountSummary, null, 2)}\n\nReturn suggestions as a JSON array.`,
    }],
  });

  onProgress?.('Processing suggestions...');

  const text = response.content[0].type === 'text' ? response.content[0].text : '';
  const jsonMatch = text.match(/\[[\s\S]*\]/);
  if (!jsonMatch) return [];

  const suggestions: AISuggestion[] = JSON.parse(jsonMatch[0]);
  return suggestions.filter(s =>
    typeof s.accountId === 'number' &&
    typeof s.field === 'string' &&
    typeof s.suggested === 'string'
  );
}
