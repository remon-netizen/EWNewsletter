# EMO Watch: Ukraine/Russia

Daily open-source digest of electromagnetic operations (EW, GNSS jamming/spoofing, drone EW, SIGINT, satcom, directed energy) in the Russia-Ukraine war. Built with Jekyll and published with GitHub Pages.

- New issue = a new file in `_posts/YYYY-MM-DD-issue-NNN.md` using `layout: issue`.
- Pushing to `main` rebuilds the site via `.github/workflows/pages.yml`.
- Enable Pages: Settings → Pages → Source: **GitHub Actions**.

## Analysis tab

`/analysis/` counts tags across all issues to show trends and link them to tactical problems. Every news item in an issue gets an entry in the issue's front matter under `items:`, in the same order as in the body:

```yaml
items:
  - title: "HUR says it destroyed a Volna Kupol Garant Starlink jammer"   # the bold headline, without the final full stop
    section: "Satellite communications"                                  # the ## heading it sits under
    confidence: claimed                                                  # confirmed | reported | claimed
    domain: satcom                                                       # one key from _data/taxonomy.yml domains
    tactics: [ew-asset-targeting, satcom-denial]                         # 1-3 keys from taxonomy tactics
    actors: [ukraine]                                                    # who carries out the activity
    regions: [front-unspecified]                                         # keys from taxonomy regions
    systems: [Volna Kupol Garant, Starlink]                              # named systems; reuse earlier spellings
```

Bottom line and Watch list bullets are not items. Only use keys that exist in `_data/taxonomy.yml`; add a key there first if a new one is needed.
