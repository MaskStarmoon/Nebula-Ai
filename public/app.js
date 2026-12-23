
"use strict";

// ==========================================
// MYAI FRONTEND APPLICATION
// ==========================================

const API = {
    chat: "/api/chat",
    health: "/api/health",
    status: "/api/status",
    memory: "/api/memory",
    knowledge: "/api/knowledge"
};

// ==========================================
// DOM ELEMENTS
// ==========================================

const elements = {
    messages: document.getElementById("messages"),
    chatContainer: document.getElementById("chatContainer"),
    welcomeScreen: document.getElementById("welcomeScreen"),

    messageInput: document.getElementById("messageInput"),
    sendBtn: document.getElementById("sendBtn"),

    serverStatus: document.getElementById("serverStatus"),
    statusDot: document.getElementById("statusDot"),
    headerStatusDot: document.getElementById("headerStatusDot"),
    connectionText: document.getElementById("connectionText"),

    totalMessages: document.getElementById("totalMessages"),
    totalKnowledge: document.getElementById("totalKnowledge"),

    charCounter: document.getElementById("charCounter"),

    newChatBtn: document.getElementById("newChatBtn"),
    refreshBtn: document.getElementById("refreshBtn"),

    memoryBtn: document.getElementById("memoryBtn"),
    knowledgeBtn: document.getElementById("knowledgeBtn"),

    infoModal: document.getElementById("infoModal"),
    modalTitle: document.getElementById("modalTitle"),
    modalContent: document.getElementById("modalContent"),
    closeModalBtn: document.getElementById("closeModalBtn"),

    toast: document.getElementById("toast"),

    sidebar: document.getElementById("sidebar"),
    menuBtn: document.getElementById("menuBtn")
};

// ==========================================
// APPLICATION STATE
// ==========================================

const STATE = {
    isSending: false,
    messages: []
};

// ==========================================
// API REQUEST
// ==========================================

async function apiRequest(url, options = {}) {

    const response = await fetch(url, {
        ...options,
        headers: {
            "Content-Type": "application/json",
            ...options.headers
        }
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(
            data.message || `HTTP Error ${response.status}`
        );
    }

    return data;
}

// ==========================================
// TOAST
// ==========================================

let toastTimer;

function showToast(message) {

    elements.toast.textContent = message;
    elements.toast.classList.add("show");

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
        elements.toast.classList.remove("show");
    }, 2500);
}

// ==========================================
// SERVER STATUS
// ==========================================

async function checkServerStatus() {

    try {

        const data = await apiRequest(API.health);

        if (data.success) {

            elements.serverStatus.textContent = "Online";
            elements.connectionText.textContent = "Connected";

            elements.statusDot.className = "status-dot online";
            elements.headerStatusDot.className = "status-dot online";

            return true;
        }

        throw new Error("Server tidak tersedia.");

    } catch (error) {

        elements.serverStatus.textContent = "Offline";
        elements.connectionText.textContent = "Disconnected";

        elements.statusDot.className = "status-dot offline";
        elements.headerStatusDot.className = "status-dot offline";

        return false;
    }
}

// ==========================================
// AI STATUS
// ==========================================

async function loadStatus() {

    try {

        const data = await apiRequest(API.status);

        if (!data.success) return;

        elements.totalMessages.textContent =
            data.statistics?.userMessages ?? 0;

        elements.totalKnowledge.textContent =
            data.statistics?.userKnowledge ?? 0;

    } catch (error) {

        console.error("[STATUS]", error.message);
    }
}

// ==========================================
// MESSAGE CREATION
// ==========================================

function createMessage(role, text, source = "") {

    const message = document.createElement("div");

    message.className = `message ${role}`;

    const avatar = document.createElement("div");
    avatar.className = "message-avatar";
    avatar.textContent = role === "user" ? "U" : "M";

    const body = document.createElement("div");
    body.className = "message-body";

    const name = document.createElement("div");
    name.className = "message-name";
    name.textContent = role === "user" ? "You" : "MyAI";

    const content = document.createElement("div");
    content.className = "message-text";
    content.textContent = text;

    body.appendChild(name);
    body.appendChild(content);

    if (source) {

        const sourceElement = document.createElement("div");

        sourceElement.className =
            `message-source ${source}`;

        const labels = {
            local: "✦ Local Knowledge",
            gemini: "✧ Gemini Teaching",
            error: "⚠ System Error",
            unknown: "○ Unknown Source"
        };

        sourceElement.textContent =
            labels[source] || source;

        body.appendChild(sourceElement);
    }

    message.appendChild(avatar);
    message.appendChild(body);

    elements.messages.appendChild(message);

    scrollToBottom();

    return message;
}

// ==========================================
// TYPING INDICATOR
// ==========================================

function showTyping() {

    const message = document.createElement("div");

    message.className = "message ai";
    message.id = "typingMessage";

    const avatar = document.createElement("div");
    avatar.className = "message-avatar";
    avatar.textContent = "M";

    const body = document.createElement("div");
    body.className = "message-body";

    const name = document.createElement("div");
    name.className = "message-name";
    name.textContent = "MyAI is thinking...";

    const typing = document.createElement("div");
    typing.className = "typing-indicator";

    for (let i = 0; i < 3; i++) {

        const dot = document.createElement("span");
        typing.appendChild(dot);
    }

    body.appendChild(name);
    body.appendChild(typing);

    message.appendChild(avatar);
    message.appendChild(body);

    elements.messages.appendChild(message);

    scrollToBottom();
}

function removeTyping() {

    const typing =
        document.getElementById("typingMessage");

    if (typing) typing.remove();
}

// ==========================================
// SCROLL
// ==========================================

function scrollToBottom() {

    elements.chatContainer.scrollTo({
        top: elements.chatContainer.scrollHeight,
        behavior: "smooth"
    });
}

// ==========================================
// SEND MESSAGE
// ==========================================

async function sendMessage(customMessage = null) {

    if (STATE.isSending) return;

    const message = (
        customMessage !== null
            ? customMessage
            : elements.messageInput.value
    ).trim();

    if (!message) return;

    if (message.length > 10000) {
        showToast("Pesan terlalu panjang.");
        return;
    }

    STATE.isSending = true;

    elements.sendBtn.disabled = true;

    elements.welcomeScreen.style.display = "none";

    elements.messageInput.value = "";
    updateCharacterCounter();
    resizeTextarea();

    createMessage("user", message);

    STATE.messages.push({
        role: "user",
        content: message
    });

    showTyping();

    try {

        const data = await apiRequest(
            API.chat,
            {
                method: "POST",
                body: JSON.stringify({
                    message
                })
            }
        );

        removeTyping();

        if (!data.success) {
            throw new Error(data.message || "AI gagal memberikan jawaban.");
        }

        createMessage(
            "ai",
            data.answer,
            data.source
        );

        STATE.messages.push({
            role: "assistant",
            content: data.answer,
            source: data.source
        });

        await loadStatus();

    } catch (error) {

        removeTyping();

        createMessage(
            "ai",
            `Terjadi kesalahan: ${error.message}`,
            "error"
        );

        showToast("Gagal menghubungi MyAI.");

        console.error("[CHAT ERROR]", error);

    } finally {

        STATE.isSending = false;

        elements.sendBtn.disabled = false;

        elements.messageInput.focus();
    }
}

// ==========================================
// CHARACTER COUNTER
// ==========================================

function updateCharacterCounter() {

    const length = elements.messageInput.value.length;

    elements.charCounter.textContent =
        `${length} / 10000`;
}

// ==========================================
// TEXTAREA RESIZE
// ==========================================

function resizeTextarea() {

    elements.messageInput.style.height = "auto";

    elements.messageInput.style.height =
        Math.min(
            elements.messageInput.scrollHeight,
            150
        ) + "px";
}

// ==========================================
// NEW CHAT
// ==========================================

function newChat() {

    if (STATE.isSending) {
        showToast("Tunggu sampai AI selesai menjawab.");
        return;
    }

    STATE.messages = [];

    elements.messages.innerHTML = "";

    elements.welcomeScreen.style.display = "block";

    elements.messageInput.value = "";

    updateCharacterCounter();
    resizeTextarea();

    showToast("Percakapan baru dimulai.");
}

// ==========================================
// MODAL
// ==========================================

function openModal(title, content) {

    elements.modalTitle.textContent = title;

    elements.modalContent.innerHTML = "";

    if (typeof content === "string") {

        elements.modalContent.textContent = content;

    } else {

        elements.modalContent.appendChild(content);
    }

    elements.infoModal.classList.add("show");
}

function closeModal() {

    elements.infoModal.classList.remove("show");
}

// ==========================================
// MEMORY
// ==========================================

async function showMemory() {

    try {

        openModal("Conversation Memory", "Loading...");

        const data = await apiRequest(API.memory);

        const container = document.createElement("div");

        if (!data.conversations?.length) {

            container.textContent = "Belum ada percakapan tersimpan.";

        } else {

            const conversations = [...data.conversations].reverse();

            conversations.forEach(item => {

                const entry = document.createElement("div");
                entry.className = "modal-entry";

                const question = document.createElement("strong");
                question.textContent = "You: " + item.user;

                const answer = document.createElement("p");
                answer.textContent = "MyAI: " + item.ai;

                const date = document.createElement("small");
                date.textContent = item.timestamp
                    ? new Date(item.timestamp).toLocaleString()
                    : "";

                entry.appendChild(question);
                entry.appendChild(answer);
                entry.appendChild(date);

                container.appendChild(entry);
            });
        }

        elements.modalContent.innerHTML = "";
        elements.modalContent.appendChild(container);

    } catch (error) {

        openModal("Memory Error", error.message);
    }
}

// ==========================================
// KNOWLEDGE
// ==========================================

async function showKnowledge() {

    try {

        openModal("AI Knowledge", "Loading...");

        const data = await apiRequest(API.knowledge);

        const container = document.createElement("div");

        if (!data.knowledge?.length) {

            container.textContent = "Belum ada pengetahuan tersimpan.";

        } else {

            const knowledge = [...data.knowledge].reverse();

            knowledge.forEach(item => {

                const entry = document.createElement("div");
                entry.className = "modal-entry";

                const question = document.createElement("strong");
                question.textContent = "Question: " + item.question;

                const answer = document.createElement("p");
                answer.textContent = "Answer: " + item.answer;

                const source = document.createElement("small");
                source.textContent =
                    "Source: " + (item.source || "Unknown");

                entry.appendChild(question);
                entry.appendChild(answer);
                entry.appendChild(source);

                container.appendChild(entry);
            });
        }

        elements.modalContent.innerHTML = "";
        elements.modalContent.appendChild(container);

    } catch (error) {

        openModal("Knowledge Error", error.message);
    }
}

// ==========================================
// EVENT LISTENERS
// ==========================================

elements.sendBtn.addEventListener("click", () => {
    sendMessage();
});

elements.messageInput.addEventListener("keydown", event => {

    if (
        event.key === "Enter" &&
        !event.shiftKey
    ) {
        event.preventDefault();
        sendMessage();
    }
});

elements.messageInput.addEventListener("input", () => {
    updateCharacterCounter();
    resizeTextarea();
});

elements.newChatBtn.addEventListener("click", newChat);

elements.refreshBtn.addEventListener("click", async () => {

    await checkServerStatus();
    await loadStatus();

    showToast("Status berhasil diperbarui.");
});

elements.memoryBtn.addEventListener("click", showMemory);

elements.knowledgeBtn.addEventListener("click", showKnowledge);

elements.closeModalBtn.addEventListener("click", closeModal);

elements.infoModal.addEventListener("click", event => {

    if (event.target === elements.infoModal) {
        closeModal();
    }
});

elements.menuBtn.addEventListener("click", () => {
    elements.sidebar.classList.toggle("open");
});

document.querySelectorAll(".suggestion-card").forEach(button => {

    button.addEventListener("click", () => {

        sendMessage(button.dataset.prompt);
    });
});

// ==========================================
// INITIALIZATION
// ==========================================

async function initializeApp() {

    console.log("[MyAI] Frontend initialized.");

    updateCharacterCounter();

    const online = await checkServerStatus();

    if (online) {
        await loadStatus();
        console.log("[MyAI] Connected to Express API.");
    } else {
        showToast("MyAI server tidak dapat dihubungi.");
    }

}

initializeApp();