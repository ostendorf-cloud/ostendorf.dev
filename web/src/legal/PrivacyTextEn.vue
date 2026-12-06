<script setup lang="ts">
import { phoneHref, storage, useOperator } from './operator'

// Null without the server's meta tag, the prerender included. The facts then stay out.
const operator = useOperator()
</script>

<template>
  <div class="flex flex-col gap-6 text-text">
    <p class="text-text-muted">
      This English text is a convenience translation. The German version is the legally binding one.
      <a class="text-accent-text hover:underline" href="/de/privacy" lang="de" hreflang="de"
        >View the German version</a
      >
    </p>

    <p class="text-text-muted">
      A brief summary up front: this website sets no cookies and therefore shows no cookie banner.
      If you change the colour scheme, your browser stores that choice in its local storage on your
      device. Your browser loads no third-party services and loads everything exclusively from our
      own server. We use no advertising services. Our server counts page views with our own Umami,
      which we operate on our own hardware in Germany, without any script running in your browser
      (see "Visitor statistics with Umami"). If you write to us through the contact form, your
      message reaches us as an email and our server does not store it (see "Contact form").
    </p>

    <section class="flex flex-col gap-4">
      <h2 class="text-xl font-semibold text-text">1. Data protection at a glance</h2>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">General notes</h3>
        <p>
          The following notes give a simple overview of what happens to your personal data when you
          visit this website. Personal data is any data that can be used to identify you personally.
          For detailed information on data protection, please see our privacy policy set out below
          this text.
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">Data collection on this website</h3>

        <h4 class="font-semibold text-text">
          Who is responsible for data collection on this website?
        </h4>
        <p>
          Data processing on this website is carried out by the website operator. You can find the
          operator's contact details in the section "Information about the controller" in this
          privacy policy.
        </p>

        <h4 class="font-semibold text-text">How do we collect your data?</h4>
        <p>
          Your data is collected, firstly, through information you provide to us. This may, for
          example, be data you send us by email or through the contact form.
        </p>
        <p>
          Other data is collected automatically by our IT systems when you visit the website. This
          is mainly technical data (for example, your internet browser, operating system or the time
          of the page request). This data is collected automatically as soon as you access this
          website.
        </p>

        <h4 class="font-semibold text-text">What do we use your data for?</h4>
        <p>
          Part of the data is collected to ensure the website is provided without errors. We also
          use page views to compile pseudonymised visitor statistics (see "Visitor statistics with
          Umami").
        </p>

        <h4 class="font-semibold text-text">What rights do you have regarding your data?</h4>
        <p>
          You have the right at any time to obtain information, free of charge, about the origin,
          recipients and purpose of your stored personal data. You also have the right to demand
          that this data be corrected or deleted. If you have given consent to data processing, you
          can withdraw that consent at any time for the future. You also have the right, under
          certain circumstances, to demand that the processing of your personal data be restricted.
          Furthermore, you have the right to lodge a complaint with the competent supervisory
          authority.
        </p>
        <p>
          You are welcome to contact us at any time regarding this and any further questions about
          data protection.
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">Analytics tools and third-party tools</h3>
        <p>
          When you visit this website, the pages accessed are evaluated statistically. This is done
          using the open-source software Umami, which we operate ourselves on our own hardware in
          Germany; no cookies are set for this purpose, no script runs in your browser, and no data
          is transmitted to third parties. We do not use advertising services or tools from
          third-party providers. Details can be found in the section "Visitor statistics with
          Umami".
        </p>
      </div>
    </section>

    <section class="flex flex-col gap-4">
      <h2 class="text-xl font-semibold text-text">2. Hosting</h2>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">Hosting on our own hardware</h3>
        <p>
          We host the content of our website ourselves. The website is operated on our own hardware
          in Germany. There is no hosting provider and no processor for hosting; the data generated
          when the website is visited (see "Server log files") is processed on this hardware.
        </p>
        <p>
          This is carried out on the basis of Art. 6(1)(f) GDPR. We have a legitimate interest in
          presenting our website as reliably and economically, in terms of data, as possible.
        </p>
      </div>
    </section>

    <section class="flex flex-col gap-4">
      <h2 class="text-xl font-semibold text-text">3. General notes and mandatory information</h2>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">Data protection</h3>
        <p>
          The operators of these pages take the protection of your personal data very seriously. We
          treat your personal data as confidential and in accordance with the statutory data
          protection regulations and this privacy policy.
        </p>
        <p>
          When you use this website, various personal data is collected. Personal data is any data
          that can be used to identify you personally. This privacy policy explains what data we
          collect and what we use it for. It also explains how and for what purpose this happens.
        </p>
        <p>
          We point out that data transmission over the internet (for example, when communicating by
          email) can have security gaps. Complete protection of data against access by third parties
          is not possible.
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 id="responsible" class="text-lg font-semibold text-text">
          Information about the controller
        </h3>
        <p>The controller responsible for data processing on this website is:</p>
        <p v-if="!operator" role="status">
          The details of the controller are inserted when the page loads and are not available right
          now. Please reload the page with JavaScript enabled.
        </p>
        <template v-else>
          <p>
            {{ operator.name }}<br />
            {{ operator.street }}<br />
            {{ operator.postalCode }} {{ operator.city
            }}<template v-if="operator.country">, {{ operator.country }}</template>
          </p>
          <p>
            <template v-if="operator.phone"
              >Phone:
              <a class="text-accent-text hover:underline" :href="phoneHref(operator.phone)">{{
                operator.phone
              }}</a><br
            /></template>
            Email:
            <a class="text-accent-text hover:underline" :href="`mailto:${operator.email}`">{{
              operator.email
            }}</a>
          </p>
          <p v-if="operator.dataProtection">Data protection: {{ operator.dataProtection }}</p>
        </template>
        <p>
          The controller is the natural or legal person who alone, or jointly with others,
          determines the purposes and means of the processing of personal data (such as names, email
          addresses, and the like).
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">Storage period</h3>
        <p>
          Unless a more specific storage period is stated within this privacy policy, your personal
          data will remain with us until the purpose for the data processing no longer applies. If
          you assert a legitimate request for deletion or withdraw your consent to data processing,
          your data will be deleted, unless we have other legally permissible grounds for storing
          your personal data (for example, retention periods under tax or commercial law); in the
          latter case, deletion will take place once those grounds cease to apply.
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">
          General notes on the legal grounds for data processing on this website
        </h3>
        <p>
          Where you have given consent to data processing, we process your personal data on the
          basis of Art. 6(1)(a) GDPR, or Art. 9(2)(a) GDPR where special categories of data under
          Art. 9(1) GDPR are processed. Where you have given explicit consent to the transfer of
          personal data to third countries, data processing is additionally carried out on the basis
          of Art. 49(1)(a) GDPR. Where you have consented to the storage of cookies or to access to
          information on your device (for example, via device fingerprinting), data processing is
          additionally carried out on the basis of Section 25(1) TDDDG (the German
          Telecommunications-Digital-Services-Data-Protection Act). Consent can be withdrawn at any
          time. Where your data is required for the performance of a contract or to carry out
          pre-contractual measures, we process your data on the basis of Art. 6(1)(b) GDPR. We
          further process your data where this is necessary to comply with a legal obligation, on
          the basis of Art. 6(1)(c) GDPR. Data processing may also be carried out on the basis of
          our legitimate interest under Art. 6(1)(f) GDPR. The legal grounds relevant in each
          individual case are set out in the following paragraphs of this privacy policy.
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">Recipients of personal data</h3>
        <p>
          In the course of our business activities, we work together with various external parties.
          This sometimes requires the transfer of personal data to these external parties. We only
          pass on personal data to external parties where this is necessary for the performance of a
          contract, where we are legally obliged to do so (for example, passing data to tax
          authorities), where we have a legitimate interest under Art. 6(1)(f) GDPR in doing so, or
          where some other legal basis permits the disclosure. Where we use processors, we only pass
          on our customers' personal data on the basis of a valid data processing agreement. In the
          case of joint processing, an agreement on joint controllership is concluded.
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">Withdrawing your consent to data processing</h3>
        <p>
          Many data processing operations are only possible with your express consent. You can
          withdraw consent you have already given at any time. The lawfulness of data processing
          carried out before the withdrawal remains unaffected by the withdrawal.
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">
          Right to object to the collection of data in special cases, and to direct marketing (Art.
          21 GDPR)
        </h3>
        <p class="uppercase">
          Where data processing is based on Art. 6(1)(e) or (f) GDPR, you have the right to object
          at any time, on grounds relating to your particular situation, to the processing of your
          personal data; this also applies to profiling based on these provisions. The legal basis
          on which any processing is based can be found in this privacy policy. If you object, we
          will no longer process your personal data concerned, unless we can demonstrate compelling
          legitimate grounds for the processing which override your interests, rights and freedoms,
          or the processing serves the establishment, exercise or defence of legal claims (objection
          under Art. 21(1) GDPR).
        </p>
        <p class="uppercase">
          Where your personal data is processed for the purposes of direct marketing, you have the
          right to object at any time to the processing of personal data concerning you for the
          purposes of such marketing; this also applies to profiling to the extent it is related to
          such direct marketing. If you object, your personal data will subsequently no longer be
          used for the purposes of direct marketing (objection under Art. 21(2) GDPR).
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">
          Right to lodge a complaint with the competent supervisory authority
        </h3>
        <p>
          In the event of breaches of the GDPR, data subjects have the right to lodge a complaint
          with a supervisory authority, in particular in the member state of their habitual
          residence, place of work, or the place of the alleged breach. This right to complain
          exists without prejudice to any other administrative or judicial remedy.
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">Right to data portability</h3>
        <p>
          You have the right to have data that we process automatically on the basis of your consent
          or in performance of a contract handed over to you or to a third party in a commonly used,
          machine-readable format. Where you request the direct transfer of the data to another
          controller, this will only be done to the extent it is technically feasible.
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">Access, rectification and erasure</h3>
        <p>
          Within the scope of the applicable statutory provisions, you have the right at any time to
          free information about your stored personal data, its origin and recipients, and the
          purpose of the data processing, and, where applicable, a right to have this data corrected
          or deleted. You are welcome to contact us at any time regarding this and any further
          questions about personal data.
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">Right to restriction of processing</h3>
        <p>
          You have the right to request the restriction of the processing of your personal data. You
          are welcome to contact us at any time for this purpose. The right to restriction of
          processing exists in the following cases:
        </p>
        <ul class="flex list-disc flex-col gap-2 pl-6">
          <li>
            If you dispute the accuracy of your personal data stored with us, we generally need time
            to verify this. For the duration of the review, you have the right to demand the
            restriction of the processing of your personal data.
          </li>
          <li>
            If the processing of your personal data was or is unlawful, you may demand the
            restriction of the data processing instead of its erasure.
          </li>
          <li>
            If we no longer need your personal data, but you need it to exercise, defend or assert
            legal claims, you have the right to demand the restriction of the processing of your
            personal data instead of its erasure.
          </li>
          <li>
            If you have lodged an objection under Art. 21(1) GDPR, a balancing of your interests and
            ours must take place. As long as it has not yet been determined whose interests prevail,
            you have the right to demand the restriction of the processing of your personal data.
          </li>
        </ul>
        <p>
          If you have restricted the processing of your personal data, this data may, other than
          being stored, only be processed with your consent, or for the establishment, exercise or
          defence of legal claims, or for the protection of the rights of another natural or legal
          person, or for reasons of important public interest of the European Union or a member
          state.
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">SSL or TLS encryption</h3>
        <p>
          For security reasons and to protect the transmission, such as the requests your browser
          sends to us, this site uses SSL or TLS encryption. You can recognise an encrypted
          connection by the fact that the browser's address bar changes from "http://" to "https://"
          and by the lock symbol in your browser bar.
        </p>
        <p>
          When SSL or TLS encryption is activated, the data you transmit to us cannot be read by
          third parties.
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">Objection to promotional emails</h3>
        <p>
          We hereby object to the use of contact details published in the context of the obligation
          to provide an imprint for the purpose of sending unsolicited advertising and information
          material. The operators of these pages expressly reserve the right to take legal action in
          the event of the unsolicited sending of promotional information, for example through spam
          emails.
        </p>
      </div>
    </section>

    <section class="flex flex-col gap-4">
      <h2 class="text-xl font-semibold text-text">4. Data collection on this website</h2>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">Cookies</h3>
        <p>
          This website sets no cookies, neither its own nor third-party ones. It does not store the
          choice of language either: the language comes from the address of the page. We therefore
          do not ask for consent and show no cookie banner.
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">Local storage (colour scheme)</h3>
        <p>
          If you choose the colour scheme with the switch in the header (light, dark or like the
          system), your browser stores this choice in its local storage (localStorage) on your
          device, under the key "{{ storage.themeKey }}". On your next visit, your browser reads the
          choice from there. The choice is not sent to our server. You can delete it in your browser
          settings. Beyond this, we do not store any further information on your device, do not
          access information stored there, and do not use device fingerprinting in the browser
          either.
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">Server log files</h3>
        <p>
          For every request to this website, our application (our web server) automatically writes
          one log line, the application access log. The same applies to the interface through which
          your browser loads the content on projects, skills and certificates from our own domain
          (see "Content on projects, skills and certificates"). It records:
        </p>
        <ul class="flex list-disc flex-col gap-2 pl-6">
          <li>the time of the request</li>
          <li>
            the IP address in full. Behind the ingress in front of the application it is the address
            the ingress reports as yours.
          </li>
          <li>
            a random request id our server assigns, so that log lines belonging to one request can
            be matched to each other
          </li>
          <li>the request method (for example, GET)</li>
          <li>
            what was requested, as an internal pattern: for a page view, which page in which
            language (for example "the imprint in German"); for every other request, the kind of
            request it was (for example a design or image file, the sitemap, the retrieval of the
            content). Never the full address requested with all its parameters
          </li>
          <li>the HTTP status code and the amount of data transferred</li>
          <li>how long the request took to answer</li>
        </ul>
        <p>
          Your device's browser type (user agent) and any referrer URL are not recorded in the
          application access log.
        </p>
        <p>
          In addition, the ingress in front of the application (the reverse proxy through which your
          request reaches our application) automatically collects and stores information that your
          browser transmits to us in a separate access log. This is:
        </p>
        <ul class="flex list-disc flex-col gap-2 pl-6">
          <li>the IP address</li>
          <li>the date and time of the server request</li>
          <li>
            the request line (page or file requested, with any parameters, request method and
            protocol version)
          </li>
          <li>the HTTP status code and the amount of data transferred</li>
          <li>browser type and version, and operating system used (user agent)</li>
          <li>the referrer URL, where your browser transmits it</li>
        </ul>
        <p>This data is not merged with other data sources.</p>
        <p>
          This data is collected on the basis of Art. 6(1)(f) GDPR. The website operator has a
          legitimate interest in the technically error-free presentation, security and optimisation
          of its website, and in defending against misuse; the server log files must be collected
          for this purpose. We process the log data to keep the website running, to analyse errors
          and to defend against misuse. We have weighed this interest against your rights and
          interests; the data is limited to what this requires.
        </p>
        <p>
          Both log files, the application access log and the ingress access log, are retained for a
          limited period only and are automatically deleted after 30 days at the latest. The only
          exception to these 30 days: log files whose further retention is required for evidentiary
          purposes are excluded from deletion until the incident in question has been finally
          clarified.
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">Rate limiting</h3>
        <p>
          To protect our website against overload and misuse, we limit how many requests a single IP
          address can make to us within a short period of time. To do this, our server counts, for
          each address, how many requests it has recently received; where an address makes too many
          requests, further requests from it are briefly refused. For IPv6 it counts per network, by
          the first 64 bits of the address.
        </p>
        <p>
          This counter exists only in our server's memory. It is not written to disk and not
          transmitted to third parties. Once an address has made no further requests for a while,
          our server automatically discards the associated counter; no further retention takes
          place.
        </p>
        <p>
          This rate limiting applies to every request to this website, except malformed addresses,
          which our server refuses beforehand. The interface for the content on projects, skills and
          certificates limits no requests.
        </p>
        <p>
          The contact form has additional counters. They are also held in memory only and are
          discarded in the same way. They are described in the section "Contact form".
        </p>
        <p>
          This processing is carried out on the basis of Art. 6(1)(f) GDPR. We have a legitimate
          interest in protecting our website against overload and abusive access.
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 id="umami" class="text-lg font-semibold text-text">Visitor statistics with Umami</h3>
        <p>
          To understand which content on our website is read and how visitors find us, we compile
          visitor statistics using the open-source software Umami. We operate Umami ourselves on our
          own hardware in Germany (see "Hosting on our own hardware"). Our website counts page views
          on the server with Umami; the data is not transmitted to third parties.
        </p>
        <p>
          Umami does not run in your browser: no script is loaded, no cookie is set, and nothing is
          stored on or read from your device. Instead, our web server reports page requests to
          Umami, using the information your browser transmits to us in any case when making the
          request:
        </p>
        <ul class="flex list-disc flex-col gap-2 pl-6">
          <li>
            the page requested, as the website's route pattern rather than the requested path and
            without any attached parameters (without the page title)
          </li>
          <li>
            the origin of the referrer URL (protocol, domain and, where present, port, without path
            and parameters), where you come from another website and your browser transmits it
          </li>
          <li>your browser's preferred language</li>
          <li>browser type and version, and operating system used (user agent)</li>
          <li>
            IP address, shortened to the /24 network (IPv4) or the /48 network (IPv6); Umami does
            not receive the full IP address
          </li>
          <li>the host name of this website and the identifier of the website at Umami</li>
        </ul>
        <p>
          Umami derives the country, region and city from the shortened IP address. From the
          shortened IP address, the user agent, a secret key and the current month, Umami forms a
          pseudonymous identifier to group together the page views of one visit; the identifier
          changes every month. Umami does not store the IP address or the full user agent, only the
          information derived from them (country, region, city, browser, operating system) together
          with the pseudonymous identifier. No merging with other data, and no identification of
          individual visitors, takes place.
        </p>
        <p>
          A view is counted after an HTML page was served successfully, also when your browser only
          has a cached page revalidated and our server answers "not modified". Redirects, error
          pages and files such as scripts and images are not counted, nor are the files for search
          engines and the retrieval of the content on projects, skills and certificates. Also not
          recorded are requests where your browser sends the "Do Not Track" (DNT) or "Global Privacy
          Control" (GPC) signal, requests your browser merely preloads, requests your browser marks
          as something other than a page visit (for example fetches by a script or inside an
          embedded frame), requests by bots and requests from private address ranges.
        </p>
        <p>
          The statistics data is automatically deleted after 14 months. In the backup copies of the
          database, it remains for up to a further 15 days afterwards.
        </p>
        <p>
          This processing is carried out on the basis of Art. 6(1)(f) GDPR. We have a legitimate
          interest in statistically evaluating the use of our website in order to improve our
          offering, without passing on our visitors' data to third parties in doing so. We count in
          order to understand how the website is used. We have weighed this interest against your
          rights and interests; the data is limited to what this requires. You can object to this
          processing at any time by activating "Do Not Track" or "Global Privacy Control" in your
          browser, or by contacting us.
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">
          Content on projects, skills and certificates
        </h3>
        <p>
          The server of this site can load the content on projects, skills, tools and certificates
          from a service of our own when needed, from server to server. This happens only if we have
          set up such a service. If none is set up, no call is made and the site does not show this
          content.
        </p>
        <p>
          The call carries no data about you, so neither your IP address nor your user agent, the
          referring address or a cookie. Besides the technically usual parts of an HTTP request, it
          carries only the requested language and, once a copy exists, the version tag (ETag) of
          that copy. None of it comes from you. The service sees the address of this site's server.
        </p>
        <p>
          A visit can trigger a call, but only when no copy exists yet or the copy has expired. One
          copy serves every visitor. The service learns when a request came in, not who made it. The
          server keeps the loaded content in memory and does not write it to a storage device. If
          the service does not answer, reports an error or sends an unusable document, the site
          keeps showing the last copy it loaded, as long as one exists. A restart discards the copy.
          Your browser contacts no other server for it: it loads the content from our own domain.
        </p>
      </div>

      <!--
        Draft: the owner has not reviewed this section yet. The owner confirmed the mail server
        mail.ostendorf.cloud and port 587 on 2026-12-04. Still to confirm: the legal basis wording.
        Every statement is checked against cmd/api/contact.go and the govue contact package.
      -->
      <div class="flex flex-col gap-3">
        <h3 id="contact-form" class="text-lg font-semibold text-text">Contact form</h3>
        <p>
          On the "Contact" page you can send us a message through a form. You enter your name, your
          email address and your message, and you tick a box to confirm that we may use these
          details to answer your enquiry. Together with the message, your browser also sends your
          confirmation and the language of the page.
        </p>
        <p>
          Our server sends these details as one email to our mailbox<template v-if="operator">
            (<a class="text-accent-text hover:underline" :href="`mailto:${operator.email}`">{{
              operator.email
            }}</a
            >)</template
          >, with your email address as the reply address. The email goes out through the mail
          server mail.ostendorf.cloud over an encrypted connection. We do not store your details in
          a database or a file on the server. After sending, they exist only in that email.
        </p>
        <p>
          The section "Enquiry by email or phone" applies to the further handling of the email and
          to the storage period. Your details have no other recipients.
        </p>
        <p>
          The processing of your details is based on your consent, which you give with the box (Art.
          6(1)(a) GDPR). You can withdraw it at any time with effect for the future. If your enquiry
          concerns a contract or pre-contractual measures, Art. 6(1)(b) GDPR is an additional basis.
          Protecting the form against misuse is based on our legitimate interest (Art. 6(1)(f)
          GDPR).
        </p>
        <p>
          To protect against automated messages, your browser solves a small computing task before
          the message is sent. As soon as you select a field of the form, it fetches a signed task
          from our server for this. The task holds no details about you, only the address of this
          website. Your browser solves it in a background script (web worker) that it loads from our
          own domain. For each solved task our server keeps only a check value in memory, so that
          the task cannot be used twice. The check value is discarded on a restart. The form also
          contains a field that is invisible to visitors and that only programs fill in. A message
          with this field filled in is not sent.
        </p>
        <p>
          For the same purpose, our server counts per IP address (per network for IPv6, by the first
          64 bits) how often a task is fetched and how often a message is sent. A further counter
          holds the total number of messages sent and contains no address. The counters exist only
          in memory, are not written to disk and are not transmitted to third parties. Fetching the
          task and sending the message appear in the access log like any other request (see "Server
          log files"), without name, email address and message.
        </p>
        <p>
          The form sets no cookie and stores nothing in your browser. Your entries stay in your
          browser until you send them and do not reach our server before. No third-party services
          are loaded.
        </p>
      </div>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">Enquiry by email or phone</h3>
        <p>
          If you contact us by email or phone, your enquiry, including all personal data arising
          from it (name, phone number, enquiry), is stored and processed by us for the purpose of
          handling your matter. We do not pass on this data without your consent.
        </p>
        <p>
          Processing of this data is carried out on the basis of Art. 6(1)(b) GDPR, where your
          enquiry relates to the performance of a contract or is necessary to carry out
          pre-contractual measures. In all other cases, processing is based on our legitimate
          interest in the effective handling of enquiries addressed to us (Art. 6(1)(f) GDPR), or on
          your consent (Art. 6(1)(a) GDPR) where this has been requested; consent can be withdrawn
          at any time.
        </p>
        <p>
          The data you send to us in enquiries remains with us until you ask us to delete it,
          withdraw your consent to its storage, or the purpose for storing the data no longer
          applies (for example, after your matter has been fully handled). Mandatory statutory
          provisions, in particular statutory retention periods, remain unaffected.
        </p>
      </div>
    </section>

    <section class="flex flex-col gap-4">
      <h2 class="text-xl font-semibold text-text">5. Social media</h2>

      <div class="flex flex-col gap-3">
        <h3 class="text-lg font-semibold text-text">Links to other providers</h3>
        <p>
          On the start page, we link to our profiles on GitHub and LinkedIn and to the website of
          Stackmeister. The pages on individual projects may contain links to their source code
          repositories and releases. You can find the addresses of these providers in their
          respective privacy notices.
        </p>
        <p>
          These are simple links. Plugins, "like" buttons or other elements of these services are
          not embedded on our website, so no data is transmitted to these providers when you visit
          our website. Only once you click on a link are you forwarded to the respective provider's
          page; from that point, that provider's privacy policy applies.
        </p>
        <p>
          The link to the email address and the link to the phone number open the mail or phone
          application of your device. This website transmits no data in the process.
        </p>
      </div>
    </section>
  </div>
</template>
