import { firebaseConfig, DEFAULT_SETTINGS, fb } from "./config.js";
const { initializeApp } = await import(fb("app"));
const { getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut } = await import(fb("auth"));
const {
  getFirestore, doc, getDoc, setDoc, onSnapshot, runTransaction, collection, query, where,
  getDocs, getCountFromServer, serverTimestamp, Timestamp
} = await import(fb("firestore"));

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const $ = (id) => document.getElementById(id);

let settings = { ...DEFAULT_SETTINGS };
let current = null;        // customer id being shown
let unsubCust = null;
let scanner = null;

function toast(m) { const t = $("toast"); t.textContent = m; t.classList.add("show"); setTimeout(() => t.classList.remove("show"), 3000); }
function show(id, on = true) { $(id).classList.toggle("hidden", !on); }
const fmt = (ts) => ts?.toDate ? ts.toDate().toLocaleString("ar-DZ", { dateStyle: "medium", timeStyle: "short" }) : "—";

// ---------- auth ----------
$("loginBtn").onclick = async () => {
  $("loginErr").textContent = "";
  try { await signInWithEmailAndPassword(auth, $("email").value.trim(), $("pass").value); }
  catch (e) { $("loginErr").textContent = "البريد أو كلمة السر غير صحيحة"; }
};
$("logout1").onclick = $("logout2").onclick = () => signOut(auth);

onAuthStateChanged(auth, async (u) => {
  show("loginBox", !u); show("notStaff", false); show("staffBox", false);
  $("who").textContent = u ? u.email : "";
  if (!u) return;
  const s = await getDoc(doc(db, "staff", u.uid)).catch(() => null);
  if (!s || !s.exists()) { $("myUid").textContent = u.uid; show("notStaff"); return; }
  show("staffBox");
  onSnapshot(doc(db, "settings", "main"), (d) => {
    settings = { ...DEFAULT_SETTINGS, ...(d.exists() ? d.data() : {}) };
    fillSettings();
  });
});

// ---------- tabs ----------
document.querySelectorAll("[data-tab]").forEach((b) => b.onclick = () => {
  document.querySelectorAll("[data-tab]").forEach((x) => x.className = "btn " + (x === b ? "navy" : "ghost"));
  ["scan", "stats", "settings"].forEach((t) => show("tab-" + t, t === b.dataset.tab));
  if (b.dataset.tab === "stats") loadStats();
});

// ---------- scanning ----------
$("startScan").onclick = async () => {
  if (scanner) { await scanner.stop().catch(() => {}); scanner = null; $("startScan").textContent = "ابدأ المسح"; return; }
  scanner = new Html5Qrcode("reader");
  $("startScan").textContent = "إيقاف المسح";
  try {
    await scanner.start({ facingMode: "environment" }, { fps: 10, qrbox: 220 }, async (text) => {
      if (!text.startsWith("AFX:")) return toast("هذا ليس كود Adem Fitt");
      await scanner.stop().catch(() => {}); scanner = null; $("startScan").textContent = "ابدأ المسح";
      openCustomer(text.slice(4));
    });
  } catch (e) { toast("لا يمكن فتح الكاميرا"); scanner = null; $("startScan").textContent = "ابدأ المسح"; }
};

$("manualBtn").onclick = async () => {
  const code = $("manual").value.trim().toUpperCase();
  if (code.length < 6) return toast("اكتب 6 أحرف");
  // customer ids are case-sensitive; search recent customers by prefix
  const all = await getDocs(collection(db, "customers"));
  const hit = all.docs.find((d) => d.id.slice(0, 6).toUpperCase() === code);
  hit ? openCustomer(hit.id) : toast("لم نجد هذا الزبون");
};

function openCustomer(id) {
  current = id;
  if (unsubCust) unsubCust();
  unsubCust = onSnapshot(doc(db, "customers", id), (s) => {
    if (!s.exists()) { toast("زبون غير موجود"); return; }
    const c = s.data(); const paid = (settings.washesForReward || 6) - 1;
    $("cCode").textContent = id.slice(0, 6).toUpperCase();
    $("cStamps").textContent = c.rewardReady ? "🎁" : `${c.stamps || 0}/${paid}`;
    $("cTotal").textContent = c.totalWashes || 0;
    $("cLast").textContent = fmt(c.lastWash);
    $("cPhone").textContent = c.phone || "—";
    show("rewardTag", !!c.rewardReady);
    show("addStamp", !c.rewardReady);
    show("redeem", !!c.rewardReady);
    show("custBox");
  });
}
$("closeCust").onclick = () => { if (unsubCust) unsubCust(); current = null; show("custBox", false); };

async function wash(kind) {
  if (!current) return;
  const ref = doc(db, "customers", current);
  const wref = doc(collection(db, "washes"));
  const paid = (settings.washesForReward || 6) - 1;
  $("addStamp").disabled = $("redeem").disabled = true;
  try {
    await runTransaction(db, async (tx) => {
      const s = await tx.get(ref); const c = s.data();
      // anti double-tap: refuse a second stamp within 2 minutes
      const last = c.lastWash?.toMillis?.() || 0;
      if (Date.now() - last < 2 * 60 * 1000) throw new Error("recent");
      let upd;
      if (kind === "redeem") {
        upd = { stamps: 0, rewardReady: false, totalWashes: (c.totalWashes || 0) + 1, lastWash: serverTimestamp(), rewardsUsed: (c.rewardsUsed || 0) + 1 };
      } else {
        const st = Math.min((c.stamps || 0) + 1, paid);
        upd = { stamps: st, rewardReady: st >= paid, totalWashes: (c.totalWashes || 0) + 1, lastWash: serverTimestamp() };
      }
      tx.update(ref, upd);
      tx.set(wref, { customerId: current, staffId: auth.currentUser.uid, kind, at: serverTimestamp() });
    });
    toast(kind === "redeem" ? "تم استعمال التخفيض ✅" : "تمت إضافة الختم ✅");
  } catch (e) {
    toast(e.message === "recent" ? "تمت إضافة غسلة لهذا الزبون قبل دقائق" : "خطأ: " + e.message);
  } finally { $("addStamp").disabled = $("redeem").disabled = false; }
}
$("addStamp").onclick = () => wash("stamp");
$("redeem").onclick = () => wash("redeem");

// ---------- stats ----------
async function loadStats() {
  try {
    const now = new Date();
    const day = new Date(now); day.setHours(0, 0, 0, 0);
    const month = new Date(now.getFullYear(), now.getMonth(), 1);
    const [c, r, t, m] = await Promise.all([
      getCountFromServer(collection(db, "customers")),
      getCountFromServer(query(collection(db, "customers"), where("rewardReady", "==", true))),
      getCountFromServer(query(collection(db, "washes"), where("at", ">=", Timestamp.fromDate(day)))),
      getCountFromServer(query(collection(db, "washes"), where("at", ">=", Timestamp.fromDate(month))))
    ]);
    $("sCust").textContent = c.data().count; $("sReward").textContent = r.data().count;
    $("sToday").textContent = t.data().count; $("sMonth").textContent = m.data().count;
  } catch (e) { toast("خطأ في الإحصائيات"); console.warn(e); }
}
$("refreshStats").onclick = loadStats;

// ---------- settings ----------
function fillSettings() {
  $("setDiscount").value = settings.discountPercent ?? "";
  $("setNeed").value = settings.washesForReward; $("setTitle").value = settings.nearTitle;
  $("setBody").value = settings.nearBody; $("setRadius").value = settings.radius;
  $("setQuiet").value = settings.quietDays; $("setGap").value = settings.minGapDays;
  $("setOpen").value = settings.openHour; $("setClose").value = settings.closeHour;
}
$("saveSettings").onclick = async () => {
  const n = (id) => Number($(id).value);
  const d = $("setDiscount").value === "" ? null : n("setDiscount");
  await setDoc(doc(db, "settings", "main"), {
    ...settings, discountPercent: d, washesForReward: n("setNeed"), nearTitle: $("setTitle").value,
    nearBody: $("setBody").value, radius: n("setRadius"), quietDays: n("setQuiet"), minGapDays: n("setGap"),
    openHour: n("setOpen"), closeHour: n("setClose"), updatedAt: serverTimestamp()
  });
  toast("تم الحفظ ✅ يصل التغيير لكل الزبائن");
};
