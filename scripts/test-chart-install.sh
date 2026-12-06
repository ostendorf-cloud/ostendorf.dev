#!/usr/bin/env bash
#
# Usage: test-chart-install.sh
#
# Builds both images, loads them into a throwaway kind cluster and installs charts/ostendorf.dev
# there with "helm install --wait", once with its default values and once with cvd and Umami
# configured. Both installs read the made up operator and contact recipient of the chart's test
# fixture, since the chart has no default for either. The NetworkPolicy is on in both, so --wait only returns once both pods are ready
# under it. The script then checks per workload that the policy exists, that its selector matches
# the one running pod, that it governs egress and ingress, and that the first egress rule is DNS
# on port 53. A cluster whose CNI does not enforce policy still accepts the object, so the script
# does not probe traffic. The cluster and the kubeconfig are removed on every exit, a failure
# included. Run by the chart-install job in .github/workflows/checks.yaml.
set -euo pipefail

chart="charts/ostendorf.dev"
cluster="ostendorf-dev-install-$$"
tag="kind"
install_timeout="180s"
count=0

workdir="$(mktemp -d "${TMPDIR:-/tmp}/ostendorf-dev-install.XXXXXX")"
# A kubeconfig of its own keeps the run away from the caller's contexts.
export KUBECONFIG="${workdir}/kubeconfig"

cleanup() {
  local status=$?
  if [[ $status -ne 0 && -s $KUBECONFIG ]]; then
    echo "---- cluster state ----" >&2
    kubectl get all,networkpolicy --all-namespaces >&2 || true
    kubectl describe pods --all-namespaces >&2 || true
    echo "---- end cluster state ----" >&2
  fi
  kind delete cluster --name "$cluster" >/dev/null 2>&1 || true
  rm -rf "$workdir"
  exit "$status"
}
trap cleanup EXIT

helm dependency build "$chart"

for image in frontend api; do
  docker build --target "$image" --tag "ostendorf-dev-${image}:${tag}" .
done

kind create cluster --name "$cluster" --wait 120s
for image in frontend api; do
  kind load docker-image --name "$cluster" "ostendorf-dev-${image}:${tag}"
done

# check_policy <namespace> <policy name>
check_policy() {
  local namespace="$1" policy="$2"
  local selector selected got_types dns_port
  selector="$(kubectl --namespace "$namespace" get networkpolicy "$policy" \
    --output "go-template={{range \$k, \$v := .spec.podSelector.matchLabels}}{{\$k}}={{\$v}},{{end}}")"
  selector="${selector%,}"
  if [[ -z $selector ]]; then
    echo "networkpolicy ${policy} has an empty pod selector" >&2
    return 1
  fi
  # The pod the policy selects has to exist and run, or the policy applies to nothing.
  selected="$(kubectl --namespace "$namespace" get pods --selector "$selector" \
    --field-selector status.phase=Running --output name | wc -l | tr -d ' ')"
  if [[ $selected != "1" ]]; then
    echo "networkpolicy ${policy} selects ${selected} running pods with ${selector}, want 1" >&2
    return 1
  fi
  got_types="$(kubectl --namespace "$namespace" get networkpolicy "$policy" \
    --output 'go-template={{range .spec.policyTypes}}{{.}} {{end}}')"
  if [[ " ${got_types}" != *" Egress "* || " ${got_types}" != *" Ingress "* ]]; then
    echo "networkpolicy ${policy} has policy types \"${got_types}\", want Egress and Ingress" >&2
    return 1
  fi
  dns_port="$(kubectl --namespace "$namespace" get networkpolicy "$policy" \
    --output 'go-template={{(index (index .spec.egress 0).ports 0).port}}')"
  if [[ $dns_port != "53" ]]; then
    echo "networkpolicy ${policy} opens port \"${dns_port}\" first, want the DNS port 53" >&2
    return 1
  fi
}

# install_release <values to set, comma separated, or empty>
install_release() {
  local set_values="$1"
  local release namespace
  count=$((count + 1))
  release="site${count}"
  namespace="$release"

  # The chart ships no operator and no contact recipient, and its pods refuse to start
  # without them. The fixture holds invented values on the reserved domain example.test.
  # It is a values file, not --set, because --set turns the numeric postal code into a number.
  local args=(
    --values "${chart}/tests/fixtures/operator.yaml"
    --set "frontend.image.repository=ostendorf-dev-frontend"
    --set "frontend.image.tag=${tag}"
    --set "frontend.image.pullPolicy=Never"
    --set "api.image.repository=ostendorf-dev-api"
    --set "api.image.tag=${tag}"
    --set "api.image.pullPolicy=Never"
  )
  if [[ -n $set_values ]]; then
    args+=(--set "$set_values")
  fi
  echo "installing ${chart} as ${release} with: ${set_values:-defaults}"
  helm install "$release" "$chart" \
    --namespace "$namespace" \
    --create-namespace \
    "${args[@]}" \
    --wait \
    --timeout "$install_timeout"

  local deployed
  deployed="$(helm list --namespace "$namespace" --deployed --filter "^${release}\$" --short)"
  if [[ $deployed != "$release" ]]; then
    echo "release ${release} is not in status deployed" >&2
    helm list --namespace "$namespace" --all >&2 || true
    return 1
  fi

  check_policy "$namespace" "${release}-ostendorf-dev-frontend"
  check_policy "$namespace" "${release}-ostendorf-dev-api"
}

install_release ""
# Every target the pods may reach is configured, so every egress rule renders as well.
install_release "config.cvd.url=http://cvd.cv.svc.cluster.local:8080,\
config.umami.url=https://umami.example.org,\
config.umami.websiteId=3b6f1a52-7c1e-4d8e-9a43-0f5d2c8e1b77,\
api.networkPolicy.cvd.to[0].podSelector.matchLabels.app=cvd,\
frontend.networkPolicy.umami.to[0].ipBlock.cidr=203.0.113.10/32"

echo "chart install test passed for ${count} release(s)"
