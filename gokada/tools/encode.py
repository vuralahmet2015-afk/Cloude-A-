# height.f32 + aux.u8 -> data/dunya.js  (ortanca öngörücü + zigzag + bayt düzlemleri + deflate + base64)
import numpy as np, zlib, base64, sys, os
src, out = sys.argv[1], sys.argv[2]; N = 4096; STEP = .05; LO = -45.
h = np.fromfile(src + '/height.f32', np.float32).reshape(N, N); aux = np.fromfile(src + '/aux.u8', np.uint8).reshape(N, N, 4)
q = np.round((np.clip(h, LO, 1000) - LO) / STEP).astype(np.int32)
deep = h < -10; q[deep] = (np.round(q[deep] / 8) * 8).astype(np.int32)
sl = np.hypot(*np.gradient(h, 3.)); steep = (h > 8) & (sl > .35); q[steep] = (np.round(q[steep] / 2) * 2).astype(np.int32); q[(h > 0) & (q <= -LO / STEP)] = int(-LO / STEP) + 1
q[(h <= 0) & (q >= -LO / STEP)] = int(-LO / STEP)
p = np.zeros_like(q); a = q[1:, :-1]; b = q[:-1, 1:]; c = q[:-1, :-1]
g = a + b - c; mx = np.maximum(a, b); mn = np.minimum(a, b); p[1:, 1:] = np.where(c >= mx, mn, np.where(c <= mn, mx, g)); p[0, 1:] = q[0, :-1]; p[1:, 0] = q[:-1, 0]
r = q - p; z = np.where(r >= 0, 2 * r, -2 * r - 1).astype(np.uint32); assert z.max() < 65536
lo = np.minimum(z, 255).astype(np.uint8); esc = z[z >= 255].astype(np.uint16)
def pack(b): 
    c = zlib.compressobj(9, zlib.DEFLATED, 15, 9); return c.compress(b) + c.flush()
H = pack(lo.tobytes()); E = pack(esc.tobytes())
# yardımcı harita 1024²: akış, tortu, falez, ada kimliği
s = 4; A = np.zeros((N // s, N // s, 4), np.uint8)
for k in range(3): A[..., k] = aux[..., k].reshape(N // s, s, N // s, s).astype(np.float32).mean((1, 3)).round()
A[..., 0] = aux[..., 0].reshape(N // s, s, N // s, s).max((1, 3)); A[..., 3] = aux[::s, ::s, 3]
land = (h.reshape(N // s, s, N // s, s).max((1, 3)) > -6); A[..., :3][~land] = 0; A[..., :3] = (A[..., :3] // 8) * 8
B = pack(np.moveaxis(A, 2, 0).tobytes())
print('yukseklik %.2f MB  kacis %.2f MB  yardimci %.2f MB  kacis adedi %d' % (len(H) / 1e6, len(E) / 1e6, len(B) / 1e6, len(esc)))
b = lambda x: base64.b64encode(x).decode()
os.makedirs(os.path.dirname(out), exist_ok=True)
open(out, 'w').write("/* tools/terrain.cpp ve tools/encode.py ile uretildi: 4096x4096 yukseklik haritasi */\nwindow.G=window.G||{};G.data={n:%d,step:%g,lo:%g,h:'%s',e:'%s',m:%d,a:'%s'};\n" % (N, STEP, LO, b(H), b(E), N // s, b(B)))
print('dosya %.2f MB' % (os.path.getsize(out) / 1e6))
