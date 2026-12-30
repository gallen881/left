#!/usr/bin/env bash
# Installs left, a blog on a desk, on a Linux server, or updates it. Run with --help for the options.
set -euo pipefail
umask 022

NAME=left
PREFIX=/opt/$NAME          # the program, its own Node.js and its own Blender
DATA=/var/lib/$NAME        # database, uploads and photos: the only folder to back up
SETTINGS=/etc/$NAME.env
UNITS=/etc/systemd/system

NODE_VERSION=22.24.0
NODE_SHA256_x64=d97f6cf3dcda8aac8401ffc168b0e6b6debb387a10816752e40e4bc88de33fa2
NODE_SHA256_arm64=2c80687029b236cb3db838be270e061391b6cee0bf32ac9aa303a3f15c405152
BLENDER_VERSION=4.5.18
BLENDER_SHA256=1109ac2261edee8d1074283ddefc6f150a7590e1d6c73ac00144ce64cc81ffad

usage() {
	cat <<TEXT
Installs left, a blog on a desk, as a service that starts with the machine, reachable over plain HTTP.
To update, run update.sh, or this again from a newer copy of the code; posts, photos and settings are kept.

  sudo ./install.sh [options]

  --port N         port to listen on (default 3000)
  --blender FILE   use this Blender 4.5 instead of downloading one (1.2 GB unpacked);
                   needed on ARM, where blender.org offers no Linux build
  --password       only set a new owner password
  --uninstall      remove the program; $DATA is kept
  --help           show this text

Needs systemd, glibc 2.28 or newer (Debian 10, Ubuntu 20.04, RHEL 8, or later),
2.8 GB of memory including swap, and 2.6 GB of disk space.

  $PREFIX       program
  $DATA   posts, photos, database: back up this folder
  $SETTINGS   port, address and other settings
TEXT
}

step() { printf '\n==> %s\n' "$*"; }
trap 'printf "\nError: stopped unexpectedly at line %s of install.sh\n" "$LINENO" >&2' ERR
die() { printf '\nError: %s\n' "$*" >&2; exit 1; }
have() { command -v "$1" >/dev/null 2>&1; }

port='' blender='' action=install
args=("$@")
while [ $# -gt 0 ]; do
	case $1 in
		--port) port=${2:-}; [[ $port =~ ^[0-9]{1,5}$ ]] && ((10#$port >= 1 && 10#$port <= 65535)) || die "--port needs a number from 1 to 65535"; shift 2 ;;
		--blender) [ -x "${2:-}" ] && [ -f "$2" ] || die "--blender needs the path of the Blender program"; blender=$(readlink -f "$2"); shift 2 ;;
		--password) action=password; shift ;;
		--uninstall) action=uninstall; shift ;;
		-h | --help) usage; exit ;;
		*) usage >&2; die "unknown option: $1" ;;
	esac
done

if [ "$(id -u)" != 0 ]; then
	have sudo || die "run this as root"
	exec sudo -- bash "$0" ${args[@]+"${args[@]}"}
fi

# The name is a common word, so make sure that what is there is ours
if [ -n "$(ls -A "$PREFIX" 2>/dev/null)" ] && [ ! -f "$PREFIX/node/.version" ]; then
	die "$PREFIX is where the program goes, but something else is in it. If it is this code, move it, for example to /root/$NAME-code, and run install.sh there"
fi
account_home=$(getent passwd $NAME | cut -d: -f6) || true
[ -z "$account_home" ] || [ "$account_home" = "$DATA" ] || die "this machine already has an account named $NAME, which the site needs for itself"

setting() { if [ -f "$SETTINGS" ]; then sed -n "s/^$1=//p" "$SETTINGS" | tail -n 1; fi; }

# Run something as the site's own account, with its own Node.js
as_site() { runuser -u $NAME -- env HOME="$DATA" DATA_DIR="$DATA" PATH="$PREFIX/node/bin:$PATH" "$@"; }

password=''
ask_password() {
	if ! { : </dev/tty; } 2>/dev/null; then
		return 0 # Nobody to ask; the closing message says how to set it
	fi
	local again
	printf '\nChoose the password that opens the locked drawer on the desk, where you write and rearrange things.\n' >/dev/tty
	while :; do
		IFS= read -rsp 'Password (not shown while typing): ' password </dev/tty; echo >/dev/tty
		[ -n "$password" ] || continue
		IFS= read -rsp 'Type it again: ' again </dev/tty; echo >/dev/tty
		[ "$password" = "$again" ] && break
		echo 'They do not match. Try again.' >/dev/tty
	done
}

# admin-user.mjs asks twice; printf is part of bash, so the password never shows up in the process list
save_password() { (cd "$PREFIX/app" && printf '%s\n%s\n' "$password" "$password" | as_site node scripts/admin-user.mjs >/dev/null); }

has_owner() {
	(cd "$PREFIX/app" && as_site node --input-type=module -e '
		import Database from "better-sqlite3";
		const db = new Database(process.env.DATA_DIR + "/blog.db");
		process.exit(db.prepare("SELECT 1 FROM users WHERE role = ?").get("admin") ? 0 : 1);')
}

if [ $action = password ]; then
	[ -f "$DATA/blog.db" ] && [ -d "$PREFIX/app" ] || die "$NAME is not installed yet"
	ask_password
	[ -n "$password" ] || die "a terminal is needed to type the password"
	save_password
	echo 'Password set. The drawer is locked again on every device.'
	exit
fi

if [ $action = uninstall ]; then
	systemctl disable --now $NAME $NAME-photo 2>/dev/null || true
	rm -f "$UNITS/$NAME.service" "$UNITS/$NAME-photo.service" "$SETTINGS"
	systemctl daemon-reload
	rm -rf "$PREFIX"
	if id $NAME >/dev/null 2>&1; then userdel $NAME; fi
	echo "Removed. Your posts and photos are still in $DATA; delete that folder yourself if you no longer want them."
	exit
fi

# ---------------------------------------------------------------- can it work here?
SOURCE=$(cd "$(dirname "$(readlink -f "$0")")" && pwd)
grep -qs "\"name\": \"$NAME\"" "$SOURCE/package.json" || die "keep install.sh in the folder with the rest of the code"
[ -d /run/systemd/system ] || die "this machine does not run systemd, which the installer needs to keep the site running"
case $(uname -m) in
	x86_64) arch=x64 node_sha=$NODE_SHA256_x64 ;;
	aarch64) arch=arm64 node_sha=$NODE_SHA256_arm64 ;;
	*) die "unsupported processor: $(uname -m)" ;;
esac
glibc=$(getconf GNU_LIBC_VERSION 2>/dev/null | awk '{print $2}') || true
[ -n "$glibc" ] && [ "$(printf '2.28\n%s\n' "$glibc" | sort -V | head -n 1)" = 2.28 ] || die "glibc 2.28 or newer is needed (found: ${glibc:-none})"

blender=${blender:-$(setting BLENDER)}
blender=${blender:-$PREFIX/blender/blender}
own_blender=false
if [ "$blender" = "$PREFIX/blender/blender" ]; then
	own_blender=true
	[ $arch = x64 ] || die "blender.org has no Linux build for ARM. Install Blender 4.5 yourself and pass it with --blender"
fi

old_port=$(setting PORT)
port=${port:-${old_port:-3000}}
port=$((10#$port))
if ! { [ "$port" = "$old_port" ] && systemctl is-active --quiet $NAME; }; then
	if have ss; then busy=$(ss -Hltn "sport = :$port"); else busy=$( (: <"/dev/tcp/127.0.0.1/$port") 2>/dev/null && echo yes) || true; fi
	[ -z "$busy" ] || die "port $port is already in use. Choose another one, for example: ./install.sh --port 8080"
fi

need=900
if $own_blender && [ "$(cat "$PREFIX/blender/.version" 2>/dev/null)" != $BLENDER_VERSION ]; then need=2600; fi
free=$(df -Pm /opt | awk 'NR == 2 {print $4}')
[ "$free" -ge $need ] || die "not enough disk space in /opt: $need MB needed, $free MB free"

memory=$(awk '/^(MemTotal|SwapTotal):/ {sum += $2} END {print int(sum / 1024)}' /proc/meminfo)
[ "$memory" -ge 2800 ] || die "not enough memory: Blender alone needs about 2.2 GB to take the photos, and this machine has $memory MB including swap. Adding a swap file is enough"

# Ask first, so that the rest can run on its own
[ -f "$DATA/blog.db" ] || ask_password

# ---------------------------------------------------------------- what the system provides
blender_runs() { [ -x "$blender" ] && [[ $(ldd "$blender" 2>/dev/null) != *'not found'* && $(ldconfig -p 2>/dev/null) == *libEGL.so.1* ]]; }
if ! { have curl && have tar && have xz && have runuser && have useradd && blender_runs; }; then
	step 'Installing system libraries'
	if have apt-get; then
		apt-get update -q
		DEBIAN_FRONTEND=noninteractive apt-get install -qy --no-install-recommends curl ca-certificates tar xz-utils \
			libx11-6 libxext6 libxrender1 libxfixes3 libxi6 libxkbcommon0 libsm6 libice6 libgl1 libegl1 libgl1-mesa-dri
	elif have dnf; then
		dnf install -y tar xz util-linux shadow-utils libX11 libXext libXrender libXfixes libXi libxkbcommon libSM libICE libglvnd-glx libglvnd-egl mesa-libEGL mesa-dri-drivers
		have curl || dnf install -y curl
	elif have pacman; then
		pacman -S --needed --noconfirm curl tar xz libx11 libxext libxrender libxfixes libxi libxkbcommon libsm libice libglvnd mesa ||
			die "pacman could not install the libraries. Update the system first (pacman -Syu), then run this again"
	elif have zypper; then
		zypper --non-interactive install --no-recommends curl tar xz util-linux shadow \
			libX11-6 libXext6 libXrender1 libXfixes3 libXi6 libxkbcommon0 libSM6 libICE6 libglvnd Mesa-libEGL1 Mesa-dri
	else
		echo 'No known package manager found; going on with what is there.'
	fi
fi
for tool in curl tar xz runuser useradd; do have $tool || die "$tool is missing. Install it, then run this again"; done

if ! id $NAME >/dev/null 2>&1; then
	useradd --system --user-group --no-create-home --home-dir "$DATA" --shell "$(command -v nologin || echo /bin/false)" $NAME
fi
for group in video render; do # these may use the graphics card
	if getent group $group >/dev/null; then usermod -aG $group $NAME; fi
done

mkdir -p "$PREFIX" "$DATA"
cleanup() { rm -rf "$PREFIX/app.new" "$PREFIX"/*.download "$PREFIX"/*.unpacked; }
trap cleanup EXIT
cleanup

# ---------------------------------------------------------------- Node.js and Blender
fetch() { # folder version address sha256
	[ "$(cat "$PREFIX/$1/.version" 2>/dev/null)" != "$2" ] || return 0
	step "Downloading $1 $2"
	local file=$PREFIX/$1.download new=$PREFIX/$1.unpacked
	curl -fL --retry 3 --progress-bar -o "$file" "$3" || die "download failed: $3"
	echo "$4  $file" | sha256sum -c --quiet || die "the downloaded file is damaged: $3"
	mkdir "$new"
	tar -xJf "$file" -C "$new" --strip-components=1 --no-same-owner
	rm "$file"
	echo "$2" >"$new/.version"
	rm -rf "${PREFIX:?}/$1"
	mv "$new" "$PREFIX/$1"
}
fetch node $NODE_VERSION "https://nodejs.org/dist/v$NODE_VERSION/node-v$NODE_VERSION-linux-$arch.tar.xz" $node_sha
if $own_blender; then
	fetch blender $BLENDER_VERSION "https://download.blender.org/release/Blender${BLENDER_VERSION%.*}/blender-$BLENDER_VERSION-linux-x64.tar.xz" $BLENDER_SHA256
else
	rm -rf "$PREFIX/blender" # downloaded by an earlier run
fi

# ---------------------------------------------------------------- the site, built next to the running one
step 'Building the site'
new=$PREFIX/app.new
mkdir "$new"
tar -C "$SOURCE" --exclude=./node_modules --exclude=./data --exclude=./build --exclude=./.git --exclude=./.svelte-kit --exclude='./.env*' -cf - . |
	tar -C "$new" --no-same-owner -xf -
mkdir "$new/.home"
chown -R $NAME: "$new"
cd "$new"
# The build opens the database; DATA_DIR keeps it away from the real one
npm_as_site() { as_site env HOME="$new/.home" DATA_DIR="$new/.home" npm --no-audit --no-fund --no-update-notifier --no-progress --loglevel=error "$@"; }
# Every package brings its compiled parts along. Without --ignore-scripts, npm would try to compile better-sqlite3 again, which needs a compiler
npm_as_site ci --ignore-scripts && npm_as_site run build && npm_as_site prune --omit=dev --ignore-scripts ||
	die "building the site failed; the messages above say why"
rm -rf "$new/.home" "$new/.svelte-kit"
cp "$SOURCE/package-lock.json" "$new/" # npm prune rewrites it, and update.sh compares the files with the newest ones
chown -R root: "$new"
if have restorecon; then restorecon -R "$PREFIX" || true; fi

step 'Checking Blender'
chown -R $NAME: "$DATA"
chmod 750 "$DATA"
check=$(as_site env RENDER_DEVICE="$(setting RENDER_DEVICE)" "$blender" -b --factory-startup -P "$new/render/device.py" 2>&1) || true
if ! grep -q '^DEVICE ready' <<<"$check"; then
	printf '%s\n' "$check" | tail -n 15 >&2
	ldd "$blender" 2>/dev/null | grep 'not found' >&2 || true
	die "Blender cannot take photos here; the messages above say why. It needs the X11 libraries and OpenGL (Mesa)"
fi
grep '^DEVICE using' <<<"$check"


# ---------------------------------------------------------------- switch over
step 'Starting the site'
systemctl stop $NAME-photo $NAME 2>/dev/null || true
first=false
[ -f "$DATA/blog.db" ] || first=true
if ! as_site node scripts/migrate.mjs; then
	systemctl start $NAME 2>/dev/null || true
	die "the database could not be updated; the version from before is still in place"
fi
cd /
rm -rf "$PREFIX/app"
mv "$new" "$PREFIX/app"
cd "$PREFIX/app"
# The desk starts out with this example content on it, marked as such; the owner can tear it up
if $first; then as_site node scripts/seed-demo.mjs; fi
if ! has_owner; then
	[ -n "$password" ] || ask_password
	if [ -n "$password" ]; then save_password; fi
fi

if [ ! -f "$SETTINGS" ]; then
	cat >"$SETTINGS" <<TEXT
# Settings of $NAME. After a change: systemctl restart $NAME
PORT=$port
HOST=0.0.0.0
DATA_DIR=$DATA
BLENDER=$blender

# Behind a reverse proxy, tell visitors apart by the address it passes on. Leave it off without one: anybody could fake it.
#ADDRESS_HEADER=x-forwarded-for

# auto, cpu, cuda, optix, hip or oneapi
#RENDER_DEVICE=auto
TEXT
else
	for pair in "PORT=$port" "BLENDER=$blender"; do
		if grep -q "^${pair%%=*}=" "$SETTINGS"; then sed -i "s|^${pair%%=*}=.*|$pair|" "$SETTINGS"; else echo "$pair" >>"$SETTINGS"; fi
	done
fi

# The site gets nothing of the machine but its own folder and the network, in case somebody ever finds a way in.
# Left out on purpose: PrivateDevices (hides the graphics card) and MemoryDenyWriteExecute (Node.js compiles while running).
# Older versions of systemd skip what they do not know
common="User=$NAME
WorkingDirectory=$PREFIX/app
EnvironmentFile=$SETTINGS
Environment=HOME=$DATA
UMask=0027
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=read-only
ReadWritePaths=$DATA
ProtectProc=invisible
ProtectHostname=true
ProtectControlGroups=true
ProtectKernelLogs=true
ProtectKernelModules=true
ProtectKernelTunables=true
RestrictAddressFamilies=AF_UNIX AF_INET AF_INET6 AF_NETLINK
RestrictNamespaces=true
RestrictRealtime=true
RestrictSUIDSGID=true
LockPersonality=true
SystemCallArchitectures=native"
if [ "$port" -lt 1024 ]; then low_port=$'AmbientCapabilities=CAP_NET_BIND_SERVICE\nCapabilityBoundingSet=CAP_NET_BIND_SERVICE'; else low_port='CapabilityBoundingSet='; fi
cat >"$UNITS/$NAME.service" <<TEXT
[Unit]
Description=left, a blog on a desk
Wants=network-online.target
After=network-online.target

[Service]
$common
$low_port
ExecStart=$PREFIX/node/bin/node server.mjs
Restart=on-failure
RestartSec=3

[Install]
WantedBy=multi-user.target
TEXT
cat >"$UNITS/$NAME-photo.service" <<TEXT
[Unit]
Description=left: take the photos of the desk

[Service]
Type=oneshot
$common
CapabilityBoundingSet=
# If the machine runs out of memory, give up the photo rather than something else
OOMScoreAdjust=500
ExecStart=$PREFIX/node/bin/node scripts/render.mjs
TEXT
systemctl daemon-reload
systemctl enable --quiet $NAME
systemctl restart $NAME

host=$(setting HOST)
case $host in '' | 0.0.0.0 | ::) host=127.0.0.1 ;; esac
for ((i = 0; ; i++)); do
	if curl -fs --noproxy '*' -o /dev/null "http://$host:$port/"; then break; fi
	if [ $i -ge 30 ]; then
		journalctl -u $NAME -n 20 --no-pager >&2 || true
		die "the site does not answer on port $port"
	fi
	sleep 1
done
# In the background: it takes a while, and must not stop when this terminal is closed. Photos that are still right are reused.
systemctl start --no-block $NAME-photo

# ---------------------------------------------------------------- done
if [ "$host" = 127.0.0.1 ]; then
	host=$(ip -4 route get 1.1.1.1 2>/dev/null | sed -n 's/.* src \([0-9.]*\).*/\1/p') || true
	host=${host:-$(uname -n)}
fi
cat <<TEXT

Done. The desk is at  http://$host:$port

The photos of the desk are being taken now: about 20 minutes with 4 processor cores, less with a graphics card.
Until the first ones are ready, the page says so, and then shows the desk by itself.

  progress of the photos   journalctl -fu $NAME-photo
  take them again          systemctl start $NAME-photo
  messages of the site     journalctl -u $NAME
  update                   $PREFIX/app/update.sh
  new password             $PREFIX/app/install.sh --password
  settings                 $SETTINGS
  back up this folder      $DATA
TEXT
if ! has_owner; then printf '\nNo password is set yet, so the drawer cannot be opened. Set one: %s\n' "$PREFIX/app/install.sh --password"; fi
if have firewall-cmd && firewall-cmd --state >/dev/null 2>&1 && ! firewall-cmd -q --query-port="$port/tcp"; then
	printf '\nThe firewall blocks other machines. To let them in:\n  firewall-cmd --permanent --add-port=%s/tcp && firewall-cmd --reload\n' "$port"
elif have ufw && ufw status 2>/dev/null | grep -q '^Status: active' && ! ufw status | grep -qE "^$port(/tcp)? +ALLOW"; then
	printf '\nThe firewall blocks other machines. To let them in:\n  ufw allow %s/tcp\n' "$port"
fi
