"""Print gateway spend against the key cap. Reads the key from the environment only."""
import json
import os
import time
import urllib.request

base = os.environ.get("ANTHROPIC_BASE_URL", "https://api.openai-next.com")
key = os.environ["ANTHROPIC_AUTH_TOKEN"]
headers = {"Authorization": "Bearer " + key, "User-Agent": "Mozilla/5.0"}


def get(path, tries=4):
    # Direct connections to the gateway often get their TLS handshake cut; the local proxy is reliable.
    # Try proxy first, then direct, and repeat a few times before giving up.
    openers = [
        urllib.request.build_opener(urllib.request.ProxyHandler({"https": "http://127.0.0.1:7897", "http": "http://127.0.0.1:7897"})),
        urllib.request.build_opener(urllib.request.ProxyHandler({})),
    ]
    last = None
    for i in range(tries):
        for op in openers:
            try:
                req = urllib.request.Request(base + path, headers=headers)
                return json.load(op.open(req, timeout=20))
            except Exception as e:
                last = e
        time.sleep(1.5 * (i + 1))
    raise last


usage = get("/v1/dashboard/billing/usage?start_date=2026-11-01&end_date=2026-12-31")
key_cap = get("/v1/dashboard/billing/subscription")["hard_limit_usd"]
# total_usage is in cents (calibrated against the credits page)
spent = usage["total_usage"] / 100
# The user raised the working budget to $200 on 2026-11-30 (key cap is also $200).
BUDGET = 200
print("spent $%.2f | working budget $%d (left $%.2f) | key cap $%s" % (spent, BUDGET, BUDGET - spent, key_cap))
if spent > BUDGET * 0.8:
    print("WARNING: over 80% of the working budget")
