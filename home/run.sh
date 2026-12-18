#!/usr/bin/env bash
# لفّة واحدة من كمبيوتر البيت (بيشغّلها الجدول كل نص ساعة). بيحدّث الكود من الريبو أول ما يتغيّر (بيسأل GitHub كل لفّة).
DIR="$HOME/price-radar"
exec 9>"$DIR/.run.lock"; flock -n 9 || exit 0          # لو لفّة لسه شغالة منبدأش واحدة تانية
export PATH="$DIR/node/bin:$PATH"
set -a; . "$DIR/env"; set +a
LOG="$DIR/log.txt"
# الأداة متوقفة بطلب صاحبها: نوقّف الجدول بتاع الكمبيوتر ونخرج
if [ -f "$DIR/app/STOPPED" ]; then
  systemctl --user disable --now price-radar.timer >/dev/null 2>&1
  ( crontab -l 2>/dev/null | grep -v 'price-radar/run.sh' ) | crontab - 2>/dev/null
  echo "$(date '+%F %H:%M') الأداة متوقفة" >> "$LOG"; exit 0
fi
{
  echo "===== $(date '+%F %H:%M')"
  # كل لفّة: سؤال صغير لـ GitHub «آخر نسخة من الكود رقمها إيه؟». لو اتغيّرت (أو السؤال فشل ومتحدّثناش النهارده) بننزّل الجديد
  SHA=$(curl -fsS -m 15 -H 'Accept: application/vnd.github.sha' "https://api.github.com/repos/mostafasukar33/-price-radar/commits/main" 2>/dev/null | head -c 40)
  case "$SHA" in *[!0-9a-f]*|"") SHA="" ;; esac
  if { [ -n "$SHA" ] && [ "$SHA" != "$(cat "$DIR/.sha" 2>/dev/null)" ]; } || { [ -z "$SHA" ] && [ "$(cat "$DIR/.updated" 2>/dev/null)" != "$(date +%F)" ]; }; then
    T=$(mktemp -d)
    if curl -fsSL "https://codeload.github.com/mostafasukar33/-price-radar/tar.gz/refs/heads/main" | tar -xz -C "$T" --strip-components=1 2>/dev/null && [ -f "$T/scraper/scan.js" ]; then
      rm -rf "$DIR/app.old"; mv "$DIR/app" "$DIR/app.old"; mv "$T" "$DIR/app"
      cp "$DIR/app/home/run.sh" "$DIR/run.sh.new" && chmod +x "$DIR/run.sh.new" && mv "$DIR/run.sh.new" "$DIR/run.sh"
      NEW=$(sha256sum "$DIR/app/scraper/package-lock.json" | cut -d' ' -f1)
      if [ "$NEW" != "$(cat "$DIR/.lock" 2>/dev/null)" ] || [ ! -d "$DIR/app.old/scraper/node_modules" ]; then
        (cd "$DIR/app/scraper" && npm ci --no-audit --no-fund --loglevel=error && npx playwright install chromium) && echo "$NEW" > "$DIR/.lock"
      else
        mv "$DIR/app.old/scraper/node_modules" "$DIR/app/scraper/node_modules"
      fi
      rm -rf "$DIR/app.old"
      date +%F > "$DIR/.updated"
      [ -n "$SHA" ] && echo "$SHA" > "$DIR/.sha"
      echo "اتحدّث الكود ${SHA:0:7}"
    else
      rm -rf "$T"
    fi
  fi
  cd "$DIR/app/scraper" && timeout 20m node scan.js
  # نسخة احتياطية من تاريخ الأسعار مرة في اليوم على الكمبيوتر (آخر 14 يوم). الرجوع: bash ~/price-radar/app/home/restore.sh <الملف>
  if [ "$(cat "$DIR/.backup" 2>/dev/null)" != "$(date +%F)" ]; then
    mkdir -p "$DIR/backup"; B="$DIR/backup/radar-$(date +%F).json"
    if curl -fsS -m 60 -H "Authorization: Secret $RUN_SECRET" "$WORKER/api/run/backup" -o "$B.tmp" && head -c 20 "$B.tmp" | grep -q '"v":1'; then
      mv "$B.tmp" "$B" && gzip -f "$B" && date +%F > "$DIR/.backup" && echo "نسخة احتياطية: $(du -h "$B.gz" | cut -f1)"
      ls -1t "$DIR"/backup/radar-*.json.gz | tail -n +15 | xargs -r rm -f
    else
      rm -f "$B.tmp"; echo "النسخة الاحتياطية فشلت (هنحاول اللفّة الجاية)"
    fi
  fi
} >> "$LOG" 2>&1
tail -n 2000 "$LOG" > "$LOG.tmp" && mv "$LOG.tmp" "$LOG"
