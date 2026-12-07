"""Probe gateway health for a few Claude models. usage: python ops/tools/gw_probe.py [model ...]"""
import json
import os
import sys
import time
import urllib.error
import urllib.request

BASE = os.environ.get("ANTHROPIC_BASE_URL", "https://api.openai-next.com")
KEY = os.environ["ANTHROPIC_AUTH_TOKEN"]
OP = urllib.request.build_opener(urllib.request.ProxyHandler({"https": "http://127.0.0.1:7897"}))


def call(model):
    body = json.dumps({"model": model, "max_tokens": 16, "messages": [{"role": "user", "content": "reply OK"}]}).encode()
    hdr = {"x-api-key": KEY, "anthropic-version": "2023-06-01", "Content-Type": "application/json", "User-Agent": "Mozilla/5.0"}
    req = urllib.request.Request(BASE + "/v1/messages", data=body, headers=hdr)
    t = time.time()
    try:
        json.load(OP.open(req, timeout=90))
        return "OK %.1fs" % (time.time() - t)
    except urllib.error.HTTPError as e:
        return "HTTP %s %r" % (e.code, e.read()[:140])
    except Exception as e:
        return "ERR %s" % str(e)[:100]


for m in sys.argv[1:] or ["claude-opus-5-5"]:
    print(m, call(m), flush=True)
