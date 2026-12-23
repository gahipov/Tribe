import { Capacitor } from '@capacitor/core';
import { LOG_LEVEL, Purchases } from '@revenuecat/purchases-capacitor';

const API_KEY_IOS = import.meta.env.VITE_REVENUECAT_IOS_KEY || 'appl_cIMcvGlvbIfUImUWUmXCCSurSCf';
const API_KEY_ANDROID = import.meta.env.VITE_REVENUECAT_ANDROID_KEY || 'goog_1ARKJUOaMoViHrSfTcsRNSCwGvD';
const ENTITLEMENT_ID = 'Tribe Pro';

export const isNative = () => Capacitor.isNativePlatform();
export const storeName = () => (Capacitor.getPlatform() === 'android' ? 'Google' : 'Apple');

const hasPro = (customerInfo) => !!customerInfo?.entitlements.active[ENTITLEMENT_ID];

let account = null; // whose purchases are being read

export async function initRevenueCat(userId) {
  if (!isNative() || account === userId) return;
  try {
    if (account) await Purchases.logIn({ appUserID: userId });
    else {
      await Purchases.setLogLevel({ level: LOG_LEVEL.DEBUG });
      await Purchases.configure({ apiKey: Capacitor.getPlatform() === 'android' ? API_KEY_ANDROID : API_KEY_IOS, appUserID: userId });
    }
    account = userId;
  } catch (e) {
    console.error('RevenueCat init failed:', e);
  }
}

// Whether this account pays for Pro in the store
export async function getIsPremium() {
  if (!account) return false;
  try {
    return hasPro((await Purchases.getCustomerInfo()).customerInfo);
  } catch {
    return false;
  }
}

const UNITS = { D: 'day', W: 'week', M: 'month', Y: 'year' };
const MONTHS = { D: 1 / 30, W: 7 / 30, M: 1, Y: 12 };

// "P1M" is "month" and "P3M" is "3 months". No period means it's bought once.
function periodOf(iso) {
  const [, count, unit] = iso?.match(/^P(\d+)([DWMY])$/) || [];
  if (!unit) return { text: null, months: Infinity };
  return { text: count === '1' ? UNITS[unit] : `${count} ${UNITS[unit]}s`, months: count * MONTHS[unit] };
}

// A trial is only promised to people the store will really give it to
function trialOf(intro, eligible) {
  if (!intro || intro.price > 0 || !eligible) return null;
  const count = intro.periodNumberOfUnits * (intro.cycles || 1);
  return `${count} ${intro.periodUnit.toLowerCase()}${count === 1 ? '' : 's'}`;
}

// What can be bought right now, with the store's own prices, longest period first
export async function getPlans() {
  if (!account) throw new Error('The store is not ready');
  const { current } = await Purchases.getOfferings();
  const packages = current?.availablePackages || [];
  if (!packages.length) throw new Error('Nothing is for sale');
  let eligibility = {};
  if (Capacitor.getPlatform() === 'ios') {
    eligibility = await Purchases.checkTrialOrIntroductoryPriceEligibility({ productIdentifiers: packages.map((p) => p.product.identifier) }).catch(() => ({}));
  }
  return packages.map((p) => {
    const { identifier, priceString, pricePerMonthString, introPrice, subscriptionPeriod } = p.product;
    const { text, months } = periodOf(subscriptionPeriod);
    const eligible = Capacitor.getPlatform() !== 'ios' || eligibility[identifier]?.status === 2; // 2 is "eligible"
    return { id: p.identifier, price: priceString, period: text, months, perMonth: months > 1 && months < Infinity ? pricePerMonthString : null, trial: trialOf(introPrice, eligible), package: p };
  }).sort((a, b) => b.months - a.months);
}

// Opens the store's own payment sheet. Answers "bought", "cancelled", "waiting" (someone else must approve it) or "failed".
export async function buyPlan(plan) {
  try {
    const { customerInfo } = await Purchases.purchasePackage({ aPackage: plan.package });
    return hasPro(customerInfo) ? 'bought' : 'failed';
  } catch (e) {
    if (e.userCancelled || e.code === '1') return 'cancelled';
    if (e.code === '20') return 'waiting';
    if (e.code === '6' && await restorePurchases()) return 'bought'; // already paid for with this store account
    console.error('Purchase failed:', e);
    return 'failed';
  }
}

// Throws when the store can't be reached, so that isn't mistaken for having nothing to restore
export async function restorePurchases() {
  if (!account) throw new Error('The store is not ready');
  return hasPro((await Purchases.restorePurchases()).customerInfo);
}
