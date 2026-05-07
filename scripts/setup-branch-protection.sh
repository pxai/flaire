#!/bin/bash
# Run this once to set up branch protection on master.
# Requires: gh CLI installed and authenticated (gh auth login)

gh api /repos/pxai/flaire/branches/master/protection \
  --method PUT \
  --input - <<'EOF'
{
  "required_status_checks": {
    "strict": true,
    "contexts": [
      "CI / lint",
      "CI / test",
      "CI / test-backend"
    ]
  },
  "enforce_admins": false,
  "required_pull_request_reviews": null,
  "restrictions": null
}
EOF

echo "Branch protection enabled on master — CI must pass before merge."
