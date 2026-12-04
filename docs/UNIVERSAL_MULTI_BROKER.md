# Phantom EA Lite — Universal Multi-Broker (Android + Cloud)

## Current operating boundary

- Simulation only. No live orders, withdrawals, or broker account mutations.
- Android is the control surface; Vercel serverless functions provide cloud endpoints.
- Broker integrations must use each broker's official API and documented demo/sandbox environment.
- Never collect API secrets in chat or browser local storage.

## Connector contract

Each connector should implement these server-side operations:

1. `getCapabilities()` — declare supported instruments, market data, demo support and authentication requirements.
2. `getTicker(symbol)` and `getCandles(symbol, timeframe, limit)` — read-only market data.
3. `getDemoAccount()` and `getDemoPositions()` — only after a broker's official demo API is verified.
4. No order-placement method is part of this phase. Do not add live execution or withdrawals.

## Connector status

| Connector | Status | Current capability |
| --- | --- | --- |
| Bitunix | Public read-only | Existing public Futures ticker and candle proxy for BTCUSDT/ETHUSDT |
| Exness | Not connected | Requires verification of an official, eligible API path; MT5 Android is not a desktop EA runtime |
| Generic broker | Adapter template | Add only after official API and demo environment are confirmed |

## Android-only workflow

1. User opens Phantom EA Lite on Android.
2. UI calls the cloud connector registry.
3. UI requests public/read-only market data from a connector.
4. Strategy engine computes signals and paper-trades locally or through a future demo ledger.
5. Cloud monitoring is a later phase; browser background execution is not guaranteed.

## Required gates before adding a broker

- Verify official API documentation and account eligibility.
- Verify demo/sandbox support and instrument symbol mapping.
- Keep credentials server-side in encrypted environment secrets.
- Restrict API permissions to read-only for initial integration.
- Add rate limits, request signing, audit logs and secret rotation.
- Test disconnects, stale prices, malformed payloads and rate limits.
- Keep live order routes absent until separately authorized and safety-reviewed.

## Known limitations

A universal adapter does not mean every mobile trading app can be controlled. Brokers without an official API or supported integration cannot be safely connected. A cloud server also cannot run an Android app's internal EA or bypass broker platform restrictions.
