#!/bin/bash
# Посредник с постоянным IP для Bybit P2P API.
# Сервер «Лимитов» (Cloudflare) ходит к Bybit через этот сервер, а в ключе Bybit указан его IP.
# Ключи Bybit здесь НЕ хранятся — запросы подписывает сервер в Cloudflare, этот только пересылает.
set -e
[ "$(id -u)" = 0 ] || { echo "Запусти через sudo:  curl -fsSL <ссылка> | sudo bash"; exit 1; }
# Oracle Cloud: в Ubuntu закрыты все порты, кроме SSH — открываем 80 и 443 (нужны для HTTPS)
if iptables -S INPUT 2>/dev/null | grep -q "reject-with icmp-host-prohibited"; then
  echo "== Открываю порты 80 и 443 (Oracle) =="
  for P in 80 443; do iptables -C INPUT -p tcp --dport $P -j ACCEPT 2>/dev/null || iptables -I INPUT 5 -p tcp --dport $P -j ACCEPT; done
  (command -v netfilter-persistent >/dev/null && netfilter-persistent save >/dev/null 2>&1) || (mkdir -p /etc/iptables && iptables-save > /etc/iptables/rules.v4)
fi
if command -v firewall-cmd >/dev/null 2>&1 && firewall-cmd --state >/dev/null 2>&1; then firewall-cmd --permanent --add-service=http --add-service=https >/dev/null; firewall-cmd --reload >/dev/null; fi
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
[ -s "$TOKEN_FILE" ] || openssl rand -hex 16 > "$TOKEN_FILE"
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
[ "$CODE" = 200 ] || echo "Если не 200 и это Oracle: в консоли Oracle открой порты 80 и 443 (Networking → VCN → Security List → Add Ingress Rule) и запусти скрипт ещё раз."
