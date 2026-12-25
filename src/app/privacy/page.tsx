import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy – Payment Tracker",
  description: "What Payment Tracker stores, why, and how to have it deleted",
};

const CONTACT_EMAIL = "feyizoglutolgahan@gmail.com";

interface Policy {
  lang: "en" | "tr";
  title: string;
  updated: string;
  intro: string;
  sections: { heading: string; items: string[] }[];
  contactHeading: string;
  contact: string;
}

// Both languages are on the page: it is read by people who have not signed in or picked a language.
const POLICIES: Policy[] = [
  {
    lang: "en",
    title: "Privacy Policy",
    updated: "Last updated: 25 December 2026",
    intro:
      "Payment Tracker (PayTrack) is a personal, non-commercial app for tracking payments, shared expenses and savings. This policy covers the website and the mobile app.",
    sections: [
      {
        heading: "What we store",
        items: [
          "From your Google account, when you sign in: your name, email address and profile picture. We do not ask for access to your Gmail, contacts, calendar or files.",
          "What you enter: payments, recurring entries, savings and assets, teams, events, shared expenses and vocabulary words.",
          "If you turn on notifications: a push token for your phone or browser.",
          "On your own device: your session, language, currency, theme, app lock and game settings, a copy of your word list for Word Race and, for the Android home-screen widget, a copy of your upcoming payments and the names of the people in your teams.",
        ],
      },
      {
        heading: "How we use it",
        items: [
          "To sign you in, show your records and send the payment, word and asset reminders.",
          "We do not sell your data, show ads, use analytics trackers or use your data to train AI models.",
          "Data from your Google account is used only for signing you in, emailing you payment reminders, letting people find you by email when they invite you, and showing who you are to the people you share with.",
        ],
      },
      {
        heading: "Who can see it",
        items: [
          "People in your teams see your name, email address, profile picture and the records shared there. People in your events see your name, email address and the expenses there.",
          "Names, amounts and banks of payments, assets and shared expenses are stored encrypted, so they cannot be read in the database. The key is kept on our server, not in the database. This is not end-to-end encryption: the developer runs the server and could technically decrypt them.",
          "Your name, email address, teams, dates, currencies and vocabulary words are not encrypted. The developer runs the database and can access them to maintain the app.",
          "Reminder emails and notifications contain the names and amounts of the payments that are due, and pass through the services below.",
          "Service providers process data for us: Google (sign-in and notifications), Vercel (hosting), Supabase (database), Resend (reminder emails), Expo (notifications and app updates), and Apple and your browser's push service (notifications).",
          "Your device, or our server if that fails, looks up the words you add in a public dictionary service (dictionaryapi.dev). That service sees the word and the IP address the request comes from, not your name or email address.",
        ],
      },
      {
        heading: "Keeping and deleting data",
        items: [
          "Your data is kept until you delete it or delete your account.",
          "You can delete your account at any time with “Delete my account”: in the account menu on the website, in Settings in the mobile app. You can also write to the address below for that, or to get a copy of your data or correct it.",
          "Deleting an account deletes your payments, recurring entries, assets and words, also the ones in teams. A team or event you created passes to someone who is still in it, and is deleted when no other account is in it. In events that stay, your expenses stay so that the balances of the others do not change, but your name and email address are removed from them.",
          "You can remove the app's access to your Google account at any time at myaccount.google.com/connections.",
        ],
      },
    ],
    contactHeading: "Contact",
    contact: "Questions and deletion requests:",
  },
  {
    lang: "tr",
    title: "Gizlilik Politikası",
    updated: "Son güncelleme: 25 Aralık 2026",
    intro:
      "Payment Tracker (PayTrack); ödemeleri, ortak harcamaları ve birikimleri takip etmek için yapılmış, ticari olmayan kişisel bir uygulamadır. Bu politika web sitesini ve mobil uygulamayı kapsar.",
    sections: [
      {
        heading: "Sakladığımız veriler",
        items: [
          "Giriş yaptığında Google hesabından: adın, e-posta adresin ve profil fotoğrafın. Gmail, kişiler, takvim veya dosyalarına erişim istemeyiz.",
          "Senin girdiklerin: ödemeler, düzenli kayıtlar, birikim ve varlıklar, takımlar, etkinlikler, ortak harcamalar ve kelimeler.",
          "Bildirimleri açarsan: telefonunun veya tarayıcının bildirim anahtarı.",
          "Kendi cihazında: oturumun, dil, para birimi, tema, uygulama kilidi ve oyun ayarların, Kelime Yarışı için kelime listenin bir kopyası ve Android ana ekran widget'ı için yaklaşan ödemelerinin ve takımlarındaki kişilerin adlarının bir kopyası.",
        ],
      },
      {
        heading: "Verileri nasıl kullanıyoruz",
        items: [
          "Giriş yapman, kayıtlarını görmen ve ödeme, kelime ve varlık hatırlatmalarını alman için.",
          "Verilerini satmayız, reklam göstermeyiz, analiz takipçisi kullanmayız ve verilerinle yapay zekâ modeli eğitmeyiz.",
          "Google hesabından gelen veriler yalnızca giriş yapman, sana ödeme hatırlatma e-postası göndermek, seni davet edenlerin e-posta adresinle bulabilmesi ve paylaşım yaptığın kişilere kim olduğunu göstermek için kullanılır.",
        ],
      },
      {
        heading: "Verileri kimler görebilir",
        items: [
          "Takımlarındaki kişiler adını, e-posta adresini, profil fotoğrafını ve orada paylaşılan kayıtları görür. Etkinliklerindeki kişiler adını, e-posta adresini ve oradaki harcamaları görür.",
          "Ödemelerin, varlıkların ve ortak harcamaların adları, tutarları ve bankaları şifreli saklanır; veritabanında okunamaz. Anahtar veritabanında değil, sunucumuzda durur. Bu uçtan uca şifreleme değildir: sunucuyu geliştirici yönetir ve teknik olarak bunları çözebilir.",
          "Adın, e-posta adresin, takımların, tarihler, para birimleri ve kelimelerin şifreli değildir. Veritabanını geliştirici yönetir ve uygulamanın bakımı için bunlara erişebilir.",
          "Hatırlatma e-postaları ve bildirimleri, günü gelen ödemelerin adını ve tutarını içerir ve aşağıdaki hizmetlerden geçer.",
          "Verileri bizim için işleyen hizmetler: Google (giriş ve bildirimler), Vercel (barındırma), Supabase (veritabanı), Resend (hatırlatma e-postaları), Expo (bildirimler ve uygulama güncellemeleri), Apple ve tarayıcının bildirim hizmeti (bildirimler).",
          "Eklediğin kelimeleri cihazın, bu olmazsa sunucumuz, herkese açık bir sözlük hizmetinde (dictionaryapi.dev) arar. Bu hizmet kelimeyi ve isteğin geldiği IP adresini görür; adını ve e-posta adresini görmez.",
        ],
      },
      {
        heading: "Saklama ve silme",
        items: [
          "Verilerin, sen onları veya hesabını silene kadar saklanır.",
          "Hesabını istediğin zaman “Hesabımı sil” ile silebilirsin: web sitesinde hesap menüsünde, mobil uygulamada Ayarlar'da. Bunun için veya verilerinin kopyasını almak ya da düzeltmek için aşağıdaki adrese de yazabilirsin.",
          "Hesabın silinince ödemelerin, düzenli kayıtların, varlıkların ve kelimelerin, takımlardakiler dahil silinir. Oluşturduğun takım veya etkinlik orada kalan bir kişiye geçer; başka hesap yoksa silinir. Kalan etkinliklerde, diğerlerinin bakiyesi değişmesin diye harcamaların kalır, ama adın ve e-posta adresin kaldırılır.",
          "Uygulamanın Google hesabına erişimini istediğin zaman myaccount.google.com/connections adresinden kaldırabilirsin.",
        ],
      },
    ],
    contactHeading: "İletişim",
    contact: "Sorular ve silme talepleri:",
  },
];

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <nav className="mb-8 flex items-center justify-between text-sm font-medium text-blue-600 dark:text-blue-400">
        <Link href="/">PayTrack</Link>
        <a href="#tr">Türkçe</a>
      </nav>
      {POLICIES.map((p) => (
        <article key={p.lang} id={p.lang} lang={p.lang} className="mb-16">
          <h1 className="text-3xl font-bold text-gray-900">{p.title}</h1>
          <p className="mt-1 text-sm text-gray-500">{p.updated}</p>
          <p className="mt-4 text-gray-700">{p.intro}</p>
          {p.sections.map((s) => (
            <section key={s.heading} className="mt-8">
              <h2 className="text-lg font-semibold text-gray-900">{s.heading}</h2>
              <ul className="mt-2 list-disc space-y-2 pl-5 text-gray-700">
                {s.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </section>
          ))}
          <section className="mt-8">
            <h2 className="text-lg font-semibold text-gray-900">{p.contactHeading}</h2>
            <p className="mt-2 text-gray-700">
              {p.contact}{" "}
              <a href={`mailto:${CONTACT_EMAIL}`} className="text-blue-600 underline dark:text-blue-400">
                {CONTACT_EMAIL}
              </a>
            </p>
          </section>
        </article>
      ))}
    </main>
  );
}
