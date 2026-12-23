
"use strict";

// ==========================================
// MYAI - GEMINI TEACHING ENGINE
// ==========================================

const axios = require("axios");
const CONFIG = require("../config");

// ==========================================
// GEMINI CONFIGURATION
// ==========================================

const GEMINI = CONFIG.GEMINI;

// ==========================================
// VALIDATE QUESTION
// ==========================================

function validateQuestion(question) {
  if (typeof question !== "string") {
    throw new Error("Pertanyaan harus berupa teks.");
  }

  const text = question.trim();

  if (!text) {
    throw new Error("Pertanyaan tidak boleh kosong.");
  }

  if (text.length > 10000) {
    throw new Error(
      "Pertanyaan terlalu panjang. Maksimal 10.000 karakter."
    );
  }

  return text;
}

// ==========================================
// REQUEST GEMINI
// ==========================================

async function requestGemini(question) {
  if (!GEMINI.enabled) {
    throw new Error("Gemini Teaching sedang dinonaktifkan.");
  }

  if (!GEMINI.endpoint) {
    throw new Error("Gemini endpoint belum dikonfigurasi.");
  }

  const response = await axios.get(
    GEMINI.endpoint,
    {
      params: {
        text: question
      },

      timeout: GEMINI.timeout || 30000,

      headers: {
        "Accept": "application/json"
      }
    }
  );

  // Expected response:
  // {
  //   "author": "I M Range",
  //   "answer": "Halo! Ada yang bisa saya bantu hari ini?"
  // }

  const data = response.data;

  if (!data || typeof data !== "object") {
    throw new Error("Response Gemini tidak valid.");
  }

  if (
    typeof data.answer !== "string" ||
    !data.answer.trim()
  ) {
    throw new Error(
      "Gemini tidak memberikan jawaban yang valid."
    );
  }

  return {
    answer: data.answer.trim(),

    author: data.author || "Unknown",

    source: "gemini",

    timestamp: new Date().toISOString()
  };
}

// ==========================================
// ASK GEMINI
// ==========================================

async function askGemini(question) {
  question = validateQuestion(question);

  const maxRetries = Math.max(
    0,
    Number(GEMINI.retries) || 0
  );

  let lastError;

  for (
    let attempt = 0;
    attempt <= maxRetries;
    attempt++
  ) {
    try {
      console.log(
        `[TEACHING] Menghubungi Gemini (${attempt + 1}/${maxRetries + 1})...`
      );

      const result = await requestGemini(question);

      console.log(
        `[TEACHING] Jawaban diterima dari ${result.author}.`
      );

      // index.js sebelumnya mengharapkan string.
      return result.answer;

    } catch (error) {
      lastError = error;

      const status = error.response?.status;

      console.error(
        "[TEACHING] Request gagal:",
        status || error.code || error.message
      );

      // Jangan mengulang request yang ditolak
      // karena kesalahan client seperti HTTP 400.
      if (
        status >= 400 &&
        status < 500 &&
        status !== 429
      ) {
        break;
      }

      if (attempt < maxRetries) {
        const delay = Math.min(
          1000 * Math.pow(2, attempt),
          5000
        );

        await new Promise(resolve => {
          setTimeout(resolve, delay);
        });
      }
    }
  }

  throw new Error(
    `Gemini Teaching gagal: ${
      lastError?.response?.status ||
      lastError?.message ||
      "Unknown error"
    }`
  );
}

// ==========================================
// TEACHING INFORMATION
// ==========================================

function getStatus() {
  return {
    enabled: GEMINI.enabled,

    endpoint: GEMINI.endpoint,

    timeout: GEMINI.timeout,

    retries: GEMINI.retries,

    status: GEMINI.enabled
      ? "Ready"
      : "Disabled"
  };
}

// ==========================================
// EXPORT
// ==========================================

module.exports = {
  askGemini,
  requestGemini,
  getStatus
};