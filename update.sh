#!/usr/bin/env bash
# Updates an installed left to the newest version on GitHub, from any version. Run with --help for more.
set -euo pipefail

NAME=left
APP=/opt/$NAME/app
DATA=/var/lib/$NAME
SETTINGS=/etc/$NAME.env
REPO=gallen881/left

usage() {
	cat <<TEXT
Updates left to the newest version, whichever version is installed now.
Posts, photos, notes, the password and the settings are kept.

  curl -fsSL https://raw.githubusercontent.com/$REPO/main/update.sh | sudo bash

or, once installed:

  sudo $APP/update.sh

It makes no backup, but reminds you to and waits for Enter. Without a terminal it does not wait.
TEXT
}

die() { printf '\nError: %s\n' "$*" >&2; exit 1; }

# Everything is in a function that is called on the last line, so a download of this script that was cut short does nothing
main() {
	case ${1:-} in
		'') ;;
		-h | --help) usage; exit ;;
		*) usage >&2; die "unknown option: $1" ;;
	esac
	[ "$(id -u)" = 0 ] || die "run this as root, with sudo"
	[ -d "$APP/drizzle" ] && [ -f "$DATA/blog.db" ] && [ -f "$SETTINGS" ] ||
		die "found no $NAME that was installed with install.sh on this machine"
	# install.sh brings the database in $DATA up to date, and no other
	local used
	used=$(sed -n 's/^DATA_DIR=//p' "$SETTINGS" | tail -n 1)
	[ "${used:-$DATA}" = "$DATA" ] || die "DATA_DIR in $SETTINGS is $used, but updating only works with $DATA. Move the data there, or make $DATA a link to it"

	cd / # this script may be in the folder that gets replaced
	new=$(mktemp -d)
	trap 'rm -rf "$new"' EXIT
	echo "Downloading the newest version of $NAME ..."
	curl -fsSL --retry 3 -o "$new/code.tar.gz" "https://github.com/$REPO/archive/refs/heads/main.tar.gz" || die "download failed; nothing was changed"
	mkdir "$new/code"
	tar -xzf "$new/code.tar.gz" -C "$new/code" --strip-components=1 --no-same-owner || die "the download is damaged; nothing was changed"
	[ -f "$new/code/install.sh" ] || die "the download has no install.sh in it; nothing was changed"

	# A database cannot go back to an older version
	local file
	for file in "$APP"/drizzle/*.sql; do
		[ -f "$new/code/drizzle/${file##*/}" ] || die "the installed version is newer than the one on GitHub; nothing was changed"
	done
	if diff -rq -x node_modules -x build "$new/code" "$APP" >/dev/null 2>&1 && systemctl is-active --quiet $NAME; then
		echo "This is the newest version already."
		exit
	fi

	cat <<TEXT

A newer version is ready. Posts, photos, notes, the password and the settings are kept.

No backup is made, and the old version may not be able to read the data after the update.
If you have no recent backup, press Ctrl+C and make one first:

  sudo systemctl stop $NAME-photo $NAME
  sudo tar -czf /root/$NAME-backup.tar.gz $DATA $SETTINGS
  sudo systemctl start $NAME

TEXT
	if { : </dev/tty; } 2>/dev/null; then
		read -rsp 'Press Enter to update now, or Ctrl+C to stop. ' </dev/tty
		echo
	fi
	bash "$new/code/install.sh" </dev/null
}

main "$@"; exit
