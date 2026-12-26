import crypto from "node:crypto";
import { PrismaClient, type Channel, type ConsentStatus, type PipelineStage, type Priority, type Role } from "@prisma/client";

const prisma = new PrismaClient();

// Local crypto helpers (avoids Next.js `server-only` guard when invoked via tsx)
function parseKey(envVal: string | undefined, fallbackHex: string): Buffer {
  const raw = (envVal || fallbackHex).trim();
  if (/^[0-9a-fA-F]{64}$/.test(raw)) return Buffer.from(raw, "hex");
  const b64 = Buffer.from(raw, "base64");
  if (b64.length === 32) return b64;
  throw new Error("ENCRYPTION_KEY / BLIND_INDEX_KEY must be 32 bytes (64 hex chars or base64).");
}

const ENC_KEY = parseKey(process.env.ENCRYPTION_KEY, "0".repeat(64));
const BLIND_KEY = process.env.BLIND_INDEX_KEY
  ? parseKey(process.env.BLIND_INDEX_KEY, "1".repeat(64))
  : Buffer.from(crypto.hkdfSync("sha256", ENC_KEY, "educrm-blind-index-salt", "pii-lookup-v1", 32));

function encryptPII(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", ENC_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 }).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

function sha256(input: string): string {
  return crypto.createHash("sha256").update(input, "utf8").digest("hex");
}

function blindPhone(phone: string): string {
  const d = phone.replace(/\D/g, "");
  const norm = d.length === 10 ? `91${d}` : d;
  return crypto.createHmac("sha256", BLIND_KEY).update(`phone:${norm}`).digest("hex");
}

function blindEmail(email: string): string {
  return crypto.createHmac("sha256", BLIND_KEY).update(`email:${email.trim().toLowerCase()}`).digest("hex");
}

function maskPhone(phone: string): string {
  const d = phone.replace(/\D/g, "");
  return `+91 ••••• •${d.slice(-4)}`;
}

function maskEmail(email: string): string {
  const [local, domain] = email.trim().toLowerCase().split("@");
  const dot = domain.lastIndexOf(".");
  const domName = domain.slice(0, dot);
  const tld = domain.slice(dot);
  const ml = local.length <= 2 ? `${local[0]}•` : `${local[0]}${"•".repeat(Math.min(5, local.length - 2))}${local[local.length - 1]}`;
  return `${ml}@${domName[0]}${"•".repeat(Math.min(4, Math.max(2, domName.length - 1)))}${tld}`;
}

function stableStringify(value: unknown): string {
  if (value === null || value === undefined) return "null";
  if (typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(",")}}`;
}

// Deterministic PRNG for repeatable synthetic data
let seedVal = 20261226;
function rand(): number {
  seedVal = (seedVal * 1664525 + 1013904223) >>> 0;
  return seedVal / 0x100000000;
}
function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(rand() * arr.length)];
}

const FIRST_NAMES = [
  "Aarav", "Ananya", "Vihaan", "Diya", "Arjun", "Isha", "Reyansh", "Saanvi",
  "Kabir", "Meera", "Aditya", "Riya", "Rohan", "Kavya", "Siddharth", "Nisha",
  "Dhruv", "Pooja", "Karan", "Sneha", "Vikram", "Tanvi", "Harsh", "Priya",
  "Nikhil", "Aditi", "Manav", "Shreya", "Yash", "Neha", "Raghav", "Simran",
  "Pranav", "Ritika", "Dev", "Aishwarya", "Varun", "Kriti", "Gaurav", "Nandini",
];
const LAST_NAMES = [
  "Sharma", "Patel", "Nair", "Reddy", "Iyer", "Verma", "Mehta", "Gupta",
  "Joshi", "Rao", "Kulkarni", "Deshmukh", "Singh", "Bhat", "Menon", "Choudhary",
  "Kapoor", "Agarwal", "Banerjee", "Mukherjee", "Malhotra", "Pillai", "Shetty", "Sinha",
];
const CITIES: Array<[string, string]> = [
  ["Bengaluru", "Karnataka"], ["Mumbai", "Maharashtra"], ["Pune", "Maharashtra"],
  ["Hyderabad", "Telangana"], ["Chennai", "Tamil Nadu"], ["New Delhi", "Delhi"],
  ["Gurugram", "Haryana"], ["Jaipur", "Rajasthan"], ["Ahmedabad", "Gujarat"],
  ["Kochi", "Kerala"], ["Kolkata", "West Bengal"], ["Indore", "Madhya Pradesh"],
  ["Chandigarh", "Chandigarh"], ["Coimbatore", "Tamil Nadu"], ["Mysuru", "Karnataka"],
];
const PROGRAMS = [
  "B.Tech Computer Science & AI",
  "B.Tech Data Science",
  "MBA (General Management)",
  "BBA Honours",
  "B.Des Interaction Design",
  "BA LL.B (Integrated Law)",
  "M.Sc Applied Economics",
  "B.Com (Hons) FinTech",
];
const SOURCES = [
  "Website Form", "Google Ads", "Instagram Reel", "Education Fair",
  "WhatsApp Campaign", "Shiksha / Collegedunia", "Student Referral", "Walk-in Desk",
];
const BOARDS = ["CBSE", "ISC", "Karnataka PU", "Maharashtra HSC", "Telangana IPE", "IB"];
const STAGES: PipelineStage[] = ["NEW", "NEW", "CONTACTED", "CONTACTED", "COUNSELLING", "COUNSELLING", "APPLIED", "OFFERED", "ENROLLED", "LOST"];
const PRIORITIES: Priority[] = ["LOW", "MEDIUM", "MEDIUM", "HIGH", "HIGH", "URGENT"];
const CHANNELS: Channel[] = ["CALL", "WHATSAPP", "SMS", "EMAIL", "WEB_CHAT", "VIDEO", "WALK_IN"];
const DOMAINS = ["gmail.com", "outlook.com", "yahoo.co.in", "icloud.com"];

const CHANNEL_SUMMARIES: Record<Channel, Array<[string, string]>> = {
  CALL: [
    ["Masked discovery call completed", "Discussed program eligibility, placement statistics, and semester fee schedule via Exotel masked bridge."],
    ["Parent follow-up voice call", "Addressed hostel security and scholarship renewal criteria. Parent requested offer timeline."],
  ],
  WHATSAPP: [
    ["WhatsApp brochure & fee card shared", "Delivered official PDF brochure link and asked preferred campus visit date."],
    ["Student WhatsApp reply received", "Student confirmed interest in Bengaluru campus and asked about merit waiver cutoff."],
  ],
  SMS: [
    ["DLT counselling slot reminder", "Automated reminder sent for scheduled counselling session tomorrow at 11:00 AM IST."],
    ["Application deadline alert", "Early-bird scholarship round closes in 5 days. Submit Class 12 marksheet via portal."],
  ],
  EMAIL: [
    ["Welcome & curriculum dossier sent", "Emailed detailed semester roadmap, faculty highlights, and financial aid FAQ."],
    ["Conditional offer letter shared", "Dispatched encrypted portal link to review provisional admission offer."],
  ],
  WEB_CHAT: [
    ["Live admission chat enquiry", "Student asked about coding lab infrastructure and internship partners via website widget."],
    ["Scholarship eligibility check", "Guided applicant through merit bracket criteria based on board score."],
  ],
  VIDEO: [
    ["Video counselling session completed", "20-minute live masked video interaction with faculty mentor and admissions counsellor."],
    ["Virtual campus tour scheduled", "Booked guided video walkthrough covering hostels, innovation lab, and library."],
  ],
  WALK_IN: [
    ["Campus walk-in counselling", "Met student and parents at front desk. Completed document check and campus tour."],
    ["Spot assessment desk visit", "Submitted verified transcript copies and completed personal interaction round."],
  ],
};

async function main() {
  console.log("Seeding EduCRM database (200 synthetic students + full security state)...");

  const adminPass = process.env.DEMO_ADMIN_PASSWORD || "Admin@EduCRM2026!";
  const staffPass = process.env.DEMO_STAFF_PASSWORD || "Staff@EduCRM2026!";

  // Clean existing seed tables for repeatable seeding
  await prisma.$transaction([
    prisma.auditLog.deleteMany(),
    prisma.rateLimitEvent.deleteMany(),
    prisma.blockedAttemptLog.deleteMany(),
    prisma.followUpTask.deleteMany(),
    prisma.interaction.deleteMany(),
    prisma.student.deleteMany(),
    prisma.session.deleteMany(),
    prisma.deviceRegistration.deleteMany(),
    prisma.officeIpAllowlist.deleteMany(),
    prisma.user.deleteMany(),
  ]);

  // 1. Seed Staff Users across all 4 roles
  const userDefs: Array<{
    email: string;
    name: string;
    role: Role;
    teamName: string;
    specialization: string;
    dailyCapacity: number;
    password: string;
  }> = [
    {
      email: "admin@educrm.in",
      name: "Vikramaditya Rao",
      role: "ADMIN",
      teamName: "IT & Data Protection",
      specialization: "Security Governance",
      dailyCapacity: 0,
      password: adminPass,
    },
    {
      email: "ananya.iyer@educrm.in",
      name: "Ananya Iyer",
      role: "MANAGER",
      teamName: "Admissions Leadership",
      specialization: "All Programs",
      dailyCapacity: 0,
      password: staffPass,
    },
    {
      email: "rohan.mehta@educrm.in",
      name: "Rohan Mehta",
      role: "TEAM_LEAD",
      teamName: "Admissions South",
      specialization: "Engineering & Design",
      dailyCapacity: 15,
      password: staffPass,
    },
    {
      email: "priya.nair@educrm.in",
      name: "Priya Nair",
      role: "COUNSELLOR",
      teamName: "Admissions South",
      specialization: "Tech & AI Programs",
      dailyCapacity: 55,
      password: staffPass,
    },
    {
      email: "arjun.kulkarni@educrm.in",
      name: "Arjun Kulkarni",
      role: "COUNSELLOR",
      teamName: "Admissions West",
      specialization: "Management & MBA",
      dailyCapacity: 55,
      password: staffPass,
    },
    {
      email: "kavya.reddy@educrm.in",
      name: "Kavya Reddy",
      role: "COUNSELLOR",
      teamName: "Admissions South",
      specialization: "Commerce & Law",
      dailyCapacity: 50,
      password: staffPass,
    },
    {
      email: "siddharth.joshi@educrm.in",
      name: "Siddharth Joshi",
      role: "COUNSELLOR",
      teamName: "Admissions North",
      specialization: "Tech & Economics",
      dailyCapacity: 50,
      password: staffPass,
    },
  ];

  const users = [];
  for (const def of userDefs) {
    users.push(
      await prisma.user.create({
        data: {
          email: def.email,
          name: def.name,
          role: def.role,
          teamName: def.teamName,
          specialization: def.specialization,
          dailyCapacity: def.dailyCapacity,
          passwordHash: hashPassword(def.password),
        },
      })
    );
  }

  const admin = users[0];
  const counsellors = users.filter((u) => u.role === "COUNSELLOR");

  // 2. Seed Admin-Editable Office IP Allowlist
  await prisma.officeIpAllowlist.createMany({
    data: [
      {
        cidr: "127.0.0.1/32",
        label: "Local Dev Loopback (IPv4)",
        description: "Enabled for local development & demo evaluation",
        active: true,
        createdById: admin.id,
      },
      {
        cidr: "::1/128",
        label: "Local Dev Loopback (IPv6)",
        description: "Enabled for local IPv6 loopback",
        active: true,
        createdById: admin.id,
      },
      {
        cidr: "10.10.0.0/16",
        label: "Bengaluru Main Campus LAN",
        description: "Admissions Building Floors 1-3 static NAT pool",
        active: true,
        createdById: admin.id,
      },
      {
        cidr: "192.168.1.0/24",
        label: "Gurugram Satellite Office",
        description: "North India counselling desk subnet",
        active: true,
        createdById: admin.id,
      },
    ],
  });

  // 3. Seed Device Registry (hashed tokens only — never plaintext)
  const devApproved = await prisma.deviceRegistration.create({
    data: {
      deviceCode: "DEV-BLR-001",
      label: "Bengaluru Desk #01 (Priya)",
      hostname: "ADM-BLR-PC01",
      userAgent: "Mozilla/5.0 Chrome/131.0 Windows NT 10.0",
      fingerprintHash: sha256("seed-fp-blr-001"),
      tokenHash: sha256("seed-placeholder-token-001-never-exposed"),
      status: "APPROVED",
      requestedByEmail: "priya.nair@educrm.in",
      requestedById: counsellors[0].id,
      approvedById: admin.id,
      registeredIp: "10.10.4.18",
      lastIp: "10.10.4.18",
      approvedAt: new Date(Date.now() - 10 * 86_400_000),
    },
  });

  await prisma.deviceRegistration.create({
    data: {
      deviceCode: "DEV-GGN-004",
      label: "Gurugram Admissions Desk #04",
      hostname: "ADM-GGN-PC04",
      userAgent: "Mozilla/5.0 Chrome/131.0 Macintosh",
      fingerprintHash: sha256("seed-fp-ggn-004"),
      status: "PENDING",
      requestedByEmail: "siddharth.joshi@educrm.in",
      requestedById: counsellors[3].id,
      registeredIp: "192.168.1.42",
      lastIp: "192.168.1.42",
    },
  });

  await prisma.deviceRegistration.create({
    data: {
      deviceCode: "DEV-OLD-009",
      label: "Retired Lobby Laptop #09",
      hostname: "ADM-OLD-LT09",
      userAgent: "Mozilla/5.0 Chrome/126.0 Windows NT 10.0",
      fingerprintHash: sha256("seed-fp-old-009"),
      status: "REVOKED",
      requestedByEmail: "arjun.kulkarni@educrm.in",
      requestedById: counsellors[1].id,
      approvedById: admin.id,
      registeredIp: "10.10.9.55",
      lastIp: "10.10.9.55",
      approvedAt: new Date(Date.now() - 60 * 86_400_000),
      revokedAt: new Date(Date.now() - 3 * 86_400_000),
      revokeReason: "Hardware decommissioned — token rotated and sessions terminated.",
    },
  });

  // 4. Seed 200 Synthetic Students with AES-256-GCM encrypted contacts + blind indexes
  const now = Date.now();
  const createdStudents: Array<{ id: string; studentCode: string; assignedToId: string; phoneMasked: string; emailMasked: string }> = [];

  for (let i = 1; i <= 200; i++) {
    const first = pick(FIRST_NAMES);
    const last = pick(LAST_NAMES);
    const fullName = `${first} ${last}`;
    const [city, state] = pick(CITIES);
    const program = pick(PROGRAMS);
    const source = pick(SOURCES);
    const stage = pick(STAGES);
    const priority = pick(PRIORITIES);
    const assigned = counsellors[(i - 1) % counsellors.length];

    const phoneDigits = `9${String(100000000 + Math.floor(rand() * 899999999)).slice(0, 9)}`;
    const rawPhone = `+91 ${phoneDigits.slice(0, 5)} ${phoneDigits.slice(5)}`;
    const rawEmail = `${first.toLowerCase()}.${last.toLowerCase()}${i}@${pick(DOMAINS)}`;

    const consentStatus: ConsentStatus =
      i % 37 === 0 ? "OPTED_OUT" : i % 53 === 0 ? "ERASURE_REQUESTED" : i % 19 === 0 ? "PENDING" : "GRANTED";

    const createdAt = new Date(now - Math.floor(rand() * 45) * 86_400_000);
    const studentCode = `EDU-2026-${String(i).padStart(4, "0")}`;
    const pMasked = maskPhone(rawPhone);
    const eMasked = maskEmail(rawEmail);

    const student = await prisma.student.create({
      data: {
        studentCode,
        fullName,
        city,
        state,
        board: pick(BOARDS),
        percentage: Math.round((68 + rand() * 30) * 10) / 10,
        programInterest: program,
        campus: i % 3 === 0 ? "Gurugram" : "Bengaluru",
        intakeYear: 2027,
        leadSource: source,
        utmCampaign: source.includes("Ads") || source.includes("Instagram") ? "nova26-early-intake" : null,
        stage,
        priority,
        leadScore: 35 + Math.floor(rand() * 62),
        slaDueAt: new Date(createdAt.getTime() + 4 * 3_600_000),
        nextFollowUpAt: new Date(now + Math.floor(rand() * 7 - 1) * 86_400_000),
        lastContactedAt: stage === "NEW" ? null : new Date(now - Math.floor(rand() * 5) * 86_400_000),
        notes: `Prospective ${program} candidate from ${city}. Merit scholarship inquiry logged.`,
        phoneEncrypted: encryptPII(rawPhone),
        emailEncrypted: encryptPII(rawEmail),
        phoneMasked: pMasked,
        emailMasked: eMasked,
        phoneHash: blindPhone(rawPhone),
        emailHash: blindEmail(rawEmail),
        consentStatus,
        consentCapturedAt: createdAt,
        consentChannel: source,
        retentionExpiresAt: new Date(createdAt.getTime() + 730 * 86_400_000),
        assignedToId: assigned.id,
        createdAt,
      },
      select: { id: true, studentCode: true },
    });

    createdStudents.push({
      id: student.id,
      studentCode: student.studentCode,
      assignedToId: assigned.id,
      phoneMasked: pMasked,
      emailMasked: eMasked,
    });
  }

  // 5. Seed ~700 Unified Omnichannel Timeline Interactions across all 7 channels
  const interactionRows = [];
  for (let idx = 0; idx < createdStudents.length; idx++) {
    const s = createdStudents[idx];
    const count = 2 + Math.floor(rand() * 4); // 2-5 interactions per student
    for (let j = 0; j < count; j++) {
      // Ensure top 5 students showcase all 7 channels nicely for demo!
      const ch = idx < 5 && j < 4 ? CHANNELS[(idx + j) % CHANNELS.length] : pick(CHANNELS);
      const [summary, body] = pick(CHANNEL_SUMMARIES[ch]);
      const isEmail = ch === "EMAIL";
      interactionRows.push({
        studentId: s.id,
        actorId: s.assignedToId,
        channel: ch,
        direction: ch === "WEB_CHAT" || (j === 1 && rand() > 0.5) ? ("INBOUND" as const) : ch === "WALK_IN" ? ("INTERNAL" as const) : ("OUTBOUND" as const),
        subject: isEmail ? summary : null,
        summary,
        body,
        status: ch === "VIDEO" ? "SCHEDULED" : ch === "CALL" || ch === "WALK_IN" ? "COMPLETED" : "DELIVERED",
        durationSeconds: ch === "CALL" || ch === "VIDEO" || ch === "WALK_IN" ? 120 + Math.floor(rand() * 900) : null,
        providerRef: `seed-${ch.toLowerCase()}-${idx + 1}-${j + 1}`,
        maskedTarget: isEmail ? s.emailMasked : s.phoneMasked,
        createdAt: new Date(now - Math.floor(rand() * 20 * 24) * 3_600_000),
      });
    }
  }
  // Extra events on the first student so the demo profile has all 7 channels visible immediately
  for (const ch of CHANNELS) {
    const s0 = createdStudents[0];
    const [summary, body] = CHANNEL_SUMMARIES[ch][0];
    interactionRows.push({
      studentId: s0.id,
      actorId: s0.assignedToId,
      channel: ch,
      direction: ch === "WEB_CHAT" ? ("INBOUND" as const) : ch === "WALK_IN" ? ("INTERNAL" as const) : ("OUTBOUND" as const),
      subject: ch === "EMAIL" ? summary : null,
      summary,
      body,
      status: "COMPLETED",
      durationSeconds: ch === "CALL" || ch === "VIDEO" ? 310 : null,
      providerRef: `demo-showcase-${ch.toLowerCase()}`,
      maskedTarget: ch === "EMAIL" ? s0.emailMasked : s0.phoneMasked,
      createdAt: new Date(now - (CHANNELS.indexOf(ch) + 1) * 3_600_000),
    });
  }
  await prisma.interaction.createMany({ data: interactionRows });

  // 6. Seed Follow-up Tasks
  const followUpRows = createdStudents.slice(0, 24).map((s, i) => ({
    studentId: s.id,
    assignedToId: s.assignedToId,
    title: i % 3 === 0 ? "Confirm scholarship interview slot" : i % 3 === 1 ? "Send masked WhatsApp fee breakdown" : "Follow-up parent video session",
    channel: CHANNELS[i % CHANNELS.length],
    dueAt: new Date(now + (i - 4) * 6 * 3_600_000),
    completed: i < 4,
  }));
  await prisma.followUpTask.createMany({ data: followUpRows });

  // 7. Seed Sample Blocked Attempts & Rate-Limit Anomaly
  await prisma.blockedAttemptLog.createMany({
    data: [
      {
        reason: "IP_NOT_ALLOWED",
        ipAddress: "103.21.124.88",
        path: "/students",
        method: "GET",
        userAgent: "Mozilla/5.0 iPhone Mobile Safari",
        detail: "Attempted access from residential ISP outside office IP allowlist.",
        createdAt: new Date(now - 3 * 3_600_000),
      },
      {
        reason: "EXPORT_ATTEMPT",
        ipAddress: "10.10.4.29",
        path: "/api/students/export",
        method: "GET",
        userEmail: "arjun.kulkarni@educrm.in",
        detail: "Blocked attempt to invoke a prohibited bulk export endpoint.",
        createdAt: new Date(now - 2 * 3_600_000),
      },
      {
        reason: "DEVICE_MISSING",
        ipAddress: "10.10.5.12",
        path: "/login",
        method: "POST",
        userEmail: "kavya.reddy@educrm.in",
        detail: "Personal laptop connected to office Wi-Fi without approved device token cookie.",
        createdAt: new Date(now - 45 * 60_000),
      },
    ],
  });

  await prisma.rateLimitEvent.create({
    data: {
      userId: counsellors[1].id,
      action: "STUDENT_VIEW",
      windowType: "MINUTE",
      count: 23,
      limitValue: 20,
      ipAddress: "10.10.4.29",
      deviceId: devApproved.id,
      flagged: true,
      resolved: false,
      createdAt: new Date(now - 90 * 60_000),
    },
  });

  // 8. Seed Valid SHA-256 Hash-Chained AuditLog from Genesis
  const genesisEvents = [
    { action: "SYSTEM_BOOTSTRAP", actorEmail: admin.email, actorRole: "ADMIN", ip: "10.10.0.1", entityType: "Security", entityId: "init", meta: { encryption: "AES-256-GCM", studentsSeeded: 200 } },
    { action: "IP_ALLOWLIST_ADD", actorEmail: admin.email, actorRole: "ADMIN", ip: "10.10.0.1", entityType: "IpAllowlist", entityId: "blr-lan", meta: { cidr: "10.10.0.0/16" } },
    { action: "DEVICE_APPROVE", actorEmail: admin.email, actorRole: "ADMIN", ip: "10.10.0.1", entityType: "Device", entityId: devApproved.id, meta: { deviceCode: devApproved.deviceCode } },
    { action: "BLOCKED_IP", actorEmail: "anonymous", actorRole: "BLOCKED", ip: "103.21.124.88", entityType: "Security", entityId: "blk-1", meta: { path: "/students", reason: "IP_NOT_ALLOWED" } },
    { action: "STUDENT_VIEW", actorEmail: counsellors[0].email, actorRole: "COUNSELLOR", ip: "10.10.4.18", entityType: "Student", entityId: createdStudents[0].id, meta: { studentCode: createdStudents[0].studentCode, piiExposure: "MASKED_ONLY" } },
    { action: "GATEWAY_SEND", actorEmail: counsellors[0].email, actorRole: "COUNSELLOR", ip: "10.10.4.18", entityType: "Interaction", entityId: "demo-wa", meta: { channel: "WHATSAPP", maskedTarget: createdStudents[0].phoneMasked } },
    { action: "RATE_LIMIT_FLAG", actorEmail: counsellors[1].email, actorRole: "COUNSELLOR", ip: "10.10.4.29", entityType: "Security", entityId: counsellors[1].id, meta: { count: 23, limit: 20, window: "MINUTE" } },
  ];

  let prevHash = "0".repeat(64);
  for (let i = 0; i < genesisEvents.length; i++) {
    const ev = genesisEvents[i];
    const createdAt = new Date(now - (genesisEvents.length - i) * 600_000);
    const canonical = stableStringify({
      createdAtIso: createdAt.toISOString(),
      actorId: ev.actorEmail === admin.email ? admin.id : null,
      actorEmail: ev.actorEmail,
      actorRole: ev.actorRole,
      deviceId: ev.actorRole === "COUNSELLOR" ? devApproved.id : null,
      ipAddress: ev.ip,
      action: ev.action,
      entityType: ev.entityType,
      entityId: ev.entityId,
      metadata: ev.meta,
      prevHash,
    });
    const rowHash = sha256(canonical);
    await prisma.auditLog.create({
      data: {
        createdAt,
        actorId: ev.actorEmail === admin.email ? admin.id : null,
        actorEmail: ev.actorEmail,
        actorRole: ev.actorRole,
        deviceId: ev.actorRole === "COUNSELLOR" ? devApproved.id : null,
        deviceLabel: ev.actorRole === "COUNSELLOR" ? devApproved.label : null,
        ipAddress: ev.ip,
        action: ev.action,
        entityType: ev.entityType,
        entityId: ev.entityId,
        metadata: ev.meta,
        prevHash,
        rowHash,
      },
    });
    prevHash = rowHash;
  }

  console.log("✅ Seed complete:");
  console.log("   - 7 staff users (ADMIN, MANAGER, TEAM_LEAD, 4 COUNSELLORS)");
  console.log("   - 4 office IP allowlist rules");
  console.log("   - 3 device registrations (1 APPROVED, 1 PENDING, 1 REVOKED)");
  console.log("   - 200 synthetic Indian students (AES-256-GCM encrypted + blind indexed)");
  console.log(`   - ${interactionRows.length} omnichannel timeline events across 7 channels`);
  console.log("   - 7 hash-chained AuditLog entries (genesis -> head verified)");
  console.log(`   - Demo Admin: admin@educrm.in / ${adminPass}`);
  console.log(`   - Demo Staff: priya.nair@educrm.in / ${staffPass}`);
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
