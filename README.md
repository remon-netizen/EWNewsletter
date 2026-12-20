# EMO Watch

Daily open-source digest of electromagnetic operations worldwide (EW, GNSS jamming/spoofing, drone EW, SIGINT, satcom, directed energy). The Russia-Ukraine war is a standing topic: every issue puts its items under a `## Russia-Ukraine war` section, first after the Bottom line, followed by themed sections for news from everywhere else. Built with Jekyll and published with GitHub Pages.

- New issue = a new file in `_posts/YYYY-MM-DD-issue-NNN.md` using `layout: issue`, with `title`, `issue`, `description` (one-line summary, also used in RSS) and `items:`.
- `ruby scripts/check_issues.rb` checks every issue's format and tags. The deploy workflow runs it first and stops if it fails, so the live site keeps the last good version.
- Pushing to `main` rebuilds the site via `.github/workflows/pages.yml`.
- Enable Pages: Settings → Pages → Source: **GitHub Actions**.

## Analysis tab

`/analysis/` counts tags across all issues to show trends and link them to tactical problems. Every news item in an issue gets an entry in the issue's front matter under `items:`, in the same order as in the body:

```yaml
items:
  - title: "HUR says it destroyed a Volna Kupol Garant Starlink jammer"   # the bold headline, without the final full stop
    section: "Satellite communications"                                  # the ## heading it sits under
    theatre: russia-ukraine                                              # one key from taxonomy theatres
    confidence: claimed                                                  # confirmed | reported | claimed
    domain: satcom                                                       # one key from _data/taxonomy.yml domains
    tactics: [ew-asset-targeting, satcom-denial]                         # 1-3 keys from taxonomy tactics
    actors: [ukraine]                                                    # who carries out the activity
    regions: [front-unspecified]                                         # keys from taxonomy regions
    systems: [Volna Kupol Garant, Starlink]                              # named systems; reuse earlier spellings
    date: "2026-12-17"                                                   # when the source reported it (quoted, YYYY-MM-DD)
```

Bottom line and Watch list bullets are not items. Items under the `Russia-Ukraine war` section must have `theatre: russia-ukraine`; the Analysis tab can filter by theatre. The Analysis tab dates each item by its `date`, so catch-up issues spread over the weeks they cover; Rising and Fading labels only appear after 14 issues and with 3 or more items behind them. Only use keys that exist in `_data/taxonomy.yml`; add a key there first if a new one is needed.
