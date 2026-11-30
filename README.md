# GIMP-Ollama Local Agent Studio

A local AI photo-editing agent powered by **Ollama** that plans edits via structured tool calls and executes **100% of image processing natively inside GIMP** (`Script-Fu` and `Python-Fu`).

---

## Requirements

- **Python 3.8+** (`pip` included)
- **GIMP 2.10 or GIMP 3.0**
- **Ollama** running locally (`http://127.0.0.1:11434`) with a tool-capable model (e.g. `qwen2.5:14b`, `llama3.2`, or `qwen2.5vl:7b`)
- **Node.js 20+** *(only needed if hosting the web studio locally)*

---

## How to Run the Local Agent (`ollama_gimp_agent.py`)

### Windows (`cmd`)

1. Open Command Prompt (`cmd`) in the folder containing `ollama_gimp_agent.py` and `requirements.txt`:
   ```cmd
   cd C:\path\to\your\folder
   ```
2. Create and activate a Python virtual environment (uses `py` if `python` is not in `PATH`):
   ```cmd
   py -m venv venv
   venv\Scripts\activate.bat
   ```
   *(If `py` is also not found, run `winget install -e --id Python.Python.3.12`, close `cmd`, and open a new `cmd` window. Also disable Windows' Microsoft Store `python.exe` App Execution Alias if needed.)*
3. Install Python dependencies:
   ```cmd
   venv\Scripts\python.exe -m pip install -r requirements.txt
   ```
4. Pull an Ollama model (ensure Ollama is running):
   ```cmd
   ollama pull qwen2.5:14b
   ```
5. Start the local bridge (connects your desktop GIMP & Ollama to the Web Studio):
   ```cmd
   venv\Scripts\python.exe ollama_gimp_agent.py --serve --port 8765 --model qwen2.5:14b
   ```

### macOS / Linux

```bash
python3 -m venv venv
source venv/bin/activate
python3 -m pip install -r requirements.txt
ollama pull qwen2.5:14b
python3 ollama_gimp_agent.py --serve --port 8765 --model qwen2.5:14b
```

---

## Headless CLI & Batch Folder Mode (100% in GIMP)

- **Single photo:**
  ```bash
  python3 ollama_gimp_agent.py --input photo.jpg --output edited.jpg --model qwen2.5:14b --prompt "Warm editorial grade, lift shadows, subtle sharpen"
  ```
- **Batch folder:**
  ```bash
  python3 ollama_gimp_agent.py --input-dir ./raw --output-dir ./edited --model qwen2.5:14b --prompt "Silver-gelatin black and white with 24px white border"
  ```
- **Optional flags:**
  - `--vision` attaches the input photo when using a vision model (`qwen2.5vl:7b`).
  - `--gimp-path "/path/to/gimp"` specifies the GIMP binary if not auto-detected.

---

## Running the Web Studio Locally (Optional)

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.
