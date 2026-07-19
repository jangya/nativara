# Open-Meteo OpenAPI fixture

`openapi.yml` is a pinned fixture used to develop and test Nativara's deterministic OpenAPI ingestion path. Its `CurrentWeather` response names match the live Open-Meteo response, correcting an upstream OpenAPI response-schema inconsistency.

- Source repository: <https://github.com/open-meteo/open-meteo>
- Release: [`1.0.0`](https://github.com/open-meteo/open-meteo/releases/tag/1.0.0)
- Source commit: [`25dce9e8b668de95e540494402d9304713185b97`](https://github.com/open-meteo/open-meteo/blob/25dce9e8b668de95e540494402d9304713185b97/openapi.yml)
- Retrieved: 2026-07-18
- Size: 13,300 bytes
- SHA-256: `3815ed7d0c413254503b377bf1905eaa9441fa7e2e73340cd9164fe136f21598`
- Declared API-data license: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

The current upstream repository no longer contains this root-level specification, so the fixture deliberately targets an immutable release commit. To verify it locally:

```bash
shasum -a 256 fixtures/open-meteo/openapi.yml
pnpm test -- tests/open-meteo-fixture.test.ts
```
