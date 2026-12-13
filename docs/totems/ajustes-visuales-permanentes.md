# NextWork — Ajustes visuales permanentes del Tótem 02
Fecha: 12/12/2026. Raspberry Pi 3 B+, Bariloche. El usuario confirmó la eliminación de la marca de agua tras reiniciar Chromium y respondió «perfecto» después de las instrucciones de automatización del encabezado. No se dispone de un log posterior que confirme dimensiones, posición o arranque completo de Linux.

## 1. Marca de agua ONLINE/OFFLINE y campaña
Archivo confirmado: /home/pi/NextWorkPlayer/repositorio/player-offline/player.html.
Ocultar únicamente el elemento visual #status, sin eliminar el nodo ni modificar la lógica JavaScript.
Conectar por SSH al tótem correcto y verificar previamente la ruta en cada equipo.

```bash
python3 - <<'PY'
from pathlib import Path
import shutil
import time
p = Path("/home/pi/NextWorkPlayer/repositorio/player-offline/player.html")
s = p.read_text(encoding="utf-8")
css = "#status { display: none !important; }"
if css in s:
    print("La marca de agua ya esta deshabilitada.")
else:
    if 'id="status"' not in s or "</style>" not in s:
        raise SystemExit("No se encontro el elemento esperado.")
    backup = str(p) + ".bak-" + str(int(time.time()))
    shutil.copy2(p, backup)
    p.write_text(s.replace("</style>", css + "\n</style>", 1), encoding="utf-8")
    print("Respaldo:", backup)
PY
curl -s --max-time 5 http://127.0.0.1:8787/ | grep -F 'display: none !important'
```

La regla CSS persiste en el archivo local salvo que una futura actualización lo reemplace.

## 2. Encabezado Openbox automático
Método validado manualmente: _OB_WM_STATE_UNDECORATED. No requiere wmctrl, xdotool ni reinicio de Linux.
Instalar el siguiente script y un complemento systemd para el servicio visual. Adaptar usuario gráfico y DISPLAY si cambian. No habilita el arranque automático del servicio.

```bash
sudo tee /usr/local/bin/nextwork-sin-encabezado.py >/dev/null <<'PY'
import ctypes as c
import subprocess
import re
import time

import os
os.environ["DISPLAY"] = ":0"
os.environ["XAUTHORITY"] = "/home/pi/.Xauthority"

win = None
for intento in range(30):
    windows = subprocess.check_output(
        ["xprop", "-root", "_NET_CLIENT_LIST"]
    ).decode()
    for wid in re.findall(r"0x[0-9a-fA-F]+", windows):
        info = subprocess.check_output(
            ["xprop", "-id", wid, "WM_CLASS", "WM_NAME"]
        ).decode()
        if "127.0.0.1" in info and "NextWork" in info:
            win = int(wid, 16)
            break
    if win is not None:
        break
    time.sleep(1)

if win is None:
    raise SystemExit("No se encontro NextWork")

x = c.CDLL("libX11.so.6")
x.XOpenDisplay.restype = c.c_void_p
x.XDefaultRootWindow.argtypes = [c.c_void_p]
x.XDefaultRootWindow.restype = c.c_ulong
x.XInternAtom.argtypes = [c.c_void_p, c.c_char_p, c.c_int]
x.XInternAtom.restype = c.c_ulong
x.XFlush.argtypes = [c.c_void_p]

class Message(c.Structure):
    _fields_ = [
        ("type", c.c_int),
        ("serial", c.c_ulong),
        ("send_event", c.c_int),
        ("display", c.c_void_p),
        ("window", c.c_ulong),
        ("message_type", c.c_ulong),
        ("format", c.c_int),
        ("data", c.c_long * 5)
    ]

class Event(c.Union):
    _fields_ = [
        ("message", Message),
        ("padding", c.c_long * 24)
    ]

d = x.XOpenDisplay(None)
if not d:
    raise SystemExit("No se pudo abrir DISPLAY")

e = Event()
e.message.type = 33
e.message.display = d
e.message.window = win
e.message.message_type = x.XInternAtom(
    d, b"_NET_WM_STATE", 0)
e.message.format = 32
e.message.data[0] = 1
e.message.data[1] = x.XInternAtom(
    d, b"_OB_WM_STATE_UNDECORATED", 0)
e.message.data[3] = 1

x.XSendEvent.argtypes = [
    c.c_void_p, c.c_ulong, c.c_int,
    c.c_long, c.POINTER(Event)
]
x.XSendEvent(d, x.XDefaultRootWindow(d),
             0, (1 << 19) | (1 << 20), c.byref(e))
x.XFlush(d)
time.sleep(2)

print("===== RESULTADO =====")
subprocess.run([
    "xprop", "-id", hex(win),
    "_NET_FRAME_EXTENTS", "_NET_WM_STATE"
])
PY
python3 /usr/local/bin/nextwork-sin-encabezado.py
sudo mkdir -p /etc/systemd/system/nextwork-visual.service.d
sudo tee /etc/systemd/system/nextwork-visual.service.d/90-sin-encabezado.conf >/dev/null <<'EOF'
[Service]
ExecStartPost=-/usr/bin/python3 /usr/local/bin/nextwork-sin-encabezado.py
EOF
sudo systemctl daemon-reload
sudo systemctl restart nextwork-visual.service
```

## 3. Control
```bash
systemctl is-active nextwork-player.service nextwork-visual.service
sudo journalctl -u nextwork-visual.service -n 15 --no-pager
vcgencmd get_throttled
free -h
```
Esperar _NET_FRAME_EXTENTS = 0, 0, 0, 0 en el log del ajuste. Comprobar visualmente reproducción limpia, 256 × 512 px y posición 0,0. Este procedimiento no cambia explícitamente geometría. El prefijo '-' en ExecStartPost permite que el servicio visual arranque aun si falla el ajuste; revisar log.

## 4. Reversión
Eliminar exclusivamente 90-sin-encabezado.conf, ejecutar daemon-reload y reiniciar el servicio visual para recuperar el encabezado. Para restaurar el estado visual anterior, recuperar la copia del HTML identificada por el procedimiento y recargar la ventana. No reiniciar Linux ni alterar AnyDesk/Tailscale.
