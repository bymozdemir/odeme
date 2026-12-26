/* =========================================================
   ÖDEME VE BÜTÇE TAKİP - ANA JAVASCRIPT
   ========================================================= */

const STORAGE_KEY = "odemeTakipVerileri";
const AY_ISIMLERI = [
    "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
    "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"
];

let veriler = {
    ayarlar: {
        gelirBasliklari: [],
        yatirimBasliklari: [],
        basliklar: [],
        kurlar: {
            usd: 0,
            eur: 0,
            altin: 0,
            ceyrek: 0,
            gumus: 0,
            btc: 0,
            guncelleme: null
        }
    },
    aylar: {},
    sonGuncelleme: null
};

/** Yatırım kalemi birimleri — miktar bu birimde, toplam TL'ye çevrilir. */
const YATIRIM_BIRIMLERI = {
    tl:     { kod: "tl",     etiket: "TL",          kisa: "₺",   kurAnahtar: null },
    usd:    { kod: "usd",    etiket: "Dolar",       kisa: "$",   kurAnahtar: "usd" },
    eur:    { kod: "eur",    etiket: "Euro",        kisa: "€",   kurAnahtar: "eur" },
    altin:  { kod: "altin",  etiket: "Gram Altın",  kisa: "gr",  kurAnahtar: "altin" },
    ceyrek: { kod: "ceyrek", etiket: "Çeyrek",      kisa: "çy",  kurAnahtar: "ceyrek" },
    gumus:  { kod: "gumus",  etiket: "Gümüş (gr)",  kisa: "gr",  kurAnahtar: "gumus" },
    btc:    { kod: "btc",    etiket: "Bitcoin",     kisa: "BTC", kurAnahtar: "btc" }
};

let aktifTarih = new Date();
let aktifBaslikId = null;
let aktifGelirBaslikId = null;
let aktifYatirimBaslikId = null;
let duzenlenenSablonId = null;
let duzenlenenGelirSablonId = null;
let duzenlenenYatirimSablonId = null;
let ozetYili = new Date().getFullYear();
let kurCekiliyor = false;


/* =========================================================
   BAŞLANGIÇ
   ========================================================= */

document.addEventListener("DOMContentLoaded", () => {
    temaYukle();
    verileriYukle();
    bugununAyiniKontrolEt();

    window.addEventListener("popstate", routerKontrolu);

    if (!history.state) {
        history.replaceState({ sayfa: "anasayfa" }, "", "#anasayfa");
    }
    routerKontrolu();

    const pastaCanvas = document.getElementById("pastaCanvas");
    if (pastaCanvas) {
        pastaCanvas.addEventListener("click", (e) => pastaTiklama(e, "pastaCanvas", "pastaDilimleri", "grafikDetay"));
        pastaCanvas.addEventListener("touchstart", (e) => { e.preventDefault(); pastaTiklama(e, "pastaCanvas", "pastaDilimleri", "grafikDetay"); }, { passive: false });
    }
    const yatirimPastaCanvas = document.getElementById("yatirimPastaCanvas");
    if (yatirimPastaCanvas) {
        yatirimPastaCanvas.addEventListener("click", (e) => pastaTiklama(e, "yatirimPastaCanvas", "yatirimPastaDilimleri", "yatirimGrafikDetay"));
        yatirimPastaCanvas.addEventListener("touchstart", (e) => { e.preventDefault(); pastaTiklama(e, "yatirimPastaCanvas", "yatirimPastaDilimleri", "yatirimGrafikDetay"); }, { passive: false });
    }

    const promptInputEl = document.getElementById("promptInput");
    if (promptInputEl) {
        promptInputEl.addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.keyCode === 13) {
                e.preventDefault();
                ozelPromptKapat(true);
            } else if (e.key === "Escape") {
                e.preventDefault();
                ozelPromptKapat(false);
            }
        });
    }

    // Form sayfalarındaki kutucuklara da Enter desteği bağla
    formKutulariniBagla();
});


/* =========================================================
   TEMA (KARANLIK MOD)
   ========================================================= */

function temaYukle() {
    const dark = localStorage.getItem("tema") === "dark";
    document.body.classList.toggle("dark-mode", dark);
    temaButonEtiketiGuncelle();
    temaRenkMetaGuncelle();
}

function temaDegistir() {
    const isDark = document.body.classList.toggle("dark-mode");
    localStorage.setItem("tema", isDark ? "dark" : "light");
    temaButonEtiketiGuncelle();
    temaRenkMetaGuncelle();
}

function temaButonEtiketiGuncelle() {
    const btn = document.getElementById("temaBtn");
    if (!btn) return;
    const isDark = document.body.classList.contains("dark-mode");
    btn.textContent = isDark ? "Aydınlık Mod" : "Karanlık Mod";
}

function temaRenkMetaGuncelle() {
    const isDark = document.body.classList.contains("dark-mode");
    let meta = document.querySelector('meta[name="theme-color"]:not([media])');
    if (!meta) {
        meta = document.createElement("meta");
        meta.name = "theme-color";
        document.head.appendChild(meta);
    }
    meta.content = isDark ? "#0f172a" : "#f3f4f6";
}


/* =========================================================
   ROUTER / SAYFA GEÇİŞLERİ
   ========================================================= */

const SAYFA_ELEMAN = {
    "anasayfa": "anasayfa",
    "ayarlar": "ayarlarSayfasi",
    "yillik-ozet": "yillikOzetSayfasi",
    "sablonlar": "sablonSayfasi",
    "gelir-sablonlar": "gelirSablonSayfasi",
    "yatirim-sablonlar": "yatirimSablonSayfasi",
    "sablon-duzenle": "sablonDuzenleSayfasi",
    "gelir-sablon-duzenle": "gelirSablonDuzenleSayfasi",
    "yatirim-sablon-duzenle": "yatirimSablonDuzenleSayfasi"
};

const TUM_SAYFALAR = Object.values(SAYFA_ELEMAN);

function sayfaDegistir(sayfaAdi, ekVeri = {}) {
    const stateObj = { sayfa: sayfaAdi, ...ekVeri };
    history.pushState(stateObj, "", `#${sayfaAdi}`);
    routerKontrolu();
}

function tumSayfalariGizle() {
    TUM_SAYFALAR.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.add("gizli");
    });
}

function routerKontrolu(event) {
    tumSayfalariGizle();

    const state = event && event.state ? event.state : (history.state || null);
    const hash = window.location.hash.replace("#", "");
    let hedefSayfa = state ? state.sayfa : (hash || "anasayfa");

    if (!SAYFA_ELEMAN[hedefSayfa]) hedefSayfa = "anasayfa";

    if (state && state.baslikId) {
        aktifBaslikId = state.baslikId;
        localStorage.setItem("aktifBaslikId", aktifBaslikId);
    } else if (hedefSayfa === "sablonlar" && !aktifBaslikId) {
        aktifBaslikId = localStorage.getItem("aktifBaslikId");
    }

    if (state && state.gelirBaslikId) {
        aktifGelirBaslikId = state.gelirBaslikId;
        localStorage.setItem("aktifGelirBaslikId", aktifGelirBaslikId);
    } else if (hedefSayfa === "gelir-sablonlar" && !aktifGelirBaslikId) {
        aktifGelirBaslikId = localStorage.getItem("aktifGelirBaslikId");
    }

    if (state && state.yatirimBaslikId) {
        aktifYatirimBaslikId = state.yatirimBaslikId;
        localStorage.setItem("aktifYatirimBaslikId", aktifYatirimBaslikId);
    } else if (hedefSayfa === "yatirim-sablonlar" && !aktifYatirimBaslikId) {
        aktifYatirimBaslikId = localStorage.getItem("aktifYatirimBaslikId");
    }

    const hedefElement = document.getElementById(SAYFA_ELEMAN[hedefSayfa]);
    if (hedefElement) hedefElement.classList.remove("gizli");

    if (hedefSayfa === "ayarlar") {
        ayarlariGuncelle();
        temaButonEtiketiGuncelle();
    } else if (hedefSayfa === "yillik-ozet") {
        ozetYili = aktifTarih.getFullYear();
        yillikOzetiGuncelle();
    } else if (hedefSayfa === "sablonlar") {
        const baslik = aktifBaslikId ? baslikBul(aktifBaslikId) : null;
        if (baslik) {
            const baslikEl = document.getElementById("sablonSayfasiBaslik");
            if (baslikEl) baslikEl.textContent = baslik.adi;
            sablonlariGuncelle();
        } else {
            sayfaDegistir("ayarlar");
        }
    } else if (hedefSayfa === "gelir-sablonlar") {
        const baslik = aktifGelirBaslikId ? gelirBaslikBul(aktifGelirBaslikId) : null;
        if (baslik) {
            const baslikEl = document.getElementById("gelirSablonSayfasiBaslik");
            if (baslikEl) baslikEl.textContent = baslik.adi;
            gelirSablonlariGuncelle();
        } else {
            sayfaDegistir("ayarlar");
        }
    } else if (hedefSayfa === "yatirim-sablonlar") {
        const baslik = aktifYatirimBaslikId ? yatirimBaslikBul(aktifYatirimBaslikId) : null;
        if (baslik) {
            const baslikEl = document.getElementById("yatirimSablonSayfasiBaslik");
            if (baslikEl) baslikEl.textContent = baslik.adi;
            yatirimSablonlariGuncelle();
        } else {
            sayfaDegistir("ayarlar");
        }
    } else {
        ekraniGuncelle();
    }
}

function ayarlarAc() { sayfaDegistir("ayarlar"); }
function yillikOzetAc() { sayfaDegistir("yillik-ozet"); }

function aktifSayfaAdi() {
    for (const [ad, id] of Object.entries(SAYFA_ELEMAN)) {
        const el = document.getElementById(id);
        if (el && !el.classList.contains("gizli")) return ad;
    }
    return "anasayfa";
}

function geriGit() {
    const suanki = aktifSayfaAdi();
    let hedefSayfa = "anasayfa";
    let ekVeri = {};

    if (suanki === "sablon-duzenle") {
        hedefSayfa = "sablonlar";
        if (aktifBaslikId) ekVeri.baslikId = aktifBaslikId;
    } else if (suanki === "gelir-sablon-duzenle") {
        hedefSayfa = "gelir-sablonlar";
        if (aktifGelirBaslikId) ekVeri.gelirBaslikId = aktifGelirBaslikId;
    } else if (suanki === "yatirim-sablon-duzenle") {
        hedefSayfa = "yatirim-sablonlar";
        if (aktifYatirimBaslikId) ekVeri.yatirimBaslikId = aktifYatirimBaslikId;
    } else if (suanki === "sablonlar" || suanki === "gelir-sablonlar" || suanki === "yatirim-sablonlar") {
        hedefSayfa = "ayarlar";
    } else {
        hedefSayfa = "anasayfa";
    }

    const stateObj = { sayfa: hedefSayfa, ...ekVeri };
    history.replaceState(stateObj, "", `#${hedefSayfa}`);
    routerKontrolu({ state: stateObj });
}


/* =========================================================
   TARİH YARDIMCILARI
   ========================================================= */

function ayAnahtari(tarih) {
    return `${tarih.getFullYear()}-${String(tarih.getMonth() + 1).padStart(2, "0")}`;
}

function ayBasligi(tarih) {
    return `${AY_ISIMLERI[tarih.getMonth()]} ${tarih.getFullYear()}`;
}

function bugununAyiniKontrolEt() {
    const kaydedilenAy = localStorage.getItem("aktifTarihAnahtar");
    if (kaydedilenAy) {
        const [yil, ay] = kaydedilenAy.split("-");
        aktifTarih = new Date(parseInt(yil, 10), parseInt(ay, 10) - 1, 1);
    } else {
        aktifTarih = new Date();
    }
    ozetYili = aktifTarih.getFullYear();
    aktifAyiOlustur();
}

function aktifAyiOlustur() {
    aktifAyVerisi(true);
}


/* =========================================================
   LOCALSTORAGE & VERİ YÖNETİMİ
   ========================================================= */

function verileriYukle() {
    try {
        const kayit = localStorage.getItem(STORAGE_KEY);
        if (kayit) {
            const parsed = JSON.parse(kayit);
            if (parsed && typeof parsed === "object") veriler = parsed;
        }
        const kaydedilenBaslikId = localStorage.getItem("aktifBaslikId");
        if (kaydedilenBaslikId) aktifBaslikId = kaydedilenBaslikId;

        const kaydedilenGelirBaslikId = localStorage.getItem("aktifGelirBaslikId");
        if (kaydedilenGelirBaslikId) aktifGelirBaslikId = kaydedilenGelirBaslikId;

        const kaydedilenYatirimBaslikId = localStorage.getItem("aktifYatirimBaslikId");
        if (kaydedilenYatirimBaslikId) aktifYatirimBaslikId = kaydedilenYatirimBaslikId;
    } catch (hata) {
        console.error("Veriler yüklenemedi:", hata);
    }
    veriyiNormalizeEt();
}

/** Eksik alanları tamamlar; eski yedeklerde çeyrek kur vb. eksikse ekler. */
function veriyiNormalizeEt() {
    if (!veriler.aylar) veriler.aylar = {};
    if (!veriler.ayarlar) veriler.ayarlar = { gelirBasliklari: [], yatirimBasliklari: [], basliklar: [], kurlar: {} };
    if (!Array.isArray(veriler.ayarlar.gelirBasliklari)) veriler.ayarlar.gelirBasliklari = [];
    if (!Array.isArray(veriler.ayarlar.yatirimBasliklari)) veriler.ayarlar.yatirimBasliklari = [];
    if (!Array.isArray(veriler.ayarlar.basliklar)) veriler.ayarlar.basliklar = [];
    if (!veriler.ayarlar.kurlar || typeof veriler.ayarlar.kurlar !== "object" || Array.isArray(veriler.ayarlar.kurlar)) {
        veriler.ayarlar.kurlar = { usd: 0, eur: 0, altin: 0, ceyrek: 0, gumus: 0, btc: 0, guncelleme: null };
    }
    ["usd", "eur", "altin", "ceyrek", "gumus", "btc"].forEach(k => {
        if (typeof veriler.ayarlar.kurlar[k] !== "number") {
            veriler.ayarlar.kurlar[k] = parseSayiIsaretli(veriler.ayarlar.kurlar[k]) || 0;
        }
    });
    // Eski aylık kayıtlarda yatirimlar alanı yoksa ekle
    Object.keys(veriler.aylar).forEach(anahtar => {
        const ay = veriler.aylar[anahtar];
        if (!ay || typeof ay !== "object") return;
        if (!ay.gelirler || typeof ay.gelirler !== "object") ay.gelirler = {};
        if (!ay.yatirimlar || typeof ay.yatirimlar !== "object") ay.yatirimlar = {};
        if (!ay.odemeler || typeof ay.odemeler !== "object") ay.odemeler = {};
    });
}

function kaydet() {
    try {
        veriler.sonGuncelleme = new Date().toISOString();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(veriler));
        if (aktifBaslikId) localStorage.setItem("aktifBaslikId", aktifBaslikId);
        if (aktifGelirBaslikId) localStorage.setItem("aktifGelirBaslikId", aktifGelirBaslikId);
        if (aktifYatirimBaslikId) localStorage.setItem("aktifYatirimBaslikId", aktifYatirimBaslikId);
        return true;
    } catch (hata) {
        console.error("Kayıt yapılamadı:", hata);
        kaydedildiGoster("Kayıt yapılamadı! Depolama alanı dolu olabilir.", true);
        return false;
    }
}


/* =========================================================
   FORMATLAMA VE YARDIMCILAR
   ========================================================= */

/**
 * Türkçe ve standart sayı girişlerini akıllı çözer:
 * - "1.500" veya "100.000" -> binlik nokta olarak algılar (1500, 100000)
 * - "1.500,75" -> 1500.75
 * - "1500,75" veya "1500.75" -> 1500.75
 * - Negatif tutarları 0'a çeker.
 */
function parseSayi(deger) {
    if (deger === undefined || deger === null || deger === "") return 0;
    if (typeof deger === "number") return isNaN(deger) ? 0 : Math.max(0, deger);

    let metin = String(deger).trim().replace(/\s/g, "").replace(/₺/g, "");
    metin = metin.replace(/[^\d.,-]/g, "");
    if (!metin) return 0;

    if (metin.includes(".") && metin.includes(",")) {
        if (metin.lastIndexOf(",") > metin.lastIndexOf(".")) {
            metin = metin.replace(/\./g, "").replace(",", ".");
        } else {
            metin = metin.replace(/,/g, "");
        }
    } else if (metin.includes(",")) {
        const parcalar = metin.split(",");
        if (parcalar.length === 2) {
            metin = parcalar[0] + "." + parcalar[1];
        } else {
            const son = parcalar.pop();
            metin = parcalar.join("") + "." + son;
        }
    } else if (metin.includes(".")) {
        metin = binlikNoktayiCoz(metin);
    }

    const sayi = parseFloat(metin);
    if (isNaN(sayi)) return 0;
    return Math.max(0, sayi);
}

/**
 * "1.500" / "100.000" gibi binlik noktaları temizler.
 * "0.002" / "0.0002" gibi ondalıkları ASLA bozmaz (sol taraf 0 ise dokunulmaz).
 */
function binlikNoktayiCoz(metin) {
    const parcalar = metin.split(".");
    if (parcalar.length > 2) {
        // 1.500.000 → binlik
        return parcalar.join("");
    }
    if (parcalar.length === 2) {
        const sol = parcalar[0];
        const sag = parcalar[1];
        // 0.xxx veya .xxx → ondalık, dokunma
        if (sol === "" || sol === "0" || /^0+$/.test(sol)) {
            return metin;
        }
        // 1.500 gibi: sağ tam 3 hane ve sol kısa ise binlik kabul et
        if (sag.length === 3 && sol.length >= 1 && sol.length <= 3 && /^\d+$/.test(sag)) {
            return sol + sag;
        }
    }
    return metin;
}

/** Yatırım için: negatif (çekim) değerlere izin verir. Küçük ondalıkları korur (BTC vb.). */
function parseSayiIsaretli(deger) {
    if (deger === undefined || deger === null || deger === "") return 0;
    if (typeof deger === "number") return isNaN(deger) ? 0 : deger;

    let metin = String(deger).trim().replace(/\s/g, "").replace(/₺/g, "");
    metin = metin.replace(/[^\d.,+-]/g, "");
    if (!metin || metin === "-" || metin === "+") return 0;

    const negatif = metin.startsWith("-");
    metin = metin.replace(/[+-]/g, "");

    if (metin.includes(".") && metin.includes(",")) {
        if (metin.lastIndexOf(",") > metin.lastIndexOf(".")) {
            metin = metin.replace(/\./g, "").replace(",", ".");
        } else {
            metin = metin.replace(/,/g, "");
        }
    } else if (metin.includes(",")) {
        const parcalar = metin.split(",");
        if (parcalar.length === 2) {
            metin = parcalar[0] + "." + parcalar[1];
        } else {
            const son = parcalar.pop();
            metin = parcalar.join("") + "." + son;
        }
    } else if (metin.includes(".")) {
        metin = binlikNoktayiCoz(metin);
    }

    const sayi = parseFloat(metin);
    if (isNaN(sayi)) return 0;
    return negatif ? -sayi : sayi;
}

function paraFormatla(deger) {
    return parseSayi(deger).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " ₺";
}

function paraFormatlaIsaretli(deger) {
    const s = typeof deger === "number" ? deger : parseSayiIsaretli(deger);
    return s.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " ₺";
}

function paraGoster(deger) {
    const s = parseSayi(deger);
    if (s === 0) return "";
    return s.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function paraGosterIsaretli(deger) {
    const s = typeof deger === "number" ? deger : parseSayiIsaretli(deger);
    if (s === 0) return "";
    const abs = Math.abs(s);
    // BTC vb. küçük ondalıklar için daha fazla basamak koru
    let maxFrac = 2;
    if (abs > 0 && abs < 0.01) maxFrac = 8;
    else if (abs < 1) maxFrac = 6;
    else if (!Number.isInteger(abs) && String(abs).includes("e")) maxFrac = 8;
    return s.toLocaleString("tr-TR", { minimumFractionDigits: 0, maximumFractionDigits: maxFrac });
}

function paraHam(deger) {
    const s = parseSayi(deger);
    if (s === 0) return "";
    return Number.isInteger(s) ? String(s) : s.toFixed(2).replace(".", ",");
}

function paraHamIsaretli(deger) {
    const s = typeof deger === "number" ? deger : parseSayiIsaretli(deger);
    if (s === 0) return "";
    const abs = Math.abs(s);
    let metin;
    if (Number.isInteger(abs)) {
        metin = String(abs);
    } else if (abs < 0.01) {
        metin = abs.toFixed(8).replace(/\.?0+$/, "").replace(".", ",");
    } else if (abs < 1) {
        metin = abs.toFixed(6).replace(/\.?0+$/, "").replace(".", ",");
    } else {
        metin = abs.toFixed(2).replace(".", ",");
    }
    return s < 0 ? "-" + metin : metin;
}

function guvenliMetin(metin) {
    if (!metin) return "";
    return String(metin)
        .replace(/&/g, "&amp;").replace(/</g, "&lt;")
        .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
}

function benzersizId() {
    return Date.now().toString(36) + Math.random().toString(36).substring(2, 8);
}


/* =========================================================
   KAYDEDİLDİ TOAST VE TÜM KUTUCUKLARDA ENTER / GEÇİŞ DESTEĞİ
   ========================================================= */

let kaydedildiTimer = null;

function kaydedildiGoster(mesaj = "Kaydedildi ✓", hata = false) {
    let toast = document.getElementById("kaydedildiToast");
    if (!toast) {
        toast = document.createElement("div");
        toast.id = "kaydedildiToast";
        toast.className = "kaydedildi-toast";
        document.body.appendChild(toast);
    }

    toast.textContent = mesaj;
    toast.classList.toggle("hata", hata);
    toast.classList.add("gorunur");

    if (kaydedildiTimer) clearTimeout(kaydedildiTimer);
    kaydedildiTimer = setTimeout(() => {
        toast.classList.remove("gorunur");
    }, 1700);
}

/**
 * Aynı kart veya form içindeki bir sonraki görünür input/select alanını bulur ve odaklar;
 * yoksa klavyeyi kapatır (blur). Her iki durumda da anında kaydedip bildirim verir.
 */
function sonrakiKutuyaGec(mevcutEl) {
    const kapsayici = mevcutEl.closest(".kategori-icerik") || mevcutEl.closest(".form-karti") || document;
    const tumAlanlar = Array.from(kapsayici.querySelectorAll("input:not([readonly]):not([type='hidden']):not([disabled]), select:not([disabled])"))
        .filter(el => el.offsetParent !== null);

    const indeks = tumAlanlar.indexOf(mevcutEl);
    if (indeks !== -1 && indeks + 1 < tumAlanlar.length) {
        tumAlanlar[indeks + 1].focus();
    } else {
        mevcutEl.blur();
    }
}

function paraKutusuBagla(inputEl) {
    if (!inputEl || inputEl.dataset.bagli) return;
    inputEl.dataset.bagli = "1";
    inputEl.setAttribute("enterkeyhint", "next");

    const enterIsle = (e) => {
        const isEnter = e.key === "Enter" || e.key === "Next" || e.keyCode === 13;
        if (!isEnter) return;
        e.preventDefault();

        // Mevcut kutudaki son değeri hemen kaydet
        inputEl.dispatchEvent(new Event("input", { bubbles: true }));
        const s = parseSayi(inputEl.value);
        inputEl.value = s === 0 ? "" : paraGoster(s);

        if (kaydet()) {
            kaydedildiGoster("Kaydedildi ✓");
        }
        sonrakiKutuyaGec(inputEl);
    };

    inputEl.addEventListener("keydown", enterIsle);

    inputEl.addEventListener("focus", () => {
        const ham = paraHam(inputEl.value);
        inputEl.value = ham;
        setTimeout(() => {
            try { inputEl.setSelectionRange(inputEl.value.length, inputEl.value.length); } catch (_) {}
        }, 0);
    });

    inputEl.addEventListener("blur", () => {
        const s = parseSayi(inputEl.value);
        inputEl.value = s === 0 ? "" : paraGoster(s);
    });
}

function formKutulariniBagla() {
    const formIds = [
        "sablonAdiInput",
        "taksitBaslangicAy",
        "taksitTutariInput",
        "taksitSayisiInput",
        "krediLimitInput",
        "gelirSablonAdiInput",
        "yatirimSablonAdiInput"
    ];

    formIds.forEach(id => {
        const el = document.getElementById(id);
        if (!el || el.dataset.formBagli) return;
        el.dataset.formBagli = "1";
        el.setAttribute("enterkeyhint", "next");

        el.addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.keyCode === 13) {
                e.preventDefault();
                kaydedildiGoster("Değer alındı ✓");
                sonrakiKutuyaGec(el);
            }
        });
    });
}

function baslikBul(id) {
    return veriler.ayarlar.basliklar.find(b => b.id === id);
}

function gelirBaslikBul(id) {
    return veriler.ayarlar.gelirBasliklari.find(b => b.id === id);
}

function yatirimBaslikBul(id) {
    return (veriler.ayarlar.yatirimBasliklari || []).find(b => b.id === id);
}

/** Aktif ay kaydını getirir; yoksa oluşturur. kaydetYeni=true ise yeni ay kalıcı yazılır. */
function aktifAyVerisi(kaydetYeni = false) {
    const anahtar = ayAnahtari(aktifTarih);
    let yeni = false;
    if (!veriler.aylar[anahtar]) {
        veriler.aylar[anahtar] = { gelirler: {}, yatirimlar: {}, odemeler: {}, olusturulmaTarihi: new Date().toISOString() };
        yeni = true;
    }
    if (!veriler.aylar[anahtar].gelirler) veriler.aylar[anahtar].gelirler = {};
    if (!veriler.aylar[anahtar].yatirimlar) veriler.aylar[anahtar].yatirimlar = {};
    if (!veriler.aylar[anahtar].odemeler) veriler.aylar[anahtar].odemeler = {};
    if (yeni && kaydetYeni) kaydet();
    return veriler.aylar[anahtar];
}

function gelirVerisiniGetir(sablonId) {
    const ay = aktifAyVerisi();
    return parseSayi(ay.gelirler[sablonId]);
}

/** Bu ayın yatırım girişi (pozitif veya negatif olabilir). */
function yatirimVerisiniGetir(sablonId) {
    const ay = aktifAyVerisi();
    return parseSayiIsaretli(ay.yatirimlar?.[sablonId]);
}

/** Belirli bir aya kadar (dahil) kümülatif yatırım toplamı (kalemin kendi biriminde). */
function yatirimKumulatifGetir(sablonId, hedefTarih = aktifTarih) {
    const hedefAnahtar = ayAnahtari(hedefTarih);
    let toplam = 0;
    for (const anahtar in veriler.aylar) {
        if (anahtar > hedefAnahtar) continue;
        const ayVerisi = veriler.aylar[anahtar];
        if (ayVerisi && ayVerisi.yatirimlar && ayVerisi.yatirimlar[sablonId] !== undefined) {
            toplam += parseSayiIsaretli(ayVerisi.yatirimlar[sablonId]);
        }
    }
    return toplam;
}

function yatirimBirimBilgi(birimKod) {
    return YATIRIM_BIRIMLERI[birimKod] || YATIRIM_BIRIMLERI.tl;
}

function kurGetir(kurAnahtar) {
    if (!kurAnahtar) return 1;
    const k = veriler.ayarlar.kurlar || {};
    const deger = parseSayiIsaretli(k[kurAnahtar]);
    return deger > 0 ? deger : 0;
}

/** Miktarı (kalem biriminde) TL'ye çevirir. */
function yatirimTlDegeri(miktar, birimKod) {
    const bilgi = yatirimBirimBilgi(birimKod);
    if (!bilgi.kurAnahtar) return miktar;
    const kur = kurGetir(bilgi.kurAnahtar);
    if (kur <= 0) return 0;
    return miktar * kur;
}

/** Kalemin kümülatif tutarının TL karşılığı. */
function yatirimKumulatifTl(sablon, hedefTarih = aktifTarih) {
    const miktar = yatirimKumulatifGetir(sablon.id, hedefTarih);
    return yatirimTlDegeri(miktar, sablon.birim || "tl");
}

function birimEtiketKisa(birimKod) {
    return yatirimBirimBilgi(birimKod).kisa;
}

function birimEtiketUzun(birimKod) {
    return yatirimBirimBilgi(birimKod).etiket;
}

function odemeVerisiniGetir(sablonId) {
    const ay = aktifAyVerisi();
    if (!ay.odemeler[sablonId]) ay.odemeler[sablonId] = {};
    return ay.odemeler[sablonId];
}

function odemeTutariGetir(sablonId) {
    const odeme = odemeVerisiniGetir(sablonId);
    return parseSayi(odeme.odeme);
}


/* =========================================================
   KREDİ KARTI DEVİR, OTOMATİK HARCAMA VE KALAN BORÇ HESABI
   ========================================================= */

/**
 * Verilen tarihten önceki aylara geriye doğru bakarak en son kayıtlı
 * kredi kartı kalan borcunu döndürür. Yoksa 0 döner.
 */
function enSonOncekiKrediKartiBorcu(sablonId, hedefTarih = aktifTarih) {
    const hedefAnahtar = ayAnahtari(hedefTarih);
    const oncekiAnahtarlar = Object.keys(veriler.aylar)
        .filter(k => k < hedefAnahtar)
        .sort()
        .reverse();

    for (const anahtar of oncekiAnahtarlar) {
        const kayit = veriler.aylar[anahtar]?.odemeler?.[sablonId];
        if (!kayit) continue;

        const kalanMetin = kayit.kalanBorc;
        if (kalanMetin !== undefined && kalanMetin !== null && String(kalanMetin).trim() !== "") {
            return parseSayi(kalanMetin);
        }
    }
    return 0;
}

/**
 * Belirli bir ay için kredi kartının güncel kalan borcunu döndürür:
 * - O ayda kalanBorc girilmişse onu döndürür.
 * - O ay henüz boşsa önceki aydan devreden kalan borcu döndürür (otomatik devir).
 */
function krediKartiAyKalanBorcu(sablonId, hedefTarih = aktifTarih) {
    const anahtar = ayAnahtari(hedefTarih);
    const kayit = veriler.aylar[anahtar]?.odemeler?.[sablonId] || {};

    const kalanBos = kayit.kalanBorc === undefined || kayit.kalanBorc === null || String(kayit.kalanBorc).trim() === "";
    if (!kalanBos) {
        return parseSayi(kayit.kalanBorc);
    }

    return enSonOncekiKrediKartiBorcu(sablonId, hedefTarih);
}

/**
 * Kalan Borç + Ödeme - Devreden Borç formülüyle o ay yapılan harcamayı hesaplar.
 * İlk ay (devreden borç = 0) ise: Kalan Borç + Ödeme = Toplam Harcama olur.
 */
function krediKartiAyHarcamasi(sablonId, hedefTarih = aktifTarih) {
    const anahtar = ayAnahtari(hedefTarih);
    const kayit = veriler.aylar[anahtar]?.odemeler?.[sablonId] || {};

    const kalanBos = kayit.kalanBorc === undefined || kayit.kalanBorc === null || String(kayit.kalanBorc).trim() === "";
    const odemeBos = kayit.odeme === undefined || kayit.odeme === null || String(kayit.odeme).trim() === "";

    // O ay hiçbir veri girilmediyse yeni harcama 0'dır
    if (kalanBos && odemeBos) return 0;

    const devredenBorc = enSonOncekiKrediKartiBorcu(sablonId, hedefTarih);
    const kalanBorc = krediKartiAyKalanBorcu(sablonId, hedefTarih);
    const buAyOdeme = parseSayi(kayit.odeme);

    return Math.max(0, (kalanBorc + buAyOdeme) - devredenBorc);
}

function krediKartiBilgiMetniOlustur(sablon, hedefTarih = aktifTarih) {
    const devredenBorc = enSonOncekiKrediKartiBorcu(sablon.id, hedefTarih);
    const kalanBorc = krediKartiAyKalanBorcu(sablon.id, hedefTarih);
    const harcama = krediKartiAyHarcamasi(sablon.id, hedefTarih);
    const limitDeger = parseSayi(sablon.limit);

    let parcalar = [];
    if (devredenBorc > 0) {
        parcalar.push(`Devir: ${paraFormatla(devredenBorc)}`);
    }
    if (harcama > 0) {
        parcalar.push(`Bu Ay Harcama: ${paraFormatla(harcama)}`);
    }
    if (limitDeger > 0) {
        const musaitLimit = Math.max(0, limitDeger - kalanBorc);
        parcalar.push(`Limit: ${paraFormatla(limitDeger)} • Müsait: ${paraFormatla(musaitLimit)}`);
    }
    return parcalar.join(" | ");
}


/* =========================================================
   TAKSİT HESAPLAMA MANTIĞI
   ========================================================= */

function taksitliGosterilmeliMi(sablonId, hedefTarih = aktifTarih) {
    const sonuc = giderSablonBilgisiniBul(sablonId);
    if (!sonuc) return true;
    return taksitAktifMi(sonuc.sablon, hedefTarih);
}

/**
 * Ödeme kalemi seçili ayda ana ekranda gösterilsin mi?
 * Pasif + pasifBaslangicAy doluysa: o aydan itibaren gizlenir.
 * Geçmiş aylar (pasif başlangıçtan önce) hâlâ görünür.
 */
function sablonAydaGorunurMu(sablon, hedefTarih = aktifTarih) {
    if (!sablon) return false;
    if (sablon.durum !== "pasif") return true;
    const pasifAy = (sablon.pasifBaslangicAy || "").trim();
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(pasifAy)) return true; // eksik tarih = gizleme
    return ayAnahtari(hedefTarih) < pasifAy;
}

/** Ana ekran listesi: taksit bitişi + aktif/pasif filtresi */
function odemeSablonGosterilmeliMi(sablon, hedefTarih = aktifTarih) {
    if (!sablonAydaGorunurMu(sablon, hedefTarih)) return false;
    if (sablon.tur === "taksitli" && !taksitliGosterilmeliMi(sablon.id, hedefTarih)) return false;
    return true;
}


/* =========================================================
   AKORDEON
   ========================================================= */

function kategoriToggle(baslikEl) {
    const kart = baslikEl.closest(".kategori-karti");
    if (kart) kart.classList.toggle("kapali");
}


/* =========================================================
   ANA EKRAN
   ========================================================= */

function ekraniGuncelle() {
    aktifAyiOlustur();
    const ayBaslikEl = document.getElementById("ayBasligi");
    if (ayBaslikEl) ayBaslikEl.textContent = ayBasligi(aktifTarih);

    gelirleriOlustur();
    yatirimlariOlustur();
    odemeleriOlustur();
    genelToplamiHesapla();
    kalanBorclariGuncelle();
}

function gelirleriOlustur() {
    const alan = document.getElementById("gelirListesi");
    if (!alan) return;
    alan.innerHTML = "";

    const gelirBasliklari = veriler.ayarlar.gelirBasliklari;
    if (gelirBasliklari.length === 0) return;

    gelirBasliklari.forEach(baslik => {
        if (!baslik.sablonlar || baslik.sablonlar.length === 0) return;

        const aktifSablonlar = [...baslik.sablonlar].sort((a, b) => a.adi.localeCompare(b.adi, "tr", { sensitivity: "base" }));
        const toplam = aktifSablonlar.reduce((acc, s) => acc + gelirVerisiniGetir(s.id), 0);

        const kart = document.createElement("section");
        kart.className = "kategori-karti gelir-karti kapali";
        kart.innerHTML = `
            <div class="kategori-baslik" onclick="kategoriToggle(this)">
                <div class="kategori-baslik-isim">${guvenliMetin(baslik.adi)}</div>
                <div class="kategori-baslik-sag">
                    <div class="kategori-toplam" id="gelir-kategori-toplam-${baslik.id}">${paraFormatla(toplam)}</div>
                    <span class="kategori-ok">▼</span>
                </div>
            </div>
            <div class="kategori-icerik" id="gelir-kategori-${baslik.id}"></div>
        `;
        alan.appendChild(kart);

        const satirAlani = kart.querySelector(`#gelir-kategori-${baslik.id}`);
        aktifSablonlar.forEach(sablon => satirAlani.appendChild(gelirSatiriOlustur(sablon)));
    });
}

function gelirSatiriOlustur(sablon) {
    const satir = document.createElement("div");
    satir.className = "kalem-satiri gelir";

    const tutar = gelirVerisiniGetir(sablon.id);
    const gosterim = tutar === 0 ? "" : paraGoster(tutar);

    satir.innerHTML = `
        <div class="kalem-ust">
            <span class="kalem-adi">${guvenliMetin(sablon.adi)} <span class="kalem-etiket">/ Gelir</span></span>
        </div>
        <div class="kalem-alanlari">
            <div class="para-kutu">
                <input type="text" inputmode="decimal" value="${gosterim}" oninput="gelirGuncelle('${sablon.id}', this.value)" placeholder="Bu Ay Gelir" autocomplete="off">
                <span class="birim">₺</span>
            </div>
        </div>
    `;

    const input = satir.querySelector("input");
    if (input) paraKutusuBagla(input);

    return satir;
}

function gelirGuncelle(sablonId, deger) {
    const ay = aktifAyVerisi();
    if (!ay.gelirler) ay.gelirler = {};
    ay.gelirler[sablonId] = deger;
    kaydet();
    genelToplamiHesapla();
    gelirKategoriToplamlariniGuncelle();
}

function gelirKategoriToplamlariniGuncelle() {
    veriler.ayarlar.gelirBasliklari.forEach(baslik => {
        if (!baslik.sablonlar) return;
        const toplam = baslik.sablonlar.reduce((acc, s) => acc + gelirVerisiniGetir(s.id), 0);
        const etiket = document.getElementById(`gelir-kategori-toplam-${baslik.id}`);
        if (etiket) etiket.textContent = paraFormatla(toplam);
    });
}

/* =========================================================
   YATIRIM (KÜMÜLATİF)
   ========================================================= */

function yatirimKumulatifEtiketMetni(sablon) {
    const birim = sablon.birim || "tl";
    const kumulatif = yatirimKumulatifGetir(sablon.id);
    const kisa = birimEtiketKisa(birim);
    const tl = yatirimKumulatifTl(sablon);
    if (birim === "tl") {
        return "Σ " + paraFormatlaIsaretli(kumulatif);
    }
    const miktarMetin = kumulatif === 0
        ? "0"
        : kumulatif.toLocaleString("tr-TR", { maximumFractionDigits: 8 });
    if (kurGetir(yatirimBirimBilgi(birim).kurAnahtar) <= 0) {
        return `Σ ${miktarMetin} ${kisa}`;
    }
    return `Σ ${miktarMetin} ${kisa} ≈ ${paraFormatlaIsaretli(tl)}`;
}

function yatirimlariOlustur() {
    const alan = document.getElementById("yatirimListesi");
    if (!alan) return;
    alan.innerHTML = "";

    const yatirimBasliklari = veriler.ayarlar.yatirimBasliklari || [];
    if (yatirimBasliklari.length === 0) return;

    yatirimBasliklari.forEach(baslik => {
        if (!baslik.sablonlar || baslik.sablonlar.length === 0) return;

        const aktifSablonlar = [...baslik.sablonlar].sort((a, b) => a.adi.localeCompare(b.adi, "tr", { sensitivity: "base" }));
        const toplamTl = aktifSablonlar.reduce((acc, s) => acc + yatirimKumulatifTl(s), 0);

        const kart = document.createElement("section");
        kart.className = "kategori-karti yatirim-karti kapali";
        kart.innerHTML = `
            <div class="kategori-baslik" onclick="kategoriToggle(this)">
                <div class="kategori-baslik-isim">${guvenliMetin(baslik.adi)}</div>
                <div class="kategori-baslik-sag">
                    <div class="kategori-toplam" id="yatirim-kategori-toplam-${baslik.id}">${paraFormatlaIsaretli(toplamTl)}</div>
                    <span class="kategori-ok">▼</span>
                </div>
            </div>
            <div class="kategori-icerik" id="yatirim-kategori-${baslik.id}"></div>
        `;
        alan.appendChild(kart);

        const satirAlani = kart.querySelector(`#yatirim-kategori-${baslik.id}`);
        aktifSablonlar.forEach(sablon => satirAlani.appendChild(yatirimSatiriOlustur(sablon)));
    });
}

function yatirimSatiriOlustur(sablon) {
    const satir = document.createElement("div");
    satir.className = "kalem-satiri yatirim";

    const birim = sablon.birim || "tl";
    const ayTutari = yatirimVerisiniGetir(sablon.id);
    const gosterim = ayTutari === 0 ? "" : paraGosterIsaretli(ayTutari);
    const birimKisa = birimEtiketKisa(birim);
    const birimUzun = birimEtiketUzun(birim);

    satir.innerHTML = `
        <div class="kalem-ust">
            <span class="kalem-adi">${guvenliMetin(sablon.adi)} <span class="kalem-etiket">/ ${guvenliMetin(birimUzun)}</span></span>
        </div>
        <div class="kalem-alanlari">
            <div class="para-kutu">
                <input type="text" inputmode="decimal" value="${gosterim}" oninput="yatirimGuncelle('${sablon.id}', this.value)" placeholder="Bu Ay (+/−)" autocomplete="off">
                <span class="birim">${guvenliMetin(birimKisa)}</span>
            </div>
            <div class="yatirim-toplam-etiket" id="yatirim-kumulatif-${sablon.id}">${yatirimKumulatifEtiketMetni(sablon)}</div>
        </div>
    `;

    const input = satir.querySelector("input");
    if (input) paraKutusuBaglaYatirim(input);

    return satir;
}

function yatirimGuncelle(sablonId, deger) {
    const ay = aktifAyVerisi();
    if (!ay.yatirimlar) ay.yatirimlar = {};
    ay.yatirimlar[sablonId] = deger;
    kaydet();

    let sablon = null;
    (veriler.ayarlar.yatirimBasliklari || []).forEach(b => {
        const s = (b.sablonlar || []).find(x => x.id === sablonId);
        if (s) sablon = s;
    });

    const etiket = document.getElementById(`yatirim-kumulatif-${sablonId}`);
    if (etiket && sablon) etiket.textContent = yatirimKumulatifEtiketMetni(sablon);

    yatirimKategoriToplamlariniGuncelle();
}

function yatirimKategoriToplamlariniGuncelle() {
    (veriler.ayarlar.yatirimBasliklari || []).forEach(baslik => {
        if (!baslik.sablonlar) return;
        const toplamTl = baslik.sablonlar.reduce((acc, s) => acc + yatirimKumulatifTl(s), 0);
        const etiket = document.getElementById(`yatirim-kategori-toplam-${baslik.id}`);
        if (etiket) etiket.textContent = paraFormatlaIsaretli(toplamTl);
    });
}

/** Yatırım kutuları için: negatif girişe izin veren para kutusu bağlayıcısı. */
function paraKutusuBaglaYatirim(inputEl) {
    if (!inputEl || inputEl.dataset.paraBagli) return;
    inputEl.dataset.paraBagli = "1";
    inputEl.setAttribute("enterkeyhint", "done");

    const enterIsle = (e) => {
        if (e.key !== "Enter" && e.keyCode !== 13) return;
        e.preventDefault();
        inputEl.dispatchEvent(new Event("input", { bubbles: true }));
        const s = parseSayiIsaretli(inputEl.value);
        inputEl.value = s === 0 ? "" : paraGosterIsaretli(s);
        if (kaydet()) {
            kaydedildiGoster("Kaydedildi ✓");
        }
        sonrakiKutuyaGec(inputEl);
    };

    inputEl.addEventListener("keydown", enterIsle);

    inputEl.addEventListener("focus", () => {
        const ham = paraHamIsaretli(inputEl.value);
        inputEl.value = ham;
        setTimeout(() => {
            try { inputEl.setSelectionRange(inputEl.value.length, inputEl.value.length); } catch (_) {}
        }, 0);
    });

    inputEl.addEventListener("blur", () => {
        const s = parseSayiIsaretli(inputEl.value);
        inputEl.value = s === 0 ? "" : paraGosterIsaretli(s);
    });
}

function odemeleriOlustur() {
    const alan = document.getElementById("odemeListesi");
    if (!alan) return;
    alan.innerHTML = "";

    const basliklar = veriler.ayarlar.basliklar;
    const yatirimVar = (veriler.ayarlar.yatirimBasliklari || []).length > 0;
    if (basliklar.length === 0 && veriler.ayarlar.gelirBasliklari.length === 0 && !yatirimVar) {
        alan.innerHTML = `<div class="bos-mesaj">Henüz başlık yok. Ayarlar bölümünden gelir, yatırım ve ödeme başlıkları oluşturun.</div>`;
        return;
    }

    basliklar.forEach(baslik => {
        if (!baslik.sablonlar || baslik.sablonlar.length === 0) return;

        const aktifSablonlar = baslik.sablonlar
            .filter(s => odemeSablonGosterilmeliMi(s))
            .sort((a, b) => a.adi.localeCompare(b.adi, "tr", { sensitivity: "base" }));

        if (aktifSablonlar.length === 0) return;

        const toplam = aktifSablonlar.reduce((acc, s) => acc + odemeTutariGetir(s.id), 0);

        const kart = document.createElement("section");
        kart.className = "kategori-karti gider-karti kapali";
        kart.innerHTML = `
            <div class="kategori-baslik" onclick="kategoriToggle(this)">
                <div class="kategori-baslik-isim">${guvenliMetin(baslik.adi)}</div>
                <div class="kategori-baslik-sag">
                    <div class="kategori-toplam" id="kategori-toplam-${baslik.id}">${paraFormatla(toplam)}</div>
                    <span class="kategori-ok">▼</span>
                </div>
            </div>
            <div class="kategori-icerik" id="kategori-${baslik.id}"></div>
        `;
        alan.appendChild(kart);

        const satirAlani = kart.querySelector(`#kategori-${baslik.id}`);
        aktifSablonlar.forEach(sablon => satirAlani.appendChild(odemeSatiriOlustur(sablon)));
    });
}

function odemeSatiriOlustur(sablon) {
    const satir = document.createElement("div");
    satir.className = "kalem-satiri gider";

    const odeme = odemeVerisiniGetir(sablon.id);

    const goster = (d) => {
        const s = parseSayi(d);
        return s === 0 ? "" : paraGoster(s);
    };

    let alanlar = "";
    let ustEk = "";

    if (sablon.tur === "normal") {
        alanlar = `
            <div class="para-kutu">
                <input type="text" inputmode="decimal" value="${goster(odeme.odeme)}" oninput="odemeGuncelle('${sablon.id}', 'odeme', this.value)" placeholder="Bu Ay Ödeme" autocomplete="off">
                <span class="birim">₺</span>
            </div>`;
    } else if (sablon.tur === "taksitli") {
        const hedefAnahtar = ayAnahtari(aktifTarih);
        let yapilanOdemeSayisi = 0;
        for (const anahtar in veriler.aylar) {
            if (anahtar > hedefAnahtar) continue;
            const aVeri = veriler.aylar[anahtar];
            if (parseSayi(aVeri?.odemeler?.[sablon.id]?.odeme) > 0) {
                yapilanOdemeSayisi++;
            }
        }

        let kalanTaksitGosterge = (sablon.toplamTaksitSayisi || 0) - yapilanOdemeSayisi;
        if (kalanTaksitGosterge < 0) kalanTaksitGosterge = 0;

        const kalanNetBorc = kalanBorcHesapla(sablon);

        let etiketBilgi = `Kalan Taksit: <input type="text" id="taksit-input-${sablon.id}" value="${kalanTaksitGosterge}" style="width:40px; text-align:center; border:none; background:transparent; font-weight:bold; color:inherit;" readonly>`;
        if (kalanTaksitGosterge === 0 && kalanNetBorc > 0) {
            etiketBilgi = `<span style="color:var(--gider); font-weight:bold;">Taksit bitti ama ${paraFormatla(kalanNetBorc)} borç var!</span>`;
        } else if (kalanNetBorc <= 0) {
            etiketBilgi = `<span style="color:var(--gelir); font-weight:bold;">Borç Bitti 🎉</span>`;
        }

        alanlar = `
            <div class="para-kutu">
                <input type="text" inputmode="decimal" value="${goster(odeme.odeme)}" oninput="odemeGuncelle('${sablon.id}', 'odeme', this.value)" placeholder="Örn: ${sablon.taksitTutari || 0}" autocomplete="off">
                <span class="birim">₺</span>
            </div>
            <div class="para-kutu taksit-kutu">
                <span>${etiketBilgi}</span>
            </div>`;
    } else if (sablon.tur === "kredikarti") {
        const kalanBorcGoster = krediKartiAyKalanBorcu(sablon.id, aktifTarih);
        const bilgiMetni = krediKartiBilgiMetniOlustur(sablon, aktifTarih);

        ustEk = `<div class="kk-ozet-bilgi ${bilgiMetni ? "" : "gizli"}" id="kk-bilgi-${sablon.id}">${bilgiMetni}</div>`;

        alanlar = `
            <div class="para-kutu" title="Bu ay ödenen tutar">
                <input type="text" inputmode="decimal" value="${goster(odeme.odeme)}" oninput="odemeGuncelle('${sablon.id}', 'odeme', this.value)" placeholder="Bu Ay Ödeme" autocomplete="off">
                <span class="birim">₺</span>
            </div>
            <div class="para-kutu" title="Ekstredeki kalan borç">
                <input type="text" id="kk-kalan-${sablon.id}" inputmode="decimal" value="${goster(kalanBorcGoster)}" oninput="odemeGuncelle('${sablon.id}', 'kalanBorc', this.value)" placeholder="Kalan Borç" autocomplete="off">
                <span class="birim">₺</span>
            </div>`;
    }

    satir.innerHTML = `
        <div class="kalem-ust">
            <span class="kalem-adi">${guvenliMetin(sablon.adi)} <span class="kalem-etiket">/ ${sablonTuruAdi(sablon.tur)}</span></span>
        </div>
        ${ustEk}
        <div class="kalem-alanlari">${alanlar}</div>
    `;

    satir.querySelectorAll("input[inputmode='decimal']").forEach(inp => paraKutusuBagla(inp));

    return satir;
}

function taksitAktifMi(sablon, tarih = aktifTarih) {
    if (sablon.tur !== "taksitli") return true;
    if (!sablon.baslangicAy || !sablon.toplamTaksitSayisi) return true;

    const [yil, ay] = sablon.baslangicAy.split("-").map(Number);
    const baslangicZaman = new Date(yil, ay - 1, 1);
    const hedefZaman = new Date(tarih.getFullYear(), tarih.getMonth(), 1);

    const ayFarki = (hedefZaman.getFullYear() - baslangicZaman.getFullYear()) * 12 + (hedefZaman.getMonth() - baslangicZaman.getMonth());

    if (ayFarki < 0) return false;

    if (ayFarki >= sablon.toplamTaksitSayisi) {
        let kalanNetBorc = kalanBorcHesapla(sablon, tarih);
        if (kalanNetBorc <= 0) return false;
    }

    return true;
}

function odemeGuncelle(sablonId, alan, deger) {
    const ay = aktifAyVerisi();
    if (!ay.odemeler[sablonId]) ay.odemeler[sablonId] = {};

    ay.odemeler[sablonId][alan] = deger;

    const sablonBilgi = giderSablonBilgisiniBul(sablonId);
    const sablon = sablonBilgi ? sablonBilgi.sablon : null;

    if (sablon && sablon.tur === "kredikarti") {
        // Eğer kullanıcı sadece "Ödeme" girdi ama "Kalan Borç" henüz kayda yazılmadıysa,
        // devreden borcu mevcut aya temel alıp ödemeyi otomatik düşelim.
        if (alan === "odeme") {
            const kalanBos = ay.odemeler[sablonId].kalanBorc === undefined
                || ay.odemeler[sablonId].kalanBorc === null
                || String(ay.odemeler[sablonId].kalanBorc).trim() === "";

            if (kalanBos) {
                const devreden = enSonOncekiKrediKartiBorcu(sablonId, aktifTarih);
                if (devreden > 0) {
                    const otomatikKalan = Math.max(0, devreden - parseSayi(deger));
                    ay.odemeler[sablonId].kalanBorc = otomatikKalan;
                    ay.odemeler[sablonId].otomatikDevirDusuldu = true;
                    const kalanInput = document.getElementById(`kk-kalan-${sablonId}`);
                    if (kalanInput && document.activeElement !== kalanInput) {
                        kalanInput.value = otomatikKalan === 0 ? "" : paraGoster(otomatikKalan);
                    }
                }
            } else if (ay.odemeler[sablonId].otomatikDevirDusuldu) {
                const devreden = enSonOncekiKrediKartiBorcu(sablonId, aktifTarih);
                const otomatikKalan = Math.max(0, devreden - parseSayi(deger));
                ay.odemeler[sablonId].kalanBorc = otomatikKalan;
                const kalanInput = document.getElementById(`kk-kalan-${sablonId}`);
                if (kalanInput && document.activeElement !== kalanInput) {
                    kalanInput.value = otomatikKalan === 0 ? "" : paraGoster(otomatikKalan);
                }
            }
        } else if (alan === "kalanBorc") {
            // Kullanıcı kalan borcu kendisi yazdıysa otomatik devir düşüm bayrağını kaldır
            delete ay.odemeler[sablonId].otomatikDevirDusuldu;
        }

        // Devir / Bu Ay Harcama / Limit / Müsait Limit bilgisini canlı güncelle
        const bilgiEl = document.getElementById(`kk-bilgi-${sablonId}`);
        if (bilgiEl) {
            const metin = krediKartiBilgiMetniOlustur(sablon, aktifTarih);
            bilgiEl.textContent = metin;
            bilgiEl.classList.toggle("gizli", !metin);
        }
    }

    if (alan === "odeme" && sablon && sablon.tur === "taksitli") {
        const hedefAnahtar = ayAnahtari(aktifTarih);
        let yapilanOdemeSayisi = 0;
        for (const anahtar in veriler.aylar) {
            if (anahtar > hedefAnahtar) continue;
            const aVeri = veriler.aylar[anahtar];
            if (aVeri?.odemeler?.[sablonId]?.odeme !== undefined && String(aVeri.odemeler[sablonId].odeme).trim() !== "" && parseSayi(aVeri.odemeler[sablonId].odeme) > 0) {
                yapilanOdemeSayisi++;
            }
        }

        let toplamTaksit = Number(sablon.toplamTaksitSayisi) || 0;
        let kalanTaksit = toplamTaksit - yapilanOdemeSayisi;
        if (kalanTaksit < 0) kalanTaksit = 0;

        ay.odemeler[sablonId].kalanTaksit = kalanTaksit;

        const taksitInput = document.getElementById(`taksit-input-${sablonId}`);
        if (taksitInput) {
            taksitInput.value = kalanTaksit;
        }
    }

    kaydet();
    genelToplamiHesapla();
    kalanBorclariGuncelle();
    kategoriToplamlariniGuncelle();
}

function kategoriToplamlariniGuncelle() {
    veriler.ayarlar.basliklar.forEach(baslik => {
        if (!baslik.sablonlar) return;
        const aktifSablonlar = baslik.sablonlar.filter(s => odemeSablonGosterilmeliMi(s));
        const toplam = aktifSablonlar.reduce((acc, s) => acc + odemeTutariGetir(s.id), 0);
        const etiket = document.getElementById(`kategori-toplam-${baslik.id}`);
        if (etiket) etiket.textContent = paraFormatla(toplam);
    });
}

function genelToplamiHesapla() {
    let toplamGelir = 0;
    veriler.ayarlar.gelirBasliklari.forEach(b => {
        (b.sablonlar || []).forEach(s => { toplamGelir += gelirVerisiniGetir(s.id); });
    });

    let toplamGider = 0;
    veriler.ayarlar.basliklar.forEach(b => {
        (b.sablonlar || []).forEach(s => {
            if (!odemeSablonGosterilmeliMi(s)) return;
            toplamGider += odemeTutariGetir(s.id);
        });
    });

    const netBakiye = toplamGelir - toplamGider;
    const netRenk = netBakiye > 0 ? "var(--gelir)" : (netBakiye < 0 ? "var(--gider)" : "var(--toplam-text)");
    const genelToplamEl = document.getElementById("genelToplam");
    if (genelToplamEl) {
        genelToplamEl.innerHTML = `
            <div class="ozet-satir gelir-satir"><span>Gelir</span><span>${paraFormatla(toplamGelir)}</span></div>
            <div class="ozet-satir gider-satir"><span>Gider</span><span>${paraFormatla(toplamGider)}</span></div>
            <div class="ozet-satir net-satir" style="color:${netRenk}"><span>Net</span><span>${paraFormatlaIsaretli(netBakiye)}</span></div>
        `;
    }
}

function kalanBorcHesapla(sablon, hedefTarih = aktifTarih) {
    if (sablon.tur === "taksitli") {
        const toplamBorc = sablon.toplamBaslangicBorcu || (sablon.taksitTutari * sablon.toplamTaksitSayisi);
        const hedefAnahtar = ayAnahtari(hedefTarih);

        let yapilanToplamOdeme = 0;
        for (const anahtar in veriler.aylar) {
            if (anahtar > hedefAnahtar) continue;
            const ayVerisi = veriler.aylar[anahtar];
            if (ayVerisi && ayVerisi.odemeler && ayVerisi.odemeler[sablon.id]) {
                yapilanToplamOdeme += parseSayi(ayVerisi.odemeler[sablon.id].odeme);
            }
        }

        const kalanNetBorc = toplamBorc - yapilanToplamOdeme;
        return kalanNetBorc > 0 ? kalanNetBorc : 0;
    }

    if (sablon.tur === "kredikarti") {
        return krediKartiAyKalanBorcu(sablon.id, hedefTarih);
    }
    return 0;
}

function kalanBorclariGuncelle() {
    const alan = document.getElementById("kalanBorclarListesi");
    if (!alan) return;
    alan.innerHTML = "";
    let toplam = 0;
    let borcVar = false;

    veriler.ayarlar.basliklar.forEach(b => {
        const siraliSablonlar = [...(b.sablonlar || [])].sort((a, b) => a.adi.localeCompare(b.adi, "tr", { sensitivity: "base" }));
        siraliSablonlar.forEach(s => {
            if (!odemeSablonGosterilmeliMi(s)) return;
            const borc = kalanBorcHesapla(s);
            if (borc > 0) {
                borcVar = true;
                toplam += borc;
                const satir = document.createElement("div");
                satir.className = "borc-satiri";
                satir.innerHTML = `<span class="borc-adi">${guvenliMetin(s.adi)}</span><strong class="borc-miktari">${paraFormatla(borc)}</strong>`;
                alan.appendChild(satir);
            }
        });
    });

    if (!borcVar) {
        alan.innerHTML = `<div class="bos-mesaj">Kayıtlı kalan borç bulunmuyor.</div>`;
    }
    const toplamKalanBorcEl = document.getElementById("toplamKalanBorc");
    if (toplamKalanBorcEl) toplamKalanBorcEl.textContent = paraFormatla(toplam);
}


/* =========================================================
   AY DEĞİŞTİRME
   ========================================================= */

function sonrakiAyaGit() {
    aktifTarih.setDate(1);
    aktifTarih.setMonth(aktifTarih.getMonth() + 1);
    localStorage.setItem("aktifTarihAnahtar", ayAnahtari(aktifTarih));
    ekraniGuncelle();
}

function oncekiAyaGit() {
    aktifTarih.setDate(1);
    aktifTarih.setMonth(aktifTarih.getMonth() - 1);
    localStorage.setItem("aktifTarihAnahtar", ayAnahtari(aktifTarih));
    ekraniGuncelle();
}

function buAyaGit() {
    aktifTarih = new Date();
    localStorage.setItem("aktifTarihAnahtar", ayAnahtari(aktifTarih));
    ozetYili = aktifTarih.getFullYear();
    aktifAyiOlustur();
    ekraniGuncelle();
}


/* =========================================================
   AYARLAR VE BAŞLIK YÖNETİMİ
   ========================================================= */

function ayarlariGuncelle() {
    const alan = document.getElementById("basliklarListesi");
    if (!alan) return;
    alan.innerHTML = "";

    const gelirBasliklari = veriler.ayarlar.gelirBasliklari;
    const yatirimBasliklari = veriler.ayarlar.yatirimBasliklari || [];
    const giderBasliklari = veriler.ayarlar.basliklar;

    let html = `
        <div class="grup-baslik">
            <h3 class="gelir-h">Gelir Başlıkları</h3>
            <button class="mini-ekle gelir-bg" onclick="gelirBaslikEkle()" aria-label="Gelir başlığı ekle">＋</button>
        </div>
    `;

    if (gelirBasliklari.length === 0) {
        html += `<div class="bos-mesaj gelir">Henüz gelir başlığı oluşturulmadı.</div>`;
    } else {
        gelirBasliklari.forEach(b => {
            const sayi = b.sablonlar ? b.sablonlar.length : 0;
            html += `
                <div class="baslik-satiri gelir">
                    <div class="baslik-bilgi">
                        <div class="baslik-adi">${guvenliMetin(b.adi)}</div>
                        <div class="baslik-sablon-sayisi">${sayi} gelir kalemi</div>
                    </div>
                    <div class="satir-butonlari">
                        <button class="kucuk-btn" onclick="gelirSablonSayfasiniAc('${b.id}')" aria-label="Kalemleri yönet">⚙</button>
                        <button class="kucuk-btn" onclick="gelirBaslikDuzenle('${b.id}')" aria-label="Düzenle">✎</button>
                        <button class="kucuk-btn sil" onclick="gelirBaslikSil('${b.id}')" aria-label="Sil">🗑</button>
                    </div>
                </div>
            `;
        });
    }

    html += `
        <div class="grup-baslik" style="margin-top:20px;">
            <h3 class="yatirim-h">Yatırım Başlıkları</h3>
            <button class="mini-ekle yatirim-bg" onclick="yatirimBaslikEkle()" aria-label="Yatırım başlığı ekle">＋</button>
        </div>
    `;

    if (yatirimBasliklari.length === 0) {
        html += `<div class="bos-mesaj yatirim">Henüz yatırım başlığı oluşturulmadı.</div>`;
    } else {
        yatirimBasliklari.forEach(b => {
            const sayi = b.sablonlar ? b.sablonlar.length : 0;
            html += `
                <div class="baslik-satiri yatirim">
                    <div class="baslik-bilgi">
                        <div class="baslik-adi">${guvenliMetin(b.adi)}</div>
                        <div class="baslik-sablon-sayisi">${sayi} yatırım kalemi</div>
                    </div>
                    <div class="satir-butonlari">
                        <button class="kucuk-btn" onclick="yatirimSablonSayfasiniAc('${b.id}')" aria-label="Kalemleri yönet">⚙</button>
                        <button class="kucuk-btn" onclick="yatirimBaslikDuzenle('${b.id}')" aria-label="Düzenle">✎</button>
                        <button class="kucuk-btn sil" onclick="yatirimBaslikSil('${b.id}')" aria-label="Sil">🗑</button>
                    </div>
                </div>
            `;
        });
    }

    html += `
        <div class="grup-baslik" style="margin-top:20px;">
            <h3 class="gider-h">Gider Başlıkları</h3>
            <button class="mini-ekle gider-bg" onclick="baslikEkle()" aria-label="Gider başlığı ekle">＋</button>
        </div>
    `;

    if (giderBasliklari.length === 0) {
        html += `<div class="bos-mesaj gider">Henüz ödeme başlığı bulunmuyor.</div>`;
    } else {
        giderBasliklari.forEach(b => {
            const sayi = b.sablonlar ? b.sablonlar.length : 0;
            html += `
                <div class="baslik-satiri gider">
                    <div class="baslik-bilgi">
                        <div class="baslik-adi">${guvenliMetin(b.adi)}</div>
                        <div class="baslik-sablon-sayisi">${sayi} ödeme kalemi</div>
                    </div>
                    <div class="satir-butonlari">
                        <button class="kucuk-btn" onclick="sablonSayfasiniAc('${b.id}')" aria-label="Kalemleri yönet">⚙</button>
                        <button class="kucuk-btn" onclick="baslikDuzenle('${b.id}')" aria-label="Düzenle">✎</button>
                        <button class="kucuk-btn sil" onclick="baslikSil('${b.id}')" aria-label="Sil">🗑</button>
                    </div>
                </div>
            `;
        });
    }

    alan.innerHTML = html;
    kurFormunuDoldur();
}

/* =========================================================
   YATIRIM KURLARI
   ========================================================= */

function kurFormunuDoldur() {
    const k = veriler.ayarlar.kurlar || {};
    const map = {
        kurUsdInput: k.usd,
        kurEurInput: k.eur,
        kurAltinInput: k.altin,
        kurCeyrekInput: k.ceyrek,
        kurGumusInput: k.gumus,
        kurBtcInput: k.btc
    };
    Object.entries(map).forEach(([id, deger]) => {
        const el = document.getElementById(id);
        if (!el) return;
        const s = parseSayiIsaretli(deger);
        el.value = s > 0 ? paraGosterIsaretli(s) : "";
    });

    const bilgi = document.getElementById("kurGuncellemeBilgi");
    if (bilgi) {
        if (k.guncelleme) {
            try {
                const t = new Date(k.guncelleme);
                bilgi.textContent = "Son güncelleme: " + t.toLocaleString("tr-TR");
            } catch (_) {
                bilgi.textContent = "Son güncelleme kaydı var";
            }
        } else {
            bilgi.textContent = "Henüz kur çekilmedi — elle girebilirsiniz";
        }
    }
}

function kurElleGuncelle(anahtar, deger) {
    if (!veriler.ayarlar.kurlar) {
        veriler.ayarlar.kurlar = { usd: 0, eur: 0, altin: 0, ceyrek: 0, gumus: 0, btc: 0, guncelleme: null };
    }
    veriler.ayarlar.kurlar[anahtar] = parseSayiIsaretli(deger);
    kaydet();
}

async function kurlariCek() {
    if (kurCekiliyor) return;
    kurCekiliyor = true;
    const btn = document.getElementById("kurGuncelleBtn");
    const bilgi = document.getElementById("kurGuncellemeBilgi");
    if (btn) {
        btn.disabled = true;
        btn.textContent = "Çekiliyor…";
    }
    if (bilgi) bilgi.textContent = "Kurlar alınıyor…";

    try {
        const [trSonuc, btcSonuc] = await Promise.allSettled([
            fetch("https://cdn.jsdelivr.net/gh/MehmetAkgul/currency-api-tr@main/v1/currencies/try-full.json", { cache: "no-store" }).then(r => {
                if (!r.ok) throw new Error("TR API " + r.status);
                return r.json();
            }),
            fetch("https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=try", { cache: "no-store" }).then(r => {
                if (!r.ok) throw new Error("BTC API " + r.status);
                return r.json();
            })
        ]);

        if (!veriler.ayarlar.kurlar) {
            veriler.ayarlar.kurlar = { usd: 0, eur: 0, altin: 0, ceyrek: 0, gumus: 0, btc: 0, guncelleme: null };
        }
        const k = veriler.ayarlar.kurlar;
        let basarili = 0;

        if (trSonuc.status === "fulfilled" && trSonuc.value && trSonuc.value.try) {
            const t = trSonuc.value.try;
            if (t.usd) {
                const v = parseSayiIsaretli(t.usd.ask || t.usd.bid);
                if (v > 0) { k.usd = v; basarili++; }
            }
            if (t.eur) {
                const v = parseSayiIsaretli(t.eur.ask || t.eur.bid);
                if (v > 0) { k.eur = v; basarili++; }
            }
            if (t.xau_gram) {
                const v = parseSayiIsaretli(t.xau_gram.ask || t.xau_gram.bid);
                if (v > 0) { k.altin = v; basarili++; }
            }
            if (t.xau_ceyrek) {
                const v = parseSayiIsaretli(t.xau_ceyrek.ask || t.xau_ceyrek.bid);
                if (v > 0) { k.ceyrek = v; basarili++; }
            }
            if (t.xag_gram) {
                const v = parseSayiIsaretli(t.xag_gram.ask || t.xag_gram.bid);
                if (v > 0) { k.gumus = v; basarili++; }
            }
        }

        if (btcSonuc.status === "fulfilled" && btcSonuc.value && btcSonuc.value.bitcoin) {
            const v = parseSayiIsaretli(btcSonuc.value.bitcoin.try);
            if (v > 0) { k.btc = v; basarili++; }
        }

        if (basarili === 0) {
            throw new Error("Hiçbir kur alınamadı");
        }

        k.guncelleme = new Date().toISOString();
        kaydet();
        kurFormunuDoldur();
        kaydedildiGoster(`${basarili} kur güncellendi ✓`);
        if (bilgi) bilgi.textContent = "Son güncelleme: " + new Date().toLocaleString("tr-TR");
    } catch (hata) {
        console.error("Kur çekilemedi:", hata);
        kaydedildiGoster("Kurlar alınamadı. Elle girebilirsiniz.", true);
        if (bilgi) bilgi.textContent = "Çekim başarısız — mevcut değerler kullanılıyor";
    } finally {
        kurCekiliyor = false;
        if (btn) {
            btn.disabled = false;
            btn.textContent = "Kurları Güncelle";
        }
    }
}

function gelirBaslikEkle() {
    gosterOzelPrompt("Yeni Gelir Başlığı:", "", (ad) => {
        if (!ad || !ad.trim()) return;
        veriler.ayarlar.gelirBasliklari.push({ id: benzersizId(), adi: ad.trim(), sablonlar: [] });
        kaydet();
        ayarlariGuncelle();
    });
}

function gelirBaslikDuzenle(id) {
    const baslik = gelirBaslikBul(id);
    if (!baslik) return;
    gosterOzelPrompt("Gelir başlık adını değiştirin:", baslik.adi, (yeniAd) => {
        if (!yeniAd || !yeniAd.trim()) return;
        baslik.adi = yeniAd.trim();
        kaydet();
        ayarlariGuncelle();
    });
}

function gelirBaslikSil(id) {
    const baslik = gelirBaslikBul(id);
    if (!baslik) return;
    if (!confirm(`"${baslik.adi}" gelir başlığını ve içindeki tüm kalemleri silmek istediğinize emin misiniz?`)) return;
    veriler.ayarlar.gelirBasliklari = veriler.ayarlar.gelirBasliklari.filter(b => b.id !== id);
    if (aktifGelirBaslikId === id) aktifGelirBaslikId = null;
    kaydet();
    ayarlariGuncelle();
}

function yatirimBaslikEkle() {
    gosterOzelPrompt("Yeni Yatırım Başlığı:", "", (ad) => {
        if (!ad || !ad.trim()) return;
        if (!veriler.ayarlar.yatirimBasliklari) veriler.ayarlar.yatirimBasliklari = [];
        veriler.ayarlar.yatirimBasliklari.push({ id: benzersizId(), adi: ad.trim(), sablonlar: [] });
        kaydet();
        ayarlariGuncelle();
    });
}

function yatirimBaslikDuzenle(id) {
    const baslik = yatirimBaslikBul(id);
    if (!baslik) return;
    gosterOzelPrompt("Yatırım başlık adını değiştirin:", baslik.adi, (yeniAd) => {
        if (!yeniAd || !yeniAd.trim()) return;
        baslik.adi = yeniAd.trim();
        kaydet();
        ayarlariGuncelle();
    });
}

function yatirimBaslikSil(id) {
    const baslik = yatirimBaslikBul(id);
    if (!baslik) return;
    if (!confirm(`"${baslik.adi}" yatırım başlığını ve içindeki tüm kalemleri silmek istediğinize emin misiniz?`)) return;
    veriler.ayarlar.yatirimBasliklari = (veriler.ayarlar.yatirimBasliklari || []).filter(b => b.id !== id);
    if (aktifYatirimBaslikId === id) aktifYatirimBaslikId = null;
    kaydet();
    ayarlariGuncelle();
}

function baslikEkle() {
    gosterOzelPrompt("Yeni Gider Başlığı:", "", (ad) => {
        if (!ad || !ad.trim()) return;
        veriler.ayarlar.basliklar.push({ id: benzersizId(), adi: ad.trim(), sablonlar: [] });
        kaydet();
        ayarlariGuncelle();
    });
}

function baslikDuzenle(id) {
    const baslik = baslikBul(id);
    if (!baslik) return;
    gosterOzelPrompt("Başlık adını değiştirin:", baslik.adi, (yeniAd) => {
        if (!yeniAd || !yeniAd.trim()) return;
        baslik.adi = yeniAd.trim();
        kaydet();
        ayarlariGuncelle();
    });
}

function baslikSil(id) {
    const baslik = baslikBul(id);
    if (!baslik) return;
    if (!confirm(`"${baslik.adi}" başlığını ve içindeki tüm kalemleri silmek istediğinize emin misiniz?`)) return;
    veriler.ayarlar.basliklar = veriler.ayarlar.basliklar.filter(b => b.id !== id);
    if (aktifBaslikId === id) aktifBaslikId = null;
    kaydet();
    ayarlariGuncelle();
}


/* =========================================================
   GİDER ŞABLON YÖNETİMİ
   ========================================================= */

function sablonSayfasiniAc(baslikId) {
    const baslik = baslikBul(baslikId);
    if (!baslik) return;
    aktifBaslikId = baslikId;
    localStorage.setItem("aktifBaslikId", baslikId);
    sayfaDegistir("sablonlar", { baslikId });
}

function sablonlariGuncelle() {
    const alan = document.getElementById("sablonlarListesi");
    if (!alan) return;
    alan.innerHTML = "";
    const baslik = baslikBul(aktifBaslikId);
    if (!baslik || !baslik.sablonlar || baslik.sablonlar.length === 0) {
        alan.innerHTML = `<div class="bos-mesaj">Henüz ödeme kalemi oluşturulmadı.<br>＋ düğmesine basarak ekleyebilirsiniz.</div>`;
        return;
    }

    const siraliSablonlar = [...baslik.sablonlar].sort((a, b) => a.adi.localeCompare(b.adi, "tr", { sensitivity: "base" }));
    siraliSablonlar.forEach(s => {
        const pasif = s.durum === "pasif";
        const durumMetin = pasif
            ? `Pasif${s.pasifBaslangicAy ? " · " + s.pasifBaslangicAy + "’dan itibaren" : ""}`
            : "Aktif";
        const satir = document.createElement("div");
        satir.className = "sablon-satiri" + (pasif ? " sablon-pasif" : "");
        satir.innerHTML = `
            <div class="baslik-bilgi">
                <div class="sablon-adi">${guvenliMetin(s.adi)}</div>
                <div class="sablon-turu">${sablonTuruAdi(s.tur)} · <span class="sablon-durum ${pasif ? "pasif" : "aktif"}">${durumMetin}</span></div>
            </div>
            <div class="satir-butonlari">
                <button class="kucuk-btn" onclick="sablonDuzenle('${s.id}')" aria-label="Düzenle">✎</button>
                <button class="kucuk-btn sil" onclick="sablonSil('${s.id}')" aria-label="Sil">🗑</button>
            </div>
        `;
        alan.appendChild(satir);
    });
}

function sablonTuruDegisti() {
    const turEl = document.getElementById("sablonTuruInput");
    const tur = turEl ? turEl.value : "normal";

    const taksitAlan = document.getElementById("taksitAlanlari");
    const krediAlan = document.getElementById("krediAlanlari");
    const normalBilgi = document.getElementById("normalBilgi");

    if (taksitAlan) taksitAlan.classList.toggle("gizli", tur !== "taksitli");
    if (krediAlan) krediAlan.classList.toggle("gizli", tur !== "kredikarti");
    if (normalBilgi) normalBilgi.classList.toggle("gizli", tur !== "normal");
}

function sablonDurumDegisti() {
    const durumEl = document.getElementById("sablonDurumInput");
    const pasif = durumEl && durumEl.value === "pasif";
    const pasifAlan = document.getElementById("pasifAyAlanlari");
    if (pasifAlan) pasifAlan.classList.toggle("gizli", !pasif);
    if (pasif) {
        const pasifAy = document.getElementById("pasifBaslangicAyInput");
        if (pasifAy && !pasifAy.value.trim()) pasifAy.value = ayAnahtari(aktifTarih);
    }
}

function sablonFormTemizle() {
    const adi = document.getElementById("sablonAdiInput");
    const tur = document.getElementById("sablonTuruInput");
    const baslangic = document.getElementById("taksitBaslangicAy");
    const tutar = document.getElementById("taksitTutariInput");
    const sayi = document.getElementById("taksitSayisiInput");
    const limit = document.getElementById("krediLimitInput");
    const durum = document.getElementById("sablonDurumInput");
    const pasifAy = document.getElementById("pasifBaslangicAyInput");

    if (adi) adi.value = "";
    if (tur) tur.value = "normal";
    if (baslangic) baslangic.value = ayAnahtari(aktifTarih);
    if (tutar) tutar.value = "";
    if (sayi) sayi.value = "";
    if (limit) limit.value = "";
    if (durum) durum.value = "aktif";
    if (pasifAy) pasifAy.value = "";
    sablonTuruDegisti();
    sablonDurumDegisti();
}

function sablonEkle() {
    duzenlenenSablonId = null;
    sablonFormTemizle();
    sayfaDegistir("sablon-duzenle");
}

function sablonDuzenle(sablonId) {
    const baslik = baslikBul(aktifBaslikId);
    if (!baslik) return;
    const sablon = baslik.sablonlar.find(s => s.id === sablonId);
    if (!sablon) return;

    duzenlenenSablonId = sablonId;

    const adi = document.getElementById("sablonAdiInput");
    const tur = document.getElementById("sablonTuruInput");
    const baslangic = document.getElementById("taksitBaslangicAy");
    const tutar = document.getElementById("taksitTutariInput");
    const sayi = document.getElementById("taksitSayisiInput");
    const limit = document.getElementById("krediLimitInput");
    const durum = document.getElementById("sablonDurumInput");
    const pasifAy = document.getElementById("pasifBaslangicAyInput");

    if (adi) adi.value = sablon.adi || "";
    if (tur) tur.value = sablon.tur || "normal";

    if (sablon.tur === "taksitli") {
        if (baslangic) baslangic.value = sablon.baslangicAy || ayAnahtari(aktifTarih);
        if (tutar) tutar.value = sablon.taksitTutari != null ? String(sablon.taksitTutari) : "";
        if (sayi) sayi.value = sablon.toplamTaksitSayisi != null ? String(sablon.toplamTaksitSayisi) : "";
    } else {
        if (baslangic) baslangic.value = ayAnahtari(aktifTarih);
        if (tutar) tutar.value = "";
        if (sayi) sayi.value = "";
    }

    if (sablon.tur === "kredikarti") {
        if (limit) limit.value = sablon.limit != null && sablon.limit > 0 ? String(sablon.limit) : "";
    } else {
        if (limit) limit.value = "";
    }

    if (durum) durum.value = sablon.durum === "pasif" ? "pasif" : "aktif";
    if (pasifAy) pasifAy.value = sablon.pasifBaslangicAy || "";

    sablonTuruDegisti();
    sablonDurumDegisti();
    sayfaDegistir("sablon-duzenle");
}

function sablonKaydet() {
    const baslik = baslikBul(aktifBaslikId);
    if (!baslik) return;

    const inputEl = document.getElementById("sablonAdiInput");
    const turEl = document.getElementById("sablonTuruInput");
    if (!inputEl) return;

    const ad = inputEl.value.trim();
    const tur = turEl ? turEl.value : "normal";

    if (!ad) {
        alert("Lütfen şablon adını yazın.");
        return;
    }

    let ekBilgiler = {};

    if (tur === "taksitli") {
        const baslangicEl = document.getElementById("taksitBaslangicAy");
        const tutarEl = document.getElementById("taksitTutariInput");
        const sayiEl = document.getElementById("taksitSayisiInput");

        const baslangicAyTemiz = (baslangicEl?.value || "").trim();
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(baslangicAyTemiz)) {
            alert("Lütfen başlangıç ayını YYYY-AA formatında girin. Örn: 2026-08");
            return;
        }

        const aylikTutar = parseSayi(tutarEl?.value);
        const toplamTaksit = parseInt(sayiEl?.value, 10);

        if (aylikTutar <= 0 || isNaN(toplamTaksit) || toplamTaksit <= 0) {
            alert("Lütfen geçerli bir taksit tutarı ve sayısı girin.");
            return;
        }

        ekBilgiler = {
            baslangicAy: baslangicAyTemiz,
            taksitTutari: aylikTutar,
            toplamTaksitSayisi: toplamTaksit,
            toplamBaslangicBorcu: aylikTutar * toplamTaksit
        };
    } else if (tur === "kredikarti") {
        const limitEl = document.getElementById("krediLimitInput");
        const limitDeger = parseSayi(limitEl?.value);
        if (limitDeger > 0) {
            ekBilgiler.limit = limitDeger;
        }
    }

    const durumEl = document.getElementById("sablonDurumInput");
    const durum = durumEl && durumEl.value === "pasif" ? "pasif" : "aktif";
    let pasifBaslangicAy = null;
    if (durum === "pasif") {
        const pasifAyEl = document.getElementById("pasifBaslangicAyInput");
        const pasifAyTemiz = (pasifAyEl?.value || "").trim();
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(pasifAyTemiz)) {
            alert("Pasif kalem için başlangıç ayını YYYY-AA formatında girin. Örn: 2026-03");
            return;
        }
        pasifBaslangicAy = pasifAyTemiz;
    }

    if (!baslik.sablonlar) baslik.sablonlar = [];

    if (!duzenlenenSablonId) {
        const yeni = { id: benzersizId(), adi: ad, tur: tur, durum, ...ekBilgiler };
        if (pasifBaslangicAy) yeni.pasifBaslangicAy = pasifBaslangicAy;
        baslik.sablonlar.push(yeni);
    } else {
        const sablon = baslik.sablonlar.find(s => s.id === duzenlenenSablonId);
        if (sablon) {
            sablon.adi = ad;
            sablon.tur = tur;
            sablon.durum = durum;

            delete sablon.baslangicAy;
            delete sablon.taksitTutari;
            delete sablon.toplamTaksitSayisi;
            delete sablon.toplamBaslangicBorcu;
            delete sablon.limit;
            delete sablon.pasifBaslangicAy;

            if (tur === "taksitli" || tur === "kredikarti") {
                Object.assign(sablon, ekBilgiler);
            }
            if (pasifBaslangicAy) sablon.pasifBaslangicAy = pasifBaslangicAy;
        }
    }

    kaydet();
    kaydedildiGoster("Kalem kaydedildi ✓");
    duzenlenenSablonId = null;
    geriGit();
}

function sablonSil(sablonId) {
    const baslik = baslikBul(aktifBaslikId);
    if (!baslik) return;
    const sablon = baslik.sablonlar.find(s => s.id === sablonId);
    if (!sablon || !confirm(`"${sablon.adi}" ödeme kalemini silmek istediğinize emin misiniz?`)) return;

    baslik.sablonlar = baslik.sablonlar.filter(s => s.id !== sablonId);
    kaydet();
    sablonlariGuncelle();
}

function sablonTuruAdi(tur) {
    if (tur === "taksitli") return "Taksitli Borç";
    if (tur === "kredikarti") return "Kredi Kartı";
    return "Normal Ödeme";
}


/* =========================================================
   GELİR ŞABLON YÖNETİMİ
   ========================================================= */

function gelirSablonSayfasiniAc(baslikId) {
    const baslik = gelirBaslikBul(baslikId);
    if (!baslik) return;
    aktifGelirBaslikId = baslikId;
    localStorage.setItem("aktifGelirBaslikId", baslikId);
    sayfaDegistir("gelir-sablonlar", { gelirBaslikId: baslikId });
}

function gelirSablonlariGuncelle() {
    const alan = document.getElementById("gelirSablonlarListesi");
    if (!alan) return;
    alan.innerHTML = "";
    const baslik = gelirBaslikBul(aktifGelirBaslikId);
    if (!baslik || !baslik.sablonlar || baslik.sablonlar.length === 0) {
        alan.innerHTML = `<div class="bos-mesaj">Henüz gelir kalemi oluşturulmadı.<br>＋ düğmesine basarak ekleyebilirsiniz.</div>`;
        return;
    }

    const siraliSablonlar = [...baslik.sablonlar].sort((a, b) => a.adi.localeCompare(b.adi, "tr", { sensitivity: "base" }));
    siraliSablonlar.forEach(s => {
        const satir = document.createElement("div");
        satir.className = "sablon-satiri";
        satir.innerHTML = `
            <div class="baslik-bilgi">
                <div class="sablon-adi">${guvenliMetin(s.adi)}</div>
                <div class="sablon-turu gelir">Gelir Kalemi</div>
            </div>
            <div class="satir-butonlari">
                <button class="kucuk-btn" onclick="gelirSablonDuzenle('${s.id}')" aria-label="Düzenle">✎</button>
                <button class="kucuk-btn sil" onclick="gelirSablonSil('${s.id}')" aria-label="Sil">🗑</button>
            </div>
        `;
        alan.appendChild(satir);
    });
}

function gelirSablonEkle() {
    duzenlenenGelirSablonId = null;
    const inputEl = document.getElementById("gelirSablonAdiInput");
    if (inputEl) inputEl.value = "";
    sayfaDegistir("gelir-sablon-duzenle");
}

function gelirSablonDuzenle(sablonId) {
    const baslik = gelirBaslikBul(aktifGelirBaslikId);
    if (!baslik) return;
    const sablon = baslik.sablonlar.find(s => s.id === sablonId);
    if (!sablon) return;

    duzenlenenGelirSablonId = sablonId;
    const inputEl = document.getElementById("gelirSablonAdiInput");
    if (inputEl) inputEl.value = sablon.adi;
    sayfaDegistir("gelir-sablon-duzenle");
}

function gelirSablonKaydet() {
    const baslik = gelirBaslikBul(aktifGelirBaslikId);
    if (!baslik) return;
    const inputEl = document.getElementById("gelirSablonAdiInput");
    if (!inputEl) return;
    const ad = inputEl.value.trim();

    if (!ad) {
        alert("Lütfen gelir kalemi adını yazın.");
        return;
    }

    if (!baslik.sablonlar) baslik.sablonlar = [];

    if (!duzenlenenGelirSablonId) {
        baslik.sablonlar.push({ id: benzersizId(), adi: ad });
    } else {
        const sablon = baslik.sablonlar.find(s => s.id === duzenlenenGelirSablonId);
        if (sablon) sablon.adi = ad;
    }

    kaydet();
    kaydedildiGoster("Gelir kalemi kaydedildi ✓");
    duzenlenenGelirSablonId = null;
    geriGit();
}

function gelirSablonSil(sablonId) {
    const baslik = gelirBaslikBul(aktifGelirBaslikId);
    if (!baslik) return;
    const sablon = baslik.sablonlar.find(s => s.id === sablonId);
    if (!sablon || !confirm(`"${sablon.adi}" gelir kalemini silmek istediğinize emin misiniz?`)) return;

    baslik.sablonlar = baslik.sablonlar.filter(s => s.id !== sablonId);
    kaydet();
    gelirSablonlariGuncelle();
}


/* =========================================================
   YATIRIM ŞABLON YÖNETİMİ
   ========================================================= */

function yatirimSablonSayfasiniAc(baslikId) {
    const baslik = yatirimBaslikBul(baslikId);
    if (!baslik) return;
    aktifYatirimBaslikId = baslikId;
    localStorage.setItem("aktifYatirimBaslikId", baslikId);
    sayfaDegistir("yatirim-sablonlar", { yatirimBaslikId: baslikId });
}

function yatirimSablonlariGuncelle() {
    const alan = document.getElementById("yatirimSablonlarListesi");
    if (!alan) return;
    alan.innerHTML = "";
    const baslik = yatirimBaslikBul(aktifYatirimBaslikId);
    if (!baslik || !baslik.sablonlar || baslik.sablonlar.length === 0) {
        alan.innerHTML = `<div class="bos-mesaj yatirim">Henüz yatırım kalemi oluşturulmadı.<br>＋ düğmesine basarak ekleyebilirsiniz.</div>`;
        return;
    }

    const siraliSablonlar = [...baslik.sablonlar].sort((a, b) => a.adi.localeCompare(b.adi, "tr", { sensitivity: "base" }));
    siraliSablonlar.forEach(s => {
        const birimAd = birimEtiketUzun(s.birim || "tl");
        const satir = document.createElement("div");
        satir.className = "sablon-satiri";
        satir.innerHTML = `
            <div class="baslik-bilgi">
                <div class="sablon-adi">${guvenliMetin(s.adi)}</div>
                <div class="sablon-turu yatirim">${guvenliMetin(birimAd)} · Kümülatif</div>
            </div>
            <div class="satir-butonlari">
                <button class="kucuk-btn" onclick="yatirimSablonDuzenle('${s.id}')" aria-label="Düzenle">✎</button>
                <button class="kucuk-btn sil" onclick="yatirimSablonSil('${s.id}')" aria-label="Sil">🗑</button>
            </div>
        `;
        alan.appendChild(satir);
    });
}

function yatirimSablonEkle() {
    duzenlenenYatirimSablonId = null;
    const inputEl = document.getElementById("yatirimSablonAdiInput");
    if (inputEl) inputEl.value = "";
    const birimEl = document.getElementById("yatirimSablonBirimInput");
    if (birimEl) birimEl.value = "tl";
    sayfaDegistir("yatirim-sablon-duzenle");
}

function yatirimSablonDuzenle(sablonId) {
    const baslik = yatirimBaslikBul(aktifYatirimBaslikId);
    if (!baslik) return;
    const sablon = baslik.sablonlar.find(s => s.id === sablonId);
    if (!sablon) return;
    duzenlenenYatirimSablonId = sablonId;
    const inputEl = document.getElementById("yatirimSablonAdiInput");
    if (inputEl) inputEl.value = sablon.adi;
    const birimEl = document.getElementById("yatirimSablonBirimInput");
    if (birimEl) birimEl.value = sablon.birim || "tl";
    sayfaDegistir("yatirim-sablon-duzenle");
}

function yatirimSablonKaydet() {
    const baslik = yatirimBaslikBul(aktifYatirimBaslikId);
    if (!baslik) return;
    const inputEl = document.getElementById("yatirimSablonAdiInput");
    if (!inputEl) return;
    const ad = inputEl.value.trim();
    const birimEl = document.getElementById("yatirimSablonBirimInput");
    const birim = (birimEl && YATIRIM_BIRIMLERI[birimEl.value]) ? birimEl.value : "tl";

    if (!ad) {
        alert("Lütfen yatırım kalemi adını yazın.");
        return;
    }

    if (!baslik.sablonlar) baslik.sablonlar = [];

    if (!duzenlenenYatirimSablonId) {
        baslik.sablonlar.push({ id: benzersizId(), adi: ad, birim: birim });
    } else {
        const sablon = baslik.sablonlar.find(s => s.id === duzenlenenYatirimSablonId);
        if (sablon) {
            sablon.adi = ad;
            sablon.birim = birim;
        }
    }

    kaydet();
    kaydedildiGoster("Yatırım kalemi kaydedildi ✓");
    duzenlenenYatirimSablonId = null;
    geriGit();
}

function yatirimSablonSil(sablonId) {
    const baslik = yatirimBaslikBul(aktifYatirimBaslikId);
    if (!baslik) return;
    const sablon = baslik.sablonlar.find(s => s.id === sablonId);
    if (!sablon || !confirm(`"${sablon.adi}" yatırım kalemini silmek istediğinize emin misiniz?`)) return;

    baslik.sablonlar = baslik.sablonlar.filter(s => s.id !== sablonId);
    kaydet();
    yatirimSablonlariGuncelle();
}


/* =========================================================
   YEDEKLEME VE VERİ YÖNETİMİ
   ========================================================= */

function jsonDisariAktar() {
    kaydet();
    const blob = new Blob([JSON.stringify(veriler, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `ButceTakip_Yedek_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

function jsonIceriAktarAc() {
    document.getElementById("jsonFileInput")?.click();
}

function jsonYapisiGecerliMi(v) {
    if (!v || typeof v !== "object" || Array.isArray(v)) return false;
    if (!v.aylar || typeof v.aylar !== "object" || Array.isArray(v.aylar)) return false;

    for (const anahtar in v.aylar) {
        const ay = v.aylar[anahtar];
        if (!ay || typeof ay !== "object" || Array.isArray(ay)) return false;
        if (ay.gelirler !== undefined && (typeof ay.gelirler !== "object" || Array.isArray(ay.gelirler))) return false;
        if (ay.yatirimlar !== undefined && (typeof ay.yatirimlar !== "object" || Array.isArray(ay.yatirimlar))) return false;
        if (ay.odemeler !== undefined && (typeof ay.odemeler !== "object" || Array.isArray(ay.odemeler))) return false;
    }

    if (v.ayarlar !== undefined) {
        if (typeof v.ayarlar !== "object" || Array.isArray(v.ayarlar)) return false;
        if (v.ayarlar.gelirBasliklari !== undefined && !Array.isArray(v.ayarlar.gelirBasliklari)) return false;
        if (v.ayarlar.yatirimBasliklari !== undefined && !Array.isArray(v.ayarlar.yatirimBasliklari)) return false;
        if (v.ayarlar.basliklar !== undefined && !Array.isArray(v.ayarlar.basliklar)) return false;
    }

    return true;
}

function jsonIceriAktar(event) {
    const dosya = event.target.files[0];
    if (!dosya) return;

    const reader = new FileReader();
    reader.onload = function (e) {
        try {
            const yeniVeriler = JSON.parse(e.target.result);
            if (!jsonYapisiGecerliMi(yeniVeriler)) {
                throw new Error("Geçersiz dosya yapısı");
            }

            if (confirm("Mevcut verilerinizin üzerine yedek dosyasındaki veriler yüklenecek. Devam etmek istiyor musunuz?")) {
                const oncekiVeriler = veriler;
                const oncekiAktifBaslikId = aktifBaslikId;
                const oncekiAktifGelirBaslikId = aktifGelirBaslikId;
                const oncekiAktifYatirimBaslikId = aktifYatirimBaslikId;
                try {
                    veriler = yeniVeriler;
                    veriyiNormalizeEt();

                    localStorage.removeItem("aktifBaslikId");
                    localStorage.removeItem("aktifGelirBaslikId");
                    localStorage.removeItem("aktifYatirimBaslikId");
                    aktifBaslikId = null;
                    aktifGelirBaslikId = null;
                    aktifYatirimBaslikId = null;
                    duzenlenenSablonId = null;
                    duzenlenenGelirSablonId = null;
                    duzenlenenYatirimSablonId = null;
                    kaydet();
                    aktifTarih = new Date();
                    sayfaDegistir("anasayfa");
                    alert("Veriler başarıyla geri yüklendi.");
                } catch (uygulamaHatasi) {
                    console.error("Yedek uygulanırken hata:", uygulamaHatasi);
                    veriler = oncekiVeriler;
                    aktifBaslikId = oncekiAktifBaslikId;
                    aktifGelirBaslikId = oncekiAktifGelirBaslikId;
                    aktifYatirimBaslikId = oncekiAktifYatirimBaslikId;
                    kaydet();
                    try { sayfaDegistir("anasayfa"); } catch (_) { /* ekran önceki durumda kalır */ }
                    alert("Yedek dosyası uygulanırken bir sorun oluştu. Önceki verileriniz korundu, hiçbir şey değişmedi.");
                }
            }
        } catch {
            alert("JSON dosyası geçersiz veya bozuk.");
        }
        event.target.value = "";
    };
    reader.readAsText(dosya, "UTF-8");
}

function tumVerileriSil() {
    if (!confirm("DİKKAT!\n\nBütün gelir-gider başlıkları, şablonlar ve geçmiş veriler silinecek. Devam etmek istiyor musunuz?")) return;
    if (!confirm("Bu işlem geri alınamaz. Emin misiniz?")) return;

    veriler = { ayarlar: { gelirBasliklari: [], yatirimBasliklari: [], basliklar: [], kurlar: { usd: 0, eur: 0, altin: 0, ceyrek: 0, gumus: 0, btc: 0, guncelleme: null } }, aylar: {}, sonGuncelleme: null };
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem("aktifBaslikId");
    localStorage.removeItem("aktifGelirBaslikId");
    localStorage.removeItem("aktifYatirimBaslikId");
    aktifTarih = new Date();
    aktifBaslikId = null;
    aktifGelirBaslikId = null;
    aktifYatirimBaslikId = null;
    duzenlenenSablonId = null;
    duzenlenenGelirSablonId = null;
    duzenlenenYatirimSablonId = null;
    kaydet();
    sayfaDegistir("anasayfa");
}


/* =========================================================
   YILLIK ÖZET VE PASTA GRAFİK
   ========================================================= */

/** Seçili özet yılı için kümülatif yatırım kesim tarihi (yıl sonu veya bugün). */
function ozetYilKesimTarihi() {
    const simdi = new Date();
    if (ozetYili === simdi.getFullYear()) return simdi;
    return new Date(ozetYili, 11, 31, 23, 59, 59);
}

/** Yatırım kalemlerinin TL cinsinden mevcut varlık dağılımı (pozitif olanlar). */
function yatirimVarlikDagilimi(hedefTarih = ozetYilKesimTarihi()) {
    const dagilim = {};
    (veriler.ayarlar.yatirimBasliklari || []).forEach(baslik => {
        (baslik.sablonlar || []).forEach(sablon => {
            const tl = yatirimKumulatifTl(sablon, hedefTarih);
            if (tl <= 0) return;
            const birim = sablon.birim || "tl";
            const birimEtiket = birimEtiketUzun(birim);
            const etiket = birim === "tl"
                ? sablon.adi
                : `${sablon.adi} (${birimEtiket})`;
            dagilim[etiket] = (dagilim[etiket] || 0) + tl;
        });
    });
    return dagilim;
}

function yatirimToplamTl(hedefTarih = ozetYilKesimTarihi()) {
    return Object.values(yatirimVarlikDagilimi(hedefTarih)).reduce((a, b) => a + b, 0);
}

function yillikOzetiGuncelle() {
    const ozetYiliEl = document.getElementById("ozetYili");
    if (ozetYiliEl) ozetYiliEl.textContent = ozetYili;
    const aylikAlan = document.getElementById("aylikOzetListesi");
    const kategoriAlan = document.getElementById("kategoriOzetListesi");
    if (!aylikAlan || !kategoriAlan) return;
    aylikAlan.innerHTML = "";
    kategoriAlan.innerHTML = "";

    let yillikToplamGider = 0;
    let yillikToplamGelir = 0;
    const kategoriToplamlari = {};

    for (let ay = 0; ay < 12; ay++) {
        const anahtar = `${ozetYili}-${String(ay + 1).padStart(2, "0")}`;
        const ayVerisi = veriler.aylar[anahtar];
        let aylikGider = 0;
        let aylikGelir = 0;

        if (ayVerisi) {
            Object.keys(ayVerisi.odemeler || {}).forEach(sablonId => {
                const kayit = ayVerisi.odemeler[sablonId];
                const tutar = parseSayi(kayit?.odeme ?? kayit);
                aylikGider += tutar;
                const bilgi = giderSablonBilgisiniBul(sablonId);
                const kategoriAdi = bilgi ? bilgi.baslik.adi : "Diğer";
                if (tutar > 0) {
                    kategoriToplamlari[kategoriAdi] = (kategoriToplamlari[kategoriAdi] || 0) + tutar;
                }
            });

            Object.keys(ayVerisi.gelirler || {}).forEach(sablonId => {
                aylikGelir += parseSayi(ayVerisi.gelirler[sablonId]);
            });
        }

        yillikToplamGider += aylikGider;
        yillikToplamGelir += aylikGelir;

        const netAy = aylikGelir - aylikGider;
        const netRenk = netAy > 0 ? "var(--gelir)" : (netAy < 0 ? "var(--gider)" : "var(--text-muted)");
        const satir = document.createElement("div");
        satir.className = "ozet-ay-satiri";
        satir.innerHTML = `
            <span class="ozet-ay-adi">${AY_ISIMLERI[ay]}</span>
            <div class="ozet-ay-degerler">
                <span class="ozet-ay-gelir" title="Gelir">${paraFormatla(aylikGelir)}</span>
                <span class="ozet-ay-gider" title="Gider">${paraFormatla(aylikGider)}</span>
                <strong class="ozet-ay-tutari" style="color:${netRenk}" title="Net">${paraFormatlaIsaretli(netAy)}</strong>
            </div>
        `;
        aylikAlan.appendChild(satir);
    }

    // Aylık liste başlık satırı (Gelir / Gider / Net)
    if (aylikAlan.firstChild) {
        const baslikSatiri = document.createElement("div");
        baslikSatiri.className = "ozet-ay-satiri ozet-ay-baslik";
        baslikSatiri.innerHTML = `
            <span class="ozet-ay-adi">Ay</span>
            <div class="ozet-ay-degerler">
                <span class="ozet-ay-gelir">Gelir</span>
                <span class="ozet-ay-gider">Gider</span>
                <strong class="ozet-ay-tutari">Net</strong>
            </div>
        `;
        aylikAlan.insertBefore(baslikSatiri, aylikAlan.firstChild);
    }

    const kesim = ozetYilKesimTarihi();
    const yatirimToplam = yatirimToplamTl(kesim);
    const yatirimDagilim = yatirimVarlikDagilimi(kesim);

    const yillikToplamEl = document.getElementById("yillikToplam");
    if (yillikToplamEl) {
        yillikToplamEl.innerHTML = `
            <span style="font-size:13px; color:var(--gelir);">Gelir: ${paraFormatla(yillikToplamGelir)}</span> &nbsp;|&nbsp;
            <span style="font-size:13px; color:var(--gider);">Gider: ${paraFormatla(yillikToplamGider)}</span>
            <div style="margin-top:10px; font-size:15px; font-weight:800; color:var(--toplam-text);">
                Yatırım Varlığı: ${paraFormatla(yatirimToplam)}
            </div>
        `;
    }

    const kategoriler = Object.keys(kategoriToplamlari);
    if (kategoriler.length === 0) {
        kategoriAlan.innerHTML = `<div class="bos-mesaj">Bu yıl henüz gider kaydı bulunmuyor.</div>`;
    } else {
        kategoriler.forEach(kategori => {
            const satir = document.createElement("div");
            satir.className = "kategori-ozet-satiri";
            satir.innerHTML = `<span class="kategori-ozet-adi">${guvenliMetin(kategori)}</span><strong class="kategori-ozet-tutari">${paraFormatla(kategoriToplamlari[kategori])}</strong>`;
            kategoriAlan.appendChild(satir);
        });
    }

    pastaGrafikCiz("pastaCanvas", kategoriToplamlari, "pastaDilimleri", "grafikDetay", "Bu yıl gider yok");
    pastaGrafikCiz("yatirimPastaCanvas", yatirimDagilim, "yatirimPastaDilimleri", "yatirimGrafikDetay", "Yatırım verisi yok");
}

function pastaGrafikCiz(canvasId, veriHaritasi, dilimAnahtar, detayId, bosMesaj) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const entries = Object.entries(veriHaritasi).filter(([, v]) => v > 0);
    const total = entries.reduce((sum, [, val]) => sum + val, 0);

    const detayEl = document.getElementById(detayId);
    const radius = Math.min(canvas.width, canvas.height) / 2 - 8;

    if (total === 0) {
        ctx.fillStyle = "#94a3b8";
        ctx.font = "12px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(bosMesaj || "Veri yok", canvas.width / 2, canvas.height / 2);
        window[dilimAnahtar] = [];
        if (detayEl) detayEl.textContent = "Dilime dokunarak detay";
        return;
    }

    let startAngle = -Math.PI / 2;
    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2;

    window[dilimAnahtar] = [];
    const colors = ["#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899", "#14b8a6", "#f97316", "#06b6d4", "#84cc16"];

    entries.forEach(([kategori, deger], index) => {
        const sliceAngle = (deger / total) * (Math.PI * 2);
        const endAngle = startAngle + sliceAngle;

        ctx.beginPath();
        ctx.moveTo(centerX, centerY);
        ctx.arc(centerX, centerY, radius, startAngle, endAngle);
        ctx.closePath();

        const color = colors[index % colors.length];
        ctx.fillStyle = color;
        ctx.fill();

        window[dilimAnahtar].push({
            kategori, deger,
            yuzde: ((deger / total) * 100).toFixed(1),
            startAngle, endAngle, color, radius
        });

        startAngle = endAngle;
    });

    if (detayEl) detayEl.textContent = "Dilime dokunarak detay";
}

function pastaTiklama(e, canvasId, dilimAnahtar, detayId) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const olcekX = canvas.width / rect.width;
    const olcekY = canvas.height / rect.height;

    const point = e.touches ? e.touches[0] : e;
    const x = (point.clientX - rect.left) * olcekX - canvas.width / 2;
    const y = (point.clientY - rect.top) * olcekY - canvas.height / 2;

    const dilimler = window[dilimAnahtar] || [];
    const maxR = dilimler.length ? (dilimler[0].radius || 60) : 60;
    const distance = Math.sqrt(x * x + y * y);
    if (distance > maxR) return;

    let angle = Math.atan2(y, x);
    const normalize = (a) => { while (a < -Math.PI / 2) a += Math.PI * 2; while (a >= Math.PI * 1.5) a -= Math.PI * 2; return a; };
    angle = normalize(angle);

    const clickedSlice = dilimler.find(s => angle >= s.startAngle && angle <= s.endAngle);
    const detayEl = document.getElementById(detayId);

    if (clickedSlice && detayEl) {
        detayEl.innerHTML = `<span style="color:${clickedSlice.color};">■</span> ${guvenliMetin(clickedSlice.kategori)}: <strong>${paraFormatla(clickedSlice.deger)}</strong> (%${clickedSlice.yuzde})`;
    }
}

function giderSablonBilgisiniBul(sablonId) {
    for (const baslik of veriler.ayarlar.basliklar) {
        if (!baslik.sablonlar) continue;
        const sablon = baslik.sablonlar.find(s => s.id === sablonId);
        if (sablon) return { baslik, sablon };
    }
    return null;
}

function ozetYilAzalt() {
    ozetYili--;
    yillikOzetiGuncelle();
}

function ozetYilArtir() {
    ozetYili++;
    yillikOzetiGuncelle();
}

let aktifPromptCallback = null;

function gosterOzelPrompt(baslikText, varsayilanDeger = "", callback) {
    const modal = document.getElementById("ozelPromptModal");
    const baslikEl = document.getElementById("promptBaslik");
    const inputEl = document.getElementById("promptInput");

    if (!modal || !inputEl) {
        callback(prompt(baslikText, varsayilanDeger));
        return;
    }

    baslikEl.textContent = baslikText;
    inputEl.value = varsayilanDeger;
    modal.classList.remove("gizli");

    setTimeout(() => {
        inputEl.focus();
        inputEl.select();
    }, 50);

    aktifPromptCallback = callback;
}

function ozelPromptKapat(onaylandi) {
    const modal = document.getElementById("ozelPromptModal");
    const inputEl = document.getElementById("promptInput");

    modal.classList.add("gizli");

    const cb = aktifPromptCallback;
    aktifPromptCallback = null;

    if (onaylandi && cb) {
        cb(inputEl.value);
    }
}


/* =========================================================
   OTOMATİK AY KONTROLÜ
   ========================================================= */

function otomatikAyKontrolu() {
    const gercekTarih = new Date();
    const kaydedilenAy = localStorage.getItem("aktifTarihAnahtar");

    if (!kaydedilenAy || kaydedilenAy === ayAnahtari(gercekTarih)) {
        if (ayAnahtari(aktifTarih) !== ayAnahtari(gercekTarih)) {
            aktifTarih = gercekTarih;
            aktifAyiOlustur();
            if (aktifSayfaAdi() === "anasayfa") ekraniGuncelle();
        }
    }
}

setInterval(otomatikAyKontrolu, 60 * 1000);
document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") otomatikAyKontrolu();
});
