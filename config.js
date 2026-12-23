
"use strict";

require("dotenv").config();

const path = require("path");

// ==========================================
// MYAI CONFIGURATION
// ==========================================

const CONFIG = {

  // ========================================
  // AI IDENTITY
  // ========================================

  AI: {
    name: process.env.AI_NAME || "MyAI",
    version: "1.0.0",

    language: "id",

    description:
      "AI chatbot dengan kemampuan Training dan Teaching."
  },

  // ========================================
  // GEMINI TEACHING API
  // ========================================

  GEMINI: {
    enabled: true,

    endpoint:
      process.env.GEMINI_URL ||
      "https://api-rangestudio.vercel.app/api/gemini",

    timeout: 30000,

    // Jumlah percobaan jika request gagal.
    retries: 2
  },

  // ========================================
  // DATABASE CONFIGURATION
  // ========================================

  DATABASE: {

    // false = Local JSON
    // true  = Firebase

    useFirebase:
      process.env.USE_FIREBASE === "true",

    firebaseURL:
      process.env.FIREBASE_URL ||
      "https://botdatabase-c6ebb-default-rtdb.firebaseio.com/",

    localPath: path.join(
      __dirname,
      "data",
      "data.json"
    ),

    trainingDataPath: path.join(
      __dirname,
      "data",
      "training-data.json"
    )
  },

  // ========================================
  // AI MEMORY
  // ========================================

  MEMORY: {

    enabled: true,

    // Global knowledge dapat digunakan
    // oleh semua pengguna.

    globalKnowledge: true,

    // Maksimal percakapan per pengguna.
    maxConversations: 500,

    // Maksimal knowledge global.
    maxKnowledge: 10000,

    saveConversation: true,

    saveTeaching: true
  },

  // ========================================
  // AI ENGINE
  // ========================================

  ENGINE: {

    // Mengaktifkan pencarian pengetahuan lokal.
    useLocalKnowledge: true,

    // Menggunakan Gemini jika AI lokal belum tahu.
    useGeminiTeaching: true,

    // Menyimpan pengetahuan hasil Gemini.
    autoTeaching: true,

    // Batas minimal tingkat kemiripan.
    confidenceThreshold: 0.75
  },

  // ========================================
  // MACHINE LEARNING
  // ========================================

  TRAINING: {

    enabled: true,

    framework: "tensorflow",

    modelPath: path.join(
      __dirname,
      "model"
    ),

    epochs: 50,

    batchSize: 16,

    validationSplit: 0.2,

    shuffle: true,

    minimumDataset: 10,

    autoSave: true
  },

  // ========================================
  // USER CONFIGURATION
  // ========================================

  USER: {

    // ID pengguna default untuk terminal.
    defaultID: "user001",

    defaultName: "Unknown"
  },

  // ========================================
  // SYSTEM
  // ========================================

  SYSTEM: {

    debug: true,

    timezone: "Asia/Jayapura",

    maxRetries: 3,

    requestTimeout: 30000
  }
};

// ==========================================
// EXPORT CONFIGURATION
// ==========================================

module.exports = Object.freeze(CONFIG);