export interface Bank {
  id: string; // stored with the payment
  name: string;
  site: string;
  android: string; // package name; mobile/app.config.js has to list it too
  appStoreId: string;
  // A link that iOS hands to the bank's app when it is installed. Without the app it opens a web page.
  iosLink?: string;
}

export const BANKS: Bank[] = [
  {
    id: "enpara",
    name: "Enpara",
    site: "https://www.enpara.com",
    android: "com.enparabank.retail",
    appStoreId: "6711348553",
    iosLink: "https://internetsubesi.enpara.com/OpenBankingAppRedirection.aspx",
  },
  {
    id: "garanti",
    name: "Garanti BBVA",
    site: "https://www.garantibbva.com.tr",
    android: "com.garanti.cepsubesi",
    appStoreId: "521117624",
    iosLink: "https://www.garantibbva.com.tr/cs/",
  },
  {
    id: "isbank",
    name: "İş Bankası",
    site: "https://www.isbank.com.tr",
    android: "com.pozitron.iscep",
    appStoreId: "308261752",
    iosLink: "https://iscep.page.link/app",
  },
  {
    id: "qnb",
    name: "QNB",
    site: "https://www.qnb.com.tr",
    android: "com.finansbank.mobile.cepsube",
    appStoreId: "739655617",
    iosLink: "https://internetsubesi.qnb.com.tr/ohvps/gkd.aspx",
  },
  {
    id: "teb",
    name: "TEB",
    site: "https://www.teb.com.tr",
    android: "com.teb",
    appStoreId: "353385550",
    iosLink: "https://www.teb.com.tr/cepteteb-mobil",
  },
  {
    id: "yapikredi",
    name: "Yapı Kredi",
    site: "https://www.yapikredi.com.tr",
    android: "com.ykb.android",
    appStoreId: "458627086",
  },
  {
    id: "ziraat",
    name: "Ziraat Bankası",
    site: "https://www.ziraatbank.com.tr",
    android: "com.ziraat.ziraatmobil",
    appStoreId: "885993234",
    iosLink: "https://www.ziraatbank.com.tr/ziraatmobil",
  },
];

export const bankById = (id: string | null | undefined): Bank | undefined => BANKS.find((bank) => bank.id === id);

export const bankOptions = (none: string) => [{ value: "", label: none }, ...BANKS.map(({ id, name }) => ({ value: id, label: name }))];

/** The bank a request asks to store: null clears it, undefined leaves it alone, false is not a known bank. */
export function readBank(value: unknown): string | null | undefined | false {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  return typeof value === "string" && bankById(value) ? value : false;
}

/** Where an iPhone finds the bank's app. Without a link of its own that is the App Store page, with its Open button. */
export const iosBankUrl = (bank: Bank) => bank.iosLink ?? `https://apps.apple.com/tr/app/id${bank.appStoreId}`;
export const androidStoreUrl = (bank: Bank) => `https://play.google.com/store/apps/details?id=${bank.android}`;
