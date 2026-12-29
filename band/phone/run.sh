#!/system/bin/sh
# «P2P» на браслет Xiaomi прямо с телефона (Shizuku / aShell). Ниже в файле вшиты launch.dex и p2p-band.rpk.
F="$0"; T=/data/local/tmp; D=/sdcard/Download
part() { sed -n "/^#$1#\$/,/^#end#\$/p" "$F" | grep -v '^#' | base64 -d; }
[ "$(id -u)" = 2000 ] || [ "$(id -u)" = 0 ] || { echo "Нет прав ADB: сначала запусти Shizuku и разреши доступ этому приложению."; exit 1; }
A=$(pm path com.xiaomi.wearable | sed 's/^package://' | grep 'base\.apk$' | head -n 1)
[ -n "$A" ] || { echo "Mi Fitness не найдена"; exit 1; }
rm -f "$T/p2pl.dex"; part DEX > "$T/p2pl.dex" && chmod 444 "$T/p2pl.dex"
part RPK > "$D/p2p-band.rpk"
[ -s "$T/p2pl.dex" ] && [ -s "$D/p2p-band.rpk" ] || { echo "Файл скачался не полностью, скачай заново"; exit 1; }
echo "Открываю меню Mi Fitness..."
monkey -p com.xiaomi.wearable -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 5
R=$(CLASSPATH="$T/p2pl.dex" app_process / LaunchFragment "$A" 2>&1); rm -f "$T/p2pl.dex"
case "$R" in *SUCCESS*) ;; *) echo "$R"; echo "Меню не открылось. Пришли Claude снимок этого экрана."; exit 1;; esac
X="$T/p2pui.xml"
at() { uiautomator dump "$X" >/dev/null 2>&1; tr '>' '\n' < "$X" 2>/dev/null | grep "$1" | head -n 1 | sed -n 's/.*bounds="\[\([0-9]*\),\([0-9]*\)\]\[\([0-9]*\),\([0-9]*\)\]".*/\1 \2 \3 \4/p'; }
tap() { set -- $(at "$1"); [ $# -eq 4 ] || return 1; input tap $((($1 + $3) / 2)) $((($2 + $4) / 2)); }
sleep 3; tap 'click to input package name'
i=0; while [ $i -lt 20 ]; do sleep 2; if tap 'android.widget.EditText'; then sleep 1; input text ua.p2p.band; echo "Имя вписано"; break; fi; i=$((i + 1)); done
rm -f "$X"
echo "Готово. В Mi Fitness: OK, потом install third app, файл p2p-band.rpk в Загрузках."
exit 0
