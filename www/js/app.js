import { firebaseConfig, DEFAULT_SETTINGS, fb } from "./config.js";
const { initializeApp } = await import(fb("app"));
const { getAuth, signInAnonymously, onAuthStateChanged } = await import(fb("auth"));
const { getFirestore, doc, getDoc, setDoc, updateDoc, onSnapshot, serverTimestamp } = await import(fb("firestore"));

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const $ = (id) => document.getElementById(id);
const Native = window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins.AdemNative : null;

let settings = { ...DEFAULT_SETTINGS };
let prev = null;           // previous customer snapshot (to detect new stamps)
let uid = null;

function toast(msg) {
  const t = $("toast"); t.textContent = msg; t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 3200);
}

function notify(title, body) {
  if (Native) Native.notify({ title, body }).catch(() => {});
  else toast(title + " — " + body);
}

function fmtDate(ts) {
  if (!ts) return "—";
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  return d.toLocaleDateString("ar-DZ", { day: "numeric", month: "long", year: "numeric" });
}

function discountText() {
  return settings.discountPercent ? `بتخفيض ${settings.discountPercent}%` : "بتخفيض";
}

function render(c) {
  const need = settings.washesForReward || 6;
  const paid = need - 1;                       // stamps needed before the reward
  const stamps = Math.min(c.stamps || 0, paid);
  const box = $("stamps"); box.innerHTML = "";
  for (let i = 0; i < need; i++) {
    const el = document.createElement("div");
    if (i < paid) {
      el.className = "stamp" + (i < stamps ? " on" : "");
      el.textContent = i < stamps ? "✓" : "";
    } else {
      el.className = "stamp gift" + (c.rewardReady ? " ready" : "");
      el.textContent = "🎁";
    }
    box.appendChild(el);
  }
  $("cardSub").textContent = `كل غسلة = ختم. الغسلة رقم ${need} ${discountText()} 🎁`;
  $("progress").innerHTML = c.rewardReady
    ? "<b>التخفيض جاهز!</b>"
    : `بقيت لك <b>${paid - stamps}</b> ${paid - stamps === 1 ? "غسلة" : "غسلات"} على الغسلة ${discountText()}`;
  $("reward").textContent = `🎉 مبروك! غسلتك القادمة ${discountText()}. أظهر هذه البطاقة للعامل.`;
  $("reward").classList.toggle("show", !!c.rewardReady);
  $("total").textContent = c.totalWashes || 0;
  $("last").textContent = fmtDate(c.lastWash);
  $("hours").textContent = `${String(settings.openHour).padStart(2, "0")}:00 — ${String(settings.closeHour).padStart(2, "0")}:00`;
  if (c.phone && !$("phoneIn").value) $("phoneIn").value = c.phone;
}

// ---- Google review prompt: shown once after each new wash ----
const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
function setReviewLinks() {
  $("reviewBtn").href = settings.reviewUrl;
  $("reviewLink").href = settings.reviewUrl;
}
function maybeAskReview(c) {
  const wash = c?.lastWash?.toMillis ? String(c.lastWash.toMillis()) : null;
  if (!wash) return;
  if (lsGet("reviewDone") === "1") return;                 // already reviewed
  if (lsGet("reviewSeenWash") === wash) return;            // already asked for this wash
  if (Date.now() - Number(wash) > 3 * 24 * 3600 * 1000) return; // only right after a wash
  $("reviewBox").classList.add("show");
  $("reviewBox").dataset.wash = wash;
}
// In the Android app, open Google in the phone's browser / Maps app
function openExternal(e) {
  if (!Native) return;            // web: the normal target=_blank link works
  e.preventDefault();
  location.href = settings.reviewUrl;
}
$("reviewLink").addEventListener("click", openExternal);
$("reviewBtn").addEventListener("click", (e) => {
  lsSet("reviewDone", "1"); $("reviewBox").classList.remove("show");
  openExternal(e);
});
$("reviewLater").addEventListener("click", () => {
  lsSet("reviewSeenWash", $("reviewBox").dataset.wash || ""); $("reviewBox").classList.remove("show");
});

function detectChanges(c) {
  if (!prev) return;
  const need = settings.washesForReward || 6;
  if (c.rewardReady && !prev.rewardReady) {
    notify("🎁 مبروك!", `غسلتك القادمة رقم ${need} ${discountText()} في Adem Fitt Auto X`);
  } else if ((c.stamps || 0) > (prev.stamps || 0)) {
    const left = (need - 1) - c.stamps;
    notify("✅ تمت إضافة ختم", left === 1 ? "بقيت لك غسلة واحدة على التخفيض!" : `بقيت لك ${left} غسلات على التخفيض`);
  } else if (prev.rewardReady && !c.rewardReady) {
    notify("✨ شكراً لك!", "استعملت التخفيض. بطاقتك بدأت من جديد.");
  }
}

function pushNativeConfig(c) {
  if (!Native) return;
  const lastWashMs = c?.lastWash?.toMillis ? c.lastWash.toMillis() : 0;
  Native.configure({
    lat: settings.lat, lng: settings.lng, radius: settings.radius,
    openHour: settings.openHour, closeHour: settings.closeHour,
    quietDays: settings.quietDays, minGapDays: settings.minGapDays,
    title: settings.nearTitle, body: settings.nearBody,
    lastWash: lastWashMs
  }).catch((e) => console.warn("configure", e));
}

async function checkPerms() {
  if (!Native) return;
  try {
    const p = await Native.getStatus();
    $("permNotice").classList.toggle("show", !(p.notifications && p.backgroundLocation));
    if (p.notifications && p.backgroundLocation) Native.startGeofence().catch(() => {});
  } catch (e) { console.warn(e); }
}

$("permBtn").onclick = async () => {
  try {
    await Native.requestAll();
  } catch (e) { console.warn(e); }
  setTimeout(checkPerms, 800);
};
document.addEventListener("visibilitychange", () => { if (!document.hidden) checkPerms(); });

$("savePhone").onclick = async () => {
  const phone = $("phoneIn").value.replace(/\s+/g, "");
  if (!/^0[5-7]\d{8}$/.test(phone)) return toast("اكتب رقماً صحيحاً مثل 0555123456");
  await updateDoc(doc(db, "customers", uid), { phone });
  toast("تم حفظ رقمك ✅");
};

// Hidden staff entry: tap the logo 5 times
let taps = 0, tapTimer = null;
document.querySelector(".top img").addEventListener("click", () => {
  taps++; clearTimeout(tapTimer); tapTimer = setTimeout(() => taps = 0, 1500);
  if (taps >= 5) location.href = "staff.html";
});

function drawQR(id) {
  const q = qrcode(0, "M");
  q.addData("AFX:" + id);
  q.make();
  $("qr").innerHTML = q.createSvgTag({ cellSize: 6, margin: 0, scalable: true });
  $("cid").textContent = id.slice(0, 6).toUpperCase();
}

onSnapshot(doc(db, "settings", "main"), (s) => {
  settings = { ...DEFAULT_SETTINGS, ...(s.exists() ? s.data() : {}) };
  $("callBtn").href = "tel:" + settings.phone;
  setReviewLinks();
  if (prev) { render(prev); pushNativeConfig(prev); }
}, (e) => console.warn("settings", e));

onAuthStateChanged(auth, async (user) => {
  if (!user) { await signInAnonymously(auth); return; }
  uid = user.uid;
  const ref = doc(db, "customers", uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await setDoc(ref, {
      stamps: 0, totalWashes: 0, rewardReady: false,
      createdAt: serverTimestamp(), platform: Native ? "android" : "web"
    });
  } else {
    updateDoc(ref, { lastSeen: serverTimestamp() }).catch(() => {});
  }
  drawQR(uid);
  onSnapshot(ref, (s) => {
    if (!s.exists()) return;
    const c = s.data();
    detectChanges(c);
    render(c);
    setReviewLinks();
    maybeAskReview(c);
    pushNativeConfig(c);
    prev = c;
    $("loading").classList.add("hidden");
    $("main").classList.remove("hidden");
  });
  checkPerms();
});
