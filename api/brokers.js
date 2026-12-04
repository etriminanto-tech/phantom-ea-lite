const CONNECTORS = [
  {
    id: "bitunix",
    name: "Bitunix",
    category: "crypto",
    status: "public_market_readonly",
    demoMode: true,
    capabilities: ["ticker", "candles"],
    accountConnection: "not_configured",
    note: "Public market data only. No private account access and no order endpoints."
  },
  {
    id: "exness",
    name: "Exness",
    category: "forex_cfd",
    status: "not_connected",
    demoMode: true,
    capabilities: [],
    accountConnection: "requires_official_eligible_api",
    note: "Requires an officially supported API access path. Mobile MT5 does not run desktop Expert Advisors."
  },
  {
    id: "generic",
    name: "Broker API adapter",
    category: "multi_asset",
    status: "adapter_template",
    demoMode: true,
    capabilities: [],
    accountConnection: "requires_broker_official_api",
    note: "A broker can be added only after its official API, demo environment, authentication and market-data rules are verified."
  }
];

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=300");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("X-Phantom-Mode", "demo-only");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  return res.status(200).json({
    ok: true,
    product: "Phantom EA Lite",
    architecture: "universal-multi-broker",
    executionMode: "simulation_only",
    liveTradingEnabled: false,
    withdrawalsEnabled: false,
    connectors: CONNECTORS,
    security: {
      acceptsApiSecretsFromClient: false,
      privateBrokerCredentialsConfigured: false,
      orderEndpointsAvailable: false
    },
    updatedAt: new Date().toISOString()
  });
}
