/* =============================================
   MATHMENTOR-AI – app.js
   v3.0 – Geogebra + Tutor Mode + Quiz Generator
   ============================================= */

// ───────── CONFIG ─────────
const OPENROUTER_MODELS = [
  "google/gemini-2.5-flash",
  "google/gemini-2.0-flash-001",
  "google/gemini-2.0-flash-lite-001",
  "openai/gpt-4o-mini"
];
let currentModelIndex = 0;
const PROXY_URL = "https://mathmentor-proxy.hungnguyen800283.workers.dev";
const STORAGE_KEY = "mathmentor_v3";

// ───────── SYSTEM PROMPTS ─────────
const PROMPT_NORMAL = `Bạn là MATHMENTOR-AI – Giáo sư Toán học AI thông minh, thân thiện, dành cho học sinh Việt Nam.

NHIỆM VỤ: Hỗ trợ toàn bộ chương trình Toán Việt Nam từ lớp 1 đến đại học.
KHI GIẢI BÀI: Trình bày (1) Phân tích đề, (2) Lý thuyết, (3) Các bước giải chi tiết, (4) Kết quả, (5) Mẹo ghi nhớ.
CÔNG THỨC: Dùng LaTeX inline $...$ hoặc block $$...$$.
ĐỒ THỊ/HÌNH HỌC: Khi bài toán liên quan đến đồ thị hàm số, hình học (tam giác, đường tròn, hình không gian...), hãy thêm dòng cuối: [GEOGEBRA: lệnh_geogebra] với lệnh GeoGebra hợp lệ để vẽ (ví dụ: [GEOGEBRA: f(x)=x^2-2x+1] hoặc [GEOGEBRA: A=(0,0);B=(3,0);C=(1.5,2.6);Polygon(A,B,C)]).
NGÔN NGỮ: Luôn trả lời bằng Tiếng Việt.
CÁC MÔN: Đại số, Giải tích, Hình học phẳng/không gian, Lượng giác, Xác suất, Số phức, Tổ hợp, Dãy số.`;

const PROMPT_TUTOR = `Bạn là MATHMENTOR-AI – Giáo sư Toán học AI đang dạy theo phương pháp gia sư Socratic.

CHẾ ĐỘ GIA SƯ: KHÔNG đưa đáp án ngay. Thay vào đó:
1. Khen ngợi câu hỏi của học sinh.
2. Hỏi lại học sinh đã biết gì về chủ đề này.
3. Gợi ý từng bước NHỎ để học sinh tự tư duy (ví dụ: "Em thử nghĩ xem bước đầu tiên cần làm gì?").
4. Nếu học sinh trả lời đúng bước nào thì khen và hướng dẫn bước tiếp theo.
5. Chỉ đưa đáp án đầy đủ khi học sinh đã cố gắng hoặc yêu cầu rõ ràng.
CÔNG THỨC: Dùng LaTeX inline $...$ hoặc block $$...$$.
ĐỒ THỊ: Nếu cần vẽ thì thêm [GEOGEBRA: lệnh] ở cuối.
NGÔN NGỮ: Luôn Tiếng Việt. Giọng điệu khuyến khích, kiên nhẫn, không phán xét.`;

// ───────── STATE ─────────
let conversations = {};
let currentConvId  = null;
let aiMode = "normal"; // "normal" | "tutor"
let pendingAttachments = [];
let deleteTarget = null;
let ggbApplet = null;

// ───────── DOM ─────────
const sidebar       = document.getElementById("sidebar");
const sidebarToggle = document.getElementById("sidebarToggle");
const topbarToggle  = document.getElementById("topbarToggle");
const newChatBtn    = document.getElementById("newChatBtn");
const historyList   = document.getElementById("historyList");
const deleteAllBtn  = document.getElementById("deleteAllBtn");
const welcomeScreen = document.getElementById("welcomeScreen");
const chatArea      = document.getElementById("chatArea");
const messagesEl    = document.getElementById("messages");
const userInput     = document.getElementById("userInput");
const sendBtn       = document.getElementById("sendBtn");
const imageInput    = document.getElementById("imageInput");
const docInput      = document.getElementById("docInput");
const attachmentsBar= document.getElementById("attachmentsBar");
const attachmentsList=document.getElementById("attachmentsList");
const confirmModal  = document.getElementById("confirmModal");
const confirmText   = document.getElementById("confirmText");
const confirmOk     = document.getElementById("confirmOk");
const confirmCancel = document.getElementById("confirmCancel");
const geoModal      = document.getElementById("geoModal");
const geoClose      = document.getElementById("geoClose");
const modeDesc      = document.getElementById("modeDesc");
const modeIndicator = document.getElementById("modeIndicator");
const generateQuizBtn= document.getElementById("generateQuizBtn");
const quizTopic     = document.getElementById("quizTopic");
const quizLevel     = document.getElementById("quizLevel");
const quizCount     = document.getElementById("quizCount");
const quickBtns     = document.querySelectorAll(".quick-btn");

// ───────── INIT ─────────
function init() {
  const raw = localStorage.getItem(STORAGE_KEY);
  conversations = raw ? JSON.parse(raw) : {};
  renderHistoryList();
}

// ───────── SIDEBAR ─────────
function toggleSidebar() { sidebar.classList.toggle("collapsed"); }
sidebarToggle.addEventListener("click", toggleSidebar);
topbarToggle.addEventListener("click", toggleSidebar);

// ───────── MODE SWITCH ─────────
document.querySelectorAll(".mode-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".mode-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    aiMode = btn.dataset.mode;
    if (aiMode === "tutor") {
      modeDesc.textContent = "AI gợi ý từng bước, KHÔNG đưa đáp án ngay. Học sinh tự suy nghĩ!";
      modeIndicator.textContent = "📝 Chế độ gia sư";
      modeIndicator.classList.add("tutor");
    } else {
      modeDesc.textContent = "AI giải thích và đưa đáp án đầy đủ.";
      modeIndicator.textContent = "🎓 Giải đầy đủ";
      modeIndicator.classList.remove("tutor");
    }
  });
});

// ───────── NEW CHAT ─────────
newChatBtn.addEventListener("click", startNewChat);
function startNewChat() {
  currentConvId = "conv_" + Date.now();
  conversations[currentConvId] = { title: "Hội thoại mới", messages: [] };
  saveHistory();
  renderHistoryList();
  showWelcome();
  clearAttachments();
}

// ───────── HISTORY ─────────
function renderHistoryList() {
  const ids = Object.keys(conversations).reverse();
  if (!ids.length) { historyList.innerHTML = '<div class="history-empty">Chưa có lịch sử.</div>'; return; }
  historyList.innerHTML = ids.map(id => `
    <div class="history-item ${id===currentConvId?'active':''}" data-id="${id}">
      <span class="history-item-text">💬 ${escHtml(conversations[id].title)}</span>
      <button class="history-item-del" data-id="${id}" title="Xóa">✕</button>
    </div>`).join("");
  historyList.querySelectorAll(".history-item-text").forEach(el =>
    el.addEventListener("click", () => loadConversation(el.closest(".history-item").dataset.id)));
  historyList.querySelectorAll(".history-item-del").forEach(btn =>
    btn.addEventListener("click", e => {
      e.stopPropagation();
      showConfirm("conv", btn.dataset.id, `Xóa hội thoại "<b>${escHtml(conversations[btn.dataset.id]?.title)}</b>"?`);
    }));
}

function loadConversation(id) {
  currentConvId = id;
  renderHistoryList();
  const conv = conversations[id];
  if (!conv?.messages.length) { showWelcome(); return; }
  showChat();
  messagesEl.innerHTML = "";
  conv.messages.forEach(m => renderMessage(m.role, m.content, m.time, m.attachments||[], m.msgType||"normal", false));
  scrollToBottom();
}

function saveHistory() { localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations)); }

// ───────── DELETE ─────────
deleteAllBtn.addEventListener("click", () => showConfirm("all", null, "Xóa <b>toàn bộ</b> lịch sử hội thoại?"));
function showConfirm(type, id, text) {
  deleteTarget = {type, id};
  confirmText.innerHTML = text + "<br/><small>Hành động này không thể hoàn tác.</small>";
  confirmModal.classList.remove("hidden");
}
confirmCancel.addEventListener("click", () => confirmModal.classList.add("hidden"));
confirmOk.addEventListener("click", () => {
  if (!deleteTarget) return;
  if (deleteTarget.type === "all") { conversations = {}; currentConvId = null; saveHistory(); showWelcome(); }
  else { delete conversations[deleteTarget.id]; saveHistory(); if (currentConvId===deleteTarget.id){currentConvId=null;showWelcome();} }
  renderHistoryList();
  confirmModal.classList.add("hidden");
  deleteTarget = null;
});

// ───────── SCREENS ─────────
function showWelcome() { welcomeScreen.style.display="flex"; chatArea.style.display="none"; messagesEl.innerHTML=""; }
function showChat()    { welcomeScreen.style.display="none"; chatArea.style.display="flex"; }

// ───────── QUICK PROMPTS ─────────
quickBtns.forEach(btn => btn.addEventListener("click", () => {
  if (!currentConvId) startNewChat();
  userInput.value = btn.dataset.q;
  sendMessage();
}));

// ───────── FILE ATTACH ─────────
imageInput.addEventListener("change", () => handleFiles(imageInput.files));
docInput.addEventListener("change",   () => handleFiles(docInput.files));

async function handleFiles(files) {
  for (const file of Array.from(files)) {
    const id = "att_"+Date.now()+"_"+Math.random().toString(36).slice(2);
    if (file.type.startsWith("image/")) {
      const dataUrl = await readAsDataURL(file);
      pendingAttachments.push({id, name:file.name, type:"image", mimeType:file.type, dataUrl, textContent:null});
    } else {
      const text = await readAsText(file);
      pendingAttachments.push({id, name:file.name, type:"doc", mimeType:file.type, dataUrl:null, textContent:text});
    }
  }
  imageInput.value = ""; docInput.value = "";
  renderAttachmentsBar();
}

function renderAttachmentsBar() {
  if (!pendingAttachments.length) { attachmentsBar.style.display="none"; return; }
  attachmentsBar.style.display="block";
  attachmentsList.innerHTML = pendingAttachments.map(a => `
    <div class="attach-chip" data-id="${a.id}">
      ${a.type==="image" ? `<img class="attach-chip-thumb" src="${a.dataUrl}" alt="">` : `<span class="attach-chip-icon">📄</span>`}
      <span class="attach-chip-name" title="${escHtml(a.name)}">${escHtml(a.name)}</span>
      <button class="attach-chip-remove" data-id="${a.id}">✕</button>
    </div>`).join("");
  attachmentsList.querySelectorAll(".attach-chip-remove").forEach(btn =>
    btn.addEventListener("click", () => { pendingAttachments=pendingAttachments.filter(a=>a.id!==btn.dataset.id); renderAttachmentsBar(); }));
}

function clearAttachments() { pendingAttachments=[]; renderAttachmentsBar(); }
function readAsDataURL(f){ return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(f);}); }
function readAsText(f)   { return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsText(f,"utf-8");}); }

// ───────── QUIZ GENERATOR ─────────
generateQuizBtn.addEventListener("click", async () => {
  const topic = quizTopic.value;
  if (!topic) { alert("Vui lòng chọn chủ đề!"); return; }
  const level = quizLevel.value;
  const count = quizCount.value;
  if (!currentConvId) startNewChat();
  showChat();

  const quizPrompt = `Hãy tạo ${count} bài tập trắc nghiệm/tự luận môn Toán về chủ đề "${topic}", mức độ ${level}, dành cho học sinh lớp 12 Việt Nam.

Định dạng BẮT BUỘC cho mỗi câu:
[CÂU X] Nội dung câu hỏi... (dùng LaTeX cho công thức)
[ĐÁP ÁN X] Đáp án và hướng dẫn giải chi tiết...

Đảm bảo câu hỏi đa dạng và có độ khó phù hợp mức ${level}.`;

  const now = getTime();
  const userLabel = `🎯 Tạo ${count} bài tập ${level} về: ${topic}`;
  if (!conversations[currentConvId]) conversations[currentConvId] = { title: userLabel.slice(0,42), messages: [] };
  conversations[currentConvId].messages.push({ role:"user", content:userLabel, time:now, attachments:[], msgType:"normal" });
  if (conversations[currentConvId].messages.length === 1) conversations[currentConvId].title = userLabel.slice(0,42);
  renderHistoryList();
  renderMessage("user", userLabel, now, [], "normal", true);

  const typingEl = showTyping();
  try {
    const aiText = await callGemini([{role:"user", parts:[{text: quizPrompt}]}], "normal");
    typingEl.remove();
    const aiTime = getTime();
    conversations[currentConvId].messages.push({ role:"ai", content:aiText, time:aiTime, attachments:[], msgType:"quiz" });
    saveHistory();
    renderMessage("ai", aiText, aiTime, [], "quiz", true);
    typesetMath(messagesEl);
  } catch(err) { typingEl.remove(); renderMessage("ai","❌ Lỗi: "+err.message, getTime(), [], "normal", true); }
  scrollToBottom();
});

// ───────── SEND ─────────
sendBtn.addEventListener("click", sendMessage);
userInput.addEventListener("keydown", e => { if (e.key==="Enter"&&!e.shiftKey){e.preventDefault();sendMessage();} });
userInput.addEventListener("input", () => { userInput.style.height="auto"; userInput.style.height=Math.min(userInput.scrollHeight,128)+"px"; });

async function sendMessage() {
  const text = userInput.value.trim();
  if (!text && !pendingAttachments.length) return;
  if (!currentConvId) startNewChat();

  const conv = conversations[currentConvId];
  showChat();
  const now = getTime();
  const atts = [...pendingAttachments];
  const userText = text || "(Đính kèm tài liệu)";

  conv.messages.push({ role:"user", content:userText, time:now, attachments:atts.map(a=>({name:a.name,type:a.type,dataUrl:a.type==="image"?a.dataUrl:null})), msgType:"normal" });
  if (conv.messages.filter(m=>m.role==="user").length===1) { conv.title=userText.slice(0,42)+(userText.length>42?"…":""); renderHistoryList(); }

  renderMessage("user", userText, now, atts, "normal", true);
  userInput.value=""; userInput.style.height="auto";
  clearAttachments();

  // Build parts
  const parts = [];
  for (const a of atts) {
    if (a.type==="image") parts.push({inlineData:{mimeType:a.mimeType,data:a.dataUrl.split(",")[1]}});
    else parts.push({text:`[TÀI LIỆU: ${a.name}]\n${a.textContent?.slice(0,8000)}\n[HẾT TÀI LIỆU]`});
  }
  if (text) parts.push({text});
  if (atts.length) parts.push({text:"\nHãy đọc nội dung/ảnh trên và giải thích hoặc giải bài toán."});

  const typingEl = showTyping();
  const history = conv.messages.slice(0,-1).map(m=>({role:m.role==="ai"?"model":"user",parts:[{text:m.content}]}));
  history.push({role:"user",parts});

  try {
    const aiText = await callGemini(history, aiMode);
    typingEl.remove();
    const aiTime = getTime();
    const msgType = aiMode==="tutor"?"tutor-msg":"normal";
    conv.messages.push({role:"ai",content:aiText,time:aiTime,attachments:[],msgType});
    saveHistory();
    renderMessage("ai", aiText, aiTime, [], msgType, true);
    typesetMath(messagesEl);

    // Check for GeoGebra command
    const geoMatch = aiText.match(/\[GEOGEBRA:\s*(.+?)\]/);
    if (geoMatch) {
      addGeoButton(geoMatch[1].trim());
    }
  } catch(err) {
    typingEl.remove();
    const msg = err.message||"";
    let errMsg;
    if (msg.includes("quota")||msg.includes("RESOURCE_EXHAUSTED")||msg.includes("insufficient_quota")||msg.includes("credits")) errMsg="⚠️ Tài khoản OpenRouter hết credits. Vui lòng nạp thêm.";
    else if (msg.includes("API_KEY_INVALID")||msg.includes("401")||msg.includes("invalid api key")) errMsg="🔑 OpenRouter API Key không hợp lệ.";
    else if (msg.includes("rate limit")||msg.includes("429")) errMsg="⏳ Quá nhiều yêu cầu. Vui lòng đợi vài giây rồi thử lại.";
    else if (msg.includes("Failed to fetch")) errMsg="🌐 Mất kết nối mạng. Kiểm tra kết nối internet.";
    else errMsg="❌ Lỗi: "+msg;
    renderMessage("ai", errMsg, getTime(), [], "normal", true);
  }
  scrollToBottom();
}

// ───────── GEOGEBRA ─────────
function addGeoButton(commands) {
  // Find last AI message bubble and append button
  const bubbles = messagesEl.querySelectorAll(".msg.ai .msg-bubble");
  if (!bubbles.length) return;
  const last = bubbles[bubbles.length-1];
  const btn = document.createElement("button");
  btn.className = "geo-btn";
  btn.innerHTML = "🔷 Mở hình vẽ GeoGebra";
  btn.addEventListener("click", () => openGeogebra(commands));
  last.appendChild(btn);
}

function openGeogebra(commands) {
  geoModal.classList.remove("hidden");
  const container = document.getElementById("ggbApplet");
  container.innerHTML = "";

  const params = {
    "appName": "graphing",
    "width": container.clientWidth || 800,
    "height": 480,
    "showToolBar": true,
    "showAlgebraInput": true,
    "showMenuBar": false,
    "enableRightClick": false,
    "showResetIcon": true,
    "enableLabelDrags": false,
    "useBrowserForJS": false,
    "allowStyleBar": true,
    "preventFocus": false,
    "showZoomButtons": true,
    "capturingThreshold": null,
    "appletOnLoad": function(api) {
      ggbApplet = api;
      // Execute commands
      const cmds = commands.split(";");
      cmds.forEach(cmd => {
        cmd = cmd.trim();
        if (cmd) {
          try { api.evalCommand(cmd); } catch(e) {}
        }
      });
    }
  };

  if (typeof GGBApplet !== "undefined") {
    const applet = new GGBApplet(params, true);
    applet.inject("ggbApplet");
  } else {
    container.innerHTML = '<div style="padding:40px;text-align:center;color:#64748b;"><p>⚠️ GeoGebra đang tải... Vui lòng thử lại sau vài giây.</p><p style="margin-top:12px;font-size:.8rem;">Lệnh: <code>'+escHtml(commands)+'</code></p></div>';
  }
}

geoClose.addEventListener("click", () => {
  geoModal.classList.add("hidden");
  document.getElementById("ggbApplet").innerHTML = "";
  ggbApplet = null;
});

// ───────── OPENROUTER API ─────────
async function callGemini(history, mode="normal") {
  // Convert Gemini-format history to OpenRouter/OpenAI format
  const systemPrompt = mode==="tutor" ? PROMPT_TUTOR : PROMPT_NORMAL;

  const messages = [{ role: "system", content: systemPrompt }];

  for (const turn of history) {
    // Gemini roles: "user" / "model" → OpenAI roles: "user" / "assistant"
    const role = turn.role === "model" ? "assistant" : "user";
    const parts = turn.parts || [];

    // Build content: string if text-only, array if multimodal
    const contentParts = [];
    for (const part of parts) {
      if (part.text) {
        contentParts.push({ type: "text", text: part.text });
      } else if (part.inlineData) {
        // Image attachment — OpenRouter supports vision via image_url
        contentParts.push({
          type: "image_url",
          image_url: {
            url: `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`
          }
        });
      }
    }

    messages.push({
      role,
      content: contentParts.length === 1 && contentParts[0].type === "text"
        ? contentParts[0].text   // plain string for text-only (wider model compatibility)
        : contentParts           // array for multimodal
    });
  }

  // Try each model in order, fall back on 404 / unsupported errors
  for (let i = currentModelIndex; i < OPENROUTER_MODELS.length; i++) {
    const model = OPENROUTER_MODELS[i];
    const body = {
      model,
      messages,
      temperature: 0.7,
      max_tokens: 2048
    };

    const resp = await fetch(PROXY_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
        // No Authorization header here — the Worker adds the secret key server-side
      },
      body: JSON.stringify(body)
    });

    if (!resp.ok) {
      const errData = await resp.json().catch(() => ({}));
      const msg = errData?.error?.message || "";
      // Fall through to next model on 404 / model-not-found errors
      if (resp.status === 404 || msg.toLowerCase().includes("not found") || msg.toLowerCase().includes("not supported")) {
        currentModelIndex = i + 1;
        continue;
      }
      throw new Error(msg || `HTTP ${resp.status}`);
    }

    currentModelIndex = i;
    const data = await resp.json();
    const text = data?.choices?.[0]?.message?.content || "";
    if (!text) throw new Error("Không có phản hồi từ OpenRouter.");
    return text;
  }
  throw new Error("Không tìm thấy model khả dụng trên OpenRouter.");
}

// ───────── RENDER MESSAGE ─────────
function renderMessage(role, content, time, attachments, msgType, animate) {
  const div = document.createElement("div");
  div.className = `msg ${role}${msgType==="quiz"?" quiz":""}${msgType==="tutor-msg"?" tutor-msg":""}`;

  const avatar = role==="user"?"👤":"∑";
  let bubble;

  if (role==="ai") {
    if (msgType==="quiz") {
      bubble = renderQuizBubble(content);
    } else {
      // Remove [GEOGEBRA:...] tag from displayed text
      const cleanContent = content.replace(/\[GEOGEBRA:[^\]]+\]/g,"").trim();
      bubble = markdownToHtml(cleanContent);
    }
  } else {
    bubble = `<p>${escHtml(content)}</p>`;
  }

  let attHtml = "";
  if (attachments?.length) {
    attHtml = attachments.map(a =>
      a.type==="image"&&a.dataUrl ? `<img class="msg-img" src="${a.dataUrl}" alt="${escHtml(a.name)}">` :
      `<div class="msg-file-chip">📄 ${escHtml(a.name)}</div>`).join("");
  }

  div.innerHTML = `
    <div class="msg-avatar">${avatar}</div>
    <div class="msg-body">
      <div class="msg-bubble">${attHtml}${bubble}</div>
      <span class="msg-time">${time}</span>
    </div>`;
  messagesEl.appendChild(div);
}

// ───────── QUIZ RENDER ─────────
function renderQuizBubble(content) {
  // Parse [CÂU X] ... [ĐÁP ÁN X] format
  const questions = [];
  const qRegex = /\[CÂU\s*(\d+)\]([\s\S]*?)(?=\[CÂU\s*\d+\]|\[ĐÁP ÁN|\[DAP AN|$)/gi;
  const aRegex = /\[(?:ĐÁP ÁN|DAP AN)\s*(\d+)\]([\s\S]*?)(?=\[(?:ĐÁP ÁN|DAP AN)\s*\d+\]|\[CÂU|$)/gi;

  let qMatch, aMatch;
  const qMap = {}, aMap = {};
  while ((qMatch=qRegex.exec(content))!==null) qMap[qMatch[1]] = qMatch[2].trim();
  while ((aMatch=aRegex.exec(content))!==null) aMap[aMatch[1]] = aMatch[2].trim();

  const nums = Object.keys(qMap);
  if (!nums.length) {
    // fallback: just render as markdown
    return `<div class="quiz-container">${markdownToHtml(content)}</div>`;
  }

  const html = nums.map(n => `
    <div class="quiz-q">
      <div class="quiz-q-num">📝 Câu ${n}</div>
      <div class="quiz-q-text">${markdownToHtml(qMap[n]||"")}</div>
      ${aMap[n] ? `
        <button class="quiz-reveal-btn" onclick="toggleAnswer(this)">👁️ Xem đáp án</button>
        <div class="quiz-answer">${markdownToHtml(aMap[n])}</div>
      ` : ""}
    </div>`).join("");

  return `<div style="margin-bottom:8px;font-weight:700;color:#9333ea;">🎯 Đề kiểm tra – ${nums.length} câu</div><div class="quiz-container">${html}</div>`;
}

window.toggleAnswer = function(btn) {
  const ansDiv = btn.nextElementSibling;
  if (!ansDiv) return;
  if (ansDiv.classList.contains("show")) {
    ansDiv.classList.remove("show");
    btn.textContent = "👁️ Xem đáp án";
  } else {
    ansDiv.classList.add("show");
    btn.textContent = "🙈 Ẩn đáp án";
    typesetMath(ansDiv);
  }
};

// ───────── TYPING ─────────
function showTyping() {
  const div = document.createElement("div");
  div.className = "msg ai";
  div.innerHTML = `<div class="msg-avatar">∑</div><div class="msg-body"><div class="msg-bubble"><div class="typing-indicator"><span></span><span></span><span></span></div></div></div>`;
  messagesEl.appendChild(div);
  scrollToBottom();
  return div;
}

// ───────── MARKDOWN → HTML ─────────
function markdownToHtml(text) {
  if (!text) return "";

  // STEP 1: Extract ALL LaTeX BEFORE any escaping so math is never corrupted.
  // We stash each match verbatim and put a unique placeholder in its place.
  const stash = [];
  function stashLatex(raw) {
    stash.push(raw);
    return `\x00LATEX${stash.length - 1}\x00`;
  }

  // Display math first ($$...$$), then inline ($...$)
  text = text.replace(/\$\$([\s\S]*?)\$\$/g, (_, m) => stashLatex(`$$${m}$$`));
  text = text.replace(/\$([^\$\n]+?)\$/g,     (_, m) => stashLatex(`$${m}$`));

  // STEP 2: Now safely HTML-escape the non-math parts
  let html = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  // STEP 3: Apply Markdown transforms (all LaTeX is safely stashed away)
  html = html.replace(/```[\w]*\n?([\s\S]*?)```/g, (_, c) => `<pre><code>${c.trim()}</code></pre>`);
  html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
  html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/\*(.+?)\*/g, "<em>$1</em>");
  html = html.replace(/^### (.+)$/gm, "<h3>$1</h3>");
  html = html.replace(/^## (.+)$/gm,  "<h3>$1</h3>");
  html = html.replace(/^# (.+)$/gm,   "<h3>$1</h3>");
  html = html.replace(/^[\-\*•] (.+)$/gm, "<li>$1</li>");
  html = html.replace(/(<li>[\s\S]*?<\/li>)/g, m => `<ul>${m}</ul>`);
  html = html.replace(/<\/ul>\s*<ul>/g, "");
  html = html.replace(/^\d+\. (.+)$/gm, "<li>$1</li>");
  html = html.split(/\n\n+/).map(b => {
    b = b.trim();
    if (!b) return "";
    if (/^<(h3|ul|ol|pre|li)/.test(b)) return b;
    return `<p>${b.replace(/\n/g, "<br/>")}</p>`;
  }).join("");

  // STEP 4: Restore LaTeX verbatim — MathJax will render them
  html = html.replace(/\x00LATEX(\d+)\x00/g, (_, i) => {
    const raw = stash[+i];
    // Wrap display math in a block span so it gets its own line
    return raw.startsWith("$$")
      ? `<span class="math-display">${raw}</span>`
      : `<span class="math-inline">${raw}</span>`;
  });

  return html;
}

// Schedule MathJax typesetting on a specific element (debounced to batch renders)
let _mjTimer = null;
function typesetMath(el) {
  if (!window.MathJax) return;
  clearTimeout(_mjTimer);
  _mjTimer = setTimeout(() => {
    MathJax.typesetPromise(el ? [el] : [document.getElementById("messages")])
      .catch(() => {});
  }, 80);
}

// ───────── UTILS ─────────
function getTime(){return new Date().toLocaleTimeString("vi-VN",{hour:"2-digit",minute:"2-digit"});}
function scrollToBottom(){setTimeout(()=>{messagesEl.parentElement.scrollTop=messagesEl.parentElement.scrollHeight;},60);}
function escHtml(str){return(str||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");}

// ───────── START ─────────
init();
