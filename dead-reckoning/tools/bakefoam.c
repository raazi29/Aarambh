// Bakes the tileable sea-foam texture: millions of foam specks drift on a turbulent water surface.
// Upwelling boils push them apart and they gather along the lines between, while eddies stir and stretch those lines.
// Build: gcc -O3 -march=native -fopenmp tools/bakefoam.c -lm -o bakefoam && ./bakefoam outdir
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#define G 1024
#define OUT 2048
#define NP 24000000
#define TAU 6.283185307f
typedef struct { float kx, ky, ph, w, a; } Mode;
static unsigned long long S = 88172645463325252ULL; static float rnd(void) { S ^= S << 13; S ^= S >> 7; S ^= S << 17; return (S >> 40) / 16777216.f; }
static float *vx, *vy, *rho, *tmp, *px, *py;
static int modes(Mode *m, int n, float k0, float k1, float slope, float amp, float wr) { for (int i = 0; i < n; i++) { float k, kx, ky; do { float l = k0 * powf(k1 / k0, rnd()), a = rnd() * TAU; kx = roundf(l * cosf(a)); ky = roundf(l * sinf(a)); k = sqrtf(kx * kx + ky * ky); } while (k < k0 * .8f || k < .9f); m[i] = (Mode){kx, ky, rnd() * TAU, (rnd() - .5f) * wr * powf(k, .67f), amp * powf(k / k0, slope) / sqrtf(n)}; } return n; }
static void field(Mode *m, int n, float t, float *s) { // potential on the grid, separable trig tables
#pragma omp parallel for schedule(static)
  for (int y = 0; y < G; y++) { float *r = s + (size_t)y * G; memset(r, 0, G * 4); for (int i = 0; i < n; i++) { float p0 = TAU * m[i].ky * y / G + m[i].ph + m[i].w * t; float d = TAU * m[i].kx / G; float c = cosf(p0), sn = sinf(p0), cd = cosf(d), sd = sinf(d), a = m[i].a / (TAU * sqrtf(m[i].kx * m[i].kx + m[i].ky * m[i].ky)); for (int x = 0; x < G; x++) { r[x] += a * c; float c2 = c * cd - sn * sd; sn = sn * cd + c * sd; c = c2; } } } }
static void splat(float *g, int N) { memset(g, 0, (size_t)N * N * 4); float w = (float)N * N / NP;
#pragma omp parallel
  { float *l = calloc((size_t)N * N, 4);
#pragma omp for schedule(static)
    for (int i = 0; i < NP; i++) { float x = px[i] * N - .5f, y = py[i] * N - .5f; int ix = floorf(x), iy = floorf(y); float fx = x - ix, fy = y - iy; int x0 = ix & (N - 1), x1 = (ix + 1) & (N - 1), y0 = iy & (N - 1), y1 = (iy + 1) & (N - 1); l[y0 * (size_t)N + x0] += (1 - fx) * (1 - fy); l[y0 * (size_t)N + x1] += fx * (1 - fy); l[y1 * (size_t)N + x0] += (1 - fx) * fy; l[y1 * (size_t)N + x1] += fx * fy; }
#pragma omp critical
    for (size_t i = 0; i < (size_t)N * N; i++) g[i] += l[i] * w; free(l); } }
static void blur(float *g, int N, float sg) { int R = ceilf(sg * 2.6f); float k[64], s = 0; for (int i = -R; i <= R; i++) s += k[i + R] = expf(-i * i / (2 * sg * sg)); float *t = malloc((size_t)N * N * 4);
#pragma omp parallel for
  for (int y = 0; y < N; y++) for (int x = 0; x < N; x++) { float v = 0; for (int i = -R; i <= R; i++) v += k[i + R] * g[y * (size_t)N + ((x + i) & (N - 1))]; t[y * (size_t)N + x] = v / s; }
#pragma omp parallel for
  for (int y = 0; y < N; y++) for (int x = 0; x < N; x++) { float v = 0; for (int i = -R; i <= R; i++) v += k[i + R] * t[((y + i) & (N - 1)) * (size_t)N + x]; g[y * (size_t)N + x] = v / s; } free(t); }
static void save(const char *dir, const char *n, float *g, int N) { char p[512]; snprintf(p, 512, "%s/%s.f32", dir, n); FILE *f = fopen(p, "wb"); fwrite(g, 4, (size_t)N * N, f); fclose(f); }
int main(int c, char **v) {
  const char *dir = v[1]; vx = malloc(G * G * 4); vy = malloc(G * G * 4); rho = malloc(G * G * 4); tmp = malloc(G * G * 4); px = malloc((size_t)NP * 4); py = malloc((size_t)NP * 4); float *out = malloc((size_t)OUT * OUT * 4), *a = malloc(G * G * 4), *b = malloc(G * G * 4), *d = malloc(G * G * 4);
  static Mode big[80], small[160], boil[140]; modes(big, 60, 1.6f, 9, -.35f, .030f, .8f); modes(small, 140, 9, 46, -.45f, .034f, 1.6f); modes(boil, 120, 5, 26, -.25f, .021f, .7f);
  for (int i = 0; i < NP; i++) { px[i] = rnd(); py[i] = rnd(); }
  const float dt = .05f; const int T[4] = {26, 62, 130, 240}; int sn = 0;
  for (int st = 0; st <= 240; st++) { float t = st * dt; // small eddies and boils die away faster than the large ones
    float ks = expf(-t / 3.2f), kb = .35f + .65f * expf(-t / 6.f), kl = .45f + .55f * expf(-t / 9.f); if (st % 2 == 0) { field(big, 60, t, a); field(small, 140, t, b); field(boil, 120, t, d); }
    splat(rho, G); blur(rho, G, 1.3f);
#pragma omp parallel for
    for (int i = 0; i < G * G; i++) { float o = rho[i] - 1.6f; tmp[i] = o > 0 ? fminf(o, 14) * .0000007f : 0; }
#define AT(f, X, Y) f[((Y) & (G - 1)) * G + ((X) & (G - 1))]
#pragma omp parallel for
    for (int y = 0; y < G; y++) for (int x = 0; x < G; x++) { float h = G * .5f; int i = y * G + x;
#define DX(f) ((AT(f, x + 1, y) - AT(f, x - 1, y)) * h)
#define DY(f) ((AT(f, x, y + 1) - AT(f, x, y - 1)) * h)
      vx[i] = (DY(a) * kl + DY(b) * ks) + DX(d) * kb - DX(tmp); vy[i] = -(DX(a) * kl + DX(b) * ks) + DY(d) * kb - DY(tmp); }
#pragma omp parallel for schedule(static)
    for (int i = 0; i < NP; i++) { float x = px[i] * G, y = py[i] * G; int ix = x, iy = y; float fx = x - ix, fy = y - iy; int x0 = ix & (G - 1), x1 = (ix + 1) & (G - 1), y0 = (iy & (G - 1)) * G, y1 = ((iy + 1) & (G - 1)) * G; float w0 = (1 - fx) * (1 - fy), w1 = fx * (1 - fy), w2 = (1 - fx) * fy, w3 = fx * fy; float ux = vx[y0 + x0] * w0 + vx[y0 + x1] * w1 + vx[y1 + x0] * w2 + vx[y1 + x1] * w3, uy = vy[y0 + x0] * w0 + vy[y0 + x1] * w1 + vy[y1 + x0] * w2 + vy[y1 + x1] * w3; float qx = px[i] + ux * dt, qy = py[i] + uy * dt; px[i] = qx - floorf(qx); py[i] = qy - floorf(qy); if (px[i] >= 1) px[i] = 0; if (py[i] >= 1) py[i] = 0; }
    if (st == T[sn]) { char n[8]; sprintf(n, "s%d", sn); splat(out, OUT); blur(out, OUT, .8f); save(dir, n, out, OUT); printf("%s\n", n); fflush(stdout); sn++; } }
  return 0; }
