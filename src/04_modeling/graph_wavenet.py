"""
Graph WaveNet (sadeleştirilmiş) ile 1 saat sonrası tahmini. LightGBM ile aynı ileriye kayan düzenek:
  test ayı = TEST; eğitim = TEST'ten önceki aylar; doğrulama = eğitimin son 7 günü (erken durdurma);
  olağan ortalama (profil) yalnız eğitim aylarından; test satırları = test ayının gözlenmiş hücre-saatleri.
Kullanım: python graph_wavenet.py <test_ay> <çıktı_json> [site_dizini]
  site_dizini verilirse (örn. web/public/data/model): test ayının tahminlerini sitenin düzeninde gwn.bin olarak yazar
  (hucreler.json ile aynı hücre sırası x saat; Uint16 = araç*10; 65535 = tahmin yok) ve ağırlıkları gwn_agirlik.pt kaydeder.
"""
import json, sys, time
import numpy as np, pandas as pd, torch, torch.nn as nn, torch.nn.functional as F

TEST = sys.argv[1]; OUT = sys.argv[2]
AYLAR = ["2024-06", "2024-07", "2024-08", "2024-09", "2024-10", "2024-11"]
L, C, EMB, DIL, EPOCH, PAT, BATCH = 24, 32, 10, (1, 2, 4, 8), 30, 4, 16
dev = "cuda"
torch.manual_seed(42); np.random.seed(42)
torch.backends.cuda.matmul.allow_tf32 = True; torch.backends.cudnn.allow_tf32 = True
t0 = time.perf_counter()

izg = pd.read_parquet("data/processed/model_panel.parquet",
                      columns=["GEOHASH", "DATE_TIME", "y", "is_missing", "is_weekend", "hour", "day_of_week", "is_holiday", "is_school_open"])
izg["GEOHASH"] = izg["GEOHASH"].astype(str)
izg = izg.sort_values(["GEOHASH", "DATE_TIME"]).reset_index(drop=True)
hucre = izg["GEOHASH"].unique(); N = len(hucre); T = len(izg) // N
assert N * T == len(izg)
tt = izg.iloc[:T]                                   # ilk hücrenin zaman ekseni (hepsi aynı)
ay = tt["DATE_TIME"].dt.strftime("%Y-%m").to_numpy()
Y = izg["y"].to_numpy(np.float32).reshape(N, T)
M = izg["is_missing"].to_numpy().reshape(N, T)      # True: ölçüm yok
Yg = np.where(M, np.nan, Y)
wk = tt["is_weekend"].to_numpy().astype(int); hr = tt["hour"].to_numpy().astype(int)
hol = tt["is_holiday"].to_numpy().astype(np.float32); sch = tt["is_school_open"].to_numpy().astype(np.float32)
dow = tt["day_of_week"].to_numpy().astype(np.float32)
print(f"ızgara {N} hücre x {T} saat, {time.perf_counter()-t0:.0f} sn", flush=True)

# --- profil (olağan ortalama): yalnız eğitim ayları, tatil dışı, gözlenmiş
egit_ay = AYLAR[:AYLAR.index(TEST)]
egit_t = np.isin(ay, egit_ay)
sel = egit_t & (hol == 0)
P = np.zeros((N, 2, 24), np.float32); K = np.zeros((N, 2, 24), np.float32)
for w in (0, 1):
    for h in range(24):
        k = sel & (wk == w) & (hr == h)
        v = Yg[:, k]
        P[:, w, h] = np.nanmean(v, axis=1); K[:, w, h] = (~np.isnan(v)).sum(1)
geo = np.nanmean(Yg[:, egit_t], axis=1)
P = np.where(np.isnan(P), geo[:, None, None], P)
Pt = P[:, wk, hr]                                    # [N,T]
Yf = np.where(np.isnan(Yg), Pt, Yg)                  # eksik saat profille doldurulur (LightGBM ile aynı)
Ylog, Plog = np.log1p(Yf), np.log1p(Pt)

# --- komşuluk (geohash 6: 8 komşu)
B32 = "0123456789bcdefghjkmnpqrstuvwxyz"
def dec(g):
    la, lo, ev = [-90, 90], [-180, 180], True
    for ch in g:
        v = B32.index(ch)
        for i in range(4, -1, -1):
            r = lo if ev else la; m = (r[0] + r[1]) / 2
            if (v >> i) & 1: r[0] = m
            else: r[1] = m
            ev = not ev
    return (la[0] + la[1]) / 2, (lo[0] + lo[1]) / 2
co = np.array([dec(g) for g in hucre]); dla, dlo = 180 / 2 ** 15, 360 / 2 ** 15
ix = {(int(np.floor((a + 90) / dla)), int(np.floor((b + 180) / dlo))): i for i, (a, b) in enumerate(co)}
Af = np.eye(N, dtype=np.float32); nk = 0
for (a, b), i in ix.items():
    for da in (-1, 0, 1):
        for db in (-1, 0, 1):
            j = ix.get((a + da, b + db))
            if j is not None and j != i: Af[i, j] = 1; nk += 1
Af /= Af.sum(1, keepdims=True)
print(f"komşuluk: hücre başına {nk / N:.2f} komşu", flush=True)

# --- GPU tensörleri
g = lambda a: torch.tensor(a, dtype=torch.float32, device=dev)
Yl, Pl = g(Ylog), g(Plog)
zaman = g(np.stack([np.sin(2 * np.pi * hr / 24), np.cos(2 * np.pi * hr / 24), dow / 7, hol, sch], 1))   # [T,5]
Obs = torch.tensor(~M, device=dev)
Af_t = g(Af)
ar = torch.arange(-L, 0, device=dev)

def batch(ts):
    ts = torch.as_tensor(ts, device=dev)
    ix_ = ts[:, None] + ar[None]                                        # [B,L]
    y = Yl[:, ix_]; p = Pl[:, ix_]                                      # [N,B,L]
    z = zaman[ix_]                                                      # [B,L,5]
    zN = z.permute(0, 2, 1)[None].expand(N, -1, -1, -1)                 # [N,B,5,L]
    x = torch.cat([y[:, :, None], p[:, :, None], zN], 2)                # [N,B,7,L]
    x = x.permute(1, 2, 0, 3)                                           # [B,7,N,L]
    ek = torch.cat([Pl[:, ts][:, :, None], Yl[:, ts - 168][:, :, None],
                    zaman[ts][None].expand(N, -1, -1)], 2).permute(1, 2, 0)   # [B,7,N]
    return x, ek, ts

class GC(nn.Module):
    def __init__(s, c):
        super().__init__(); s.lin = nn.Conv2d(5 * c, c, 1)
    def forward(s, x, As):
        o = [x]
        for A in As:
            h = torch.einsum('bcnl,mn->bcml', x, A); o.append(h)
            o.append(torch.einsum('bcnl,mn->bcml', h, A))
        return s.lin(torch.cat(o, 1))

class Net(nn.Module):
    def __init__(s):
        super().__init__()
        s.e1 = nn.Parameter(torch.randn(N, EMB) * 0.1); s.e2 = nn.Parameter(torch.randn(EMB, N) * 0.1)
        s.inp = nn.Conv2d(7, C, 1)
        s.f = nn.ModuleList([nn.Conv2d(C, C, (1, 2), dilation=(1, d)) for d in DIL])
        s.gt = nn.ModuleList([nn.Conv2d(C, C, (1, 2), dilation=(1, d)) for d in DIL])
        s.gc = nn.ModuleList([GC(C) for _ in DIL]); s.sk = nn.ModuleList([nn.Conv2d(C, 64, 1) for _ in DIL])
        s.drop = nn.Dropout(0.2)
        s.out = nn.Sequential(nn.Conv1d(64 + 7, 64, 1), nn.ReLU(), nn.Conv1d(64, 1, 1))
    def forward(s, x, ek):
        Aa = F.softmax(F.relu(s.e1 @ s.e2), 1)
        As = [Af_t, Aa]
        h = s.inp(x); skip = 0
        for i in range(len(DIL)):
            r = h
            h = torch.tanh(s.f[i](h)) * torch.sigmoid(s.gt[i](h))
            skip = skip + s.sk[i](h)[..., -1:][..., 0] if i else s.sk[i](h)[..., -1]
            h = s.gc[i](h, As); h = s.drop(h)
            h = h + r[..., -h.shape[-1]:]
        z = torch.cat([F.relu(skip), ek], 1)
        return s.out(z)[:, 0]                                           # [B,N] log-sapma

net = Net().to(dev)
print("parametre:", sum(p.numel() for p in net.parameters()), flush=True)

idx_all = np.arange(T)
egit_idx = idx_all[egit_t & (idx_all >= 168)]
son7 = egit_idx >= egit_idx.max() - 24 * 7 + 1
tr_idx, va_idx = egit_idx[~son7], egit_idx[son7]
te_idx = idx_all[ay == TEST]
print(f"eğitim {len(tr_idx)} saat, doğrulama {len(va_idx)}, test {len(te_idx)}", flush=True)

def tahmin(idx, bs=32):
    net.eval(); out = []
    with torch.no_grad():
        for i in range(0, len(idx), bs):
            x, ek, ts = batch(idx[i:i + bs])
            out.append(torch.expm1(Pl[:, ts].T + net(x, ek)).clamp(min=0))
    return torch.cat(out)                                               # [S,N] araç

def mae(idx):
    p = tahmin(idx); y = torch.expm1(Yl[:, idx]).T; o = Obs[:, idx].T
    return float((p - y).abs()[o].mean()), p

opt = torch.optim.AdamW(net.parameters(), lr=2e-3, weight_decay=1e-4)
sched = torch.optim.lr_scheduler.ReduceLROnPlateau(opt, factor=0.5, patience=1)
en, bozul, en_state = 1e9, 0, None
for ep in range(EPOCH):
    net.train(); te = time.perf_counter(); perm = np.random.permutation(tr_idx); toplam = 0; n = 0
    for i in range(0, len(perm), BATCH):
        x, ek, ts = batch(perm[i:i + BATCH])
        pr = Pl[:, ts].T + net(x, ek); hed = Yl[:, ts].T; o = Obs[:, ts].T
        loss = F.l1_loss(pr[o], hed[o])
        opt.zero_grad(); loss.backward(); nn.utils.clip_grad_norm_(net.parameters(), 5); opt.step()
        toplam += loss.item(); n += 1
    vm, _ = mae(va_idx); sched.step(vm)
    print(f"ep {ep+1:02d} eğitim kaybı {toplam/n:.4f} doğrulama MAE {vm:.3f} ({time.perf_counter()-te:.0f} sn)", flush=True)
    if vm < en - 1e-3: en, bozul, en_state = vm, 0, {k: v.clone() for k, v in net.state_dict().items()}
    else:
        bozul += 1
        if bozul >= PAT: break
net.load_state_dict(en_state)
torch.save(en_state, f"report/04_gwn_agirlik_{TEST}.pt")      # ağırlıklar HER koşuda, dışa aktarımdan önce kaydedilir
print(f"ağırlıklar: report/04_gwn_agirlik_{TEST}.pt", flush=True)
tm, ptest = mae(te_idx)
y = torch.expm1(Yl[:, te_idx]).T; o = Obs[:, te_idx].T
h = (ptest - y).abs()[o]; wape = float(h.sum() / y[o].sum() * 100)
prof = torch.expm1(Pl[:, te_idx]).T; pm = float((prof - y).abs()[o].mean())
r = {"test_ay": TEST, "satir": int(o.sum()), "graph_wavenet_mae": round(tm, 3), "graph_wavenet_wape": round(wape, 2),
     "olagan_ortalama_mae": round(pm, 3), "en_iyi_doğrulama_mae": round(en, 3), "sn": round(time.perf_counter() - t0)}
print(json.dumps(r, ensure_ascii=False), flush=True)
json.dump(r, open(OUT, "w", encoding="utf-8"), ensure_ascii=False)

# --- site için dışa aktarım: hucreler.json'daki hücre sırası ve saat takvimine hizala (yerel saat = UTC+3 dizgisiyle eşleşir)
if len(sys.argv) > 3:
    import pathlib, torch as _t
    D = pathlib.Path(sys.argv[3]); hj = json.load(open(D / "hucreler.json", encoding="utf-8"))
    yerel_gwn = (tt["DATE_TIME"] + pd.Timedelta(hours=3)).dt.strftime("%Y-%m-%d %H").tolist()
    pos = {s_: i for i, s_ in enumerate(yerel_gwn)}
    hix = {h_: i for i, h_ in enumerate(hucre)}
    S = len(hj["yerel"]); out = np.full((len(hj["hucreler"]), S), 65535, dtype="<u2")
    sat = [(j, pos[s_]) for j, s_ in enumerate(hj["yerel"]) if s_ in pos and s_[:7] == TEST and pos[s_] >= 168]   # yerel ay = sitenin test ayı
    tj = np.array([t_ for _, t_ in sat]); pj = tahmin(tj).cpu().numpy()          # [S,N] araç
    for r_, (h_, _ilce) in enumerate(hj["hucreler"]):
        c_ = hix[h_]
        out[r_, [j for j, _ in sat]] = np.clip(np.round(pj[:, c_] * 10), 0, 65534).astype("<u2")
    out.tofile(D / "gwn.bin")
    print("gwn.bin yazıldı:", out.shape, "tahminli saat:", len(sat), flush=True)
