# Tiltyard. "make" lists the commands.
PORT ?= 8080
TLS_PORT ?= 8443
CERTS := .certs
LAN := $(shell ipconfig getifaddr en0 2>/dev/null || hostname -I 2>/dev/null | cut -d' ' -f1)

help:
	@echo "make run      start on http://localhost:$(PORT) (this computer only: phones fall back to touch)"
	@echo "make dev      start with HTTPS on your network, so phones can share motion sensors"
	@echo "make tunnel   start behind a public HTTPS address (needs ngrok or cloudflared)"
	@echo "make test     unit tests"
	@echo "make e2e      the whole thing in hidden browsers: two screens, phones, every game"
	@echo "make load     ten bot phones at once: does the host keep its frame rate? (N=20 for more, GPU=1 to use the graphics card)"
	@echo "make doctor   check the tools"

node_modules: package.json
	npm install
	@touch node_modules

run: node_modules
	PORT=$(PORT) node server/server.js

# A certificate this computer signs for itself, good for localhost and its network address.
$(CERTS)/cert.pem:
	@mkdir -p $(CERTS)
	openssl req -x509 -newkey rsa:2048 -nodes -days 365 -keyout $(CERTS)/key.pem -out $(CERTS)/cert.pem \
	  -subj "/CN=Tiltyard dev" -addext "subjectAltName=DNS:localhost,IP:127.0.0.1$(if $(LAN),$(comma)IP:$(LAN))" 2>/dev/null
comma := ,

dev: node_modules $(CERTS)/cert.pem
	@echo "Phones will warn that the certificate is not trusted: choose to continue."
	PORT=$(TLS_PORT) TLS_KEY=$(CERTS)/key.pem TLS_CERT=$(CERTS)/cert.pem node server/server.js

tunnel: node_modules
	@command -v ngrok >/dev/null || command -v cloudflared >/dev/null || { echo "Install ngrok or cloudflared first (brew install ngrok, or brew install cloudflared)"; exit 1; }
	@echo "Open the https address printed below on the big screen."
	@(PORT=$(PORT) node server/server.js & echo $$! > .server.pid); \
	  trap 'kill `cat .server.pid`; rm -f .server.pid' EXIT; \
	  if command -v ngrok >/dev/null; then ngrok http $(PORT); else cloudflared tunnel --url http://localhost:$(PORT); fi

test: node_modules
	npm test

e2e: node_modules
	node scripts/e2e.mjs

load: node_modules
	node scripts/load.mjs

doctor:
	@node --version | sed 's/^/node /'
	@command -v openssl >/dev/null && echo "openssl ok (make dev)" || echo "openssl missing: make dev will not work"
	@command -v ngrok >/dev/null && echo "ngrok ok (make tunnel)" || { command -v cloudflared >/dev/null && echo "cloudflared ok (make tunnel)" || echo "no ngrok or cloudflared: make tunnel will not work"; }
	@echo "network address: $(or $(LAN),none found)"

.PHONY: help run dev tunnel test e2e load doctor
