#!/usr/bin/env bash
#
# Starts the container image given as $1, of the kind $2 ("frontend" or
# "api"), and asserts it serves its part of the site the way the Helm chart
# runs it: health, readiness and metrics on the metrics listener, and on the
# public one the prerendered home page in each language, robots.txt and the
# sitemap for the frontend, or a JSON 404 and no page for the API. Run by
# the docker-build job in .github/workflows/checks.yaml right after it
# builds and loads the image, so this never needs a registry.
set -euo pipefail

if [[ $# -ne 2 || ($2 != "frontend" && $2 != "api") ]]; then
  echo "usage: $0 <image-ref> frontend|api" >&2
  exit 1
fi

image="$1"
kind="$2"
container="ostendorf-dev-smoke-$$"
base_url="http://127.0.0.1:8080"
metrics_url="http://127.0.0.1:9090"
ready_timeout=30
fail=0

cleanup() {
  local status=$?
  if [[ $status -ne 0 ]]; then
    echo "---- ${container} logs ----" >&2
    docker logs "$container" 2>&1 || true
    echo "---- end ${container} logs ----" >&2
  fi
  docker rm --force "$container" >/dev/null 2>&1 || true
  exit "$status"
}
trap cleanup EXIT

# ALLOW_PLAIN_HTTP matches docker-compose.yaml's own local run: this script
# talks to the container directly over plain HTTP, with nothing terminating
# TLS in front of it, unlike the chart's own default.
#
# The API starts without CVD_URL, since cvd is optional. The smoke test sets
# none, so the API holds no cv source and answers the 503 not_configured
# placeholder, which also proves the image runs with no cvd at all.
#
# Both images refuse to start without their required values, and neither holds
# a default for them: the frontend names the operator in the imprint and the
# privacy page, and the API needs the contact recipient. The values below are
# invented, on the reserved domain example.org, and name nobody.
operator_name="Example Operator"
env_args=(--env "ALLOW_PLAIN_HTTP=true")
case "$kind" in
  frontend)
    env_args+=(
      --env "OPERATOR_NAME=${operator_name}"
      --env "OPERATOR_STREET=Smoke Street 1"
      --env "OPERATOR_POSTAL_CODE=12345"
      --env "OPERATOR_CITY=Smokeville"
      --env "OPERATOR_EMAIL=contact@example.org"
    )
    ;;
  api)
    env_args+=(--env "CONTACT_TO=inbox@example.org")
    ;;
esac
docker run \
  --detach \
  --name "$container" \
  --publish "127.0.0.1:8080:8080" \
  --publish "127.0.0.1:9090:9090" \
  "${env_args[@]}" \
  "$image" >/dev/null

# wait_for_health polls /healthz on the metrics listener for up to
# ready_timeout seconds, failing immediately once the container itself
# has exited rather than waiting out the full timeout for a process that
# is already gone.
wait_for_health() {
  local elapsed=0 state exit_code
  while ((elapsed < ready_timeout)); do
    state="$(docker inspect --format '{{.State.Running}}' "$container" 2>/dev/null || echo false)"
    if [[ $state != "true" ]]; then
      exit_code="$(docker inspect --format '{{.State.ExitCode}}' "$container" 2>/dev/null || echo unknown)"
      echo "${container} exited early with code ${exit_code}" >&2
      return 1
    fi
    if curl --fail --silent --show-error --max-time 2 "${metrics_url}/healthz" >/dev/null 2>&1; then
      return 0
    fi
    sleep 1
    elapsed=$((elapsed + 1))
  done
  echo "timed out after ${ready_timeout}s waiting for /healthz" >&2
  return 1
}

if ! wait_for_health; then
  exit 1
fi

# assert_status and assert_contains each record a failure and keep going,
# checking every route rather than stopping at the first failure. Both
# default to base_url, the public listener; a third argument points at a
# different one, the metrics listener's metrics_url.
assert_status() {
  local path="$1" want="$2" url="${3:-$base_url}" got
  got="$(curl --silent --output /dev/null --write-out '%{http_code}' "${url}${path}")" || got=""
  if [[ $got != "$want" ]]; then
    echo "GET ${url}${path}: want status ${want}, got \"${got}\"" >&2
    fail=1
  fi
}

assert_contains() {
  local path="$1" needle="$2" url="${3:-$base_url}" body
  body="$(curl --silent "${url}${path}")" || body=""
  if [[ $body != *"$needle"* ]]; then
    echo "GET ${url}${path}: missing \"${needle}\"" >&2
    fail=1
  fi
}

assert_lacks() {
  local path="$1" needle="$2" url="${3:-$base_url}" body
  body="$(curl --silent "${url}${path}")" || body=""
  if [[ $body == *"$needle"* ]]; then
    echo "GET ${url}${path}: still contains \"${needle}\"" >&2
    fail=1
  fi
}

assert_status "/healthz" "200" "$metrics_url"
assert_status "/readyz" "200" "$metrics_url"
assert_status "/metrics" "200" "$metrics_url"

# The public listener answers none of the metrics routes.
assert_status "/metrics" "404"

case "$kind" in
  frontend)
    # <h1 is structural markup of the home page, not copy: it exists only
    # in the prerendered page, never in the empty SPA shell dist/index.html.
    # Asserting on it proves the prerendered HTML survived into this image.
    assert_status "/en/" "200"
    assert_contains "/en/" "<h1"
    assert_status "/de/" "200"
    assert_contains "/de/" "<h1"
    assert_status "/en/imprint" "200"
    assert_status "/de/privacy" "200"
    # The operator facts come from the environment. The imprint and the
    # privacy page carry the injected name, and no placeholder is left.
    assert_contains "/en/imprint" "$operator_name"
    assert_contains "/de/privacy" "$operator_name"
    assert_lacks "/en/imprint" "__OSTENDORF_DEV_OPERATOR__"
    assert_status "/en/contact" "200"
    assert_status "/de/contact" "200"
    assert_status "/robots.txt" "200"
    assert_status "/sitemap.xml" "200"
    # The frontend serves no API: the Ingress routes /api to the API image.
    assert_status "/api/v1/anything" "404"
    ;;
  api)
    # The API serves no page: every path but the cv route, under /api or not,
    # is govue's JSON 404.
    assert_status "/api/v1/anything" "404"
    assert_contains "/api/v1/anything" "\"error\""
    assert_status "/en/" "404"
    assert_status "/sitemap.xml" "404"
    # The cv route knows only de and en. With no cvd configured a known
    # language answers the 503 placeholder, and readiness stays 200 above
    # because it never depends on cvd.
    assert_status "/api/cv/fr" "404"
    assert_status "/api/cv/de" "503"
    assert_contains "/api/cv/de" "\"not_configured\""
    # The contact form has no challenge key and no mail server here, so its
    # challenge route answers the same 503 placeholder and the API stays up.
    assert_status "/api/v1/contact/challenge" "503"
    assert_contains "/api/v1/contact/challenge" "\"not_configured\""
    ;;
esac

if [[ $fail -ne 0 ]]; then
  echo "smoke test failed" >&2
  exit 1
fi

echo "smoke test passed"
