#!/usr/bin/env bash
# يرجّع تاريخ الأسعار من نسخة احتياطية على الكمبيوتر (لو حاجة باظت في الأداة). من غير ملف = آخر نسخة.
# bash ~/price-radar/app/home/restore.sh [~/price-radar/backup/radar-YYYY-MM-DD.json.gz]
DIR="$HOME/price-radar"
set -a; . "$DIR/env"; set +a
F="${1:-$(ls -1t "$DIR"/backup/radar-*.json.gz 2>/dev/null | head -n 1)}"
[ -f "$F" ] || { echo "مفيش نسخة احتياطية"; exit 1; }
read -r -p "هنرجّع الأداة لـ $(basename "$F"). أي حاجة بعدها هتضيع. اكتب نعم علشان نكمّل: " OK
[ "$OK" = "نعم" ] || { echo "اتلغى"; exit 0; }
gzip -dc "$F" | curl -fsS -m 120 -X POST -H "Authorization: Secret $RUN_SECRET" -H 'content-type: application/json' --data-binary @- "$WORKER/api/run/restore?confirm=1"; echo
