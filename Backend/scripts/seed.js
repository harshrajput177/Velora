/**
 * Velora Database Seeder
 * Usage:
 *   node scripts/seed.js           ← seed all data
 *   node scripts/seed.js --drop    ← drop collections first, then seed
 */
"use strict";

require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const User = require("../models/User");
const Companion = require("../models/Companion");
const Wallet = require("../models/Wallet");

const DROP = process.argv.includes("--drop");

const COMPANIONS_SEED = [
  {
    customId: "comp-ananya-01",
    firstName: "Ananya", lastName: "Roy", age: 24,
    gender: "FEMALE", city: "Gurgaon", area: "CyberHub / DLF Phase 2",
    bio: "Warm, empathetic and a passionate cafe connoisseur. I love walking around DLF Phase 2, exploring rooftop dinners, and giving great aesthetic advice while shopping!",
    occupation: "Architect & Cafe Connoisseur",
    hourlyRate: 699, availableNow: true, distanceKm: 1.8, rating: 4.98, reviewCount: 52,
    interests: ["Coffee", "Art", "Shopping", "Architecture", "Night Walks"],
    companionActivities: ["Coffee Dates", "Gallery Walks", "Shopping Trips", "Dinner Outings"],
    photos: [
      "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=800&auto=format",
      "https://images.unsplash.com/photo-1529626455594-4ff0802cfb7e?w=800&auto=format",
      "https://images.unsplash.com/photo-1524638431109-93d95c968f03?w=800&auto=format"
    ],
    voiceIntro: { durationSec: 8, text: "Hi! I'm Ananya. Let's explore the best of Delhi's cafe scene and have a genuinely wonderful time together.", pitch: 1.15, rate: 0.95, accent: "Warm & Charming", language: "English & Hindi" },
    idProofVerified: true
  },
  {
    customId: "comp-tanya-03",
    firstName: "Tanya", lastName: "Mehra", age: 23,
    gender: "FEMALE", city: "Noida", area: "Sector 18 (DLF Mall)",
    bio: "Need someone to shoot your reels, pick the perfect outfit, or accompany you on a stylish evening out? I'm your person! Fashion-forward and totally fun.",
    occupation: "Fashion Stylist & Content Creator",
    hourlyRate: 799, availableNow: true, distanceKm: 3.2, rating: 4.91, reviewCount: 38,
    interests: ["Fashion", "Photos", "Shopping", "Instagram", "Food"],
    companionActivities: ["Shopping Trips", "Reel Shoots", "Fashion Styling", "Brunch Dates"],
    photos: [
      "https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=800&auto=format",
      "https://images.unsplash.com/photo-1517841905240-472988babdf9?w=800&auto=format"
    ],
    voiceIntro: { durationSec: 8, text: "Hey! I'm Tanya. Fashion, food, and great vibes — that's what I bring to every outing. Let's have fun!", pitch: 1.2, rate: 1.0, accent: "Bubbly & Stylish", language: "English & Hindi" },
    idProofVerified: true
  },
  {
    customId: "comp-meera-07",
    firstName: "Meera", lastName: "Kapoor", age: 26,
    gender: "FEMALE", city: "Delhi", area: "Saket (Select Citywalk)",
    bio: "Gentle, non-judgmental presence. Perfect for hospital appointments, solo event companionship, or simply a quiet walk through Lodhi Gardens.",
    occupation: "Clinical Psychologist & Wellness Coach",
    hourlyRate: 499, availableNow: false, distanceKm: 2.1, rating: 4.95, reviewCount: 61,
    interests: ["Books", "Psychology", "Walks", "Meditation", "Film"],
    companionActivities: ["Hospital Visits", "Quiet Walks", "Book Discussions", "Wellness Sessions"],
    photos: [
      "https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?w=800&auto=format",
      "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=800&auto=format"
    ],
    voiceIntro: { durationSec: 8, text: "Hello, I'm Meera. I believe every conversation can be a little healing. Let's spend some peaceful, meaningful time together.", pitch: 1.05, rate: 0.9, accent: "Calm & Thoughtful", language: "English & Hindi" },
    idProofVerified: true
  },
  {
    customId: "comp-rhea-11",
    firstName: "Rhea", lastName: "Sharma", age: 25,
    gender: "FEMALE", city: "Delhi", area: "Hauz Khas Village",
    bio: "Passionate about jazz music, indie poetry gigs, and gallery openings. The perfect plus-one for creative and cultural events in Hauz Khas.",
    occupation: "Jazz Musician & Art Curator",
    hourlyRate: 899, availableNow: true, distanceKm: 1.5, rating: 4.97, reviewCount: 44,
    interests: ["Music", "Art", "Poetry", "Jazz", "Culture"],
    companionActivities: ["Gallery Events", "Live Music", "Poetry Nights", "Art Walks"],
    photos: [
      "https://images.unsplash.com/photo-1488426862026-3ee34a7d66df?w=800&auto=format",
      "https://images.unsplash.com/photo-1502823403499-6ccfcf4fb453?w=800&auto=format"
    ],
    voiceIntro: { durationSec: 8, text: "I'm Rhea — artist, dreamer, and your guide through Delhi's most vibrant cultural corners. Let's create memories.", pitch: 1.1, rate: 0.95, accent: "Artsy & Warm", language: "English & Hindi" },
    idProofVerified: true
  },
  {
    customId: "comp-aryan-02",
    firstName: "Aryan", lastName: "Singh", age: 27,
    gender: "MALE", city: "Gurgaon", area: "Golf Course Road",
    bio: "Sharp conversationalist, well-dressed and punctual. Ideal for corporate dinners, conference plus-ones, or weekend brunch company in Gurgaon.",
    occupation: "Management Consultant",
    hourlyRate: 799, availableNow: true, distanceKm: 2.4, rating: 4.93, reviewCount: 29,
    interests: ["Networking", "Fine Dining", "Sports", "Travel", "Business"],
    companionActivities: ["Corporate Events", "Business Dinners", "Golf Outings", "Brunch"],
    photos: [
      "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=800&auto=format",
      "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=800&auto=format"
    ],
    voiceIntro: { durationSec: 8, text: "Hi, I'm Aryan. Professional, articulate, and always punctual. Whether it's a business dinner or a casual brunch, I'm your man.", pitch: 0.95, rate: 0.95, accent: "Confident & Polished", language: "English & Hindi" },
    idProofVerified: true
  },
  {
    customId: "comp-pooja-05",
    firstName: "Pooja", lastName: "Verma", age: 22,
    gender: "FEMALE", city: "Delhi", area: "Lajpat Nagar",
    bio: "Cheerful foodie who knows every hidden gem in Lajpat Nagar and Khan Market. Let's explore Delhi's street food scene together!",
    occupation: "Food Blogger & Travel Vlogger",
    hourlyRate: 549, availableNow: true, distanceKm: 1.2, rating: 4.88, reviewCount: 71,
    interests: ["Food", "Travel", "Vlogs", "Street Food", "Culture"],
    companionActivities: ["Food Tours", "Street Food Walks", "Travel Companion", "Food Photography"],
    photos: [
      "https://images.unsplash.com/photo-1546961342-ea5f62d5a27b?w=800&auto=format",
      "https://images.unsplash.com/photo-1559620192-032c4bc4674e?w=800&auto=format"
    ],
    voiceIntro: { durationSec: 8, text: "Hey! I'm Pooja. I know the best butter chicken spots, the most instagrammable cafes, and all the hidden gems of Delhi. Let's explore!", pitch: 1.25, rate: 1.0, accent: "Bubbly & Energetic", language: "English & Hindi" },
    idProofVerified: true
  },
  {
    customId: "comp-nikhil-04",
    firstName: "Nikhil", lastName: "Joshi", age: 29,
    gender: "MALE", city: "Delhi", area: "Connaught Place",
    bio: "Weekend adventure guide — cycling in Aravalli hills, midnight drives to Agra, or catching a Sufi concert at Humayun's Tomb. Let's do it!",
    occupation: "Adventure Travel Blogger",
    hourlyRate: 649, availableNow: false, distanceKm: 3.8, rating: 4.86, reviewCount: 33,
    interests: ["Hiking", "Adventure", "Music", "History", "Photography"],
    companionActivities: ["Adventure Trips", "Cycling", "City Explorations", "Concert Companion"],
    photos: [
      "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=800&auto=format",
      "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=800&auto=format"
    ],
    voiceIntro: { durationSec: 8, text: "I'm Nikhil — adventure is my middle name. Ready for an epic night out or a spontaneous road trip? Let's go!", pitch: 0.9, rate: 1.0, accent: "Adventurous & Bold", language: "English & Hindi" },
    idProofVerified: true
  },
  {
    customId: "comp-sara-09",
    firstName: "Sara", lastName: "Khan", age: 24,
    gender: "FEMALE", city: "Gurgaon", area: "Sector 29",
    bio: "Fitness enthusiast and wellness advocate. I offer energetic morning workout partners, yoga sessions, or mindful evening walks.",
    occupation: "Certified Fitness Trainer",
    hourlyRate: 599, availableNow: true, distanceKm: 2.9, rating: 4.9, reviewCount: 48,
    interests: ["Fitness", "Yoga", "Wellness", "Nutrition", "Mindfulness"],
    companionActivities: ["Workout Partner", "Yoga Sessions", "Morning Runs", "Wellness Walks"],
    photos: [
      "https://images.unsplash.com/photo-1500917293891-ef795e70e1f6?w=800&auto=format",
      "https://images.unsplash.com/photo-1524638067-e0da1b04df65?w=800&auto=format"
    ],
    voiceIntro: { durationSec: 8, text: "Hi! I'm Sara. Let's get fit, feel amazing, and have a great time doing it. Ready for a healthy adventure?", pitch: 1.1, rate: 1.0, accent: "Energetic & Positive", language: "English & Hindi" },
    idProofVerified: true
  },
  {
    customId: "comp-dev-06",
    firstName: "Dev", lastName: "Malhotra", age: 31,
    gender: "MALE", city: "Delhi", area: "South Delhi (GK-2)",
    bio: "Sophisticated companion for high-profile events, embassy parties, and cultural galas. Fluent in English, Hindi, and French.",
    occupation: "Diplomat & Event Host",
    hourlyRate: 1299, availableNow: true, distanceKm: 4.2, rating: 4.99, reviewCount: 19,
    interests: ["Diplomacy", "Culture", "Languages", "Fine Arts", "Gastronomy"],
    companionActivities: ["Gala Events", "Embassy Functions", "Cultural Events", "Fine Dining"],
    photos: [
      "https://images.unsplash.com/photo-1529473814998-077b4fec6770?w=800&auto=format",
      "https://images.unsplash.com/photo-1463453091185-61582044d556?w=800&auto=format"
    ],
    voiceIntro: { durationSec: 8, text: "Good evening. I'm Dev. Refined, multilingual, and always impeccably dressed. The perfect companion for your most prestigious occasions.", pitch: 0.85, rate: 0.88, accent: "Sophisticated & Cultured", language: "English, Hindi & French" },
    idProofVerified: true
  },
  {
    customId: "comp-priya-08",
    firstName: "Priya", lastName: "Nair", age: 23,
    gender: "FEMALE", city: "Noida", area: "Sector 62 (Tech Park)",
    bio: "Perfect for tech conferences, hackathons, and office parties. I speak fluent developer — JavaScript, coffee breaks, and debugging frustrations are my love language.",
    occupation: "UX Designer & Tech Community Host",
    hourlyRate: 649, availableNow: false, distanceKm: 5.1, rating: 4.85, reviewCount: 27,
    interests: ["Technology", "Design", "Gaming", "Podcasts", "Startups"],
    companionActivities: ["Tech Events", "Hackathons", "Office Parties", "Gaming Sessions"],
    photos: [
      "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=800&auto=format",
      "https://images.unsplash.com/photo-1487412720507-e7ab37603c6f?w=800&auto=format"
    ],
    voiceIntro: { durationSec: 8, text: "Hey! I'm Priya. Tech nerd by day, great company by night. Let's geek out and have an amazing time at your next event!", pitch: 1.15, rate: 1.05, accent: "Smart & Playful", language: "English & Hindi" },
    idProofVerified: true
  },
  {
    customId: "comp-kabir-10",
    firstName: "Kabir", lastName: "Singh", age: 28,
    gender: "MALE", city: "Delhi", area: "Lodhi Colony",
    bio: "An old soul with a love for Sufi music, Mughal history, and rooftop conversations. Take a heritage walk through Old Delhi with me!",
    occupation: "History Researcher & Tour Guide",
    hourlyRate: 549, availableNow: true, distanceKm: 3.3, rating: 4.92, reviewCount: 36,
    interests: ["History", "Sufi Music", "Architecture", "Philosophy", "Tea"],
    companionActivities: ["Heritage Walks", "Museum Visits", "Sufi Concerts", "Tea Ceremonies"],
    photos: [
      "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=800&auto=format",
      "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=800&auto=format"
    ],
    voiceIntro: { durationSec: 8, text: "Salaam! I'm Kabir. Every corner of Delhi has a story — let me walk you through the timeless ones over a cup of chai.", pitch: 0.9, rate: 0.9, accent: "Deep & Soulful", language: "English, Hindi & Urdu" },
    idProofVerified: true
  },
  {
    customId: "comp-natasha-12",
    firstName: "Natasha", lastName: "D'Souza", age: 25,
    gender: "FEMALE", city: "Delhi", area: "Vasant Kunj",
    bio: "Bilingual companion (English & Spanish) for international events and cross-cultural networking dinners. Polished, witty, and globally minded.",
    occupation: "International Relations Consultant",
    hourlyRate: 999, availableNow: true, distanceKm: 6.0, rating: 4.94, reviewCount: 22,
    interests: ["Travel", "Languages", "International Affairs", "Wine", "Dance"],
    companionActivities: ["International Events", "Networking Dinners", "Cultural Experiences", "Dance Events"],
    photos: [
      "https://images.unsplash.com/photo-1534751516642-a1af1ef26a56?w=800&auto=format",
      "https://images.unsplash.com/photo-1508214751196-bcfd4ca60f91?w=800&auto=format"
    ],
    voiceIntro: { durationSec: 8, text: "Hola! I'm Natasha — the perfect companion for any international occasion. Fluent in English and Spanish, and always ready to charm a room.", pitch: 1.1, rate: 0.95, accent: "Globally Polished", language: "English & Spanish" },
    idProofVerified: true
  }
];

const USERS_SEED = [
  {
    email: "admin@velora.in",
    password: "Admin@Velora2026",
    role: "ADMIN",
    identityVerified: true,
    kycStatus: "VERIFIED"
  },
  {
    email: "kabir@example.com",
    password: "Client@2026",
    role: "CLIENT",
    identityVerified: true,
    kycStatus: "VERIFIED"
  },
  {
    email: "ananya@example.com",
    password: "Companion@2026",
    role: "COMPANION",
    identityVerified: true,
    kycStatus: "VERIFIED"
  }
];

const seed = async () => {
  try {
    console.log("🌱 Velora Seeder Starting...\n");

    await mongoose.connect(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 10000,
      family: 4
    });
    console.log("✅ Connected to MongoDB Atlas\n");

    if (DROP) {
      await Promise.all([
        User.deleteMany({}),
        Companion.deleteMany({}),
        Wallet.deleteMany({})
      ]);
      console.log("🗑️  Dropped: Users, Companions, Wallets\n");
    }

    // ── Seed Users ────────────────────────────────────────────────────────
    const createdUsers = [];
    for (const userData of USERS_SEED) {
      const existing = await User.findOne({ email: userData.email });
      if (existing) {
        console.log(`   ⏭  User already exists: ${userData.email}`);
        createdUsers.push(existing);
        continue;
      }
      const user = await User.create(userData);
      await Wallet.create({ user: user._id, balance: userData.role === "CLIENT" ? 8500 : 0 });
      createdUsers.push(user);
      console.log(`   ✅ Created user: ${userData.email} [${userData.role}]`);
    }

    // Link companion user to Ananya
    const ananyaUser = createdUsers.find((u) => u.email === "ananya@example.com");

    // ── Seed Companions ───────────────────────────────────────────────────
    for (const compData of COMPANIONS_SEED) {
      const existing = await Companion.findOne({ customId: compData.customId });
      if (existing) {
        console.log(`   ⏭  Companion already exists: ${compData.firstName}`);
        continue;
      }
      const companion = await Companion.create({
        ...compData,
        user: compData.customId === "comp-ananya-01" ? ananyaUser?._id : undefined
      });
      console.log(`   ✅ Seeded companion: ${companion.firstName} ${companion.lastName} (${companion.customId})`);
    }

    console.log("\n🎉 Seeding complete!\n");
    console.log("📧 Demo accounts:");
    console.log("   admin@velora.in       | Admin@Velora2026  | ADMIN");
    console.log("   kabir@example.com     | Client@2026       | CLIENT");
    console.log("   ananya@example.com    | Companion@2026    | COMPANION");
    console.log("");
  } catch (err) {
    console.error("❌ Seeder error:", err.message);
    process.exit(1);
  } finally {
    await mongoose.connection.close();
    console.log("🔌 MongoDB connection closed.");
    process.exit(0);
  }
};

seed();
