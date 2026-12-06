{{/*
Expand the name of the chart.
*/}}
{{- define "ostendorf-dev.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{/*
Create a default fully qualified app name.
We truncate at 63 chars because some Kubernetes name fields are limited to
this (by the DNS naming spec).
*/}}
{{- define "ostendorf-dev.fullname" -}}
{{- if .Values.fullnameOverride -}}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{- $name := default .Chart.Name .Values.nameOverride -}}
{{- if contains $name .Release.Name -}}
{{- .Release.Name | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{- printf "%s-%s" .Release.Name $name | trunc 63 | trimSuffix "-" -}}
{{- end -}}
{{- end -}}
{{- end -}}

{{/*
Create chart name and version as used by the chart label.
*/}}
{{- define "ostendorf-dev.chart" -}}
{{- printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{/*
The site is two workloads deployed together, one release and one version tag:
the frontend (the pages) and the API. Each has its own fullname, selector
labels, common labels and ServiceAccount name. Every selector uses a different
app.kubernetes.io/name: sharing one would make each Service and each
NetworkPolicy select the pods of both instead of just their own.
*/}}

{{/*
Release labels of an object that belongs to no single part, the Ingress and the
HTTPRoute, which route to the frontend and the API alike: the release and the
site, no part's name and no component.
*/}}
{{- define "ostendorf-dev.release.labels" -}}
helm.sh/chart: {{ include "ostendorf-dev.chart" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
app.kubernetes.io/part-of: {{ include "ostendorf-dev.name" . }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end -}}

{{/*
Frontend fullname: the release's own fullname with "-frontend" appended.
*/}}
{{- define "ostendorf-dev.frontend.fullname" -}}
{{- printf "%s-frontend" (include "ostendorf-dev.fullname" .) | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{/*
Frontend selector labels. Deliberately excludes app.kubernetes.io/version: a
selector must stay stable across an image upgrade, matchLabels is immutable
once a Deployment exists.
*/}}
{{- define "ostendorf-dev.frontend.selectorLabels" -}}
app.kubernetes.io/name: {{ include "ostendorf-dev.name" . }}-frontend
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end -}}

{{/*
Frontend common labels.
*/}}
{{- define "ostendorf-dev.frontend.labels" -}}
helm.sh/chart: {{ include "ostendorf-dev.chart" . }}
{{ include "ostendorf-dev.frontend.selectorLabels" . }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
app.kubernetes.io/component: frontend
app.kubernetes.io/part-of: {{ include "ostendorf-dev.name" . }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end -}}

{{/*
Frontend ServiceAccount name.
*/}}
{{- define "ostendorf-dev.frontend.serviceAccountName" -}}
{{- if .Values.frontend.serviceAccount.create -}}
{{- default (include "ostendorf-dev.frontend.fullname" .) .Values.frontend.serviceAccount.name -}}
{{- else -}}
{{- default "default" .Values.frontend.serviceAccount.name -}}
{{- end -}}
{{- end -}}

{{/*
API fullname: the release's own fullname with "-api" appended.
*/}}
{{- define "ostendorf-dev.api.fullname" -}}
{{- printf "%s-api" (include "ostendorf-dev.fullname" .) | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{/*
API selector labels; see the frontend's for why they exclude the version.
*/}}
{{- define "ostendorf-dev.api.selectorLabels" -}}
app.kubernetes.io/name: {{ include "ostendorf-dev.name" . }}-api
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end -}}

{{/*
API common labels.
*/}}
{{- define "ostendorf-dev.api.labels" -}}
helm.sh/chart: {{ include "ostendorf-dev.chart" . }}
{{ include "ostendorf-dev.api.selectorLabels" . }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
app.kubernetes.io/component: api
app.kubernetes.io/part-of: {{ include "ostendorf-dev.name" . }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end -}}

{{/*
API ServiceAccount name.
*/}}
{{- define "ostendorf-dev.api.serviceAccountName" -}}
{{- if .Values.api.serviceAccount.create -}}
{{- default (include "ostendorf-dev.api.fullname" .) .Values.api.serviceAccount.name -}}
{{- else -}}
{{- default "default" .Values.api.serviceAccount.name -}}
{{- end -}}
{{- end -}}

{{/*
The metrics Service of one workload. Called with a dict: "root" (the root
context) and "part" (frontend or api). The name is <fullname>-metrics, the
contract of the ostendorf-netpol library chart.
*/}}
{{- define "ostendorf-dev.metricsServiceName" -}}
{{- printf "%s-metrics" (include (printf "ostendorf-dev.%s.fullname" .part) .root) | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{/*
Labels of the metrics Service: the labels of the workload with the component
replaced by metrics, which the ServiceMonitor selects. The main Service never
carries that component. Called with the same dict as the name.
*/}}
{{- define "ostendorf-dev.metricsServiceLabels" -}}
{{- mergeOverwrite (include (printf "ostendorf-dev.%s.labels" .part) .root | fromYaml) (dict "app.kubernetes.io/component" "metrics") | toYaml -}}
{{- end -}}

{{/*
The metrics Service of one workload: ClusterIP, fixed, and only the port
metrics. The pod selector stays the selector labels of the workload.
*/}}
{{- define "ostendorf-dev.metricsService" -}}
{{- $values := index .root.Values .part -}}
apiVersion: v1
kind: Service
metadata:
  name: {{ include "ostendorf-dev.metricsServiceName" . }}
  labels:
    {{- include "ostendorf-dev.metricsServiceLabels" . | nindent 4 }}
spec:
  type: ClusterIP
  ports:
    - name: metrics
      port: {{ $values.service.metricsPort }}
      targetPort: metrics
      protocol: TCP
  selector:
    {{- include (printf "ostendorf-dev.%s.selectorLabels" .part) .root | nindent 4 }}
{{- end -}}

{{/*
The trusted proxy list as both workloads and the route guard read it: the value
of config.trustedProxyCidrs trimmed, or empty when it holds no entry. A value of
only commas and whitespace holds no entry, since the application trims every
entry and drops an empty one. One helper keeps the guard and TRUSTED_PROXIES in
agreement: a value the guard refuses is never rendered.
*/}}
{{- define "ostendorf-dev.trustedProxies" -}}
{{- $v := .Values.config.trustedProxyCidrs | default "" | trim -}}
{{- if $v | replace "," "" | trim -}}
{{- $v -}}
{{- end -}}
{{- end -}}

{{/*
The port a URL names: the one it spells out, else 80 for http and 443 for
anything else. Called with the URL.
*/}}
{{- define "ostendorf-dev.urlPort" -}}
{{- $url := urlParse . -}}
{{- $port := regexFind ":[0-9]+$" $url.host | trimPrefix ":" -}}
{{- if $port -}}
{{- $port -}}
{{- else if eq $url.scheme "http" -}}
80
{{- else -}}
443
{{- end -}}
{{- end -}}

{{/*
The NetworkPolicy of one workload, through the ostendorf-netpol library chart.
Called with a dict: "root" (the root context), "part" (frontend or api),
"target" (the key of the one egress target, umami or cvd) and "url" (the URL of
that target, empty while the workload calls nothing). The API also passes
"smtpPort", the port of the mail server while config.smtpHost is set, and empty
otherwise.

The target's rule renders only while the URL is set, on the port the URL names.
The SMTP rule renders only while smtpPort is set, to networkPolicy.smtp.to.
The ingress rule opens the public port from networkPolicy.ingressController.from.
The metrics port is admitted from networkPolicy.scraper.from through the
library's scraperRule, always while the policy is on. An empty scraper list
fails the render, because the rule would admit every source. Every other empty
list opens its port only, and no switch of this chart blocks a port, so no
guardPortOnly call is needed.

The library reads networkPolicy from the context it gets. The values of one
workload sit under that workload, so the context passed on holds exactly those
as its top level networkPolicy.
*/}}
{{- define "ostendorf-dev.networkPolicy" -}}
{{- $part := .part -}}
{{- $values := index .root.Values $part -}}
{{- $np := $values.networkPolicy -}}
{{- if or (not (hasKey $np "enabled")) $np.enabled -}}
{{- $egress := list -}}
{{- if .url -}}
{{- $to := (index $np .target | default dict).to -}}
{{- $egress = append $egress (include "ostendorf-netpol.egressRule" (dict "to" $to "port" (include "ostendorf-dev.urlPort" .url)) | fromYaml) -}}
{{- end -}}
{{- if .smtpPort -}}
{{- $to := ($np.smtp | default dict).to -}}
{{- $egress = append $egress (include "ostendorf-netpol.egressRule" (dict "to" $to "port" .smtpPort) | fromYaml) -}}
{{- end -}}
{{- $from := ($np.ingressController | default dict).from -}}
{{- $ingress := list (include "ostendorf-netpol.ingressRule" (dict "from" $from "port" $values.service.port) | fromYaml) -}}
{{- $scraper := ($np.scraper | default dict).from -}}
{{- $ingress = append $ingress (include "ostendorf-netpol.scraperRule" (dict "from" $scraper "port" $values.service.metricsPort) | fromYaml) -}}
{{- include "ostendorf-netpol.policy" (dict
  "context" (dict "Values" (dict "networkPolicy" $np))
  "name" (include (printf "ostendorf-dev.%s.fullname" $part) .root)
  "labels" (include (printf "ostendorf-dev.%s.labels" $part) .root | fromYaml)
  "selectorLabels" (include (printf "ostendorf-dev.%s.selectorLabels" $part) .root | fromYaml)
  "egress" $egress
  "ingress" $ingress) -}}
{{- end -}}
{{- end -}}
