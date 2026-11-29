<script setup lang="ts">
import { GovueLegalPage, useLanguage } from '@ostendorf-cloud/govue'

import { operator } from '../legal/operator'

// The site's own privacy text, written from what the code and docs/analytics.md
// state. Hosting, retention and legal basis are the operator's own facts,
// stated by the owner, not properties of the code. There is no contact form
// here: the site has none. The frontend image counts no page views here, so
// the text names none. The API may read the cv content from cvd, server to
// server, but only when the operator configured a cvd. The text says so, and
// states what the call carries and what is cached (docs/analytics.md, "The cv
// data read"). Change it only together with that section.
// No navigate prop: the language switch is a full page load, every language
// is its own prerendered page with its own head.
const { locale } = useLanguage()
</script>

<template>
  <GovueLegalPage page="privacy" :skip-link="false" :back-href="`/${locale}/`">
    <div v-if="locale === 'de'" class="flex flex-col gap-4 text-text">
      <h2 class="text-xl font-semibold">Verantwortlicher</h2>
      <p>
        {{ operator.name }}, {{ operator.street }}, {{ operator.city }}<br />
        E-Mail:
        <a class="text-accent-text hover:underline" :href="`mailto:${operator.email}`">{{
          operator.email
        }}</a>
      </p>

      <h2 class="text-xl font-semibold">Was diese Website auf Ihrem Gerät speichert</h2>
      <p>
        Diese Website setzt keine Cookies und lädt keine Skripte, Schriften oder Bilder von Dritten.
        Wenn Sie über den Schalter in der Kopfzeile die Farbdarstellung (hell, dunkel oder System)
        ändern, speichert Ihr Browser diese Auswahl im lokalen Speicher Ihres Geräts. Sie wird nicht
        an den Server gesendet.
      </p>

      <h2 class="text-xl font-semibold">Betrieb der Website</h2>
      <p>
        Die Website wird auf eigener Hardware in Deutschland betrieben. Einen Hosting-Anbieter
        setzen wir dafür nicht ein.
      </p>
      <p>
        Die Inhalte zu Projekten, Fähigkeiten, Werkzeugen und Zertifikaten kann der Server dieser
        Website bei Bedarf von einem eigenen Dienst abrufen, von Server zu Server. Das geschieht
        nur, wenn wir einen solchen Dienst eingerichtet haben. Ist keiner eingerichtet, findet kein
        Abruf statt, und die Website zeigt diese Inhalte nicht.
      </p>
      <p>
        Der Abruf enthält keine Daten über Sie, also weder Ihre IP-Adresse noch Ihren User-Agent,
        die verweisende Adresse oder ein Cookie. Außer den technisch üblichen Bestandteilen einer
        HTTP-Anfrage enthält er nur die gewünschte Sprache und, sobald eine Kopie vorliegt, deren
        Versionskennung (ETag). Nichts davon stammt von Ihnen. Der Dienst sieht die Adresse des
        Servers dieser Website.
      </p>
      <p>
        Ein Besuch kann einen Abruf auslösen, aber nur, wenn noch keine Kopie vorliegt oder die
        Kopie abgelaufen ist. Eine Kopie bedient alle Besucher. Der Dienst erfährt so, wann eine
        Anfrage einging, nicht, wer sie gestellt hat. Der Server hält die abgerufenen Inhalte im
        Arbeitsspeicher und speichert sie nicht auf einem Datenträger. Antwortet der Dienst nicht,
        meldet er einen Fehler oder sendet er ein unbrauchbares Dokument, zeigt die Website weiter
        die zuletzt abgerufene Kopie, solange eine vorliegt. Ein Neustart verwirft die Kopie. Ihr
        Browser nimmt dazu keinen Kontakt zu einem anderen Server auf.
      </p>

      <h2 class="text-xl font-semibold">Zugriffsprotokolle</h2>
      <p>
        Beim Aufruf der Website entstehen zwei Zugriffsprotokolle, die auch Ihre IP-Adresse
        enthalten. Sie dienen dem sicheren und stabilen Betrieb.
      </p>
      <p>Das Protokoll der Anwendung enthält pro Aufruf:</p>
      <ul class="list-disc pl-6">
        <li>den Zeitpunkt des Aufrufs,</li>
        <li>die Anfragemethode, zum Beispiel <code>GET</code>,</li>
        <li>die Seite als Routenmuster, nicht die aufgerufene Adresse mit ihren Parametern,</li>
        <li>den HTTP-Statuscode und die übertragene Datenmenge,</li>
        <li>die Bearbeitungsdauer,</li>
        <li>Ihre IP-Adresse, ermittelt hinter den vorgeschalteten Proxys.</li>
      </ul>
      <p>
        Der User-Agent und die verweisende Adresse (Referrer) stehen nicht im Protokoll der
        Anwendung.
      </p>
      <p>
        Das Protokoll des vorgeschalteten Ingress, der Ihre Anfrage zuerst annimmt, enthält in der
        üblichen Form eines Webserver-Protokolls:
      </p>
      <ul class="list-disc pl-6">
        <li>Ihre IP-Adresse,</li>
        <li>Datum und Uhrzeit der Anfrage,</li>
        <li>
          die Anfragezeile (aufgerufene Seite bzw. Datei mit Parametern, Anfragemethode und
          Protokollversion),
        </li>
        <li>den HTTP-Statuscode und die übertragene Datenmenge,</li>
        <li>den User-Agent Ihres Browsers,</li>
        <li>die verweisende Adresse (Referrer), sofern Ihr Browser sie übermittelt.</li>
      </ul>
      <p>
        Beide Protokolle werden nach 30 Tagen gelöscht. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f
        DSGVO. Unser berechtigtes Interesse ist der sichere Betrieb der Website, die Analyse von
        Fehlern und die Abwehr von Missbrauch. Wir haben dieses Interesse gegen Ihre Rechte
        abgewogen und halten die Daten gering.
      </p>

      <h2 class="text-xl font-semibold">Widerspruch gegen die Protokolle</h2>
      <p>
        Sie können den Zugriffsprotokollen jederzeit nach Art. 21 DSGVO widersprechen. Schreiben Sie
        dazu an die oben genannte E-Mail-Adresse.
      </p>

      <h2 class="text-xl font-semibold">Links zu anderen Websites</h2>
      <p>
        Die Startseite verlinkt auf GitHub, LinkedIn und Stackmeister und nennt eine E-Mail-Adresse.
        Beim Laden der Seite wird keine dieser Seiten kontaktiert. Erst wenn Sie einem Link folgen,
        gelten die Datenschutzhinweise der jeweiligen Website.
      </p>

      <h2 class="text-xl font-semibold">E-Mail</h2>
      <p>
        Wenn Sie uns eine E-Mail schreiben, erhalten wir Ihre E-Mail-Adresse und den Inhalt Ihrer
        Nachricht.
      </p>

      <h2 class="text-xl font-semibold">Ihre Rechte</h2>
      <p>
        Sie haben nach der Datenschutz-Grundverordnung das Recht auf Auskunft, Berichtigung,
        Löschung, Einschränkung der Verarbeitung und Datenübertragbarkeit sowie das Recht, der
        Verarbeitung zu widersprechen. Sie können sich außerdem bei einer
        Datenschutzaufsichtsbehörde beschweren, zum Beispiel in dem Mitgliedstaat Ihres gewöhnlichen
        Aufenthaltsorts, Ihres Arbeitsplatzes oder des Orts des mutmaßlichen Verstoßes. Zur Ausübung
        Ihrer Rechte schreiben Sie an die oben genannte E-Mail-Adresse.
      </p>
    </div>

    <div v-else class="flex flex-col gap-4 text-text">
      <p class="text-text-muted">
        The German version of this page is the legally binding one.
        <a class="text-accent-text hover:underline" href="/de/privacy">View the German version</a>
      </p>

      <h2 class="text-xl font-semibold">Controller</h2>
      <p>
        {{ operator.name }}, {{ operator.street }}, {{ operator.city }}, Germany<br />
        Email:
        <a class="text-accent-text hover:underline" :href="`mailto:${operator.email}`">{{
          operator.email
        }}</a>
      </p>

      <h2 class="text-xl font-semibold">What this site stores on your device</h2>
      <p>
        This site sets no cookies and loads no scripts, fonts or images from third parties. If you
        change the colour mode (light, dark or system) with the switch in the header, your browser
        keeps that choice in the local storage of your device. It is not sent to the server.
      </p>

      <h2 class="text-xl font-semibold">Operation of the site</h2>
      <p>The site is operated on our own hardware in Germany. We use no hosting provider for it.</p>
      <p>
        The server of this site can load the content on projects, skills, tools and certificates
        from a service of our own when needed, from server to server. This happens only if we have
        set up such a service. If none is set up, no call is made and the site does not show this
        content.
      </p>
      <p>
        The call carries no data about you, so neither your IP address nor your user agent, the
        referring address or a cookie. Besides the technically usual parts of an HTTP request, it
        carries only the requested language and, once a copy exists, the version tag (ETag) of that
        copy. None of it comes from you. The service sees the address of this site's server.
      </p>
      <p>
        A visit can trigger a call, but only when no copy exists yet or the copy has expired. One
        copy serves every visitor. The service learns when a request came in, not who made it. The
        server keeps the loaded content in memory and does not write it to a storage device. If the
        service does not answer, reports an error or sends an unusable document, the site keeps
        showing the last copy it loaded, as long as one exists. A restart discards the copy. Your
        browser contacts no other server for it.
      </p>

      <h2 class="text-xl font-semibold">Access logs</h2>
      <p>
        When you visit the site, two access logs are written that also contain your IP address. They
        serve secure and stable operation.
      </p>
      <p>The log of the application contains, per request:</p>
      <ul class="list-disc pl-6">
        <li>the time of the request,</li>
        <li>the request method, for example <code>GET</code>,</li>
        <li>the page as a route pattern, not the requested address with its parameters,</li>
        <li>the HTTP status code and the amount of data sent,</li>
        <li>the processing time,</li>
        <li>your IP address, determined behind the proxies in front.</li>
      </ul>
      <p>The user agent and the referring address (referrer) are not in the application log.</p>
      <p>
        The log of the ingress in front of the application, which accepts your request first,
        contains, in the usual form of a web server log:
      </p>
      <ul class="list-disc pl-6">
        <li>your IP address,</li>
        <li>the date and time of the request,</li>
        <li>
          the request line (the page or file requested with its parameters, the request method and
          the protocol version),
        </li>
        <li>the HTTP status code and the amount of data sent,</li>
        <li>the user agent of your browser,</li>
        <li>the referring address (referrer), where your browser sends it.</li>
      </ul>
      <p>
        Both logs are deleted after 30 days. The legal basis is Art. 6(1)(f) GDPR. Our legitimate
        interest is the secure operation of the site, the analysis of errors and the defence against
        abuse. We weighed this interest against your rights and keep the data minimal.
      </p>

      <h2 class="text-xl font-semibold">Objection to the logs</h2>
      <p>
        You can object to the access logs at any time under Art. 21 GDPR. To do so, write to the
        email address above.
      </p>

      <h2 class="text-xl font-semibold">Links to other websites</h2>
      <p>
        The start page links to GitHub, LinkedIn and Stackmeister and names an email address. None
        of these sites is contacted when the page loads. Only when you follow a link do the privacy
        notices of that website apply.
      </p>

      <h2 class="text-xl font-semibold">Email</h2>
      <p>
        If you write us an email, we receive your email address and the content of your message.
      </p>

      <h2 class="text-xl font-semibold">Your rights</h2>
      <p>
        Under the General Data Protection Regulation you have the right of access, rectification,
        erasure, restriction of processing and data portability, and the right to object to
        processing. You can also lodge a complaint with a data protection supervisory authority, for
        example in the member state of your habitual residence, your place of work or the place of
        the alleged infringement. To exercise your rights, write to the email address above.
      </p>
    </div>
  </GovueLegalPage>
</template>
