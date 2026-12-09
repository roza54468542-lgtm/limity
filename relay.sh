#!/bin/bash
# Посредник с постоянным IP для Bybit P2P API.
# Сервер «Лимитов» (Cloudflare) ходит к Bybit через этот сервер, а в ключе Bybit указан его IP.
# Ключи Bybit здесь НЕ хранятся — запросы подписывает сервер в Cloudflare, этот только пересылает.
set -e
echo "== Ставлю Caddy (веб-сервер с автоматическим HTTPS) =="
apt-get update -y >/dev/null
apt-get install -y debian-keyring debian-archive-keyring apt-transport-https curl gnupg openssl >/dev/null
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --batch --yes --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
apt-get update -y >/dev/null
apt-get install -y caddy >/dev/null

IP=$(curl -4 -s https://api.ipify.org)
HOST="${IP//./-}.sslip.io"
TOKEN_FILE=/etc/caddy/relay-token
[ -s "$TOKEN_FILE" ] || openssl rand -hex 24 > "$TOKEN_FILE"
TOKEN=$(cat "$TOKEN_FILE")

cat > /etc/caddy/Caddyfile <<EOF
$HOST {
	@ok header X-Relay-Token $TOKEN
	handle @ok {
		reverse_proxy https://api.bybit.com {
			header_up Host api.bybit.com
			header_up -X-Relay-Token
		}
	}
	respond "no" 403
}
EOF
systemctl enable caddy >/dev/null 2>&1 || true
systemctl restart caddy
sleep 8
CODE=$(curl -s -o /dev/null -w '%{http_code}' -H "X-Relay-Token: $TOKEN" "https://$HOST/v5/market/time" || true)

echo
echo "================ ГОТОВО ================"
echo "IP сервера (впиши в ключ Bybit):   $IP"
echo "BYBIT_RELAY (в Cloudflare):        https://$HOST"
echo "BYBIT_RELAY_TOKEN (в Cloudflare):  $TOKEN"
echo "Проверка связи с Bybit:            $CODE (200 = всё хорошо)"
echo "========================================"
