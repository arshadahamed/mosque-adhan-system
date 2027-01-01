import "dotenv/config";
import { PrismaClient, Role, MosqueStatus } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function hash(password: string) {
  return bcrypt.hash(password, 12);
}

/** The sample accounts get your own passwords, so no copy of the project tells anybody how to sign in. */
function ownPassword(setting: string) {
  const password = process.env[setting] ?? "";
  if (password.length < 8) throw new Error(`Set ${setting} in apps/api/.env first, with at least 8 characters.`);
  return password;
}

function isLeap(year: number) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function prayerDays(
  year: number,
  base: { fajr: string; shuruq: string; dhuhr: string; asr: string; maghrib: string; isha: string }[]
) {
  const counts = [31, isLeap(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const days: Array<{
    month: number;
    day: number;
    fajr: string;
    shuruq: string;
    dhuhr: string;
    asr: string;
    maghrib: string;
    isha: string;
  }> = [];
  for (let m = 1; m <= 12; m++) {
    const t = base[m - 1];
    for (let d = 1; d <= counts[m - 1]; d++) {
      days.push({ month: m, day: d, ...t });
    }
  }
  return days;
}

function daysFromNow(days: number, hourUtc: number): Date {
  const d = new Date(Date.now() + days * 86_400_000);
  d.setUTCHours(hourUtc, 0, 0, 0);
  return d;
}

const COLOMBO_TIMES = [
  { fajr: "05:30", shuruq: "06:50", dhuhr: "12:15", asr: "15:30", maghrib: "18:00", isha: "19:15" },
  { fajr: "05:20", shuruq: "06:40", dhuhr: "12:15", asr: "15:35", maghrib: "18:10", isha: "19:25" },
  { fajr: "05:05", shuruq: "06:25", dhuhr: "12:10", asr: "15:35", maghrib: "18:20", isha: "19:35" },
  { fajr: "04:50", shuruq: "06:08", dhuhr: "12:05", asr: "15:30", maghrib: "18:25", isha: "19:40" },
  { fajr: "04:40", shuruq: "05:55", dhuhr: "12:00", asr: "15:25", maghrib: "18:30", isha: "19:45" },
  { fajr: "04:38", shuruq: "05:50", dhuhr: "12:00", asr: "15:25", maghrib: "18:32", isha: "19:47" },
  { fajr: "04:42", shuruq: "05:55", dhuhr: "12:02", asr: "15:28", maghrib: "18:30", isha: "19:45" },
  { fajr: "04:50", shuruq: "06:05", dhuhr: "12:05", asr: "15:32", maghrib: "18:25", isha: "19:40" },
  { fajr: "05:00", shuruq: "06:15", dhuhr: "12:05", asr: "15:32", maghrib: "18:15", isha: "19:30" },
  { fajr: "05:10", shuruq: "06:28", dhuhr: "12:10", asr: "15:30", maghrib: "18:05", isha: "19:20" },
  { fajr: "05:22", shuruq: "06:40", dhuhr: "12:12", asr: "15:25", maghrib: "17:58", isha: "19:12" },
  { fajr: "05:30", shuruq: "06:50", dhuhr: "12:15", asr: "15:25", maghrib: "17:55", isha: "19:10" },
];

const PARIS_TIMES = [
  { fajr: "06:30", shuruq: "08:20", dhuhr: "12:50", asr: "15:00", maghrib: "17:20", isha: "18:50" },
  { fajr: "06:00", shuruq: "07:40", dhuhr: "12:50", asr: "15:30", maghrib: "18:10", isha: "19:50" },
  { fajr: "05:20", shuruq: "06:55", dhuhr: "12:45", asr: "16:00", maghrib: "19:00", isha: "20:40" },
  { fajr: "04:30", shuruq: "06:05", dhuhr: "12:40", asr: "16:30", maghrib: "19:50", isha: "21:30" },
  { fajr: "03:40", shuruq: "05:25", dhuhr: "12:40", asr: "17:00", maghrib: "20:40", isha: "22:30" },
  { fajr: "03:10", shuruq: "05:00", dhuhr: "12:45", asr: "17:15", maghrib: "21:10", isha: "23:00" },
  { fajr: "03:25", shuruq: "05:10", dhuhr: "12:50", asr: "17:10", maghrib: "21:05", isha: "22:55" },
  { fajr: "04:10", shuruq: "05:55", dhuhr: "12:50", asr: "16:45", maghrib: "20:30", isha: "22:10" },
  { fajr: "05:00", shuruq: "06:40", dhuhr: "12:40", asr: "16:10", maghrib: "19:30", isha: "21:10" },
  { fajr: "05:50", shuruq: "07:25", dhuhr: "12:35", asr: "15:30", maghrib: "18:20", isha: "19:50" },
  { fajr: "06:30", shuruq: "08:05", dhuhr: "12:30", asr: "14:50", maghrib: "17:10", isha: "18:40" },
  { fajr: "06:50", shuruq: "08:35", dhuhr: "12:40", asr: "14:40", maghrib: "16:50", isha: "18:20" },
];

async function main() {
  console.log("Seeding database…");
  const year = new Date().getFullYear();
  // Read all three before anything is saved, so a missing one leaves the database as it was.
  const passwords = {
    admin: ownPassword("SEED_ADMIN_PASSWORD"),
    imam: ownPassword("SEED_IMAM_PASSWORD"),
    staff: ownPassword("SEED_STAFF_PASSWORD"),
  };

  // ── Users ─────────────────────────────────────────────────────────────────────
  const admin = await prisma.user.upsert({
    where: { email: "admin@mawaqit.local" },
    update: {},
    create: {
      email: "admin@mawaqit.local",
      passwordHash: await hash(passwords.admin),
      firstName: "Platform",
      lastName: "Admin",
      role: Role.SUPER_ADMIN,
      emailVerified: true,
      status: "active",
    },
  });
  console.log(`✓ SUPER_ADMIN: ${admin.email}`);

  const mosqueAdmin = await prisma.user.upsert({
    where: { email: "imam@alazhar.lk" },
    update: {},
    create: {
      email: "imam@alazhar.lk",
      passwordHash: await hash(passwords.imam),
      firstName: "Mohamed",
      lastName: "Rasheed",
      role: Role.MOSQUE_ADMIN,
      emailVerified: true,
      status: "active",
    },
  });
  console.log(`✓ MOSQUE_ADMIN: ${mosqueAdmin.email}`);

  const staffUser = await prisma.user.upsert({
    where: { email: "staff@paris-mosque.fr" },
    update: {},
    create: {
      email: "staff@paris-mosque.fr",
      passwordHash: await hash(passwords.staff),
      firstName: "Karim",
      lastName: "Benali",
      role: Role.STAFF,
      emailVerified: true,
      status: "active",
    },
  });
  console.log(`✓ STAFF: ${staffUser.email}`);

  // ── Mosque 1: Al Azhar, Sri Lanka ─────────────────────────────────────────────
  const mosque1 = await prisma.mosque.upsert({
    where: { slug: "al-azhar-galgamuwa" },
    update: { status: MosqueStatus.ONLINE, phone: "+94370000001", email: "alazhar@example.com" },
    create: {
      slug: "al-azhar-galgamuwa",
      name: "Al Azhar Jumma Masjid",
      address: "Main Street, Galgamuwa",
      city: "Galgamuwa",
      zipcode: "60470",
      countryCode: "LK",
      latitude: 8.0003,
      longitude: 80.3167,
      timezone: "Asia/Colombo",
      phone: "+94370000001",
      email: "alazhar@example.com",
      website: "https://alazhar.example.com",
      paymentUrl: "https://donate.alazhar.example.com",
      associationName: "Islamic Society of Galgamuwa",
      showOnMap: true,
      status: MosqueStatus.ONLINE,
      facilities: {
        parking: true,
        womenSpace: true,
        handicap: false,
        wudu: true,
        quranClasses: true,
      },
      capacityMen: 500,
      capacityWomen: 200,
    },
  });
  console.log(`✓ Mosque 1: ${mosque1.name}`);

  await prisma.mosqueConfig.upsert({
    where: { mosqueId: mosque1.id },
    update: {},
    create: {
      mosqueId: mosque1.id,
      regional: { timezone: "Asia/Colombo", dst: "auto", hijriAdjust: 0, timeFormat: "12", tempUnit: "C" },
      offsets: { fajr: 0, shuruq: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 },
      athan: {
        source: "Mecca — Sheikh Ali Ahmed Molla",
        duration: 3,
        preAdhanMins: 10,
        fajrEnabled: true,
        dhuhrEnabled: true,
        asrEnabled: true,
        maghribEnabled: true,
        ishaEnabled: true,
      },
      iqama: {
        enabled: true,
        countdown: true,
        displaySecs: 15,
        sound: "Samover",
        fajr: { mode: "delay", value: 20 },
        dhuhr: { mode: "delay", value: 15 },
        asr: { mode: "delay", value: 15 },
        maghrib: { mode: "delay", value: 5 },
        isha: { mode: "delay", value: 15 },
      },
      jumua: { enabled: true, time1: "12:30", times: ["12:30"], reminder: true, blockScreen: true, duration: 35 },
      durations: { fajr: 15, dhuhr: 12, asr: 12, maghrib: 10, isha: 15 },
      display: {
        cityName: true,
        logo: true,
        footer: true,
        prayersOnScreen: true,
        blackScreen: true,
        hijriDate: true,
        temperature: true,
        theme: "default",
        wallpaper: "void",
      },
      content: {
        closeAfterAthan: true,
        invocationsAfterSunnah: true,
        dhikrDurationMins: 5,
        randomHadith: true,
        announcementShowcase: {
          enabled: true,
          intervalGapSec: 90,
          defaultDurationSec: 20,
          pauseBeforeAdhanMins: 5,
          showPrayerMiniBar: true,
          showProgressBar: true,
          allowVideoSound: false,
          defaultLayout: "split",
        },
      },
      eid: {
        screenMode: "auto",
        time1: "07:15",
        imam1: "Sheikh Mohamed Rasheed",
        location1: "Main Prayer Hall",
        time2: "08:30",
        imam2: "Imam Abdul Rahman",
        location2: "Main Sanctuary & Courtyard",
        fitranaAmount: "LKR 1,200 per person",
        qurbaniNote: "Qurbani meat distribution starts at 11:30 AM at the Community Courtyard.",
        venueNote: "Overflow parking behind Masjid Road · Sisters entrance via East Gate.",
        imsak: 10,
      },
    },
  });

  await prisma.subscription.upsert({
    where: { mosqueId: mosque1.id },
    update: {},
    create: { mosqueId: mosque1.id, plan: "free", status: "active" },
  });

  await prisma.mosqueUser.upsert({
    where: { userId_mosqueId: { userId: admin.id, mosqueId: mosque1.id } },
    update: {},
    create: { userId: admin.id, mosqueId: mosque1.id, role: Role.SUPER_ADMIN },
  });
  await prisma.mosqueUser.upsert({
    where: { userId_mosqueId: { userId: mosqueAdmin.id, mosqueId: mosque1.id } },
    update: {},
    create: { userId: mosqueAdmin.id, mosqueId: mosque1.id, role: Role.MOSQUE_ADMIN },
  });

  const existing1 = await prisma.prayerSchedule.findUnique({ where: { mosqueId_year: { mosqueId: mosque1.id, year } } });
  if (!existing1) {
    await prisma.prayerSchedule.create({
      data: { mosqueId: mosque1.id, source: "CALENDAR", year, days: { create: prayerDays(year, COLOMBO_TIMES) } },
    });
    console.log(`✓ Prayer schedule ${year} created for mosque 1`);
  } else {
    console.log(`✓ Prayer schedule ${year} already exists for mosque 1`);
  }

  for (const ann of [
    {
      title: "Community Quran & Family Night",
      subtitle: "Weekly Tafsir & Courtyard Dinner · All Families Welcome",
      content:
        "Join Sheikh Rasheed every Friday after Maghrib for Surah Al-Kahf reflections followed by community dinner. Dedicated seating available for brothers, sisters, and youth.",
      type: "IMAGE" as const,
      imageUrl: "/images/mosque-courtyard.jpg",
      durationSec: 20,
      details: {
        category: "Community Notice",
        dateLabel: "Every Friday · After Maghrib",
        location: "Main Prayer Hall & Courtyard",
        speakerOrContact: "Sheikh Mohamed Rasheed",
        layout: "split",
        mediaFit: "contain",
        accentColor: "gold",
        showDetails: true,
      },
      enabled: true,
      onMainScreen: true,
      onMobile: true,
      sortOrder: 0,
    },
    {
      title: "Jumu'ah Khutbah & Prayer Schedule",
      subtitle: "First Khutbah 12:30 PM · Please Arrive Early",
      content:
        "Jumu'ah Khutbah begins every Friday at 12:30 PM. Please keep mobile phones on silent, fill the front rows first, and utilize the overflow parking behind Masjid Road.",
      type: "IMAGE" as const,
      imageUrl: "/images/hero-mosque-display.jpg",
      durationSec: 20,
      details: {
        category: "Khutbah & Lecture",
        dateLabel: "Fridays · 12:30 PM",
        location: "Main Sanctuary & Sisters Wing",
        speakerOrContact: "Mosque Office · +94 37 000 0001",
        layout: "cinema",
        mediaFit: "cover",
        accentColor: "emerald",
        showDetails: true,
      },
      enabled: true,
      onMainScreen: true,
      onMobile: true,
      sortOrder: 1,
    },
    {
      title: "Weekend Quran & Tajweed Madrasa",
      subtitle: "Registration Open for Ages 5–15",
      content:
        "Structured Quran recitation, Tajweed, and Islamic manners classes every Saturday morning with qualified teachers.",
      type: "TEXT" as const,
      durationSec: 18,
      details: {
        category: "Quran & Youth",
        dateLabel: "Saturdays · 9:00 AM – 12:00 PM",
        location: "Learning Wing Classrooms",
        speakerOrContact: "Education Coordinator",
        layout: "card",
        accentColor: "sky",
        showDetails: true,
      },
      enabled: true,
      onMainScreen: true,
      onMobile: true,
      sortOrder: 2,
    },
    {
      title: "Mosque Renovation Fund",
      content: "Help us upgrade the prayer hall carpet and sound system. Donate via the QR code below.",
      type: "TEXT" as const,
      enabled: false,
      onMainScreen: false,
      onMobile: true,
      sortOrder: 3,
    },
  ]) {
    const existing = await prisma.announcement.findFirst({ where: { mosqueId: mosque1.id, title: ann.title } });
    if (!existing) await prisma.announcement.create({ data: { mosqueId: mosque1.id, ...ann } });
  }
  console.log("✓ Announcements for mosque 1");

  const fm1existing = await prisma.flashMessage.findFirst({ where: { mosqueId: mosque1.id } });
  if (!fm1existing) {
    await prisma.flashMessage.createMany({
      data: [
        { mosqueId: mosque1.id, content: "Please silence your mobile phones before entering the prayer hall.", enabled: true },
        { mosqueId: mosque1.id, content: "Straighten your rows and close the gaps before Iqamah begins.", enabled: true },
        { mosqueId: mosque1.id, content: "Overflow parking is available behind the masjid on Fridays.", enabled: false },
      ],
    });
  }
  console.log("✓ Flash messages for mosque 1");

  const ev1existing = await prisma.event.findFirst({ where: { mosqueId: mosque1.id } });
  if (!ev1existing) {
    await prisma.event.createMany({
      data: [
        { mosqueId: mosque1.id, title: "Weekly Surah Al-Kahf Tafsir", description: "Interactive reflections with Sheikh Rasheed after Maghrib.", category: "Tafsir", startsAt: daysFromNow(2, 13), endsAt: daysFromNow(2, 14), location: "Main Prayer Hall" },
        { mosqueId: mosque1.id, title: "Youth Quran Recitation Circle", description: "Tajweed workshop and mentorship for youth ages 10–18.", category: "Youth", startsAt: daysFromNow(5, 4), endsAt: daysFromNow(5, 6), location: "Learning Wing" },
        { mosqueId: mosque1.id, title: "Community Sadaqah & Dinner", description: "Monthly community gathering supporting local families.", category: "Charity", startsAt: daysFromNow(9, 13), endsAt: daysFromNow(9, 16), location: "Community Hall" },
      ],
    });
  }
  console.log("✓ Events for mosque 1");

  const img1existing = await prisma.mosqueImage.findFirst({ where: { mosqueId: mosque1.id } });
  if (!img1existing) {
    await prisma.mosqueImage.createMany({
      data: [
        { mosqueId: mosque1.id, url: "/images/hero-mosque-display.jpg", kind: "interior" },
        { mosqueId: mosque1.id, url: "/images/mosque-courtyard.jpg", kind: "exterior" },
        { mosqueId: mosque1.id, url: "/images/auth-sanctuary.jpg", kind: "gallery" },
      ],
    });
  }
  console.log("✓ Gallery images for mosque 1");

  // ── Mosque 2: Grande Mosquée de Paris ─────────────────────────────────────────
  const mosque2 = await prisma.mosque.upsert({
    where: { slug: "grande-mosquee-paris" },
    update: { status: MosqueStatus.ONLINE },
    create: {
      slug: "grande-mosquee-paris",
      name: "Grande Mosquée de Paris",
      address: "2 Place du Puits de l'Ermite",
      city: "Paris",
      zipcode: "75005",
      countryCode: "FR",
      latitude: 48.8416,
      longitude: 2.3548,
      timezone: "Europe/Paris",
      phone: "+33143312015",
      email: "contact@mosqueedeparis.net",
      website: "https://mosqueedeparis.net",
      associationName: "Association Culturelle de la Grande Mosquée de Paris",
      showOnMap: true,
      status: MosqueStatus.ONLINE,
      facilities: {
        parking: false,
        womenSpace: true,
        handicap: true,
        wudu: true,
        quranClasses: true,
      },
      capacityMen: 3000,
      capacityWomen: 1500,
      constructionYear: 1926,
    },
  });
  console.log(`✓ Mosque 2: ${mosque2.name}`);

  await prisma.mosqueConfig.upsert({
    where: { mosqueId: mosque2.id },
    update: {},
    create: {
      mosqueId: mosque2.id,
      regional: { timezone: "Europe/Paris", dst: "auto", hijriAdjust: 0, timeFormat: "24", tempUnit: "C" },
      offsets: { fajr: 0, shuruq: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 },
      athan: {
        source: "Medina — Sheikh Ali Nufais",
        duration: 3,
        preAdhanMins: 10,
        fajrEnabled: true,
        dhuhrEnabled: true,
        asrEnabled: true,
        maghribEnabled: true,
        ishaEnabled: true,
      },
      iqama: {
        enabled: true,
        countdown: true,
        displaySecs: 15,
        sound: "Samover",
        fajr: { mode: "delay", value: 25 },
        dhuhr: { mode: "delay", value: 15 },
        asr: { mode: "delay", value: 15 },
        maghrib: { mode: "delay", value: 5 },
        isha: { mode: "delay", value: 15 },
      },
      jumua: { enabled: true, time1: "13:00", time2: "14:30", times: ["13:00", "14:30"], reminder: true, blockScreen: true, duration: 40 },
      durations: { fajr: 15, dhuhr: 12, asr: 12, maghrib: 10, isha: 15 },
      display: {
        cityName: true,
        logo: true,
        footer: true,
        prayersOnScreen: true,
        blackScreen: true,
        hijriDate: true,
        temperature: true,
        theme: "green",
        wallpaper: "green",
      },
      content: {
        closeAfterAthan: true,
        invocationsAfterSunnah: true,
        dhikrDurationMins: 5,
        randomHadith: true,
        announcementShowcase: {
          enabled: true,
          intervalGapSec: 120,
          defaultDurationSec: 20,
          pauseBeforeAdhanMins: 5,
          showPrayerMiniBar: true,
          showProgressBar: true,
          allowVideoSound: false,
          defaultLayout: "split",
        },
      },
      eid: {
        screenMode: "auto",
        time1: "07:30",
        imam1: "Imam de la Grande Mosquée",
        location1: "Grande Salle de Prière",
        time2: "09:00",
        location2: "Patio & Jardins",
        fitranaAmount: "7 € par personne",
        qurbaniNote: "L'aumône de l'Aïd et les conseils pratiques sont disponibles à l'accueil.",
        venueNote: "Accès métro Place Monge / Censier-Daubenton · Entrée familles porte Est.",
        imsak: 10,
      },
    },
  });

  await prisma.subscription.upsert({
    where: { mosqueId: mosque2.id },
    update: {},
    create: { mosqueId: mosque2.id, plan: "premium", status: "active" },
  });

  await prisma.mosqueUser.upsert({
    where: { userId_mosqueId: { userId: admin.id, mosqueId: mosque2.id } },
    update: {},
    create: { userId: admin.id, mosqueId: mosque2.id, role: Role.SUPER_ADMIN },
  });
  await prisma.mosqueUser.upsert({
    where: { userId_mosqueId: { userId: staffUser.id, mosqueId: mosque2.id } },
    update: {},
    create: { userId: staffUser.id, mosqueId: mosque2.id, role: Role.STAFF },
  });

  const existing2 = await prisma.prayerSchedule.findUnique({ where: { mosqueId_year: { mosqueId: mosque2.id, year } } });
  if (!existing2) {
    await prisma.prayerSchedule.create({
      data: { mosqueId: mosque2.id, source: "CALENDAR", year, days: { create: prayerDays(year, PARIS_TIMES) } },
    });
    console.log(`✓ Prayer schedule ${year} for mosque 2`);
  }

  for (const ann of [
    { title: "Salat Al-Jumu'ah", content: "Khutba en arabe et en français. Deux sessions : 13h00 et 14h30.", type: "TEXT" as const, enabled: true, onMainScreen: true, onMobile: true, sortOrder: 1 },
    { title: "Cours d'arabe pour adultes", content: "Inscriptions ouvertes pour les cours d'arabe du niveau débutant au avancé.", type: "TEXT" as const, enabled: true, onMainScreen: true, onMobile: true, sortOrder: 2 },
  ]) {
    const existing = await prisma.announcement.findFirst({ where: { mosqueId: mosque2.id, title: ann.title } });
    if (!existing) await prisma.announcement.create({ data: { mosqueId: mosque2.id, ...ann } });
  }
  console.log("✓ Announcements for mosque 2");

  const fm2existing = await prisma.flashMessage.findFirst({ where: { mosqueId: mosque2.id } });
  if (!fm2existing) {
    await prisma.flashMessage.createMany({
      data: [
        { mosqueId: mosque2.id, content: "Veuillez éteindre vos téléphones pendant la prière.", enabled: true },
        { mosqueId: mosque2.id, content: "La bibliothèque et le salon de thé sont ouverts de 10h à 21h.", enabled: true },
      ],
    });
  }
  console.log("✓ Flash messages for mosque 2");

  const ev2existing = await prisma.event.findFirst({ where: { mosqueId: mosque2.id } });
  if (!ev2existing) {
    await prisma.event.createMany({
      data: [
        { mosqueId: mosque2.id, title: "Conférence sur la spiritualité islamique", description: "Échange et conférence avec des érudits invités.", category: "Lecture", startsAt: daysFromNow(3, 15), endsAt: daysFromNow(3, 17), location: "Salle de conférences" },
        { mosqueId: mosque2.id, title: "Cercle d'apprentissage du Coran", description: "Session hebdomadaire ouverte à tous les niveaux.", category: "Quran Class", startsAt: daysFromNow(6, 10), endsAt: daysFromNow(6, 12), location: "Bibliothèque" },
      ],
    });
  }
  console.log("✓ Events for mosque 2");

  // ── Mosque 3: Al Noor Mosque, Sharjah (offline) ───────────────────────────────
  const mosque3 = await prisma.mosque.upsert({
    where: { slug: "al-noor-dubai" },
    update: {},
    create: {
      slug: "al-noor-dubai",
      name: "Al Noor Mosque",
      address: "Khalid Lagoon, Sharjah",
      city: "Sharjah",
      zipcode: "00000",
      countryCode: "AE",
      latitude: 25.3462,
      longitude: 55.3793,
      timezone: "Asia/Dubai",
      phone: "+97165555555",
      email: "alnoor@example.ae",
      showOnMap: true,
      status: MosqueStatus.OFFLINE,
      facilities: { parking: true, womenSpace: true, handicap: true, wudu: true },
      capacityMen: 800,
      capacityWomen: 400,
    },
  });
  console.log(`✓ Mosque 3: ${mosque3.name} (OFFLINE)`);

  await prisma.mosqueConfig.upsert({
    where: { mosqueId: mosque3.id },
    update: {},
    create: {
      mosqueId: mosque3.id,
      regional: { timezone: "Asia/Dubai", dst: "auto", hijriAdjust: 0, timeFormat: "12", tempUnit: "C" },
      iqama: {
        enabled: true,
        countdown: true,
        displaySecs: 15,
        fajr: { mode: "delay", value: 25 },
        dhuhr: { mode: "delay", value: 20 },
        asr: { mode: "delay", value: 20 },
        maghrib: { mode: "delay", value: 10 },
        isha: { mode: "delay", value: 20 },
      },
      jumua: { enabled: true, time1: "12:15", times: ["12:15"], reminder: true, blockScreen: true, duration: 35 },
      durations: { fajr: 15, dhuhr: 12, asr: 12, maghrib: 10, isha: 15 },
      display: { cityName: true, logo: true, footer: true, prayersOnScreen: true, blackScreen: true, hijriDate: true, temperature: true, theme: "gold", wallpaper: "amber" },
      content: { closeAfterAthan: true, invocationsAfterSunnah: true, dhikrDurationMins: 5, randomHadith: true },
      eid: { imsak: 10 },
    },
  });

  await prisma.subscription.upsert({
    where: { mosqueId: mosque3.id },
    update: {},
    create: { mosqueId: mosque3.id, plan: "free", status: "active" },
  });

  await prisma.mosqueUser.upsert({
    where: { userId_mosqueId: { userId: admin.id, mosqueId: mosque3.id } },
    update: {},
    create: { userId: admin.id, mosqueId: mosque3.id, role: Role.SUPER_ADMIN },
  });

  console.log("\n✅ Seed complete!\n");
  console.log("New accounts have the passwords from your settings. Accounts that were there before keep theirs:");
  console.log("  Super Admin  — admin@mawaqit.local  (SEED_ADMIN_PASSWORD)");
  console.log("  Mosque Admin — imam@alazhar.lk  (SEED_IMAM_PASSWORD)");
  console.log("  Staff        — staff@paris-mosque.fr  (SEED_STAFF_PASSWORD)");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
