import type { Lang } from "./translations";

export interface ExtensionCopy {
  /** Mollie payment description. */
  product: string;
  title: string;
  expires: (date: string) => string;
  expired: (date: string) => string;
  offer: (date: string) => string;
  points: [string, string, string];
  pay: string;
  opening: string;
  failed: string;
  back: string;
  paid: (date: string) => string;
  pending: string;
  notCompleted: string;
  neverExpires: string;
  tooEarly: (date: string) => string;
  freePlan: string;
  upgrade: string;
  mediaGone: string;
}

export const EXTENSION_COPY: Record<Lang, ExtensionCopy> = {
  sl: {
    product: "Guestcam podaljšanje hrambe za 1 leto",
    title: "Podaljšajte hrambo galerije",
    expires: (d) => `Galerija poteče ${d}. Po tem datumu bodo fotografije in videi izbrisani.`,
    expired: (d) => `Galerija je potekla ${d}. Shranjene datoteke bodo izbrisane, če je ne podaljšate.`,
    offer: (d) => `Za 10 € jih hranimo še 1 leto, do ${d}.`,
    points: ["Enkratno plačilo, brez naročnine", "Fotografije, videi in povezava ostanejo enaki", "Vaš paket ostane nespremenjen"],
    pay: "Podaljšaj za 1 leto – 10 €", opening: "Odpiram plačilo …",
    failed: "Plačila ni bilo mogoče odpreti. Poskusite znova ali pišite na info@guestcam.si.",
    back: "Nazaj na galerijo",
    paid: (d) => `Hvala! Plačilo je uspelo. Galerija je shranjena do ${d}.`,
    pending: "Plačilo se še obdeluje. Ko bo potrjeno, se galerija podaljša samodejno. Ponovno plačilo ni potrebno.",
    notCompleted: "Plačilo ni bilo zaključeno in galerija ni bila podaljšana.",
    neverExpires: "Ta galerija nima datuma poteka, zato podaljšanje ni potrebno.",
    tooEarly: (d) => `Galerija je shranjena do ${d}. Podaljšate jo lahko zadnjih 30 dni pred potekom.`,
    freePlan: "Podaljšanje je na voljo za plačane pakete. Brezplačno galerijo lahko nadgradite.",
    upgrade: "Poglej pakete",
    mediaGone: "Galerija je potekla in v njej ni več shranjenih datotek. Pišite nam na info@guestcam.si.",
  },
  hr: {
    product: "Guestcam produženje pohrane za 1 godinu",
    title: "Produžite pohranu galerije",
    expires: (d) => `Galerija istječe ${d}. Nakon tog datuma fotografije i videozapisi bit će izbrisani.`,
    expired: (d) => `Galerija je istekla ${d}. Spremljene datoteke bit će izbrisane ako je ne produžite.`,
    offer: (d) => `Za 10 € čuvamo ih još 1 godinu, do ${d}.`,
    points: ["Jednokratno plaćanje, bez pretplate", "Fotografije, videozapisi i poveznica ostaju isti", "Vaš paket ostaje nepromijenjen"],
    pay: "Produži za 1 godinu – 10 €", opening: "Otvaram plaćanje …",
    failed: "Plaćanje nije moguće otvoriti. Pokušajte ponovno ili pišite na info@guestcam.si.",
    back: "Natrag na galeriju",
    paid: (d) => `Hvala! Plaćanje je uspjelo. Galerija je spremljena do ${d}.`,
    pending: "Plaćanje se još obrađuje. Kad bude potvrđeno, galerija se automatski produžuje. Nije potrebno ponovno plaćati.",
    notCompleted: "Plaćanje nije dovršeno i galerija nije produžena.",
    neverExpires: "Ova galerija nema datum isteka pa produženje nije potrebno.",
    tooEarly: (d) => `Galerija je spremljena do ${d}. Možete je produžiti u zadnjih 30 dana prije isteka.`,
    freePlan: "Produženje je dostupno za plaćene pakete. Besplatnu galeriju možete nadograditi.",
    upgrade: "Pogledaj pakete",
    mediaGone: "Galerija je istekla i u njoj više nema spremljenih datoteka. Pišite nam na info@guestcam.si.",
  },
  sr: {
    product: "Guestcam produženje čuvanja za 1 godinu",
    title: "Produžite čuvanje galerije",
    expires: (d) => `Galerija ističe ${d}. Nakon tog datuma fotografije i video snimci biće obrisani.`,
    expired: (d) => `Galerija je istekla ${d}. Sačuvani fajlovi biće obrisani ako je ne produžite.`,
    offer: (d) => `Za 10 € čuvamo ih još 1 godinu, do ${d}.`,
    points: ["Jednokratno plaćanje, bez pretplate", "Fotografije, video snimci i link ostaju isti", "Vaš paket ostaje nepromenjen"],
    pay: "Produži za 1 godinu – 10 €", opening: "Otvaram plaćanje …",
    failed: "Plaćanje nije moguće otvoriti. Pokušajte ponovo ili pišite na info@guestcam.si.",
    back: "Nazad na galeriju",
    paid: (d) => `Hvala! Plaćanje je uspelo. Galerija je sačuvana do ${d}.`,
    pending: "Plaćanje se još obrađuje. Kada bude potvrđeno, galerija se automatski produžava. Nije potrebno ponovo plaćati.",
    notCompleted: "Plaćanje nije završeno i galerija nije produžena.",
    neverExpires: "Ova galerija nema datum isteka, pa produženje nije potrebno.",
    tooEarly: (d) => `Galerija je sačuvana do ${d}. Možete je produžiti u poslednjih 30 dana pre isteka.`,
    freePlan: "Produženje je dostupno za plaćene pakete. Besplatnu galeriju možete nadograditi.",
    upgrade: "Pogledaj pakete",
    mediaGone: "Galerija je istekla i u njoj više nema sačuvanih fajlova. Pišite nam na info@guestcam.si.",
  },
  de: {
    product: "Guestcam Speicherverlängerung um 1 Jahr",
    title: "Speicherung der Galerie verlängern",
    expires: (d) => `Ihre Galerie läuft am ${d} ab. Danach werden die Fotos und Videos gelöscht.`,
    expired: (d) => `Ihre Galerie ist am ${d} abgelaufen. Die gespeicherten Dateien werden gelöscht, wenn Sie sie nicht verlängern.`,
    offer: (d) => `Für 10 € bewahren wir sie 1 weiteres Jahr auf, bis zum ${d}.`,
    points: ["Einmalige Zahlung, kein Abo", "Fotos, Videos und Link bleiben gleich", "Ihr Paket bleibt unverändert"],
    pay: "Um 1 Jahr verlängern – 10 €", opening: "Zahlung wird geöffnet …",
    failed: "Die Zahlung konnte nicht geöffnet werden. Versuchen Sie es erneut oder schreiben Sie an info@guestcam.si.",
    back: "Zurück zur Galerie",
    paid: (d) => `Danke! Die Zahlung war erfolgreich. Ihre Galerie ist bis zum ${d} gespeichert.`,
    pending: "Die Zahlung wird noch verarbeitet. Nach der Bestätigung wird die Galerie automatisch verlängert. Sie müssen nicht erneut bezahlen.",
    notCompleted: "Die Zahlung wurde nicht abgeschlossen und die Galerie nicht verlängert.",
    neverExpires: "Diese Galerie hat kein Ablaufdatum. Eine Verlängerung ist nicht nötig.",
    tooEarly: (d) => `Ihre Galerie ist bis zum ${d} gespeichert. Verlängern können Sie in den letzten 30 Tagen vor Ablauf.`,
    freePlan: "Die Verlängerung gibt es für bezahlte Pakete. Eine kostenlose Galerie können Sie upgraden.",
    upgrade: "Pakete ansehen",
    mediaGone: "Die Galerie ist abgelaufen und enthält keine gespeicherten Dateien mehr. Schreiben Sie uns an info@guestcam.si.",
  },
  en: {
    product: "Guestcam storage extension, 1 year",
    title: "Extend your gallery storage",
    expires: (d) => `Your gallery expires on ${d}. After that date the photos and videos will be deleted.`,
    expired: (d) => `Your gallery expired on ${d}. The stored files will be deleted unless you extend it.`,
    offer: (d) => `For €10 we'll keep them for 1 more year, until ${d}.`,
    points: ["One-off payment, no subscription", "Your photos, videos and link stay the same", "Your package doesn't change"],
    pay: "Extend for 1 year – €10", opening: "Opening payment…",
    failed: "The payment couldn't be opened. Try again or write to info@guestcam.si.",
    back: "Back to gallery",
    paid: (d) => `Thank you! Your payment went through. Your gallery is stored until ${d}.`,
    pending: "Your payment is still being processed. Once it's confirmed, the gallery is extended automatically. You don't need to pay again.",
    notCompleted: "The payment wasn't completed and the gallery wasn't extended.",
    neverExpires: "This gallery has no expiry date, so it doesn't need extending.",
    tooEarly: (d) => `Your gallery is stored until ${d}. You can extend it during the last 30 days before it expires.`,
    freePlan: "The extension is available for paid packages. You can upgrade a free gallery.",
    upgrade: "See packages",
    mediaGone: "The gallery has expired and no longer has any stored files. Write to us at info@guestcam.si.",
  },
  es: {
    product: "Guestcam: ampliación de almacenamiento 1 año",
    title: "Amplía el almacenamiento de tu galería",
    expires: (d) => `Tu galería caduca el ${d}. Después de esa fecha se eliminarán las fotos y los vídeos.`,
    expired: (d) => `Tu galería caducó el ${d}. Los archivos guardados se eliminarán si no la amplías.`,
    offer: (d) => `Por 10 € los guardamos 1 año más, hasta el ${d}.`,
    points: ["Pago único, sin suscripción", "Las fotos, los vídeos y el enlace no cambian", "Tu paquete sigue igual"],
    pay: "Ampliar 1 año – 10 €", opening: "Abriendo el pago…",
    failed: "No se ha podido abrir el pago. Inténtalo de nuevo o escribe a info@guestcam.si.",
    back: "Volver a la galería",
    paid: (d) => `¡Gracias! El pago se ha realizado. Tu galería está guardada hasta el ${d}.`,
    pending: "El pago aún se está procesando. Cuando se confirme, la galería se ampliará automáticamente. No tienes que volver a pagar.",
    notCompleted: "El pago no se ha completado y la galería no se ha ampliado.",
    neverExpires: "Esta galería no tiene fecha de caducidad, así que no hace falta ampliarla.",
    tooEarly: (d) => `Tu galería está guardada hasta el ${d}. Puedes ampliarla durante los últimos 30 días antes de que caduque.`,
    freePlan: "La ampliación está disponible para paquetes de pago. Puedes mejorar una galería gratuita.",
    upgrade: "Ver paquetes",
    mediaGone: "La galería ha caducado y ya no contiene archivos guardados. Escríbenos a info@guestcam.si.",
  },
};
