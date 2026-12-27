import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('manifest permissions', () => {
  it('declares every secrets API function used by the addon', () => {
    const manifest = JSON.parse(readFileSync('manifest.json', 'utf8')) as {
      permissions: Array<{ category: string; functions: string[] }>;
    };
    const secretsPermission = manifest.permissions.find(
      (permission) => permission.category === 'secrets',
    );

    expect(secretsPermission?.functions).toContain('set');
    expect(secretsPermission?.functions).toContain('get');
    expect(secretsPermission?.functions).toContain('use');
  });

  it('keeps network bearer auth and secret storage in the manifest', () => {
    const manifest = JSON.parse(readFileSync('manifest.json', 'utf8')) as {
      permissions: Array<{ category: string; functions: string[] }>;
      network: { allowedHosts: string[] };
    };

    expect(manifest.network.allowedHosts).toContain('fundfactsapi.com');
    expect(manifest.network.allowedHosts).toContain('eodhd.com');
    expect(
      manifest.permissions.find((permission) => permission.category === 'network')
        ?.functions,
    ).toContain('request');
    expect(
      manifest.permissions.find((permission) => permission.category === 'secrets')
        ?.functions,
    ).toContain('get');
  });
});
