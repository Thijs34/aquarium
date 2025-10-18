import express from "express";
import dotenv from "dotenv";
import { OpenAI } from "openai";
import path from "path";
import { fileURLToPath } from "url";

dotenv.config();
const app = express();
const port = 3000;

// Fix for __dirname in ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// OpenAI setup
const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// Use mock statement if flag is set
const USE_FAKE_FEEDBACK = process.env.USE_FAKE_FEEDBACK === "true";

// Example mock statement
const fakeStatement = "Team members feel that collaboration in the workplace could be improved.";

let cachedStatement = "";

// Helper: fetch new single statement from AI or use fake data
async function fetchStatement() {
  if (USE_FAKE_FEEDBACK) {
    cachedStatement = fakeStatement;
    console.log("⚠️ Using FAKE statement for development/testing");
    return;
  }
  try {
    const response = await client.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content: "You generate a single impersonal workplace statement for feedback voting.",
        },
        {
          role: "user",
          content: `
Return ONLY a JSON object with the key "statement".
"statement" must be a single sentence (max 12 words) about the workplace environment, staff in general, teamwork, facilities, or atmosphere.
It should be an impersonal statement that staff can agree or disagree with (no neutral/ambiguous stance).
Do NOT mention or evaluate any specific individual person.
Do NOT include sentiment analysis, just the statement string.
          `,
        },
      ],
      response_format: { type: "json_object" },
    });

    const text = response.choices[0].message.content;
    const data = JSON.parse(text);

    if (typeof data.statement === "string" && data.statement.length > 0) {
      cachedStatement = data.statement;
      console.log("✅ Cached new workplace statement");
    }
  } catch (err) {
    console.error("❌ Failed to fetch statement:", err);
  }
}

// Fetch once at startup
await fetchStatement();

// Endpoint: get statement
app.get("/api/statement", async (req, res) => {
  if (!cachedStatement) {
    await fetchStatement();
  }
  res.json({ statement: cachedStatement });

  // Refresh in background for next request
  fetchStatement();
});

// Analyze spoken feedback from the stt.js file
app.post("/api/analyze-sentiment", async (req, res) => {
  const { transcript } = req.body;
  if (!transcript) return res.status(400).json({ error: "Transcript required" });

  try {
    const response = await client.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content: "You classify the sentiment of short workplace feedback as either 'agree' or 'disagree'.",
        },
        {
          role: "user",
          content: `Classify the following text into a JSON object with a single key "sentiment" and value either "agree" or "disagree": "${transcript}"`
        }
      ],
      response_format: { type: "json_object" }
    });

    const data = JSON.parse(response.choices[0].message.content);
    res.json(data);
  } catch (err) {
    console.error("❌ Sentiment analysis error:", err);
    res.status(500).json({ error: "Failed to analyze sentiment" });
  }
});

app.listen(port, () => {
  console.log(`✅ Server running at http://localhost:${port}`);
});