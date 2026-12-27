import type { AddonContext, Asset } from '@wealthfolio/addon-sdk';
import { useEffect, useMemo, useState } from 'react';
import { getCachedRecord, setCachedRecord } from '../cache';
import { fetchFundFacts, FundFactsError } from '../fundfacts/client';
import { normalizeFundFacts } from '../fundfacts/normalize';
import type { NormalizedFundFactsRecord } from '../fundfacts/types';
import { buildInventory } from '../inventory';
import { buildGeneratedNotes, mergeGeneratedNotes } from '../notes';
import type { InventoryAsset } from '../types';
import styles from './enrichment.css?inline';

interface Props {
  ctx: AddonContext;
}

type Filter = 'all' | 'fund-like' | 'missing-notes' | 'missing-profile' | 'closed' | 'valid-isin' | 'invalid-isin' | 'failed';

export function EnrichmentPage({ ctx }: Props) {
  const [rows, setRows] = useState<InventoryAsset[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<Filter>('all');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [records, setRecords] = useState<Record<string, NormalizedFundFactsRecord>>({});
  const [previewAssetId, setPreviewAssetId] = useState<string | null>(null);
  const [replaceName, setReplaceName] = useState(false);
  const [mergeNotes, setMergeNotes] = useState(false);
  const [apiKey, setApiKey] = useState('');
  const [results, setResults] = useState<string[]>([]);

  async function reload() {
    setLoading(true);
    setError(null);
    try {
      const inventory = await buildInventory(ctx.api);
      const hydrated = await Promise.all(inventory.map(async (row) => {
        if (!row.isin) return row;
        const cached = await getCachedRecord(ctx.api, row.isin);
        return cached
          ? {
              ...row,
              providerStatus: 'cached' as const,
              lastFetchedAt: cached.fetchedAt,
              lastAppliedAt: cached.appliedAt,
            }
          : row;
      }));
      setRows(hydrated);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load asset inventory.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void reload();
  }, []);

  const filtered = useMemo(() => rows.filter((row) => {
    if (filter === 'fund-like') return row.kind?.toLowerCase().includes('fund') || row.isinStatus === 'valid';
    if (filter === 'missing-notes') return !row.hasNotes;
    if (filter === 'missing-profile') return !row.profileAvailable;
    if (filter === 'closed') return row.positionStatus === 'closed';
    if (filter === 'valid-isin') return row.isinStatus === 'valid';
    if (filter === 'invalid-isin') return row.isinStatus === 'invalid' || row.isinStatus === 'missing';
    if (filter === 'failed') return row.providerStatus === 'failed';
    return true;
  }), [rows, filter]);

  function toggle(asset: InventoryAsset) {
    if (asset.isinStatus !== 'valid' || !asset.isin) return;
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(asset.assetId)) next.delete(asset.assetId);
      else if (next.size < 5) next.add(asset.assetId);
      return next;
    });
  }

  async function saveApiKey() {
    setError(null);
    if (!apiKey.trim()) {
      setError('Enter a FundFacts API key.');
      return;
    }
    try {
      await ctx.api.secrets.set('fundfacts-api-key', apiKey.trim());
      setApiKey('');
      ctx.api.toast.success('FundFacts API key saved securely.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save the API key.');
    }
  }

  async function fetchSelected() {
    if (selected.size === 0) {
      setError('Select at least one asset with a valid ISIN.');
      return;
    }
    if (selected.size > 5) {
      setError('At most five assets may be selected.');
      return;
    }

    setBusy(true);
    setError(null);
    setResults([]);
    const nextRecords = { ...records };
    const selectedRows = rows.filter((row) => selected.has(row.assetId));
    let stop = false;

    for (const row of selectedRows) {
      if (stop || !row.isin) continue;
      const cached = await getCachedRecord(ctx.api, row.isin);
      if (cached) {
        nextRecords[row.assetId] = { ...cached, assetId: row.assetId };
        continue;
      }

      try {
        const envelope = await fetchFundFacts(ctx.api, row.isin);
        const normalized = normalizeFundFacts(envelope, row.assetId);
        await setCachedRecord(ctx.api, normalized);
        nextRecords[row.assetId] = normalized;
        setRows((current) => current.map((item) =>
          item.assetId === row.assetId
            ? { ...item, providerStatus: 'fetched', lastFetchedAt: normalized.fetchedAt }
            : item,
        ));
      } catch (caught) {
        setRows((current) => current.map((item) =>
          item.assetId === row.assetId ? { ...item, providerStatus: 'failed' } : item,
        ));
        if (caught instanceof FundFactsError) {
          if (caught.code === 'unauthorized') setError('FundFacts rejected the API key.');
          else if (caught.code === 'quota') setError('FundFacts quota or burst limit reached.');
          else if (caught.code === 'host_not_approved') setError('Approve fundfactsapi.com in addon network settings.');
          else if (caught.code === 'offline') setError('FundFacts could not be reached.');
          else if (caught.code === 'not_found') setResults((current) => [...current, `${row.name}: no FundFacts factsheet`]);
          else setResults((current) => [...current, `${row.name}: ${caught.message}`]);

          if (['unauthorized', 'quota', 'host_not_approved', 'offline'].includes(caught.code)) {
            stop = true;
          }
        } else {
          setResults((current) => [...current, `${row.name}: provider request failed`]);
        }
      }
    }

    setRecords(nextRecords);
    setPreviewAssetId(selectedRows.find((row) => nextRecords[row.assetId])?.assetId ?? null);
    setBusy(false);
  }

  async function applyPreview() {
    if (!previewAssetId) return;
    const record = records[previewAssetId];
    if (!record) return;
    const row = rows.find((item) => item.assetId === previewAssetId);
    if (!row) return;

    setBusy(true);
    setError(null);
    try {
      const before = await ctx.api.assets.getProfile(previewAssetId);
      const originalName = before.name ?? null;
      const originalNotes = before.notes ?? null;
      const payload: Parameters<typeof ctx.api.assets.updateProfile>[0] = { id: previewAssetId };

      if (replaceName && record.name) payload.name = record.name;
      if (mergeNotes) {
        const enrichedAt = new Date().toISOString();
        const generated = buildGeneratedNotes({
          objective: record.investmentObjective,
          issuer: record.issuer,
          domicile: record.domicile,
          profileCategory: record.profile?.category ?? null,
          riskBand: record.profile?.riskBand ?? null,
          regionFocus: record.profile?.regionFocus ?? null,
          sectorTilt: record.profile?.sectorTilt ?? null,
          sfdrArticle: record.sfdrArticle,
          dataAsOf: record.dataAsOf,
          isin: record.isin,
          enrichedAt,
        });
        payload.notes = mergeGeneratedNotes(originalNotes, generated);
      }

      if (!replaceName && !mergeNotes) {
        setError('Choose at least one explicit profile change.');
        return;
      }
      if (replaceName && originalName && originalName !== row.name) {
        setError('The asset name changed during review. Re-read and review it again.');
        return;
      }

      await ctx.api.assets.updateProfile(payload);
      setResults((current) => [...current, `${row.name}: profile updated`]);
      setRows((current) => current.map((item) =>
        item.assetId === previewAssetId
          ? {
              ...item,
              name: payload.name ?? item.name,
              hasNotes: payload.notes ? payload.notes.trim().length > 0 : item.hasNotes,
              providerStatus: 'cached',
              lastAppliedAt: new Date().toISOString(),
            }
          : item,
      ));
      const cached = await getCachedRecord(ctx.api, record.isin);
      if (cached) {
        await setCachedRecord(ctx.api, {
          ...cached,
          assetId: previewAssetId,
          appliedAt: new Date().toISOString(),
          appliedFields: [
            ...(replaceName ? ['name'] : []),
            ...(mergeNotes ? ['notes'] : []),
          ],
        });
      }
      ctx.api.toast.success('Asset profile updated.');
    } catch (caught) {
      setResults((current) => [...current, `${row.name}: profile update failed`]);
      setError(caught instanceof Error ? caught.message : 'Profile update failed.');
    } finally {
      setBusy(false);
    }
  }

  const preview = previewAssetId ? records[previewAssetId] : null;
  const previewRow = previewAssetId ? rows.find((row) => row.assetId === previewAssetId) : null;
  const cacheHits = selected.size > 0
    ? rows.filter((row) => selected.has(row.assetId) && row.providerStatus === 'cached').length
    : 0;
  const expectedRequests = selected.size - cacheHits;

  return (
    <div className="fund-enricher" style={{ padding: 24 }}>
      <style>{styles}</style>
      <h1>Fund Metadata Enrichment</h1>
      <p>Discover assets with activity history, including closed positions, then fetch and review FundFacts metadata.</p>

      <section className="fe-settings">
        <h2>FundFacts API key</h2>
        <div className="fe-key-row">
          <input
            type="password"
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
            placeholder="FundFacts API key"
          />
          <button type="button" onClick={() => void saveApiKey()} disabled={busy}>Save securely</button>
        </div>
        <small>The key is stored in Wealthfolio secret storage and is injected by the broker.</small>
      </section>

      {error && <div className="fe-error" role="alert">{error}</div>}

      <section className="fe-toolbar">
        <label>
          Filter
          <select value={filter} onChange={(event) => setFilter(event.target.value as Filter)}>
            <option value="all">All activity assets</option>
            <option value="fund-like">Fund-like</option>
            <option value="missing-notes">Missing Notes</option>
            <option value="missing-profile">Missing profile data</option>
            <option value="closed">Closed positions</option>
            <option value="valid-isin">Valid ISIN</option>
            <option value="invalid-isin">Invalid or missing ISIN</option>
            <option value="failed">Failed enrichment</option>
          </select>
        </label>
        <div>
          <strong>{selected.size} of 5 selected</strong>
          <span>Expected provider requests: {expectedRequests}</span>
          <button type="button" onClick={() => void fetchSelected()} disabled={busy || selected.size === 0}>
            Fetch / preview
          </button>
        </div>
      </section>

      {loading ? <p>Loading inventory...</p> : (
        <div className="fe-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Select</th>
                <th>Name</th>
                <th>ISIN / display code</th>
                <th>Status</th>
                <th>Currency</th>
                <th>Notes</th>
                <th>Profile</th>
                <th>Provider</th>
                <th>Last fetch / apply</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((row) => (
                <tr key={row.assetId}>
                  <td>
                    <input
                      type="checkbox"
                      checked={selected.has(row.assetId)}
                      disabled={row.isinStatus !== 'valid'}
                      onChange={() => toggle(row)}
                      aria-label={`Select ${row.name}`}
                    />
                  </td>
                  <td>{row.name}</td>
                  <td>
                    <strong>{row.isin ?? 'Missing ISIN'}</strong>
                    <small>{row.displayCode ?? 'No display code'}</small>
                  </td>
                  <td>{row.positionStatus}</td>
                  <td>{row.currency || 'Unknown'}</td>
                  <td>{row.hasNotes ? 'Present' : 'Missing'}</td>
                  <td>{row.profileAvailable ? 'Present' : 'Missing'}</td>
                  <td>{row.providerStatus}</td>
                  <td>
                    <small>{row.lastFetchedAt ?? 'Never fetched'}</small>
                    <small>{row.lastAppliedAt ?? 'Never applied'}</small>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {preview && previewRow && (
        <section className="fe-preview">
          <h2>Review: {previewRow.name}</h2>
          <div className="fe-comparison">
            <div>
              <h3>Current profile</h3>
              <dl>
                <dt>Name</dt><dd>{previewRow.name}</dd>
                <dt>Display code</dt><dd>{previewRow.displayCode ?? 'None'}</dd>
                <dt>Notes</dt><dd>{previewRow.notes ?? 'None'}</dd>
                <dt>Kind</dt><dd>{previewRow.kind}</dd>
                <dt>Quote mode</dt><dd>{previewRow.quoteMode}</dd>
              </dl>
            </div>
            <div>
              <h3>FundFacts proposal</h3>
              <dl>
                <dt>Name</dt><dd>{preview.name ?? 'Not provided'}</dd>
                <dt>Investment objective</dt><dd>{preview.investmentObjective ?? 'Not provided'}</dd>
                <dt>Issuer / domicile</dt><dd>{[preview.issuer, preview.domicile].filter(Boolean).join(' / ') || 'Not provided'}</dd>
                <dt>Profile</dt><dd>{[
                  preview.profile?.category,
                  preview.profile?.riskBand,
                  preview.profile?.regionFocus,
                  preview.profile?.sectorTilt,
                ].filter(Boolean).join(' / ') || 'Not provided'}</dd>
                <dt>SFDR</dt><dd>{preview.sfdrArticle ?? 'Not provided'}</dd>
                <dt>Data as of</dt><dd>{preview.dataAsOf ?? 'Unknown'}</dd>
              </dl>
            </div>
          </div>

          <label className="fe-choice">
            <input type="checkbox" checked={replaceName} onChange={(event) => setReplaceName(event.target.checked)} />
            Replace populated name explicitly
          </label>
          <label className="fe-choice">
            <input type="checkbox" checked={mergeNotes} onChange={(event) => setMergeNotes(event.target.checked)} />
            Merge generated FundFacts Notes while preserving existing user text
          </label>
          <div className="fe-actions">
            <button type="button" onClick={() => void applyPreview()} disabled={busy || (!replaceName && !mergeNotes)}>
              Confirm and apply
            </button>
            <button type="button" onClick={() => setPreviewAssetId(null)}>Skip</button>
          </div>
        </section>
      )}

      {results.length > 0 && (
        <section className="fe-results">
          <h2>Results</h2>
          <ul>{results.map((result, index) => <li key={`${result}-${index}`}>{result}</li>)}</ul>
        </section>
      )}
    </div>
  );
}
