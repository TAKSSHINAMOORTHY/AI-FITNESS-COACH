# Ollama Model Tester - Standalone Interface

This is a **standalone** testing interface for the Ollama DeepSeek model. It is **NOT** integrated with the main Vigor Coach AI project.

## Features

- 🎨 Beautiful, modern UI with gradient design
- 💬 Real-time streaming responses from Ollama
- ⚡ Fast and responsive interface
- 🔄 Live typing indicators
- 📱 Mobile-friendly responsive design

## Setup Instructions

### Prerequisites

1. Make sure Ollama is installed and running on your system
2. The DeepSeek model should be pulled: `ollama pull deepseek-v3.1:671b-cloud`

### Installation

1. Navigate to the backend folder:
```bash
cd backend
```

2. Install dependencies:
```bash
npm install ollama express cors
```

### Running the Tester

1. Start the server:
```bash
node model.js
```

2. Open your browser and go to:
```
http://localhost:3001/model-tester.html
```

3. Start chatting with the model!

## How It Works

- **Backend (model.js)**: Express server that handles chat requests and streams responses from Ollama
- **Frontend (public/model-tester.html)**: Standalone HTML page with embedded CSS and JavaScript
- **Port**: Runs on port 3001 (different from main project)

## Usage

1. Type your message in the input box
2. Click "Send" or press Enter
3. Watch the AI response stream in real-time
4. Continue the conversation!

## Notes

- This tester is completely independent from the main project
- It won't affect any existing functionality
- Perfect for testing model responses before integrating them
- Supports any text input and displays the output in the webpage

## Troubleshooting

**Server won't start:**
- Make sure port 3001 is not in use
- Check that Ollama is running: `ollama serve`

**No response from model:**
- Verify the model is available: `ollama list`
- Pull the model if needed: `ollama pull deepseek-v3.1:671b-cloud`

**Connection errors:**
- Ensure the server is running on http://localhost:3001
- Check browser console for detailed error messages
