#!/usr/bin/env bash
# رادار العروض — تجهيز كمبيوتر البيت (لينكس) علشان يلف على أمازون ونون وجوميا كل نص ساعة ويبعت للأداة.
# التشغيل (مرة واحدة): curl -fsSL https://raw.githubusercontent.com/mostafasukar33/-price-radar/main/home/setup.sh | bash -s -- المفتاح
# مبيحتاجش صلاحيات أدمن غير لو الكمبيوتر ناقصه حاجات Chromium (ساعتها هيطلب الباسورد مرة واحدة).
set -euo pipefail
SECRET="${1:-}"
DIR="$HOME/price-radar"
NODE_VER="v22.12.0"
REPO_TGZ="https://codeload.github.com/mostafasukar33/-price-radar/tar.gz/refs/heads/main"
say() { printf '\n\033[1;36m📡 %s\033[0m\n' "$*"; }
die() { printf '\n\033[1;31m✘ %s\033[0m\n' "$*"; exit 1; }

[ -n "$SECRET" ] || die "ناقص المفتاح. انسخ الأمر كامل زي ما اتبعتلك."
[ "$(uname -s)" = "Linux" ] || die "الأمر ده للينكس بس."
case "$(uname -m)" in x86_64) ARCH=x64 ;; aarch64|arm64) ARCH=arm64 ;; *) die "نوع الكمبيوتر ده مش مدعوم ($(uname -m))." ;; esac
command -v curl >/dev/null || die "محتاج curl. اكتب: sudo apt install curl  وبعدين جرّب تاني."
command -v tar >/dev/null || die "محتاج tar."

say "1/5 بجهّز الفولدر $DIR"
mkdir -p "$DIR"
umask 077
printf 'RUN_SECRET=%s\nWORKER=https://price-radar.mostafasukar33.workers.dev\n' "$SECRET" > "$DIR/env"
umask 022

say "2/5 بنزّل Node (نسخة خاصة بالأداة، مش بتغيّر حاجة في الكمبيوتر)"
if [ ! -x "$DIR/node/bin/node" ]; then
  curl -fsSL "https://nodejs.org/dist/$NODE_VER/node-$NODE_VER-linux-$ARCH.tar.gz" | tar -xz -C "$DIR"
  rm -rf "$DIR/node"; mv "$DIR/node-$NODE_VER-linux-$ARCH" "$DIR/node"
fi
export PATH="$DIR/node/bin:$PATH"

say "3/5 بنزّل كود اللفّة"
curl -fsSL "$REPO_TGZ" -o "$DIR/app.tgz"
rm -rf "$DIR/app"; mkdir -p "$DIR/app"; tar -xzf "$DIR/app.tgz" -C "$DIR/app" --strip-components=1; rm -f "$DIR/app.tgz"
cp "$DIR/app/home/run.sh" "$DIR/run.sh"; chmod +x "$DIR/run.sh"
(cd "$DIR/app/scraper" && npm ci --no-audit --no-fund --loglevel=error)
sha256sum "$DIR/app/scraper/package-lock.json" | cut -d' ' -f1 > "$DIR/.lock"

say "4/5 بنزّل Chromium (اللي بيقرا الصفحات)"
(cd "$DIR/app/scraper" && npx playwright install chromium)
if ! (cd "$DIR/app/scraper" && node -e "require('playwright').chromium.launch().then(b=>b.close())" 2>/dev/null) && \
   ! (cd "$DIR/app/scraper" && node --input-type=module -e "import {chromium} from 'playwright'; const b = await chromium.launch(); await b.close();" 2>/dev/null); then
  say "الكمبيوتر ناقصه حاجات صغيرة لـ Chromium — هيطلب منك الباسورد بتاعك مرة واحدة"
  (cd "$DIR/app/scraper" && sudo env PATH="$PATH" npx playwright install-deps chromium) || die "مقدرتش أكمّل حاجات Chromium. ابعتلي صورة من الشاشة."
fi

say "5/5 بظبط إنها تلف لوحدها كل نص ساعة"
if systemctl --user show-environment >/dev/null 2>&1; then
  mkdir -p "$HOME/.config/systemd/user"
  cat > "$HOME/.config/systemd/user/price-radar.service" <<UNIT
[Unit]
Description=Price Radar scan
After=network-online.target
[Service]
Type=oneshot
ExecStart=$DIR/run.sh
TimeoutStartSec=25min
Nice=10
UNIT
  cat > "$HOME/.config/systemd/user/price-radar.timer" <<UNIT
[Unit]
Description=Price Radar every 30 minutes
[Timer]
OnCalendar=*-*-* *:07,37:00
RandomizedDelaySec=60
Persistent=false
[Install]
WantedBy=timers.target
UNIT
  systemctl --user daemon-reload
  systemctl --user enable --now price-radar.timer >/dev/null
  # علشان تلف حتى لو محدش عامل تسجيل دخول على الكمبيوتر
  loginctl enable-linger "$USER" 2>/dev/null || sudo loginctl enable-linger "$USER" 2>/dev/null || true
  MODE=systemd
elif command -v crontab >/dev/null; then
  ( crontab -l 2>/dev/null | grep -v 'price-radar/run.sh' || true; echo "7,37 * * * * $DIR/run.sh >/dev/null 2>&1" ) | crontab -
  MODE=cron
else
  die "الكمبيوتر ده مفيهوش systemd ولا cron علشان اللفّة تشتغل لوحدها. ابعتلي صورة من الشاشة دي."
fi

say "بعمل أول لفّة دلوقتي (بتاخد دقيقة أو اتنين)…"
"$DIR/run.sh" || true
echo
tail -n 8 "$DIR/log.txt" 2>/dev/null || true
printf '\n\033[1;32m✔ خلاص! الكمبيوتر هيلف لوحده كل نص ساعة (%s). سيب الكمبيوتر شغال ومتصل بالنت.\033[0m\n' "$MODE"
printf 'لو حبيت تشوف آخر حاجة حصلت:  tail -n 20 ~/price-radar/log.txt\n'
