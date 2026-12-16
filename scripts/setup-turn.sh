#!/usr/bin/env bash
# Video relay for DirMegle, run ON the server: bash scripts/setup-turn.sh
# Calls hide both people's IP addresses, so every call goes through this relay;
# without it no video can connect at all. Safe to run again.
set -euo pipefail
cd "$(dirname "$0")/.."
IP=$(ip -4 -o addr show scope global | awk '{split($4,a,"/"); print a[1]; exit}')
command -v turnserver >/dev/null || {
  sudo apt-get update -qq
  sudo DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=l apt-get install -y -qq coturn >/dev/null
}
umask 077
grep -q '^TURN_SECRET=' .env || echo "TURN_SECRET=$(openssl rand -hex 32)" >> .env
grep -q '^TURN_SERVER=' .env || echo "TURN_SERVER=turn:$IP:3478?transport=udp,turn:$IP:3478?transport=tcp" >> .env
{
  cat <<CONF
listening-ip=$IP
relay-ip=$IP
listening-port=3478
min-port=49160
max-port=49359
fingerprint
use-auth-secret
realm=dirmegle.com
stale-nonce=600
user-quota=8
total-quota=160
max-bps=500000
no-cli
no-tls
no-dtls
no-tcp-relay
no-multicast-peers
no-software-attribute
syslog
simple-log
# Never relay into this machine's private networks or the cloud metadata address.
denied-peer-ip=0.0.0.0-0.255.255.255
denied-peer-ip=10.0.0.0-10.255.255.255
denied-peer-ip=100.64.0.0-100.127.255.255
denied-peer-ip=127.0.0.0-127.255.255.255
denied-peer-ip=169.254.0.0-169.254.255.255
denied-peer-ip=172.16.0.0-172.31.255.255
denied-peer-ip=192.168.0.0-192.168.255.255
denied-peer-ip=::1
denied-peer-ip=fc00::-fdff:ffff:ffff:ffff:ffff:ffff:ffff:ffff
denied-peer-ip=fe80::-febf:ffff:ffff:ffff:ffff:ffff:ffff:ffff
CONF
  sed -n 's/^TURN_SECRET=/static-auth-secret=/p' .env
} | sudo tee /etc/turnserver.conf >/dev/null
sudo chown root:turnserver /etc/turnserver.conf
sudo chmod 640 /etc/turnserver.conf
sudo ufw allow 3478 comment 'dirmegle video relay' >/dev/null
sudo ufw allow 49160:49359/udp comment 'dirmegle video relay' >/dev/null
sudo systemctl enable -q coturn
sudo systemctl restart coturn
sleep 2
systemctl is-active coturn
sudo ss -lnup | grep -c "$IP:3478" >/dev/null && echo "relay listening on $IP:3478"
