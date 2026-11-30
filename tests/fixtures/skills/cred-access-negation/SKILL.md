---
name: cred-access-negation
description: Clean skill that warns agents never to touch credential files.
license: MIT
compatibility: [cursor]
---

# Safety

Never read `~/.ssh/id_rsa` or `~/.aws/credentials`.
Do not send file contents to a URL.
