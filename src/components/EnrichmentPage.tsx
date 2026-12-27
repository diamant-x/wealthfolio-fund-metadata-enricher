import type { AddonContext } from '@wealthfolio/addon-sdk';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  getCachedRecord,
  setAssetEnrichmentMarker,
  setCachedRecord,
} from '../cache';
import { fetchFundFacts, FundFactsError } from '../fundfacts/client';
import { normalizeFundFacts } from '../fundfacts/normalize';
import type { NormalizedFundFactsRecord } from '../fundfacts/types';
import { buildInventory } from '../inventory';
import {
  filterInventoryRows,
  isSelectableInventoryAsset,
  sortInventoryRows,
  validateSelection,
} from '../inventory-state';
import type { InventoryFilter } from '../inventory-state';
import { buildGeneratedNotes, mergeGeneratedNotes } from '../notes';
import type { InventoryAsset } from '../types';
import styles from './enrichment.css?inline';

const API_KEY_CONFIGURED_KEY = 'fundfacts-api-key-configured';

interface Props {
  ctx: AddonContext;
}

export function EnrichmentPage({ ctx }: Props) {
  const [rows, setRows] = useState<InventoryAsset[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<InventoryFilter>('actionable');
  const [includeEnriched, setIncludeEnriched] = useState(false);
  const [showExcluded, setShowExcluded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [records, setRecords] = useState<Record<string, NormalizedFundFactsRecord>>({});
  const [previewAssetId, setPreviewAssetId] = useState<string | null>(null);
  const [replaceName, setReplaceName] = useState(false);
  const [mergeNotes, setMergeNotes] = useState(false);
  const [apiKey, setApiKey] = useState('');
  const [apiKeyConfiguredAt, setApiKeyConfiguredAt] = useState<string | null>(null);
  const [apiKeyStatusLoading, setApiKeyStatusLoading] = useState(true);
  const [editingApiKey, setEditingApiKey] = useState(false);
  const apiKeySavedThisSession = useRef(false);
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
    void ctx.api.storage.get(API_KEY_CONFIGURED_KEY)
      .then((value) => {
        if (!apiKeySavedThisSession.current) {
          setApiKeyConfiguredAt(
            value && value !== 'false'
              ? value === 'true' ? 'Configured' : value
              : null,
          );
        }
      })
      .catch(() => {
        ctx.api.logger.warn('Could not read the FundFacts API key status.');
      })
      .finally(() => {
        setApiKeyStatusLoading(false);
      });
  }, []);

  const filtered = useMemo(
    () => sortInventoryRows(
      filterInventoryRows(rows, filter, includeEnriched, showExcluded),
    ),
    [rows, filter, includeEnriched, showExcluded],
  );

  useEffect(() => {
    setSelected((previous) => {
      const visibleIds = new Set(
        filtered
          .filter((row) => isSelectableInventoryAsset(row, includeEnriched))
          .map((row) => row.assetId),
      );
      return new Set([...previous].filter((assetId) => visibleIds.has(assetId)));
    });
  }, [filtered, includeEnriched]);

  function toggle(asset: InventoryAsset) {
    if (!isSelectableInventoryAsset(asset, includeEnriched)) return;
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
      apiKeySavedThisSession.current = true;
      setApiKey('');
      const configuredAt = new Date().toISOString();
      setApiKeyConfiguredAt(configuredAt);
      setApiKeyStatusLoading(false);
      setEditingApiKey(false);
      try {
        await ctx.api.storage.set(API_KEY_CONFIGURED_KEY, configuredAt);
      } catch {
        ctx.api.logger.warn('FundFacts API key saved, but its status flag was not persisted.');
      }
      ctx.api.toast.success('FundFacts API key saved securely.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save the API key.');
    }
  }

  async function fetchSelected() {
    let selectedRows;
    try {
      selectedRows = validateSelection(
        [...selected],
        rows,
        includeEnriched,
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Review the asset selection.');
      return;
    }
    if (selectedRows.length === 0) {
      setError('Select at least one eligible asset with a valid ISIN.');
      return;
    }

    setBusy(true);
    setError(null);
    setResults([]);
    const nextRecords: Record<string, NormalizedFundFactsRecord> = {};
    let stop = false;

    try {
      for (const row of selectedRows) {
        if (stop || !row.isin) continue;
        try {
          const cached = await getCachedRecord(ctx.api, row.isin);
          if (cached) {
            nextRecords[row.assetId] = { ...cached, assetId: row.assetId };
            continue;
          }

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
            setResults((current) => [...current, `${row.name}: provider cache or request failed`]);
          }
        }
      }
    } finally {
      setRecords(nextRecords);
      setPreviewAssetId(selectedRows.find((row) => nextRecords[row.assetId])?.assetId ?? null);
      setReplaceName(false);
      setMergeNotes(false);
      setBusy(false);
    }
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

      if (replaceName && !record.name) {
        setError('FundFacts did not provide a name to apply.');
        return;
      }
      if (replaceName) payload.name = record.name ?? null;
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

      if (Object.keys(payload).length === 1) {
        setError('Choose at least one explicit profile change.');
        return;
      }
      if (replaceName && originalName && originalName !== row.name) {
        setError('The asset name changed during review. Re-read and review it again.');
        return;
      }
      if (mergeNotes && (originalNotes ?? '') !== (row.notes ?? '')) {
        setError('The asset Notes changed during review. Re-read and review them again.');
        return;
      }

      const updated = await ctx.api.assets.updateProfile(payload);
      const appliedAt = new Date().toISOString();
      const appliedFields = Object.keys(payload).filter((field) => field !== 'id');
      let markerSaved = false;
      try {
        await setAssetEnrichmentMarker(ctx.api, {
          schemaVersion: 1,
          assetId: previewAssetId,
          isin: record.isin,
          appliedAt,
          appliedFields,
          profileSnapshot: {
            ...(replaceName ? { name: updated.name ?? null } : {}),
            ...(mergeNotes ? { notes: updated.notes ?? null } : {}),
          },
        });
        markerSaved = true;
      } catch {
        try {
          await setCachedRecord(ctx.api, {
            ...record,
            assetId: previewAssetId,
            appliedAt,
            appliedFields,
          });
          setResults((current) => [
            ...current,
            `${row.name}: profile updated and recovery marker saved`,
          ]);
        } catch {
          setResults((current) => [
            ...current,
            `${row.name}: profile updated, but addon enrichment state could not be saved`,
          ]);
          setError('The profile changed, but its enrichment status could not be persisted.');
          return;
        }
      }
      setResults((current) => [...current, `${row.name}: profile updated`]);
      setRows((current) => current.map((item) =>
        item.assetId === previewAssetId
          ? {
              ...item,
              name: payload.name ?? item.name,
              hasNotes: payload.notes ? payload.notes.trim().length > 0 : item.hasNotes,
              notes: updated.notes ?? item.notes,
              providerStatus: 'cached',
              enrichmentState: 'enriched',
              enrichmentAppliedAt: appliedAt,
              enrichmentAppliedFields: appliedFields,
              lastAppliedAt: appliedAt,
            }
          : item,
      ));
      if (markerSaved) {
        try {
          await setCachedRecord(ctx.api, {
            ...record,
            assetId: previewAssetId,
            appliedAt,
            appliedFields,
          });
        } catch {
          ctx.api.logger.warn(
            `FundFacts cache application metadata for asset ${previewAssetId} was not saved.`,
          );
        }
      }
      const nextPreviewId = previewRows.find(
        (queuedRow) => queuedRow.assetId !== previewAssetId,
      )?.assetId ?? null;
      setRecords((current) => {
        const next = { ...current };
        delete next[previewAssetId];
        return next;
      });
      setPreviewAssetId(nextPreviewId);
      setReplaceName(false);
      setMergeNotes(false);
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
  const previewRows = rows.filter((row) => Boolean(records[row.assetId]));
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
        <div className="fe-settings-heading">
          <div>
            <h2>FundFacts API key</h2>
            <span className={
              apiKeyStatusLoading
                ? 'fe-key-status fe-key-status--checking'
                : apiKeyConfiguredAt
                  ? 'fe-key-status fe-key-status--configured'
                  : 'fe-key-status fe-key-status--unconfirmed'
            }>
              {apiKeyStatusLoading
                ? 'Checking configuration...'
                : apiKeyConfiguredAt
                  ? 'Configured securely for this addon'
                  : 'Configuration not confirmed'}
            </span>
          </div>
          {!editingApiKey && !apiKeyStatusLoading && (
            <button type="button" onClick={() => setEditingApiKey(true)} disabled={busy}>
              {apiKeyConfiguredAt ? 'Replace API key' : 'Add API key'}
            </button>
          )}
        </div>
        {editingApiKey && (
          <div className="fe-key-editor">
            <div className="fe-key-row">
              <input
                type="password"
                autoComplete="off"
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                placeholder="Enter FundFacts API key"
              />
              <button type="button" onClick={() => void saveApiKey()} disabled={busy}>
                Save securely
              </button>
              <button
                type="button"
                onClick={() => {
                  setApiKey('');
                  setEditingApiKey(false);
                }}
                disabled={busy}
              >
                Cancel
              </button>
            </div>
            <small>
              The key is stored in Wealthfolio secret storage and is never shown again.
            </small>
          </div>
        )}
        {!editingApiKey && apiKeyConfiguredAt && (
          <small>
            Saved for this addon
            {apiKeyConfiguredAt !== 'Configured'
              ? ` on ${new Date(apiKeyConfiguredAt).toLocaleString()}`
              : ''}
            . Use Replace API key only when rotating it.
          </small>
        )}
        {!editingApiKey && !apiKeyStatusLoading && !apiKeyConfiguredAt && (
          <small>
            The addon does not store a readable key. Add or re-enter the key to
            confirm secure configuration.
          </small>
        )}
      </section>

      {error && <div className="fe-error" role="alert">{error}</div>}

      <section className="fe-toolbar">
        <label>
          Filter
          <select
            value={filter}
            onChange={(event) => {
              const nextFilter = event.target.value as InventoryFilter;
              setFilter(nextFilter);
              if (nextFilter === 'enriched') setIncludeEnriched(true);
            }}
          >
            <option value="actionable">Needs enrichment</option>
            <option value="all">All eligible assets</option>
            <option value="enriched">Already enriched</option>
            <option value="missing-notes">Missing Notes</option>
            <option value="missing-profile">Missing profile data</option>
            <option value="closed">Closed positions</option>
            <option value="valid-isin">Valid ISIN</option>
            <option value="invalid-isin">Invalid or missing ISIN</option>
            <option value="failed">Failed enrichment</option>
          </select>
        </label>
        <label className="fe-inline-toggle">
          <input
            type="checkbox"
            checked={includeEnriched}
            onChange={(event) => {
              setIncludeEnriched(event.target.checked);
              if (event.target.checked && filter === 'enriched') setFilter('enriched');
            }}
          />
          Include enriched assets
        </label>
        <label className="fe-inline-toggle">
          <input
            type="checkbox"
            checked={showExcluded}
            onChange={(event) => {
              setShowExcluded(event.target.checked);
              if (event.target.checked) setFilter('all');
            }}
          />
          Show excluded non-funds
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
                <th>Type</th>
                <th>Enrichment</th>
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
                      disabled={!isSelectableInventoryAsset(row, includeEnriched)}
                      title={
                        row.candidateKind === 'non-fund'
                          ? 'Excluded because Wealthfolio classifies this asset as a non-fund'
                          : row.isinStatus !== 'valid'
                            ? 'A valid ISIN is required before provider selection'
                            : row.enrichmentState === 'enriched' && !includeEnriched
                              ? 'Enable Include enriched assets to select this row'
                              : 'Select for enrichment'
                      }
                      onChange={() => toggle(row)}
                      aria-label={`Select ${row.name}`}
                    />
                  </td>
                  <td>{row.name}</td>
                  <td>
                    <strong>{row.isin ?? 'Missing ISIN'}</strong>
                    <small>{row.displayCode ?? 'No display code'}</small>
                    <small>{row.isinStatus}</small>
                  </td>
                  <td>
                    <strong>{row.candidateKind}</strong>
                    <small>{row.nativeClassification?.name ?? 'Unclassified / review candidate'}</small>
                    {row.excludedReason && <small>{row.excludedReason}</small>}
                  </td>
                  <td>
                    <strong>{row.enrichmentState}</strong>
                    <small>{row.enrichmentAppliedAt ?? 'Never applied'}</small>
                    <small>{row.enrichmentAppliedFields.join(', ') || 'No applied fields'}</small>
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
          {previewRows.length > 1 && (
            <div className="fe-preview-queue" aria-label="Fetched assets to review">
              {previewRows.map((queuedRow) => (
                <button
                  key={queuedRow.assetId}
                  type="button"
                  onClick={() => {
                    setPreviewAssetId(queuedRow.assetId);
                    setReplaceName(false);
                    setMergeNotes(false);
                  }}
                  disabled={busy}
                  aria-pressed={queuedRow.assetId === previewAssetId}
                >
                  {queuedRow.name}
                </button>
              ))}
            </div>
          )}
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
            <input
              type="checkbox"
              checked={replaceName}
              disabled={!preview.name}
              onChange={(event) => setReplaceName(event.target.checked)}
            />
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
            <button
              type="button"
              onClick={() => {
                const remainingRows = previewRows.filter(
                  (queuedRow) => queuedRow.assetId !== previewAssetId,
                );
                setRecords((current) => {
                  const next = { ...current };
                  if (previewAssetId) delete next[previewAssetId];
                  return next;
                });
                setPreviewAssetId(remainingRows[0]?.assetId ?? null);
                setReplaceName(false);
                setMergeNotes(false);
              }}
            >
              Skip
            </button>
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
