// Firebase project: adem-fitt-auto-x (public web config, safe to ship)
export const firebaseConfig = {
  apiKey: "AIzaSyB0HaHfTgeqY-M_fvuvfYSaUtyfYdx1-FM",
  authDomain: "adem-fitt-auto-x.firebaseapp.com",
  projectId: "adem-fitt-auto-x",
  storageBucket: "adem-fitt-auto-x.firebasestorage.app",
  messagingSenderId: "124938283454",
  appId: "1:124938283454:web:7982dce2e4f42e3140f1ef"
};

// Default shop settings. The live values are in Firestore settings/main
// and can be changed from the staff panel.
export const DEFAULT_SETTINGS = {
  shopName: "Adem Fitt Auto X",
  washesForReward: 6,          // the 6th wash gets the discount
  discountPercent: null,       // not decided yet
  lat: 34.8655593,
  lng: -1.3901919,
  radius: 200,                 // meters
  openHour: 9,                 // 09:00
  closeHour: 1,                // 01:00 (after midnight)
  quietDays: 7,                // no "near" notification if washed in last 7 days
  minGapDays: 3,               // at most one "near" notification every 3 days
  nearTitle: "🚗 هل سيارتك نقية؟",
  nearBody: "أنت قريب من Adem Fitt Auto X — مرّ علينا نخليوها تلمع ✨",
  phone: "+213552958820",
  // Google "write a review" link for Adem Fitt Auto X (place id from Google Maps)
  reviewUrl: "https://search.google.com/local/writereview?placeid=ChIJHwdEFwDHeA0R0uKeW5_1UwM"
};

export const FB_VERSION = "10.14.1";
export const fb = (m) => `https://www.gstatic.com/firebasejs/${FB_VERSION}/firebase-${m}.js`;
