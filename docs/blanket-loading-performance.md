# Blanket product loading measurements

Measured 2027-01-02 on test.

## Findings

Public Netlify was measured separately from localhost through Chromium CDP Network, Runtime, Performance and Tracing domains. HTTP status was 200. In the original retained cold desktop run, category data arrived at 1,523 ms, selector/details/model were visible at 1,550 ms, and final materials completed at 2,588 ms.

The dependency chain was HTML -> parser-blocking resources and modules -> index JSON -> category JSON -> information/selector and model preparation -> texture processing -> late backside logo request. A direct blanket route does not need to wait for the index. Viewer modules were static catalogue prerequisites. Initial catalogue rendering also repeated the loader call, although the promise cache prevented duplicate network transfer.

Production cold HTML and blocking-resource latency dominate the blank interval. Timeline evidence showed approximately 107 ms cumulative layout time in the first retained production desktop trace. Nested durations overlap and must not be summed as independent elapsed time.

Netlify returned Cache-Control public,max-age=0,must-revalidate with ETags for HTML, category JSON and the selected atlas. Cold responses reported edge misses. The G8 atlas was 44,762 encoded bytes. The alternative G3 image was 523,522 bytes. Hosting/cache settings were not modified.

## Changes

Changed source files:

- assets/blanket-startup.js
- assets/catalogue.js
- assets/blanket-model-source.js
- assets/blanket-css-viewer.js
- products/offset-printing-rubber-blankets.html

This report is the only added documentation file.

- Direct category loading on blanket routes; the index architecture remains for other catalogue consumers.
- Removed redundant initial loader pass, with guards against stale selections.
- Product information and alternatives populate before independent viewer initialization.
- Viewer imports start concurrently without blocking catalogue execution.
- Selected-product logos and textures start together.
- Bounded decoded-original cache supports product switching.
- Existing Inter font is preloaded.
- Existing layer geometry renders while the same final material maps finish processing.
- Accurate loading messages and visible category/model retry actions.
- Failed material processing no longer reports ready.

Geometry, material definitions, UV coordinates, product records and final texture resolution were not changed. No Calculator files were touched.

## Method and limitations

Desktop 1440x1050 and mobile-emulated 390x844, device scale factor 1, on the same Windows Chromium machine and network. These are not physical-phone measurements. No network or CPU throttle was imposed.

Cold runs clear and disable browser cache. Warm runs re-enable cache and navigate through about:blank to ensure a new document. Results are individual samples, not medians. Internet and local scheduling variance remain.

HTML ready is navigation domInteractive. Data ready is category response completion. Visible DOM states are sampled on animation frames. The model must be visible with the CSS 3D renderer selected. Final textures uses the renderer's ready state after decoding and encoding. Controls initialized means the product content and initialized control DOM exist, not a measured real-user input latency.

These models use CSS 3D browser compositing, not a Three.js WebGL upload API. Per-texture GPU upload and OS presentation time could not be isolated. No GPU timings were fabricated.

## Unchanged public production observations

These are repeat observations of the current deployment, not post-deployment results.

### Production desktop

| Metric (ms from navigation) | Cold cache | Warm cache |
|---|---:|---:|
| HTML ready | 1157 | 188 |
| Product data ready | 1288 | 216 |
| Product selector visible | 1411 | 244 |
| Product information visible | 1411 | 244 |
| First visible 3D model | 1411 | 244 |
| Full-resolution textures ready | 2385 | 494 |
| Controls initialized | 1411 | 244 |

### Production mobile

| Metric (ms from navigation) | Cold cache | Warm cache |
|---|---:|---:|
| HTML ready | 192 | 181 |
| Product data ready | 291 | 266 |
| Product selector visible | 315 | 300 |
| Product information visible | 315 | 300 |
| First visible 3D model | 315 | 300 |
| Full-resolution textures ready | 566 | 803 |
| Controls initialized | 315 | 300 |

## Local before/after

### Local desktop, before

| Metric (ms from navigation) | Cold cache | Warm cache |
|---|---:|---:|
| HTML ready | 88 | 28 |
| Product data ready | 120 | 96 |
| Product selector visible | 176 | 156 |
| Product information visible | 176 | 156 |
| First visible 3D model | 176 | 156 |
| Full-resolution textures ready | 372 | 397 |
| Controls initialized | 176 | 156 |

### Local desktop, after

| Metric (ms from navigation) | Cold cache | Warm cache |
|---|---:|---:|
| HTML ready | 45 | 29 |
| Product data ready | 48 | 32 |
| Product selector visible | 146 | 134 |
| Product information visible | 146 | 134 |
| First visible 3D model | 146 | 134 |
| Full-resolution textures ready | 341 | 315 |
| Controls initialized | 146 | 134 |

### Local mobile, before

| Metric (ms from navigation) | Cold cache | Warm cache |
|---|---:|---:|
| HTML ready | 78 | 21 |
| Product data ready | 103 | 69 |
| Product selector visible | 151 | 125 |
| Product information visible | 151 | 125 |
| First visible 3D model | 151 | 125 |
| Full-resolution textures ready | 306 | 300 |
| Controls initialized | 151 | 125 |

### Local mobile, after

| Metric (ms from navigation) | Cold cache | Warm cache |
|---|---:|---:|
| HTML ready | 56 | 29 |
| Product data ready | 59 | 35 |
| Product selector visible | 159 | 116 |
| Product information visible | 159 | 116 |
| First visible 3D model | 159 | 116 |
| Full-resolution textures ready | 344 | 310 |
| Controls initialized | 159 | 116 |

## Interpretation

Desktop cold data completion changed from 120 to 48 ms, information/selector/model from 176 to 146 ms, and final textures from 372 to 341 ms. Warm desktop final textures changed from 397 to 315 ms.

Mobile results were mixed: cold final textures were 306 ms before and 344 ms after. Warm information/selector changed from 125 to 116 ms. An overall mobile speedup is not established by these samples. The shorter dependency chain is confirmed, but production improvement requires separate measurement after an authorized deployment.

## Verification

- Nine requested products passed direct navigation and switching on production and localhost in desktop and mobile viewports.
- Local routes requested one category JSON each, with no unrelated product categories.
- Local material checks verified expected product-specific top colours, layer counts, underside text and dots.
- A blocked local category request produced a retry action and recovered after unblocking.
- A blocked local atlas request preserved information and alternatives, produced a model retry action, and recovered after retry.
- Syntax and git diff --check passed.
- Primary production timing runs captured zero runtime exceptions.
- Existing invalid empty gallery-preview paths remain outside this change.

## Retained evidence

- Original timings and traces: C:\Users\athul\AppData\Local\Temp\moneda-markings-v9Cf46
- Updated local and unchanged production timings/traces: C:\Users\athul\AppData\Local\Temp\moneda-markings-GHitf2
- 36 direct and 36 switching checks: C:\Users\athul\AppData\Local\Temp\moneda-markings-W8h2h9
- Controlled failure screenshot: C:\Users\athul\AppData\Local\Temp\moneda-markings-DAd7eo

## Delivery status

Local implementation only. No commit, push, deployment, Netlify configuration change or production infrastructure operation occurred. Production has not received these corrections.
