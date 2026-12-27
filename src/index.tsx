import type { AddonContext, AddonEnableFunction } from '@wealthfolio/addon-sdk';
import { EnrichmentPage } from './components/EnrichmentPage';

let addonContext: AddonContext | undefined;

function EnrichmentRoute() {
  return addonContext ? <EnrichmentPage ctx={addonContext} /> : null;
}

const enable: AddonEnableFunction = (context) => {
  addonContext = context;
  context.router.add({
    id: 'wealthfolio-fund-metadata-enricher',
    path: '/addons/wealthfolio-fund-metadata-enricher',
    component: EnrichmentRoute,
  });
  context.onDisable(() => {
    addonContext = undefined;
  });
};

export default enable;
