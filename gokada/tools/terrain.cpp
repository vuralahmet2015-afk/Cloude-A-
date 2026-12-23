// Gökada takımadası arazi üreteci.
// 1) Her ada kendi ızgarasında akarsu aşındırmasıyla (stream-power, Braun-Willett örtük çözüm) oyulur (12 m -> 6 m -> 3 m)
// 2) Deniz yükseltilerek vadiler boğulur (Ege tipi "ria" kıyıları)
// 3) Burunlara falez, koylara kumsal; deniz tabanı, lagün, kayalıklar, damlacık erozyonu, köy düzlükleri
// Derleme: g++ -O3 -march=native -fopenmp -o terrain terrain.cpp && ./terrain <çıktı klasörü>
#include <cstdio>
#include <cstdlib>
#include <cmath>
#include <cstdint>
#include <vector>
#include <algorithm>
#include <queue>
#include <string>
#include <functional>
#include <omp.h>
using namespace std;
typedef vector<float> Grid;
static const float WORLD = 12288.f, HALF = 6144.f; static const int M = 4096; static const float DX = 3.f;

static inline float clampf(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
static inline float mixf(float a, float b, float t) { return a + (b - a) * t; }
static inline float smooth(float a, float b, float x) { float t = clampf((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
static inline float smin(float a, float b, float k) { float h = clampf(.5f + .5f * (b - a) / k, 0, 1); return mixf(b, a, h) - k * h * (1 - h); }

static inline uint32_t hash2(int x, int y, uint32_t s) { uint32_t h = (uint32_t)x * 374761393u + (uint32_t)y * 668265263u + s * 2246822519u; h = (h ^ (h >> 13)) * 1274126177u; h ^= h >> 16; h *= 2654435769u; return h ^ (h >> 15); }
static inline float rnd2(int x, int y, uint32_t s) { return (hash2(x, y, s) & 0xffffff) / 16777216.f; }
static float gnoise(float x, float y, uint32_t s) {
  int xi = (int)floorf(x), yi = (int)floorf(y); float fx = x - xi, fy = y - yi;
  float u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  auto g = [&](int ix, int iy, float dx, float dy) { float a = rnd2(ix, iy, s) * 6.2831853f; return cosf(a) * dx + sinf(a) * dy; };
  return mixf(mixf(g(xi, yi, fx, fy), g(xi + 1, yi, fx - 1, fy), u), mixf(g(xi, yi + 1, fx, fy - 1), g(xi + 1, yi + 1, fx - 1, fy - 1), u), v) * 1.5f;
}
static float fbm(float x, float y, int oct, uint32_t s, float gain = .5f) {
  float a = 1, sum = 0, n = 0; for (int i = 0; i < oct; i++) { sum += a * gnoise(x, y, s + i * 17); n += a; a *= gain; float nx = x * .8f - y * .6f, ny = x * .6f + y * .8f; x = nx * 2.03f; y = ny * 2.03f; } return sum / n;
}
static float ridged(float x, float y, int oct, uint32_t s) {
  float a = 1, sum = 0, n = 0, w = 1; for (int i = 0; i < oct; i++) { float v = 1 - fabsf(gnoise(x, y, s + i * 31)); v *= v * w; w = clampf(v * 1.6f, 0, 1); sum += a * v; n += a; a *= .5f; float nx = x * .8f - y * .6f, ny = x * .6f + y * .8f; x = nx * 2.03f; y = ny * 2.03f; } return sum / n;
}

struct Blob { float x, z, r, s; };
enum { GOKCE, PERI, KOR, ZEYTIN, KALE, YARIK, LAGUN, FENER, KIZ };
struct Isl { const char* name; float cx, cz, half; vector<Blob> b; float drown; float cliff, beach; };
static vector<Isl> isl = {
  {"Gokce", -324, 156, 3720, {{-900,-550,1550,1},{600,250,1200,1},{-1950,700,1050,1},{350,-1350,880,1},{1750,-300,760,1},{1250,1450,640,1},{-2150,1750,560,1},{-480,2150,900,-1},{2500,900,420,-1},{-2900,-250,430,-1}}, 104, .42f, .75f},
  {"Peri", 3504, -2796, 2500, {{3500,-2750,1080,1},{4300,-2350,760,1},{2750,-2250,680,1},{3950,-3650,660,1},{3400,-1450,520,-1},{4900,-3150,380,-1}}, 58, .5f, .5f},
  {"Kor", -3960, -3420, 2160, {{-3960,-3450,1000,1},{-3250,-2750,520,1},{-4650,-2750,430,1},{-3300,-4400,420,1},{-5000,-3900,330,1},{-4100,-2250,460,-1}}, 66, .55f, .3f},
  {"Zeytin", 3360, 2844, 2400, {{3300,2700,960,1},{4300,2300,740,1},{2550,3450,700,1},{4100,3550,640,1},{3350,4050,560,-1},{2400,2150,520,-1},{4950,2950,380,-1}}, 44, .2f, 1.f},
  {"Kale", -3948, 3204, 1860, {{-3950,2850,740,1},{-3300,3350,520,1},{-4550,3450,450,1},{-3950,4000,560,-1}}, 62, .95f, .3f},
  {"Yarik", 636, -4260, 1880, {{100,-4350,520,1},{1200,-4150,520,1},{-420,-4650,300,1},{1720,-4400,300,1}}, 64, 1.f, .1f},
};
struct Stack { float x, z, r, h; };
static vector<Stack> stacks = {
  {-4650,2230,34,88},{-4760,2330,20,52},{-4540,2130,15,34},{-2780,2700,30,70},{-2700,2790,15,38},{2080,-3560,36,120},{2170,-3440,20,66},{-760,-4020,26,82},
  {620,-3280,22,58},{730,-3200,13,30},{4980,-3180,26,60},{5070,-3080,15,34},{-5450,-3300,28,64},{-5530,-3180,16,36},{2250,1750,18,40},{-3280,-1500,24,50},{-3200,-1410,12,24}
};
static float islandF(int k, float x, float z) {
  float A = k == GOKCE ? 420 : 300; float wx = x + A * fbm(x / 1100.f, z / 1100.f, 3, 11 + k) + 110 * fbm(x / 260.f, z / 260.f, 3, 40 + k), wz = z + A * fbm(x / 1100.f + 7.3f, z / 1100.f - 2.1f, 3, 71 + k) + 110 * fbm(x / 260.f + 3.7f, z / 260.f, 3, 90 + k);
  float acc = 0, sub = 10; for (auto& b : isl[k].b) { float d = hypotf(wx - b.x, wz - b.z); if (b.s > 0) acc += expf(clampf((b.r - d) / 700.f * 9.f, -60, 60)); else sub = min(sub, (d - b.r) / 420.f); }
  float f = logf(acc + 1e-30f) / 9.f; return smin(f, sub, .3f);
}

struct Fluvial {
  int N; float dx, x0, z0; Grid h, U, K, area; vector<uint8_t> land; vector<int> order, rcv; vector<float> rl;
  Fluvial(int n, float d, float ox, float oz) : N(n), dx(d), x0(ox), z0(oz), h(n * n, 0), U(n * n, 0), K(n * n, 1), area(n * n, 0), land(n * n, 0), rcv(n * n, 0), rl(n * n, 1) {}
  float wx(int i) const { return x0 + (i % N + .5f) * dx; } float wz(int i) const { return z0 + (i / N + .5f) * dx; }
  void fill() {   // öncelikli taşkın (Barnes): çukurlar basit kuyrukla
    typedef pair<float, int> P; priority_queue<P, vector<P>, greater<P>> q; vector<int> pit; size_t ph = 0; vector<uint8_t> done(N * N, 0); const int o8[8] = {1, -1, N, -N, N + 1, -N + 1, N - 1, -N - 1};
    for (int y = 1; y < N - 1; y++) for (int x = 1; x < N - 1; x++) { int i = y * N + x; if (land[i]) continue; for (int k = 0; k < 8; k++) if (land[i + o8[k]]) { q.push({h[i], i}); break; } }
    for (int i = 0; i < N * N; i++) if (!land[i]) done[i] = 1;
    while (ph < pit.size() || !q.empty()) { int i; float hh; if (ph < pit.size()) { i = pit[ph++]; hh = h[i]; if (ph > 4096 && ph == pit.size()) { pit.clear(); ph = 0; } } else { hh = q.top().first; i = q.top().second; q.pop(); }
      for (int k = 0; k < 8; k++) { int j = i + o8[k]; if (done[j]) continue; done[j] = 1; float e = 2e-4f * dx * (k < 4 ? 1 : 1.41f); if (h[j] <= hh + e) { h[j] = hh + e; pit.push_back(j); } else q.push({h[j], j}); } }
  }
  void step(float Kc, float m) {
    fill(); const int o8[8] = {1, -1, N, -N, N + 1, -N + 1, N - 1, -N - 1};
    if (order.empty()) for (int i = 0; i < N * N; i++) if (land[i]) order.push_back(i);
    for (int i : order) { float best = 0; int bj = i; float bl = dx; for (int k = 0; k < 8; k++) { int j = i + o8[k]; float l = dx * (k < 4 ? 1.f : 1.41421f); float s = (h[i] - h[j]) / l * (.9f + .2f * rnd2(i, k, 77)); if (s > best) { best = s; bj = j; bl = l; } } rcv[i] = bj; rl[i] = bl; }
    sort(order.begin(), order.end(), [&](int a, int b) { return h[a] > h[b]; });
    for (int i : order) area[i] = dx * dx; for (int i : order) if (rcv[i] != i && land[rcv[i]]) area[rcv[i]] += area[i];
    for (size_t t = order.size(); t-- > 0;) { int i = order[t], r = rcv[i]; float hr = r == i ? h[i] : h[r]; float F = Kc * K[i] * powf(area[i], m) / rl[i]; h[i] = (h[i] + U[i] + F * hr) / (1 + F); }
  }
  void thermal(int it, const function<float(int)>& talus, float rate = .2f) {
    const int o8[8] = {1, -1, N, -N, N + 1, -N + 1, N - 1, -N - 1}; Grid d(N * N);
    for (int n = 0; n < it; n++) { for (int i = N + 1; i < N * N - N - 1; i++) { if (!land[i]) { d[i] = 0; continue; } float T = talus(i), acc = 0; for (int k = 0; k < 8; k++) { int j = i + o8[k]; float tt = T * dx * (k < 4 ? 1.f : 1.41421f), df = h[i] - h[j]; if (df > tt) acc -= df - tt; else if (df < -tt && land[j]) acc += -df - tt; } d[i] = acc * rate * .25f; } for (int i = N + 1; i < N * N - N - 1; i++) h[i] += d[i]; }
  }
  void diffuse(int it, const function<float(int)>& k) { Grid d(N * N, 0); for (int n = 0; n < it; n++) { for (int i = N + 1; i < N * N - N - 1; i++) if (land[i]) d[i] = k(i) * (.25f * (h[i + 1] + h[i - 1] + h[i + N] + h[i - N]) - h[i]); for (int i = N + 1; i < N * N - N - 1; i++) h[i] += d[i]; } }
};
static float cubic(const Grid& g, int N, float u, float v) {
  int xi = (int)floorf(u), yi = (int)floorf(v); float fx = u - xi, fy = v - yi; auto cr = [](float a, float b, float c, float d, float t) { return b + .5f * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); };
  float r[4]; for (int j = 0; j < 4; j++) { int Y = min(max(yi + j - 1, 0), N - 1); float q[4]; for (int i = 0; i < 4; i++) q[i] = g[Y * N + min(max(xi + i - 1, 0), N - 1)]; r[j] = cr(q[0], q[1], q[2], q[3], fx); } return cr(r[0], r[1], r[2], r[3], fy);
}
static Grid edt(const vector<uint8_t>& in, int N) {
  const float INF = 1e12f; Grid f(N * N); for (int i = 0; i < N * N; i++) f[i] = in[i] ? 0 : INF;
  auto pass = [&](bool col) {
    #pragma omp parallel for
    for (int a = 0; a < N; a++) { vector<float> g(N), d(N), z(N + 1); vector<int> v(N); for (int i = 0; i < N; i++) g[i] = col ? f[i * N + a] : f[a * N + i]; int k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
      for (int q = 1; q < N; q++) { float s; do { int r = v[k]; s = ((g[q] + (float)q * q) - (g[r] + (float)r * r)) / (2.f * q - 2.f * r); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = INF; }
      k = 0; for (int q = 0; q < N; q++) { while (z[k + 1] < q) k++; d[q] = (float)(q - v[k]) * (q - v[k]) + g[v[k]]; } for (int i = 0; i < N; i++) (col ? f[i * N + a] : f[a * N + i]) = d[i]; } };
  pass(true); pass(false); for (auto& v : f) v = sqrtf(v); return f;
}
static Grid blurMask(const vector<uint8_t>& in, int N, int R) { // kutu bulanıklığı ×2
  Grid a(N * N), b(N * N); for (int i = 0; i < N * N; i++) a[i] = in[i];
  for (int pass = 0; pass < 2; pass++) {
    #pragma omp parallel for
    for (int y = 0; y < N; y++) { double s = 0; for (int x = -R; x <= R; x++) s += a[y * N + min(max(x, 0), N - 1)]; for (int x = 0; x < N; x++) { b[y * N + x] = s / (2 * R + 1); s += a[y * N + min(x + R + 1, N - 1)] - a[y * N + max(x - R, 0)]; } }
    #pragma omp parallel for
    for (int x = 0; x < N; x++) { double s = 0; for (int y = -R; y <= R; y++) s += b[min(max(y, 0), N - 1) * N + x]; for (int y = 0; y < N; y++) { a[y * N + x] = s / (2 * R + 1); s += b[min(y + R + 1, N - 1) * N + x] - b[max(y - R, 0) * N + x]; } } }
  return a;
}

static float segD(float x, float z, float ax, float az, float bx, float bz) { float px = x - ax, pz = z - az, dx = bx - ax, dz = bz - az; float t = clampf((px * dx + pz * dz) / (dx * dx + dz * dz), 0, 1); return hypotf(px - dx * t, pz - dz * t); }
static float yarikD(float x, float z) { float t = (z + 4300) / 700.f, cx = 690 + 70 * sinf(t * 2.3f) + 26 * sinf(t * 6.1f + 1); return fabsf(x - cx + 14 * fbm(x / 60.f, z / 60.f, 3, 303)); }

int main(int argc, char** argv) {
  string out = argc > 1 ? argv[1] : "."; bool fast = argc > 2; double T0 = omp_get_wtime(); auto lap = [&](const char* s) { fprintf(stderr, "[%5.1fs] %s\n", omp_get_wtime() - T0, s); };
  int NI = isl.size(); vector<Fluvial*> R(NI);
  #pragma omp parallel for schedule(dynamic, 1)
  for (int k = 0; k < NI; k++) {
    Isl& I = isl[k]; const float THR = k == GOKCE ? -.8f : -.55f; float x0 = I.cx - I.half, z0 = I.cz - I.half; x0 = -HALF + roundf((x0 + HALF) / 12) * 12; z0 = -HALF + roundf((z0 + HALF) / 12) * 12;
    int n = (int)roundf(I.half * 2 / 12); Fluvial* F = new Fluvial(n, 12, x0, z0);
    auto setup = [&](Fluvial& G, bool first) {
      for (int i = 0; i < G.N * G.N; i++) { int xi = i % G.N, yi = i / G.N; float x = G.wx(i), z = G.wz(i), f = islandF(k, x, z); G.land[i] = f > THR && xi > 2 && yi > 2 && xi < G.N - 3 && yi < G.N - 3; if (!G.land[i]) { G.h[i] = 0; continue; }
        float in = smooth(THR, .7f, f), n1 = ridged(x / 1400.f + 3, z / 1400.f, 4, 123), n2 = fbm(x / 800.f, z / 800.f, 4, 9 + k), u = 1, kk = 1;
        if (k == GOKCE) { auto g = [&](float d, float w) { return expf(-d * d / (w * w)); }; float r = max(max(g(segD(x, z, -2100, -100, -900, -900), 520), g(segD(x, z, -900, -900, 500, -1000), 480)), max(.72f * g(segD(x, z, 500, -1000, 1300, -100), 430), .62f * g(segD(x, z, -1900, 100, -2100, 1300), 380)));
          r = max(r, .5f * g(segD(x, z, 900, 700, 1200, 1500), 360)); u = .85f + 4.5f * r * (.5f + .95f * n1) + .8f * n2; kk = 1.f + .7f * n2; }
        else if (k == PERI) { u = 1.75f + .8f * n2; kk = 1.25f + .8f * n2; }
        else if (k == KOR) { u = .35f; kk = .30f + .2f * n2; }
        else if (k == ZEYTIN) { u = .55f + 1.05f * smooth(-.25f, .45f, n2) + .35f * n1; kk = 1.1f; }
        else if (k == KALE) { u = 2.7f + 1.1f * n2; kk = 1.f; }
        else if (k == YARIK) { u = 4.2f + 1.4f * n2; kk = .9f; }
        G.U[i] = max(u, .1f) * (k == KOR ? 1.f : .56f) * (.22f + .78f * in); G.K[i] = clampf(kk, .15f, 3);
        if (first) { G.h[i] = 6 * rnd2(xi, yi, 5) + 10 * in; if (k == KOR) { float ddx = x + 4000, ddz = z + 3500, d = hypotf(ddx, ddz) * (1 + .13f * fbm(x / 600.f, z / 600.f, 3, 91)); G.h[i] += (720 * powf(clampf(1 - d / 1850.f, 0, 1), 1.9f) + 40 * in) * smooth(THR, THR + .5f, f) * (1 + .05f * fbm(x / 160.f, z / 160.f, 4, 44)); } } } };
    auto talus = [&](int) { return k == KALE || k == YARIK ? 1.5f : k == PERI ? 1.25f : k == ZEYTIN ? .6f : k == KOR ? .85f : .94f; };
    setup(*F, true); int IT = fast ? 120 : 260; for (int it = 0; it < IT; it++) { F->step(.034f, .46f); F->thermal(1, talus); if (k == ZEYTIN) F->diffuse(1, [](int) { return .25f; }); }
    float m = 0; for (float v : F->h) m = max(m, v); fprintf(stderr, "%-7s 12m hmax=%.0f\n", I.name, m);
    for (int lv = 0; lv < 2; lv++) {
      Fluvial* G = new Fluvial(F->N * 2, F->dx / 2, x0, z0); G->h.assign(G->N * G->N, 0); for (int i = 0; i < G->N * G->N; i++) G->h[i] = cubic(F->h, F->N, (i % G->N + .5f) * .5f - .5f, (i / G->N + .5f) * .5f - .5f);
      Grid keep = G->h; setup(*G, false); float amp = (lv ? 2.2f : 5.f) * (k == ZEYTIN ? .5f : 1);
      for (int i = 0; i < G->N * G->N; i++) if (G->land[i]) { float x = G->wx(i), z = G->wz(i); G->h[i] = max(keep[i], .1f) + amp * fbm(x / (G->dx * 11), z / (G->dx * 11), 4, 777 + lv) * smooth(3, 50, keep[i]); G->U[i] *= lv ? .12f : .5f; }
      int its = lv ? (fast ? 2 : 7) : (fast ? 5 : 18); for (int it = 0; it < its; it++) { G->step(lv ? .034f * .12f : .034f * .5f, .46f); G->thermal(lv ? 2 : 2, talus); if (k == ZEYTIN) G->diffuse(1, [](int) { return .3f; }); }
      delete F; F = G;
    }
    R[k] = F;
  }
  lap("akarsu asindirmasi");
  // ---------- birleştirme + deniz yükselmesi ----------
  Grid h(M * M, -1000), flow(M * M, 9); vector<uint8_t> id(M * M, 255);
  for (int k = 0; k < NI; k++) { Fluvial& F = *R[k]; int ox = (int)roundf((F.x0 + HALF) / DX), oz = (int)roundf((F.z0 + HALF) / DX);
    #pragma omp parallel for
    for (int y = 0; y < F.N; y++) for (int x = 0; x < F.N; x++) { int X = x + ox, Y = y + oz; if (X < 0 || Y < 0 || X >= M || Y >= M) continue; int i = y * F.N + x, j = Y * M + X; if (!F.land[i]) continue; float wx = F.wx(i), wz = F.wz(i), v = F.h[i];
      if (k == PERI) { float cap = 178 + 60 * fbm(wx / 700.f, wz / 700.f, 3, 210); v = smin(v, cap + (v - cap) * .3f, 22); float bd = smooth(900, 350, hypotf(wx - 3300, wz + 2250)) + .8f * smooth(700, 300, hypotf(wx - 4300, wz + 2700)); v += clampf(bd, 0, 1) * (34 * ridged(wx / 150.f, wz / 150.f, 4, 215) - 16) * smooth(40, 90, v); }
      if (k == KALE) { float cap = 200 + 50 * fbm(wx / 500.f, wz / 500.f, 3, 211); v = smin(v, cap + (v - cap) * .2f, 24); }
      if (k == YARIK) { float cap = 290 + 70 * fbm(wx / 420.f, wz / 420.f, 3, 212); v = smin(v, cap + (v - cap) * .25f, 30); }
      v -= isl[k].drown; if (v > h[j]) { h[j] = v; flow[j] = F.area[i]; id[j] = k; } } delete R[k]; }
  // ---------- volkan krateri ----------
  #pragma omp parallel for
  for (int i = 0; i < M * M; i++) if (id[i] == KOR) { float x = (i % M + .5f) * DX - HALF, z = (i / M + .5f) * DX - HALF, ddx = x + 4000, ddz = z + 3500, a = atan2f(ddz, ddx), d = hypotf(ddx, ddz); if (d > 420) continue; d *= 1 + .10f * gnoise(cosf(a) * 2.2f + 5, sinf(a) * 2.2f, 8) + .04f * gnoise(cosf(a) * 7 + 5, sinf(a) * 7, 9);
    float rim = 185, hr = 585 + 30 * gnoise(cosf(a) * 1.6f, sinf(a) * 1.6f + 3, 12) - 62 * smooth(.45f, 1.f, cosf(a - 2.4f)) + 9 * gnoise(cosf(a) * 9, sinf(a) * 9, 14); float in = hr - 170 * smooth(rim, rim * .42f, d) - 8 * smooth(rim * .4f, 0, d); float w = smooth(rim * 1.75f, rim * 1.05f, d); h[i] = mixf(h[i], d < rim ? in : hr - (d - rim) * .55f, w); }
  // ---------- kıyı ----------
  vector<uint8_t> L(M * M), S(M * M); auto masks = [&]() { for (int i = 0; i < M * M; i++) { L[i] = h[i] > 0; S[i] = !L[i]; } }; masks();
  for (int p = 0; p < 2; p++) { Grid f1 = blurMask(L, M, p ? 14 : 22);
    #pragma omp parallel for
    for (int i = 0; i < M * M; i++) if (L[i] && h[i] < 95) { float x = (i % M + .5f) * DX - HALF, z = (i / M + .5f) * DX - HALF; float keep = smooth(.30f, .42f, fbm(x / 85.f, z / 85.f, 2, 555)); float cut = smooth(.56f, .40f, f1[i]) * (1 - keep) * smooth(95, 45, h[i]); h[i] = mixf(h[i], min(h[i], -1.2f - 2.2f * (1 - f1[i])), cut); }
    masks(); }
  Grid frac = blurMask(L, M, 42); Grid dl = edt(S, M); Grid sedi(M * M, 0), cliffm(M * M, 0); lap("kiyi mesafesi");
  #pragma omp parallel for
  for (int i = 0; i < M * M; i++) { int k = id[i]; if (k >= NI) continue; float x = (i % M + .5f) * DX - HALF, z = (i / M + .5f) * DX - HALF; float e = fbm(x / 420.f + 20, z / 420.f, 3, 501); float d = dl[i] * DX;
    float head = clampf((.52f - frac[i] + d * .0016f) * 5.5f + e * 1.1f, -1, 1); // burun +, koy -
    float cl = clampf(isl[k].cliff * 1.5f - .45f + head * .75f, 0, 1), be = clampf(isl[k].beach * 1.1f - .15f - head * .85f, 0, 1) * (1 - cl);
    auto hb = [&](float cx, float cz, float r) { float q = smooth(r, r * .5f, hypotf(x - cx, z - cz)); cl *= 1 - q; be = max(be, q); };
    if (k == GOKCE) hb(-560, 1300, 900); if (k == ZEYTIN) { hb(3350, 3500, 620); hb(2600, 2300, 560); } if (k == PERI) hb(3350, -1750, 560); if (k == KALE) hb(-3950, 3600, 420);
    cliffm[i] = cl; if (!L[i]) continue; float bw = 30 + 80 * be, prof = d * .04f + .12f; float b = min(h[i], prof + max(0.f, h[i] - prof) * smooth(bw * .4f, bw * 2.3f, d)); b = mixf(h[i], b, be);
    float edge = 5 + 9 * (fbm(x / 45.f, z / 45.f, 3, 61) + .5f), ch = (k == YARIK ? 170 : k == KALE ? 85 : k == PERI ? 42 : k == KOR ? 40 : 52) * (.65f + .8f * (fbm(x / 260.f, z / 260.f, 3, 88) + .5f)); float room = smooth(20, 90, h[i] + 30);
    float c = max(h[i], h[i] * .7f + ch * room * smooth(edge * .3f, edge * 1.6f + ch * .14f, d) * (.45f + .55f * smooth(0, 260, d) + .3f)); if (k == YARIK) c = smin(c, 262 + 40 * fbm(x / 300.f, z / 300.f, 3, 213), 20);
    h[i] = max(mixf(b, c, cl), .10f + .018f * d); sedi[i] = be * smooth(bw * 1.1f, 0, d) * smooth(6.5f, 2, h[i]); }
  #pragma omp parallel for
  for (int i = 0; i < M * M; i++) { float x = (i % M + .5f) * DX - HALF, z = (i / M + .5f) * DX - HALF; if (x < 200 || x > 1200 || z > -3100 || z < -5500) continue; float d = yarikD(x, z), w = 44; if (d < w + 15 && h[i] > -12) h[i] = mixf(-13 + 7 * smooth(20, w, d), h[i], smooth(w, w + 15, d)); }
  // ---------- lagün ----------
  vector<uint8_t> lag(M * M, 0);
  #pragma omp parallel for
  for (int i = 0; i < M * M; i++) { float x = (i % M + .5f) * DX - HALF, z = (i / M + .5f) * DX - HALF; float ddx = x + 900, ddz = z - 4700; if (hypotf(ddx, ddz) > 1700) continue; float wx = ddx + 130 * fbm(x / 420.f, z / 420.f, 4, 611), wz = ddz + 130 * fbm(x / 420.f + 5, z / 420.f, 4, 612); float d0 = hypotf(wx, wz * 1.15f), a = atan2f(wz, wx);
    float RR = 640 + 60 * gnoise(cosf(a) * 1.7f + 2, sinf(a) * 1.7f, 601), d = d0 - RR, th = 74 + 44 * gnoise(cosf(a) * 2.4f, sinf(a) * 2.4f + 9, 603); auto gp = [&](float c, float w0, float w1) { return smooth(w0, w1, fabsf(remainderf(a - c, 6.2831853f))); };
    float gap = gp(1.9f, .10f, .34f) * gp(-.7f, .08f, .22f) * gp(-2.5f, .05f, .2f) * gp(.55f, .04f, .16f), ring = expf(-d * d / (th * th)); float bar = (5.6f + 2.6f * fbm(x / 70.f, z / 70.f, 4, 604)) * ring * mixf(.32f, 1, gap);
    float reef = 2.4f * smooth(.12f, .42f, fbm(x / 75.f, z / 75.f, 4, 607)); float in = d < 0 ? -3.3f - 2.4f * fbm(x / 160.f, z / 160.f, 4, 605) - 2.6f * smooth(60, 420, -d) + reef * .8f : -2.9f - .03f * d - 15 * smooth(110, 460, d) - 34 * smooth(330, 760, d) + reef * smooth(400, 100, d);
    float v = in + bar + 12.f * expf(-(powf(wx + 90, 2) + powf(wz + 60, 2)) / (100.f * 100)) * (1 + .5f * fbm(x / 50.f, z / 50.f, 3, 606)); if (d < 760 && h[i] < 0) { h[i] = v; lag[i] = 1; if (v > 0) { id[i] = LAGUN; sedi[i] = smooth(6, 2.5f, v); } } }
  // ---------- kayalıklar ----------
  auto rock = [&](float cx, float cz, float r, float hh, uint32_t s, float pw, int idv) { int x0 = (cx - r * 2 + HALF) / DX, x1 = (cx + r * 2 + HALF) / DX, y0 = (cz - r * 2 + HALF) / DX, y1 = (cz + r * 2 + HALF) / DX;
    for (int y = max(0, y0); y <= min(M - 1, y1); y++) for (int xx = max(0, x0); xx <= min(M - 1, x1); xx++) { float x = (xx + .5f) * DX - HALF, z = (y + .5f) * DX - HALF, a = atan2f(z - cz, x - cx), d = hypotf(x - cx, z - cz) / (r * (1 + .28f * gnoise(cosf(a) * 1.5f + s, sinf(a) * 1.5f, 700 + s) + .12f * gnoise(cosf(a) * 5 + s, sinf(a) * 5, 720 + s))); if (d >= 1) continue; int i = y * M + xx; float v = hh * powf(1 - powf(d, pw), .55f) * (1 + .22f * fbm(x / (r * .5f), z / (r * .5f), 4, 730 + s)); if (v > h[i]) { h[i] = v; cliffm[i] = 1; if (id[i] == 255) id[i] = idv; } } };
  uint32_t si = 1; for (auto& s : stacks) rock(s.x, s.z, s.r, s.h, si++, 5.f, YARIK);
  rock(1450, 4350, 118, 27, 50, 2.6f, FENER); rock(1530, 4270, 36, 12, 51, 2.f, FENER); rock(1365, 4430, 30, 9, 52, 2.f, FENER); rock(-420, 2720, 46, 4.2f, 53, 6.f, KIZ);
  // ---------- deniz tabanı ----------
  masks(); Grid ds = edt(L, M); frac = blurMask(L, M, 42);
  { Grid c2 = cliffm; // falez katsayısını denize yay
    #pragma omp parallel for
    for (int i = 0; i < M * M; i++) if (!L[i] && !lag[i]) { float x = (i % M + .5f) * DX - HALF, z = (i / M + .5f) * DX - HALF, d = ds[i] * DX, n = fbm(x / 210.f, z / 210.f, 5, 801), cl = id[i] < NI ? c2[i] : .35f; cl = mixf(cl, .3f, smooth(150, 400, d)); cl *= smooth(.62f, .4f, frac[i]);
      float sh = d * mixf(.026f, .15f, cl) + 8 * smooth(110, 460, d) + 34 * smooth(330, 1150, d) + 26 * smooth(900, 2200, d); sh *= 1 + .34f * n; float bar = 1.5f * smooth(.1f, .5f, fbm(x / 90.f, z / 90.f, 4, 803)) * smooth(15, 60, d); float v = -max(sh - bar * .8f, .05f + d * .016f); if (yarikD(x, z) < 46 && z < -3100 && z > -5500 && x > 200 && x < 1200) v = min(v, -5.f); h[i] = v; } }
  // lagün kenarını dış tabana yumuşat
  for (int p = 0; p < 24; p++) { Grid t = h;
    #pragma omp parallel for
    for (int y = 1; y < M - 1; y++) for (int x = 1; x < M - 1; x++) { int i = y * M + x; if (h[i] < -7) h[i] = .25f * (t[i - 1] + t[i + 1] + t[i - M] + t[i + M]); } }
  lap("deniz tabani");
  // ---------- damlacık erozyonu ----------
  { long D = fast ? 200000 : 2200000; int Rr = 3; vector<int> bo; vector<float> bw; float ws = 0; for (int y = -Rr; y <= Rr; y++) for (int x = -Rr; x <= Rr; x++) { float d = hypotf(x, y); if (d < Rr) { bo.push_back(y * M + x); bw.push_back(Rr - d); ws += Rr - d; } } for (auto& w : bw) w /= ws;
    vector<int> cells; for (int i = 0; i < M * M; i++) if (h[i] > 6) cells.push_back(i);
    #pragma omp parallel for schedule(dynamic, 5000)
    for (long n = 0; n < D; n++) { int c = cells[hash2((int)n, 1, 99) % cells.size()]; float px = c % M + rnd2((int)n, 2, 99), py = c / M + rnd2((int)n, 3, 99), dxx = 0, dy = 0, sp = 1, w = 1, sd = 0;
      for (int s = 0; s < 64; s++) { int xi = (int)px, yi = (int)py; if (xi < 4 || yi < 4 || xi >= M - 5 || yi >= M - 5) break; float u = px - xi, v = py - yi; int i = yi * M + xi; float a = h[i], b = h[i + 1], cc = h[i + M], d = h[i + M + 1], gx = (b - a) * (1 - v) + (d - cc) * v, gy = (cc - a) * (1 - u) + (d - b) * u, hh = a * (1 - u) * (1 - v) + b * u * (1 - v) + cc * (1 - u) * v + d * u * v; if (hh < .8f) break;
        dxx = dxx * .12f - gx * .88f; dy = dy * .12f - gy * .88f; float l = hypotf(dxx, dy); if (l < 1e-6f) break; dxx /= l; dy /= l; px += dxx; py += dy; int X = (int)px, Y = (int)py; if (X < 4 || Y < 4 || X >= M - 5 || Y >= M - 5) break; u = px - X; v = py - Y; int j = Y * M + X; float nh = h[j] * (1 - u) * (1 - v) + h[j + 1] * u * (1 - v) + h[j + M] * (1 - u) * v + h[j + M + 1] * u * v, dh = nh - hh, cap = max(-dh, .02f) * sp * w * 2.2f;
        if (sd > cap || dh > 0) { float dep = dh > 0 ? min(dh, sd) : (sd - cap) * .25f; sd -= dep; h[i] += dep * .25f; h[i + 1] += dep * .25f; h[i + M] += dep * .25f; h[i + M + 1] += dep * .25f; sedi[i] = min(1.f, sedi[i] + dep * .05f); } else { float er = min((cap - sd) * .22f, -dh); for (size_t q = 0; q < bo.size(); q++) h[i + bo[q]] -= er * bw[q]; sd += er; }
        sp = min(sqrtf(max(0.f, sp * sp - dh * 1.2f)), 5.f); w *= .985f; } } }
  lap("damlacik erozyonu");
  // ---------- düzlükler ----------
  FILE* pf = fopen((out + "/pads.txt").c_str(), "r");
  if (pf) { char nm[64]; float cx, cz, r, bl, hh; while (fscanf(pf, "%63s %f %f %f %f %f", nm, &cx, &cz, &r, &bl, &hh) == 6) { int c = ((int)((cz + HALF) / DX)) * M + (int)((cx + HALF) / DX); float t = hh; if (hh < -900) { double s = 0; int n = 0, rr = (int)(r / DX); for (int y = -rr; y <= rr; y++) for (int x = -rr; x <= rr; x++) if (x * x + y * y <= rr * rr) { s += h[c + y * M + x]; n++; } t = s / n; } int rr = (int)((r + bl) / DX); for (int y = -rr; y <= rr; y++) for (int x = -rr; x <= rr; x++) { float d = hypotf(x, y) * DX; int i = c + y * M + x; if (d < r + bl) h[i] = mixf(t, h[i], smooth(r, r + bl, d)); } fprintf(stderr, "duzluk %s h=%.1f\n", nm, t); } fclose(pf); }
  FILE* f = fopen((out + "/height.f32").c_str(), "wb"); fwrite(h.data(), 4, h.size(), f); fclose(f);
  vector<uint8_t> aux(M * M * 4); for (int i = 0; i < M * M; i++) { aux[i * 4] = (uint8_t)clampf(log2f(max(flow[i], 9.f) / 9.f) * 14.f, 0, 255); aux[i * 4 + 1] = (uint8_t)(clampf(sedi[i], 0, 1) * 255); aux[i * 4 + 2] = (uint8_t)(clampf(cliffm[i], 0, 1) * 255); aux[i * 4 + 3] = id[i]; } f = fopen((out + "/aux.u8").c_str(), "wb"); fwrite(aux.data(), 1, aux.size(), f); fclose(f);
  float mx = -1e9, mn = 1e9; for (float v : h) { mx = max(mx, v); mn = min(mn, v); } fprintf(stderr, "h: %.1f .. %.1f\n", mn, mx);
  // ---------- önizleme ----------
  int P = 2048; vector<uint8_t> im(P * P * 3); int s = M / P;
  #pragma omp parallel for
  for (int y = 0; y < P; y++) for (int x = 0; x < P; x++) { int X = min(max(x * s, 1), M - 2), Y = min(max(y * s, 1), M - 2), i = Y * M + X; float nx = (h[i - 1] - h[i + 1]) / (2 * DX), nz = (h[i - M] - h[i + M]) / (2 * DX), l = 1 / sqrtf(nx * nx + nz * nz + 1), Lh = clampf((nx * -.55f + nz * -.55f + .63f) * l, 0, 1), v = h[i], c[3]; if (v < 0) { float t = expf(v / 9.f); c[0] = mixf(12, 120, t); c[1] = mixf(48, 205, t); c[2] = mixf(92, 200, t); } else { float sl = sqrtf(nx * nx + nz * nz), g = smooth(.95f, .6f, sl), b[3] = {mixf(196, 104, g), mixf(186, 128, g), mixf(168, 70, g)}; if (v < 3.2f) { b[0] = 232; b[1] = 214; b[2] = 170; } if (id[i] == KOR) { b[0] *= .55f; b[1] *= .5f; b[2] *= .55f; } for (int q = 0; q < 3; q++) c[q] = b[q] * (.18f + 1.05f * Lh); } for (int q = 0; q < 3; q++) im[(y * P + x) * 3 + q] = (uint8_t)clampf(c[q], 0, 255); }
  f = fopen((out + "/preview.ppm").c_str(), "wb"); fprintf(f, "P6\n%d %d\n255\n", P, P); fwrite(im.data(), 1, im.size(), f); fclose(f); lap("bitti"); return 0;
}
