{{/* SPDX-License-Identifier: Apache-2.0 */}}
{{/* The chart name. */}}
{{- define "ostendorf-dev.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/* The base of every resource name. */}}
{{- define "ostendorf-dev.fullname" -}}
{{- if .Values.fullnameOverride }}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- $name := default .Chart.Name .Values.nameOverride }}
{{- if contains $name .Release.Name }}
{{- .Release.Name | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- printf "%s-%s" .Release.Name $name | trunc 63 | trimSuffix "-" }}
{{- end }}
{{- end }}
{{- end }}

{{- define "ostendorf-dev.chart" -}}
{{- printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/* The labels that select the pods of the site. */}}
{{- define "ostendorf-dev.selectorLabels" -}}
app.kubernetes.io/name: {{ include "ostendorf-dev.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
app.kubernetes.io/component: site
{{- end }}

{{- define "ostendorf-dev.labels" -}}
helm.sh/chart: {{ include "ostendorf-dev.chart" . }}
{{ include "ostendorf-dev.selectorLabels" . }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end }}

{{/* The image reference. A digest wins over a tag. The tag defaults to appVersion. Argument: dict "root" . "values" <component values> */}}
{{- define "ostendorf-dev.image" -}}
{{- if .values.imageDigest -}}
{{- printf "%s@%s" .values.imageRepository .values.imageDigest -}}
{{- else -}}
{{- printf "%s:%s" .values.imageRepository (default .root.Chart.AppVersion .values.imageTag) -}}
{{- end -}}
{{- end }}

{{/* The public address of the site: the value, or built from host, path and TLS secret, or empty. */}}
{{- define "ostendorf-dev.publicUrl" -}}
{{- if .publicUrl -}}
{{- trimSuffix "/" .publicUrl -}}
{{- else if .ingressHost -}}
{{- printf "%s://%s%s" (ternary "https" "http" (ne (default "" .ingressTlsSecret) "")) .ingressHost (trimSuffix "/" (default "" .ingressPath)) -}}
{{- end -}}
{{- end }}

{{/* The path of a routing rule: the path, or / at the root of a host. */}}
{{- define "ostendorf-dev.rulePath" -}}
{{- if . -}}{{ . }}{{- else -}}/{{- end -}}
{{- end }}

{{/*
The security context of the pod. With hardeningEnabled it is fixed and a value cannot weaken it (the
schema rejects one). Without it the chart sets none and the operator's podSecurityContext applies.
Argument: the values of the component.
*/}}
{{- define "ostendorf-dev.podSecurityContext" -}}
{{- if .hardeningEnabled -}}
runAsNonRoot: true
runAsUser: 65532
runAsGroup: 65532
fsGroup: 65532
seccompProfile:
  type: RuntimeDefault
{{- else -}}
{{- with .podSecurityContext }}{{ toYaml . }}{{ end -}}
{{- end -}}
{{- end }}

{{/* The security context of the container, by the same rule. Argument: the values of the component. */}}
{{- define "ostendorf-dev.securityContext" -}}
{{- if .hardeningEnabled -}}
{{ include "ostendorf-dev.hardenedContainerContext" . }}
{{- else -}}
{{- with .securityContext }}{{ toYaml . }}{{ end -}}
{{- end -}}
{{- end }}

{{- define "ostendorf-dev.hardenedContainerContext" -}}
privileged: false
allowPrivilegeEscalation: false
readOnlyRootFilesystem: true
runAsNonRoot: true
runAsUser: 65532
runAsGroup: 65532
capabilities:
  drop: ["ALL"]
seccompProfile:
  type: RuntimeDefault
{{- end }}

{{/* Non-empty when contactEmail and operator.email are both set and their domains differ. Domains
have no case. */}}
{{- define "ostendorf-dev.contactOnOtherDomain" -}}
{{- $operatorEmail := (.Values.operator | default dict).email | default "" }}
{{- if and .Values.contactEmail $operatorEmail (ne (.Values.contactEmail | splitList "@" | last | lower) ($operatorEmail | splitList "@" | last | lower)) }}true{{- end }}
{{- end }}

{{/* The variables the chart sets itself. extraEnv may not name one of them. */}}
{{- define "ostendorf-dev.ownedEnv" -}}
STATIC_SERVER_LISTEN_ADDR STATIC_SERVER_PUBLIC_URL STATIC_SERVER_VAR_IMPRINT_URL STATIC_SERVER_VAR_PRIVACY_URL STATIC_SERVER_VAR_CONTACT_EMAIL STATIC_SERVER_VAR_API_URL STATIC_SERVER_VAR_REPOSITORY_URL STATIC_SERVER_METRICS_LISTEN_ADDR STATIC_SERVER_TLS_CERT_FILE STATIC_SERVER_TLS_KEY_FILE STATIC_SERVER_BEHIND_TLS_PROXY STATIC_SERVER_LOG_LEVEL STATIC_SERVER_DIR STATIC_SERVER_MANIFEST STATIC_SERVER_MODE
STATIC_SERVER_VAR_PRIVACY_SELF_HOSTING
STATIC_SERVER_VAR_PRIVACY_HETZNER_HOSTING
STATIC_SERVER_VAR_PRIVACY_CLOUDFLARE
STATIC_SERVER_VAR_PRIVACY_HETZNER_MAIL
STATIC_SERVER_VAR_PRIVACY_CONTACT_MICROSOFT
STATIC_SERVER_VAR_OPERATOR_NAME
STATIC_SERVER_VAR_OPERATOR_STREET
STATIC_SERVER_VAR_OPERATOR_POSTAL_CODE
STATIC_SERVER_VAR_OPERATOR_CITY
STATIC_SERVER_VAR_OPERATOR_EMAIL
STATIC_SERVER_VAR_OPERATOR_COUNTRY
STATIC_SERVER_VAR_OPERATOR_PHONE
STATIC_SERVER_VAR_OPERATOR_REPRESENTATIVE
STATIC_SERVER_VAR_OPERATOR_REGISTER
STATIC_SERVER_VAR_OPERATOR_VAT_ID
STATIC_SERVER_VAR_OPERATOR_CONTENT_RESPONSIBLE
STATIC_SERVER_VAR_OPERATOR_DATA_PROTECTION
{{- end }}

{{/* Fails when extraEnv names a variable that the chart owns, any other setting of the server
(STATIC_SERVER_ without VAR_) or GODEBUG. A value of a manifest variable (STATIC_SERVER_VAR_*) is
allowed unless the chart sets it. Argument: the list. */}}
{{- define "ostendorf-dev.checkExtraEnv" -}}
{{- $owned := regexSplit "\\s+" (include "ostendorf-dev.ownedEnv" .) -1 }}
{{- range . }}
{{- if or (has .name $owned) (and (hasPrefix "STATIC_SERVER_" .name) (not (hasPrefix "STATIC_SERVER_VAR_" .name))) (eq .name "GODEBUG") }}
{{- fail (printf "extraEnv: %s is set by the chart or changes the server. Use the values of the chart instead" .name) }}
{{- end }}
{{- end }}
{{- end }}

{{/* The environment of the server container, as the items of an env list. */}}
{{- define "ostendorf-dev.containerEnv" -}}
{{- $values := .Values.site }}
- name: STATIC_SERVER_LISTEN_ADDR
  value: ":3000"
{{- with include "ostendorf-dev.publicUrl" $values }}
- name: STATIC_SERVER_PUBLIC_URL
  value: {{ . | quote }}
{{- end }}
{{- /* The variables are always set, also to an empty value: an empty value removes the link that the image has by default. */}}
- name: STATIC_SERVER_VAR_IMPRINT_URL
  value: {{ .Values.imprintUrl | quote }}
- name: STATIC_SERVER_VAR_PRIVACY_URL
  value: {{ .Values.privacyUrl | quote }}
{{- /* Any nonempty string enables a privacy block, including "false". */}}
{{- range $field := list "privacySelfHosting" "privacyHetznerHosting" "privacyCloudflare" "privacyHetznerMail" }}
- name: STATIC_SERVER_VAR_{{ $field | snakecase | upper }}
  value: "{{ if index $.Values $field }}true{{ end }}"
{{- end }}
- name: STATIC_SERVER_VAR_PRIVACY_CONTACT_MICROSOFT
  value: {{ include "ostendorf-dev.contactOnOtherDomain" . | quote }}
{{- $operator := .Values.operator | default dict }}
{{- range $field := list "name" "street" "postalCode" "city" "email" "country" "phone" "representative" "register" "vatId" "contentResponsible" "dataProtection" }}
- name: STATIC_SERVER_VAR_OPERATOR_{{ $field | snakecase | upper }}
  value: {{ index $operator $field | default "" | quote }}
{{- end }}
- name: STATIC_SERVER_VAR_CONTACT_EMAIL
  value: {{ .Values.contactEmail | quote }}
- name: STATIC_SERVER_VAR_API_URL
  value: {{ include "ostendorf-dev.apiUrl" . | quote }}
- name: STATIC_SERVER_VAR_REPOSITORY_URL
  value: {{ $values.repositoryUrl | quote }}
{{- if $values.metricsEnabled }}
- name: STATIC_SERVER_METRICS_LISTEN_ADDR
  value: "0.0.0.0:9091"
{{- end }}
{{- if $values.tlsSecretName }}
- name: STATIC_SERVER_TLS_CERT_FILE
  value: /tls/tls.crt
- name: STATIC_SERVER_TLS_KEY_FILE
  value: /tls/tls.key
{{- end }}
- name: STATIC_SERVER_BEHIND_TLS_PROXY
  value: {{ $values.behindTlsProxy | quote }}
- name: STATIC_SERVER_LOG_LEVEL
  value: {{ $values.logLevel | quote }}
{{- with $values.extraEnv }}
{{- include "ostendorf-dev.checkExtraEnv" . }}
{{ toYaml . }}
{{- end }}
{{- end }}

{{/* The image of the test pod: repository, tag and digest. */}}
{{- define "ostendorf-dev.testImage" -}}
{{- if .digest -}}
{{- printf "%s:%s@%s" .repository .tag .digest -}}
{{- else -}}
{{- printf "%s:%s" .repository .tag -}}
{{- end -}}
{{- end }}

{{/* The base path of the site: the path of its public address, without a trailing slash, or empty. */}}
{{- define "ostendorf-dev.basePath" -}}
{{- $url := include "ostendorf-dev.publicUrl" . -}}
{{- if $url -}}
{{- $parts := regexSplit "^https?://[^/]+" $url 2 -}}
{{- trimSuffix "/" (last $parts) -}}
{{- end -}}
{{- end }}

{{/* The base name of the resources of the API. */}}
{{- define "ostendorf-dev.apiFullname" -}}
{{- printf "%s-api" (include "ostendorf-dev.fullname" .) | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/* The labels that select the pods of the API. */}}
{{- define "ostendorf-dev.apiSelectorLabels" -}}
app.kubernetes.io/name: {{ include "ostendorf-dev.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
app.kubernetes.io/component: api
{{- end }}

{{- define "ostendorf-dev.apiLabels" -}}
helm.sh/chart: {{ include "ostendorf-dev.chart" . }}
{{ include "ostendorf-dev.apiSelectorLabels" . }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end }}

{{/* The path of the API on the host of the site: the path of the site and /api. */}}
{{- define "ostendorf-dev.apiPath" -}}
{{- printf "%s/api" (trimSuffix "/" (default "" .Values.site.ingressPath)) -}}
{{- end }}

{{/* The public address of the API on a host of its own, or empty. A page on https may only call https. */}}
{{- define "ostendorf-dev.apiUrl" -}}
{{- if and .Values.api.enabled .Values.api.ingressHost -}}
{{- $site := include "ostendorf-dev.publicUrl" .Values.site -}}
{{- if eq .Values.api.ingressHost (regexReplaceAll "^https?://([^/:]+).*$" $site "${1}") -}}
{{- fail "api.ingressHost must differ from the host of the site. Leave it empty to keep the API below /api of the site" -}}
{{- end -}}
{{- printf "%s://%s" (ternary "https" "http" (or (ne .Values.api.ingressTlsSecret "") (hasPrefix "https://" $site))) .Values.api.ingressHost -}}
{{- end -}}
{{- end }}

{{/* Non-empty when any contact form setting is set. */}}
{{- define "ostendorf-dev.apiHasContact" -}}
{{- if or .Values.api.contactTo .Values.api.smtpHost .Values.api.secretName }}true{{- end }}
{{- end }}

{{/* Non-empty when cvd is configured. */}}
{{- define "ostendorf-dev.apiHasCvd" -}}
{{- if or .Values.api.cvdUrl .Values.api.cvdTokenSecretName }}true{{- end }}
{{- end }}

{{/* TCP port of cvdUrl, which is always https: the port of the address, or 443. */}}
{{- define "ostendorf-dev.cvdPort" -}}
{{- default "443" (trimPrefix ":" (regexFind ":[0-9]+$" (urlParse .).host)) -}}
{{- end }}

{{/* The variables the chart sets itself in the API. extraEnv may not name one of them. */}}
{{- define "ostendorf-dev.apiOwnedEnv" -}}
OSTENDORF_DEV_API_LISTEN_ADDR OSTENDORF_DEV_API_METRICS_ADDR OSTENDORF_DEV_API_LOG_LEVEL OSTENDORF_DEV_API_SITE_URL OSTENDORF_DEV_API_PUBLIC_URL OSTENDORF_DEV_API_TRUSTED_PROXIES OSTENDORF_DEV_API_CVD_URL OSTENDORF_DEV_API_CVD_TOKEN_FILE OSTENDORF_DEV_API_CVD_REFRESH_INTERVAL OSTENDORF_DEV_API_CONTACT_TO OSTENDORF_DEV_API_CONTACT_FROM OSTENDORF_DEV_API_SMTP_HOST OSTENDORF_DEV_API_SMTP_PORT OSTENDORF_DEV_API_SMTP_TLS OSTENDORF_DEV_API_SMTP_INSECURE OSTENDORF_DEV_API_SMTP_USERNAME OSTENDORF_DEV_API_SMTP_PASSWORD_FILE OSTENDORF_DEV_API_CHALLENGE_KEY_FILE OSTENDORF_DEV_API_CHALLENGE_KEY_PREVIOUS_FILE OSTENDORF_DEV_API_CHALLENGE_BURST OSTENDORF_DEV_API_CHALLENGE_PERIOD OSTENDORF_DEV_API_SUBMIT_BURST OSTENDORF_DEV_API_SUBMIT_PERIOD OSTENDORF_DEV_API_MAIL_BURST OSTENDORF_DEV_API_MAIL_PERIOD
{{- end }}

{{/* Fails when extraEnv names a variable that the chart owns, a plain secret setting or GODEBUG.
A secret comes only from a file of the Secret. Argument: the list. */}}
{{- define "ostendorf-dev.checkApiExtraEnv" -}}
{{- $owned := splitList " " (include "ostendorf-dev.apiOwnedEnv" .) }}
{{- range . }}
{{- if or (has .name $owned) (eq .name "GODEBUG") (regexMatch "^OSTENDORF_DEV_API_(SMTP_PASSWORD|CHALLENGE_KEY|CVD_TOKEN)" .name) }}
{{- fail (printf "api.extraEnv: %s is set by the chart, holds a secret or changes the runtime. Use the values of the chart instead" .name) }}
{{- end }}
{{- end }}
{{- end }}

{{/* The environment of the API container, as the items of an env list. */}}
{{- define "ostendorf-dev.apiEnv" -}}
{{- $values := .Values.api }}
{{- $hasContact := include "ostendorf-dev.apiHasContact" . }}
{{- $hasCvd := include "ostendorf-dev.apiHasCvd" . }}
{{- $siteUrl := include "ostendorf-dev.publicUrl" .Values.site }}
{{- if not $siteUrl }}{{- fail "api.enabled needs the public address of the site: set site.publicUrl or site.ingressHost" }}{{- end }}
{{- if not (or $hasContact $hasCvd) }}{{- fail "api.enabled needs cvd (api.cvdUrl and api.cvdTokenSecretName), the contact form (api.contactTo, api.smtpHost and api.secretName), or both" }}{{- end }}
{{- if and $hasCvd (not (and $values.cvdUrl $values.cvdTokenSecretName)) }}{{- fail "api.cvdUrl and api.cvdTokenSecretName must be set together" }}{{- end }}
{{- if and $hasContact (not (and $values.contactTo $values.smtpHost $values.secretName)) }}{{- fail "api.contactTo, api.smtpHost and api.secretName must be set together" }}{{- end }}
- name: OSTENDORF_DEV_API_LISTEN_ADDR
  value: ":8080"
- name: OSTENDORF_DEV_API_SITE_URL
  value: {{ $siteUrl | quote }}
{{- with include "ostendorf-dev.apiUrl" . }}
- name: OSTENDORF_DEV_API_PUBLIC_URL
  value: {{ . | quote }}
{{- end }}
- name: OSTENDORF_DEV_API_LOG_LEVEL
  value: {{ $values.logLevel | quote }}
{{- if $values.metricsEnabled }}
- name: OSTENDORF_DEV_API_METRICS_ADDR
  value: "0.0.0.0:9092"
{{- end }}
{{- with $values.trustedProxies }}
- name: OSTENDORF_DEV_API_TRUSTED_PROXIES
  value: {{ join "," . | quote }}
{{- end }}
{{- if $hasCvd }}
- name: OSTENDORF_DEV_API_CVD_URL
  value: {{ $values.cvdUrl | quote }}
- name: OSTENDORF_DEV_API_CVD_TOKEN_FILE
  value: {{ printf "/run/secrets/cvd/%s" $values.cvdTokenSecretKey | quote }}
{{- with $values.cvdRefreshInterval }}
- name: OSTENDORF_DEV_API_CVD_REFRESH_INTERVAL
  value: {{ . | quote }}
{{- end }}
{{- end }}
{{- if $hasContact }}
- name: OSTENDORF_DEV_API_CONTACT_TO
  value: {{ $values.contactTo | quote }}
{{- with $values.contactFrom }}
- name: OSTENDORF_DEV_API_CONTACT_FROM
  value: {{ . | quote }}
{{- end }}
- name: OSTENDORF_DEV_API_SMTP_HOST
  value: {{ $values.smtpHost | quote }}
- name: OSTENDORF_DEV_API_SMTP_PORT
  value: {{ $values.smtpPort | quote }}
- name: OSTENDORF_DEV_API_SMTP_TLS
  value: {{ $values.smtpTls | quote }}
{{- /* A secret reaches the process only as a file path, never as a value. The password belongs to the login, so it is passed only with a user name. */}}
{{- with $values.smtpUsername }}
- name: OSTENDORF_DEV_API_SMTP_USERNAME
  value: {{ . | quote }}
- name: OSTENDORF_DEV_API_SMTP_PASSWORD_FILE
  value: /run/secrets/api/smtp-password
{{- end }}
- name: OSTENDORF_DEV_API_CHALLENGE_KEY_FILE
  value: /run/secrets/api/challenge-key
{{- if $values.challengeKeyPreviousEnabled }}
- name: OSTENDORF_DEV_API_CHALLENGE_KEY_PREVIOUS_FILE
  value: /run/secrets/api/challenge-key-previous
{{- end }}
{{- range $name, $value := dict "CHALLENGE_BURST" $values.challengeBurst "CHALLENGE_PERIOD" $values.challengePeriod "SUBMIT_BURST" $values.submitBurst "SUBMIT_PERIOD" $values.submitPeriod "MAIL_BURST" $values.mailBurst "MAIL_PERIOD" $values.mailPeriod }}
{{- if $value }}
- name: {{ printf "OSTENDORF_DEV_API_%s" $name }}
  value: {{ $value | quote }}
{{- end }}
{{- end }}
{{- end }}
{{- with $values.extraEnv }}
{{- include "ostendorf-dev.checkApiExtraEnv" . }}
{{ toYaml . }}
{{- end }}
{{- end }}
