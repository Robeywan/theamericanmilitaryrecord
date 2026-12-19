'use strict';

module.exports = {
  '/plugin/': {
    title: 'American Military Record plugin',
    description: 'Search the independent historical archive and open records and citations from Codex and ChatGPT.',
    body: `
      <p>The American Military Record plugin from Robey Productions searches this independent historical archive. It returns links to permanent record pages and their attached references.</p>
      <h2>What it does</h2>
      <ul>
        <li>Search by a name, conflict, location, or keyword. Add a year when you want to narrow the search.</li>
        <li>Browse the records indexed for a year, including actions that continued into that year.</li>
        <li>Open a record for its dates, location, participants, research status, and source citations.</li>
      </ul>
      <h2>Try a research question</h2>
      <ul>
        <li>Find the December 1943 record for the Lampang rail yards and show its citation.</li>
        <li>Open the Siege of Boston record. What dates and source does the archive list?</li>
      </ul>
      <p>The archive is provisional. Some records have no attached reference, and an empty search does not establish that an event did not occur.</p>
      <nav class="archive-path" aria-label="Plugin information">
        <a href="/plugin/privacy/">Privacy</a>
        <a href="/plugin/terms/">Terms of use</a>
        <a href="/plugin/support/">Support</a>
      </nav>`,
  },
  '/plugin/privacy/': {
    title: 'Plugin privacy',
    description: 'How the American Military Record plugin handles requests to read the public archive.',
    body: `
      <p>This notice applies to the American Military Record plugin and its archive lookup service from Robey Productions.</p>
      <h2>What is sent to the archive service</h2>
      <p>When you use a lookup tool, ChatGPT or Codex sends the tool arguments needed for that request, such as a search term, year, or record identifier. The service uses those arguments to read the public catalog and return matching records.</p>
      <h2>How requests are handled</h2>
      <p>The archive lookup operates without an archive account. Its application code processes requests in memory and has no application database for user profiles, searches, or conversations. The archive lookup is hosted by Cloudflare, and GitHub Pages hosts the public archive files. These hosting services may handle standard network or service information as part of running their infrastructure.</p>
      <p>Use the plugin for public historical research. Keep personal details, credentials, and restricted research out of search requests and public support reports.</p>
      <h2>Other services</h2>
      <p>OpenAI handles your use of ChatGPT and Codex. External citation sites handle visits to their own pages. See the <a href="https://openai.com/policies/privacy-policy/">OpenAI Privacy Policy</a>, <a href="https://www.cloudflare.com/privacypolicy/">Cloudflare Privacy Policy</a>, and <a href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement">GitHub Privacy Statement</a>.</p>
      <p>For questions about the archive service, see <a href="/plugin/support/">plugin support</a>.</p>`,
  },
  '/plugin/terms/': {
    title: 'Plugin terms of use',
    description: 'Terms that apply to use of the American Military Record plugin.',
    body: `
      <p>These terms apply to the American Military Record plugin and its archive lookup service from Robey Productions. The plugin is available without a purchase and is intended for historical research.</p>
      <h2>Using archive records</h2>
      <p>The archive is an independent research edition. Its record summaries and citations are offered for reference. Coverage, dates, names, and attributions may be incomplete or provisional. Verify material claims against the cited sources before relying on them.</p>
      <p>Credit the original sources when quoting or reusing their material and follow the applicable terms and rights notices. A link or citation in the archive does not grant permission to reuse third-party material.</p>
      <h2>Using the lookup service</h2>
      <p>Use the service lawfully and avoid activity that disrupts access for others. Follow the applicable terms of ChatGPT or Codex when you use the plugin there.</p>
      <p>For corrections and assistance, see <a href="/plugin/support/">plugin support</a>.</p>`,
  },
  '/plugin/support/': {
    title: 'Plugin support',
    description: 'Report a problem or suggest a sourced correction for the American Military Record plugin.',
    body: `
      <p>For an archive lookup problem, include the record link, search words you can share publicly, and what happened. For a historical correction, include the existing record ID and a published reference, including the page number if known.</p>
      <p><a href="https://github.com/Robeywan/theamericanmilitaryrecord/issues">Report a problem in the archive’s GitHub issue tracker</a></p>
      <p>Issues are public. Keep private information, restricted research, and sensitive locations out of the issue. To confirm what the plugin can do, return to <a href="/plugin/">the plugin overview</a>.</p>`,
  },
};
