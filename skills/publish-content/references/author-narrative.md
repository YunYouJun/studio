# Author narrative input

Use this contract when a creator supplies a personal draft that should anchor AI adaptations.

## Source record

Keep the record inside the private `.studio` Campaign artifact:

```json
{
  "authorNarrative": {
    "source": "user_confirmed",
    "originalText": "Verbatim creator draft",
    "preserve": ["Meaning or wording that must survive adaptation"],
    "editorialIntent": "Desired voice, audience, or emphasis"
  }
}
```

Do not correct or normalize `originalText`. The receipt binds it with SHA-256 instead of exposing the private prose.

## Source ledger

Before adapting copy, classify every meaningful claim:

| Authority | Meaning | Editing rule |
| --- | --- | --- |
| `author-confirmed` | Personal memory, motivation, or intent supplied by the creator | May be compressed; do not contradict or embellish |
| `repository-verified` | Supported by a commit, README, documentation, demo, package registry, or live URL | Cite the concrete source and observed date/version |
| `editorial-inference` | Framing proposed by the writer or AI | Keep out of factual copy unless the creator explicitly adopts it |

When sources appear to disagree, preserve both with precise wording. For example, a project idea may begin in summer while its repository is created in December; do not silently replace one date with the other.

## Approval checklist

The creator must review:

- whether the adaptation still sounds like them;
- whether personal claims remain accurate;
- whether repository facts describe the currently public release;
- whether compressed wording changes meaning;
- whether any editorial inference should be promoted to an author-confirmed claim.
