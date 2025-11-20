// Standalone Ollama Model Tester
// This file is NOT used in the main project - it's for testing the model independently

import { Ollama } from "ollama";
import express from "express";
import cors from "cors";

const app = express();
const ollama = new Ollama();

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static("public"));

// API endpoint for chat
app.post("/api/chat", async (req, res) => {
  try {
    const { message } = req.body;

    if (!message || !message.trim()) {
      return res.status(400).json({ error: "Message is required" });
    }

    // Set headers for streaming
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    const response = await ollama.chat({
      model: "deepseek-v3.1:671b-cloud",
      messages: [{ role: "user", content: message }],
      stream: true,
    });

    for await (const part of response) {
      res.write(`data: ${JSON.stringify({ content: part.message.content })}\n\n`);
    }

    res.write("data: [DONE]\n\n");
    res.end();
  } catch (error) {
    console.error("Error:", error);
    res.status(500).json({ error: error.message || "Internal server error" });
  }
});

// Start server
const PORT = 3001;
app.listen(PORT, () => {
  console.log(`Ollama Model Tester running on http://localhost:${PORT}`);
  console.log(`Open your browser to test the model interface`);
});