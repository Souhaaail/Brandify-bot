const express = require("express");
const axios = require("axios");
const app = express();
app.use(express.json());

// ─── CONFIG ───────────────────────────────────────────────
const TOKEN        = process.env.WHATSAPP_TOKEN;        // Meta Access Token
const PHONE_ID     = process.env.PHONE_NUMBER_ID;       // Phone Number ID
const VERIFY_TOKEN = process.env.VERIFY_TOKEN || "brandify2024"; // Webhook verify token
const PORT         = process.env.PORT || 3000;

// ─── BOT MESSAGES ─────────────────────────────────────────
const MESSAGES = {
  greeting: `السلام عليكم 👋
كنوفروا *Logo Plexiglass avec LED* بجودة عالية او بالشكل لي بغيتي.

💎 *الأثمنة:*
1️⃣ 50 cm — *450 Dh*
2️⃣ 60 cm — *600 Dh*
3️⃣ 80 cm — *700 Dh*

🚚 التوصيل بالمجان لجميع مدن المغرب

اختار واحد من الخيارات:`,

  pricing: `💰 *أثمنة Logo Plexiglass مع LED:*

1️⃣ *50 cm* ← 450 Dh
2️⃣ *60 cm* ← 600 Dh
3️⃣ *80 cm* ← 700 Dh

🚚 التوصيل مجاني لجميع مدن المغرب
📦 مدة التسليم: 3-5 أيام عمل

باش تطلب، أرسل لنا اللوغو ديالك 🎨`,

  order: `ممتاز! 🎉 باش نكملو الطلب ديالك، نحتاجو:

📌 *1.* اللوغو ديالك (صورة أو ملف PNG/SVG)
📐 *2.* القياس: 50 / 60 / 80 cm
📍 *3.* المدينة ديالك
📞 *4.* رقم الهاتف للتوصيل

أرسل هاد المعلومات ونبداو! 🚀`,

  delivery: `🚚 *التوصيل مجاني لجميع مدن المغرب!*

🇲🇦 من كازابلانكا لأكادير
🇲🇦 من فاس لمراكش
🇲🇦 من طنجة لوجدة... كلشي مشمول!

⏱️ مدة التسليم: *3-5 أيام عمل*
📦 التتبع متاح بعد الشحن`,

  examples: `🖼️ *أمثلة من أشغالنا:*

شوف الصور لي بعثنا ليك 👆
كنصنعو بجميع الأشكال والألوان!

💡 عندك لوغو خاص؟ نصنعو ليك بالشكل لي بغيتي 🎨`,

  thanks: `شكراً على تواصلك مع *Brandify Solution* 🙏

سيرد عليك فريقنا قريباً.
للتواصل المباشر: *+212 664-632834*

⭐ نتمنى نخدمو معاك!`,
};

// Quick reply buttons
const QUICK_REPLIES = [
  { id: "pricing",  title: "💰 الأسعار" },
  { id: "order",    title: "📦 طلب الآن" },
  { id: "delivery", title: "🚚 التوصيل" },
  { id: "examples", title: "🖼️ أمثلة" },
];

// ─── KEYWORD MATCHING ─────────────────────────────────────
function detectIntent(text) {
  const t = text.toLowerCase();

  const greetWords = ["سلام","مرحبا","صباح","مساء","hi","hello","bonjour","salam","ahlan","مرحب"];
  const priceWords = ["ثمن","سعر","بشحال","prix","أسعار","كم","الثمن","السعر","تمن"];
  const orderWords = ["طلب","أطلب","commande","بغيت","نطلب","كنبغي","واش ممكن","order"];
  const delivWords = ["توصيل","مدينة","livraison","وين","فين","مدن","mdina","delivery","كازا","مراكش","فاس","رباط","طنجة","أكادير"];
  const exampWords = ["صور","أمثلة","مثال","exemples","photos","شغل","travaux","أشغال"];

  if (greetWords.some(w => t.includes(w))) return "greeting";
  if (priceWords.some(w => t.includes(w))) return "pricing";
  if (orderWords.some(w => t.includes(w))) return "order";
  if (delivWords.some(w => t.includes(w))) return "delivery";
  if (exampWords.some(w => t.includes(w))) return "examples";

  return "thanks";
}

// ─── SEND MESSAGE ─────────────────────────────────────────
async function sendMessage(to, body) {
  await axios.post(
    `https://graph.facebook.com/v19.0/${PHONE_ID}/messages`,
    {
      messaging_product: "whatsapp",
      to,
      type: "text",
      text: { body },
    },
    { headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" } }
  );
}

// Send interactive message with buttons
async function sendInteractive(to, body) {
  await axios.post(
    `https://graph.facebook.com/v19.0/${PHONE_ID}/messages`,
    {
      messaging_product: "whatsapp",
      to,
      type: "interactive",
      interactive: {
        type: "button",
        body: { text: body },
        action: {
          buttons: QUICK_REPLIES.map(r => ({
            type: "reply",
            reply: { id: r.id, title: r.title },
          })),
        },
      },
    },
    { headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" } }
  );
}

// ─── WEBHOOK VERIFICATION ─────────────────────────────────
app.get("/webhook", (req, res) => {
  const mode      = req.query["hub.mode"];
  const token     = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (mode === "subscribe" && token === VERIFY_TOKEN) {
    console.log("✅ Webhook verified!");
    return res.status(200).send(challenge);
  }
  res.sendStatus(403);
});

// ─── INCOMING MESSAGES ────────────────────────────────────
app.post("/webhook", async (req, res) => {
  res.sendStatus(200); // Acknowledge immediately

  const body = req.body;
  if (body.object !== "whatsapp_business_account") return;

  const entry   = body.entry?.[0];
  const changes = entry?.changes?.[0];
  const value   = changes?.value;
  const message = value?.messages?.[0];

  if (!message) return;

  const from = message.from;
  let text = "";

  if (message.type === "text") {
    text = message.text.body;
  } else if (message.type === "interactive") {
    text = message.interactive?.button_reply?.id || "";
  } else {
    // Image/file received during order flow
    await sendMessage(from, "✅ وصلتنا الصورة! سيتواصل معك فريقنا قريباً لتأكيد الطلب. شكراً 🙏");
    return;
  }

  console.log(`📩 Message from ${from}: ${text}`);

  const intent = detectIntent(text);
  const reply  = MESSAGES[intent];

  // For greeting, send interactive with buttons
  if (intent === "greeting") {
    await sendInteractive(from, reply);
  } else {
    await sendMessage(from, reply);
  }
});

// ─── START ────────────────────────────────────────────────
app.listen(PORT, () => console.log(`🚀 Brandify Bot running on port ${PORT}`));
