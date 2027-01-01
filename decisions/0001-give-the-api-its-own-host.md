---
status: accepted
date: 2027-01-01
---

# Give the API its own host

## Context

The API answered below `/api` on the host of the page. The owner decided on 2027-01-01 that the API
of every site and app lives at `api.<domain>`.

## Options

- `/api` on the host of the page: no CORS, and `connect-src` stays `'self'`. Every route in front
  of the site has to split the path.
- `api.<domain>`: one route per host and no prefix in the path. The API needs CORS, and the page
  has to know the address of the API.

## Decision

The API has its own host, and its paths start with the version: `https://api.<domain>/v1/...`. The
host is the chart value `api.ingressHost`. An empty value keeps the API below `/api` on the host of
the page, for an installation with one host.

CORS allows exactly the origin of the page, without credentials.

## Consequences

- The page gets the address at start in `STATIC_SERVER_VAR_API_URL`, and static-server adds it to
  `connect-src`.
- The API gets its address in `OSTENDORF_DEV_API_PUBLIC_URL`. With it the prefix `/api` answers
  404. There is no compatibility layer before 1.0.0.
- The API host needs its own DNS record, certificate and monitor.
- A message of the contact form causes a preflight request, because its body is JSON.
