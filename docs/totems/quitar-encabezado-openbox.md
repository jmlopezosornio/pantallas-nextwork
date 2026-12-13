# NextWork — Quitar encabezado de Chromium en tótems Raspberry Pi

## Procedimiento validado el 12/12/2026
Equipo: Tótem 02 de Bariloche, Raspberry Pi 3 B+, usuario pi, Openbox/LXDE, Chromium en modo app, ventana 256 × 512 px.
El usuario confirmó visualmente que desapareció el encabezado.

### Diagnóstico
`_NET_FRAME_EXTENTS(CARDINAL) = 2, 0, 30, 0` indicaba un encabezado de 30 píxeles.
No funcionó cambiar directamente `_MOTIF_WM_HINTS` con xprop.
No estaban instalados wmctrl ni xdotool, y no existía /home/pi/.config/openbox/lxde-pi-rc.xml.
No repetir esos intentos en equipos con la misma configuración.

### Solución confirmada
Conectarse por SSH únicamente al tótem correspondiente y pegar el bloque completo. Si el usuario gráfico o DISPLAY son distintos, comprobarlos y adaptar las dos variables antes de ejecutar. No ejecutar como root.

```bash
export DISPLAY=:0
export XAUTHORITY=/home/pi/.Xauthority

python3 - <<'PY'
import ctypes as c
import subprocess
import re
import time

windows = subprocess.check_output(
    ["xprop", "-root", "_NET_CLIENT_LIST"]
).decode()

win = None
for wid in re.findall(r"0x[0-9a-fA-F]+", windows):
    info = subprocess.check_output(
        ["xprop", "-id", wid, "WM_CLASS", "WM_NAME"]
    ).decode()
    if "127.0.0.1" in info and "NextWork" in info:
        win = int(wid, 16)
        break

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
```

### Verificación
Resultado esperado: `_NET_FRAME_EXTENTS(CARDINAL) = 0, 0, 0, 0` y `_OB_WM_STATE_UNDECORATED`.
Verificar visualmente la reproducción y la geometría de la ventana; el procedimiento no modifica explícitamente dimensiones ni posición.
No reinicia Chromium, Raspberry Pi, backend, AnyDesk ni Tailscale; no instala paquetes.

### Pendiente
El ajuste actúa sobre la ventana actual y puede perderse al recrearla. Aún no se configuró ni probó su persistencia automática. No habilitar arranque automático ni reiniciar equipos remotos sin verificar su estabilidad y contar con un plan de recuperación.
