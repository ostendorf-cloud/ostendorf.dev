// SPDX-License-Identifier: Apache-2.0

package httpserver

import (
	"net/http"
	"strconv"
	"time"

	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/collectors"
	"github.com/prometheus/client_golang/prometheus/promhttp"
)

// Metrics holds the Prometheus metrics of the API. Labels are fixed sets: the
// route template, the method, the status and the result codes of the form.
type Metrics struct {
	registry       *prometheus.Registry
	requests       *prometheus.CounterVec
	duration       *prometheus.HistogramVec
	challenges     prometheus.Counter
	submissions    *prometheus.CounterVec
	mails          *prometheus.CounterVec
	honeypot       prometheus.Counter
	cvdRefreshes   *prometheus.CounterVec
	cvdLastSuccess prometheus.Gauge
}

// NewMetrics registers the metrics in a new registry.
func NewMetrics() *Metrics {
	reg := prometheus.NewRegistry()
	m := &Metrics{
		registry: reg,
		requests: prometheus.NewCounterVec(prometheus.CounterOpts{
			Name: "ostendorf_dev_api_http_requests_total", Help: "Requests by route template, method and status.",
		}, []string{"route", "method", "status"}),
		duration: prometheus.NewHistogramVec(prometheus.HistogramOpts{
			Name: "ostendorf_dev_api_http_request_duration_seconds", Help: "Duration of requests by route template.",
			Buckets: prometheus.DefBuckets,
		}, []string{"route", "method"}),
		challenges: prometheus.NewCounter(prometheus.CounterOpts{
			Name: "ostendorf_dev_api_contact_challenges_issued_total", Help: "Proof of work challenges issued.",
		}),
		submissions: prometheus.NewCounterVec(prometheus.CounterOpts{
			Name: "ostendorf_dev_api_contact_submissions_total", Help: "Submissions by result: sent, honeypot or an error code.",
		}, []string{"result"}),
		mails: prometheus.NewCounterVec(prometheus.CounterOpts{
			Name: "ostendorf_dev_api_contact_mails_total", Help: "Mails by result: sent or failed.",
		}, []string{"result"}),
		honeypot: prometheus.NewCounter(prometheus.CounterOpts{
			Name: "ostendorf_dev_api_contact_honeypot_hits_total", Help: "Submissions with a filled honeypot.",
		}),
		cvdRefreshes: prometheus.NewCounterVec(prometheus.CounterOpts{
			Name: "ostendorf_dev_api_cvd_refreshes_total", Help: "Background refreshes from cvd by result: ok or error.",
		}, []string{"result"}),
		cvdLastSuccess: prometheus.NewGauge(prometheus.GaugeOpts{
			Name: "ostendorf_dev_api_cvd_last_success_timestamp_seconds", Help: "Unix timestamp of the last successful cvd refresh, 0 before the first success.",
		}),
	}
	reg.MustRegister(collectors.NewGoCollector(), collectors.NewProcessCollector(collectors.ProcessCollectorOpts{}),
		m.requests, m.duration, m.challenges, m.submissions, m.mails, m.honeypot, m.cvdRefreshes, m.cvdLastSuccess)
	return m
}

// Handler serves the metrics in the Prometheus text format.
func (m *Metrics) Handler() http.Handler {
	return promhttp.HandlerFor(m.registry, promhttp.HandlerOpts{})
}

// ChallengeIssued implements contact.Metrics.
func (m *Metrics) ChallengeIssued() { m.challenges.Inc() }

// Submission implements contact.Metrics.
func (m *Metrics) Submission(result string) { m.submissions.WithLabelValues(result).Inc() }

// MailSent implements contact.Metrics.
func (m *Metrics) MailSent(ok bool) {
	result := "sent"
	if !ok {
		result = "failed"
	}
	m.mails.WithLabelValues(result).Inc()
}

// Honeypot implements contact.Metrics.
func (m *Metrics) Honeypot() { m.honeypot.Inc() }

// CVDRefresh implements sitedata.Metrics.
func (m *Metrics) CVDRefresh(ok bool) {
	result := "ok"
	if !ok {
		result = "error"
	}
	m.cvdRefreshes.WithLabelValues(result).Inc()
}

// CVDLastSuccess implements sitedata.Metrics.
func (m *Metrics) CVDLastSuccess(at time.Time) {
	m.cvdLastSuccess.Set(float64(at.Unix()))
}

func (m *Metrics) observe(route, method string, status int, took time.Duration) {
	m.requests.WithLabelValues(route, method, strconv.Itoa(status)).Inc()
	m.duration.WithLabelValues(route, method).Observe(took.Seconds())
}
