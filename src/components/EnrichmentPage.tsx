import type { AddonContext } from '@wealthfolio/addon-sdk';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  getCachedRecord,
  getEodhdCachedRecord,
  markCachedRecordApplied,
  persistAssetEnrichmentMarker,
  persistRawCachedRecord,
  persistEodhdCachedRecord,
  setAssetEnrichmentMarker,
  setEodhdCachedRecord,
  setRawCachedRecord,
} from '../cache';
import { FundFactsError } from '../fundfacts/client';
import type { NormalizedFundFactsRecord } from '../fundfacts/types';
import { mergeAssetProfileUpdate } from '../profile-update';
import { EodhdError } from '../providers/eodhd/client';
import { fetchFundMetadataWithFallback } from '../providers/fallback';
import type { ProviderFetchResult } from '../providers/fallback';
import { buildInventory } from '../inventory';
import {
  filterInventoryRows,
  isSelectableInventoryAsset,
  shouldUseCachedFundFacts,
  sortInventoryRows,
  validateSelection,
} from '../inventory-state';
import type { InventoryFilter } from '../inventory-state';
import { buildGeneratedNotes, mergeGeneratedNotes } from '../notes';
import type { InventoryAsset } from '../types';
import styles from './enrichment.css?inline';

const API_KEY_CONFIGURED_KEY = 'fundfacts-api-key-configured';
const EODHD_KEY_CONFIGURED_KEY = 'eodhd-api-key-configured';

interface Props {
  ctx: AddonContext;
}

async function newestCachedRecord(
  api: AddonContext['api'],
  isin: string,
  assetId: string,
): Promise<NormalizedFundFactsRecord | null> {
  const [fundFacts, eodhd] = await Promise.all([
    getCachedRecord(api, isin, assetId),
    getEodhdCachedRecord(api, isin, assetId),
  ]);
  if (fundFacts && eodhd) {
    return Date.parse(fundFacts.fetchedAt) >= Date.parse(eodhd.fetchedAt)
      ? fundFacts
      : eodhd;
  }
  return fundFacts ?? eodhd;
}

function cacheFreshness(row: InventoryAsset): string {
  if (!row.lastFetchedAt) return 'No cache';
  if (row.providerStatus === 'fetched') return 'Fetched · cache not saved';
  if (row.providerStatus === 'failed') return 'Fetch failed';
  if (row.cacheExpiresAt && Date.parse(row.cacheExpiresAt) <= Date.now()) {
    return 'Cached · stale';
  }
  return 'Cached · available';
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
  const [eodhdApiKey, setEodhdApiKey] = useState('');
  const [apiKeyConfiguredAt, setApiKeyConfiguredAt] = useState<string | null>(null);
  const [apiKeyStatusLoading, setApiKeyStatusLoading] = useState(true);
  const [editingApiKey, setEditingApiKey] = useState(false);
  const [editingEodhdApiKey, setEditingEodhdApiKey] = useState(false);
  const [eodhdKeyConfiguredAt, setEodhdKeyConfiguredAt] = useState<string | null>(null);
  const apiKeySavedThisSession = useRef(false);
  const [results, setResults] = useState<string[]>([]);
  const [forceRefresh, setForceRefresh] = useState<Set<string>>(new Set());

  async function reload() {
    setLoading(true);
    setError(null);
    try {
      const inventory = await buildInventory(ctx.api);
      const hydrated = await Promise.all(inventory.map(async (row) => {
        if (!row.isin) return row;
        const fundFacts = await getCachedRecord(ctx.api, row.isin, row.assetId);
        const eodhd = await getEodhdCachedRecord(ctx.api, row.isin, row.assetId);
        const selected = fundFacts && eodhd
          ? Date.parse(fundFacts.fetchedAt) >= Date.parse(eodhd.fetchedAt)
            ? fundFacts
            : eodhd
          : fundFacts ?? eodhd;
        return selected
          ? {
              ...row,
              providerStatus: 'cached' as const,
              cacheProvider: selected.provider,
              lastFetchedAt: selected.fetchedAt,
              cacheExpiresAt: selected.expiresAt ?? null,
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
    void ctx.api.storage.get(EODHD_KEY_CONFIGURED_KEY)
      .then((value) => setEodhdKeyConfiguredAt(
        value && value !== 'false'
          ? value === 'true' ? 'Configured' : value
          : null,
      ))
      .catch(() => {
        ctx.api.logger.warn('Could not read the EODHD API key status.');
      });
  }, []);

  const filtered = useMemo(
    () => sortInventoryRows(
      filterInventoryRows(rows, filter, includeEnriched, showExcluded),
    ),
    [rows, filter, includeEnriched, showExcluded],
  );

  useEffect(() => {
    const visibleIds = new Set(
      filtered
        .filter((row) => isSelectableInventoryAsset(row, includeEnriched))
        .map((row) => row.assetId),
    );
    setSelected((previous) => {
      return new Set([...previous].filter((assetId) => visibleIds.has(assetId)));
    });
    setForceRefresh((previous) =>
      new Set([...previous].filter((assetId) => visibleIds.has(assetId))),
    );
  }, [filtered, includeEnriched]);

  function toggle(asset: InventoryAsset) {
    if (!isSelectableInventoryAsset(asset, includeEnriched)) return;
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(asset.assetId)) {
        next.delete(asset.assetId);
        setForceRefresh((refresh) => {
          const nextRefresh = new Set(refresh);
          nextRefresh.delete(asset.assetId);
          return nextRefresh;
        });
      }
      else if (next.size < 5) next.add(asset.assetId);
      return next;
    });
  }

  function toggleForceRefresh(asset: InventoryAsset) {
    if (!isSelectableInventoryAsset(asset, includeEnriched)) return;
    const removing = forceRefresh.has(asset.assetId);
    if (!removing && !selected.has(asset.assetId) && selected.size >= 5) {
      setError('At most five assets may be selected for a forced download.');
      return;
    }
    setForceRefresh((previous) => {
      const next = new Set(previous);
      if (removing) next.delete(asset.assetId);
      else next.add(asset.assetId);
      return next;
    });
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(asset.assetId) || next.size < 5) next.add(asset.assetId);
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

  async function saveEodhdApiKey() {
    setError(null);
    if (!eodhdApiKey.trim()) {
      setError('Enter an EODHD API key.');
      return;
    }
    try {
      await ctx.api.secrets.set('eodhd-api-key', eodhdApiKey.trim());
      const configuredAt = new Date().toISOString();
      setEodhdApiKey('');
      setEodhdKeyConfiguredAt(configuredAt);
      setEditingEodhdApiKey(false);
      try {
        await ctx.api.storage.set(EODHD_KEY_CONFIGURED_KEY, configuredAt);
      } catch {
        ctx.api.logger.warn('EODHD API key saved, but its status flag was not persisted.');
      }
      ctx.api.toast.success('EODHD API key saved securely.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save the EODHD API key.');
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
    const batchResults = new Map<string, ProviderFetchResult>();
    const batchFailures = new Map<string, unknown>();
    let stop = false;

    try {
      for (const row of selectedRows) {
        if (stop || !row.isin) continue;
        try {
          const batchFailure = batchFailures.get(row.isin);
          if (batchFailure) throw batchFailure;
          const batchResult = batchResults.get(row.isin);
          if (batchResult) {
            nextRecords[row.assetId] = {
              ...batchResult.record,
              assetId: row.assetId,
            };
            try {
              if (batchResult.fundFactsRawJson) {
                await persistRawCachedRecord(ctx.api, row.assetId, {
                  schemaVersion: 2,
                  provider: 'FundFacts',
                  isin: row.isin,
                  sourceUrl: batchResult.record.sourceUrl,
                  fetchedAt: batchResult.record.fetchedAt,
                  rawJson: batchResult.fundFactsRawJson,
                  appliedAssetId: null,
                  appliedAt: null,
                  appliedFields: [],
                });
              }
              if (batchResult.eodhdCache) {
                await persistEodhdCachedRecord(
                  ctx.api,
                  row.assetId,
                  batchResult.eodhdCache,
                );
              }
              setRows((current) => current.map((item) =>
                item.assetId === row.assetId
                  ? {
                      ...item,
                      providerStatus: 'cached',
                      cacheProvider: batchResult.record.provider,
                      lastFetchedAt: batchResult.record.fetchedAt,
                      cacheExpiresAt: batchResult.record.expiresAt ?? null,
                    }
                  : item,
              ));
            } catch {
              ctx.api.logger.warn(
                `Durable cache for duplicate ISIN asset ${row.assetId} could not be saved.`,
              );
            }
            continue;
          }
          const cached = shouldUseCachedFundFacts(
            row,
            forceRefresh.has(row.assetId),
          )
            ? await newestCachedRecord(ctx.api, row.isin, row.assetId)
            : null;
          if (cached) {
            nextRecords[row.assetId] = { ...cached, assetId: row.assetId };
            continue;
          }

          const fetchedAt = new Date().toISOString();
          const fetched = await fetchFundMetadataWithFallback(
            ctx.api,
            row.isin,
            row.assetId,
            fetchedAt,
          );
          batchResults.set(row.isin, fetched);
          const normalized = fetched.record;
          const eodhdCache = fetched.eodhdCache;
          if (fetched.fallbackReason) {
            setResults((current) => [
              ...current,
              `${row.name}: ${fetched.fallbackReason}; used EODHD fallback`,
            ]);
          }
          const rawCache = normalized.provider === 'FundFacts' && fetched.fundFactsRawJson ? {
            schemaVersion: 2 as const,
            provider: 'FundFacts' as const,
            isin: row.isin,
            sourceUrl: normalized.sourceUrl,
            fetchedAt,
            rawJson: fetched.fundFactsRawJson,
            appliedAssetId: null,
            appliedAt: null,
            appliedFields: [],
          } : null;
          let cacheSaved = false;
          try {
            if (rawCache) await setRawCachedRecord(ctx.api, rawCache);
            if (eodhdCache) await setEodhdCachedRecord(ctx.api, eodhdCache);
            cacheSaved = true;
          } catch {
            ctx.api.logger.warn(
              `FundFacts session cache for asset ${row.assetId} could not be saved.`,
            );
          }
          try {
            if (rawCache) await persistRawCachedRecord(ctx.api, row.assetId, rawCache);
            if (eodhdCache) await persistEodhdCachedRecord(ctx.api, row.assetId, eodhdCache);
            cacheSaved = true;
          } catch {
            setResults((current) => [
              ...current,
              `${row.name}: fetched, but durable provider-config cache could not be saved`,
            ]);
          }
          if (!cacheSaved) {
            setResults((current) => [
              ...current,
              `${row.name}: fetched for preview, but no cache copy could be saved`,
            ]);
          }
          nextRecords[row.assetId] = normalized;
          setRows((current) => current.map((item) =>
            item.assetId === row.assetId
              ? {
                  ...item,
                  providerStatus: cacheSaved ? 'cached' : 'fetched',
                  cacheProvider: normalized.provider,
                  lastFetchedAt: normalized.fetchedAt,
                  cacheExpiresAt: normalized.expiresAt ?? null,
                }
              : item,
          ));
        } catch (caught) {
          if (row.isin) batchFailures.set(row.isin, caught);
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
          } else if (caught instanceof EodhdError) {
            if (caught.code === 'unauthorized') setError('EODHD rejected or lacks an API key.');
            else if (caught.code === 'quota') setError('EODHD rate limit reached.');
            else if (caught.code === 'host_not_approved') setError('Approve eodhd.com in addon network settings.');
            else if (caught.code === 'not_found') setResults((current) => [...current, `${row.name}: no EODHD fallback coverage`]);
            else if (caught.code === 'ambiguous') setResults((current) => [...current, `${row.name}: ${caught.message}`]);
            else if (caught.code === 'offline') setError('EODHD could not be reached.');
            else setResults((current) => [...current, `${row.name}: ${caught.message}`]);
            if (['unauthorized', 'quota', 'offline', 'host_not_approved'].includes(caught.code)) stop = true;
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
      setForceRefresh((current) => {
        const next = new Set(current);
        selectedRows.forEach((row) => next.delete(row.assetId));
        return next;
      });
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
      const changes: Partial<Parameters<typeof ctx.api.assets.updateProfile>[0]> = {};

      if (replaceName && !record.name) {
        setError('FundFacts did not provide a name to apply.');
        return;
      }
      if (replaceName) changes.name = record.name ?? null;
      if (mergeNotes) {
        const enrichedAt = new Date().toISOString();
        const generated = buildGeneratedNotes({
          objective: record.investmentObjective,
          issuer: record.issuer,
          manager: record.manager ?? null,
          domicile: record.domicile,
          profileCategory: record.profile?.category ?? record.subAsset ?? record.assetClass ?? null,
          riskBand: record.profile?.riskBand ?? null,
          regionFocus: record.profile?.regionFocus ?? null,
          sectorTilt: record.profile?.sectorTilt ?? null,
          sfdrArticle: record.sfdrArticle,
          dataAsOf: record.dataAsOf,
          isin: record.isin,
          enrichedAt,
          provider: record.provider,
          proposedTags: record.proposedTags,
        });
        changes.notes = mergeGeneratedNotes(originalNotes, generated);
      }

      if (Object.keys(changes).length === 0) {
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

      const payload = mergeAssetProfileUpdate(before, changes);
      const updated = await ctx.api.assets.updateProfile(payload);
      const appliedAt = new Date().toISOString();
      const appliedFields = Object.keys(changes);
      const applicationMarker = {
        schemaVersion: 1 as const,
        assetId: previewAssetId,
        isin: record.isin,
        appliedAt,
        appliedFields,
        profileSnapshot: {
          ...(replaceName ? { name: updated.name ?? null } : {}),
          ...(mergeNotes ? { notes: updated.notes ?? null } : {}),
        },
      };
      try {
        await setAssetEnrichmentMarker(ctx.api, applicationMarker);
      } catch {
        ctx.api.logger.warn(
          `Session FundFacts application marker for asset ${previewAssetId} could not be saved.`,
        );
      }
      setResults((current) => [...current, `${row.name}: profile updated`]);
      let durableStateSaved = false;
      try {
        await persistAssetEnrichmentMarker(ctx.api, applicationMarker);
        durableStateSaved = true;
      } catch {
        ctx.api.logger.warn(
          `Durable FundFacts application marker for asset ${previewAssetId} could not be saved.`,
        );
      }
      let cacheApplicationSaved = false;
      try {
        if (record.provider === 'FundFacts') {
          cacheApplicationSaved = await markCachedRecordApplied(
            ctx.api,
            previewAssetId,
            record.isin,
            appliedAt,
            appliedFields,
          );
        } else {
          cacheApplicationSaved = row.providerStatus === 'cached';
        }
        if (!cacheApplicationSaved && row.providerStatus !== 'cached') {
          setResults((current) => [
            ...current,
            `${row.name}: profile updated, but cache application state was not saved`,
          ]);
        }
      } catch {
        ctx.api.logger.warn(
          `FundFacts cache application metadata for asset ${previewAssetId} was not saved.`,
        );
      }
      setRows((current) => current.map((item) =>
        item.assetId === previewAssetId
          ? {
              ...item,
              name: changes.name ?? item.name,
              hasNotes: changes.notes ? changes.notes.trim().length > 0 : item.hasNotes,
              notes: updated.notes ?? item.notes,
              providerStatus: row.providerStatus === 'cached' || cacheApplicationSaved
                ? 'cached'
                : 'fetched',
              enrichmentState: 'enriched',
              enrichmentAppliedAt: appliedAt,
              enrichmentAppliedFields: appliedFields,
              lastAppliedAt: appliedAt,
            }
          : item,
      ));
      if (!durableStateSaved) {
        setError('The profile changed, but durable enrichment state could not be saved.');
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
  const expectedCallCost = selectedRowsWithCacheState();

  function selectedRowsWithCacheState(): string {
    const uncached = new Set(
      rows.filter(
        (row) => selected.has(row.assetId)
          && !shouldUseCachedFundFacts(row, forceRefresh.has(row.assetId)),
      ).map((row) => row.isin)
        .filter((isin): isin is string => Boolean(isin)),
    ).size;
    return uncached === 0
      ? '0 (cache only)'
      : `${uncached} FundFacts + up to ${uncached * 11} EODHD fallback calls`;
  }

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
        <div className="fe-provider-key">
          <div className="fe-settings-heading">
            <div>
              <h3>EODHD fallback API key</h3>
              <span className={
                eodhdKeyConfiguredAt
                  ? 'fe-key-status fe-key-status--configured'
                  : 'fe-key-status fe-key-status--unconfirmed'
              }>
                {eodhdKeyConfiguredAt
                  ? 'Configured securely for fallback'
                  : 'Not confirmed'}
              </span>
            </div>
            {!editingEodhdApiKey && (
              <button
                type="button"
                onClick={() => setEditingEodhdApiKey(true)}
                disabled={busy}
              >
                {eodhdKeyConfiguredAt ? 'Replace EODHD key' : 'Add EODHD key'}
              </button>
            )}
          </div>
          {editingEodhdApiKey && (
            <div className="fe-key-row">
              <input
                type="password"
                autoComplete="off"
                value={eodhdApiKey}
                onChange={(event) => setEodhdApiKey(event.target.value)}
                placeholder="Enter EODHD API key"
              />
              <button type="button" onClick={() => void saveEodhdApiKey()} disabled={busy}>
                Save securely
              </button>
              <button
                type="button"
                onClick={() => {
                  setEodhdApiKey('');
                  setEditingEodhdApiKey(false);
                }}
                disabled={busy}
              >
                Cancel
              </button>
            </div>
          )}
        </div>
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
          <span>Expected provider requests: {expectedCallCost}</span>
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
                  <td>
                    <strong>{cacheFreshness(row)}</strong>
                    <small>{row.cacheProvider ?? row.providerStatus}</small>
                    {row.providerStatus === 'cached' && (
                      <button
                        className="fe-cache-action"
                        type="button"
                        disabled={!isSelectableInventoryAsset(row, includeEnriched)}
                        aria-pressed={forceRefresh.has(row.assetId)}
                        onClick={() => toggleForceRefresh(row)}
                      >
                        {forceRefresh.has(row.assetId)
                          ? 'Force download selected'
                          : 'Force new download'}
                      </button>
                    )}
                  </td>
                  <td>
                    <small>{row.lastFetchedAt ?? 'Never fetched'}</small>
                    <small>{row.cacheExpiresAt ? `Expires ${row.cacheExpiresAt}` : ''}</small>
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
              <h3>{preview.provider} proposal</h3>
              <dl>
                <dt>Provider</dt><dd>{preview.provider}</dd>
                <dt>Name</dt><dd>{preview.name ?? 'Not provided'}</dd>
                <dt>Investment objective</dt><dd>{preview.investmentObjective ?? 'Not provided'}</dd>
                <dt>Manager / domicile</dt><dd>{[
                  preview.manager ?? preview.issuer,
                  preview.domicile,
                ].filter(Boolean).join(' / ') || 'Not provided'}</dd>
                <dt>Fund currency / holdings</dt><dd>{[
                  preview.fundCurrency,
                  preview.holdingsCount === null || preview.holdingsCount === undefined
                    ? null
                    : `${preview.holdingsCount} holdings`,
                ].filter(Boolean).join(' / ') || 'Not provided'}</dd>
                <dt>Instrument</dt><dd>{[
                  preview.securityType,
                  preview.structure,
                  preview.shareClass,
                ].filter(Boolean).join(' / ') || 'Not provided'}</dd>
                <dt>Profile</dt><dd>{[
                  preview.profile?.category,
                  preview.subAsset,
                  preview.assetClass,
                  preview.profile?.riskBand,
                  preview.profile?.regionFocus,
                  preview.profile?.sectorTilt,
                ].filter(Boolean).join(' / ') || 'Not provided'}</dd>
                <dt>SFDR</dt><dd>{preview.sfdrArticle ?? 'Not provided'}</dd>
                <dt>Data as of</dt><dd>{preview.dataAsOf ?? 'Unknown'}</dd>
              </dl>
            </div>
          </div>

          <div className="fe-taxonomy-preview">
            <h3>Wealthfolio classification proposals (manual)</h3>
            {([
              ['Instrument Type', preview.proposedTags.instrument_type],
              ['Risk Category', preview.proposedTags.risk_category ?? []],
              ['Asset Classes', preview.proposedTags.asset_classes],
              ['Industries (GICS)', preview.proposedTags.industries_gics],
              ['Regions', preview.proposedTags.regions],
            ] as const).map(([label, tags]) => (
              <div key={label} className="fe-taxonomy-row">
                <strong>{label}</strong>
                {tags.length === 0 ? (
                  <span>No proposal</span>
                ) : (
                  <ul>
                    {tags.map((tag, index) => (
                      <li key={`${tag.taxonomyId}-${tag.key}-${index}`}>
                        {tag.label}
                        {' '}
                        <code>[{tag.key ?? 'unmapped'}]</code>
                        {tag.weight == null ? '' : ` — ${tag.weight}%`}
                        {tag.mappingStatus === 'unmapped'
                          ? ` (raw: ${tag.rawLabel})`
                          : ''}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
            <small>
              Proposals are generated for manual review in Wealthfolio; the host
              addon API cannot write classifications yet.
            </small>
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
