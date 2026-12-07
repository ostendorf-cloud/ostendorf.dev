# Changelog

## v0.1.0 (2026-12-07)

### Breaking Changes

- **chart:** move the metrics port to its own ClusterIP Service ([#134](https://github.com/ostendorf-cloud/ostendorf.dev/pull/134))

### Features

- **legal:** show a status line when the operator is missing ([#132](https://github.com/ostendorf-cloud/ostendorf.dev/pull/132))
- **api:** count the contact mail with the shared mail metric ([#131](https://github.com/ostendorf-cloud/ostendorf.dev/pull/131))
- **operator:** read the operator facts from the deployment ([#128](https://github.com/ostendorf-cloud/ostendorf.dev/pull/128))
- **chart:** add ServiceMonitor and always admit the admin port scraper ([#118](https://github.com/ostendorf-cloud/ostendorf.dev/pull/118))
- **chart:** validate trusted proxies and require a controller source ([#108](https://github.com/ostendorf-cloud/ostendorf.dev/pull/108))
- **contact:** add the contact form ([#105](https://github.com/ostendorf-cloud/ostendorf.dev/pull/105))
- **chart:** render the NetworkPolicy through ostendorf-netpol ([#92](https://github.com/ostendorf-cloud/ostendorf.dev/pull/92))
- **api:** serve and show the certificates of the cv ([#89](https://github.com/ostendorf-cloud/ostendorf.dev/pull/89))
- **web:** show the skills and tools with their evidence ([#88](https://github.com/ostendorf-cloud/ostendorf.dev/pull/88))
- **web:** add the projects index and project pages ([#84](https://github.com/ostendorf-cloud/ostendorf.dev/pull/84))
- **content:** read the cv document from cvd at runtime ([#76](https://github.com/ostendorf-cloud/ostendorf.dev/pull/76))
- build and deploy the frontend and the API as two images ([#83](https://github.com/ostendorf-cloud/ostendorf.dev/pull/83))
- **web:** generate the ostendorf.dev theme from two seed colours ([#39](https://github.com/ostendorf-cloud/ostendorf.dev/pull/39))
- **legal:** serve the imprint and privacy pages with the govue routes ([#38](https://github.com/ostendorf-cloud/ostendorf.dev/pull/38))
- **analytics:** count page views with govue and Umami ([#36](https://github.com/ostendorf-cloud/ostendorf.dev/pull/36))
- **web:** add the page shell, one route table and prerendered HTML ([#16](https://github.com/ostendorf-cloud/ostendorf.dev/pull/16))

### Bug Fixes

- **deps:** update govue to v0.18.0 ([#136](https://github.com/ostendorf-cloud/ostendorf.dev/pull/136))
- **deps:** update module github.com/ostendorf-cloud/cv to v0.1.0 ([#135](https://github.com/ostendorf-cloud/ostendorf.dev/pull/135))
- **deps:** update github.com/ostendorf-cloud/cv digest to 460cf04 ([#116](https://github.com/ostendorf-cloud/ostendorf.dev/pull/116))
- **deps:** update govue to v0.16.0 ([#125](https://github.com/ostendorf-cloud/ostendorf.dev/pull/125))
- **chart:** count a comma-only trusted proxy value as empty ([#111](https://github.com/ostendorf-cloud/ostendorf.dev/pull/111))
- **deps:** update github.com/ostendorf-cloud/cv digest to 11caafd ([#106](https://github.com/ostendorf-cloud/ostendorf.dev/pull/106))
- **deps:** update github.com/ostendorf-cloud/cv digest to a9d3b0a ([#97](https://github.com/ostendorf-cloud/ostendorf.dev/pull/97))
- **deps:** update govue to v0.15.0 ([#102](https://github.com/ostendorf-cloud/ostendorf.dev/pull/102))
- **deps:** update github.com/ostendorf-cloud/cv digest to 083b2d9 ([#95](https://github.com/ostendorf-cloud/ostendorf.dev/pull/95))
- **api:** serve project and certificate evidence only ([#91](https://github.com/ostendorf-cloud/ostendorf.dev/pull/91))
- **deps:** update github.com/ostendorf-cloud/cv digest to de63b35 ([#85](https://github.com/ostendorf-cloud/ostendorf.dev/pull/85))
- **build:** start web:build once per target ([#82](https://github.com/ostendorf-cloud/ostendorf.dev/pull/82))
- **ci:** use the client id for the release app token ([#81](https://github.com/ostendorf-cloud/ostendorf.dev/pull/81))
- **tasks:** run the web build once per task invocation ([#80](https://github.com/ostendorf-cloud/ostendorf.dev/pull/80))
- **deps:** update govue to v0.12.0 ([#72](https://github.com/ostendorf-cloud/ostendorf.dev/pull/72))
- **test:** split srcset the way the HTML Standard defines it ([#67](https://github.com/ostendorf-cloud/ostendorf.dev/pull/67))
