
"use strict";

// ==========================================
// MYAI - EXPRESS MAIN ENGINE
// ==========================================

const express = require("express");
const cors = require("cors");
const axios = require("axios");
const fs = require("fs");
const path = require("path");

// Database
const db = require("./db-konek");

// ==========================================
// CONFIGURATION
// ==========================================

const CONFIG = {
    name: "MyAI",
    version: "1.0.0",

    userID: "user001",

    geminiURL:
        "https://api-rangestudio.vercel.app/api/gemini",

    settings: {
        useLocalKnowledge: true,
        useGeminiTeaching: true,
        saveConversation: true,
        autoTeaching: true
    },

    confidenceThreshold: 0.75
};

// ==========================================
// EXPRESS CONFIGURATION
// ==========================================

const app = express();

const PORT = 20107;

app.disable("x-powered-by");

app.use(cors());

app.use(express.json({
    limit: "1mb"
}));

app.use(express.urlencoded({
    extended: true,
    limit: "1mb"
}));

// Static website
const PUBLIC_PATH = path.join(__dirname, "public");

if (fs.existsSync(PUBLIC_PATH)) {
    app.use(express.static(PUBLIC_PATH));
}

// ==========================================
// OPTIONAL MODULE LOADER
// ==========================================

function loadModule(modulePath) {
    try {
        return require(modulePath);
    } catch (error) {
        if (
            error.code === "MODULE_NOT_FOUND" &&
            error.message.includes(modulePath)
        ) {
            console.log(
                `[MODULE] ${modulePath} belum tersedia.`
            );

            return null;
        }

        throw error;
    }
}

const AI = loadModule("./src/ai");
const Teaching = loadModule("./src/teaching");
const Memory = loadModule("./src/memory");
const Similarity = loadModule("./src/similarity");

// ==========================================
// AI STATE
// ==========================================

const AI_STATE = {
    startedAt: new Date(),

    totalMessages: 0,
    totalTeaching: 0,

    isTraining: false,
    isLearning: false
};

// ==========================================
// DATABASE INITIALIZATION
// ==========================================

async function initializeDatabase() {
    try {
        let user = await db.getData(CONFIG.userID);

        if (!user) {
            const result = await db.createData(CONFIG.userID);

            user = result.data;

            console.log("[DATABASE] User berhasil dibuat.");
        }

        console.log("[DATABASE] Database siap digunakan.");

        return user;

    } catch (error) {
        console.error(
            "[DATABASE] Initialization error:",
            error.message
        );

        throw error;
    }
}

// ==========================================
// GEMINI TEACHING
// ==========================================

async function askGemini(question) {

    // Gunakan modul Teaching jika tersedia.
    if (
        Teaching &&
        typeof Teaching.askGemini === "function"
    ) {
        return await Teaching.askGemini(question);
    }

    // Fallback jika teaching.js belum tersedia.
    const url = new URL(CONFIG.geminiURL);

    url.searchParams.set("text", question);

    const response = await axios.get(
        url.toString(),
        {
            timeout: 30000
        }
    );

    if (
        !response.data ||
        typeof response.data.answer !== "string"
    ) {
        throw new Error(
            "Gemini tidak memberikan jawaban."
        );
    }

    return response.data.answer;
}

// ==========================================
// LOCAL AI SEARCH
// ==========================================

async function searchLocalKnowledge(question) {

    try {

        if (
            AI &&
            typeof AI.getAnswer === "function"
        ) {
            const result = await AI.getAnswer(
                question,
                {
                    userID: CONFIG.userID,
                    threshold: CONFIG.confidenceThreshold
                }
            );

            if (result && result.answer) {
                return result;
            }
        }

        const knowledge = await db.getKnowledge();

        if (!knowledge.length) {
            return null;
        }

        if (
            Similarity &&
            typeof Similarity.findBestMatch === "function"
        ) {
            return await Similarity.findBestMatch(
                question,
                knowledge
            );
        }

        return null;

    } catch (error) {

        console.error(
            "[AI] Local search error:",
            error.message
        );

        return null;
    }
}

// ==========================================
// AI RESPONSE ENGINE
// ==========================================

async function generateResponse(question) {

    AI_STATE.totalMessages++;

    console.log("\n[AI] Memproses pertanyaan...");

    // 1. Local Knowledge
    if (CONFIG.settings.useLocalKnowledge) {

        const localResult =
            await searchLocalKnowledge(question);

        if (
            localResult &&
            localResult.answer &&
            (
                localResult.confidence === undefined ||
                localResult.confidence >=
                CONFIG.confidenceThreshold
            )
        ) {

            console.log(
                "[AI] Menggunakan Local Knowledge."
            );

            return {
                answer: localResult.answer,
                source: "local"
            };
        }
    }

    // 2. Gemini Teaching
    if (CONFIG.settings.useGeminiTeaching) {

        try {

            console.log(
                "[TEACHING] Meminta pengetahuan Gemini..."
            );

            const answer = await askGemini(question);

            // 3. Save knowledge
            if (CONFIG.settings.autoTeaching) {

                await db.addKnowledge(
                    CONFIG.userID,
                    question,
                    answer,
                    "gemini"
                );

                AI_STATE.totalTeaching++;

                console.log(
                    "[TEACHING] Pengetahuan disimpan."
                );
            }

            return {
                answer,
                source: "gemini"
            };

        } catch (error) {

            console.error(
                "[TEACHING] Gemini error:",
                error.message
            );

            return {
                answer:
                    "Maaf, saya belum bisa menemukan jawaban untuk pertanyaan tersebut. Sistem Teaching AI sedang tidak tersedia.",
                source: "error"
            };
        }
    }

    return {
        answer: "Saya belum mengetahui jawaban tersebut.",
        source: "unknown"
    };
}

// ==========================================
// CHAT PROCESSOR
// ==========================================

async function handleChat(message) {

    const question = message.trim();

    if (!question) {
        throw new Error("Pesan tidak boleh kosong.");
    }

    if (question.length > 10000) {
        throw new Error(
            "Pesan terlalu panjang. Maksimal 10.000 karakter."
        );
    }

    const result = await generateResponse(question);

    console.log(
        `\n${CONFIG.name} > ${result.answer}`
    );

    console.log(`[Source: ${result.source}]`);

    // Save conversation
    if (CONFIG.settings.saveConversation) {

        await db.addConversation(
            CONFIG.userID,
            question,
            result.answer
        );
    }

    return result;
}

// ==========================================
// API: HOME
// ==========================================

app.get("/", (req, res) => {

    res.json({
        success: true,
        message: `${CONFIG.name} API is running.`,
        name: CONFIG.name,
        version: CONFIG.version,
        endpoints: {
            health: "/api/health",
            chat: "POST /api/chat",
            status: "/api/status",
            memory: "/api/memory",
            knowledge: "/api/knowledge"
        }
    });

});

// ==========================================
// API: HEALTH CHECK
// ==========================================

app.get("/api/health", (req, res) => {

    res.json({
        success: true,
        status: "online",
        name: CONFIG.name,
        uptime: process.uptime(),
        timestamp: new Date().toISOString()
    });

});

// ==========================================
// API: CHAT
// ==========================================

app.post("/api/chat", async (req, res) => {

    try {

        const { message } = req.body || {};

        if (
            typeof message !== "string" ||
            !message.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "Masukkan pesan terlebih dahulu."
            });
        }

        const result = await handleChat(message);

        return res.json({
            success: true,
            name: CONFIG.name,
            question: message.trim(),
            answer: result.answer,
            source: result.source,
            timestamp: new Date().toISOString()
        });

    } catch (error) {

        console.error("[API CHAT ERROR]", error);

        return res.status(500).json({
            success: false,
            message: error.message
        });
    }

});

// ==========================================
// API: STATUS
// ==========================================

app.get("/api/status", async (req, res) => {

    try {

        const user = await db.getData(CONFIG.userID);

        res.json({
            success: true,

            ai: {
                name: CONFIG.name,
                version: CONFIG.version,
                uptime: process.uptime(),
                startedAt: AI_STATE.startedAt
            },

            statistics: {
                totalMessages: AI_STATE.totalMessages,
                totalTeaching: AI_STATE.totalTeaching,
                userMessages:
                    user?.stats?.totalMessages || 0,
                userKnowledge:
                    user?.stats?.totalKnowledge || 0
            },

            modules: {
                localAI: !!AI,
                teachingAI: !!Teaching,
                memoryAI: !!Memory,
                similarityAI: !!Similarity
            },

            training: {
                running: AI_STATE.isTraining
            }
        });

    } catch (error) {

        res.status(500).json({
            success: false,
            message: error.message
        });
    }

});

// ==========================================
// API: MEMORY
// ==========================================

app.get("/api/memory", async (req, res) => {

    try {

        const conversations =
            await db.getConversations(CONFIG.userID);

        res.json({
            success: true,
            total: conversations.length,
            conversations
        });

    } catch (error) {

        res.status(500).json({
            success: false,
            message: error.message
        });
    }

});

// ==========================================
// API: KNOWLEDGE
// ==========================================

app.get("/api/knowledge", async (req, res) => {

    try {

        const knowledge = await db.getKnowledge();

        res.json({
            success: true,
            total: knowledge.length,
            knowledge
        });

    } catch (error) {

        res.status(500).json({
            success: false,
            message: error.message
        });
    }

});

// ==========================================
// API: NOT FOUND
// ==========================================

app.use((req, res) => {

    res.status(404).json({
        success: false,
        message: "Endpoint tidak ditemukan.",
        path: req.originalUrl
    });

});

// ==========================================
// ERROR HANDLER
// ==========================================

app.use((error, req, res, next) => {

    console.error("[EXPRESS ERROR]", error);

    if (res.headersSent) {
        return next(error);
    }

    res.status(500).json({
        success: false,
        message: "Terjadi kesalahan pada server."
    });

});

// ==========================================
// START SERVER
// ==========================================

async function main() {

    try {

        console.log("==================================");
        console.log(`       ${CONFIG.name}`);
        console.log(`       Version ${CONFIG.version}`);
        console.log("==================================");

        console.log("[SYSTEM] Initializing database...");

        await initializeDatabase();

        app.listen(PORT, "0.0.0.0", () => {

            console.log("");
            console.log("==================================");
            console.log(` ${CONFIG.name} SERVER ONLINE`);
            console.log("==================================");
            console.log(` Port       : ${PORT}`);
            console.log(` Environment: ${process.env.NODE_ENV || "production"}`);
            console.log(` Local AI   : ${AI ? "Loaded" : "Waiting"}`);
            console.log(` Teaching   : ${Teaching ? "Loaded" : "Waiting"}`);
            console.log(` Memory     : ${Memory ? "Loaded" : "Waiting"}`);
            console.log(` Similarity : ${Similarity ? "Loaded" : "Waiting"}`);
            console.log("==================================");
        });

    } catch (error) {

        console.error("[FATAL ERROR]", error);

        process.exit(1);
    }
}

// ==========================================
// PROCESS ERROR HANDLING
// ==========================================

process.on("unhandledRejection", (error) => {
    console.error("[UNHANDLED REJECTION]", error);
});

process.on("uncaughtException", (error) => {
    console.error("[UNCAUGHT EXCEPTION]", error);
});

// Start
main();