
const fs = require("fs");
const path = require("path");
const axios = require("axios");
const CONFIG = require("./config");

// ======================================
// DATABASE CONFIGURATION
// ======================================

const USE_FIREBASE =
  CONFIG.DATABASE.useFirebase;

const BASE_URL =
  CONFIG.DATABASE.firebaseURL;

const DATA_PATH =
  CONFIG.DATABASE.localPath;

// ======================================
// INITIAL DATABASE
// ======================================

if (!fs.existsSync(path.dirname(DATA_PATH))) {
  fs.mkdirSync(path.dirname(DATA_PATH), {
    recursive: true
  });
}

if (!fs.existsSync(DATA_PATH)) {
  fs.writeFileSync(
    DATA_PATH,
    JSON.stringify({
      version: 1,
      users: {},
      knowledge: [],
      metadata: {
        totalUsers: 0,
        totalConversations: 0,
        totalKnowledge: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }
    }, null, 2)
  );
}

// ======================================
// LOCAL DATABASE
// ======================================

let writeQueue = Promise.resolve();

async function readLocal() {
  try {
    const content = await fs.promises.readFile(
      DATA_PATH,
      "utf8"
    );

    const data = JSON.parse(content);

    if (!data.users) data.users = {};

    if (!data.metadata) {
      data.metadata = {};
    }

    data.metadata.totalUsers =
      Object.keys(data.users).length;

    data.metadata.totalKnowledge =
      data.knowledge.length;

    data.metadata.totalConversations ??= 0;

    data.metadata.createdAt ??=
      new Date().toISOString();

    return data;

  } catch (error) {
    console.error(
      "[DATABASE] Read error:",
      error.message
    );

    throw error;
  }
}

async function writeLocal(data) {
  const operation = writeQueue.then(async () => {
    data.metadata.updatedAt = new Date().toISOString();

    const tempPath = DATA_PATH + ".tmp";

    await fs.promises.writeFile(
      tempPath,
      JSON.stringify(data, null, 2),
      "utf8"
    );

    await fs.promises.rename(
      tempPath,
      DATA_PATH
    );
  });

  writeQueue = operation.catch(() => {});

  return operation;
}

// ======================================
// DATABASE VALIDATION
// ======================================

function validateID(real_id) {
  if (
    typeof real_id !== "string" ||
    !real_id.trim() ||
    real_id.includes("/") ||
    real_id.includes(".")
  ) {
    throw new Error("real_id tidak valid.");
  }

  return real_id.trim();
}

// ======================================
// FIREBASE FUNCTIONS
// ======================================

function firebaseURL(real_id = "") {
  return `${BASE_URL}${real_id}.json`;
}

async function firebaseGet(real_id) {
  const response = await axios.get(
    firebaseURL(real_id)
  );

  return response.data || null;
}

async function firebaseSet(real_id, data) {
  await axios.put(
    firebaseURL(real_id),
    data
  );

  return {
    success: true,
    message: "Data berhasil disimpan."
  };
}

// ======================================
// USER DATABASE
// ======================================

const getData = async (real_id) => {
  real_id = validateID(real_id);

  if (USE_FIREBASE) {
    return await firebaseGet(`users/${real_id}`);
  }

  const db = await readLocal();

  return db.users[real_id] || null;
};

const getAllData = async () => {
  if (USE_FIREBASE) {
    return await firebaseGet("users") || {};
  }

  const db = await readLocal();

  return db.users;
};

const setData = async (real_id, data) => {
  real_id = validateID(real_id);

  if (!data || typeof data !== "object") {
    throw new Error("Data harus berupa object.");
  }

  if (USE_FIREBASE) {
    return await firebaseSet(
      `users/${real_id}`,
      data
    );
  }

  const db = await readLocal();

  db.users[real_id] = data;

  return await writeLocal(db).then(() => ({
    success: true,
    message: "Data berhasil disimpan."
  }));
};

// ======================================
// CREATE USER
// ======================================

const generateFakeID = async () => {
  const users = await getAllData();

  let maxFakeID = 0;

  for (const user of Object.values(users)) {
    if (
      typeof user.fakeID === "number" &&
      user.fakeID > maxFakeID
    ) {
      maxFakeID = user.fakeID;
    }
  }

  return maxFakeID + 1;
};

const createData = async (real_id) => {
  real_id = validateID(real_id);

  const existing = await getData(real_id);

  if (existing) {
    return {
      success: false,
      message: "Data sudah ada.",
      data: existing
    };
  }

  const fakeID = await generateFakeID();

  const newData = {
    name: "Unknown",
    fakeID,

    createdAt: new Date().toISOString(),

    stats: {
      totalMessages: 0,
      totalKnowledge: 0
    },

    memory: {
      conversations: [],
      knowledge: []
    }
  };

  await setData(real_id, newData);

  return {
    success: true,
    message: "Data berhasil dibuat.",
    data: newData
  };
};

// ======================================
// ADD CONVERSATION
// ======================================

const addConversation = async (
  real_id,
  userMessage,
  aiResponse
) => {
  real_id = validateID(real_id);

  let user = await getData(real_id);

  if (!user) {
    const created = await createData(real_id);
    user = created.data;
  }

  const conversation = {
    id: Date.now().toString(),

    user: userMessage,
    ai: aiResponse,

    timestamp: new Date().toISOString()
  };

  	user.memory ??= {};
    user.memory.conversations ??= [];
    user.stats ??= {};

    user.memory.conversations.push(conversation);

    user.stats.totalMessages =
      (user.stats.totalMessages || 0) + 1;

    if (
      user.memory.conversations.length >
      CONFIG.MEMORY.maxConversations
    ) {
      user.memory.conversations =
        user.memory.conversations.slice(
          -CONFIG.MEMORY.maxConversations
        );
    }

  // Batasi riwayat agar file tidak cepat membesar.
  if (user.memory.conversations.length > 500) {
    user.memory.conversations =
      user.memory.conversations.slice(-500);
  }

  await setData(real_id, user);

  return conversation;
};

// ======================================
// ADD AI KNOWLEDGE
// ======================================

const addKnowledge = async (
  real_id,
  question,
  answer,
  source = "gemini"
) => {
  const knowledge = {
    id: Date.now().toString(),
    question,
    answer,
    source,
    learnedAt: new Date().toISOString()
  };

  if (USE_FIREBASE) {
    const current = await firebaseGet("knowledge") || [];

    current.push(knowledge);

    await firebaseSet("knowledge", current);

    return knowledge;
  }

  const db = await readLocal();

  if (!Array.isArray(db.knowledge)) {
    db.knowledge = [];
  }

  db.knowledge.push(knowledge);

  db.metadata.totalKnowledge = db.knowledge.length;

  await writeLocal(db);

  return knowledge;
};

// ======================================
// GET AI KNOWLEDGE
// ======================================

const getKnowledge = async () => {
  if (USE_FIREBASE) {
    const data = await firebaseGet("knowledge");
    return Array.isArray(data) ? data : [];
  }

  const db = await readLocal();

  return db.knowledge || [];
};

// ======================================
// GET CONVERSATIONS
// ======================================

const getConversations = async (real_id) => {
  const user = await getData(real_id);

  if (!user) return [];

  return user.memory?.conversations || [];
};

// ======================================
// UPDATE USER NAME
// ======================================

const updateUserName = async () => {
  const users = await getAllData();

  for (const [real_id, user] of Object.entries(users)) {
    if (!user.name) {
      user.name = "Unknown";

      await setData(real_id, user);
    }
  }

  console.log("[DATABASE] User names checked.");
};

// ======================================
// BAN STATUS
// ======================================

const addBanStat = async () => {
  const users = await getAllData();

  for (const [real_id, user] of Object.entries(users)) {
    if (user.banned === undefined) {
      user.banned = 0;

      await setData(real_id, user);
    }
  }

  console.log("[DATABASE] Ban status checked.");
};

// ======================================
// EXPORT
// ======================================

module.exports = {
  getData,
  setData,
  createData,
  getAllData,

  generateFakeID,

  addConversation,
  addKnowledge,

  getKnowledge,
  getConversations,

  updateUserName,
  addBanStat
};